<?php

namespace App\Modules\Room\Services;

use App\Core\BaseService;
use App\Libraries\VietQrHelper;
use App\Modules\Notification\Services\NotificationHub;
use App\Modules\ServiceRequest\Services\ServiceRequestService;
use App\Modules\Tenant\Services\TenantService;

class RestaurantTableService extends BaseService
{
    public function getSecurityConfig(int $hotelId): array
    {
        $tenant = new TenantService($this->db);
        $settings = $tenant->getSettingsMap($hotelId, false);
        return [
            'geoEnabled' => filter_var($settings['restaurant_geo_enabled'] ?? false, FILTER_VALIDATE_BOOLEAN),
            'geoLat' => (float) ($settings['restaurant_geo_lat'] ?? 11.9404),
            'geoLng' => (float) ($settings['restaurant_geo_lng'] ?? 108.4583),
            'geoRadiusM' => max(30, (int) ($settings['restaurant_geo_radius_m'] ?? 150)),
            'holdMinutes' => max(3, min(60, (int) ($settings['restaurant_hold_minutes'] ?? 10))),
            'tablePinEnabled' => filter_var($settings['restaurant_table_pin_enabled'] ?? false, FILTER_VALIDATE_BOOLEAN),
            'dailyCode' => (string) ($settings['restaurant_daily_code'] ?? '2688'),
        ];
    }

    public function getPublicSummary(int $hotelId): array
    {
        $this->releaseExpiredHolds($hotelId);
        $rows = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('is_active', 1)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();

        $inHouseTotal = 0;
        $inHouseAvailable = 0;
        $walkInTotal = 0;
        $walkInAvailable = 0;
        foreach ($rows as $r) {
            if ($r['table_group'] === 'in_house') {
                $inHouseTotal++;
                if ($r['table_status'] === 'available') {
                    $inHouseAvailable++;
                }
            } else {
                $walkInTotal++;
                if ($r['table_status'] === 'available') {
                    $walkInAvailable++;
                }
            }
        }

        $sec = $this->getSecurityConfig($hotelId);

        return [
            'totalTables' => count($rows),
            'inHouseTotal' => $inHouseTotal,
            'inHouseAvailable' => $inHouseAvailable,
            'walkInTotal' => $walkInTotal,
            'walkInAvailable' => $walkInAvailable,
            'holdMinutes' => $sec['holdMinutes'],
            'geoEnabled' => $sec['geoEnabled'],
            'geoRadiusM' => $sec['geoRadiusM'],
            'tablePinEnabled' => $sec['tablePinEnabled'],
        ];
    }

    public function releaseExpiredHolds(int $hotelId): int
    {
        $now = date('Y-m-d H:i:s');
        $expired = $this->db->table('dining_sessions')
            ->where('hotel_id', $hotelId)
            ->where('status', 'reserved')
            ->where('paid_amount', 0)
            ->where('hold_expires_at IS NOT NULL', null, false)
            ->where('hold_expires_at <', $now)
            ->get()
            ->getResultArray();

        if (empty($expired)) {
            return 0;
        }

        $count = 0;
        foreach ($expired as $sess) {
            $sessId = (int) $sess['id'];
            $tableId = (int) $sess['table_id'];

            $cookingCount = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('dining_session_id', $sessId)
                ->whereIn('status', ['in_progress', 'completed'])
                ->countAllResults();
            if ($cookingCount > 0) {
                $this->db->table('dining_sessions')->where('id', $sessId)->update([
                    'status' => 'seated',
                    'seated_at' => $sess['seated_at'] ?: $now,
                    'hold_expires_at' => null,
                    'updated_at' => $now,
                ]);
                $this->db->table('restaurant_tables')
                    ->where('id', $tableId)
                    ->where('current_session_id', $sessId)
                    ->update(['table_status' => 'occupied', 'updated_at' => $now]);
                continue;
            }

            $openReqs = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('dining_session_id', $sessId)
                ->whereIn('status', ['pending', 'accepted'])
                ->where('payment_status', 'unpaid')
                ->get()
                ->getResultArray();

            foreach ($openReqs as $rq) {
                $this->db->table('service_requests')->where('id', (int) $rq['id'])->update([
                    'status' => 'cancelled',
                    'cancelled_at' => $now,
                    'staff_note' => 'Tự động hủy do quá thời gian giữ bàn 10 phút',
                    'updated_at' => $now,
                ]);
                $this->db->table('service_request_logs')->insert([
                    'hotel_id' => $hotelId,
                    'request_id' => (int) $rq['id'],
                    'actor_type' => 'system',
                    'actor_id' => null,
                    'actor_name' => 'Hệ thống Hotelix',
                    'from_status' => $rq['status'],
                    'to_status' => 'cancelled',
                    'note' => 'Quá 10 phút giữ bàn nhưng khách chưa xác nhận vào bàn, hệ thống tự động hủy đơn & nhả bàn.',
                    'created_at' => $now,
                ]);
            }

            $this->db->table('dining_sessions')->where('id', $sessId)->update([
                'status' => 'expired',
                'closed_at' => $now,
                'updated_at' => $now,
            ]);

            $this->db->table('restaurant_tables')
                ->where('id', $tableId)
                ->where('current_session_id', $sessId)
                ->update([
                    'table_status' => 'available',
                    'current_session_id' => null,
                    'updated_at' => $now,
                ]);

            $count++;
        }

        return $count;
    }

    public function validateOnSiteGuard(int $hotelId, array $input, bool $checkAntiSpamPhone = false): void
    {
        $sec = $this->getSecurityConfig($hotelId);

        if ($sec['geoEnabled']) {
            $lat = isset($input['geoLat']) && $input['geoLat'] !== '' ? (float) $input['geoLat'] : null;
            $lng = isset($input['geoLng']) && $input['geoLng'] !== '' ? (float) $input['geoLng'] : null;
            if ($lat === null || $lng === null || ($lat === 0.0 && $lng === 0.0)) {
                throw new \DomainException('Nhà hàng đang bật xác thực vị trí tại chỗ. Vui lòng bật định vị GPS trên điện thoại khi quét QR tại bàn.');
            }
            $distance = $this->haversineMeters($lat, $lng, $sec['geoLat'], $sec['geoLng']);
            if ($distance > $sec['geoRadiusM']) {
                $rounded = (int) round($distance);
                throw new \DomainException("Bạn đang ở ngoài khu vực Nhà hàng Hotelix (cách {$rounded}m, giới hạn {$sec['geoRadiusM']}m). QR bàn ăn chỉ hoạt động khi bạn có mặt tại nhà hàng.");
            }
        }

        if ($sec['tablePinEnabled']) {
            $pin = trim((string) ($input['tablePin'] ?? $input['table_pin'] ?? ''));
            if ($pin === '' || !hash_equals($sec['dailyCode'], $pin)) {
                throw new \DomainException('Mã xác nhận tại bàn không đúng. Vui lòng xem mã 4 số hiển thị trên bảng tại nhà hàng.');
            }
        }

        if ($checkAntiSpamPhone) {
            $phone = preg_replace('/\s+/', '', trim((string) ($input['guestPhone'] ?? $input['guest_phone'] ?? '')));
            if ($phone !== '') {
                $existingHold = $this->db->table('dining_sessions ds')
                    ->select('ds.id, t.table_code')
                    ->join('restaurant_tables t', 't.id = ds.table_id', 'left')
                    ->where('ds.hotel_id', $hotelId)
                    ->where('ds.guest_type', 'walk_in')
                    ->where('ds.status', 'reserved')
                    ->where('ds.paid_amount', 0)
                    ->where('ds.guest_phone', $phone)
                    ->get()
                    ->getRowArray();
                if ($existingHold) {
                    throw new \InvalidArgumentException("SĐT {$phone} hiện đang giữ Bàn {$existingHold['table_code']} (chưa thanh toán). Vui lòng tới bàn cũ hoặc chờ hết hạn 10 phút trước khi đặt thêm.");
                }
            }
        }
    }

