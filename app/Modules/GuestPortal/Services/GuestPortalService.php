<?php

namespace App\Modules\GuestPortal\Services;

use App\Core\BaseService;
use App\Libraries\VietQrHelper;
use App\Modules\Notification\Services\NotificationHub;
use App\Modules\ServiceCatalog\Services\ServiceCatalogService;
use App\Modules\ServiceRequest\Services\ServiceRequestService;
use App\Modules\Tenant\Services\TenantService;
use App\Modules\Voucher\Services\VoucherService;

class GuestPortalService extends BaseService
{
    public function resolveQr(string $qrToken, string $sessionToken = ''): array
    {
        $room = $this->db->table('hotel_rooms r')
            ->select('r.*, z.name_vi AS zone_name_vi, z.name_en AS zone_name_en, z.floor_number, rt.name_vi AS room_type_name_vi, rt.name_en AS room_type_name_en')
            ->join('hotel_zones z', 'z.id = r.zone_id', 'left')
            ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
            ->where('r.qr_token', trim($qrToken))
            ->where('r.is_active', 1)
            ->get()
            ->getRowArray();

        if (!$room) {
            throw new \RuntimeException('Mã QR không hợp lệ hoặc đã được thay mới.');
        }

        $hotelId = (int) $room['hotel_id'];
        $tenantService = new TenantService($this->db);
        $hotel = $tenantService->getHotelById($hotelId);
        if (!$hotel || $hotel['status'] !== 'active') {
            throw new \RuntimeException('Khách sạn hiện không hoạt động.');
        }

        $settings = $tenantService->getSettingsMap($hotelId, false);
        $requirePin = (bool) ($settings['require_room_pin'] ?? true);

        $activeStay = $this->db->table('room_stays')
            ->where('hotel_id', $hotelId)
            ->where('room_id', (int) $room['id'])
            ->where('status', 'active')
            ->orderBy('id', 'DESC')
            ->get()
            ->getRowArray();

        $isVerified = false;
        if ($activeStay) {
            if (!$requirePin) {
                $isVerified = true;
            } elseif ($sessionToken !== '') {
                $isVerified = $this->verifySessionForStay($hotelId, (int) $activeStay['id'], $sessionToken);
            }
        }

        $catalogService = new ServiceCatalogService($this->db);
        $categories = $catalogService->listCategories($hotelId, true);
        $servicesData = $catalogService->listServices($hotelId, [], true);
        $vouchers = (new VoucherService($this->db))->listActive($hotelId, 'service');

        $compendiumRows = $this->db->table('hotel_contents')
            ->where('hotel_id', $hotelId)
            ->where('kind', 'compendium')
            ->where('status', 'published')
            ->where('deleted_at', null)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();
        $compendium = array_map(static fn (array $c) => [
            'id' => (int) $c['id'],
            'slug' => $c['slug'],
            'titleVi' => $c['title_vi'],
            'titleEn' => $c['title_en'] ?? $c['title_vi'],
            'data' => json_decode((string) $c['data'], true) ?? [],
        ], $compendiumRows);

        return [
            'hotel' => $hotel,
            'utilities' => [
                'wifiSsid' => $settings['wifi_ssid'] ?? '',
                'wifiPassword' => $settings['wifi_password'] ?? '',
                'breakfastHours' => $settings['breakfast_hours'] ?? '06:30 - 09:30',
                'checkInTime' => $settings['checkin_time'] ?? '14:00',
                'checkOutTime' => $settings['checkout_time'] ?? '12:00',
                'hotlineZalo' => $settings['hotline_zalo'] ?? ($hotel['phone'] ?? ''),
                'requireRoomPin' => $requirePin,
            ],
            'room' => [
                'id' => (int) $room['id'],
                'roomNumber' => $room['room_number'],
                'displayNameVi' => $room['display_name_vi'],
                'displayNameEn' => $room['display_name_en'],
                'locationType' => $room['location_type'],
                'zoneNameVi' => $room['zone_name_vi'] ?? '',
                'zoneNameEn' => $room['zone_name_en'] ?? '',
                'floorNumber' => (int) ($room['floor_number'] ?? 0),
                'roomTypeNameVi' => $room['room_type_name_vi'] ?? '',
                'roomTypeNameEn' => $room['room_type_name_en'] ?? '',
                'housekeepingStatus' => $room['housekeeping_status'],
                'qrToken' => $room['qr_token'],
            ],
            'stay' => $activeStay ? [
                'isCheckedIn' => true,
                'isVerified' => $isVerified,
                'stayId' => $isVerified ? (int) $activeStay['id'] : null,
                'guestName' => $isVerified ? $activeStay['guest_name'] : null,
                'expectedCheckOutAt' => $isVerified ? $activeStay['expected_check_out_at'] : null,
                'folioTotal' => $isVerified ? (int) $activeStay['folio_total'] : 0,
                'folioPaid' => $isVerified ? (int) $activeStay['folio_paid'] : 0,
                'folioBalance' => $isVerified ? max(0, (int) $activeStay['folio_total'] - (int) $activeStay['folio_paid']) : 0,
            ] : [
                'isCheckedIn' => false,
                'isVerified' => false,
                'stayId' => null,
                'guestName' => null,
                'expectedCheckOutAt' => null,
                'folioTotal' => 0,
                'folioPaid' => 0,
                'folioBalance' => 0,
            ],
            'categories' => $categories,
            'services' => $servicesData['items'],
            'vouchers' => $vouchers,
            'compendium' => $compendium,
        ];
    }

