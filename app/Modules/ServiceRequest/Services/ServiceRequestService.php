<?php

namespace App\Modules\ServiceRequest\Services;

use App\Core\BaseService;
use App\Modules\Auth\Services\AuthService;
use App\Modules\Notification\Services\NotificationHub;

class ServiceRequestService extends BaseService
{
    private const GLOBAL_ROLES = ['super_admin', 'hotel_owner', 'manager', 'front_desk', 'accounting'];

    public function adminList(int $hotelId, array $user, array $filters = []): array
    {
        (new \App\Modules\Room\Services\RestaurantTableService($this->db))->releaseExpiredHolds($hotelId);
        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(5, (int) ($filters['page_size'] ?? 15)));
        $userRoles = AuthService::rolesForUser($user);
        $canViewAll = AuthService::userHasAnyRole($user, self::GLOBAL_ROLES);
        $allowedDepts = $canViewAll ? [] : array_values(array_intersect($userRoles, AuthService::DEPARTMENTS));
        $forcedDept = (!$canViewAll && count($allowedDepts) === 1) ? $allowedDepts[0] : null;

        $builder = $this->db->table('service_requests sr')
            ->select('sr.*, r.room_number, r.display_name_vi, r.display_name_en, u.full_name AS assignee_name, rt.table_code AS rt_table_code, rt.table_group AS rt_table_group, ds.status AS ds_status, ds.hold_expires_at AS ds_hold_expires_at, ds.session_code AS ds_session_code')
            ->join('hotel_rooms r', 'r.id = sr.room_id', 'left')
            ->join('users u', 'u.id = sr.assigned_to', 'left')
            ->join('restaurant_tables rt', 'rt.id = sr.dining_table_id', 'left')
            ->join('dining_sessions ds', 'ds.id = sr.dining_session_id', 'left')
            ->where('sr.hotel_id', $hotelId);

        if (!$canViewAll) {
            if (!empty($allowedDepts)) {
                $builder->whereIn('sr.department_code', $allowedDepts);
            } else {
                $builder->where('1', 0, false);
            }
            if (!empty($filters['department']) && $filters['department'] !== 'all' && in_array((string) $filters['department'], $allowedDepts, true)) {
                $builder->where('sr.department_code', (string) $filters['department']);
            }
        } elseif (!empty($filters['department']) && $filters['department'] !== 'all') {
            $builder->where('sr.department_code', (string) $filters['department']);
        }

        if (!empty($filters['status']) && $filters['status'] !== 'all') {
            if ($filters['status'] === 'active') {
                $builder->whereIn('sr.status', ['pending', 'accepted', 'in_progress']);
            } elseif ($filters['status'] === 'overdue') {
                $builder->whereIn('sr.status', ['pending', 'accepted', 'in_progress'])
                    ->where('sr.sla_due_at <', date('Y-m-d H:i:s'));
            } else {
                $builder->where('sr.status', (string) $filters['status']);
            }
        }
        if (!empty($filters['payment_status']) && $filters['payment_status'] !== 'all') {
            $builder->where('sr.payment_status', (string) $filters['payment_status']);
        }
        if (!empty($filters['priority']) && $filters['priority'] !== 'all') {
            $builder->where('sr.priority', (string) $filters['priority']);
        }
        if (!empty($filters['date'])) {
            $builder->where('DATE(sr.created_at)', (string) $filters['date']);
        }
        if (!empty($filters['q'])) {
            $q = trim((string) $filters['q']);
            $builder->groupStart()
                ->like('sr.request_code', $q)
                ->orLike('r.room_number', $q)
                ->orLike('sr.guest_name_snapshot', $q)
                ->orLike('sr.guest_note', $q)
                ->groupEnd();
        }

        $total = $builder->countAllResults(false);
        $rows = $builder
            ->orderBy("FIELD(sr.status, 'pending', 'accepted', 'in_progress', 'completed', 'cancelled')", '', false)
            ->orderBy('sr.created_at', 'DESC')
            ->limit($pageSize, ($page - 1) * $pageSize)
            ->get()
            ->getResultArray();

