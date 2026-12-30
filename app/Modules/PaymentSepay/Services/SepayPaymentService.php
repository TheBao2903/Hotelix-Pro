<?php

namespace App\Modules\PaymentSepay\Services;

use App\Core\BaseService;
use App\Libraries\SepayVerifier;
use App\Modules\Finance\Domain\Money;
use App\Modules\Notification\Services\NotificationHub;
use App\Modules\Tenant\Services\TenantService;

class SepayPaymentService extends BaseService
{
    public function processWebhook(array $payload, string $authHeader): array
    {
        $accountNumber = trim((string) ($payload['accountNumber'] ?? ''));
        $hotelId = $this->resolveHotelByBankAccount($accountNumber);
        $bankConfig = (new TenantService($this->db))->getBankConfig($hotelId);

        if (!preg_match('/^Apikey\s+(.+)$/iD', trim($authHeader), $m) || !SepayVerifier::verifyWebhook($m[1], $bankConfig['api_key'] ?: null)) {
            throw new \UnexpectedValueException('Thông tin xác thực SePay không hợp lệ.');
        }

        if ($bankConfig['account_no'] !== '' && !hash_equals($bankConfig['account_no'], $accountNumber)) {
            throw new \UnexpectedValueException('Tài khoản nhận tiền không khớp cấu hình khách sạn.');
        }

        $providerId = trim((string) ($payload['id'] ?? ''));
        if (!preg_match('/^[A-Za-z0-9_-]{1,100}$/D', $providerId)) {
            throw new \InvalidArgumentException('Mã giao dịch SePay không hợp lệ.');
        }

        $amount = Money::parseVnd($payload['transferAmount'] ?? 0);
        if ($amount <= 0) {
            throw new \InvalidArgumentException('Số tiền giao dịch phải lớn hơn 0.');
        }

        $json = json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        $now = date('Y-m-d H:i:s');

        $existing = $this->db->table('payment_webhook_events')->where('provider_id', $providerId)->get()->getRowArray();
        if ($existing && in_array($existing['status'], ['processed', 'ignored'], true)) {
            return ['status' => 'duplicate'];
        }
        if (!$existing) {
            $this->db->table('payment_webhook_events')->insert([
                'hotel_id' => $hotelId,
                'provider_id' => $providerId,
                'payload' => $json,
                'status' => 'received',
                'attempts' => 1,
                'received_at' => $now,
            ]);
            $eventId = (int) $this->db->insertID();
        } else {
            $eventId = (int) $existing['id'];
            $this->db->table('payment_webhook_events')->where('id', $eventId)->set('attempts', 'attempts + 1', false)->update();
        }

        if (!SepayVerifier::isIncomingTransfer($payload)) {
            $this->db->table('payment_webhook_events')->where('id', $eventId)->update(['status' => 'ignored', 'processed_at' => $now]);
            return ['status' => 'ignored'];
        }

        $content = strtoupper((string) ($payload['content'] ?? $payload['description'] ?? ''));

        $matched = $this->transaction(function () use ($hotelId, $providerId, $amount, $content, $now, $eventId) {
            $refType = 'room_stay';
            $refId = 0;
            $status = 'unmatched';

            if (preg_match('/(HTX[A-Z0-9\-]{6,28})/', $content, $cm)) {
                $code = $cm[1];
                $resv = $this->db->table('reservations')
                    ->where('hotel_id', $hotelId)
                    ->where('booking_code', $code)
                    ->get()
                    ->getRowArray();

                if ($resv) {
                    $refType = 'reservation';
                    $refId = (int) $resv['id'];
                    $status = 'success';
                    $priorSumRow = $this->db->table('payments')
                        ->selectSum('amount', 'sum_val')
                        ->where('hotel_id', $hotelId)
                        ->where('reference_type', 'reservation')
                        ->where('reference_id', $refId)
                        ->where('payment_status', 'success')
                        ->where('transfer_type', 'in')
                        ->get()
                        ->getRowArray();
                    $cumulativePaid = (int) ($priorSumRow['sum_val'] ?? 0) + $amount;
                    $totalAmt = (int) $resv['total_amount'];
                    $nextPayStatus = ($totalAmt > 0 && $cumulativePaid >= $totalAmt) ? 'paid' : 'deposit_paid';
                    $token = !empty($resv['checkin_qr_token']) ? (string) $resv['checkin_qr_token'] : ('htx_ci_' . bin2hex(random_bytes(8)));
                    $this->db->table('reservations')->where('id', $refId)->update([
                        'payment_status' => $nextPayStatus,
                        'status' => $resv['status'] === 'pending' ? 'confirmed' : $resv['status'],
                        'checkin_qr_token' => $token,
                        'hold_expires_at' => null,
                        'updated_at' => $now,
                    ]);
                } else {
                    $req = $this->db->table('service_requests')
                        ->where('hotel_id', $hotelId)
                        ->groupStart()
                        ->where('request_code', $code)
                        ->orWhere("REPLACE(request_code, '-', '')", str_replace('-', '', $code))
                        ->groupEnd()
                        ->get()
                        ->getRowArray();

                    if ($req) {
                        $refType = 'service_request';
                        $refId = (int) $req['id'];
                        $status = 'success';
                        if ($req['payment_status'] === 'charged_to_room' && !empty($req['stay_id'])) {
                            $this->db->query(
                                'UPDATE room_stays SET folio_paid = LEAST(folio_total, folio_paid + ?), updated_at = ? WHERE hotel_id = ? AND id = ?',
                                [(int) $req['total_amount'], $now, $hotelId, (int) $req['stay_id']]
                            );
                        }
                        $passToken = !empty($req['pass_qr_token']) ? (string) $req['pass_qr_token'] : ('htx_pass_' . bin2hex(random_bytes(8)));
                        $this->db->table('service_requests')->where('id', $refId)->update([
                            'payment_method' => 'vietqr_sepay',
                            'payment_status' => 'paid',
                            'pass_qr_token' => $passToken,
                            'updated_at' => $now,
                        ]);
                        if (!empty($req['dining_session_id'])) {
                            (new \App\Modules\Room\Services\RestaurantTableService($this->db))->onRequestPaid($hotelId, $refId);
                        }
                    }
                }
            }

            $this->db->table('payments')->insert([
                'hotel_id' => $hotelId,
                'reference_type' => $refType,
                'reference_id' => $refId,
                'payment_code' => 'SEPAY-' . $providerId,
                'amount' => $amount,
                'payment_method' => 'vietqr_sepay',
                'payment_status' => $status,
                'transfer_type' => 'in',
                'provider_tx_id' => $providerId,
                'transaction_content' => mb_substr($content, 0, 255),
                'paid_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $this->db->table('payment_webhook_events')->where('id', $eventId)->update([
                'status' => 'processed',
                'processed_at' => $now,
            ]);

            return [
                'status' => $status,
                'referenceType' => $refType,
                'referenceId' => $refId,
                'amount' => $amount,
            ];
        });

        NotificationHub::send($hotelId, 'payment_received', [], $matched, ['websocket']);
        return $matched;
    }

    private function resolveHotelByBankAccount(string $accountNumber): int
    {
        if ($accountNumber !== '') {
            $row = $this->db->table('hotel_settings')
                ->where('setting_key', 'sepay_account_no')
                ->where('setting_value', $accountNumber)
                ->get()
                ->getRowArray();
            if ($row) {
                return (int) $row['hotel_id'];
            }
        }
        return 1;
    }
}
