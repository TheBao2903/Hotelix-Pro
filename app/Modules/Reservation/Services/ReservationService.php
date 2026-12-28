<?php

namespace App\Modules\Reservation\Services;

use App\Core\BaseService;
use App\Libraries\VietQrHelper;
use App\Modules\Notification\Services\NotificationHub;
use App\Modules\Room\Services\RoomService;
use App\Modules\Tenant\Services\TenantService;
use App\Modules\Voucher\Services\VoucherService;

class ReservationService extends BaseService
{
    public function checkAvailability(int $hotelId, string $checkInDate, string $checkOutDate, int $guests = 2, ?int $roomTypeId = null): array
    {
        $inTs = strtotime($checkInDate);
        $outTs = strtotime($checkOutDate);
        if (!$inTs || !$outTs || $outTs <= $inTs) {
            throw new \InvalidArgumentException('Ngày nhận phòng và ngày trả phòng không hợp lệ.');
        }

        $nights = max(1, (int) round(($outTs - $inTs) / 86400));
        if ($nights > 30) {
            throw new \InvalidArgumentException('Thời gian đặt phòng trực tuyến tối đa 30 đêm.');
        }

        $depositPercent = (int) (new TenantService())->getSetting($hotelId, 'deposit_percent', 30);
        $roomTypes = (new RoomService())->getRoomTypes($hotelId, true);

        $availableItems = [];
        foreach ($roomTypes as $rt) {
            if ($roomTypeId !== null && $rt['id'] !== $roomTypeId) {
                continue;
            }
            if ($guests > $rt['maxGuests']) {
                continue;
            }

            $totalOperational = (int) $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelId)
                ->where('room_type_id', $rt['id'])
                ->where('location_type', 'room')
                ->where('is_active', 1)
                ->where('housekeeping_status !=', 'maintenance')
                ->countAllResults();

            $bookedCount = (int) $this->db->table('reservations')
                ->where('hotel_id', $hotelId)
                ->where('room_type_id', $rt['id'])
                ->whereIn('status', ['pending', 'confirmed', 'checked_in'])
                ->where('check_in_date <', $checkOutDate)
                ->where('check_out_date >', $checkInDate)
                ->countAllResults();

            $walkInOverlap = (int) $this->db->table('room_stays s')
                ->join('hotel_rooms r', 'r.id = s.room_id')
                ->where('s.hotel_id', $hotelId)
                ->where('r.room_type_id', $rt['id'])
                ->where('s.status', 'active')
                ->where('s.reservation_id', null)
                ->where('DATE(s.check_in_at) <', $checkOutDate)
                ->where('DATE(s.expected_check_out_at) >', $checkInDate)
                ->countAllResults();

            $availableCount = max(0, $totalOperational - $bookedCount - $walkInOverlap);
            $subtotal = $rt['basePrice'] * $nights;
            $depositAmount = (int) round($subtotal * $depositPercent / 100);

            $availableItems[] = array_merge($rt, [
                'availableCount' => $availableCount,
                'nights' => $nights,
                'subtotal' => $subtotal,
                'depositPercent' => $depositPercent,
                'depositAmount' => $depositAmount,
            ]);
        }

