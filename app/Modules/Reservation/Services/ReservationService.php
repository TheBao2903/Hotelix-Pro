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
    public function releaseExpiredHolds(int $hotelId): void
    {
        $now = date('Y-m-d H:i:s');
        $this->db->table('reservations')
            ->where('hotel_id', $hotelId)
            ->where('status', 'pending')
            ->where('payment_status', 'unpaid')
            ->where('hold_expires_at IS NOT NULL', null, false)
            ->where('hold_expires_at <', $now)
            ->update([
                'status' => 'cancelled',
                'assigned_room_id' => null,
                'hold_expires_at' => null,
                'cancel_reason' => 'Hết thời gian giữ phòng 10 phút chưa thanh toán',
                'updated_at' => $now,
            ]);
    }

    public function listVacantRooms(int $hotelId, int $nights = 1, int $guests = 1): array
    {
        $this->releaseExpiredHolds($hotelId);
        $nights = max(1, min(30, $nights));
        $guests = max(1, min(10, $guests));
        $now = date('Y-m-d H:i:s');
        $checkInDate = date('Y-m-d');
        $checkOutDate = date('Y-m-d', strtotime("+{$nights} days"));

        $occupiedIds = array_map(
            static fn ($r) => (int) $r['room_id'],
            $this->db->table('room_stays')
                ->select('room_id')
                ->where('hotel_id', $hotelId)
                ->where('status', 'active')
                ->get()
                ->getResultArray()
        );

        $heldIds = array_map(
            static fn ($r) => (int) $r['assigned_room_id'],
            $this->db->table('reservations')
                ->select('assigned_room_id')
                ->where('hotel_id', $hotelId)
                ->where('assigned_room_id IS NOT NULL', null, false)
                ->whereIn('status', ['pending', 'confirmed'])
                ->where('hold_expires_at >', $now)
                ->get()
                ->getResultArray()
        );

        $blockedIds = array_values(array_unique(array_merge($occupiedIds, $heldIds)));

        $builder = $this->db->table('hotel_rooms r')
            ->select('r.*, z.name_vi AS zone_name_vi, z.name_en AS zone_name_en, z.floor_number, rt.slug AS rt_slug, rt.name_vi AS rt_name_vi, rt.name_en AS rt_name_en, rt.area_sqm, rt.max_guests, rt.bed_type_vi, rt.bed_type_en, rt.view_vi, rt.view_en, rt.base_price, rt.amenities, rt.images, rt.description_vi, rt.description_en')
            ->join('hotel_zones z', 'z.id = r.zone_id', 'left')
            ->join('room_types rt', 'rt.id = r.room_type_id', 'inner')
            ->where('r.hotel_id', $hotelId)
            ->where('r.location_type', 'room')
            ->where('r.is_active', 1)
            ->where('r.housekeeping_status', 'clean')
            ->where('rt.is_active', 1)
            ->where('rt.max_guests >=', $guests);

        if (!empty($blockedIds)) {
            $builder->whereNotIn('r.id', $blockedIds);
        }

        $rows = $builder->orderBy('rt.sort_order', 'ASC')->orderBy('r.room_number', 'ASC')->get()->getResultArray();

        $rooms = array_map(static function (array $r) use ($nights): array {
            $basePrice = (int) $r['base_price'];
            return [
                'id' => (int) $r['id'],
                'roomNumber' => $r['room_number'],
                'displayNameVi' => $r['display_name_vi'],
                'displayNameEn' => $r['display_name_en'],
                'zoneNameVi' => $r['zone_name_vi'] ?? '',
                'zoneNameEn' => $r['zone_name_en'] ?? '',
                'floorNumber' => (int) ($r['floor_number'] ?? 0),
                'roomTypeId' => (int) $r['room_type_id'],
                'roomTypeSlug' => $r['rt_slug'],
                'roomTypeNameVi' => $r['rt_name_vi'],
                'roomTypeNameEn' => $r['rt_name_en'],
                'areaSqm' => (int) $r['area_sqm'],
                'maxGuests' => (int) $r['max_guests'],
                'bedTypeVi' => $r['bed_type_vi'],
                'bedTypeEn' => $r['bed_type_en'],
                'viewVi' => $r['view_vi'],
                'viewEn' => $r['view_en'],
                'basePrice' => $basePrice,
                'totalAmount' => $basePrice * $nights,
                'nights' => $nights,
                'amenities' => json_decode((string) ($r['amenities'] ?? '[]'), true) ?? [],
                'images' => json_decode((string) ($r['images'] ?? '[]'), true) ?? [],
                'descriptionVi' => $r['description_vi'] ?? '',
                'descriptionEn' => $r['description_en'] ?? '',
            ];
        }, $rows);

        return [
            'checkInDate' => $checkInDate,
            'checkOutDate' => $checkOutDate,
            'nights' => $nights,
            'guests' => $guests,
            'totalVacant' => count($rooms),
            'rooms' => $rooms,
        ];
    }

    public function checkAvailability(int $hotelId, string $checkInDate, string $checkOutDate, int $guests = 2, ?int $roomTypeId = null): array
    {
        $this->releaseExpiredHolds($hotelId);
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
        $this->releaseExpiredHolds($hotelId);
        $preferredRoomId = !empty($input['preferredRoomId']) ? (int) $input['preferredRoomId'] : (!empty($input['preferred_room_id']) ? (int) $input['preferred_room_id'] : null);
        $roomTypeId = (int) ($input['roomTypeId'] ?? $input['room_type_id'] ?? 0);
        $checkInDate = trim((string) ($input['checkInDate'] ?? $input['check_in_date'] ?? ''));
        $checkOutDate = trim((string) ($input['checkOutDate'] ?? $input['check_out_date'] ?? ''));
        $guestsCount = max(1, (int) ($input['guestsCount'] ?? $input['guests_count'] ?? 2));
        $guestName = trim((string) ($input['guestName'] ?? $input['guest_name'] ?? ''));
        $guestPhone = trim((string) ($input['guestPhone'] ?? $input['guest_phone'] ?? ''));
        $guestEmail = trim((string) ($input['guestEmail'] ?? $input['guest_email'] ?? ''));
        $guestIdNumber = trim((string) ($input['guestIdNumber'] ?? $input['guest_id_number'] ?? ''));
        $specialRequests = trim((string) ($input['specialRequests'] ?? $input['special_requests'] ?? ''));
        $voucherCode = strtoupper(trim((string) ($input['voucherCode'] ?? $input['voucher_code'] ?? '')));
        $bookingSource = in_array($input['bookingSource'] ?? $input['booking_source'] ?? '', ['web', 'kiosk_qr', 'front_desk'], true)
            ? (string) ($input['bookingSource'] ?? $input['booking_source'])
            : ($preferredRoomId ? 'kiosk_qr' : 'web');
        $paymentPlan = in_array($input['paymentPlan'] ?? $input['payment_plan'] ?? '', ['deposit', 'full'], true)
            ? (string) ($input['paymentPlan'] ?? $input['payment_plan'])
            : ($bookingSource === 'kiosk_qr' ? 'full' : 'deposit');
        $paymentMethod = in_array($input['paymentMethod'] ?? '', ['vietqr_sepay', 'pay_at_hotel'], true)
            ? (string) $input['paymentMethod']
            : 'vietqr_sepay';
        if ($bookingSource === 'kiosk_qr') {
            $paymentMethod = 'vietqr_sepay';
            $paymentPlan = 'full';
        }
        $preorderedInput = $input['preorderedServices'] ?? $input['preordered_services'] ?? [];
        if (!is_array($preorderedInput)) {
            $preorderedInput = [];
        }

        if ($preferredRoomId && $roomTypeId <= 0) {
            $prefRoom = $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelId)
                ->where('id', $preferredRoomId)
                ->where('location_type', 'room')
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
            if (!$prefRoom) {
                throw new \InvalidArgumentException('Phòng bạn chọn không tồn tại hoặc đã ngừng hoạt động.');
            }
            $roomTypeId = (int) $prefRoom['room_type_id'];
        }

        if ($roomTypeId <= 0 || $guestName === '' || $guestPhone === '') {
            throw new \InvalidArgumentException('Vui lòng điền đầy đủ hạng phòng, họ tên và số điện thoại.');
        }

        $result = $this->transaction(function () use (
            $hotelId,
            $roomTypeId,
            $preferredRoomId,
            $checkInDate,
            $checkOutDate,
            $guestsCount,
            $guestName,
            $guestPhone,
            $guestEmail,
            $guestIdNumber,
            $specialRequests,
            $voucherCode,
            $bookingSource,
            $paymentPlan,
            $paymentMethod,
            $preorderedInput
        ) {
            $now = date('Y-m-d H:i:s');
            $holdExpiresAt = null;
            if ($preferredRoomId) {
                $roomRow = $this->db->table('hotel_rooms')
                    ->where('hotel_id', $hotelId)
                    ->where('id', $preferredRoomId)
                    ->where('location_type', 'room')
                    ->where('is_active', 1)
                    ->get()
                    ->getRowArray();
                if (!$roomRow || $roomRow['housekeeping_status'] !== 'clean') {
                    throw new \InvalidArgumentException('Phòng bạn chọn vừa chuyển trạng thái chưa sẵn sàng. Vui lòng chọn phòng khác.');
                }
                $occupied = $this->db->table('room_stays')
                    ->where('hotel_id', $hotelId)
                    ->where('room_id', $preferredRoomId)
                    ->where('status', 'active')
                    ->countAllResults();
                if ($occupied > 0) {
                    throw new \InvalidArgumentException("Phòng {$roomRow['room_number']} vừa có khách nhận phòng. Vui lòng chọn phòng trống khác.");
                }
                $held = $this->db->table('reservations')
                    ->where('hotel_id', $hotelId)
                    ->where('assigned_room_id', $preferredRoomId)
                    ->whereIn('status', ['pending', 'confirmed'])
                    ->where('hold_expires_at >', $now)
                    ->countAllResults();
                if ($held > 0) {
                    throw new \InvalidArgumentException("Phòng {$roomRow['room_number']} đang được khách khác giữ chỗ thanh toán. Vui lòng chọn phòng trống khác.");
                }
                $holdExpiresAt = date('Y-m-d H:i:s', time() + 600);
            }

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
            if ($paymentMethod === 'vietqr_sepay') {
                $depositAmount = $paymentPlan === 'full'
                    ? $totalAmount
                    : (int) round($totalAmount * $depositPercent / 100);
            } else {
                $depositAmount = 0;
            }

            $bookingCode = 'HTX' . date('ymd') . str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
            $checkinQrToken = 'htx_ci_' . bin2hex(random_bytes(8));

            $this->db->table('reservations')->insert([
                'hotel_id' => $hotelId,
                'booking_code' => $bookingCode,
                'room_type_id' => $roomTypeId,
                'assigned_room_id' => $preferredRoomId,
                'guest_name' => $guestName,
                'guest_phone' => $guestPhone,
                'guest_email' => $guestEmail !== '' ? $guestEmail : null,
                'guest_id_number' => $guestIdNumber !== '' ? $guestIdNumber : null,
                'guest_id_verified' => 0,
                'checkin_qr_token' => $checkinQrToken,
                'booking_source' => $bookingSource,
                'payment_plan' => $paymentPlan,
                'hold_expires_at' => $holdExpiresAt,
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

        $data['stayCredentials'] = $this->findStayCredentialsForReservation($hotelId, $id);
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
            'guestIdNumber' => $row['guest_id_number'] ?? '',
            'guestIdVerified' => !empty($row['guest_id_verified']),
            'guestCount' => (int) $row['guests_count'],
            'expectedCheckOutAt' => $row['check_out_date'] . ' 12:00:00',
            'notes' => (string) ($row['special_requests'] ?? ''),
        ], $staffId);
    }

    public function confirmPaymentDemo(int $hotelId, string $codeOrToken): array
    {
        $tenantService = new TenantService($this->db);
        $demoEnabled = filter_var($tenantService->getSetting($hotelId, 'demo_payment_enabled', 'true'), FILTER_VALIDATE_BOOLEAN);
        if (!$demoEnabled) {
            throw new \DomainException('Chế độ mô phỏng thanh toán demo đang tắt. Vui lòng chuyển khoản VietQR thực tế.');
        }

        $trimmed = trim($codeOrToken);
        $row = $this->db->table('reservations')
            ->where('hotel_id', $hotelId)
            ->groupStart()
            ->where('booking_code', strtoupper($trimmed))
            ->orWhere('checkin_qr_token', $trimmed)
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$row) {
            throw new \RuntimeException('Không tìm thấy đơn đặt phòng.');
        }
        if ($row['status'] === 'cancelled') {
            throw new \InvalidArgumentException('Đơn đặt phòng đã bị hủy hoặc hết thời gian giữ phòng.');
        }

        $resId = (int) $row['id'];
        $now = date('Y-m-d H:i:s');

        $this->transaction(function () use ($hotelId, $resId, $row, $now) {
            $token = !empty($row['checkin_qr_token']) ? (string) $row['checkin_qr_token'] : ('htx_ci_' . bin2hex(random_bytes(8)));
            $isFull = ($row['payment_plan'] ?? 'deposit') === 'full' || (int) $row['deposit_amount'] >= (int) $row['total_amount'];
            $chargeAmount = (int) $row['deposit_amount'] > 0 ? (int) $row['deposit_amount'] : (int) $row['total_amount'];

            if ($row['payment_status'] === 'unpaid') {
                $this->db->table('payments')->insert([
                    'hotel_id' => $hotelId,
                    'reference_type' => 'reservation',
                    'reference_id' => $resId,
                    'payment_code' => 'DEMO-RES-' . $row['booking_code'] . '-' . time(),
                    'amount' => $chargeAmount,
                    'payment_method' => 'vietqr_sepay',
                    'payment_status' => 'success',
                    'transfer_type' => 'in',
                    'provider_tx_id' => 'DEMO_' . bin2hex(random_bytes(5)),
                    'transaction_content' => $row['booking_code'] . ' - VietQR Demo 1 cham',
                    'paid_at' => $now,
                    'created_by' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $nextPayStatus = $isFull ? 'paid' : ($row['payment_status'] === 'paid' ? 'paid' : 'deposit_paid');
            $nextStatus = $row['status'] === 'pending' ? 'confirmed' : $row['status'];

            $this->db->table('reservations')->where('id', $resId)->update([
                'payment_status' => $nextPayStatus,
                'status' => $nextStatus,
                'checkin_qr_token' => $token,
                'hold_expires_at' => null,
                'updated_at' => $now,
            ]);
        });

        $detail = $this->getDetailById($hotelId, $resId);
        $autoCheckIn = null;
        if (($row['booking_source'] ?? 'web') === 'kiosk_qr') {
            try {
                $autoCheckIn = $this->selfCheckIn($hotelId, (string) $detail['checkinQrToken'], []);
                $detail = $this->getDetailById($hotelId, $resId);
            } catch (\Throwable $e) {
                $autoCheckIn = ['error' => $e->getMessage()];
            }
        }

        NotificationHub::send($hotelId, 'reservation_paid', [], $detail, ['websocket']);
        return [
            'reservation' => $detail,
            'autoCheckIn' => $autoCheckIn,
        ];
    }

    public function getCheckInPass(int $hotelId, string $tokenOrCode): array
    {
        $trimmed = trim($tokenOrCode);
        if ($trimmed === '') {
            throw new \InvalidArgumentException('Vui lòng cung cấp mã QR Check-in hoặc mã đặt phòng.');
        }

        $row = $this->db->table('reservations')
            ->where('hotel_id', $hotelId)
            ->groupStart()
            ->where('checkin_qr_token', $trimmed)
            ->orWhere('booking_code', strtoupper($trimmed))
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$row) {
            throw new \RuntimeException('Không tìm thấy mã Check-in hoặc đơn đặt phòng phù hợp.');
        }

        $detail = $this->getDetailById($hotelId, (int) $row['id']);
        $stayInfo = $this->findStayCredentialsForReservation($hotelId, (int) $row['id']);
        $isPaidEnough = in_array($row['payment_status'], ['paid', 'deposit_paid'], true);
        $canSelfCheckIn = $isPaidEnough && in_array($row['status'], ['pending', 'confirmed'], true);

        return [
            'reservation' => $detail,
            'stay' => $stayInfo,
            'canSelfCheckIn' => $canSelfCheckIn,
            'isCheckedIn' => $row['status'] === 'checked_in' && $stayInfo !== null,
        ];
    }

    public function selfCheckIn(int $hotelId, string $tokenOrCode, array $input = []): array
    {
        $trimmed = trim($tokenOrCode);
        if ($trimmed === '') {
            throw new \InvalidArgumentException('Vui lòng cung cấp mã QR Check-in hoặc mã đặt phòng.');
        }

        $row = $this->db->table('reservations')
            ->where('hotel_id', $hotelId)
            ->groupStart()
            ->where('checkin_qr_token', $trimmed)
            ->orWhere('booking_code', strtoupper($trimmed))
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$row) {
            throw new \RuntimeException('Không tìm thấy đơn đặt phòng để Check-in.');
        }
        if (in_array($row['status'], ['cancelled', 'completed'], true)) {
            throw new \InvalidArgumentException('Đơn đặt phòng này đã hủy hoặc đã hoàn tất trả phòng.');
        }
        if (!in_array($row['payment_status'], ['paid', 'deposit_paid'], true)) {
            throw new \InvalidArgumentException('Vui lòng hoàn tất thanh toán VietQR trước khi tự Check-in nhận phòng.');
        }

        $guestIdInput = trim((string) ($input['guestIdNumber'] ?? $input['guest_id_number'] ?? ''));
        $resId = (int) $row['id'];
        if ($guestIdInput !== '' && empty($row['guest_id_number'])) {
            $this->db->table('reservations')->where('id', $resId)->update([
                'guest_id_number' => $guestIdInput,
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
            $row['guest_id_number'] = $guestIdInput;
        }

        $stayRow = $this->db->table('room_stays')
            ->where('hotel_id', $hotelId)
            ->where('reservation_id', $resId)
            ->where('status', 'active')
            ->orderBy('id', 'DESC')
            ->get()
            ->getRowArray();

        if (!$stayRow) {
            $targetRoomId = $this->pickCleanVacantRoomId($hotelId, (int) $row['room_type_id'], $row['assigned_room_id'] ? (int) $row['assigned_room_id'] : null, $resId);
            if (!$targetRoomId) {
                NotificationHub::send($hotelId, 'self_checkin_alert', [], [
                    'bookingCode' => $row['booking_code'],
                    'guestName' => $row['guest_name'],
                    'reason' => 'Chưa có phòng sạch sẵn sàng khi khách tự Check-in',
                ], ['websocket']);
                throw new \RuntimeException('Phòng hạng bạn đặt đang được hoàn tất dọn vệ sinh. Hệ thống đã thông báo ngay cho Lễ tân & Buồng phòng ưu tiên hỗ trợ bạn.');
            }

            $checkedIn = (new RoomService($this->db))->checkIn($hotelId, $targetRoomId, [
                'reservationId' => $resId,
                'guestName' => $row['guest_name'],
                'guestPhone' => $row['guest_phone'],
                'guestIdNumber' => $row['guest_id_number'] ?? '',
                'guestIdVerified' => !empty($row['guest_id_verified']),
                'guestCount' => (int) $row['guests_count'],
                'expectedCheckOutAt' => $row['check_out_date'] . ' 12:00:00',
                'notes' => trim((string) ($row['special_requests'] ?? '')) ?: 'Khách tự Check-in qua QR',
            ], 0);

            $stayRow = $this->db->table('room_stays')->where('id', (int) $checkedIn['stay']['id'])->get()->getRowArray();
        }

        $room = $this->db->table('hotel_rooms r')
            ->select('r.*, z.name_vi AS zone_name_vi, z.name_en AS zone_name_en')
            ->join('hotel_zones z', 'z.id = r.zone_id', 'left')
            ->where('r.id', (int) $stayRow['room_id'])
            ->get()
            ->getRowArray();

        $plainToken = bin2hex(random_bytes(32));
        $expiresTs = max(time() + 86400, strtotime((string) $stayRow['expected_check_out_at']) + 43200);
        $expiresAt = gmdate('Y-m-d H:i:s', $expiresTs);

        $this->db->table('guest_sessions')->insert([
            'hotel_id' => $hotelId,
            'stay_id' => (int) $stayRow['id'],
            'room_id' => (int) $stayRow['room_id'],
            'token_hash' => hash('sha256', $plainToken),
            'expires_at' => $expiresAt,
            'created_at' => gmdate('Y-m-d H:i:s'),
        ]);

        $hotel = (new TenantService($this->db))->getHotelById($hotelId);
        $hotelSlug = $hotel['slug'] ?? 'hotelix';
        $detail = $this->getDetailById($hotelId, $resId);

        return [
            'reservation' => $detail,
            'stayId' => (int) $stayRow['id'],
            'roomId' => (int) $stayRow['room_id'],
            'roomNumber' => $room['room_number'] ?? '',
            'roomDisplayVi' => $room['display_name_vi'] ?? '',
            'roomDisplayEn' => $room['display_name_en'] ?? '',
            'floorNameVi' => $room['zone_name_vi'] ?? '',
            'floorNameEn' => $room['zone_name_en'] ?? '',
            'pinCode' => $stayRow['pin_code'],
            'doorPin' => $stayRow['door_pin'] ?? '123456',
            'qrToken' => $room['qr_token'] ?? '',
            'qrPath' => '/h/' . $hotelSlug . '/q/' . ($room['qr_token'] ?? ''),
            'hotelSlug' => $hotelSlug,
            'guestName' => $stayRow['guest_name'],
            'guestIdNumber' => $stayRow['guest_id_number'] ?? '',
            'guestIdVerified' => !empty($stayRow['guest_id_verified']),
            'sessionToken' => $plainToken,
            'expiresAt' => $expiresAt,
        ];
    }

    public function adminScanCheckInOrCccd(int $hotelId, array $input, int $staffId): array
    {
        $codeRaw = trim((string) ($input['code'] ?? $input['checkinQrToken'] ?? ''));
        $cccdRaw = trim((string) ($input['cccdQr'] ?? $input['guestIdNumber'] ?? ''));
        $autoCheckIn = !empty($input['autoCheckIn']);

        $parsedCccd = $this->parseVietnamCccdQr($cccdRaw);
        $cleanCode = $codeRaw;
        if (preg_match('#/checkin/([A-Za-z0-9_\-]+)#', $codeRaw, $m)) {
            $cleanCode = $m[1];
        }

        if ($cleanCode === '') {
            if ($parsedCccd !== null) {
                return [
                    'parsedCccd' => $parsedCccd,
                    'reservation' => null,
                    'stay' => null,
                ];
            }
            throw new \InvalidArgumentException('Vui lòng nhập hoặc quét mã QR Check-in / mã đặt phòng.');
        }

        $row = $this->db->table('reservations')
            ->where('hotel_id', $hotelId)
            ->groupStart()
            ->where('checkin_qr_token', $cleanCode)
            ->orWhere('booking_code', strtoupper($cleanCode))
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$row) {
            throw new \RuntimeException('Không tìm thấy đơn đặt phòng tương ứng với mã QR vừa quét.');
        }

        $resId = (int) $row['id'];
        $now = date('Y-m-d H:i:s');
        $idMatched = null;

        if ($parsedCccd !== null) {
            $declaredId = preg_replace('/\D+/', '', (string) ($row['guest_id_number'] ?? ''));
            $scannedId = preg_replace('/\D+/', '', $parsedCccd['idNumber']);
            $idMatched = ($declaredId === '' || $declaredId === $scannedId);

            $this->db->table('reservations')->where('id', $resId)->update([
                'guest_id_number' => $parsedCccd['idNumber'],
                'guest_id_verified' => 1,
                'updated_at' => $now,
            ]);

            $this->db->table('room_stays')
                ->where('hotel_id', $hotelId)
                ->where('reservation_id', $resId)
                ->update([
                    'guest_id_number' => $parsedCccd['idNumber'],
                    'guest_id_verified' => 1,
                    'guest_id_meta' => json_encode($parsedCccd, JSON_UNESCAPED_UNICODE),
                    'updated_at' => $now,
                ]);
        }

        $checkInResult = null;
        if ($autoCheckIn && in_array($row['status'], ['pending', 'confirmed'], true)) {
            $targetRoomId = !empty($input['roomId'])
                ? (int) $input['roomId']
                : $this->pickCleanVacantRoomId($hotelId, (int) $row['room_type_id'], $row['assigned_room_id'] ? (int) $row['assigned_room_id'] : null, $resId);
            if (!$targetRoomId) {
                throw new \RuntimeException('Hiện không còn phòng sạch trống cùng hạng để gán tự động. Vui lòng chọn phòng thủ công.');
            }
            $checkInResult = $this->convertToCheckIn($hotelId, $resId, $targetRoomId, $staffId);
        }

        return [
            'parsedCccd' => $parsedCccd,
            'idMatched' => $idMatched,
            'reservation' => $this->getDetailById($hotelId, $resId),
            'stay' => $this->findStayCredentialsForReservation($hotelId, $resId),
            'checkInResult' => $checkInResult,
        ];
    }

    private function parseVietnamCccdQr(string $raw): ?array
    {
        $trimmed = trim($raw);
        if ($trimmed === '') {
            return null;
        }
        if (str_contains($trimmed, '|')) {
            $parts = explode('|', $trimmed);
            $idNumber = trim($parts[0] ?? '');
            if ($idNumber === '') {
                return null;
            }
            $dobRaw = trim($parts[3] ?? '');
            $dobFormatted = preg_match('/^(\d{2})(\d{2})(\d{4})$/', $dobRaw, $dm)
                ? "{$dm[1]}/{$dm[2]}/{$dm[3]}"
                : $dobRaw;
            return [
                'idNumber' => $idNumber,
                'oldIdNumber' => trim($parts[1] ?? ''),
                'fullName' => trim($parts[2] ?? ''),
                'dateOfBirth' => $dobFormatted,
                'gender' => trim($parts[4] ?? ''),
                'address' => trim($parts[5] ?? ''),
                'issueDate' => trim($parts[6] ?? ''),
                'source' => 'cccd_qr',
            ];
        }
        return [
            'idNumber' => $trimmed,
            'oldIdNumber' => '',
            'fullName' => '',
            'dateOfBirth' => '',
            'gender' => '',
            'address' => '',
            'issueDate' => '',
            'source' => 'manual',
        ];
    }

    private function pickCleanVacantRoomId(int $hotelId, int $roomTypeId, ?int $preferredRoomId, int $excludeReservationId): ?int
    {
        $now = date('Y-m-d H:i:s');
        $occupiedIds = array_map(
            static fn ($s) => (int) $s['room_id'],
            $this->db->table('room_stays')->select('room_id')->where('hotel_id', $hotelId)->where('status', 'active')->get()->getResultArray()
        );
        $heldIds = array_map(
            static fn ($r) => (int) $r['assigned_room_id'],
            $this->db->table('reservations')
                ->select('assigned_room_id')
                ->where('hotel_id', $hotelId)
                ->where('id !=', $excludeReservationId)
                ->where('assigned_room_id IS NOT NULL', null, false)
                ->whereIn('status', ['pending', 'confirmed'])
                ->where('hold_expires_at >', $now)
                ->get()
                ->getResultArray()
        );
        $blocked = array_unique(array_merge($occupiedIds, $heldIds));

        if ($preferredRoomId && !in_array($preferredRoomId, $blocked, true)) {
            $pref = $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelId)
                ->where('id', $preferredRoomId)
                ->where('location_type', 'room')
                ->where('is_active', 1)
                ->where('housekeeping_status', 'clean')
                ->get()
                ->getRowArray();
            if ($pref) {
                return (int) $pref['id'];
            }
        }

        $builder = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('room_type_id', $roomTypeId)
            ->where('location_type', 'room')
            ->where('is_active', 1)
            ->where('housekeeping_status', 'clean');
        if (!empty($blocked)) {
            $builder->whereNotIn('id', $blocked);
        }
        $row = $builder->orderBy('room_number', 'ASC')->get()->getRowArray();
        return $row ? (int) $row['id'] : null;
    }

    private function findStayCredentialsForReservation(int $hotelId, int $reservationId): ?array
    {
        $stay = $this->db->table('room_stays s')
            ->select('s.*, r.room_number, r.display_name_vi, r.display_name_en, r.qr_token, z.name_vi AS zone_name_vi, z.name_en AS zone_name_en')
            ->join('hotel_rooms r', 'r.id = s.room_id', 'left')
            ->join('hotel_zones z', 'z.id = r.zone_id', 'left')
            ->where('s.hotel_id', $hotelId)
            ->where('s.reservation_id', $reservationId)
            ->orderBy('s.id', 'DESC')
            ->get()
            ->getRowArray();
        if (!$stay) {
            return null;
        }
        $hotel = (new TenantService($this->db))->getHotelById($hotelId);
        $hotelSlug = $hotel['slug'] ?? 'hotelix';
        return [
            'stayId' => (int) $stay['id'],
            'status' => $stay['status'],
            'roomNumber' => $stay['room_number'] ?? '',
            'roomDisplayVi' => $stay['display_name_vi'] ?? '',
            'roomDisplayEn' => $stay['display_name_en'] ?? '',
            'floorNameVi' => $stay['zone_name_vi'] ?? '',
            'floorNameEn' => $stay['zone_name_en'] ?? '',
            'pinCode' => $stay['pin_code'],
            'doorPin' => $stay['door_pin'] ?? '123456',
            'qrToken' => $stay['qr_token'] ?? '',
            'qrPath' => '/h/' . $hotelSlug . '/q/' . ($stay['qr_token'] ?? ''),
            'guestIdNumber' => $stay['guest_id_number'] ?? '',
            'guestIdVerified' => !empty($stay['guest_id_verified']),
            'checkInAt' => $stay['check_in_at'],
            'expectedCheckOutAt' => $stay['expected_check_out_at'],
            'checkoutRequestedAt' => $stay['checkout_requested_at'] ?? null,
        ];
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
            'guestIdNumber' => $r['guest_id_number'] ?? '',
            'guestIdVerified' => !empty($r['guest_id_verified']),
            'checkinQrToken' => $r['checkin_qr_token'] ?? ('htx_ci_' . strtolower((string) $r['booking_code'])),
            'bookingSource' => $r['booking_source'] ?? 'web',
            'paymentPlan' => $r['payment_plan'] ?? 'deposit',
            'holdExpiresAt' => $r['hold_expires_at'] ?? null,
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
