<?php

namespace App\Modules\QrStudio\Controllers;

use App\Core\BaseController;
use App\Modules\Tenant\Services\TenantService;
use CodeIgniter\HTTP\ResponseInterface;

class QrStudioController extends BaseController
{
    private const RESTAURANT_ZONE_ID = -100;

    public function index(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $tenantService = new TenantService();
        $hotel = $tenantService->getHotelById($hotelId);
        $settings = $tenantService->getSettingsMap($hotelId, false);
        $db = db_connect();

        $zoneFilter = trim((string) ($this->request->getGet('zone_id') ?? ''));
        $q = trim((string) ($this->request->getGet('q') ?? ''));

        $hotelSlug = $hotel['slug'] ?? 'hotelix';
        $baseClientUrl = rtrim((string) base_url('client/'), '/');
        $items = [];

        $includeRooms = $zoneFilter === '' || $zoneFilter === 'all' || (int) $zoneFilter !== self::RESTAURANT_ZONE_ID;
        $includeTables = $zoneFilter === '' || $zoneFilter === 'all' || (int) $zoneFilter === self::RESTAURANT_ZONE_ID;

        if ($includeRooms) {
            $builder = $db->table('hotel_rooms r')
                ->select('r.*, z.name_vi AS zone_name_vi, z.floor_number, rt.name_vi AS room_type_name')
                ->join('hotel_zones z', 'z.id = r.zone_id', 'left')
                ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
                ->where('r.hotel_id', $hotelId)
                ->where('r.location_type !=', 'restaurant_table')
                ->where('r.is_active', 1);

            if ($zoneFilter !== '' && $zoneFilter !== 'all') {
                $builder->where('r.zone_id', (int) $zoneFilter);
            }
            if ($q !== '') {
                $builder->groupStart()
                    ->like('r.room_number', $q)
                    ->orLike('r.display_name_vi', $q)
                    ->orLike('r.qr_token', $q)
                    ->groupEnd();
            }

            $rows = $builder->orderBy('z.sort_order', 'ASC')->orderBy('r.room_number', 'ASC')->get()->getResultArray();

            $activeStays = $db->table('room_stays')
                ->where('hotel_id', $hotelId)
                ->where('status', 'active')
                ->get()
                ->getResultArray();
            $stayMap = [];
            foreach ($activeStays as $s) {
                $stayMap[(int) $s['room_id']] = $s;
            }

            foreach ($rows as $r) {
                $roomId = (int) $r['id'];
                $stay = $stayMap[$roomId] ?? null;
                $qrPath = "/h/{$hotelSlug}/q/{$r['qr_token']}";
                $fallbackType = $r['room_number'] === 'LOBBY'
                    ? 'Quầy Tự Đặt Phòng & Check-in QR'
                    : ($r['room_number'] === 'RESTAURANT' ? 'Điểm Quét Nhà Hàng & Xếp Bàn' : 'Khu vực chung');
                $items[] = [
                    'id' => $roomId,
                    'entityKey' => 'room_' . $roomId,
                    'entityType' => 'room',
                    'tableId' => null,
                    'tableGroup' => null,
                    'roomNumber' => $r['room_number'],
                    'displayNameVi' => $r['display_name_vi'],
                    'displayNameEn' => $r['display_name_en'],
                    'locationType' => $r['location_type'],
                    'zoneId' => (int) $r['zone_id'],
                    'zoneName' => $r['zone_name_vi'] ?? '',
                    'roomTypeName' => $r['room_type_name'] ?? $fallbackType,
                    'qrToken' => $r['qr_token'],
                    'qrPath' => $qrPath,
                    'qrUrl' => $baseClientUrl . '/#' . $qrPath,
                    'isOccupied' => $stay !== null,
                    'activeGuestName' => $stay['guest_name'] ?? null,
                    'pinCode' => $stay['pin_code'] ?? null,
                    'doorPin' => $stay['door_pin'] ?? null,
                ];
            }
        }

        if ($includeTables) {
            $tbBuilder = $db->table('restaurant_tables')
                ->where('hotel_id', $hotelId)
                ->where('is_active', 1);
            if ($q !== '') {
                $tbBuilder->groupStart()
                    ->like('table_code', $q)
                    ->orLike('display_name_vi', $q)
                    ->orLike('qr_token', $q)
                    ->groupEnd();
            }
            $tableRows = $tbBuilder->orderBy('sort_order', 'ASC')->get()->getResultArray();

            foreach ($tableRows as $tb) {
                $tid = (int) $tb['id'];
                $qrPath = "/h/{$hotelSlug}/q/{$tb['qr_token']}";
                $groupLabel = $tb['table_group'] === 'in_house'
                    ? "Bàn Khách lưu trú · {$tb['capacity']} ghế"
                    : "Bàn Khách vãng lai · {$tb['capacity']} ghế";
                $items[] = [
                    'id' => 100000 + $tid,
                    'entityKey' => 'table_' . $tid,
                    'entityType' => 'restaurant_table',
                    'tableId' => $tid,
                    'tableGroup' => $tb['table_group'],
                    'roomNumber' => $tb['table_code'],
                    'displayNameVi' => $tb['display_name_vi'],
                    'displayNameEn' => $tb['display_name_en'],
                    'locationType' => 'restaurant_table',
                    'zoneId' => self::RESTAURANT_ZONE_ID,
                    'zoneName' => 'Nhà hàng (34 Bàn)',
                    'roomTypeName' => $groupLabel,
                    'qrToken' => $tb['qr_token'],
                    'qrPath' => $qrPath,
                    'qrUrl' => $baseClientUrl . '/#' . $qrPath,
                    'isOccupied' => in_array($tb['table_status'], ['reserved', 'occupied'], true),
                    'activeGuestName' => null,
                    'pinCode' => null,
                    'doorPin' => null,
                ];
            }
        }

        $zoneRows = $db->table('hotel_zones')
            ->select('id, name_vi, floor_number')
            ->where('hotel_id', $hotelId)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();

        $zones = array_map(static fn (array $z): array => [
            'id' => (int) $z['id'],
            'name' => (string) ($z['name_vi'] ?? ''),
            'floorNumber' => isset($z['floor_number']) ? (int) $z['floor_number'] : null,
        ], $zoneRows);

        $zones[] = [
            'id' => self::RESTAURANT_ZONE_ID,
            'name' => 'Nhà hàng (Bàn ăn K01–K20 & V01–V14)',
            'floorNumber' => null,
        ];

        return $this->respondSuccess([
            'hotel' => [
                'name' => $hotel['name'] ?? 'Hotelix Đà Lạt',
                'slug' => $hotelSlug,
                'phone' => $hotel['phone'] ?? '',
                'wifiSsid' => $settings['wifi_ssid'] ?? '',
                'wifiPassword' => $settings['wifi_password'] ?? '',
                'requireRoomPin' => (bool) ($settings['require_room_pin'] ?? true),
            ],
            'zones' => $zones,
            'items' => $items,
        ], 'Lấy danh sách mã QR phòng, khu vực và 34 bàn ăn thành công.');
    }

