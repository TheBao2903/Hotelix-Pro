<?php

namespace App\Modules\Room\Services;

use App\Core\BaseService;
use App\Modules\Notification\Services\NotificationHub;

class RoomService extends BaseService
{
    public function getRoomTypes(int $hotelId, bool $activeOnly = false): array
    {
        $builder = $this->db->table('room_types')->where('hotel_id', $hotelId);
        if ($activeOnly) {
            $builder->where('is_active', 1);
        }
        $rows = $builder->orderBy('sort_order', 'ASC')->orderBy('id', 'ASC')->get()->getResultArray();

        $counts = $this->db->table('hotel_rooms')
            ->select('room_type_id, COUNT(*) AS cnt')
            ->where('hotel_id', $hotelId)
            ->where('location_type', 'room')
            ->where('is_active', 1)
            ->groupBy('room_type_id')
            ->get()
            ->getResultArray();
        $countMap = [];
        foreach ($counts as $c) {
            $countMap[(int) $c['room_type_id']] = (int) $c['cnt'];
        }

        return array_map(fn (array $r) => $this->presentRoomType($r, $countMap[(int) $r['id']] ?? 0), $rows);
    }

    public function getRoomTypeBySlug(int $hotelId, string $slug): ?array
    {
        $row = $this->db->table('room_types')
            ->where('hotel_id', $hotelId)
            ->where('slug', $slug)
            ->where('is_active', 1)
            ->get()
            ->getRowArray();
        if (!$row) {
            return null;
        }
        $totalRooms = (int) $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('room_type_id', (int) $row['id'])
            ->where('location_type', 'room')
            ->where('is_active', 1)
            ->countAllResults();
        return $this->presentRoomType($row, $totalRooms);
    }