    public function allocateTableForOrder(int $hotelId, array $opts): array
    {
        $this->releaseExpiredHolds($hotelId);

        $guestType = ($opts['guestType'] ?? 'walk_in') === 'in_house' ? 'in_house' : 'walk_in';
        $guestsCount = max(1, min(12, (int) ($opts['guestsCount'] ?? 2)));
        $stayId = !empty($opts['stayId']) ? (int) $opts['stayId'] : null;
        $roomId = !empty($opts['roomId']) ? (int) $opts['roomId'] : null;
        $roomNumber = trim((string) ($opts['roomNumber'] ?? ''));
        $guestName = trim((string) ($opts['guestName'] ?? '')) ?: ($guestType === 'in_house' ? "Khách phòng {$roomNumber}" : 'Khách vãng lai');
        $guestPhone = preg_replace('/\s+/', '', trim((string) ($opts['guestPhone'] ?? '')));
        $paymentMode = (string) ($opts['paymentMode'] ?? ($guestType === 'in_house' ? 'charge_to_room' : 'postpaid'));
        $preferredTableId = !empty($opts['preferredTableId']) ? (int) $opts['preferredTableId'] : null;
        $preferredQrToken = trim((string) ($opts['preferredQrToken'] ?? ''));
        $isPhysicalTableQr = !empty($opts['isPhysicalTableQr']);
        $sec = $this->getSecurityConfig($hotelId);
        $now = date('Y-m-d H:i:s');

        $table = null;
        if ($preferredTableId) {
            $table = $this->db->table('restaurant_tables')
                ->where('hotel_id', $hotelId)
                ->where('id', $preferredTableId)
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
        } elseif ($preferredQrToken !== '') {
            $table = $this->db->table('restaurant_tables')
                ->where('hotel_id', $hotelId)
                ->where('qr_token', $preferredQrToken)
                ->where('is_active', 1)
                ->get()
                ->getRowArray();
        }

        if ($guestType === 'in_house' && $stayId) {
            $existingStaySess = $this->db->table('dining_sessions ds')
                ->select('ds.*, t.table_code, t.display_name_vi, t.display_name_en, t.table_group, t.capacity, t.table_status, t.qr_token')
                ->join('restaurant_tables t', 't.id = ds.table_id')
                ->where('ds.hotel_id', $hotelId)
                ->where('ds.stay_id', $stayId)
                ->whereIn('ds.status', ['reserved', 'seated'])
                ->orderBy('ds.id', 'DESC')
                ->get()
                ->getRowArray();

            if ($existingStaySess) {
                return [
                    'tableId' => (int) $existingStaySess['table_id'],
                    'tableCode' => (string) $existingStaySess['table_code'],
                    'displayNameVi' => (string) $existingStaySess['display_name_vi'],
                    'displayNameEn' => (string) $existingStaySess['display_name_en'],
                    'tableGroup' => (string) $existingStaySess['table_group'],
                    'capacity' => (int) $existingStaySess['capacity'],
                    'sessionId' => (int) $existingStaySess['id'],
                    'sessionCode' => (string) $existingStaySess['session_code'],
                    'sessionStatus' => (string) $existingStaySess['status'],
                    'holdExpiresAt' => $existingStaySess['hold_expires_at'],
                    'reused' => true,
                ];
            }
        }

        if ($table) {
            if (!empty($table['current_session_id']) && in_array($table['table_status'], ['reserved', 'occupied'], true)) {
                $existingSess = $this->db->table('dining_sessions')
                    ->where('id', (int) $table['current_session_id'])
                    ->whereIn('status', ['reserved', 'seated'])
                    ->get()
                    ->getRowArray();

                if ($existingSess) {
                    $sameWalkInTable = $isPhysicalTableQr && $existingSess['guest_type'] === $guestType;
                    $sameInHouseStay = $guestType === 'in_house' && $stayId && (int) $existingSess['stay_id'] === $stayId;
                    if ($sameWalkInTable || $sameInHouseStay) {
                        if ($isPhysicalTableQr && $existingSess['status'] === 'reserved') {
                            $this->db->table('dining_sessions')->where('id', (int) $existingSess['id'])->update([
                                'status' => 'seated',
                                'seated_at' => $now,
                                'hold_expires_at' => null,
                                'updated_at' => $now,
                            ]);
                            $this->db->table('restaurant_tables')->where('id', (int) $table['id'])->update([
                                'table_status' => 'occupied',
                                'updated_at' => $now,
                            ]);
                            $existingSess['status'] = 'seated';
                            $existingSess['hold_expires_at'] = null;
                        }
                        return [
                            'tableId' => (int) $table['id'],
                            'tableCode' => (string) $table['table_code'],
                            'displayNameVi' => (string) $table['display_name_vi'],
                            'displayNameEn' => (string) $table['display_name_en'],
                            'tableGroup' => (string) $table['table_group'],
                            'capacity' => (int) $table['capacity'],
                            'sessionId' => (int) $existingSess['id'],
                            'sessionCode' => (string) $existingSess['session_code'],
                            'sessionStatus' => (string) $existingSess['status'],
                            'holdExpiresAt' => $existingSess['hold_expires_at'],
                            'reused' => true,
                        ];
                    }
                    $table = null;
                }
            } elseif ($table['table_status'] !== 'available' || $table['table_group'] !== $guestType) {
                $table = null;
            }
        }

        if (!$table) {
            $candidates = $this->db->table('restaurant_tables')
                ->where('hotel_id', $hotelId)
                ->where('table_group', $guestType)
                ->where('table_status', 'available')
                ->where('is_active', 1)
                ->orderBy('sort_order', 'ASC')
                ->get()
                ->getResultArray();

            if (empty($candidates)) {
                $groupLabel = $guestType === 'in_house' ? 'bàn Khách lưu trú (K01–K20)' : 'bàn Khách vãng lai (V01–V14)';
                throw new \RuntimeException("Hiện tại toàn bộ {$groupLabel} đều đang có khách hoặc chờ dọn. Vui lòng thử lại sau ít phút hoặc liên hệ nhân viên nhà hàng.");
            }

            usort($candidates, static function (array $a, array $b) use ($guestsCount): int {
                $aFits = (int) $a['capacity'] >= $guestsCount ? 0 : 1;
                $bFits = (int) $b['capacity'] >= $guestsCount ? 0 : 1;
                if ($aFits !== $bFits) {
                    return $aFits <=> $bFits;
                }
                $aDiff = abs((int) $a['capacity'] - $guestsCount);
                $bDiff = abs((int) $b['capacity'] - $guestsCount);
                if ($aDiff !== $bDiff) {
                    return $aDiff <=> $bDiff;
                }
                return ((int) $a['sort_order']) <=> ((int) $b['sort_order']);
            });
            $table = $candidates[0];
        }

        $isImmediateSeated = $isPhysicalTableQr || $paymentMode === 'prepaid';
        $sessionStatus = $isImmediateSeated ? 'seated' : 'reserved';
        $tableStatus = $isImmediateSeated ? 'occupied' : 'reserved';
        $holdExpiresAt = $isImmediateSeated ? null : date('Y-m-d H:i:s', time() + $sec['holdMinutes'] * 60);
        $sessionCode = 'TBL' . date('ymdHis') . random_int(10, 99);

        $this->db->table('dining_sessions')->insert([
            'hotel_id' => $hotelId,
            'session_code' => $sessionCode,
            'table_id' => (int) $table['id'],
            'guest_type' => $guestType,
            'stay_id' => $stayId,
            'room_id' => $roomId,
            'room_number_snapshot' => $roomNumber !== '' ? $roomNumber : null,
            'guest_name' => $guestName,
            'guest_phone' => $guestPhone !== '' ? $guestPhone : null,
            'guests_count' => $guestsCount,
            'payment_mode' => $paymentMode,
            'status' => $sessionStatus,
            'hold_expires_at' => $holdExpiresAt,
            'subtotal_amount' => 0,
            'discount_amount' => 0,
            'total_amount' => 0,
            'paid_amount' => 0,
            'seated_at' => $isImmediateSeated ? $now : null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $sessionId = (int) $this->db->insertID();

        $this->db->table('restaurant_tables')->where('id', (int) $table['id'])->update([
            'table_status' => $tableStatus,
            'current_session_id' => $sessionId,
            'updated_at' => $now,
        ]);

        return [
            'tableId' => (int) $table['id'],
            'tableCode' => (string) $table['table_code'],
            'displayNameVi' => (string) $table['display_name_vi'],
            'displayNameEn' => (string) $table['display_name_en'],
            'tableGroup' => (string) $table['table_group'],
            'capacity' => (int) $table['capacity'],
            'sessionId' => $sessionId,
            'sessionCode' => $sessionCode,
            'sessionStatus' => $sessionStatus,
            'holdExpiresAt' => $holdExpiresAt,
            'reused' => false,
        ];
    }

    public function recalculateSession(int $hotelId, int $sessionId, bool $releaseIfEmpty = false): ?array
    {
        $sess = $this->db->table('dining_sessions')
            ->where('hotel_id', $hotelId)
            ->where('id', $sessionId)
            ->get()
            ->getRowArray();

        if (!$sess) {
            return null;
        }

        $reqs = $this->db->table('service_requests')
            ->where('hotel_id', $hotelId)
            ->where('dining_session_id', $sessionId)
            ->where('department_code', 'fnb')
            ->where('status !=', 'cancelled')
            ->get()
            ->getResultArray();

        $subtotal = 0;
        $discount = 0;
        $total = 0;
        $paid = 0;

        foreach ($reqs as $r) {
            $subtotal += (int) $r['subtotal_amount'];
            $discount += (int) $r['discount_amount'];
            $total += (int) $r['total_amount'];
            if (in_array($r['payment_status'], ['paid', 'charged_to_room'], true)) {
                $paid += (int) $r['total_amount'];
            }
        }

        $now = date('Y-m-d H:i:s');
        $update = [
            'subtotal_amount' => $subtotal,
            'discount_amount' => $discount,
            'total_amount' => $total,
            'paid_amount' => $paid,
            'updated_at' => $now,
        ];

        if ($releaseIfEmpty && empty($reqs) && in_array($sess['status'], ['reserved', 'seated'], true) && $paid === 0) {
            $update['status'] = 'cancelled';
            $update['closed_at'] = $now;
            $this->db->table('restaurant_tables')
                ->where('id', (int) $sess['table_id'])
                ->where('current_session_id', $sessionId)
                ->update([
                    'table_status' => 'available',
                    'current_session_id' => null,
                    'updated_at' => $now,
                ]);
        }

        $this->db->table('dining_sessions')->where('id', $sessionId)->update($update);
        return array_merge($sess, $update);
    }

    public function onRequestPaid(int $hotelId, int $requestId): void
    {
        $req = $this->db->table('service_requests')
            ->where('hotel_id', $hotelId)
            ->where('id', $requestId)
            ->get()
            ->getRowArray();

        if (!$req || empty($req['dining_session_id'])) {
            return;
        }

        $sessId = (int) $req['dining_session_id'];
        $sess = $this->recalculateSession($hotelId, $sessId, false);
        if (!$sess) {
            return;
        }

        $now = date('Y-m-d H:i:s');
        if ($sess['status'] === 'reserved') {
            $this->db->table('dining_sessions')->where('id', $sessId)->update([
                'status' => 'seated',
                'payment_mode' => 'prepaid',
                'hold_expires_at' => null,
                'seated_at' => $sess['seated_at'] ?: $now,
                'updated_at' => $now,
            ]);
            $this->db->table('restaurant_tables')
                ->where('id', (int) $sess['table_id'])
                ->where('current_session_id', $sessId)
                ->update([
                    'table_status' => 'occupied',
                    'updated_at' => $now,
                ]);
        }
    }

    public function onHousekeepingCompleted(int $hotelId, int $tableId): void
    {
        $table = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('id', $tableId)
            ->get()
            ->getRowArray();

        if ($table && $table['table_status'] === 'cleaning') {
            $this->db->table('restaurant_tables')->where('id', $tableId)->update([
                'table_status' => 'available',
                'current_session_id' => null,
                'updated_at' => date('Y-m-d H:i:s'),
            ]);
        }
    }

    public function guestCheckInToTable(string $sessionCode): array
    {
        $clean = strtoupper(trim($sessionCode));
        $sess = $this->db->table('dining_sessions')
            ->where('session_code', $clean)
            ->get()
            ->getRowArray();

        if (!$sess) {
            throw new \RuntimeException('Không tìm thấy phiên giữ bàn tương ứng.');
        }

        $hotelId = (int) $sess['hotel_id'];
        $this->releaseExpiredHolds($hotelId);

        $fresh = $this->db->table('dining_sessions')->where('id', (int) $sess['id'])->get()->getRowArray();
        if (!$fresh || $fresh['status'] === 'expired' || $fresh['status'] === 'cancelled') {
            throw new \DomainException('Phiên giữ bàn này đã hết hạn 10 phút hoặc đã hủy. Vui lòng đặt lại bàn mới.');
        }

        $now = date('Y-m-d H:i:s');
        if ($fresh['status'] === 'reserved') {
            $this->db->table('dining_sessions')->where('id', (int) $fresh['id'])->update([
                'status' => 'seated',
                'hold_expires_at' => null,
                'seated_at' => $now,
                'updated_at' => $now,
            ]);
            $this->db->table('restaurant_tables')->where('id', (int) $fresh['table_id'])->update([
                'table_status' => 'occupied',
                'updated_at' => $now,
            ]);
        }

        $table = $this->db->table('restaurant_tables')->where('id', (int) $fresh['table_id'])->get()->getRowArray();
        return [
            'sessionCode' => $fresh['session_code'],
            'status' => 'seated',
            'tableCode' => $table['table_code'] ?? '',
            'displayNameVi' => $table['display_name_vi'] ?? '',
            'seatedAt' => $now,
        ];
    }

    public function listTables(int $hotelId, array $filters = []): array
    {
        $releasedCount = $this->releaseExpiredHolds($hotelId);

        $allTables = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('is_active', 1)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();

        $sessionIds = array_values(array_filter(array_map(static fn ($t) => (int) ($t['current_session_id'] ?? 0), $allTables)));
        $sessionMap = [];
        $orderStatsMap = [];

        if (!empty($sessionIds)) {
            $sessions = $this->db->table('dining_sessions')
                ->where('hotel_id', $hotelId)
                ->whereIn('id', $sessionIds)
                ->get()
                ->getResultArray();
            foreach ($sessions as $s) {
                $sessionMap[(int) $s['id']] = $s;
            }

            $reqs = $this->db->table('service_requests')
                ->select('dining_session_id, status, payment_status, total_amount')
                ->where('hotel_id', $hotelId)
                ->where('department_code', 'fnb')
                ->where('status !=', 'cancelled')
                ->whereIn('dining_session_id', $sessionIds)
                ->get()
                ->getResultArray();

            foreach ($reqs as $rq) {
                $sid = (int) $rq['dining_session_id'];
                if (!isset($orderStatsMap[$sid])) {
                    $orderStatsMap[$sid] = ['orderCount' => 0, 'pendingKitchen' => 0, 'cookingKitchen' => 0, 'servedKitchen' => 0, 'unpaidAmount' => 0];
                }
                $orderStatsMap[$sid]['orderCount']++;
                if ($rq['status'] === 'pending') {
                    $orderStatsMap[$sid]['pendingKitchen']++;
                } elseif (in_array($rq['status'], ['accepted', 'in_progress'], true)) {
                    $orderStatsMap[$sid]['cookingKitchen']++;
                } elseif ($rq['status'] === 'completed') {
                    $orderStatsMap[$sid]['servedKitchen']++;
                }
                if ($rq['payment_status'] === 'unpaid') {
                    $orderStatsMap[$sid]['unpaidAmount'] += (int) $rq['total_amount'];
                }
            }
        }

        $cleaningMap = [];
        $cleaningReqs = $this->db->table('service_requests')
            ->select('id, request_code, dining_table_id, status, sla_due_at, created_at')
            ->where('hotel_id', $hotelId)
            ->where('department_code', 'housekeeping')
            ->where('dining_table_id IS NOT NULL', null, false)
            ->whereIn('status', ['pending', 'accepted', 'in_progress'])
            ->get()
            ->getResultArray();
        foreach ($cleaningReqs as $cr) {
            $cleaningMap[(int) $cr['dining_table_id']] = [
                'requestId' => (int) $cr['id'],
                'requestCode' => $cr['request_code'],
                'status' => $cr['status'],
                'slaDueAt' => $cr['sla_due_at'],
                'createdAt' => $cr['created_at'],
            ];
        }

        $summary = [
            'total' => count($allTables),
            'inHouseTotal' => 0,
            'inHouseAvailable' => 0,
            'inHouseBusy' => 0,
            'walkInTotal' => 0,
            'walkInAvailable' => 0,
            'walkInBusy' => 0,
            'available' => 0,
            'reserved' => 0,
            'occupied' => 0,
            'cleaning' => 0,
            'activeRevenue' => 0,
            'unpaidRevenue' => 0,
            'autoReleasedNow' => $releasedCount,
        ];

        $hotel = (new TenantService($this->db))->getHotelById($hotelId);
        $hotelSlug = $hotel['slug'] ?? 'hotelix';
        $items = [];
        $nowTs = time();

        foreach ($allTables as $t) {
            $tid = (int) $t['id'];
            $sid = (int) ($t['current_session_id'] ?? 0);
            $sess = $sid > 0 ? ($sessionMap[$sid] ?? null) : null;
            $st = (string) $t['table_status'];
            $grp = (string) $t['table_group'];

            if ($grp === 'in_house') {
                $summary['inHouseTotal']++;
                if ($st === 'available') {
                    $summary['inHouseAvailable']++;
                } else {
                    $summary['inHouseBusy']++;
                }
            } else {
                $summary['walkInTotal']++;
                if ($st === 'available') {
                    $summary['walkInAvailable']++;
                } else {
                    $summary['walkInBusy']++;
                }
            }
            if (isset($summary[$st])) {
                $summary[$st]++;
            }

            $sessionSummary = null;
            if ($sess) {
                $stats = $orderStatsMap[$sid] ?? ['orderCount' => 0, 'pendingKitchen' => 0, 'cookingKitchen' => 0, 'servedKitchen' => 0, 'unpaidAmount' => 0];
                $totalAmt = (int) $sess['total_amount'];
                $paidAmt = (int) $sess['paid_amount'];
                $balanceAmt = max(0, $totalAmt - $paidAmt);
                $summary['activeRevenue'] += $totalAmt;
                $summary['unpaidRevenue'] += $balanceAmt;

                $holdSec = null;
                if ($sess['status'] === 'reserved' && !empty($sess['hold_expires_at'])) {
                    $holdSec = max(0, strtotime((string) $sess['hold_expires_at']) - $nowTs);
                }

                $sessionSummary = [
                    'id' => $sid,
                    'sessionCode' => $sess['session_code'],
                    'guestType' => $sess['guest_type'],
                    'stayId' => $sess['stay_id'] ? (int) $sess['stay_id'] : null,
                    'roomNumber' => $sess['room_number_snapshot'],
                    'guestName' => $sess['guest_name'],
                    'guestPhone' => $sess['guest_phone'] ?? '',
                    'guestsCount' => (int) $sess['guests_count'],
                    'paymentMode' => $sess['payment_mode'],
                    'status' => $sess['status'],
                    'holdExpiresAt' => $sess['hold_expires_at'],
                    'holdSecondsLeft' => $holdSec,
                    'subtotalAmount' => (int) $sess['subtotal_amount'],
                    'discountAmount' => (int) $sess['discount_amount'],
                    'totalAmount' => $totalAmt,
                    'paidAmount' => $paidAmt,
                    'balanceAmount' => $balanceAmt,
                    'orderCount' => $stats['orderCount'],
                    'pendingKitchen' => $stats['pendingKitchen'],
                    'cookingKitchen' => $stats['cookingKitchen'],
                    'servedKitchen' => $stats['servedKitchen'],
                    'seatedAt' => $sess['seated_at'],
                    'createdAt' => $sess['created_at'],
                ];
            }

            if (!empty($filters['group']) && $filters['group'] !== 'all' && $grp !== $filters['group']) {
                continue;
            }
            if (!empty($filters['status']) && $filters['status'] !== 'all' && $st !== $filters['status']) {
                continue;
            }
            if (!empty($filters['q'])) {
                $q = mb_strtolower(trim((string) $filters['q']));
                $hay = mb_strtolower($t['table_code'] . ' ' . $t['display_name_vi'] . ' ' . ($sess['guest_name'] ?? '') . ' ' . ($sess['guest_phone'] ?? '') . ' ' . ($sess['room_number_snapshot'] ?? ''));
                if (mb_strpos($hay, $q) === false) {
                    continue;
                }
            }

            $items[] = [
                'id' => $tid,
                'tableCode' => $t['table_code'],
                'displayNameVi' => $t['display_name_vi'],
                'displayNameEn' => $t['display_name_en'],
                'tableGroup' => $grp,
                'capacity' => (int) $t['capacity'],
                'qrToken' => $t['qr_token'],
                'qrPath' => "/h/{$hotelSlug}/q/{$t['qr_token']}",
                'tableStatus' => $st,
                'session' => $sessionSummary,
                'cleaningRequest' => $cleaningMap[$tid] ?? null,
            ];
        }

        $activeStays = $this->db->table('room_stays s')
            ->select('s.id AS stay_id, s.room_id, r.room_number, s.guest_name, s.guest_phone')
            ->join('hotel_rooms r', 'r.id = s.room_id')
            ->where('s.hotel_id', $hotelId)
            ->where('s.status', 'active')
            ->orderBy('r.room_number', 'ASC')
            ->get()
            ->getResultArray();

        return [
            'items' => $items,
            'summary' => $summary,
            'security' => $this->getSecurityConfig($hotelId),
            'activeStays' => array_map(static fn (array $st) => [
                'stayId' => (int) $st['stay_id'],
                'roomId' => (int) $st['room_id'],
                'roomNumber' => $st['room_number'],
                'guestName' => $st['guest_name'],
                'guestPhone' => $st['guest_phone'] ?? '',
            ], $activeStays),
        ];
    }

    public function getTableDetail(int $hotelId, int $tableId): array
    {
        $this->releaseExpiredHolds($hotelId);

        $table = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('id', $tableId)
            ->get()
            ->getRowArray();

        if (!$table) {
            throw new \RuntimeException('Không tìm thấy bàn ăn.');
        }

        $hotel = (new TenantService($this->db))->getHotelById($hotelId);
        $hotelSlug = $hotel['slug'] ?? 'hotelix';
        $session = null;
        $orders = [];
        $vietQrUrl = null;
        $bankInfo = null;

        if (!empty($table['current_session_id'])) {
            $sessId = (int) $table['current_session_id'];
            $this->recalculateSession($hotelId, $sessId, false);
            $sessRow = $this->db->table('dining_sessions')->where('id', $sessId)->get()->getRowArray();
            if ($sessRow) {
                $reqRows = $this->db->table('service_requests sr')
                    ->select('sr.*, r.room_number, r.display_name_vi, r.display_name_en, u.full_name AS assignee_name')
                    ->join('hotel_rooms r', 'r.id = sr.room_id', 'left')
                    ->join('users u', 'u.id = sr.assigned_to', 'left')
                    ->where('sr.hotel_id', $hotelId)
                    ->where('sr.dining_session_id', $sessId)
                    ->where('sr.department_code', 'fnb')
                    ->orderBy('sr.created_at', 'ASC')
                    ->get()
                    ->getResultArray();

                $orders = (new ServiceRequestService($this->db))->hydrateRequests($hotelId, $reqRows);

                $totalAmt = (int) $sessRow['total_amount'];
                $paidAmt = (int) $sessRow['paid_amount'];
                $balanceAmt = max(0, $totalAmt - $paidAmt);
                $unpaidDirect = 0;
                $chargedRoomAmt = 0;
                foreach ($orders as $o) {
                    if ($o['status'] === 'cancelled') {
                        continue;
                    }
                    if ($o['paymentStatus'] === 'unpaid') {
                        $unpaidDirect += (int) $o['totalAmount'];
                    } elseif ($o['paymentStatus'] === 'charged_to_room') {
                        $chargedRoomAmt += (int) $o['totalAmount'];
                    }
                }

                $holdSec = ($sessRow['status'] === 'reserved' && !empty($sessRow['hold_expires_at']))
                    ? max(0, strtotime((string) $sessRow['hold_expires_at']) - time())
                    : null;

                $session = [
                    'id' => $sessId,
                    'sessionCode' => $sessRow['session_code'],
                    'guestType' => $sessRow['guest_type'],
                    'stayId' => $sessRow['stay_id'] ? (int) $sessRow['stay_id'] : null,
                    'roomId' => $sessRow['room_id'] ? (int) $sessRow['room_id'] : null,
                    'roomNumber' => $sessRow['room_number_snapshot'],
                    'guestName' => $sessRow['guest_name'],
                    'guestPhone' => $sessRow['guest_phone'] ?? '',
                    'guestsCount' => (int) $sessRow['guests_count'],
                    'paymentMode' => $sessRow['payment_mode'],
                    'status' => $sessRow['status'],
                    'holdExpiresAt' => $sessRow['hold_expires_at'],
                    'holdSecondsLeft' => $holdSec,
                    'subtotalAmount' => (int) $sessRow['subtotal_amount'],
                    'discountAmount' => (int) $sessRow['discount_amount'],
                    'totalAmount' => $totalAmt,
                    'paidAmount' => $paidAmt,
                    'unpaidDirectAmount' => $unpaidDirect,
                    'chargedToRoomAmount' => $chargedRoomAmt,
                    'balanceAmount' => $balanceAmt,
                    'notes' => $sessRow['notes'] ?? '',
                    'seatedAt' => $sessRow['seated_at'],
                    'createdAt' => $sessRow['created_at'],
                ];

                if ($unpaidDirect > 0) {
                    $bank = (new TenantService($this->db))->getBankConfig($hotelId);
                    if ($bank['bank_code'] !== '' && $bank['account_no'] !== '') {
                        $transferRef = $sessRow['session_code'];
                        $vietQrUrl = VietQrHelper::generateQrUrl($unpaidDirect, $transferRef, $bank['bank_code'], $bank['account_no'], $bank['account_name']);
                        $bankInfo = [
                            'bankCode' => $bank['bank_code'],
                            'accountNo' => $bank['account_no'],
                            'accountName' => $bank['account_name'],
                            'transferContent' => $transferRef,
                        ];
                    }
                }
            }
        }

        $cleaningReq = $this->db->table('service_requests')
            ->where('hotel_id', $hotelId)
            ->where('department_code', 'housekeeping')
            ->where('dining_table_id', $tableId)
            ->whereIn('status', ['pending', 'accepted', 'in_progress'])
            ->orderBy('id', 'DESC')
            ->get()
            ->getRowArray();

        $availableTargets = $this->db->table('restaurant_tables')
            ->select('id, table_code, display_name_vi, table_group, capacity')
            ->where('hotel_id', $hotelId)
            ->where('table_status', 'available')
            ->where('is_active', 1)
            ->where('id !=', $tableId)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();

        return [
            'table' => [
                'id' => (int) $table['id'],
                'tableCode' => $table['table_code'],
                'displayNameVi' => $table['display_name_vi'],
                'displayNameEn' => $table['display_name_en'],
                'tableGroup' => $table['table_group'],
                'capacity' => (int) $table['capacity'],
                'qrToken' => $table['qr_token'],
                'qrPath' => "/h/{$hotelSlug}/q/{$table['qr_token']}",
                'tableStatus' => $table['table_status'],
            ],
            'session' => $session,
            'orders' => $orders,
            'vietQrUrl' => $vietQrUrl,
            'bankInfo' => $bankInfo,
            'cleaningRequest' => $cleaningReq ? [
                'id' => (int) $cleaningReq['id'],
                'requestCode' => $cleaningReq['request_code'],
                'status' => $cleaningReq['status'],
                'slaDueAt' => $cleaningReq['sla_due_at'],
                'createdAt' => $cleaningReq['created_at'],
            ] : null,
            'availableTransferTables' => array_map(static fn (array $r) => [
                'id' => (int) $r['id'],
                'tableCode' => $r['table_code'],
                'displayNameVi' => $r['display_name_vi'],
                'tableGroup' => $r['table_group'],
                'capacity' => (int) $r['capacity'],
            ], $availableTargets),
        ];
    }

    public function seatReservedTable(int $hotelId, int $tableId, array $user): array
    {
        $table = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('id', $tableId)
            ->get()
            ->getRowArray();

        if (!$table || empty($table['current_session_id'])) {
            throw new \RuntimeException('Bàn này hiện không có phiên giữ chỗ.');
        }

        $now = date('Y-m-d H:i:s');
        $this->db->table('dining_sessions')->where('id', (int) $table['current_session_id'])->update([
            'status' => 'seated',
            'hold_expires_at' => null,
            'seated_at' => $now,
            'updated_at' => $now,
        ]);
        $this->db->table('restaurant_tables')->where('id', $tableId)->update([
            'table_status' => 'occupied',
            'updated_at' => $now,
        ]);

        return $this->getTableDetail($hotelId, $tableId);
    }

    public function openManualSession(int $hotelId, int $tableId, array $input, array $user): array
    {
        $this->releaseExpiredHolds($hotelId);
        $table = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('id', $tableId)
            ->where('is_active', 1)
            ->get()
            ->getRowArray();

        if (!$table) {
            throw new \RuntimeException('Không tìm thấy bàn ăn.');
        }
        if ($table['table_status'] !== 'available') {
            throw new \InvalidArgumentException('Chỉ mở bàn mới được khi bàn đang ở trạng thái Trống.');
        }

        $guestType = $table['table_group'] === 'in_house' ? 'in_house' : 'walk_in';
        $stayId = !empty($input['stayId']) ? (int) $input['stayId'] : null;
        $roomId = null;
        $roomNumber = '';
        $guestName = trim((string) ($input['guestName'] ?? ''));
        $guestPhone = trim((string) ($input['guestPhone'] ?? ''));
        $guestsCount = max(1, min(12, (int) ($input['guestsCount'] ?? $table['capacity'])));

        if ($guestType === 'in_house') {
            if (!$stayId) {
                throw new \InvalidArgumentException('Vui lòng chọn phòng lưu trú đang hoạt động cho bàn Khách KS.');
            }
            $stay = $this->db->table('room_stays s')
                ->select('s.*, r.room_number')
                ->join('hotel_rooms r', 'r.id = s.room_id')
                ->where('s.hotel_id', $hotelId)
                ->where('s.id', $stayId)
                ->where('s.status', 'active')
                ->get()
                ->getRowArray();
            if (!$stay) {
                throw new \RuntimeException('Phòng lưu trú không còn hoạt động.');
            }
            $roomId = (int) $stay['room_id'];
            $roomNumber = (string) $stay['room_number'];
            $guestName = $guestName !== '' ? $guestName : (string) $stay['guest_name'];
            $guestPhone = $guestPhone !== '' ? $guestPhone : (string) ($stay['guest_phone'] ?? '');
        } elseif ($guestName === '') {
            $guestName = "Khách vãng lai ({$table['table_code']})";
        }

        $now = date('Y-m-d H:i:s');
        $sessionCode = 'TBL' . date('ymdHis') . random_int(10, 99);

        $this->db->table('dining_sessions')->insert([
            'hotel_id' => $hotelId,
            'session_code' => $sessionCode,
            'table_id' => $tableId,
            'guest_type' => $guestType,
            'stay_id' => $stayId,
            'room_id' => $roomId,
            'room_number_snapshot' => $roomNumber !== '' ? $roomNumber : null,
            'guest_name' => $guestName,
            'guest_phone' => $guestPhone !== '' ? $guestPhone : null,
            'guests_count' => $guestsCount,
            'payment_mode' => $guestType === 'in_house' ? 'charge_to_room' : 'postpaid',
            'status' => 'seated',
            'seated_at' => $now,
            'notes' => trim((string) ($input['notes'] ?? '')) ?: null,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        $sessId = (int) $this->db->insertID();

        $this->db->table('restaurant_tables')->where('id', $tableId)->update([
            'table_status' => 'occupied',
            'current_session_id' => $sessId,
            'updated_at' => $now,
        ]);

        return $this->getTableDetail($hotelId, $tableId);
    }

    public function transferTable(int $hotelId, int $fromTableId, int $toTableId, array $user): array
    {
        if ($fromTableId === $toTableId) {
            throw new \InvalidArgumentException('Vui lòng chọn bàn đích khác bàn hiện tại.');
        }

        return $this->transaction(function () use ($hotelId, $fromTableId, $toTableId) {
            $from = $this->db->table('restaurant_tables')->where('hotel_id', $hotelId)->where('id', $fromTableId)->get()->getRowArray();
            $to = $this->db->table('restaurant_tables')->where('hotel_id', $hotelId)->where('id', $toTableId)->get()->getRowArray();
            if (!$from || !$to) {
                throw new \RuntimeException('Không tìm thấy bàn ăn.');
            }
            if (empty($from['current_session_id'])) {
                throw new \InvalidArgumentException('Bàn hiện tại không có phiên khách đang ngồi.');
            }
            if ($to['table_status'] !== 'available') {
                throw new \InvalidArgumentException("Bàn {$to['table_code']} hiện không trống.");
            }
            if ($from['table_group'] !== $to['table_group']) {
                throw new \InvalidArgumentException('Vui lòng chuyển sang bàn cùng nhóm (Khách lưu trú hoặc Khách vãng lai) để đảm bảo kiểm soát tách bạch.');
            }

            $sessId = (int) $from['current_session_id'];
            $now = date('Y-m-d H:i:s');

            $this->db->table('dining_sessions')->where('id', $sessId)->update([
                'table_id' => $toTableId,
                'updated_at' => $now,
            ]);
            $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('dining_session_id', $sessId)
                ->update([
                    'dining_table_id' => $toTableId,
                    'table_code_snapshot' => $to['table_code'],
                    'updated_at' => $now,
                ]);
            $this->db->table('restaurant_tables')->where('id', $toTableId)->update([
                'table_status' => $from['table_status'],
                'current_session_id' => $sessId,
                'updated_at' => $now,
            ]);
            $this->db->table('restaurant_tables')->where('id', $fromTableId)->update([
                'table_status' => 'available',
                'current_session_id' => null,
                'updated_at' => $now,
            ]);

            return $this->getTableDetail($hotelId, $toTableId);
        });
    }

    public function settleAndCloseTable(int $hotelId, int $tableId, string $method, array $user, string $note = ''): array
    {
        if (!in_array($method, ['cash', 'vietqr_sepay', 'card', 'charge_to_room'], true)) {
            throw new \InvalidArgumentException('Phương thức thanh toán bàn không hợp lệ.');
        }

        $result = $this->transaction(function () use ($hotelId, $tableId, $method, $user, $note) {
            $table = $this->db->table('restaurant_tables')
                ->where('hotel_id', $hotelId)
                ->where('id', $tableId)
                ->get()
                ->getRowArray();

            if (!$table || empty($table['current_session_id'])) {
                throw new \RuntimeException('Bàn này không có phiên phục vụ để thanh toán.');
            }

            $sessId = (int) $table['current_session_id'];
            $this->recalculateSession($hotelId, $sessId, false);
            $sess = $this->db->table('dining_sessions')->where('id', $sessId)->get()->getRowArray();
            if (!$sess || !in_array($sess['status'], ['reserved', 'seated'], true)) {
                throw new \InvalidArgumentException('Phiên bàn này đã được đóng trước đó.');
            }

            if ($method === 'charge_to_room' && ($sess['guest_type'] !== 'in_house' || empty($sess['stay_id']))) {
                throw new \InvalidArgumentException('Chỉ khách lưu trú có phòng đang ở mới được ghi sổ về hóa đơn phòng.');
            }

            $activeReqs = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('dining_session_id', $sessId)
                ->where('department_code', 'fnb')
                ->where('status !=', 'cancelled')
                ->get()
                ->getResultArray();

            $now = date('Y-m-d H:i:s');
            $staffId = (int) ($user['id'] ?? 0) ?: null;
            $staffName = (string) ($user['full_name'] ?? 'Thu ngân');
            $collectedDirectAmount = 0;
            $newChargeToRoomAmount = 0;
            $primaryReqId = !empty($activeReqs) ? (int) $activeReqs[0]['id'] : null;

            foreach ($activeReqs as $rq) {
                $rqId = (int) $rq['id'];
                $rqTotal = (int) $rq['total_amount'];
                $rqUpdate = ['updated_at' => $now];

                if (in_array($rq['status'], ['pending', 'accepted', 'in_progress'], true)) {
                    $rqUpdate['status'] = 'completed';
                    $rqUpdate['accepted_at'] = $rq['accepted_at'] ?: $now;
                    $rqUpdate['completed_at'] = $now;
                }

                if ($rqTotal > 0 && $rq['payment_status'] === 'unpaid') {
                    if ($method === 'charge_to_room') {
                        $rqUpdate['payment_method'] = 'charge_to_room';
                        $rqUpdate['payment_status'] = 'charged_to_room';
                        $newChargeToRoomAmount += $rqTotal;
                    } else {
                        $rqUpdate['payment_method'] = $method;
                        $rqUpdate['payment_status'] = 'paid';
                        $collectedDirectAmount += $rqTotal;
                    }
                }

                $this->db->table('service_requests')->where('id', $rqId)->update($rqUpdate);
            }

            if ($newChargeToRoomAmount > 0 && !empty($sess['stay_id'])) {
                $this->db->query(
                    'UPDATE room_stays SET folio_total = folio_total + ?, updated_at = ? WHERE hotel_id = ? AND id = ?',
                    [$newChargeToRoomAmount, $now, $hotelId, (int) $sess['stay_id']]
                );
            }

            if ($collectedDirectAmount > 0) {
                $this->db->table('payments')->insert([
                    'hotel_id' => $hotelId,
                    'reference_type' => 'service_request',
                    'reference_id' => $primaryReqId,
                    'payment_code' => 'TBLPAY-' . $table['table_code'] . '-' . time(),
                    'amount' => $collectedDirectAmount,
                    'payment_method' => $method,
                    'payment_status' => 'success',
                    'transfer_type' => 'in',
                    'transaction_content' => "Thanh toán hóa đơn Bàn {$table['table_code']} ({$sess['session_code']}) - {$sess['guest_name']}",
                    'paid_at' => $now,
                    'created_by' => $staffId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $totalAmt = (int) $sess['total_amount'];
            $this->db->table('dining_sessions')->where('id', $sessId)->update([
                'status' => 'paid',
                'paid_amount' => $totalAmt,
                'payment_method' => $method,
                'notes' => trim(($sess['notes'] ?? '') . ($note !== '' ? " | {$note}" : '')) ?: null,
                'paid_at' => $now,
                'closed_at' => $now,
                'updated_at' => $now,
            ]);

            $this->db->table('restaurant_tables')->where('id', $tableId)->update([
                'table_status' => 'cleaning',
                'current_session_id' => null,
                'updated_at' => $now,
            ]);

            $restaurantRoom = $this->db->table('hotel_rooms')
                ->where('hotel_id', $hotelId)
                ->whereIn('room_number', ['RESTAURANT', 'LOBBY'])
                ->orderBy("FIELD(room_number, 'RESTAURANT', 'LOBBY')", '', false)
                ->get()
                ->getRowArray();
            $fallbackRoomId = $restaurantRoom ? (int) $restaurantRoom['id'] : (int) ($sess['room_id'] ?? 1);

            $cleanCode = 'HTXCLN' . date('His') . random_int(10, 99);
            $guestLabel = $sess['guest_type'] === 'in_house'
                ? "Khách P.{$sess['room_number_snapshot']}"
                : "Khách vãng lai";

            $this->db->table('service_requests')->insert([
                'hotel_id' => $hotelId,
                'request_code' => $cleanCode,
                'room_id' => $fallbackRoomId,
                'stay_id' => null,
                'dining_table_id' => $tableId,
                'dining_session_id' => $sessId,
                'department_code' => 'housekeeping',
                'request_type' => 'housekeeping',
                'serving_mode' => 'dine_in',
                'table_code_snapshot' => $table['table_code'],
                'status' => 'pending',
                'priority' => 'high',
                'guest_name_snapshot' => "Dọn Bàn {$table['table_code']} ({$guestLabel})",
                'guest_phone_snapshot' => null,
                'is_walk_in' => $sess['guest_type'] === 'walk_in' ? 1 : 0,
                'guest_note' => "Bàn {$table['table_code']} vừa thanh toán bill ({$sess['session_code']}) bởi {$staffName}. Buồng phòng dọn bàn & chuyển sang Trống.",
                'payment_method' => 'free',
                'payment_status' => 'not_required',
                'subtotal_amount' => 0,
                'discount_amount' => 0,
                'total_amount' => 0,
                'sla_due_at' => date('Y-m-d H:i:s', time() + 600),
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $cleanReqId = (int) $this->db->insertID();

            $this->db->table('service_request_items')->insert([
                'hotel_id' => $hotelId,
                'request_id' => $cleanReqId,
                'service_id' => null,
                'service_name_vi' => "Dọn vệ sinh Bàn ăn {$table['table_code']} (Nhà hàng)",
                'service_name_en' => "Clean Restaurant Table {$table['table_code']}",
                'option_name' => $table['table_group'] === 'in_house' ? 'Bàn Khách lưu trú' : 'Bàn Khách vãng lai',
                'quantity' => 1,
                'unit_price' => 0,
                'line_total' => 0,
                'note' => "Sau khi hoàn tất, bàn {$table['table_code']} tự động chuyển về Trống",
            ]);

            $this->db->table('service_request_logs')->insert([
                'hotel_id' => $hotelId,
                'request_id' => $cleanReqId,
                'actor_type' => 'staff',
                'actor_id' => $staffId,
                'actor_name' => $staffName,
                'from_status' => null,
                'to_status' => 'pending',
                'note' => "Tự động tạo phiếu dọn bàn {$table['table_code']} gửi Buồng phòng sau khi tính bill.",
                'created_at' => $now,
            ]);

            return [
                'tableCode' => $table['table_code'],
                'sessionCode' => $sess['session_code'],
                'totalAmount' => $totalAmt,
                'collectedDirectAmount' => $collectedDirectAmount,
                'chargedToRoomAmount' => $newChargeToRoomAmount,
                'paymentMethod' => $method,
                'cleaningRequestId' => $cleanReqId,
                'cleaningRequestCode' => $cleanCode,
                'detail' => $this->getTableDetail($hotelId, $tableId),
            ];
        });

        $cleanDetail = (new ServiceRequestService($this->db))->getDetail($hotelId, (int) $result['cleaningRequestId']);
        NotificationHub::send($hotelId, 'service_request_created', [], $cleanDetail, ['websocket']);

        return $result;
    }

    public function markTableCleaned(int $hotelId, int $tableId, array $user): array
    {
        return $this->transaction(function () use ($hotelId, $tableId, $user) {
            $table = $this->db->table('restaurant_tables')
                ->where('hotel_id', $hotelId)
                ->where('id', $tableId)
                ->get()
                ->getRowArray();

            if (!$table) {
                throw new \RuntimeException('Không tìm thấy bàn ăn.');
            }

            $now = date('Y-m-d H:i:s');
            $staffId = (int) ($user['id'] ?? 0) ?: null;
            $staffName = (string) ($user['full_name'] ?? 'Buồng phòng');

            $this->db->table('restaurant_tables')->where('id', $tableId)->update([
                'table_status' => 'available',
                'current_session_id' => null,
                'updated_at' => $now,
            ]);

            $openClean = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('department_code', 'housekeeping')
                ->where('dining_table_id', $tableId)
                ->whereIn('status', ['pending', 'accepted', 'in_progress'])
                ->get()
                ->getResultArray();

            foreach ($openClean as $cr) {
                $this->db->table('service_requests')->where('id', (int) $cr['id'])->update([
                    'status' => 'completed',
                    'assigned_to' => $cr['assigned_to'] ?: $staffId,
                    'accepted_at' => $cr['accepted_at'] ?: $now,
                    'completed_at' => $now,
                    'staff_note' => "Buồng phòng {$staffName} đã dọn xong Bàn {$table['table_code']}",
                    'updated_at' => $now,
                ]);
                $this->db->table('service_request_logs')->insert([
                    'hotel_id' => $hotelId,
                    'request_id' => (int) $cr['id'],
                    'actor_type' => 'staff',
                    'actor_id' => $staffId,
                    'actor_name' => $staffName,
                    'from_status' => $cr['status'],
                    'to_status' => 'completed',
                    'note' => "Đã dọn xong Bàn {$table['table_code']} → Chuyển bàn sang Trống",
                    'created_at' => $now,
                ]);
            }

            return $this->getTableDetail($hotelId, $tableId);
        });
    }

    public function cancelTableSession(int $hotelId, int $tableId, array $user, string $reason = ''): array
    {
        return $this->transaction(function () use ($hotelId, $tableId, $user, $reason) {
            $table = $this->db->table('restaurant_tables')
                ->where('hotel_id', $hotelId)
                ->where('id', $tableId)
                ->get()
                ->getRowArray();

            if (!$table || empty($table['current_session_id'])) {
                throw new \RuntimeException('Bàn này không có phiên để hủy.');
            }

            $sessId = (int) $table['current_session_id'];
            $now = date('Y-m-d H:i:s');
            $staffId = (int) ($user['id'] ?? 0) ?: null;
            $staffName = (string) ($user['full_name'] ?? 'Nhân viên');

            $reqs = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('dining_session_id', $sessId)
                ->where('department_code', 'fnb')
                ->where('status !=', 'cancelled')
                ->get()
                ->getResultArray();

            foreach ($reqs as $rq) {
                if ($rq['payment_status'] === 'paid') {
                    throw new \DomainException("Đơn {$rq['request_code']} trên bàn này đã thanh toán, không thể hủy bàn. Vui lòng tính bill & đóng bàn.");
                }
            }

            foreach ($reqs as $rq) {
                $upd = [
                    'status' => 'cancelled',
                    'cancelled_at' => $now,
                    'staff_note' => $reason !== '' ? $reason : "Hủy phiên bàn {$table['table_code']}",
                    'updated_at' => $now,
                ];
                if ($rq['payment_status'] === 'charged_to_room' && !empty($rq['stay_id']) && (int) $rq['total_amount'] > 0) {
                    $this->db->query(
                        'UPDATE room_stays SET folio_total = GREATEST(0, CAST(folio_total AS SIGNED) - ?), updated_at = ? WHERE hotel_id = ? AND id = ?',
                        [(int) $rq['total_amount'], $now, $hotelId, (int) $rq['stay_id']]
                    );
                    $upd['payment_status'] = 'refunded';
                }
                $this->db->table('service_requests')->where('id', (int) $rq['id'])->update($upd);
                $this->db->table('service_request_logs')->insert([
                    'hotel_id' => $hotelId,
                    'request_id' => (int) $rq['id'],
                    'actor_type' => 'staff',
                    'actor_id' => $staffId,
                    'actor_name' => $staffName,
                    'from_status' => $rq['status'],
                    'to_status' => 'cancelled',
                    'note' => $reason !== '' ? $reason : "Hủy bàn {$table['table_code']} và nhả bàn trống",
                    'created_at' => $now,
                ]);
            }

            $this->db->table('dining_sessions')->where('id', $sessId)->update([
                'status' => 'cancelled',
                'closed_at' => $now,
                'updated_at' => $now,
            ]);
            $this->db->table('restaurant_tables')->where('id', $tableId)->update([
                'table_status' => 'available',
                'current_session_id' => null,
                'updated_at' => $now,
            ]);

            return $this->getTableDetail($hotelId, $tableId);
        });
    }

    public function rotateTableQr(int $hotelId, int $tableId): array
    {
        $table = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('id', $tableId)
            ->get()
            ->getRowArray();

        if (!$table) {
            throw new \RuntimeException('Không tìm thấy bàn ăn.');
        }

        $oldToken = (string) $table['qr_token'];
        $newToken = 'htx_tbl_' . strtolower($table['table_code']) . '_' . bin2hex(random_bytes(4));
        $now = date('Y-m-d H:i:s');
        $this->db->table('restaurant_tables')->where('id', $tableId)->update([
            'qr_token' => $newToken,
            'updated_at' => $now,
        ]);
        $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('qr_token', $oldToken)
            ->where('location_type', 'restaurant_table')
            ->update(['is_active' => 0, 'updated_at' => $now]);

        return $this->getTableDetail($hotelId, $tableId);
    }

    public function updateSecuritySettings(int $hotelId, array $input): array
    {
        $tenant = new TenantService($this->db);
        $updates = [];

        if (array_key_exists('geoEnabled', $input)) {
            $updates['restaurant_geo_enabled'] = filter_var($input['geoEnabled'], FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false';
        }
        if (array_key_exists('geoLat', $input) && is_numeric($input['geoLat'])) {
            $updates['restaurant_geo_lat'] = (string) (float) $input['geoLat'];
        }
        if (array_key_exists('geoLng', $input) && is_numeric($input['geoLng'])) {
            $updates['restaurant_geo_lng'] = (string) (float) $input['geoLng'];
        }
        if (array_key_exists('geoRadiusM', $input) && is_numeric($input['geoRadiusM'])) {
            $updates['restaurant_geo_radius_m'] = (string) max(30, min(5000, (int) $input['geoRadiusM']));
        }
        if (array_key_exists('holdMinutes', $input) && is_numeric($input['holdMinutes'])) {
            $updates['restaurant_hold_minutes'] = (string) max(3, min(60, (int) $input['holdMinutes']));
        }
        if (array_key_exists('tablePinEnabled', $input)) {
            $updates['restaurant_table_pin_enabled'] = filter_var($input['tablePinEnabled'], FILTER_VALIDATE_BOOLEAN) ? 'true' : 'false';
        }
        if (!empty($input['rotateDailyCode'])) {
            $updates['restaurant_daily_code'] = str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT);
        } elseif (!empty($input['dailyCode']) && preg_match('/^\d{4}$/', trim((string) $input['dailyCode']))) {
            $updates['restaurant_daily_code'] = trim((string) $input['dailyCode']);
        }

        if (!empty($updates)) {
            $now = date('Y-m-d H:i:s');
            foreach ($updates as $k => $v) {
                $exists = $this->db->table('hotel_settings')
                    ->where('hotel_id', $hotelId)
                    ->where('setting_key', $k)
                    ->countAllResults() > 0;
                if ($exists) {
                    $this->db->table('hotel_settings')
                        ->where('hotel_id', $hotelId)
                        ->where('setting_key', $k)
                        ->update(['setting_value' => $v, 'updated_at' => $now]);
                } else {
                    $this->db->table('hotel_settings')->insert([
                        'hotel_id' => $hotelId,
                        'setting_key' => $k,
                        'setting_value' => $v,
                        'is_secret' => 0,
                        'updated_at' => $now,
                    ]);
                }
            }
        }

        return $this->getSecurityConfig($hotelId);
    }

    private function haversineMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadius = 6371000.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) * sin($dLat / 2)
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
            * sin($dLng / 2) * sin($dLng / 2);
        $c = 2 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));
        return $earthRadius * $c;
    }
}