        $items = $this->hydrateRequests($hotelId, $rows);
        $metrics = $this->computeMetrics($hotelId, $canViewAll ? null : $allowedDepts);

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'pageSize' => $pageSize,
            'metrics' => $metrics,
            'scopedDepartment' => $forcedDept,
            'allowedDepartments' => $canViewAll ? null : $allowedDepts,
        ];
    }

    public function getDetail(int $hotelId, int $requestId): array
    {
        $row = $this->db->table('service_requests sr')
            ->select('sr.*, r.room_number, r.display_name_vi, r.display_name_en, u.full_name AS assignee_name, rt.table_code AS rt_table_code, rt.table_group AS rt_table_group, ds.status AS ds_status, ds.hold_expires_at AS ds_hold_expires_at, ds.session_code AS ds_session_code')
            ->join('hotel_rooms r', 'r.id = sr.room_id', 'left')
            ->join('users u', 'u.id = sr.assigned_to', 'left')
            ->join('restaurant_tables rt', 'rt.id = sr.dining_table_id', 'left')
            ->join('dining_sessions ds', 'ds.id = sr.dining_session_id', 'left')
            ->where('sr.hotel_id', $hotelId)
            ->where('sr.id', $requestId)
            ->get()
            ->getRowArray();

        if (!$row) {
            throw new \RuntimeException('Không tìm thấy yêu cầu dịch vụ.');
        }

        $hydrated = $this->hydrateRequests($hotelId, [$row])[0];
        $logs = $this->db->table('service_request_logs')
            ->where('hotel_id', $hotelId)
            ->where('request_id', $requestId)
            ->orderBy('id', 'ASC')
            ->get()
            ->getResultArray();
        $hydrated['logs'] = $logs;
        return $hydrated;
    }

    public function transitionStatus(int $hotelId, int $requestId, string $nextStatus, array $user, string $staffNote = ''): array
    {
        $validStatuses = ['accepted', 'in_progress', 'completed', 'cancelled'];
        if (!in_array($nextStatus, $validStatuses, true)) {
            throw new \InvalidArgumentException('Trạng thái chuyển đổi không hợp lệ.');
        }

        $updated = $this->transaction(function () use ($hotelId, $requestId, $nextStatus, $user, $staffNote) {
            $req = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('id', $requestId)
                ->get()
                ->getRowArray();

            if (!$req) {
                throw new \RuntimeException('Không tìm thấy yêu cầu dịch vụ.');
            }

            if (!AuthService::userHasAnyRole($user, self::GLOBAL_ROLES)) {
                $allowedDepts = array_values(array_intersect(AuthService::rolesForUser($user), AuthService::DEPARTMENTS));
                if (!in_array((string) $req['department_code'], $allowedDepts, true)) {
                    throw new \DomainException('Bạn không thuộc bộ phận phụ trách yêu cầu này.');
                }
            }

            $fromStatus = (string) $req['status'];
            if (in_array($fromStatus, ['completed', 'cancelled'], true)) {
                throw new \InvalidArgumentException('Yêu cầu đã đóng, không thể thay đổi trạng thái.');
            }

            $now = date('Y-m-d H:i:s');
            $update = [
                'status' => $nextStatus,
                'updated_at' => $now,
            ];

            if (empty($req['assigned_to'])) {
                $update['assigned_to'] = (int) $user['id'];
            }
            if ($staffNote !== '') {
                $update['staff_note'] = $staffNote;
            }
            if ($nextStatus === 'accepted' && empty($req['accepted_at'])) {
                $update['accepted_at'] = $now;
            }
            if ($nextStatus === 'in_progress') {
                if (empty($req['accepted_at'])) {
                    $update['accepted_at'] = $now;
                }
                $update['started_at'] = $now;
            }
            if ($nextStatus === 'completed') {
                if (empty($req['accepted_at'])) {
                    $update['accepted_at'] = $now;
                }
                $update['completed_at'] = $now;
            }
            if ($nextStatus === 'cancelled') {
                $update['cancelled_at'] = $now;
                if ($req['payment_status'] === 'charged_to_room' && !empty($req['stay_id']) && (int) $req['total_amount'] > 0) {
                    $this->db->query(
                        'UPDATE room_stays SET folio_total = GREATEST(0, CAST(folio_total AS SIGNED) - ?), updated_at = ? WHERE hotel_id = ? AND id = ?',
                        [(int) $req['total_amount'], $now, $hotelId, (int) $req['stay_id']]
                    );
                    $update['payment_status'] = 'refunded';
                }
            }

            $this->db->table('service_requests')->where('id', $requestId)->update($update);

            if ($nextStatus === 'completed' && $req['department_code'] === 'housekeeping' && !empty($req['dining_table_id'])) {
                (new \App\Modules\Room\Services\RestaurantTableService($this->db))->onHousekeepingCompleted($hotelId, (int) $req['dining_table_id']);
            }
            if ($nextStatus === 'cancelled' && !empty($req['dining_session_id'])) {
                (new \App\Modules\Room\Services\RestaurantTableService($this->db))->recalculateSession($hotelId, (int) $req['dining_session_id'], true);
            }

            $this->db->table('service_request_logs')->insert([
                'hotel_id' => $hotelId,
                'request_id' => $requestId,
                'actor_type' => 'staff',
                'actor_id' => (int) $user['id'],
                'actor_name' => (string) ($user['full_name'] ?? 'Nhân viên'),
                'from_status' => $fromStatus,
                'to_status' => $nextStatus,
                'note' => $staffNote !== '' ? $staffNote : "Chuyển trạng thái sang {$nextStatus}",
                'created_at' => $now,
            ]);

            return $this->getDetail($hotelId, $requestId);
        });

        NotificationHub::send($hotelId, 'service_request_updated', [], $updated, ['websocket']);
        if (!empty($updated['stayId'])) {
            NotificationHub::send($hotelId, 'guest_request_updated', [], [
                'channel' => "hotel-{$hotelId}-stay-{$updated['stayId']}",
                'data' => $updated,
            ], ['websocket']);
        }

        return $updated;
    }

    public function confirmPayment(int $hotelId, int $requestId, string $method, int $staffId): array
    {
        if (!in_array($method, ['cash', 'card', 'vietqr_sepay'], true)) {
            throw new \InvalidArgumentException('Phương thức thanh toán không hợp lệ.');
        }

        return $this->transaction(function () use ($hotelId, $requestId, $method, $staffId) {
            $req = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->where('id', $requestId)
                ->get()
                ->getRowArray();

            if (!$req) {
                throw new \RuntimeException('Không tìm thấy yêu cầu dịch vụ.');
            }
            if ((int) $req['total_amount'] <= 0) {
                throw new \InvalidArgumentException('Yêu cầu miễn phí không cần xác nhận thanh toán.');
            }
            if ($req['payment_status'] === 'paid') {
                return $this->getDetail($hotelId, $requestId);
            }

            $now = date('Y-m-d H:i:s');
            if ($req['payment_status'] === 'charged_to_room' && !empty($req['stay_id'])) {
                $this->db->query(
                    'UPDATE room_stays SET folio_paid = folio_paid + ?, updated_at = ? WHERE hotel_id = ? AND id = ?',
                    [(int) $req['total_amount'], $now, $hotelId, (int) $req['stay_id']]
                );
            }

            $this->db->table('service_requests')->where('id', $requestId)->update([
                'payment_method' => $method,
                'payment_status' => 'paid',
                'updated_at' => $now,
            ]);

            if (!empty($req['dining_session_id'])) {
                (new \App\Modules\Room\Services\RestaurantTableService($this->db))->onRequestPaid($hotelId, $requestId);
            }

            $this->db->table('payments')->insert([
                'hotel_id' => $hotelId,
                'reference_type' => 'service_request',
                'reference_id' => $requestId,
                'payment_code' => 'REQPAY-' . $req['request_code'] . '-' . time(),
                'amount' => (int) $req['total_amount'],
                'payment_method' => $method,
                'payment_status' => 'success',
                'transfer_type' => 'in',
                'transaction_content' => "Thanh toán đơn dịch vụ {$req['request_code']}",
                'paid_at' => $now,
                'created_by' => $staffId,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            return $this->getDetail($hotelId, $requestId);
        });
    }

    public function listReviews(int $hotelId, array $filters = []): array
    {
        $builder = $this->db->table('service_reviews rv')
            ->select('rv.*, sr.request_code, sr.department_code, sr.guest_name_snapshot, r.room_number')
            ->join('service_requests sr', 'sr.id = rv.request_id', 'left')
            ->join('hotel_rooms r', 'r.id = rv.room_id', 'left')
            ->where('rv.hotel_id', $hotelId);

        if (!empty($filters['only_alerts'])) {
            $builder->where('rv.is_low_alert', 1)->where('rv.resolved_at', null);
        }

        $rows = $builder->orderBy('rv.created_at', 'DESC')->limit(50)->get()->getResultArray();
        return array_map(static fn (array $r) => [
            'id' => (int) $r['id'],
            'requestId' => (int) $r['request_id'],
            'requestCode' => $r['request_code'] ?? '',
            'departmentCode' => $r['department_code'] ?? '',
            'roomNumber' => $r['room_number'] ?? '',
            'guestName' => $r['guest_name_snapshot'] ?? '',
            'rating' => (int) $r['rating'],
            'comment' => $r['comment'] ?? '',
            'isLowAlert' => (bool) (int) $r['is_low_alert'],
            'resolvedAt' => $r['resolved_at'],
            'createdAt' => $r['created_at'],
        ], $rows);
    }

    public function resolveReviewAlert(int $hotelId, int $reviewId, int $staffId): array
    {
        $row = $this->db->table('service_reviews')
            ->where('hotel_id', $hotelId)
            ->where('id', $reviewId)
            ->get()
            ->getRowArray();
        if (!$row) {
            throw new \RuntimeException('Không tìm thấy đánh giá.');
        }

        $now = date('Y-m-d H:i:s');
        $this->db->table('service_reviews')->where('id', $reviewId)->update([
            'resolved_at' => $now,
            'resolved_by' => $staffId,
        ]);

        return ['id' => $reviewId, 'resolvedAt' => $now];
    }

    public function redeemPass(int $hotelId, string $rawCode, array $user): array
    {
        $clean = trim($rawCode);
        if (preg_match('#/pass/([A-Za-z0-9_\-]+)#', $clean, $m)) {
            $clean = $m[1];
        }
        if ($clean === '') {
            throw new \InvalidArgumentException('Vui lòng quét hoặc nhập mã QR dịch vụ (E-Pass).');
        }

        return $this->transaction(function () use ($hotelId, $clean, $user) {
            $req = $this->db->table('service_requests')
                ->where('hotel_id', $hotelId)
                ->groupStart()
                ->where('pass_qr_token', $clean)
                ->orWhere('request_code', strtoupper($clean))
                ->groupEnd()
                ->get()
                ->getRowArray();

            if (!$req) {
                throw new \RuntimeException('Không tìm thấy mã QR dịch vụ tương ứng.');
            }
            if ($req['status'] === 'cancelled') {
                throw new \InvalidArgumentException('Đơn dịch vụ này đã bị hủy, không thể soát vé.');
            }
            if (!empty($req['pass_redeemed_at'])) {
                throw new \InvalidArgumentException("Mã QR dịch vụ {$req['request_code']} đã được sử dụng lúc {$req['pass_redeemed_at']}.");
            }
            if ((int) $req['total_amount'] > 0 && !in_array($req['payment_status'], ['paid', 'charged_to_room', 'not_required'], true)) {
                throw new \InvalidArgumentException("Đơn {$req['request_code']} chưa hoàn tất thanh toán. Vui lòng xác nhận thanh toán trước khi soát vé.");
            }

            $now = date('Y-m-d H:i:s');
            $nextStatus = $req['status'] === 'completed' ? 'completed' : 'completed';
            $this->db->table('service_requests')->where('id', (int) $req['id'])->update([
                'pass_redeemed_at' => $now,
                'pass_redeemed_by' => (int) ($user['id'] ?? 0) ?: null,
                'status' => $nextStatus,
                'accepted_at' => $req['accepted_at'] ?: $now,
                'completed_at' => $req['completed_at'] ?: $now,
                'updated_at' => $now,
            ]);

            $this->db->table('service_request_logs')->insert([
                'hotel_id' => $hotelId,
                'request_id' => (int) $req['id'],
                'actor_type' => 'staff',
                'actor_id' => (int) ($user['id'] ?? 0) ?: null,
                'actor_name' => (string) ($user['full_name'] ?? 'Nhân viên'),
                'from_status' => $req['status'],
                'to_status' => $nextStatus,
                'note' => 'Nhân viên soát mã QR dịch vụ (E-Pass) thành công',
                'created_at' => $now,
            ]);

            return $this->getDetail($hotelId, (int) $req['id']);
        });
    }

    public function hydrateRequests(int $hotelId, array $rows): array
    {
        if (empty($rows)) {
            return [];
        }
        $ids = array_map(static fn ($r) => (int) $r['id'], $rows);

        $itemsRows = $this->db->table('service_request_items')
            ->where('hotel_id', $hotelId)
            ->whereIn('request_id', $ids)
            ->get()
            ->getResultArray();
        $itemsMap = [];
        foreach ($itemsRows as $it) {
            $itemsMap[(int) $it['request_id']][] = [
                'id' => (int) $it['id'],
                'serviceId' => $it['service_id'] ? (int) $it['service_id'] : null,
                'serviceNameVi' => $it['service_name_vi'],
                'serviceNameEn' => $it['service_name_en'],
                'optionName' => $it['option_name'],
                'quantity' => (int) $it['quantity'],
                'unitPrice' => (int) $it['unit_price'],
                'lineTotal' => (int) $it['line_total'],
                'note' => $it['note'] ?? '',
            ];
        }

        $reviewsRows = $this->db->table('service_reviews')
            ->where('hotel_id', $hotelId)
            ->whereIn('request_id', $ids)
            ->get()
            ->getResultArray();
        $reviewMap = [];
        foreach ($reviewsRows as $rv) {
            $reviewMap[(int) $rv['request_id']] = [
                'id' => (int) $rv['id'],
                'rating' => (int) $rv['rating'],
                'comment' => $rv['comment'] ?? '',
                'isLowAlert' => (bool) (int) $rv['is_low_alert'],
                'resolvedAt' => $rv['resolved_at'],
                'createdAt' => $rv['created_at'],
            ];
        }

        $nowTs = time();
        return array_map(static function (array $r) use ($itemsMap, $reviewMap, $nowTs): array {
            $isOpen = in_array($r['status'], ['pending', 'accepted', 'in_progress'], true);
            $slaTs = !empty($r['sla_due_at']) ? strtotime((string) $r['sla_due_at']) : null;
            $isOverdue = $isOpen && $slaTs !== null && $slaTs < $nowTs;
            $remainingMins = ($isOpen && $slaTs !== null) ? (int) floor(($slaTs - $nowTs) / 60) : null;

            return [
                'id' => (int) $r['id'],
                'requestCode' => $r['request_code'],
                'roomId' => (int) $r['room_id'],
                'roomNumber' => $r['room_number'] ?? '',
                'roomDisplayVi' => $r['display_name_vi'] ?? '',
                'roomDisplayEn' => $r['display_name_en'] ?? '',
                'stayId' => $r['stay_id'] ? (int) $r['stay_id'] : null,
                'diningTableId' => !empty($r['dining_table_id']) ? (int) $r['dining_table_id'] : null,
                'diningSessionId' => !empty($r['dining_session_id']) ? (int) $r['dining_session_id'] : null,
                'tableCode' => $r['rt_table_code'] ?? ($r['table_code_snapshot'] ?? null),
                'tableGroup' => $r['rt_table_group'] ?? null,
                'servingMode' => $r['serving_mode'] ?? 'other',
                'diningSessionCode' => $r['ds_session_code'] ?? null,
                'diningSessionStatus' => $r['ds_status'] ?? null,
                'holdExpiresAt' => $r['ds_hold_expires_at'] ?? null,
                'departmentCode' => $r['department_code'],
                'requestType' => $r['request_type'],
                'status' => $r['status'],
                'priority' => $r['priority'],
                'scheduledAt' => $r['scheduled_at'],
                'guestName' => $r['guest_name_snapshot'] ?? '',
                'guestPhone' => $r['guest_phone_snapshot'] ?? '',
                'isWalkIn' => !empty($r['is_walk_in']),
                'passQrToken' => $r['pass_qr_token'] ?? null,
                'passRedeemedAt' => $r['pass_redeemed_at'] ?? null,
                'guestNote' => $r['guest_note'] ?? '',
                'staffNote' => $r['staff_note'] ?? '',
                'paymentMethod' => $r['payment_method'],
                'paymentStatus' => $r['payment_status'],
                'voucherCode' => $r['voucher_code'],
                'subtotalAmount' => (int) $r['subtotal_amount'],
                'discountAmount' => (int) $r['discount_amount'],
                'totalAmount' => (int) $r['total_amount'],
                'slaDueAt' => $r['sla_due_at'],
                'isOverdue' => $isOverdue,
                'remainingMinutes' => $remainingMins,
                'assignedTo' => $r['assigned_to'] ? (int) $r['assigned_to'] : null,
                'assigneeName' => $r['assignee_name'] ?? null,
                'acceptedAt' => $r['accepted_at'],
                'completedAt' => $r['completed_at'],
                'createdAt' => $r['created_at'],
                'items' => $itemsMap[(int) $r['id']] ?? [],
                'review' => $reviewMap[(int) $r['id']] ?? null,
            ];
        }, $rows);
    }

    private function computeMetrics(int $hotelId, ?array $allowedDepts): array
    {
        $base = function () use ($hotelId, $allowedDepts) {
            $qb = $this->db->table('service_requests')->where('hotel_id', $hotelId);
            if ($allowedDepts !== null) {
                if (!empty($allowedDepts)) {
                    $qb->whereIn('department_code', $allowedDepts);
                } else {
                    $qb->where('1', 0, false);
                }
            }
            return $qb;
        };

        $now = date('Y-m-d H:i:s');
        $today = date('Y-m-d');

        $deptCounts = [
            'front_desk' => 0,
            'housekeeping' => 0,
            'fnb' => 0,
            'maintenance' => 0,
            'spa' => 0,
        ];
        $rows = $this->db->table('service_requests')
            ->select('department_code, COUNT(*) AS cnt')
            ->where('hotel_id', $hotelId)
            ->whereIn('status', ['pending', 'accepted', 'in_progress'])
            ->groupBy('department_code')
            ->get()
            ->getResultArray();
        foreach ($rows as $row) {
            $deptCounts[$row['department_code']] = (int) $row['cnt'];
        }

        return [
            'pendingCount' => (int) $base()->where('status', 'pending')->countAllResults(),
            'inProgressCount' => (int) $base()->whereIn('status', ['accepted', 'in_progress'])->countAllResults(),
            'overdueCount' => (int) $base()->whereIn('status', ['pending', 'accepted', 'in_progress'])->where('sla_due_at <', $now)->countAllResults(),
            'completedTodayCount' => (int) $base()->where('status', 'completed')->where('DATE(completed_at)', $today)->countAllResults(),
            'openByDepartment' => $deptCounts,
        ];
    }
}
