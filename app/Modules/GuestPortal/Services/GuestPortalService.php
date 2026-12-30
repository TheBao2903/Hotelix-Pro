<?php

namespace App\Modules\GuestPortal\Services;

use App\Core\BaseService;
use App\Libraries\VietQrHelper;
use App\Modules\Notification\Services\NotificationHub;
use App\Modules\Room\Services\RestaurantTableService;
use App\Modules\ServiceCatalog\Services\ServiceCatalogService;
use App\Modules\ServiceRequest\Services\ServiceRequestService;
use App\Modules\Tenant\Services\TenantService;
use App\Modules\Voucher\Services\VoucherService;

class GuestPortalService extends BaseService
{
    public function resolveQr(string $qrToken, string $sessionToken = ''): array
    {
        $cleanToken = trim($qrToken);
        $scannedTable = $this->db->table('restaurant_tables')
            ->where('qr_token', $cleanToken)
            ->where('is_active', 1)
            ->get()
            ->getRowArray();

        $room = $this->db->table('hotel_rooms r')
            ->select('r.*, z.name_vi AS zone_name_vi, z.name_en AS zone_name_en, z.floor_number, rt.name_vi AS room_type_name_vi, rt.name_en AS room_type_name_en')
            ->join('hotel_zones z', 'z.id = r.zone_id', 'left')
            ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
            ->where('r.qr_token', $cleanToken)
            ->where('r.is_active', 1)
            ->get()
            ->getRowArray();

        if (!$room && $scannedTable) {
            $room = $this->db->table('hotel_rooms r')
                ->select('r.*, z.name_vi AS zone_name_vi, z.name_en AS zone_name_en, z.floor_number, rt.name_vi AS room_type_name_vi, rt.name_en AS room_type_name_en')
                ->join('hotel_zones z', 'z.id = r.zone_id', 'left')
                ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
                ->where('r.hotel_id', (int) $scannedTable['hotel_id'])
                ->whereIn('r.room_number', ['RESTAURANT', 'LOBBY'])
                ->where('r.is_active', 1)
                ->orderBy("FIELD(r.room_number, 'RESTAURANT', 'LOBBY')", '', false)
                ->get()
                ->getRowArray();
            if ($room) {
                $room['room_number'] = $scannedTable['table_code'];
                $room['display_name_vi'] = $scannedTable['display_name_vi'];
                $room['display_name_en'] = $scannedTable['display_name_en'];
                $room['location_type'] = 'restaurant_table';
                $room['qr_token'] = $scannedTable['qr_token'];
            }
        } elseif ($room && $scannedTable) {
            $room['room_number'] = $scannedTable['table_code'];
            $room['display_name_vi'] = $scannedTable['display_name_vi'];
            $room['display_name_en'] = $scannedTable['display_name_en'];
            $room['location_type'] = 'restaurant_table';
        }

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

        $activeStay = null;
        $stayRoomRow = null;
        $isVerified = false;

        if ($room['location_type'] === 'room') {
            $activeStay = $this->db->table('room_stays')
                ->where('hotel_id', $hotelId)
                ->where('room_id', (int) $room['id'])
                ->where('status', 'active')
                ->orderBy('id', 'DESC')
                ->get()
                ->getRowArray();

            if ($activeStay) {
                $stayRoomRow = $room;
                if (!$requirePin) {
                    $isVerified = true;
                } elseif ($sessionToken !== '') {
                    $isVerified = $this->verifySessionForStay($hotelId, (int) $activeStay['id'], $sessionToken);
                }
            }
        } elseif ($sessionToken !== '' && preg_match('/^[a-f0-9]{64}$/D', $sessionToken)) {
            $gs = $this->db->table('guest_sessions gs')
                ->select('s.*, r.room_number AS stay_room_number, r.qr_token AS stay_qr_token, r.display_name_vi AS stay_room_name_vi, r.display_name_en AS stay_room_name_en')
                ->join('room_stays s', 's.id = gs.stay_id')
                ->join('hotel_rooms r', 'r.id = gs.room_id')
                ->where('gs.hotel_id', $hotelId)
                ->where('gs.token_hash', hash('sha256', $sessionToken))
                ->where('gs.expires_at >', gmdate('Y-m-d H:i:s'))
                ->where('s.status', 'active')
                ->get()
                ->getRowArray();
            if ($gs) {
                $activeStay = $gs;
                $stayRoomRow = [
                    'room_number' => $gs['stay_room_number'],
                    'qr_token' => $gs['stay_qr_token'],
                    'display_name_vi' => $gs['stay_room_name_vi'],
                    'display_name_en' => $gs['stay_room_name_en'],
                ];
                $isVerified = true;
            }
        }

        $portalMode = 'room_app';
        if ($room['location_type'] === 'restaurant_table' || $room['room_number'] === 'RESTAURANT') {
            $portalMode = 'restaurant_hub';
        } elseif ($room['location_type'] === 'common_area') {
            $portalMode = 'lobby_hub';
        }

        $tableService = new RestaurantTableService($this->db);
        $tableSummary = $tableService->getPublicSummary($hotelId);
        $tableRows = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('is_active', 1)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();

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
            'portalMode' => $portalMode,
            'utilities' => [
                'wifiSsid' => $settings['wifi_ssid'] ?? '',
                'wifiPassword' => $settings['wifi_password'] ?? '',
                'breakfastHours' => $settings['breakfast_hours'] ?? '06:30 - 09:30',
                'checkInTime' => $settings['checkin_time'] ?? '14:00',
                'checkOutTime' => $settings['checkout_time'] ?? '12:00',
                'hotlineZalo' => $settings['hotline_zalo'] ?? ($hotel['phone'] ?? ''),
                'requireRoomPin' => $requirePin,
                'demoPaymentEnabled' => filter_var($settings['demo_payment_enabled'] ?? 'true', FILTER_VALIDATE_BOOLEAN),
                'autoCheckinEnabled' => filter_var($settings['auto_checkin_enabled'] ?? 'true', FILTER_VALIDATE_BOOLEAN),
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
                'roomNumber' => $isVerified ? ($stayRoomRow['room_number'] ?? $room['room_number']) : null,
                'roomQrToken' => $isVerified ? ($stayRoomRow['qr_token'] ?? $room['qr_token']) : null,
                'guestName' => $isVerified ? $activeStay['guest_name'] : null,
                'doorPin' => $isVerified ? ($activeStay['door_pin'] ?? null) : null,
                'pinCode' => $isVerified ? ($activeStay['pin_code'] ?? null) : null,
                'guestIdVerified' => $isVerified ? !empty($activeStay['guest_id_verified']) : false,
                'expectedCheckOutAt' => $isVerified ? $activeStay['expected_check_out_at'] : null,
                'checkoutRequestedAt' => $isVerified ? ($activeStay['checkout_requested_at'] ?? null) : null,
                'folioTotal' => $isVerified ? (int) $activeStay['folio_total'] : 0,
                'folioPaid' => $isVerified ? (int) $activeStay['folio_paid'] : 0,
                'folioBalance' => $isVerified ? max(0, (int) $activeStay['folio_total'] - (int) $activeStay['folio_paid']) : 0,
            ] : [
                'isCheckedIn' => false,
                'isVerified' => false,
                'stayId' => null,
                'roomNumber' => null,
                'roomQrToken' => null,
                'guestName' => null,
                'doorPin' => null,
                'pinCode' => null,
                'guestIdVerified' => false,
                'expectedCheckOutAt' => null,
                'checkoutRequestedAt' => null,
                'folioTotal' => 0,
                'folioPaid' => 0,
                'folioBalance' => 0,
            ],
            'scannedTable' => $scannedTable ? [
                'id' => (int) $scannedTable['id'],
                'tableCode' => $scannedTable['table_code'],
                'displayNameVi' => $scannedTable['display_name_vi'],
                'displayNameEn' => $scannedTable['display_name_en'],
                'tableGroup' => $scannedTable['table_group'],
                'capacity' => (int) $scannedTable['capacity'],
                'tableStatus' => $scannedTable['table_status'],
                'qrToken' => $scannedTable['qr_token'],
            ] : null,
            'tableSummary' => $tableSummary,
            'restaurantTables' => array_map(static fn (array $tb) => [
                'id' => (int) $tb['id'],
                'roomNumber' => $tb['table_code'],
                'tableCode' => $tb['table_code'],
                'displayNameVi' => $tb['display_name_vi'],
                'displayNameEn' => $tb['display_name_en'],
                'tableGroup' => $tb['table_group'],
                'capacity' => (int) $tb['capacity'],
                'tableStatus' => $tb['table_status'],
                'qrToken' => $tb['qr_token'],
            ], $tableRows),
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
        $servingModeInput = trim((string) ($input['servingMode'] ?? $input['serving_mode'] ?? 'room_delivery'));
        $servingMode = in_array($servingModeInput, ['dine_in', 'room_delivery'], true) ? $servingModeInput : 'room_delivery';
        $guestsCount = max(1, min(12, (int) ($input['guestsCount'] ?? $input['guests_count'] ?? 2)));
        $preferredTableId = !empty($input['preferredTableId']) ? (int) $input['preferredTableId'] : null;
        $inputQrToken = trim((string) ($input['qrToken'] ?? $input['qr_token'] ?? ''));

        $assignedTable = null;
        $tableService = new RestaurantTableService($this->db);

        $createdList = $this->transaction(function () use (
            $hotelId,
            $roomId,
            $stayId,
            $ctx,
            $itemsInput,
            $guestNote,
            $scheduledAt,
            $voucherCode,
            $requestedPayMethod,
            $servingMode,
            $guestsCount,
            $preferredTableId,
            $inputQrToken,
            $input,
            $tableService,
            &$assignedTable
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

            if (isset($groupedByDept['fnb']) && $servingMode === 'dine_in') {
                $scannedTb = $inputQrToken !== ''
                    ? $this->db->table('restaurant_tables')->where('hotel_id', $hotelId)->where('qr_token', $inputQrToken)->where('is_active', 1)->get()->getRowArray()
                    : null;
                $tableService->validateOnSiteGuard($hotelId, $input, false);
                $assignedTable = $tableService->allocateTableForOrder($hotelId, [
                    'guestType' => 'in_house',
                    'stayId' => $stayId,
                    'roomId' => $roomId,
                    'roomNumber' => $ctx['roomNumber'],
                    'guestName' => $ctx['guestName'],
                    'guestsCount' => $guestsCount,
                    'paymentMode' => $requestedPayMethod === 'charge_to_room' ? 'charge_to_room' : ($requestedPayMethod === 'vietqr_sepay' ? 'prepaid' : 'postpaid'),
                    'preferredTableId' => $preferredTableId ?: ($scannedTb ? (int) $scannedTb['id'] : null),
                    'preferredQrToken' => $inputQrToken,
                    'isPhysicalTableQr' => $scannedTb !== null,
                ]);
            }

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
                $passQrToken = 'htx_pass_' . bin2hex(random_bytes(8));
                $slaDueAt = date('Y-m-d H:i:s', time() + $slaMinutes * 60);
                $isFnbDineIn = $dept === 'fnb' && $servingMode === 'dine_in' && $assignedTable !== null;
                $reqServingMode = $dept === 'fnb' ? ($isFnbDineIn ? 'dine_in' : 'room_delivery') : 'other';
                $modePrefix = $dept === 'fnb'
                    ? ($isFnbDineIn ? "[Ăn tại nhà hàng · Bàn {$assignedTable['tableCode']}]" : "[Giao lên tận Phòng {$ctx['roomNumber']}]")
                    : '';
                $fullGuestNote = trim($modePrefix . ($guestNote !== '' ? ' ' . $guestNote : ''));

                $this->db->table('service_requests')->insert([
                    'hotel_id' => $hotelId,
                    'request_code' => $reqCode,
                    'room_id' => $roomId,
                    'stay_id' => $stayId,
                    'dining_table_id' => $isFnbDineIn ? $assignedTable['tableId'] : null,
                    'dining_session_id' => $isFnbDineIn ? $assignedTable['sessionId'] : null,
                    'department_code' => $dept,
                    'request_type' => $reqType,
                    'serving_mode' => $reqServingMode,
                    'table_code_snapshot' => $isFnbDineIn ? $assignedTable['tableCode'] : null,
                    'status' => 'pending',
                    'priority' => $priority,
                    'scheduled_at' => $scheduledAt !== '' ? date('Y-m-d H:i:s', strtotime($scheduledAt)) : null,
                    'guest_name_snapshot' => $ctx['guestName'],
                    'is_walk_in' => 0,
                    'pass_qr_token' => $passQrToken,
                    'guest_note' => $fullGuestNote !== '' ? $fullGuestNote : null,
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
                    'note' => $isFnbDineIn
                        ? "Khách Phòng {$ctx['roomNumber']} đặt ăn tại nhà hàng (Tự xếp Bàn {$assignedTable['tableCode']})"
                        : ($dept === 'fnb' ? "Khách Phòng {$ctx['roomNumber']} đặt món giao lên tận phòng" : "Khách gửi yêu cầu từ QR Phòng {$ctx['roomNumber']}"),
                    'created_at' => $now,
                ]);

                if ($isFnbDineIn) {
                    $tableService->recalculateSession($hotelId, (int) $assignedTable['sessionId'], false);
                }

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
            'assignedTable' => $assignedTable,
        ];
    }

    public function listMyRequests(array $ctx): array
    {
        (new RestaurantTableService($this->db))->releaseExpiredHolds($ctx['hotelId']);
        $rows = $this->db->table('service_requests sr')
            ->select('sr.*, r.room_number, r.display_name_vi, r.display_name_en, u.full_name AS assignee_name, rt.table_code AS rt_table_code, rt.table_group AS rt_table_group, ds.status AS ds_status, ds.hold_expires_at AS ds_hold_expires_at, ds.session_code AS ds_session_code')
            ->join('hotel_rooms r', 'r.id = sr.room_id', 'left')
            ->join('users u', 'u.id = sr.assigned_to', 'left')
            ->join('restaurant_tables rt', 'rt.id = sr.dining_table_id', 'left')
            ->join('dining_sessions ds', 'ds.id = sr.dining_session_id', 'left')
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

            if (!empty($req['dining_session_id'])) {
                (new RestaurantTableService($this->db))->recalculateSession($ctx['hotelId'], (int) $req['dining_session_id'], true);
            }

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

    public function createWalkInRequests(array $input): array
    {
        $itemsInput = $input['items'] ?? [];
        if (!is_array($itemsInput) || empty($itemsInput)) {
            throw new \InvalidArgumentException('Vui lòng chọn ít nhất một món ăn hoặc dịch vụ.');
        }

        $qrToken = trim((string) ($input['qrToken'] ?? $input['qr_token'] ?? ''));
        $hotelSlug = trim((string) ($input['hotelSlug'] ?? $input['hotel_slug'] ?? 'hotelix'));
        $scannedTable = null;
        if ($qrToken !== '') {
            $scannedTable = $this->db->table('restaurant_tables')
                ->where('qr_token', $qrToken)
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
        }

        $room = null;
        if ($qrToken !== '') {
            $room = $this->db->table('hotel_rooms')
                ->where('qr_token', $qrToken)
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
        }
        if (!$room) {
            $hotelIdHint = $scannedTable ? (int) $scannedTable['hotel_id'] : null;
            if (!$hotelIdHint) {
                $hotel = (new TenantService($this->db))->resolveHotelBySlug($hotelSlug);
                if (!$hotel) {
                    throw new \RuntimeException('Không tìm thấy khách sạn.');
                }
                $hotelIdHint = (int) $hotel['id'];
            }
            $room = $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelIdHint)
                ->whereIn('room_number', ['RESTAURANT', 'LOBBY'])
                ->where('is_active', 1)
                ->orderBy("FIELD(room_number, 'RESTAURANT', 'LOBBY')", '', false)
                ->get()
                ->getRowArray();
        }
        if (!$room) {
            throw new \RuntimeException('Không tìm thấy điểm dịch vụ QR hợp lệ.');
        }

        $hotelId = (int) $room['hotel_id'];
        $roomId = (int) $room['id'];
        $tableLabel = trim((string) ($input['tableLabel'] ?? $input['table_label'] ?? ''));
        $guestName = trim((string) ($input['guestName'] ?? $input['guest_name'] ?? ''));
        $guestPhone = trim((string) ($input['guestPhone'] ?? $input['guest_phone'] ?? ''));
        $guestNote = trim((string) ($input['guestNote'] ?? $input['guest_note'] ?? ''));
        $scheduledAt = trim((string) ($input['scheduledAt'] ?? $input['scheduled_at'] ?? ''));
        $voucherCode = strtoupper(trim((string) ($input['voucherCode'] ?? $input['voucher_code'] ?? '')));
        $requestedPayMethod = trim((string) ($input['paymentMethod'] ?? $input['payment_method'] ?? 'vietqr_sepay'));
        $payMethod = in_array($requestedPayMethod, ['vietqr_sepay', 'cash'], true) ? $requestedPayMethod : 'vietqr_sepay';
        $guestsCount = max(1, min(12, (int) ($input['guestsCount'] ?? $input['guests_count'] ?? 2)));
        $preferredTableId = !empty($input['preferredTableId']) ? (int) $input['preferredTableId'] : ($scannedTable ? (int) $scannedTable['id'] : null);
        $isPhysicalTableQr = $scannedTable !== null;

        $locationLabel = $scannedTable
            ? (string) $scannedTable['display_name_vi']
            : ($tableLabel !== '' ? $tableLabel : (string) $room['display_name_vi']);
        $displayGuest = $guestName !== '' ? $guestName : "Khách vãng lai ({$locationLabel})";
        $combinedNote = trim(($tableLabel !== '' ? "Vị trí: {$tableLabel}. " : '') . $guestNote);

        $tableService = new RestaurantTableService($this->db);
        $assignedTable = null;

        $createdList = $this->transaction(function () use (
            $hotelId,
            $roomId,
            $room,
            $itemsInput,
            $displayGuest,
            $guestPhone,
            $combinedNote,
            $scheduledAt,
            $voucherCode,
            $payMethod,
            $guestsCount,
            $preferredTableId,
            $qrToken,
            $isPhysicalTableQr,
            $input,
            $tableService,
            &$assignedTable
        ) {
            $groupedByDept = [];
            $grandSubtotal = 0;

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
                if ((int) $svc['is_free'] === 1) {
                    throw new \InvalidArgumentException('Tiện ích buồng phòng miễn phí chỉ áp dụng cho khách đã Check-in lưu trú.');
                }

                $unitPrice = (int) $svc['price'];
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
                        $unitPrice = max(0, $unitPrice + (int) $opt['price_delta']);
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
            $reqService = new ServiceRequestService($this->db);
            $bank = (new TenantService($this->db))->getBankConfig($hotelId);

            if (isset($groupedByDept['fnb'])) {
                $isPostpaidRemote = $payMethod === 'cash' && !$isPhysicalTableQr;
                $tableService->validateOnSiteGuard($hotelId, $input, $isPostpaidRemote);
                $assignedTable = $tableService->allocateTableForOrder($hotelId, [
                    'guestType' => 'walk_in',
                    'guestName' => $displayGuest,
                    'guestPhone' => $guestPhone,
                    'guestsCount' => $guestsCount,
                    'paymentMode' => $payMethod === 'vietqr_sepay' ? 'prepaid' : 'postpaid',
                    'preferredTableId' => $preferredTableId,
                    'preferredQrToken' => $qrToken,
                    'isPhysicalTableQr' => $isPhysicalTableQr,
                ]);
            }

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
                $reqCode = 'HTXWK' . date('His') . random_int(10, 99);
                $passQrToken = 'htx_pass_' . bin2hex(random_bytes(8));
                $isFnbTable = $dept === 'fnb' && $assignedTable !== null;
                $tablePrefix = $isFnbTable
                    ? ($payMethod === 'cash'
                        ? "[Khách vãng lai · Bàn {$assignedTable['tableCode']} · Trả sau tại bàn]"
                        : "[Khách vãng lai · Bàn {$assignedTable['tableCode']}]")
                    : '';
                $fullWalkInNote = trim($tablePrefix . ($combinedNote !== '' ? ' ' . $combinedNote : ''));

                $this->db->table('service_requests')->insert([
                    'hotel_id' => $hotelId,
                    'request_code' => $reqCode,
                    'room_id' => $roomId,
                    'stay_id' => null,
                    'dining_table_id' => $isFnbTable ? $assignedTable['tableId'] : null,
                    'dining_session_id' => $isFnbTable ? $assignedTable['sessionId'] : null,
                    'department_code' => $dept,
                    'request_type' => $reqType,
                    'serving_mode' => $isFnbTable ? 'dine_in' : 'other',
                    'table_code_snapshot' => $isFnbTable ? $assignedTable['tableCode'] : null,
                    'status' => 'pending',
                    'priority' => 'normal',
                    'scheduled_at' => $scheduledAt !== '' ? date('Y-m-d H:i:s', strtotime($scheduledAt)) : null,
                    'guest_name_snapshot' => $displayGuest,
                    'guest_phone_snapshot' => $guestPhone !== '' ? $guestPhone : null,
                    'is_walk_in' => 1,
                    'pass_qr_token' => $passQrToken,
                    'guest_note' => $fullWalkInNote !== '' ? $fullWalkInNote : null,
                    'payment_method' => $payMethod,
                    'payment_status' => 'unpaid',
                    'voucher_code' => $deptDiscount > 0 ? $appliedVoucher : null,
                    'subtotal_amount' => $deptSubtotal,
                    'discount_amount' => $deptDiscount,
                    'total_amount' => $deptTotal,
                    'sla_due_at' => date('Y-m-d H:i:s', time() + $slaMinutes * 60),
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
                    'actor_name' => $displayGuest,
                    'from_status' => null,
                    'to_status' => 'pending',
                    'note' => $isFnbTable
                        ? "Khách vãng lai đặt món & tự xếp Bàn {$assignedTable['tableCode']} (" . ($payMethod === 'cash' ? 'Giữ chỗ 10p · Trả sau' : 'VietQR') . ')'
                        : "Khách vãng lai đặt dịch vụ từ {$room['display_name_vi']}",
                    'created_at' => $now,
                ]);

                if ($isFnbTable) {
                    $tableService->recalculateSession($hotelId, (int) $assignedTable['sessionId'], false);
                }

                $detail = $reqService->getDetail($hotelId, $requestId);
                if ($deptTotal > 0 && $bank['bank_code'] !== '' && $bank['account_no'] !== '') {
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
                $createdRequests[] = $detail;
            }

            return $createdRequests;
        });

        foreach ($createdList as $req) {
            NotificationHub::send($hotelId, 'service_request_created', [], $req, ['websocket']);
        }

        return [
            'requests' => $createdList,
            'count' => count($createdList),
            'assignedTable' => $assignedTable,
        ];
    }

    public function confirmRequestPaymentDemo(string $codeOrPass): array
    {
        $clean = trim($codeOrPass);
        $req = $this->db->table('service_requests')
            ->groupStart()
            ->where('request_code', strtoupper($clean))
            ->orWhere('pass_qr_token', $clean)
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$req) {
            throw new \RuntimeException('Không tìm thấy đơn dịch vụ.');
        }

        $hotelId = (int) $req['hotel_id'];
        $tenantService = new TenantService($this->db);
        $demoEnabled = filter_var($tenantService->getSetting($hotelId, 'demo_payment_enabled', 'true'), FILTER_VALIDATE_BOOLEAN);
        if (!$demoEnabled) {
            throw new \DomainException('Chế độ mô phỏng thanh toán demo đang tắt.');
        }

        $requestId = (int) $req['id'];
        $now = date('Y-m-d H:i:s');

        $detail = $this->transaction(function () use ($hotelId, $requestId, $req, $now) {
            $passToken = !empty($req['pass_qr_token']) ? (string) $req['pass_qr_token'] : ('htx_pass_' . bin2hex(random_bytes(8)));

            if ($req['payment_status'] !== 'paid' && (int) $req['total_amount'] > 0) {
                if ($req['payment_status'] === 'charged_to_room' && !empty($req['stay_id'])) {
                    $this->db->query(
                        'UPDATE room_stays SET folio_paid = LEAST(folio_total, folio_paid + ?), updated_at = ? WHERE hotel_id = ? AND id = ?',
                        [(int) $req['total_amount'], $now, $hotelId, (int) $req['stay_id']]
                    );
                }
                $this->db->table('service_requests')->where('id', $requestId)->update([
                    'payment_method' => 'vietqr_sepay',
                    'payment_status' => 'paid',
                    'pass_qr_token' => $passToken,
                    'updated_at' => $now,
                ]);
                $this->db->table('payments')->insert([
                    'hotel_id' => $hotelId,
                    'reference_type' => 'service_request',
                    'reference_id' => $requestId,
                    'payment_code' => 'DEMO-SVC-' . $req['request_code'] . '-' . time(),
                    'amount' => (int) $req['total_amount'],
                    'payment_method' => 'vietqr_sepay',
                    'payment_status' => 'success',
                    'transfer_type' => 'in',
                    'provider_tx_id' => 'DEMO_' . bin2hex(random_bytes(5)),
                    'transaction_content' => $req['request_code'] . ' - VietQR Demo 1 cham',
                    'paid_at' => $now,
                    'created_by' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                if (!empty($req['dining_session_id'])) {
                    (new RestaurantTableService($this->db))->onRequestPaid($hotelId, $requestId);
                }
            } elseif (empty($req['pass_qr_token'])) {
                $this->db->table('service_requests')->where('id', $requestId)->update([
                    'pass_qr_token' => $passToken,
                    'updated_at' => $now,
                ]);
            }

            return (new ServiceRequestService($this->db))->getDetail($hotelId, $requestId);
        });

        NotificationHub::send($hotelId, 'service_request_paid', [], $detail, ['websocket']);
        return $detail;
    }

    public function getServicePass(string $tokenOrCode): array
    {
        $clean = trim($tokenOrCode);
        if ($clean === '') {
            throw new \InvalidArgumentException('Vui lòng cung cấp mã QR dịch vụ.');
        }

        $row = $this->db->table('service_requests')
            ->groupStart()
            ->where('pass_qr_token', $clean)
            ->orWhere('request_code', strtoupper($clean))
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$row) {
            throw new \RuntimeException('Không tìm thấy mã QR dịch vụ phù hợp.');
        }

        $hotelId = (int) $row['hotel_id'];
        $tenantService = new TenantService($this->db);
        $hotel = $tenantService->getHotelById($hotelId);
        $detail = (new ServiceRequestService($this->db))->getDetail($hotelId, (int) $row['id']);

        if ($detail['paymentStatus'] === 'unpaid' && $detail['totalAmount'] > 0) {
            $bank = $tenantService->getBankConfig($hotelId);
            if ($bank['bank_code'] !== '' && $bank['account_no'] !== '') {
                $detail['vietQrUrl'] = VietQrHelper::generateQrUrl(
                    $detail['totalAmount'],
                    $detail['requestCode'],
                    $bank['bank_code'],
                    $bank['account_no'],
                    $bank['account_name']
                );
                $detail['bankInfo'] = [
                    'bankCode' => $bank['bank_code'],
                    'accountNo' => $bank['account_no'],
                    'accountName' => $bank['account_name'],
                    'transferContent' => $detail['requestCode'],
                ];
            }
        }

        return [
            'hotel' => $hotel,
            'demoPaymentEnabled' => filter_var($tenantService->getSetting($hotelId, 'demo_payment_enabled', 'true'), FILTER_VALIDATE_BOOLEAN),
            'request' => $detail,
        ];
    }

    public function requestExpressCheckout(array $ctx, bool $demoSettleFolio = false): array
    {
        $hotelId = $ctx['hotelId'];
        $stayId = $ctx['stayId'];
        $now = date('Y-m-d H:i:s');

        $result = $this->transaction(function () use ($hotelId, $stayId, $ctx, $demoSettleFolio, $now) {
            $stay = $this->db->table('room_stays')
                ->where('hotel_id', $hotelId)
                ->where('id', $stayId)
                ->where('status', 'active')
                ->get()
                ->getRowArray();

            if (!$stay) {
                throw new \RuntimeException('Phiên lưu trú không còn hoạt động.');
            }

            $tableService = new RestaurantTableService($this->db);
            $tableService->releaseExpiredHolds($hotelId);
            $unpaidTable = $this->db->table('dining_sessions ds')
                ->select('ds.id, t.table_code, COALESCE(SUM(sr.total_amount), 0) AS due_val')
                ->join('restaurant_tables t', 't.id = ds.table_id')
                ->join('service_requests sr', 'sr.dining_session_id = ds.id AND sr.status != "cancelled" AND sr.payment_status = "unpaid"', 'left')
                ->where('ds.hotel_id', $hotelId)
                ->where('ds.stay_id', $stayId)
                ->whereIn('ds.status', ['reserved', 'seated'])
                ->groupBy('ds.id, t.table_code')
                ->having('due_val >', 0)
                ->get()
                ->getRowArray();

            if ($unpaidTable) {
                $fmt = number_format((int) $unpaidTable['due_val'], 0, ',', '.');
                throw new \InvalidArgumentException("Bạn còn hóa đơn Bàn {$unpaidTable['table_code']} chưa thanh toán ({$fmt}đ). Vui lòng thanh toán tại nhà hàng hoặc nhờ lễ tân ghi sổ phòng trước khi trả phòng nhanh.");
            }

            $folioTotal = (int) $stay['folio_total'];
            $folioPaid = (int) $stay['folio_paid'];
            $balance = max(0, $folioTotal - $folioPaid);

            if ($demoSettleFolio && $balance > 0) {
                $demoEnabled = filter_var((new TenantService($this->db))->getSetting($hotelId, 'demo_payment_enabled', 'true'), FILTER_VALIDATE_BOOLEAN);
                if (!$demoEnabled) {
                    throw new \DomainException('Chế độ mô phỏng thanh toán demo đang tắt.');
                }
                $this->db->table('payments')->insert([
                    'hotel_id' => $hotelId,
                    'reference_type' => 'room_stay',
                    'reference_id' => $stayId,
                    'payment_code' => 'DEMO-FOLIO-' . $ctx['roomNumber'] . '-' . time(),
                    'amount' => $balance,
                    'payment_method' => 'vietqr_sepay',
                    'payment_status' => 'success',
                    'transfer_type' => 'in',
                    'provider_tx_id' => 'DEMO_' . bin2hex(random_bytes(5)),
                    'transaction_content' => "TAT TOAN EXPRESS CHECKOUT PHONG {$ctx['roomNumber']}",
                    'paid_at' => $now,
                    'created_by' => null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $this->db->table('service_requests')
                    ->where('hotel_id', $hotelId)
                    ->where('stay_id', $stayId)
                    ->where('payment_status', 'charged_to_room')
                    ->update(['payment_status' => 'paid', 'updated_at' => $now]);
                $folioPaid = $folioTotal;
                $balance = 0;
            }

            $this->db->table('room_stays')->where('id', $stayId)->update([
                'folio_paid' => $folioPaid,
                'checkout_requested_at' => $now,
                'updated_at' => $now,
            ]);

            return [
                'stayId' => $stayId,
                'roomNumber' => $ctx['roomNumber'],
                'folioTotal' => $folioTotal,
                'folioPaid' => $folioPaid,
                'folioBalance' => $balance,
                'checkoutRequestedAt' => $now,
            ];
        });

        NotificationHub::send($hotelId, 'express_checkout_requested', [], $result, ['websocket']);
        return $result;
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