    public function verifyPin(array $input): array
    {
        $qrToken = trim((string) ($input['qrToken'] ?? $input['qr_token'] ?? ''));
        $roomNumber = strtoupper(trim((string) ($input['roomNumber'] ?? $input['room_number'] ?? '')));
        $hotelSlug = trim((string) ($input['hotelSlug'] ?? $input['hotel_slug'] ?? 'hotelix'));
        $pinCode = trim((string) ($input['pinCode'] ?? $input['pin_code'] ?? ''));

        $room = null;
        if ($qrToken !== '') {
            $room = $this->db->table('hotel_rooms')
                ->where('qr_token', $qrToken)
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
        } elseif ($roomNumber !== '') {
            $hotel = (new TenantService($this->db))->resolveHotelBySlug($hotelSlug);
            if (!$hotel) {
                throw new \RuntimeException('Không tìm thấy khách sạn.');
            }
            $room = $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotel['id'])
                ->where('room_number', $roomNumber)
                ->where('location_type', 'room')
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
        }

        if (!$room) {
            throw new \RuntimeException('Không tìm thấy phòng phù hợp. Vui lòng kiểm tra lại số phòng.');
        }

        $hotelId = (int) $room['hotel_id'];
        $stay = $this->db->table('room_stays')
            ->where('hotel_id', $hotelId)
            ->where('room_id', (int) $room['id'])
            ->where('status', 'active')
            ->orderBy('id', 'DESC')
            ->get()
            ->getRowArray();

        if (!$stay) {
            throw new \InvalidArgumentException("Phòng {$room['room_number']} hiện chưa Check-in. Vui lòng liên hệ Lễ tân.");
        }

        $requirePin = (bool) (new TenantService($this->db))->getSetting($hotelId, 'require_room_pin', true);
        if ($requirePin) {
            if (!preg_match('/^\d{4}$/', $pinCode) || !hash_equals((string) $stay['pin_code'], $pinCode)) {
                throw new \InvalidArgumentException('Mã PIN 4 số không chính xác. Vui lòng kiểm tra phong bì thẻ từ hoặc liên hệ Lễ tân.');
            }
        }

        $plainToken = bin2hex(random_bytes(32));
        $expiresTs = max(time() + 86400, strtotime((string) $stay['expected_check_out_at']) + 43200);
        $expiresAt = gmdate('Y-m-d H:i:s', $expiresTs);