        return [
            'checkInDate' => date('Y-m-d', $inTs),
            'checkOutDate' => date('Y-m-d', $outTs),
            'nights' => $nights,
            'guests' => $guests,
            'roomTypes' => $availableItems,
        ];
    }

    public function create(int $hotelId, array $input): array
    {
        $roomTypeId = (int) ($input['roomTypeId'] ?? $input['room_type_id'] ?? 0);
        $checkInDate = trim((string) ($input['checkInDate'] ?? $input['check_in_date'] ?? ''));
        $checkOutDate = trim((string) ($input['checkOutDate'] ?? $input['check_out_date'] ?? ''));
        $guestsCount = max(1, (int) ($input['guestsCount'] ?? $input['guests_count'] ?? 2));
        $guestName = trim((string) ($input['guestName'] ?? $input['guest_name'] ?? ''));
        $guestPhone = trim((string) ($input['guestPhone'] ?? $input['guest_phone'] ?? ''));
        $guestEmail = trim((string) ($input['guestEmail'] ?? $input['guest_email'] ?? ''));
        $specialRequests = trim((string) ($input['specialRequests'] ?? $input['special_requests'] ?? ''));
        $voucherCode = strtoupper(trim((string) ($input['voucherCode'] ?? $input['voucher_code'] ?? '')));
        $paymentMethod = in_array($input['paymentMethod'] ?? '', ['vietqr_sepay', 'pay_at_hotel'], true)
            ? (string) $input['paymentMethod']
            : 'vietqr_sepay';
        $preorderedInput = $input['preorderedServices'] ?? $input['preordered_services'] ?? [];
        if (!is_array($preorderedInput)) {
            $preorderedInput = [];
        }

        if ($roomTypeId <= 0 || $guestName === '' || $guestPhone === '') {
            throw new \InvalidArgumentException('Vui lòng điền đầy đủ hạng phòng, họ tên và số điện thoại.');
        }

        $result = $this->transaction(function () use (
            $hotelId,
            $roomTypeId,
            $checkInDate,
            $checkOutDate,
            $guestsCount,
            $guestName,
            $guestPhone,
            $guestEmail,
            $specialRequests,
            $voucherCode,
            $paymentMethod,
            $preorderedInput
        ) {
            $availability = $this->checkAvailability($hotelId, $checkInDate, $checkOutDate, $guestsCount, $roomTypeId);
            $matched = $availability['roomTypes'][0] ?? null;
            if (!$matched || $matched['availableCount'] < 1) {
                throw new \InvalidArgumentException('Hạng phòng bạn chọn đã hết phòng trống trong khoảng ngày này.');
            }

            $preorderedItems = [];
            $addonsSubtotal = 0;
            foreach ($preorderedInput as $addon) {
                $svcId = (int) ($addon['serviceId'] ?? $addon['service_id'] ?? 0);
                $qty = max(1, min(20, (int) ($addon['quantity'] ?? 1)));
                if ($svcId <= 0) {
                    continue;
                }
                $svcRow = $this->db->table('services')
                    ->where('hotel_id', $hotelId)
                    ->where('id', $svcId)
                    ->where('is_active', 1)
                    ->get()
                    ->getRowArray();
                if (!$svcRow) {
                    continue;
                }
                $unitPrice = (int) $svcRow['price'];
                $lineTotal = $unitPrice * $qty;
                $addonsSubtotal += $lineTotal;
                $preorderedItems[] = [
                    'serviceId' => (int) $svcRow['id'],
                    'slug' => (string) $svcRow['slug'],
                    'nameVi' => (string) $svcRow['name_vi'],
                    'nameEn' => (string) ($svcRow['name_en'] ?: $svcRow['name_vi']),
                    'unitPrice' => $unitPrice,
                    'quantity' => $qty,
                    'lineTotal' => $lineTotal,
                ];
            }

            $roomSubtotal = (int) $matched['subtotal'];
            $subtotal = $roomSubtotal + $addonsSubtotal;
            $discountAmount = 0;
            $appliedVoucher = null;

            if ($voucherCode !== '') {
                $voucherService = new VoucherService($this->db);
                $calc = $voucherService->validateAndCalculate($hotelId, $voucherCode, $subtotal, 'reservation');
                $discountAmount = $calc['discountAmount'];
                $appliedVoucher = $voucherCode;
                $voucherService->incrementUsage($hotelId, $voucherCode);
            }

            $totalAmount = max(0, $subtotal - $discountAmount);
            $depositPercent = (int) $matched['depositPercent'];
            $depositAmount = $paymentMethod === 'vietqr_sepay'
                ? (int) round($totalAmount * $depositPercent / 100)
                : 0;

            $bookingCode = 'HTX' . date('ymd') . str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
            $now = date('Y-m-d H:i:s');

            $this->db->table('reservations')->insert([
                'hotel_id' => $hotelId,
                'booking_code' => $bookingCode,
                'room_type_id' => $roomTypeId,
                'guest_name' => $guestName,
                'guest_phone' => $guestPhone,
                'guest_email' => $guestEmail !== '' ? $guestEmail : null,
                'guests_count' => $guestsCount,
                'check_in_date' => $availability['checkInDate'],
                'check_out_date' => $availability['checkOutDate'],
                'nights' => $availability['nights'],
                'voucher_code' => $appliedVoucher,
                'subtotal_amount' => $subtotal,
                'discount_amount' => $discountAmount,
                'total_amount' => $totalAmount,
                'deposit_amount' => $depositAmount,
                'payment_method' => $paymentMethod,
                'payment_status' => 'unpaid',
                'status' => 'pending',
                'special_requests' => $specialRequests !== '' ? $specialRequests : null,
                'preordered_services' => !empty($preorderedItems) ? json_encode($preorderedItems, JSON_UNESCAPED_UNICODE) : null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $id = (int) $this->db->insertID();
            return $this->getDetailById($hotelId, $id);
        });

        NotificationHub::send($hotelId, 'reservation_created', [], $result, ['websocket']);
        return $result;
    }

    public function lookup(int $hotelId, string $code = '', string $phone = ''): ?array
    {
        $builder = $this->db->table('reservations')->where('hotel_id', $hotelId);
        if ($code !== '') {
            $builder->where('booking_code', strtoupper(trim($code)));
        } elseif ($phone !== '') {
            $builder->where('guest_phone', trim($phone));
        } else {
            return null;
        }

        $row = $builder->orderBy('id', 'DESC')->get()->getRowArray();
        if (!$row) {
            return null;
        }
        return $this->getDetailById($hotelId, (int) $row['id']);
    }

    public function adminList(int $hotelId, array $filters = []): array
    {
        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(5, (int) ($filters['page_size'] ?? 15)));

        $builder = $this->db->table('reservations r')
            ->select('r.*, rt.name_vi AS room_type_name, hr.room_number AS assigned_room_number')
            ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
            ->join('hotel_rooms hr', 'hr.id = r.assigned_room_id', 'left')
            ->where('r.hotel_id', $hotelId);

        if (!empty($filters['status']) && $filters['status'] !== 'all') {
            $builder->where('r.status', (string) $filters['status']);
        }
        if (!empty($filters['payment_status']) && $filters['payment_status'] !== 'all') {
            $builder->where('r.payment_status', (string) $filters['payment_status']);
        }
        if (!empty($filters['date'])) {
            $builder->where('r.check_in_date', (string) $filters['date']);
        }
        if (!empty($filters['q'])) {
            $q = trim((string) $filters['q']);
            $builder->groupStart()
                ->like('r.booking_code', $q)
                ->orLike('r.guest_name', $q)
                ->orLike('r.guest_phone', $q)
                ->groupEnd();
        }

        $total = $builder->countAllResults(false);
        $rows = $builder->orderBy('r.id', 'DESC')->limit($pageSize, ($page - 1) * $pageSize)->get()->getResultArray();

        $paidMap = [];
        $resIds = array_map(static fn ($r) => (int) $r['id'], $rows);
        if (!empty($resIds)) {
            $paidRows = $this->db->table('payments')
                ->select('reference_id, COALESCE(SUM(amount), 0) AS sum_val')
                ->where('hotel_id', $hotelId)
                ->where('reference_type', 'reservation')
                ->where('payment_status', 'success')
                ->where('transfer_type', 'in')
                ->whereIn('reference_id', $resIds)
                ->groupBy('reference_id')
                ->get()
                ->getResultArray();
            foreach ($paidRows as $pr) {
                $paidMap[(int) $pr['reference_id']] = (int) $pr['sum_val'];
            }
        }

        $today = date('Y-m-d');
        $metrics = [
            'todayArrivals' => (int) $this->db->table('reservations')
                ->where('hotel_id', $hotelId)
                ->where('check_in_date', $today)
                ->whereIn('status', ['pending', 'confirmed', 'checked_in'])
                ->countAllResults(),
            'pendingCount' => (int) $this->db->table('reservations')
                ->where('hotel_id', $hotelId)
                ->where('status', 'pending')
                ->countAllResults(),
            'confirmedCount' => (int) $this->db->table('reservations')
                ->where('hotel_id', $hotelId)
                ->where('status', 'confirmed')
                ->countAllResults(),
            'checkedInCount' => (int) $this->db->table('reservations')
                ->where('hotel_id', $hotelId)
                ->where('status', 'checked_in')
                ->countAllResults(),
            'unpaidDepositCount' => (int) $this->db->table('reservations')
                ->where('hotel_id', $hotelId)
                ->where('payment_method', 'vietqr_sepay')
                ->where('payment_status', 'unpaid')
                ->whereIn('status', ['pending', 'confirmed'])
                ->countAllResults(),
        ];

        return [
            'items' => array_map(fn (array $r) => $this->presentRow($r, $paidMap[(int) $r['id']] ?? null), $rows),
            'total' => $total,
            'page' => $page,
            'pageSize' => $pageSize,
            'metrics' => $metrics,
        ];
    }

    public function getDetailById(int $hotelId, int $id): array
    {
        $row = $this->db->table('reservations r')
            ->select('r.*, rt.name_vi AS room_type_name, rt.name_en AS room_type_name_en, hr.room_number AS assigned_room_number')
            ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
            ->join('hotel_rooms hr', 'hr.id = r.assigned_room_id', 'left')
            ->where('r.hotel_id', $hotelId)
            ->where('r.id', $id)
            ->get()
            ->getRowArray();

        if (!$row) {
            throw new \RuntimeException('Không tìm thấy đơn đặt phòng.');
        }

        $data = $this->presentRow($row);
        $data['vietQrUrl'] = null;

        if ($row['payment_method'] === 'vietqr_sepay' && (int) $row['deposit_amount'] > 0) {
            $bank = (new TenantService())->getBankConfig($hotelId);
            if ($bank['bank_code'] !== '' && $bank['account_no'] !== '') {
                $data['vietQrUrl'] = VietQrHelper::generateQrUrl(
                    (int) $row['deposit_amount'],
                    $row['booking_code'],
                    $bank['bank_code'],
                    $bank['account_no'],
                    $bank['account_name']
                );
                $data['bankInfo'] = [
                    'bankCode' => $bank['bank_code'],
                    'accountNo' => $bank['account_no'],
                    'accountName' => $bank['account_name'],
                    'transferContent' => $row['booking_code'],
                ];
            }
        }

        $occupiedRoomIds = array_map(
            static fn ($s) => (int) $s['room_id'],
            $this->db->table('room_stays')->select('room_id')->where('hotel_id', $hotelId)->where('status', 'active')->get()->getResultArray()
        );

        $vacantBuilder = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('room_type_id', (int) $row['room_type_id'])
            ->where('location_type', 'room')
            ->where('is_active', 1)
            ->where('housekeeping_status !=', 'maintenance');
        if (!empty($occupiedRoomIds)) {
            $vacantBuilder->whereNotIn('id', $occupiedRoomIds);
        }
        $data['vacantRooms'] = array_map(static fn ($rm) => [
            'id' => (int) $rm['id'],
            'roomNumber' => $rm['room_number'],
            'displayNameVi' => $rm['display_name_vi'],
            'housekeepingStatus' => $rm['housekeeping_status'],
        ], $vacantBuilder->orderBy('room_number', 'ASC')->get()->getResultArray());

        $payRows = $this->db->table('payments p')
            ->select('p.*, u.full_name AS actor_name')
            ->join('users u', 'u.id = p.created_by', 'left')
            ->where('p.hotel_id', $hotelId)
            ->where('p.reference_type', 'reservation')
            ->where('p.reference_id', $id)
            ->orderBy('p.id', 'DESC')
            ->get()
            ->getResultArray();

        $paidTotal = 0;
        foreach ($payRows as $p) {
            if ($p['payment_status'] === 'success' && $p['transfer_type'] === 'in') {
                $paidTotal += (int) $p['amount'];
            }
        }
        $data['paidAmount'] = $paidTotal > 0 ? $paidTotal : ($row['payment_status'] === 'paid' ? (int) $row['total_amount'] : ($row['payment_status'] === 'deposit_paid' ? (int) $row['deposit_amount'] : 0));
        $data['balanceDue'] = max(0, (int) $row['total_amount'] - $data['paidAmount']);

        $data['paymentHistory'] = array_map(static fn ($p) => [
            'id' => (int) $p['id'],
            'paymentCode' => $p['payment_code'],
            'amount' => (int) $p['amount'],
            'paymentMethod' => $p['payment_method'],
            'paymentStatus' => $p['payment_status'],
            'transactionContent' => $p['transaction_content'] ?? '',
            'sourceLabel' => !empty($p['provider_tx_id']) ? 'SePay tự động' : 'Lễ tân đối soát',
            'actorName' => $p['actor_name'] ?? 'Hệ thống SePay',
            'paidAt' => $p['paid_at'] ?? $p['created_at'],
        ], $payRows);

        return $data;
    }

    public function updateStatus(int $hotelId, int $id, array $input, int $staffId): array
    {
        $row = $this->db->table('reservations')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();
        if (!$row) {
            throw new \RuntimeException('Không tìm thấy đơn đặt phòng.');
        }

        $now = date('Y-m-d H:i:s');
        $update = ['updated_at' => $now];

        if (!empty($input['status'])) {
            $nextStatus = (string) $input['status'];
            if (!in_array($nextStatus, ['pending', 'confirmed', 'checked_in', 'completed', 'cancelled'], true)) {
                throw new \InvalidArgumentException('Trạng thái đặt phòng không hợp lệ.');
            }
            $update['status'] = $nextStatus;
        }

        if (!empty($input['paymentStatus'])) {
            $nextPay = (string) $input['paymentStatus'];
            $recordedMethod = in_array($input['paymentMethod'] ?? '', ['vietqr_sepay', 'cash', 'card'], true)
                ? (string) $input['paymentMethod']
                : 'vietqr_sepay';
            if (in_array($nextPay, ['unpaid', 'deposit_paid', 'paid', 'refunded'], true)) {
                $update['payment_status'] = $nextPay;
                if ($nextPay === 'deposit_paid' && $row['payment_status'] === 'unpaid' && (int) $row['deposit_amount'] > 0) {
                    $this->db->table('payments')->insert([
                        'hotel_id' => $hotelId,
                        'reference_type' => 'reservation',
                        'reference_id' => $id,
                        'payment_code' => 'DEP-' . $row['booking_code'] . '-' . time(),
                        'amount' => (int) $row['deposit_amount'],
                        'payment_method' => $recordedMethod,
                        'payment_status' => 'success',
                        'transfer_type' => 'in',
                        'transaction_content' => $row['booking_code'] . ' - Lễ tân đối soát nhận cọc',
                        'paid_at' => $now,
                        'created_by' => $staffId,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                } elseif ($nextPay === 'paid' && $row['payment_status'] !== 'paid') {
                    $paidSumRow = $this->db->table('payments')
                        ->selectSum('amount', 'sum_val')
                        ->where('hotel_id', $hotelId)
                        ->where('reference_type', 'reservation')
                        ->where('reference_id', $id)
                        ->where('payment_status', 'success')
                        ->where('transfer_type', 'in')
                        ->get()
                        ->getRowArray();
                    $alreadyPaid = (int) ($paidSumRow['sum_val'] ?? 0);
                    if ($alreadyPaid === 0 && $row['payment_status'] === 'deposit_paid') {
                        $alreadyPaid = (int) $row['deposit_amount'];
                    }
                    $remaining = max(0, (int) $row['total_amount'] - $alreadyPaid);
                    if ($remaining > 0) {
                        $this->db->table('payments')->insert([
                            'hotel_id' => $hotelId,
                            'reference_type' => 'reservation',
                            'reference_id' => $id,
                            'payment_code' => 'FULL-' . $row['booking_code'] . '-' . time(),
                            'amount' => $remaining,
                            'payment_method' => $recordedMethod,
                            'payment_status' => 'success',
                            'transfer_type' => 'in',
                            'transaction_content' => $row['booking_code'] . ' - Thu thêm tiền phòng đủ 100%',
                            'paid_at' => $now,
                            'created_by' => $staffId,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                    }
                }
            }
        }

        if (isset($input['cancelReason'])) {
            $update['cancel_reason'] = trim((string) $input['cancelReason']);
        }

        $this->db->table('reservations')->where('hotel_id', $hotelId)->where('id', $id)->update($update);
        return $this->getDetailById($hotelId, $id);
    }

    public function convertToCheckIn(int $hotelId, int $reservationId, int $roomId, int $staffId): array
    {
        $row = $this->db->table('reservations')->where('hotel_id', $hotelId)->where('id', $reservationId)->get()->getRowArray();
        if (!$row) {
            throw new \RuntimeException('Không tìm thấy đơn đặt phòng.');
        }
        if (in_array($row['status'], ['checked_in', 'completed', 'cancelled'], true)) {
            throw new \InvalidArgumentException('Đơn đặt phòng này không thể chuyển Check-in.');
        }

        return (new RoomService($this->db))->checkIn($hotelId, $roomId, [
            'reservationId' => $reservationId,
            'guestName' => $row['guest_name'],
            'guestPhone' => $row['guest_phone'],
            'guestCount' => (int) $row['guests_count'],
            'expectedCheckOutAt' => $row['check_out_date'] . ' 12:00:00',
            'notes' => (string) ($row['special_requests'] ?? ''),
        ], $staffId);
    }

    private function presentRow(array $r, ?int $paidRaw = null): array
    {
        $preordered = [];
        if (!empty($r['preordered_services'])) {
            $decoded = json_decode((string) $r['preordered_services'], true);
            if (is_array($decoded)) {
                $preordered = $decoded;
            }
        }
        $addonsSubtotal = 0;
        foreach ($preordered as $item) {
            $addonsSubtotal += (int) ($item['lineTotal'] ?? 0);
        }

        $totalAmount = (int) $r['total_amount'];
        $depositAmount = (int) $r['deposit_amount'];
        $paidAmount = $paidRaw ?? 0;
        if ($paidAmount === 0) {
            if ($r['payment_status'] === 'paid') {
                $paidAmount = $totalAmount;
            } elseif ($r['payment_status'] === 'deposit_paid') {
                $paidAmount = $depositAmount;
            }
        }

        return [
            'id' => (int) $r['id'],
            'bookingCode' => $r['booking_code'],
            'roomTypeId' => (int) $r['room_type_id'],
            'roomTypeName' => $r['room_type_name'] ?? '',
            'roomTypeNameEn' => $r['room_type_name_en'] ?? ($r['room_type_name'] ?? ''),
            'assignedRoomId' => $r['assigned_room_id'] ? (int) $r['assigned_room_id'] : null,
            'assignedRoomNumber' => $r['assigned_room_number'] ?? null,
            'guestName' => $r['guest_name'],
            'guestPhone' => $r['guest_phone'],
            'guestEmail' => $r['guest_email'] ?? '',
            'guestsCount' => (int) $r['guests_count'],
            'checkInDate' => $r['check_in_date'],
            'checkOutDate' => $r['check_out_date'],
            'nights' => (int) $r['nights'],
            'voucherCode' => $r['voucher_code'],
            'subtotalAmount' => (int) $r['subtotal_amount'],
            'addonsSubtotal' => $addonsSubtotal,
            'roomSubtotal' => max(0, (int) $r['subtotal_amount'] - $addonsSubtotal),
            'discountAmount' => (int) $r['discount_amount'],
            'totalAmount' => $totalAmount,
            'depositAmount' => $depositAmount,
            'paidAmount' => $paidAmount,
            'balanceDue' => max(0, $totalAmount - $paidAmount),
            'paymentMethod' => $r['payment_method'],
            'paymentStatus' => $r['payment_status'],
            'status' => $r['status'],
            'specialRequests' => $r['special_requests'] ?? '',
            'preorderedServices' => $preordered,
            'cancelReason' => $r['cancel_reason'] ?? '',
            'createdAt' => $r['created_at'],
        ];
    }
}