    public function saveRoomType(int $hotelId, ?int $id, array $input): array
    {
        $nameVi = trim((string) ($input['nameVi'] ?? $input['name_vi'] ?? ''));
        $nameEn = trim((string) ($input['nameEn'] ?? $input['name_en'] ?? $nameVi));
        if ($nameVi === '') {
            throw new \InvalidArgumentException('Vui lòng nhập tên hạng phòng.');
        }

        $bedTypeVi = trim((string) ($input['bedTypeVi'] ?? $input['bed_type_vi'] ?? '1 giường Queen'));
        $bedTypeEn = trim((string) ($input['bedTypeEn'] ?? $input['bed_type_en'] ?? $bedTypeVi));
        $viewVi = trim((string) ($input['viewVi'] ?? $input['view_vi'] ?? 'Hướng vườn thông'));
        $viewEn = trim((string) ($input['viewEn'] ?? $input['view_en'] ?? $viewVi));
        $areaSqm = max(10, min(500, (int) ($input['areaSqm'] ?? $input['area_sqm'] ?? 24)));
        $maxGuests = max(1, min(20, (int) ($input['maxGuests'] ?? $input['max_guests'] ?? 2)));
        $basePrice = max(0, (int) ($input['basePrice'] ?? $input['base_price'] ?? 0));
        $sortOrder = max(0, (int) ($input['sortOrder'] ?? $input['sort_order'] ?? 0));

        $amenitiesRaw = $input['amenities'] ?? [];
        if (is_string($amenitiesRaw)) {
            $amenitiesRaw = array_filter(array_map('trim', explode(',', $amenitiesRaw)));
        }
        $amenities = [];
        if (is_array($amenitiesRaw)) {
            foreach ($amenitiesRaw as $a) {
                $v = trim((string) $a);
                if ($v !== '') {
                    $amenities[] = $v;
                }
            }
        }

        $imagesRaw = $input['images'] ?? [];
        $images = [];
        if (is_array($imagesRaw)) {
            foreach ($imagesRaw as $img) {
                $v = trim((string) $img);
                if ($v !== '') {
                    $images[] = $v;
                }
            }
        }

        $now = date('Y-m-d H:i:s');
        $row = [
            'hotel_id' => $hotelId,
            'name_vi' => $nameVi,
            'name_en' => $nameEn !== '' ? $nameEn : $nameVi,
            'area_sqm' => $areaSqm,
            'max_guests' => $maxGuests,
            'bed_type_vi' => $bedTypeVi !== '' ? $bedTypeVi : '1 giường Queen',
            'bed_type_en' => $bedTypeEn !== '' ? $bedTypeEn : $bedTypeVi,
            'view_vi' => $viewVi !== '' ? $viewVi : 'Hướng đồi thông',
            'view_en' => $viewEn !== '' ? $viewEn : $viewVi,
            'base_price' => $basePrice,
            'amenities' => json_encode(array_values(array_unique($amenities)), JSON_UNESCAPED_UNICODE),
            'images' => json_encode(array_values($images), JSON_UNESCAPED_UNICODE),
            'description_vi' => trim((string) ($input['descriptionVi'] ?? $input['description_vi'] ?? '')),
            'description_en' => trim((string) ($input['descriptionEn'] ?? $input['description_en'] ?? '')),
            'sort_order' => $sortOrder,
            'is_active' => isset($input['isActive']) ? ((int) $input['isActive'] ? 1 : 0) : 1,
            'updated_at' => $now,
        ];

        if ($id) {
            $exist = $this->db->table('room_types')
                ->where('hotel_id', $hotelId)
                ->where('id', $id)
                ->get()
                ->getRowArray();
            if (!$exist) {
                throw new \RuntimeException('Không tìm thấy hạng phòng.');
            }
            $this->db->table('room_types')->where('id', $id)->update($row);
        } else {
            $slug = trim((string) ($input['slug'] ?? ''));
            if ($slug === '') {
                $slug = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $nameVi) ?: $nameVi), '-'));
                if ($slug === '') {
                    $slug = 'room-type-' . time();
                }
            }
            $dup = $this->db->table('room_types')->where('hotel_id', $hotelId)->where('slug', $slug)->countAllResults();
            if ($dup > 0) {
                $slug .= '-' . random_int(10, 99);
            }
            $row['slug'] = $slug;
            $row['created_at'] = $now;
            $this->db->table('room_types')->insert($row);
            $id = (int) $this->db->insertID();
        }

        $fresh = $this->db->table('room_types')->where('id', $id)->get()->getRowArray();
        $totalRooms = (int) $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('room_type_id', $id)
            ->where('location_type', 'room')
            ->where('is_active', 1)
            ->countAllResults();
        return $this->presentRoomType($fresh, $totalRooms);
    }

    public function toggleRoomType(int $hotelId, int $id): array
    {
        $row = $this->db->table('room_types')
            ->where('hotel_id', $hotelId)
            ->where('id', $id)
            ->get()
            ->getRowArray();
        if (!$row) {
            throw new \RuntimeException('Không tìm thấy hạng phòng.');
        }
        $next = (int) $row['is_active'] ? 0 : 1;
        $this->db->table('room_types')->where('id', $id)->update([
            'is_active' => $next,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        return ['id' => $id, 'isActive' => (bool) $next];
    }

    public function getRoomMap(int $hotelId, array $filters = []): array
    {
        $zones = $this->db->table('hotel_zones')
            ->where('hotel_id', $hotelId)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();

        $roomTypes = $this->getRoomTypes($hotelId, false);
        $typeMap = [];
        foreach ($roomTypes as $rt) {
            $typeMap[$rt['id']] = $rt;
        }

        $zoneMap = [];
        foreach ($zones as $z) {
            $zoneMap[(int) $z['id']] = $z;
        }

        $activeStays = $this->db->table('room_stays')
            ->where('hotel_id', $hotelId)
            ->where('status', 'active')
            ->get()
            ->getResultArray();
        $resIds = [];
        foreach ($activeStays as $s) {
            if (!empty($s['reservation_id'])) {
                $resIds[] = (int) $s['reservation_id'];
            }
        }
        $resMap = [];
        $resPaidMap = [];
        if (!empty($resIds)) {
            $resRows = $this->db->table('reservations')
                ->select('id, booking_code, total_amount, deposit_amount, payment_status, status')
                ->where('hotel_id', $hotelId)
                ->whereIn('id', $resIds)
                ->get()
                ->getResultArray();
            foreach ($resRows as $rr) {
                $resMap[(int) $rr['id']] = $rr;
            }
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
                $resPaidMap[(int) $pr['reference_id']] = (int) $pr['sum_val'];
            }
        }
        $stayByRoom = [];
        foreach ($activeStays as $s) {
            $rid = !empty($s['reservation_id']) ? (int) $s['reservation_id'] : null;
            $res = $rid ? ($resMap[$rid] ?? null) : null;
            $paidSum = $rid ? ($resPaidMap[$rid] ?? 0) : 0;
            $stayByRoom[(int) $s['room_id']] = $this->presentStay($s, $res, $paidSum);
        }

        $openReqs = $this->db->table('service_requests')
            ->select('room_id, COUNT(*) AS cnt')
            ->where('hotel_id', $hotelId)
            ->whereIn('status', ['pending', 'accepted', 'in_progress'])
            ->groupBy('room_id')
            ->get()
            ->getResultArray();
        $reqCountByRoom = [];
        foreach ($openReqs as $rq) {
            $reqCountByRoom[(int) $rq['room_id']] = (int) $rq['cnt'];
        }

        $roomBuilder = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('is_active', 1);

        if (!empty($filters['zone_id']) && $filters['zone_id'] !== 'all') {
            $roomBuilder->where('zone_id', (int) $filters['zone_id']);
        }
        if (!empty($filters['location_type']) && $filters['location_type'] !== 'all') {
            $roomBuilder->where('location_type', (string) $filters['location_type']);
        }
        if (!empty($filters['q'])) {
            $q = trim((string) $filters['q']);
            $roomBuilder->groupStart()
                ->like('room_number', $q)
                ->orLike('display_name_vi', $q)
                ->orLike('display_name_en', $q)
                ->groupEnd();
        }

        $rows = $roomBuilder->orderBy('zone_id', 'ASC')->orderBy('room_number', 'ASC')->get()->getResultArray();

        $summary = [
            'totalRooms' => 0,
            'occupiedCount' => 0,
            'vacantCleanCount' => 0,
            'dirtyCount' => 0,
            'dndCount' => 0,
            'maintenanceCount' => 0,
            'commonAreasCount' => 0,
        ];

        $rooms = [];
        foreach ($rows as $row) {
            $roomId = (int) $row['id'];
            $stay = $stayByRoom[$roomId] ?? null;
            $isRoom = $row['location_type'] === 'room';
            $occupancy = $stay ? 'occupied' : 'vacant';

            if ($isRoom) {
                $summary['totalRooms']++;
                if ($stay) {
                    $summary['occupiedCount']++;
                } elseif ($row['housekeeping_status'] === 'clean') {
                    $summary['vacantCleanCount']++;
                }
                if ($row['housekeeping_status'] === 'dirty') {
                    $summary['dirtyCount']++;
                }
                if ($row['housekeeping_status'] === 'dnd') {
                    $summary['dndCount']++;
                }
                if ($row['housekeeping_status'] === 'maintenance') {
                    $summary['maintenanceCount']++;
                }
            } else {
                $summary['commonAreasCount']++;
            }

            if (!empty($filters['occupancy']) && $filters['occupancy'] !== 'all' && $occupancy !== $filters['occupancy']) {
                continue;
            }
            if (!empty($filters['housekeeping_status']) && $filters['housekeeping_status'] !== 'all') {
                if ($filters['housekeeping_status'] === 'dirty_or_dnd') {
                    if (!in_array($row['housekeeping_status'], ['dirty', 'dnd'], true)) {
                        continue;
                    }
                } elseif ($row['housekeeping_status'] !== $filters['housekeeping_status']) {
                    continue;
                }
            }

            $zone = $zoneMap[(int) $row['zone_id']] ?? null;
            $rt = $row['room_type_id'] ? ($typeMap[(int) $row['room_type_id']] ?? null) : null;

            $rooms[] = [
                'id' => $roomId,
                'zoneId' => (int) $row['zone_id'],
                'zoneNameVi' => $zone['name_vi'] ?? '',
                'zoneNameEn' => $zone['name_en'] ?? '',
                'floorNumber' => (int) ($zone['floor_number'] ?? 0),
                'roomTypeId' => $row['room_type_id'] ? (int) $row['room_type_id'] : null,
                'roomTypeName' => $rt['nameVi'] ?? null,
                'basePrice' => $rt['basePrice'] ?? 0,
                'roomNumber' => $row['room_number'],
                'displayNameVi' => $row['display_name_vi'],
                'displayNameEn' => $row['display_name_en'],
                'locationType' => $row['location_type'],
                'qrToken' => $row['qr_token'],
                'housekeepingStatus' => $row['housekeeping_status'],
                'occupancyStatus' => $occupancy,
                'openRequestsCount' => $reqCountByRoom[$roomId] ?? 0,
                'activeStay' => $stay,
            ];
        }

        return [
            'summary' => $summary,
            'zones' => array_map(static fn ($z) => [
                'id' => (int) $z['id'],
                'nameVi' => $z['name_vi'],
                'nameEn' => $z['name_en'],
                'floorNumber' => (int) $z['floor_number'],
                'zoneType' => $z['zone_type'],
            ], $zones),
            'roomTypes' => $roomTypes,
            'rooms' => $rooms,
        ];
    }

    public function updateHousekeepingStatus(int $hotelId, int $roomId, string $status, $actorRole): array
    {
        if (!in_array($status, ['clean', 'dirty', 'dnd', 'maintenance'], true)) {
            throw new \InvalidArgumentException('Trạng thái buồng phòng không hợp lệ.');
        }

        $room = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('id', $roomId)
            ->get()
            ->getRowArray();

        if (!$room) {
            throw new \RuntimeException('Không tìm thấy phòng.');
        }

        $roles = is_array($actorRole) ? $actorRole : [(string) $actorRole];
        $canUnlockMaintenance = count(array_intersect($roles, ['super_admin', 'hotel_owner', 'manager'])) > 0;
        if ($room['housekeeping_status'] === 'maintenance' && $status !== 'maintenance' && !$canUnlockMaintenance) {
            throw new \DomainException('Chỉ Chủ khách sạn hoặc Quản lý mới được mở khóa phòng bảo trì.');
        }

        $this->db->table('hotel_rooms')->where('id', $roomId)->update([
            'housekeeping_status' => $status,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        NotificationHub::send($hotelId, 'room_status_updated', [], [
            'roomId' => $roomId,
            'roomNumber' => $room['room_number'],
            'housekeepingStatus' => $status,
        ], ['websocket']);

        return [
            'id' => $roomId,
            'roomNumber' => $room['room_number'],
            'housekeepingStatus' => $status,
        ];
    }

    public function checkIn(int $hotelId, int $roomId, array $input, int $staffId): array
    {
        $result = $this->transaction(function () use ($hotelId, $roomId, $input, $staffId) {
            $room = $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelId)
                ->where('id', $roomId)
                ->where('location_type', 'room')
                ->get()
                ->getRowArray();

            if (!$room) {
                throw new \RuntimeException('Không tìm thấy phòng hợp lệ để Check-in.');
            }
            if ($room['housekeeping_status'] === 'maintenance') {
                throw new \InvalidArgumentException('Phòng đang khóa bảo trì, không thể Check-in.');
            }

            $existingStay = $this->db->table('room_stays')
                ->where('hotel_id', $hotelId)
                ->where('room_id', $roomId)
                ->where('status', 'active')
                ->get()
                ->getRowArray();

            if ($existingStay) {
                throw new \InvalidArgumentException("Phòng {$room['room_number']} đang có khách lưu trú.");
            }

            $guestName = trim((string) ($input['guestName'] ?? $input['guest_name'] ?? ''));
            if ($guestName === '') {
                throw new \InvalidArgumentException('Vui lòng nhập tên khách lưu trú.');
            }

            $pinInput = trim((string) ($input['pinCode'] ?? $input['pin_code'] ?? ''));
            $pinCode = preg_match('/^\d{4}$/', $pinInput)
                ? $pinInput
                : str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);

            $doorPinInput = trim((string) ($input['doorPin'] ?? $input['door_pin'] ?? ''));
            $doorPin = preg_match('/^\d{6}$/', $doorPinInput)
                ? $doorPinInput
                : str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);

            $guestIdNumber = trim((string) ($input['guestIdNumber'] ?? $input['guest_id_number'] ?? ''));
            $guestIdVerified = !empty($input['guestIdVerified']) || !empty($input['guest_id_verified']) ? 1 : 0;
            $guestIdMeta = $input['guestIdMeta'] ?? $input['guest_id_meta'] ?? null;
            if (is_array($guestIdMeta)) {
                $guestIdMeta = json_encode($guestIdMeta, JSON_UNESCAPED_UNICODE);
            }

            $now = date('Y-m-d H:i:s');
            $nights = max(1, (int) ($input['nights'] ?? 1));
            $expectedOut = trim((string) ($input['expectedCheckOutAt'] ?? $input['expected_check_out_at'] ?? ''));
            if ($expectedOut === '') {
                $expectedOut = date('Y-m-d 12:00:00', strtotime("+{$nights} days"));
            }

            $reservationId = !empty($input['reservationId']) ? (int) $input['reservationId'] : (!empty($input['reservation_id']) ? (int) $input['reservation_id'] : null);

            $this->db->table('room_stays')->insert([
                'hotel_id' => $hotelId,
                'room_id' => $roomId,
                'reservation_id' => $reservationId,
                'guest_name' => $guestName,
                'guest_phone' => trim((string) ($input['guestPhone'] ?? $input['guest_phone'] ?? '')),
                'guest_id_number' => $guestIdNumber !== '' ? $guestIdNumber : null,
                'guest_id_verified' => $guestIdVerified,
                'guest_id_meta' => is_string($guestIdMeta) && $guestIdMeta !== '' ? $guestIdMeta : null,
                'guest_count' => max(1, (int) ($input['guestCount'] ?? $input['guest_count'] ?? 2)),
                'pin_code' => $pinCode,
                'door_pin' => $doorPin,
                'check_in_at' => $now,
                'expected_check_out_at' => $expectedOut,
                'status' => 'active',
                'folio_total' => 0,
                'folio_paid' => 0,
                'notes' => trim((string) ($input['notes'] ?? '')),
                'checked_in_by' => $staffId > 0 ? $staffId : null,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            $stayId = (int) $this->db->insertID();

            $this->db->table('hotel_rooms')->where('id', $roomId)->update([
                'housekeeping_status' => 'clean',
                'updated_at' => $now,
            ]);

            if ($reservationId) {
                $this->db->table('reservations')
                    ->where('hotel_id', $hotelId)
                    ->where('id', $reservationId)
                    ->update([
                        'assigned_room_id' => $roomId,
                        'status' => 'checked_in',
                        'updated_at' => $now,
                    ]);
            }

            $stay = $this->db->table('room_stays')->where('id', $stayId)->get()->getRowArray();

            return [
                'roomNumber' => $room['room_number'],
                'qrToken' => $room['qr_token'],
                'stay' => $this->presentStay($stay),
            ];
        });

        NotificationHub::send($hotelId, 'room_checked_in', [], $result, ['websocket']);
        return $result;
    }

    public function getStayFolio(int $hotelId, int $stayId): array
    {
        $stay = $this->db->table('room_stays')
            ->where('hotel_id', $hotelId)
            ->where('id', $stayId)
            ->get()
            ->getRowArray();

        if (!$stay) {
            throw new \RuntimeException('Không tìm thấy phiên lưu trú.');
        }

        $room = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('id', (int) $stay['room_id'])
            ->get()
            ->getRowArray();

        $requests = $this->db->table('service_requests')
            ->where('hotel_id', $hotelId)
            ->where('stay_id', $stayId)
            ->orderBy('created_at', 'DESC')
            ->get()
            ->getResultArray();

        $requestIds = array_map(static fn ($r) => (int) $r['id'], $requests);
        $itemsMap = [];
        if (!empty($requestIds)) {
            $items = $this->db->table('service_request_items')
                ->where('hotel_id', $hotelId)
                ->whereIn('request_id', $requestIds)
                ->get()
                ->getResultArray();
            foreach ($items as $it) {
                $itemsMap[(int) $it['request_id']][] = [
                    'id' => (int) $it['id'],
                    'serviceNameVi' => $it['service_name_vi'],
                    'serviceNameEn' => $it['service_name_en'],
                    'optionName' => $it['option_name'],
                    'quantity' => (int) $it['quantity'],
                    'unitPrice' => (int) $it['unit_price'],
                    'lineTotal' => (int) $it['line_total'],
                ];
            }
        }

        $payments = $this->db->table('payments')
            ->where('hotel_id', $hotelId)
            ->where('reference_type', 'room_stay')
            ->where('reference_id', $stayId)
            ->orderBy('created_at', 'DESC')
            ->get()
            ->getResultArray();

        $billingBundle = $this->resolveStayBilling($hotelId, $stay);

        return [
            'stay' => $this->presentStay($stay, $billingBundle['reservationRow'], $billingBundle['roomPaidRaw']),
            'room' => $room ? [
                'id' => (int) $room['id'],
                'roomNumber' => $room['room_number'],
                'displayNameVi' => $room['display_name_vi'],
                'qrToken' => $room['qr_token'],
            ] : null,
            'reservation' => $billingBundle['reservationSummary'],
            'billing' => $billingBundle['billing'],
            'requests' => array_map(static function (array $r) use ($itemsMap): array {
                return [
                    'id' => (int) $r['id'],
                    'requestCode' => $r['request_code'],
                    'departmentCode' => $r['department_code'],
                    'status' => $r['status'],
                    'paymentMethod' => $r['payment_method'],
                    'paymentStatus' => $r['payment_status'],
                    'totalAmount' => (int) $r['total_amount'],
                    'createdAt' => $r['created_at'],
                    'items' => $itemsMap[(int) $r['id']] ?? [],
                ];
            }, $requests),
            'roomPayments' => $billingBundle['roomPayments'],
            'payments' => $payments,
        ];
    }

    public function checkOut(int $hotelId, int $stayId, array $input, int $staffId): array
    {
        $result = $this->transaction(function () use ($hotelId, $stayId, $input, $staffId) {
            $stay = $this->db->table('room_stays')
                ->where('hotel_id', $hotelId)
                ->where('id', $stayId)
                ->where('status', 'active')
                ->get()
                ->getRowArray();

            if (!$stay) {
                throw new \RuntimeException('Phiên lưu trú không tồn tại hoặc đã Check-out.');
            }

            $room = $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelId)
                ->where('id', (int) $stay['room_id'])
                ->get()
                ->getRowArray();
            $roomNumber = $room ? (string) $room['room_number'] : (string) $stay['room_id'];

            $billingBundle = $this->resolveStayBilling($hotelId, $stay);
            $billing = $billingBundle['billing'];
            $resRow = $billingBundle['reservationRow'];

            $tableService = new RestaurantTableService($this->db);
            $tableService->releaseExpiredHolds($hotelId);
            $openDiningSessions = $this->db->table('dining_sessions ds')
                ->select('ds.*, t.table_code, t.table_group, t.display_name_vi')
                ->join('restaurant_tables t', 't.id = ds.table_id')
                ->where('ds.hotel_id', $hotelId)
                ->where('ds.stay_id', $stayId)
                ->whereIn('ds.status', ['reserved', 'seated'])
                ->get()
                ->getResultArray();

            foreach ($openDiningSessions as $dsRow) {
                $unpaidAtTable = (int) ($this->db->table('service_requests')
                    ->selectSum('total_amount', 'sum_val')
                    ->where('hotel_id', $hotelId)
                    ->where('dining_session_id', (int) $dsRow['id'])
                    ->where('status !=', 'cancelled')
                    ->where('payment_status', 'unpaid')
                    ->get()
                    ->getRowArray()['sum_val'] ?? 0);
                if ($unpaidAtTable > 0) {
                    $fmt = number_format($unpaidAtTable, 0, ',', '.');
                    throw new \DomainException("Phòng {$roomNumber} đang có hóa đơn Bàn {$dsRow['table_code']} chưa thanh toán ({$fmt}đ). Vui lòng tính bill Bàn {$dsRow['table_code']} trước khi Check-out.");
                }
            }

            $now = date('Y-m-d H:i:s');
            $folioTotal = (int) $stay['folio_total'];
            $folioPaid = (int) $stay['folio_paid'];
            $roomBalanceDue = (int) $billing['roomBalanceDue'];
            $serviceBalanceDue = (int) $billing['serviceBalanceDue'];

            $paymentMethod = trim((string) ($input['paymentMethod'] ?? $input['payment_method'] ?? 'cash'));
            if (!in_array($paymentMethod, ['cash', 'card', 'vietqr_sepay'], true)) {
                $paymentMethod = 'cash';
            }

            if ($roomBalanceDue > 0 && $resRow) {
                $resId = (int) $resRow['id'];
                $bookingCode = (string) $resRow['booking_code'];
                $roomPayCode = 'ROOMOUT-' . date('YmdHis') . '-' . $resId;
                $this->db->table('payments')->insert([
                    'hotel_id' => $hotelId,
                    'reference_type' => 'reservation',
                    'reference_id' => $resId,
                    'payment_code' => $roomPayCode,
                    'amount' => $roomBalanceDue,
                    'payment_method' => $paymentMethod,
                    'payment_status' => 'success',
                    'transfer_type' => 'in',
                    'transaction_content' => "THU THEM TIEN PHONG {$bookingCode} - PHONG {$roomNumber}",
                    'paid_at' => $now,
                    'created_by' => $staffId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            if ($serviceBalanceDue > 0) {
                $payCode = 'SVC-' . date('YmdHis') . '-' . $stayId;
                $this->db->table('payments')->insert([
                    'hotel_id' => $hotelId,
                    'reference_type' => 'room_stay',
                    'reference_id' => $stayId,
                    'payment_code' => $payCode,
                    'amount' => $serviceBalanceDue,
                    'payment_method' => $paymentMethod,
                    'payment_status' => 'success',
                    'transfer_type' => 'in',
                    'transaction_content' => "QUYET TOAN DICH VU QR - PHONG {$roomNumber}",
                    'paid_at' => $now,
                    'created_by' => $staffId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $folioPaid = $folioTotal;

                $this->db->table('service_requests')
                    ->where('hotel_id', $hotelId)
                    ->where('stay_id', $stayId)
                    ->where('payment_status', 'charged_to_room')
                    ->update(['payment_status' => 'paid', 'updated_at' => $now]);
            }

            $this->db->table('room_stays')->where('id', $stayId)->update([
                'status' => 'checked_out',
                'check_out_at' => $now,
                'folio_paid' => $folioPaid,
                'checked_out_by' => $staffId,
                'updated_at' => $now,
            ]);

            $this->db->table('guest_sessions')
                ->where('hotel_id', $hotelId)
                ->where('stay_id', $stayId)
                ->delete();

            foreach ($openDiningSessions as $dsRow) {
                $dsId = (int) $dsRow['id'];
                $tbId = (int) $dsRow['table_id'];
                $hasOrders = $this->db->table('service_requests')
                    ->where('hotel_id', $hotelId)
                    ->where('dining_session_id', $dsId)
                    ->where('status !=', 'cancelled')
                    ->countAllResults() > 0;

                $this->db->table('dining_sessions')->where('id', $dsId)->update([
                    'status' => 'paid',
                    'paid_at' => $now,
                    'closed_at' => $now,
                    'updated_at' => $now,
                ]);
                $this->db->table('restaurant_tables')->where('id', $tbId)->update([
                    'table_status' => $hasOrders ? 'cleaning' : 'available',
                    'current_session_id' => null,
                    'updated_at' => $now,
                ]);
                if ($hasOrders) {
                    $tblCleanCode = 'HTXCLN' . date('His') . random_int(10, 99);
                    $this->db->table('service_requests')->insert([
                        'hotel_id' => $hotelId,
                        'request_code' => $tblCleanCode,
                        'room_id' => (int) $stay['room_id'],
                        'stay_id' => null,
                        'dining_table_id' => $tbId,
                        'dining_session_id' => $dsId,
                        'department_code' => 'housekeeping',
                        'request_type' => 'housekeeping',
                        'serving_mode' => 'dine_in',
                        'table_code_snapshot' => $dsRow['table_code'],
                        'status' => 'pending',
                        'priority' => 'high',
                        'guest_name_snapshot' => "Dọn Bàn {$dsRow['table_code']} (Khách P.{$roomNumber} đã Check-out)",
                        'guest_note' => "Phòng {$roomNumber} đã Check-out. Buồng phòng dọn Bàn {$dsRow['table_code']} → Trống.",
                        'payment_method' => 'free',
                        'payment_status' => 'not_required',
                        'subtotal_amount' => 0,
                        'discount_amount' => 0,
                        'total_amount' => 0,
                        'sla_due_at' => date('Y-m-d H:i:s', time() + 600),
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }

            $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelId)
                ->where('id', (int) $stay['room_id'])
                ->update([
                    'housekeeping_status' => 'dirty',
                    'updated_at' => $now,
                ]);

            $cleanService = $this->db->table('services')
                ->where('hotel_id', $hotelId)
                ->where('slug', 'don-phong-ngay')
                ->get()
                ->getRowArray();

            $autoReqCode = 'HTXCLN' . preg_replace('/[^A-Z0-9]/', '', strtoupper($roomNumber)) . date('His') . random_int(10, 99);
            $this->db->table('service_requests')->insert([
                'hotel_id' => $hotelId,
                'request_code' => $autoReqCode,
                'room_id' => (int) $stay['room_id'],
                'stay_id' => null,
                'department_code' => 'housekeeping',
                'request_type' => 'housekeeping',
                'status' => 'pending',
                'priority' => 'high',
                'guest_name_snapshot' => 'Hệ thống Check-out',
                'guest_note' => "Dọn phòng sau Check-out cho Phòng {$roomNumber}",
                'payment_method' => 'free',
                'payment_status' => 'not_required',
                'subtotal_amount' => 0,
                'discount_amount' => 0,
                'total_amount' => 0,
                'sla_due_at' => date('Y-m-d H:i:s', time() + 30 * 60),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $autoReqId = (int) $this->db->insertID();
            $this->db->table('service_request_items')->insert([
                'hotel_id' => $hotelId,
                'request_id' => $autoReqId,
                'service_id' => $cleanService ? (int) $cleanService['id'] : null,
                'service_name_vi' => "Dọn vệ sinh phòng sau trả phòng (Phòng {$roomNumber})",
                'service_name_en' => "Post-Checkout Room Turnover (Room {$roomNumber})",
                'quantity' => 1,
                'unit_price' => 0,
                'line_total' => 0,
            ]);

            if (!empty($stay['reservation_id'])) {
                $this->db->table('reservations')
                    ->where('hotel_id', $hotelId)
                    ->where('id', (int) $stay['reservation_id'])
                    ->update([
                        'status' => 'completed',
                        'payment_status' => 'paid',
                        'updated_at' => $now,
                    ]);
            }

            $fresh = $this->db->table('room_stays')->where('id', $stayId)->get()->getRowArray();
            return [
                'stay' => $this->presentStay($fresh),
                'settledRoomAmount' => $roomBalanceDue,
                'settledServiceAmount' => $serviceBalanceDue,
                'settledAmount' => $roomBalanceDue + $serviceBalanceDue,
                'paymentMethod' => $paymentMethod,
            ];
        });

        NotificationHub::send($hotelId, 'room_checked_out', [], $result, ['websocket']);
        return $result;
    }

    public function regeneratePin(int $hotelId, int $stayId): array
    {
        $stay = $this->db->table('room_stays')
            ->where('hotel_id', $hotelId)
            ->where('id', $stayId)
            ->where('status', 'active')
            ->get()
            ->getRowArray();

        if (!$stay) {
            throw new \RuntimeException('Không tìm thấy phiên lưu trú đang hoạt động.');
        }

        $newPin = str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
        $this->db->table('room_stays')->where('id', $stayId)->update([
            'pin_code' => $newPin,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        $this->db->table('guest_sessions')->where('hotel_id', $hotelId)->where('stay_id', $stayId)->delete();

        return ['stayId' => $stayId, 'pinCode' => $newPin];
    }

    public function presentStay(array $s, ?array $reservation = null, int $roomPaidRaw = 0): array
    {
        $serviceTotal = (int) $s['folio_total'];
        $servicePaid = (int) $s['folio_paid'];
        $serviceBalance = max(0, $serviceTotal - $servicePaid);

        $roomTotal = 0;
        $roomPaidTotal = 0;
        $roomBalanceDue = 0;
        $bookingCode = null;
        if ($reservation) {
            $roomTotal = (int) $reservation['total_amount'];
            $bookingCode = (string) ($reservation['booking_code'] ?? '');
            $roomPaidTotal = $roomPaidRaw;
            if ($roomPaidTotal === 0) {
                if (($reservation['payment_status'] ?? '') === 'paid') {
                    $roomPaidTotal = $roomTotal;
                } elseif (($reservation['payment_status'] ?? '') === 'deposit_paid') {
                    $roomPaidTotal = (int) ($reservation['deposit_amount'] ?? 0);
                }
            }
            $roomBalanceDue = max(0, $roomTotal - $roomPaidTotal);
        }

        return [
            'id' => (int) $s['id'],
            'roomId' => (int) $s['room_id'],
            'reservationId' => $s['reservation_id'] ? (int) $s['reservation_id'] : null,
            'bookingCode' => $bookingCode,
            'guestName' => $s['guest_name'],
            'guestPhone' => $s['guest_phone'] ?? '',
            'guestIdNumber' => $s['guest_id_number'] ?? '',
            'guestIdVerified' => !empty($s['guest_id_verified']),
            'guestIdMeta' => !empty($s['guest_id_meta']) ? (json_decode((string) $s['guest_id_meta'], true) ?? null) : null,
            'guestCount' => (int) $s['guest_count'],
            'pinCode' => $s['pin_code'],
            'doorPin' => $s['door_pin'] ?? null,
            'checkInAt' => $s['check_in_at'],
            'expectedCheckOutAt' => $s['expected_check_out_at'],
            'checkoutRequestedAt' => $s['checkout_requested_at'] ?? null,
            'checkOutAt' => $s['check_out_at'],
            'status' => $s['status'],
            'folioTotal' => $serviceTotal,
            'folioPaid' => $servicePaid,
            'folioBalance' => $serviceBalance,
            'roomTotal' => $roomTotal,
            'roomPaidTotal' => $roomPaidTotal,
            'roomBalanceDue' => $roomBalanceDue,
            'serviceBalanceDue' => $serviceBalance,
            'totalBalanceDue' => $roomBalanceDue + $serviceBalance,
            'notes' => $s['notes'] ?? '',
        ];
    }

    private function resolveStayBilling(int $hotelId, array $stay): array
    {
        $serviceTotal = (int) $stay['folio_total'];
        $servicePaid = (int) $stay['folio_paid'];
        $serviceBalanceDue = max(0, $serviceTotal - $servicePaid);

        $resRow = null;
        $resSummary = null;
        $roomPayments = [];
        $roomPaidRaw = 0;
        $roomTotal = 0;
        $roomDepositTarget = 0;
        $roomDepositPaid = 0;
        $roomExtraPaid = 0;
        $roomPaidTotal = 0;
        $roomBalanceDue = 0;

        if (!empty($stay['reservation_id'])) {
            $resId = (int) $stay['reservation_id'];
            $resRow = $this->db->table('reservations r')
                ->select('r.*, rt.name_vi AS room_type_name')
                ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
                ->where('r.hotel_id', $hotelId)
                ->where('r.id', $resId)
                ->get()
                ->getRowArray();

            if ($resRow) {
                $roomPayRows = $this->db->table('payments')
                    ->where('hotel_id', $hotelId)
                    ->where('reference_type', 'reservation')
                    ->where('reference_id', $resId)
                    ->where('payment_status', 'success')
                    ->where('transfer_type', 'in')
                    ->orderBy('id', 'ASC')
                    ->get()
                    ->getResultArray();

                foreach ($roomPayRows as $p) {
                    $roomPaidRaw += (int) $p['amount'];
                    $roomPayments[] = [
                        'id' => (int) $p['id'],
                        'paymentCode' => $p['payment_code'],
                        'amount' => (int) $p['amount'],
                        'paymentMethod' => $p['payment_method'],
                        'transactionContent' => $p['transaction_content'] ?? '',
                        'paidAt' => $p['paid_at'] ?? $p['created_at'],
                    ];
                }

                $roomTotal = (int) $resRow['total_amount'];
                $roomDepositTarget = (int) $resRow['deposit_amount'];
                $roomPaidTotal = $roomPaidRaw;
                if ($roomPaidTotal === 0) {
                    if ($resRow['payment_status'] === 'paid') {
                        $roomPaidTotal = $roomTotal;
                    } elseif ($resRow['payment_status'] === 'deposit_paid') {
                        $roomPaidTotal = $roomDepositTarget;
                    }
                }
                $roomDepositPaid = $roomDepositTarget > 0 ? min($roomPaidTotal, $roomDepositTarget) : 0;
                $roomExtraPaid = max(0, $roomPaidTotal - $roomDepositPaid);
                $roomBalanceDue = max(0, $roomTotal - $roomPaidTotal);

                $resSummary = [
                    'id' => $resId,
                    'bookingCode' => $resRow['booking_code'],
                    'roomTypeName' => $resRow['room_type_name'] ?? '',
                    'checkInDate' => $resRow['check_in_date'],
                    'checkOutDate' => $resRow['check_out_date'],
                    'nights' => (int) $resRow['nights'],
                    'totalAmount' => $roomTotal,
                    'depositAmount' => $roomDepositTarget,
                    'paymentStatus' => $resRow['payment_status'],
                    'status' => $resRow['status'],
                ];
            }
        }

        return [
            'reservationRow' => $resRow,
            'reservationSummary' => $resSummary,
            'roomPaidRaw' => $roomPaidRaw,
            'roomPayments' => $roomPayments,
            'billing' => [
                'hasReservation' => $resRow !== null,
                'roomTotal' => $roomTotal,
                'roomDepositTarget' => $roomDepositTarget,
                'roomDepositPaid' => $roomDepositPaid,
                'roomExtraPaid' => $roomExtraPaid,
                'roomPaidTotal' => $roomPaidTotal,
                'roomBalanceDue' => $roomBalanceDue,
                'serviceTotal' => $serviceTotal,
                'servicePaid' => $servicePaid,
                'serviceBalanceDue' => $serviceBalanceDue,
                'grandTotalDue' => $roomBalanceDue + $serviceBalanceDue,
            ],
        ];
    }

    private function presentRoomType(array $r, int $totalRooms): array
    {
        return [
            'id' => (int) $r['id'],
            'slug' => $r['slug'],
            'nameVi' => $r['name_vi'],
            'nameEn' => $r['name_en'],
            'areaSqm' => (int) $r['area_sqm'],
            'maxGuests' => (int) $r['max_guests'],
            'bedTypeVi' => $r['bed_type_vi'],
            'bedTypeEn' => $r['bed_type_en'],
            'viewVi' => $r['view_vi'],
            'viewEn' => $r['view_en'],
            'basePrice' => (int) $r['base_price'],
            'amenities' => json_decode((string) ($r['amenities'] ?? '[]'), true) ?? [],
            'images' => json_decode((string) ($r['images'] ?? '[]'), true) ?? [],
            'descriptionVi' => $r['description_vi'] ?? '',
            'descriptionEn' => $r['description_en'] ?? '',
            'sortOrder' => (int) $r['sort_order'],
            'isActive' => (bool) (int) $r['is_active'],
            'totalRooms' => $totalRooms,
        ];
    }
}