    public function rotate($roomId = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $roomId = (int) $roomId;
        $db = db_connect();
        $room = $db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('id', $roomId)
            ->get()
            ->getRowArray();

        if (!$room) {
            return $this->respondError('Không tìm thấy phòng hoặc khu vực.', 404);
        }

        $safeRoom = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', (string) $room['room_number']));
        $newToken = 'htx_' . $safeRoom . '_' . bin2hex(random_bytes(4));

        $db->table('hotel_rooms')->where('id', $roomId)->update([
            'qr_token' => $newToken,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        $input = $this->getRequestPayload();
        if (!empty($input['revokeSessions'])) {
            $db->table('guest_sessions')
                ->where('hotel_id', $hotelId)
                ->where('room_id', $roomId)
                ->delete();
        }

        $hotel = (new TenantService())->getHotelById($hotelId);
        $hotelSlug = $hotel['slug'] ?? 'hotelix';
        $qrPath = "/h/{$hotelSlug}/q/{$newToken}";

        return $this->respondSuccess([
            'id' => $roomId,
            'roomNumber' => $room['room_number'],
            'qrToken' => $newToken,
            'qrPath' => $qrPath,
            'qrUrl' => rtrim((string) base_url('client/'), '/') . '/#' . $qrPath,
        ], "Đã xoay mã QR mới cho {$room['display_name_vi']}.");
    }

    public function createLocation(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $input = $this->getRequestPayload();
        $roomNumber = strtoupper(trim((string) ($input['roomNumber'] ?? '')));
        $displayNameVi = trim((string) ($input['displayNameVi'] ?? ''));
        $displayNameEn = trim((string) ($input['displayNameEn'] ?? $displayNameVi));
        $zoneId = (int) ($input['zoneId'] ?? 0);
        $locationType = in_array($input['locationType'] ?? '', ['room', 'common_area', 'restaurant_table'], true) ? $input['locationType'] : 'room';
        $roomTypeId = !empty($input['roomTypeId']) ? (int) $input['roomTypeId'] : null;

        $db = db_connect();
        $now = date('Y-m-d H:i:s');

        if ($locationType === 'restaurant_table') {
            if ($roomNumber === '' || $displayNameVi === '') {
                return $this->respondError('Vui lòng nhập mã bàn (VD: V15) và tên hiển thị.', 422);
            }
            if ($db->table('restaurant_tables')->where('hotel_id', $hotelId)->where('table_code', $roomNumber)->countAllResults() > 0) {
                return $this->respondError("Mã bàn '{$roomNumber}' đã tồn tại.", 422);
            }
            $tableGroup = ($input['tableGroup'] ?? '') === 'in_house' ? 'in_house' : 'walk_in';
            $capacity = max(2, min(12, (int) ($input['capacity'] ?? 4)));
            $safeCode = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $roomNumber));
            $qrToken = 'htx_tbl_' . $safeCode . '_' . bin2hex(random_bytes(3));
            $maxSort = (int) ($db->table('restaurant_tables')->selectMax('sort_order', 'm')->where('hotel_id', $hotelId)->get()->getRowArray()['m'] ?? 34);

            $db->table('restaurant_tables')->insert([
                'hotel_id' => $hotelId,
                'table_code' => $roomNumber,
                'display_name_vi' => $displayNameVi,
                'display_name_en' => $displayNameEn,
                'table_group' => $tableGroup,
                'capacity' => $capacity,
                'qr_token' => $qrToken,
                'table_status' => 'available',
                'sort_order' => $maxSort + 1,
                'is_active' => 1,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return $this->respondSuccess([
                'id' => (int) $db->insertID(),
                'tableCode' => $roomNumber,
                'qrToken' => $qrToken,
            ], 'Đã tạo bàn nhà hàng & mã QR mới thành công.', 201);
        }

        if ($roomNumber === '' || $displayNameVi === '' || $zoneId <= 0) {
            return $this->respondError('Vui lòng nhập đầy đủ mã phòng/khu vực, tên hiển thị và tầng.', 422);
        }

        if ($db->table('hotel_rooms')->where('hotel_id', $hotelId)->where('room_number', $roomNumber)->countAllResults() > 0) {
            return $this->respondError("Mã vị trí '{$roomNumber}' đã tồn tại.", 422);
        }

        $safeRoom = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', $roomNumber));
        $qrToken = 'htx_' . $safeRoom . '_' . bin2hex(random_bytes(4));

        $db->table('hotel_rooms')->insert([
            'hotel_id' => $hotelId,
            'zone_id' => $zoneId,
            'room_type_id' => $locationType === 'room' ? $roomTypeId : null,
            'room_number' => $roomNumber,
            'display_name_vi' => $displayNameVi,
            'display_name_en' => $displayNameEn,
            'location_type' => $locationType,
            'qr_token' => $qrToken,
            'housekeeping_status' => 'clean',
            'is_active' => 1,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        return $this->respondSuccess([
            'id' => (int) $db->insertID(),
            'roomNumber' => $roomNumber,
            'qrToken' => $qrToken,
        ], 'Đã tạo vị trí QR mới thành công.', 201);
    }
}