        $this->db->table('guest_sessions')->insert([
            'hotel_id' => $hotelId,
            'stay_id' => (int) $stay['id'],
            'room_id' => (int) $room['id'],
            'token_hash' => hash('sha256', $plainToken),
            'expires_at' => $expiresAt,
            'created_at' => gmdate('Y-m-d H:i:s'),
        ]);

        $hotel = (new TenantService($this->db))->getHotelById($hotelId);

        return [
            'sessionToken' => $plainToken,
            'expiresAt' => $expiresAt,
            'hotelSlug' => $hotel['slug'] ?? 'hotelix',
            'qrToken' => $room['qr_token'],
            'roomNumber' => $room['room_number'],
            'guestName' => $stay['guest_name'],
            'stayId' => (int) $stay['id'],
        ];
    }

    public function resolveGuestContext(string $sessionToken, string $qrToken = ''): array
    {
        if ($sessionToken !== '' && preg_match('/^[a-f0-9]{64}$/D', $sessionToken)) {
            $row = $this->db->table('guest_sessions gs')
                ->select('gs.hotel_id, gs.stay_id, gs.room_id, s.guest_name, s.status AS stay_status, s.folio_total, s.folio_paid, r.room_number, r.display_name_vi, r.qr_token')
                ->join('room_stays s', 's.id = gs.stay_id')
                ->join('hotel_rooms r', 'r.id = gs.room_id')
                ->where('gs.token_hash', hash('sha256', $sessionToken))
                ->where('gs.expires_at >', gmdate('Y-m-d H:i:s'))
                ->where('s.status', 'active')
                ->get()
                ->getRowArray();
            if ($row) {
                return [
                    'hotelId' => (int) $row['hotel_id'],
                    'stayId' => (int) $row['stay_id'],
                    'roomId' => (int) $row['room_id'],
                    'roomNumber' => $row['room_number'],
                    'guestName' => $row['guest_name'],
                    'folioTotal' => (int) $row['folio_total'],
                    'folioPaid' => (int) $row['folio_paid'],
                    'qrToken' => $row['qr_token'],
                ];
            }
        }

        if ($qrToken !== '') {
            $room = $this->db->table('hotel_rooms')
                ->where('qr_token', trim($qrToken))
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
            if ($room) {
                $hotelId = (int) $room['hotel_id'];
                $requirePin = (bool) (new TenantService($this->db))->getSetting($hotelId, 'require_room_pin', true);
                if (!$requirePin) {
                    $stay = $this->db->table('room_stays')
                        ->where('hotel_id', $hotelId)
                        ->where('room_id', (int) $room['id'])
                        ->where('status', 'active')
                        ->orderBy('id', 'DESC')
                        ->get()
                        ->getRowArray();
                    if ($stay) {
                        return [
                            'hotelId' => $hotelId,
                            'stayId' => (int) $stay['id'],
                            'roomId' => (int) $room['id'],
                            'roomNumber' => $room['room_number'],
                            'guestName' => $stay['guest_name'],
                            'folioTotal' => (int) $stay['folio_total'],
                            'folioPaid' => (int) $stay['folio_paid'],
                            'qrToken' => $room['qr_token'],
                        ];
                    }
                }
            }
        }

        throw new \DomainException('Vui lòng xác thực mã PIN 4 số của phòng để tiếp tục.');
    }

    public function createRequests(array $ctx, array $input): array
    {
        $itemsInput = $input['items'] ?? [];
        if (!is_array($itemsInput) || empty($itemsInput)) {
            throw new \InvalidArgumentException('Vui lòng chọn ít nhất một dịch vụ hoặc tiện ích.');
        }

        $hotelId = $ctx['hotelId'];
        $roomId = $ctx['roomId'];
        $stayId = $ctx['stayId'];
        $guestNote = trim((string) ($input['guestNote'] ?? $input['guest_note'] ?? ''));
        $scheduledAt = trim((string) ($input['scheduledAt'] ?? $input['scheduled_at'] ?? ''));
        $voucherCode = strtoupper(trim((string) ($input['voucherCode'] ?? $input['voucher_code'] ?? '')));
        $requestedPayMethod = trim((string) ($input['paymentMethod'] ?? $input['payment_method'] ?? 'charge_to_room'));

        $createdList = $this->transaction(function () use (
            $hotelId,
            $roomId,
            $stayId,
            $ctx,
            $itemsInput,
            $guestNote,
            $scheduledAt,
            $voucherCode,
            $requestedPayMethod
        ) {
            $groupedByDept = [];
            $grandSubtotal = 0;
            $hasDnd = false;
            $hasCleanNow = false;

            foreach ($itemsInput as $line) {
                $serviceId = (int) ($line['serviceId'] ?? $line['service_id'] ?? 0);
                $quantity = max(1, min(50, (int) ($line['quantity'] ?? 1)));
                $optionId = !empty($line['optionId']) ? (int) $line['optionId'] : null;
                $lineNote = trim((string) ($line['note'] ?? ''));

                $svc = $this->db->table('services')
                    ->where('hotel_id', $hotelId)
                    ->where('id', $serviceId)
                    ->where('is_active', 1)
                    ->get()
                    ->getRowArray();
                if (!$svc) {
                    throw new \InvalidArgumentException('Một dịch vụ bạn chọn hiện không khả dụng.');
                }

                if ($svc['slug'] === 'khong-lam-phien') {
                    $hasDnd = true;
                }
                if ($svc['slug'] === 'don-phong-ngay') {
                    $hasCleanNow = true;
                }

                $unitPrice = (int) $svc['is_free'] ? 0 : (int) $svc['price'];
                $optionName = null;
                if ($optionId) {
                    $opt = $this->db->table('service_options')
                        ->where('hotel_id', $hotelId)
                        ->where('service_id', $serviceId)
                        ->where('id', $optionId)
                        ->where('is_active', 1)
                        ->get()
                        ->getRowArray();
                    if ($opt) {
                        $optionName = $opt['name_vi'];
                        if (!(int) $svc['is_free']) {
                            $unitPrice = max(0, $unitPrice + (int) $opt['price_delta']);
                        }
                    }
                }

                $lineTotal = $unitPrice * $quantity;
                $grandSubtotal += $lineTotal;
                $dept = (string) $svc['department_code'];

                $groupedByDept[$dept][] = [
                    'service' => $svc,
                    'optionName' => $optionName,
                    'quantity' => $quantity,
                    'unitPrice' => $unitPrice,
                    'lineTotal' => $lineTotal,
                    'note' => $lineNote,
                ];
            }

            $totalDiscount = 0;
            $appliedVoucher = null;
            if ($voucherCode !== '' && $grandSubtotal > 0) {
                $voucherService = new VoucherService($this->db);
                $calc = $voucherService->validateAndCalculate($hotelId, $voucherCode, $grandSubtotal, 'service');
                $totalDiscount = $calc['discountAmount'];
                $appliedVoucher = $voucherCode;
                $voucherService->incrementUsage($hotelId, $voucherCode);
            }

            $now = date('Y-m-d H:i:s');
            $remainingDiscount = $totalDiscount;
            $deptIndex = 0;
            $deptCount = count($groupedByDept);
            $createdRequests = [];
            $folioIncrement = 0;
            $reqService = new ServiceRequestService($this->db);

            foreach ($groupedByDept as $dept => $lines) {
                $deptIndex++;
                $deptSubtotal = array_sum(array_column($lines, 'lineTotal'));
                $deptDiscount = 0;
                if ($totalDiscount > 0 && $grandSubtotal > 0 && $deptSubtotal > 0) {
                    $deptDiscount = ($deptIndex === $deptCount)
                        ? min($deptSubtotal, $remainingDiscount)
                        : min($deptSubtotal, (int) floor($totalDiscount * $deptSubtotal / $grandSubtotal));
                    $remainingDiscount -= $deptDiscount;
                }
                $deptTotal = max(0, $deptSubtotal - $deptDiscount);

                $primarySvc = $lines[0]['service'];
                $reqType = (string) $primarySvc['service_type'];
                $slaMinutes = max(5, (int) $primarySvc['sla_minutes']);
                $priority = $reqType === 'maintenance' ? 'high' : 'normal';

                if ($deptTotal === 0) {
                    $payMethod = 'free';
                    $payStatus = 'not_required';
                } else {
                    $payMethod = in_array($requestedPayMethod, ['charge_to_room', 'vietqr_sepay', 'cash'], true)
                        ? $requestedPayMethod
                        : 'charge_to_room';
                    $payStatus = $payMethod === 'charge_to_room' ? 'charged_to_room' : 'unpaid';
                }

                $reqCode = 'HTX' . preg_replace('/[^A-Z0-9]/', '', strtoupper($ctx['roomNumber'])) . date('His') . random_int(10, 99);
                $slaDueAt = date('Y-m-d H:i:s', time() + $slaMinutes * 60);

                $this->db->table('service_requests')->insert([
                    'hotel_id' => $hotelId,
                    'request_code' => $reqCode,
                    'room_id' => $roomId,
                    'stay_id' => $stayId,
                    'department_code' => $dept,
                    'request_type' => $reqType,
                    'status' => 'pending',
                    'priority' => $priority,
                    'scheduled_at' => $scheduledAt !== '' ? date('Y-m-d H:i:s', strtotime($scheduledAt)) : null,
                    'guest_name_snapshot' => $ctx['guestName'],
                    'guest_note' => $guestNote !== '' ? $guestNote : null,
                    'payment_method' => $payMethod,
                    'payment_status' => $payStatus,
                    'voucher_code' => $deptDiscount > 0 ? $appliedVoucher : null,
                    'subtotal_amount' => $deptSubtotal,
                    'discount_amount' => $deptDiscount,
                    'total_amount' => $deptTotal,
                    'sla_due_at' => $slaDueAt,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                $requestId = (int) $this->db->insertID();

                foreach ($lines as $ln) {
                    $this->db->table('service_request_items')->insert([
                        'hotel_id' => $hotelId,
                        'request_id' => $requestId,
                        'service_id' => (int) $ln['service']['id'],
                        'service_name_vi' => $ln['service']['name_vi'],
                        'service_name_en' => $ln['service']['name_en'],
                        'option_name' => $ln['optionName'],
                        'quantity' => $ln['quantity'],
                        'unit_price' => $ln['unitPrice'],
                        'line_total' => $ln['lineTotal'],
                        'note' => $ln['note'] !== '' ? $ln['note'] : null,
                    ]);
                }

                $this->db->table('service_request_logs')->insert([
                    'hotel_id' => $hotelId,
                    'request_id' => $requestId,
                    'actor_type' => 'guest',
                    'actor_id' => null,
                    'actor_name' => $ctx['guestName'],
                    'from_status' => null,
                    'to_status' => 'pending',
                    'note' => "Khách gửi yêu cầu từ QR Phòng {$ctx['roomNumber']}",
                    'created_at' => $now,
                ]);

                if ($payMethod === 'charge_to_room' && $deptTotal > 0) {
                    $folioIncrement += $deptTotal;
                }

                $detail = $reqService->getDetail($hotelId, $requestId);
                if ($payMethod === 'vietqr_sepay' && $deptTotal > 0) {
                    $bank = (new TenantService($this->db))->getBankConfig($hotelId);
                    if ($bank['bank_code'] !== '' && $bank['account_no'] !== '') {
                        $detail['vietQrUrl'] = VietQrHelper::generateQrUrl(
                            $deptTotal,
                            $reqCode,
                            $bank['bank_code'],
                            $bank['account_no'],
                            $bank['account_name']
                        );
                        $detail['bankInfo'] = [
                            'bankCode' => $bank['bank_code'],
                            'accountNo' => $bank['account_no'],
                            'accountName' => $bank['account_name'],
                            'transferContent' => $reqCode,
                        ];
                    }
                }
                $createdRequests[] = $detail;
            }

            if ($folioIncrement > 0) {
                $this->db->query(
                    'UPDATE room_stays SET folio_total = folio_total + ?, updated_at = ? WHERE hotel_id = ? AND id = ?',
                    [$folioIncrement, $now, $hotelId, $stayId]
                );
            }

            if ($hasDnd) {
                $this->db->table('hotel_rooms')->where('id', $roomId)->update(['housekeeping_status' => 'dnd', 'updated_at' => $now]);
            } elseif ($hasCleanNow) {
                $this->db->table('hotel_rooms')->where('id', $roomId)->update(['housekeeping_status' => 'dirty', 'updated_at' => $now]);
            }

            return $createdRequests;
        });

        foreach ($createdList as $req) {
            NotificationHub::send($hotelId, 'service_request_created', [], $req, ['websocket']);
        }

        return [
            'requests' => $createdList,
            'count' => count($createdList),
        ];
    }

    public function listMyRequests(array $ctx): array
    {
        $rows = $this->db->table('service_requests sr')
            ->select('sr.*, r.room_number, r.display_name_vi, r.display_name_en, u.full_name AS assignee_name')
            ->join('hotel_rooms r', 'r.id = sr.room_id', 'left')
            ->join('users u', 'u.id = sr.assigned_to', 'left')
            ->where('sr.hotel_id', $ctx['hotelId'])
            ->where('sr.stay_id', $ctx['stayId'])
            ->orderBy('sr.created_at', 'DESC')
            ->get()
            ->getResultArray();

        $stay = $this->db->table('room_stays')
            ->where('hotel_id', $ctx['hotelId'])
            ->where('id', $ctx['stayId'])
            ->get()
            ->getRowArray();

        $items = (new ServiceRequestService($this->db))->hydrateRequests($ctx['hotelId'], $rows);
        $bank = (new TenantService($this->db))->getBankConfig($ctx['hotelId']);

        foreach ($items as &$item) {
            if ($item['paymentMethod'] === 'vietqr_sepay' && $item['paymentStatus'] === 'unpaid' && $item['totalAmount'] > 0 && $bank['bank_code'] !== '' && $bank['account_no'] !== '') {
                $item['vietQrUrl'] = VietQrHelper::generateQrUrl(
                    $item['totalAmount'],
                    $item['requestCode'],
                    $bank['bank_code'],
                    $bank['account_no'],
                    $bank['account_name']
                );
                $item['bankInfo'] = [
                    'bankCode' => $bank['bank_code'],
                    'accountNo' => $bank['account_no'],
                    'accountName' => $bank['account_name'],
                    'transferContent' => $item['requestCode'],
                ];
            }
        }
        unset($item);

        $folioTotal = (int) ($stay['folio_total'] ?? 0);
        $folioPaid = (int) ($stay['folio_paid'] ?? 0);

        return [
            'stay' => [
                'stayId' => $ctx['stayId'],
                'roomNumber' => $ctx['roomNumber'],
                'guestName' => $ctx['guestName'],
                'folioTotal' => $folioTotal,
                'folioPaid' => $folioPaid,
                'folioBalance' => max(0, $folioTotal - $folioPaid),
            ],
            'items' => $items,
        ];
    }

    public function cancelRequest(array $ctx, string $requestCode): array
    {
        return $this->transaction(function () use ($ctx, $requestCode) {
            $req = $this->db->table('service_requests')
                ->where('hotel_id', $ctx['hotelId'])
                ->where('stay_id', $ctx['stayId'])
                ->where('request_code', $requestCode)
                ->get()
                ->getRowArray();

            if (!$req) {
                throw new \RuntimeException('Không tìm thấy yêu cầu dịch vụ của phòng bạn.');
            }
            if ($req['status'] !== 'pending') {
                throw new \InvalidArgumentException('Yêu cầu đã được bộ phận tiếp nhận nên không thể tự hủy. Vui lòng gọi Lễ tân để được hỗ trợ.');
            }

            $now = date('Y-m-d H:i:s');
            $update = [
                'status' => 'cancelled',
                'cancelled_at' => $now,
                'updated_at' => $now,
            ];

            if ($req['payment_status'] === 'charged_to_room' && (int) $req['total_amount'] > 0) {
                $this->db->query(
                    'UPDATE room_stays SET folio_total = GREATEST(0, CAST(folio_total AS SIGNED) - ?), updated_at = ? WHERE hotel_id = ? AND id = ?',
                    [(int) $req['total_amount'], $now, $ctx['hotelId'], $ctx['stayId']]
                );
                $update['payment_status'] = 'refunded';
            }

            $this->db->table('service_requests')->where('id', (int) $req['id'])->update($update);

            $this->db->table('service_request_logs')->insert([
                'hotel_id' => $ctx['hotelId'],
                'request_id' => (int) $req['id'],
                'actor_type' => 'guest',
                'actor_id' => null,
                'actor_name' => $ctx['guestName'] ?: ('Phòng ' . $ctx['roomNumber']),
                'from_status' => 'pending',
                'to_status' => 'cancelled',
                'note' => 'Khách tự hủy yêu cầu trước khi tiếp nhận',
                'created_at' => $now,
            ]);

            return [
                'requestCode' => $requestCode,
                'status' => 'cancelled',
            ];
        });
    }

    public function submitReview(array $ctx, string $requestCode, int $rating, string $comment = ''): array
    {
        if ($rating < 1 || $rating > 5) {
            throw new \InvalidArgumentException('Điểm đánh giá phải từ 1 đến 5 sao.');
        }

        $req = $this->db->table('service_requests')
            ->where('hotel_id', $ctx['hotelId'])
            ->where('stay_id', $ctx['stayId'])
            ->where('request_code', $requestCode)
            ->get()
            ->getRowArray();

        if (!$req) {
            throw new \RuntimeException('Không tìm thấy đơn dịch vụ của phòng bạn.');
        }
        if ($req['status'] !== 'completed') {
            throw new \InvalidArgumentException('Chỉ có thể đánh giá sau khi dịch vụ đã hoàn tất.');
        }

        $exist = $this->db->table('service_reviews')->where('request_id', (int) $req['id'])->get()->getRowArray();
        if ($exist) {
            throw new \InvalidArgumentException('Bạn đã đánh giá đơn dịch vụ này rồi.');
        }

        $isLowAlert = $rating <= 3 ? 1 : 0;
        $now = date('Y-m-d H:i:s');

        $this->db->table('service_reviews')->insert([
            'hotel_id' => $ctx['hotelId'],
            'request_id' => (int) $req['id'],
            'stay_id' => $ctx['stayId'],
            'room_id' => $ctx['roomId'],
            'rating' => $rating,
            'comment' => trim($comment) !== '' ? trim($comment) : null,
            'is_low_alert' => $isLowAlert,
            'created_at' => $now,
        ]);

        $review = [
            'id' => (int) $this->db->insertID(),
            'requestCode' => $requestCode,
            'roomNumber' => $ctx['roomNumber'],
            'rating' => $rating,
            'comment' => trim($comment),
            'isLowAlert' => (bool) $isLowAlert,
            'createdAt' => $now,
        ];

        if ($isLowAlert) {
            NotificationHub::send($ctx['hotelId'], 'low_rating_alert', [], $review, ['websocket']);
        }

        return $review;
    }

    private function verifySessionForStay(int $hotelId, int $stayId, string $sessionToken): bool
    {
        if (!preg_match('/^[a-f0-9]{64}$/D', $sessionToken)) {
            return false;
        }
        return $this->db->table('guest_sessions')
            ->where('hotel_id', $hotelId)
            ->where('stay_id', $stayId)
            ->where('token_hash', hash('sha256', $sessionToken))
            ->where('expires_at >', gmdate('Y-m-d H:i:s'))
            ->countAllResults() > 0;
    }
}
