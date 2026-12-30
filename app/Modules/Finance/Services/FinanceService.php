<?php

namespace App\Modules\Finance\Services;

use App\Core\BaseService;
use App\Modules\Finance\Domain\Money;

class FinanceService extends BaseService
{
    public function dashboardSummary(int $hotelId, array $filters = []): array
    {
        (new \App\Modules\Room\Services\RestaurantTableService($this->db))->releaseExpiredHolds($hotelId);
        $now = date('Y-m-d H:i:s');
        $periodSpec = $this->resolveDashboardPeriod($filters);
        $dateFrom = $periodSpec['dateFrom'];
        $dateTo = $periodSpec['dateTo'];

        $totalRooms = (int) $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('location_type', 'room')
            ->where('is_active', 1)
            ->countAllResults();

        $occupiedRooms = (int) $this->db->table('room_stays')
            ->where('hotel_id', $hotelId)
            ->where('status', 'active')
            ->countAllResults();

        $occupancyRate = $totalRooms > 0 ? round(($occupiedRooms / $totalRooms) * 100, 1) : 0;

        $pendingRequests = (int) $this->db->table('service_requests')
            ->where('hotel_id', $hotelId)
            ->where('status', 'pending')
            ->countAllResults();

        $inProgressRequests = (int) $this->db->table('service_requests')
            ->where('hotel_id', $hotelId)
            ->whereIn('status', ['accepted', 'in_progress'])
            ->countAllResults();

        $overdueSlaCount = (int) $this->db->table('service_requests')
            ->where('hotel_id', $hotelId)
            ->whereIn('status', ['pending', 'accepted', 'in_progress'])
            ->where('sla_due_at <', $now)
            ->countAllResults();

        $periodOverview = $this->computeFinancialOverview($hotelId, $dateFrom, $dateTo);

        $periodSvcRow = $this->db->table('service_requests')
            ->select('COALESCE(SUM(total_amount), 0) AS total_val, COALESCE(SUM(CASE WHEN payment_status = "paid" THEN total_amount ELSE 0 END), 0) AS paid_val, COALESCE(SUM(CASE WHEN payment_status IN ("charged_to_room","unpaid") THEN total_amount ELSE 0 END), 0) AS folio_val')
            ->where('hotel_id', $hotelId)
            ->where('status !=', 'cancelled')
            ->where('DATE(created_at) >=', $dateFrom)
            ->where('DATE(created_at) <=', $dateTo)
            ->get()
            ->getRowArray();

        $periodServiceTotal = (int) ($periodSvcRow['total_val'] ?? 0);
        $periodServicePaid = (int) ($periodSvcRow['paid_val'] ?? 0);
        $periodServiceFolio = (int) ($periodSvcRow['folio_val'] ?? 0);

        $periodResBalanceDue = $this->computePeriodRoomBalanceDue($hotelId, $dateFrom, $dateTo);

        $pendingReservations = (int) $this->db->table('reservations')
            ->where('hotel_id', $hotelId)
            ->where('status', 'pending')
            ->countAllResults();

        $avgRow = $this->db->table('service_reviews')
            ->selectAvg('rating', 'avg_rating')
            ->selectCount('id', 'cnt')
            ->where('hotel_id', $hotelId)
            ->where('DATE(created_at) >=', $dateFrom)
            ->where('DATE(created_at) <=', $dateTo)
            ->get()
            ->getRowArray();

        $unresolvedLowAlerts = (int) $this->db->table('service_reviews')
            ->where('hotel_id', $hotelId)
            ->where('is_low_alert', 1)
            ->where('resolved_at', null)
            ->countAllResults();

        $deptRows = $this->db->table('service_requests')
            ->select('department_code, COUNT(*) AS total_count, SUM(CASE WHEN status IN ("pending","accepted","in_progress") THEN 1 ELSE 0 END) AS open_count, COALESCE(SUM(CASE WHEN status != "cancelled" THEN total_amount ELSE 0 END), 0) AS revenue')
            ->where('hotel_id', $hotelId)
            ->where('DATE(created_at) >=', $dateFrom)
            ->where('DATE(created_at) <=', $dateTo)
            ->groupBy('department_code')
            ->get()
            ->getResultArray();

        $deptBreakdown = [];
        foreach (['front_desk', 'housekeeping', 'fnb', 'maintenance', 'spa'] as $code) {
            $deptBreakdown[$code] = ['departmentCode' => $code, 'totalCount' => 0, 'openCount' => 0, 'revenue' => 0];
        }
        foreach ($deptRows as $d) {
            $deptBreakdown[$d['department_code']] = [
                'departmentCode' => $d['department_code'],
                'totalCount' => (int) $d['total_count'],
                'openCount' => (int) $d['open_count'],
                'revenue' => (int) $d['revenue'],
            ];
        }

        $series = $this->buildRevenueSeries($hotelId, $periodSpec);

        $topServices = $this->db->table('service_request_items sri')
            ->select('sri.service_name_vi, SUM(sri.quantity) AS total_qty, SUM(sri.line_total) AS total_revenue')
            ->join('service_requests sr', 'sr.id = sri.request_id')
            ->where('sri.hotel_id', $hotelId)
            ->where('sr.status !=', 'cancelled')
            ->where('DATE(sr.created_at) >=', $dateFrom)
            ->where('DATE(sr.created_at) <=', $dateTo)
            ->groupBy('sri.service_name_vi')
            ->orderBy('total_revenue', 'DESC')
            ->orderBy('total_qty', 'DESC')
            ->limit(5)
            ->get()
            ->getResultArray();

        $lowAlerts = $this->db->table('service_reviews rv')
            ->select('rv.id, rv.rating, rv.comment, rv.created_at, sr.request_code, sr.department_code, r.room_number')
            ->join('service_requests sr', 'sr.id = rv.request_id', 'left')
            ->join('hotel_rooms r', 'r.id = rv.room_id', 'left')
            ->where('rv.hotel_id', $hotelId)
            ->where('rv.is_low_alert', 1)
            ->where('rv.resolved_at', null)
            ->orderBy('rv.created_at', 'DESC')
            ->limit(5)
            ->get()
            ->getResultArray();

        return [
            'period' => [
                'type' => $periodSpec['type'],
                'ref' => $periodSpec['ref'],
                'dateFrom' => $dateFrom,
                'dateTo' => $dateTo,
                'label' => $periodSpec['label'],
                'shortLabel' => $periodSpec['shortLabel'],
                'chartTitle' => $periodSpec['chartTitle'],
                'granularity' => $periodSpec['granularity'],
            ],
            'kpi' => [
                'totalRooms' => $totalRooms,
                'occupiedRooms' => $occupiedRooms,
                'occupancyRate' => $occupancyRate,
                'pendingRequests' => $pendingRequests,
                'inProgressRequests' => $inProgressRequests,
                'overdueSlaCount' => $overdueSlaCount,
                'periodServiceRevenue' => $periodServiceTotal,
                'monthServiceRevenue' => $periodServiceTotal,
                'periodPaymentsTotal' => $periodOverview['cashflow']['totalCollected'],
                'monthPaymentsTotal' => $periodOverview['cashflow']['totalCollected'],
                'pendingReservations' => $pendingReservations,
                'avgRating' => round((float) ($avgRow['avg_rating'] ?? 5.0), 1),
                'totalReviews' => (int) ($avgRow['cnt'] ?? 0),
                'unresolvedLowRatingAlerts' => $unresolvedLowAlerts,
            ],
            'roomFinance' => [
                'periodDepositCollected' => $periodOverview['room']['depositCollected'],
                'periodExtraCollected' => $periodOverview['room']['extraCollected'],
                'periodCollected' => $periodOverview['room']['collectedTotal'],
                'monthDepositCollected' => $periodOverview['room']['depositCollected'],
                'monthExtraCollected' => $periodOverview['room']['extraCollected'],
                'monthCollected' => $periodOverview['room']['collectedTotal'],
                'balanceDue' => $periodResBalanceDue,
                'liveBalanceDue' => $periodOverview['room']['balanceDue'],
                'checkedInBalanceDue' => $periodOverview['room']['checkedInBalanceDue'],
                'pendingDepositTotal' => $periodOverview['room']['pendingDepositTotal'],
                'pendingCount' => $periodOverview['room']['pendingCount'],
            ],
            'serviceFinance' => [
                'periodTotal' => $periodServiceTotal,
                'periodPaid' => $periodOverview['service']['paidTotal'],
                'periodDirectPaid' => $periodOverview['service']['directPaid'],
                'periodFolioPaid' => $periodOverview['service']['folioPaid'],
                'periodFolio' => $periodServiceFolio,
                'monthTotal' => $periodServiceTotal,
                'monthPaid' => $periodOverview['service']['paidTotal'],
                'unpaidFolio' => $periodServiceFolio,
            ],
            'cashflow' => [
                'periodCash' => $periodOverview['cashflow']['cashTotal'],
                'periodVietqr' => $periodOverview['cashflow']['vietqrTotal'],
                'periodCard' => $periodOverview['cashflow']['cardTotal'],
                'periodTotal' => $periodOverview['cashflow']['totalCollected'],
                'monthCash' => $periodOverview['cashflow']['cashTotal'],
                'monthVietqr' => $periodOverview['cashflow']['vietqrTotal'],
                'monthCard' => $periodOverview['cashflow']['cardTotal'],
                'monthTotal' => $periodOverview['cashflow']['totalCollected'],
            ],
            'departmentBreakdown' => array_values($deptBreakdown),
            'revenueSeries' => $series,
            'topServices' => array_map(static fn (array $r) => [
                'name' => $r['service_name_vi'],
                'quantity' => (int) $r['total_qty'],
                'revenue' => (int) $r['total_revenue'],
            ], $topServices),
            'lowRatingAlerts' => array_map(static fn (array $r) => [
                'id' => (int) $r['id'],
                'rating' => (int) $r['rating'],
                'comment' => $r['comment'] ?? '',
                'requestCode' => $r['request_code'] ?? '',
                'departmentCode' => $r['department_code'] ?? '',
                'roomNumber' => $r['room_number'] ?? '',
                'createdAt' => $r['created_at'],
            ], $lowAlerts),
        ];
    }

    public function listPayments(int $hotelId, array $filters = []): array
    {
        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = min(100, max(5, (int) ($filters['page_size'] ?? 15)));
        $dateFrom = !empty($filters['date_from']) ? (string) $filters['date_from'] : null;
        $dateTo = !empty($filters['date_to']) ? (string) $filters['date_to'] : null;

        $builder = $this->db->table('payments p')
            ->select('p.*, u.full_name AS actor_name')
            ->join('users u', 'u.id = p.created_by', 'left')
            ->where('p.hotel_id', $hotelId);

        if (!empty($filters['payment_method']) && $filters['payment_method'] !== 'all') {
            $builder->where('p.payment_method', (string) $filters['payment_method']);
        }
        if (!empty($filters['payment_status']) && $filters['payment_status'] !== 'all') {
            $builder->where('p.payment_status', (string) $filters['payment_status']);
        }
        if (!empty($filters['source_group']) && $filters['source_group'] !== 'all') {
            if ($filters['source_group'] === 'room') {
                $builder->where('p.reference_type', 'reservation');
            } elseif ($filters['source_group'] === 'service') {
                $builder->whereIn('p.reference_type', ['service_request', 'room_stay']);
            }
        }
        if (!empty($filters['reference_type']) && $filters['reference_type'] !== 'all') {
            $builder->where('p.reference_type', (string) $filters['reference_type']);
        }
        if ($dateFrom !== null) {
            $builder->where('DATE(COALESCE(p.paid_at, p.created_at)) >=', $dateFrom);
        }
        if ($dateTo !== null) {
            $builder->where('DATE(COALESCE(p.paid_at, p.created_at)) <=', $dateTo);
        }
        if (!empty($filters['q'])) {
            $q = trim((string) $filters['q']);
            $builder->groupStart()
                ->like('p.payment_code', $q)
                ->orLike('p.transaction_content', $q)
                ->orLike('p.provider_tx_id', $q)
                ->groupEnd();
        }

        $total = $builder->countAllResults(false);
        $rows = $builder->orderBy('p.id', 'DESC')->limit($pageSize, ($page - 1) * $pageSize)->get()->getResultArray();

        $resIds = [];
        $reqIds = [];
        $stayIds = [];
        foreach ($rows as $r) {
            $rid = (int) $r['reference_id'];
            if ($r['reference_type'] === 'reservation') {
                $resIds[$rid] = $rid;
            } elseif ($r['reference_type'] === 'service_request') {
                $reqIds[$rid] = $rid;
            } elseif ($r['reference_type'] === 'room_stay') {
                $stayIds[$rid] = $rid;
            }
        }

        $resMeta = [];
        if (!empty($resIds)) {
            $resRows = $this->db->table('reservations')
                ->select('id, booking_code, guest_name, deposit_amount, total_amount')
                ->where('hotel_id', $hotelId)
                ->whereIn('id', array_values($resIds))
                ->get()
                ->getResultArray();
            foreach ($resRows as $rr) {
                $resMeta[(int) $rr['id']] = $rr;
            }
        }

        $reqMeta = [];
        if (!empty($reqIds)) {
            $reqRows = $this->db->table('service_requests sr')
                ->select('sr.id, sr.request_code, r.room_number')
                ->join('hotel_rooms r', 'r.id = sr.room_id', 'left')
                ->where('sr.hotel_id', $hotelId)
                ->whereIn('sr.id', array_values($reqIds))
                ->get()
                ->getResultArray();
            foreach ($reqRows as $rq) {
                $reqMeta[(int) $rq['id']] = $rq;
            }
        }

        $stayMeta = [];
        if (!empty($stayIds)) {
            $stayRows = $this->db->table('room_stays rs')
                ->select('rs.id, rs.guest_name, r.room_number')
                ->join('hotel_rooms r', 'r.id = rs.room_id', 'left')
                ->where('rs.hotel_id', $hotelId)
                ->whereIn('rs.id', array_values($stayIds))
                ->get()
                ->getResultArray();
            foreach ($stayRows as $st) {
                $stayMeta[(int) $st['id']] = $st;
            }
        }

        $overview = $this->computeFinancialOverview($hotelId, $dateFrom, $dateTo);

        $items = array_map(function (array $r) use ($resMeta, $reqMeta, $stayMeta): array {
            $refType = (string) $r['reference_type'];
            $refId = (int) $r['reference_id'];
            $classification = $this->classifyPaymentRow($r, $resMeta[$refId] ?? null);
            $referenceLabel = "#{$refId}";

            if ($refType === 'reservation' && isset($resMeta[$refId])) {
                $referenceLabel = $resMeta[$refId]['booking_code'] . ' · ' . $resMeta[$refId]['guest_name'];
            } elseif ($refType === 'service_request' && isset($reqMeta[$refId])) {
                $roomNo = !empty($reqMeta[$refId]['room_number']) ? ' · Phòng ' . $reqMeta[$refId]['room_number'] : '';
                $referenceLabel = $reqMeta[$refId]['request_code'] . $roomNo;
            } elseif ($refType === 'room_stay' && isset($stayMeta[$refId])) {
                $roomNo = !empty($stayMeta[$refId]['room_number']) ? 'Phòng ' . $stayMeta[$refId]['room_number'] : "Lưu trú #{$refId}";
                $referenceLabel = $roomNo . ' · ' . $stayMeta[$refId]['guest_name'];
            }

            return [
                'id' => (int) $r['id'],
                'paymentCode' => $r['payment_code'],
                'referenceType' => $refType,
                'referenceId' => $refId,
                'referenceLabel' => $referenceLabel,
                'sourceGroup' => $classification['sourceGroup'],
                'categoryCode' => $classification['categoryCode'],
                'categoryLabel' => $classification['categoryLabel'],
                'amount' => (int) $r['amount'],
                'paymentMethod' => $r['payment_method'],
                'paymentStatus' => $r['payment_status'],
                'transferType' => $r['transfer_type'],
                'providerTxId' => $r['provider_tx_id'],
                'transactionContent' => $r['transaction_content'] ?? '',
                'paidAt' => $r['paid_at'],
                'actorName' => $r['actor_name'] ?? 'Hệ thống',
                'createdAt' => $r['created_at'],
            ];
        }, $rows);

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'pageSize' => $pageSize,
            'summary' => [
                'totalCollected' => $overview['cashflow']['totalCollected'],
                'cashTotal' => $overview['cashflow']['cashTotal'],
                'vietqrTotal' => $overview['cashflow']['vietqrTotal'],
                'cardTotal' => $overview['cashflow']['cardTotal'],
                'roomDepositCollected' => $overview['room']['depositCollected'],
                'roomExtraCollected' => $overview['room']['extraCollected'],
                'roomCollectedTotal' => $overview['room']['collectedTotal'],
                'roomBalanceDue' => $overview['room']['balanceDue'],
                'roomCheckedInBalanceDue' => $overview['room']['checkedInBalanceDue'],
                'roomPendingDepositTotal' => $overview['room']['pendingDepositTotal'],
                'roomPendingCount' => $overview['room']['pendingCount'],
                'servicePaidTotal' => $overview['service']['paidTotal'],
                'serviceUnpaidTotal' => $overview['service']['unpaidTotal'],
                'serviceTotalValue' => $overview['service']['totalValue'],
                'unpaidFolioTotal' => $overview['service']['unpaidTotal'],
            ],
        ];
    }

    public function getPaymentDetail(int $hotelId, int $paymentId): ?array
    {
        $row = $this->db->table('payments p')
            ->select('p.*, u.full_name AS actor_name')
            ->join('users u', 'u.id = p.created_by', 'left')
            ->where('p.hotel_id', $hotelId)
            ->where('p.id', $paymentId)
            ->get()
            ->getRowArray();

        if (!$row) {
            return null;
        }

        $hotel = $this->db->table('hotels')
            ->select('name, address_vi, phone, email')
            ->where('id', $hotelId)
            ->get()
            ->getRowArray();

        $refType = (string) $row['reference_type'];
        $refId = (int) $row['reference_id'];

        $reservation = null;
        $serviceRequest = null;
        $roomStay = null;
        $resRowForClass = null;

        if ($refType === 'reservation') {
            $resRow = $this->db->table('reservations r')
                ->select('r.*, rt.name_vi AS room_type_name, hr.room_number')
                ->join('room_types rt', 'rt.id = r.room_type_id', 'left')
                ->join('hotel_rooms hr', 'hr.id = r.assigned_room_id', 'left')
                ->where('r.hotel_id', $hotelId)
                ->where('r.id', $refId)
                ->get()
                ->getRowArray();

            if ($resRow) {
                $resRowForClass = $resRow;
                $relatedRows = $this->db->table('payments p')
                    ->select('p.id, p.payment_code, p.amount, p.payment_method, p.payment_status, p.transfer_type, p.paid_at, p.created_at, p.transaction_content, p.provider_tx_id, u.full_name AS actor_name')
                    ->join('users u', 'u.id = p.created_by', 'left')
                    ->where('p.hotel_id', $hotelId)
                    ->where('p.reference_type', 'reservation')
                    ->where('p.reference_id', $refId)
                    ->orderBy('p.id', 'ASC')
                    ->get()
                    ->getResultArray();

                $paidTotal = 0;
                $relatedPayments = [];
                foreach ($relatedRows as $rp) {
                    if ($rp['payment_status'] === 'success' && ($rp['transfer_type'] ?? 'in') === 'in') {
                        $paidTotal += (int) $rp['amount'];
                    }
                    $rpClass = $this->classifyPaymentRow(array_merge($rp, ['reference_type' => 'reservation']), $resRow);
                    $relatedPayments[] = [
                        'id' => (int) $rp['id'],
                        'paymentCode' => $rp['payment_code'],
                        'amount' => (int) $rp['amount'],
                        'paymentMethod' => $rp['payment_method'],
                        'paymentStatus' => $rp['payment_status'],
                        'categoryCode' => $rpClass['categoryCode'],
                        'categoryLabel' => $rpClass['categoryLabel'],
                        'paidAt' => $rp['paid_at'] ?: $rp['created_at'],
                        'actorName' => $rp['provider_tx_id'] ? 'SePay' : ($rp['actor_name'] ?? 'Hệ thống'),
                    ];
                }

                $totalAmt = (int) $resRow['total_amount'];
                if ($paidTotal === 0) {
                    if ($resRow['payment_status'] === 'paid') {
                        $paidTotal = $totalAmt;
                    } elseif ($resRow['payment_status'] === 'deposit_paid') {
                        $paidTotal = (int) $resRow['deposit_amount'];
                    }
                }
                $reservation = [
                    'id' => (int) $resRow['id'],
                    'bookingCode' => $resRow['booking_code'],
                    'guestName' => $resRow['guest_name'],
                    'guestPhone' => $resRow['guest_phone'],
                    'guestEmail' => $resRow['guest_email'] ?? '',
                    'roomTypeName' => $resRow['room_type_name'] ?? '',
                    'roomNumber' => $resRow['room_number'] ?? '',
                    'checkInDate' => $resRow['check_in_date'],
                    'checkOutDate' => $resRow['check_out_date'],
                    'nights' => (int) $resRow['nights'],
                    'guestsCount' => (int) $resRow['guests_count'],
                    'voucherCode' => $resRow['voucher_code'] ?? '',
                    'subtotalAmount' => (int) $resRow['subtotal_amount'],
                    'discountAmount' => (int) $resRow['discount_amount'],
                    'totalAmount' => $totalAmt,
                    'depositAmount' => (int) $resRow['deposit_amount'],
                    'paidTotal' => $paidTotal,
                    'balanceDue' => max(0, $totalAmt - $paidTotal),
                    'paymentStatus' => $resRow['payment_status'],
                    'status' => $resRow['status'],
                    'relatedPayments' => $relatedPayments,
                ];
            }
        } elseif ($refType === 'service_request') {
            $reqRow = $this->db->table('service_requests sr')
                ->select('sr.*, hr.room_number, hr.display_name_vi AS room_display_name, rs.guest_name AS stay_guest_name, rs.guest_phone AS stay_guest_phone')
                ->join('hotel_rooms hr', 'hr.id = sr.room_id', 'left')
                ->join('room_stays rs', 'rs.id = sr.stay_id', 'left')
                ->where('sr.hotel_id', $hotelId)
                ->where('sr.id', $refId)
                ->get()
                ->getRowArray();

            if ($reqRow) {
                $itemRows = $this->db->table('service_request_items')
                    ->where('hotel_id', $hotelId)
                    ->where('request_id', $refId)
                    ->orderBy('id', 'ASC')
                    ->get()
                    ->getResultArray();

                $serviceRequest = [
                    'id' => (int) $reqRow['id'],
                    'requestCode' => $reqRow['request_code'],
                    'roomNumber' => $reqRow['room_number'] ?? '',
                    'roomDisplayName' => $reqRow['room_display_name'] ?? '',
                    'guestName' => $reqRow['guest_name_snapshot'] ?: ($reqRow['stay_guest_name'] ?? ''),
                    'guestPhone' => $reqRow['stay_guest_phone'] ?? '',
                    'departmentCode' => $reqRow['department_code'],
                    'status' => $reqRow['status'],
                    'paymentStatus' => $reqRow['payment_status'],
                    'voucherCode' => $reqRow['voucher_code'] ?? '',
                    'subtotalAmount' => (int) $reqRow['subtotal_amount'],
                    'discountAmount' => (int) $reqRow['discount_amount'],
                    'totalAmount' => (int) $reqRow['total_amount'],
                    'createdAt' => $reqRow['created_at'],
                    'items' => array_map(static fn (array $it) => [
                        'id' => (int) $it['id'],
                        'name' => $it['service_name_vi'],
                        'optionName' => $it['option_name'] ?? '',
                        'quantity' => (int) $it['quantity'],
                        'unitPrice' => (int) $it['unit_price'],
                        'lineTotal' => (int) $it['line_total'],
                    ], $itemRows),
                ];
            }
        } elseif ($refType === 'room_stay') {
            $stayRow = $this->db->table('room_stays rs')
                ->select('rs.*, hr.room_number, hr.display_name_vi AS room_display_name, r.booking_code')
                ->join('hotel_rooms hr', 'hr.id = rs.room_id', 'left')
                ->join('reservations r', 'r.id = rs.reservation_id', 'left')
                ->where('rs.hotel_id', $hotelId)
                ->where('rs.id', $refId)
                ->get()
                ->getRowArray();

            if ($stayRow) {
                $folioReqs = $this->db->table('service_requests')
                    ->where('hotel_id', $hotelId)
                    ->where('stay_id', $refId)
                    ->where('status !=', 'cancelled')
                    ->where('total_amount >', 0)
                    ->where('payment_method', 'charge_to_room')
                    ->orderBy('created_at', 'ASC')
                    ->get()
                    ->getResultArray();

                if (empty($folioReqs)) {
                    $folioReqs = $this->db->table('service_requests')
                        ->where('hotel_id', $hotelId)
                        ->where('stay_id', $refId)
                        ->where('status !=', 'cancelled')
                        ->where('total_amount >', 0)
                        ->orderBy('created_at', 'ASC')
                        ->get()
                        ->getResultArray();
                }

                $reqMap = [];
                $reqIds = [];
                foreach ($folioReqs as $fr) {
                    $rid = (int) $fr['id'];
                    $reqIds[] = $rid;
                    $reqMap[$rid] = $fr;
                }

                $folioItems = [];
                if (!empty($reqIds)) {
                    $itemRows = $this->db->table('service_request_items')
                        ->where('hotel_id', $hotelId)
                        ->whereIn('request_id', $reqIds)
                        ->orderBy('request_id', 'ASC')
                        ->orderBy('id', 'ASC')
                        ->get()
                        ->getResultArray();

                    foreach ($itemRows as $it) {
                        $parentReq = $reqMap[(int) $it['request_id']] ?? null;
                        $folioItems[] = [
                            'id' => (int) $it['id'],
                            'requestCode' => $parentReq['request_code'] ?? '',
                            'name' => $it['service_name_vi'],
                            'optionName' => $it['option_name'] ?? '',
                            'quantity' => (int) $it['quantity'],
                            'unitPrice' => (int) $it['unit_price'],
                            'lineTotal' => (int) $it['line_total'],
                            'createdAt' => $parentReq['created_at'] ?? null,
                        ];
                    }
                }

                $roomStay = [
                    'id' => (int) $stayRow['id'],
                    'roomNumber' => $stayRow['room_number'] ?? '',
                    'roomDisplayName' => $stayRow['room_display_name'] ?? '',
                    'guestName' => $stayRow['guest_name'],
                    'guestPhone' => $stayRow['guest_phone'] ?? '',
                    'bookingCode' => $stayRow['booking_code'] ?? '',
                    'checkInAt' => $stayRow['check_in_at'],
                    'checkOutAt' => $stayRow['check_out_at'],
                    'expectedCheckOutAt' => $stayRow['expected_check_out_at'],
                    'status' => $stayRow['status'],
                    'folioTotal' => (int) $stayRow['folio_total'],
                    'folioPaid' => (int) $stayRow['folio_paid'],
                    'items' => $folioItems,
                ];
            }
        }

        $classification = $this->classifyPaymentRow($row, $resRowForClass);

        return [
            'hotel' => [
                'name' => $hotel['name'] ?? 'Hotelix Đà Lạt',
                'address' => $hotel['address_vi'] ?? '',
                'phone' => $hotel['phone'] ?? '',
                'email' => $hotel['email'] ?? '',
            ],
            'payment' => [
                'id' => (int) $row['id'],
                'paymentCode' => $row['payment_code'],
                'referenceType' => $refType,
                'referenceId' => $refId,
                'sourceGroup' => $classification['sourceGroup'],
                'categoryCode' => $classification['categoryCode'],
                'categoryLabel' => $classification['categoryLabel'],
                'amount' => (int) $row['amount'],
                'paymentMethod' => $row['payment_method'],
                'paymentStatus' => $row['payment_status'],
                'transferType' => $row['transfer_type'],
                'providerTxId' => $row['provider_tx_id'],
                'transactionContent' => $row['transaction_content'] ?? '',
                'paidAt' => $row['paid_at'],
                'createdAt' => $row['created_at'],
                'actorName' => $row['actor_name'] ?? 'Hệ thống',
            ],
            'reservation' => $reservation,
            'serviceRequest' => $serviceRequest,
            'roomStay' => $roomStay,
        ];
    }

    public function recordPayment(int $hotelId, array $input, int $actorId, string $idempotencyKey): array
    {
        if (!preg_match('/^[A-Za-z0-9_.:-]{8,120}$/D', $idempotencyKey)) {
            throw new \InvalidArgumentException('Thiếu Idempotency-Key hợp lệ (8-120 ký tự).');
        }

        $amount = Money::parseVnd($input['amount'] ?? 0);
        $method = trim((string) ($input['paymentMethod'] ?? $input['payment_method'] ?? 'cash'));
        $refType = trim((string) ($input['referenceType'] ?? $input['reference_type'] ?? 'room_stay'));
        $refId = (int) ($input['referenceId'] ?? $input['reference_id'] ?? 0);
        $note = trim((string) ($input['note'] ?? $input['transactionContent'] ?? ''));

        if ($amount <= 0 || !in_array($method, ['cash', 'card', 'vietqr_sepay'], true)) {
            throw new \InvalidArgumentException('Số tiền hoặc phương thức thanh toán không hợp lệ.');
        }
        if (!in_array($refType, ['reservation', 'service_request', 'room_stay'], true) || $refId <= 0) {
            throw new \InvalidArgumentException('Đối tượng thanh toán không hợp lệ.');
        }

        $reqHash = hash('sha256', json_encode([$hotelId, $actorId, $refType, $refId, $amount, $method], JSON_THROW_ON_ERROR));

        return $this->transaction(function () use ($hotelId, $actorId, $idempotencyKey, $reqHash, $amount, $method, $refType, $refId, $note) {
            $this->db->query('SELECT id FROM finance_mutex WHERE id = 1 FOR UPDATE');

            $prior = $this->db->table('finance_requests')
                ->where('hotel_id', $hotelId)
                ->where('request_key', $idempotencyKey)
                ->get()
                ->getRowArray();

            if ($prior) {
                if (!hash_equals((string) $prior['request_hash'], $reqHash)) {
                    throw new \InvalidArgumentException('Idempotency-Key đã được dùng cho giao dịch khác.');
                }
                return json_decode((string) $prior['result'], true, 512, JSON_THROW_ON_ERROR);
            }

            $now = date('Y-m-d H:i:s');
            $code = 'PAY-' . date('YmdHis') . '-' . random_int(100, 999);

            $this->db->table('payments')->insert([
                'hotel_id' => $hotelId,
                'reference_type' => $refType,
                'reference_id' => $refId,
                'payment_code' => $code,
                'amount' => $amount,
                'payment_method' => $method,
                'payment_status' => 'success',
                'transfer_type' => 'in',
                'transaction_content' => $note !== '' ? mb_substr($note, 0, 255) : "Thu tiền {$refType} #{$refId}",
                'paid_at' => $now,
                'created_by' => $actorId,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            $paymentId = (int) $this->db->insertID();

            if ($refType === 'room_stay') {
                $this->db->query(
                    'UPDATE room_stays SET folio_paid = LEAST(folio_total, folio_paid + ?), updated_at = ? WHERE hotel_id = ? AND id = ?',
                    [$amount, $now, $hotelId, $refId]
                );
                $updatedStay = $this->db->table('room_stays')->where('hotel_id', $hotelId)->where('id', $refId)->get()->getRowArray();
                if ($updatedStay && (int) $updatedStay['folio_paid'] >= (int) $updatedStay['folio_total']) {
                    $this->db->table('service_requests')
                        ->where('hotel_id', $hotelId)
                        ->where('stay_id', $refId)
                        ->where('payment_status', 'charged_to_room')
                        ->update(['payment_status' => 'paid', 'updated_at' => $now]);
                }
            } elseif ($refType === 'service_request') {
                $reqRow = $this->db->table('service_requests')
                    ->where('hotel_id', $hotelId)
                    ->where('id', $refId)
                    ->get()
                    ->getRowArray();
                if ($reqRow && $reqRow['payment_status'] === 'charged_to_room' && !empty($reqRow['stay_id'])) {
                    $this->db->query(
                        'UPDATE room_stays SET folio_paid = LEAST(folio_total, folio_paid + ?), updated_at = ? WHERE hotel_id = ? AND id = ?',
                        [(int) $reqRow['total_amount'], $now, $hotelId, (int) $reqRow['stay_id']]
                    );
                }
                $this->db->table('service_requests')
                    ->where('hotel_id', $hotelId)
                    ->where('id', $refId)
                    ->update(['payment_method' => $method, 'payment_status' => 'paid', 'updated_at' => $now]);
            } elseif ($refType === 'reservation') {
                $resRow = $this->db->table('reservations')
                    ->where('hotel_id', $hotelId)
                    ->where('id', $refId)
                    ->get()
                    ->getRowArray();
                if ($resRow) {
                    $sumRow = $this->db->table('payments')
                        ->selectSum('amount', 'sum_val')
                        ->where('hotel_id', $hotelId)
                        ->where('reference_type', 'reservation')
                        ->where('reference_id', $refId)
                        ->where('payment_status', 'success')
                        ->where('transfer_type', 'in')
                        ->get()
                        ->getRowArray();
                    $totalPaid = (int) ($sumRow['sum_val'] ?? 0);
                    $nextPayStatus = $totalPaid >= (int) $resRow['total_amount'] && (int) $resRow['total_amount'] > 0
                        ? 'paid'
                        : 'deposit_paid';
                    $resUpdate = [
                        'payment_status' => $nextPayStatus,
                        'updated_at' => $now,
                    ];
                    if ($resRow['status'] === 'pending') {
                        $resUpdate['status'] = 'confirmed';
                    }
                    $this->db->table('reservations')
                        ->where('hotel_id', $hotelId)
                        ->where('id', $refId)
                        ->update($resUpdate);
                }
            }

            $result = [
                'id' => $paymentId,
                'paymentCode' => $code,
                'amount' => $amount,
                'paymentMethod' => $method,
                'referenceType' => $refType,
                'referenceId' => $refId,
                'paidAt' => $now,
            ];

            $this->db->table('finance_requests')->insert([
                'hotel_id' => $hotelId,
                'request_key' => $idempotencyKey,
                'request_hash' => $reqHash,
                'result' => json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                'created_at' => $now,
            ]);

            return $result;
        });
    }

    private function computeFinancialOverview(int $hotelId, ?string $dateFrom, ?string $dateTo): array
    {
        $payBuilder = $this->db->table('payments')
            ->select('id, reference_type, reference_id, payment_code, amount, payment_method, transaction_content, paid_at, created_at')
            ->where('hotel_id', $hotelId)
            ->where('payment_status', 'success')
            ->where('transfer_type', 'in');

        if ($dateFrom !== null) {
            $payBuilder->where('DATE(COALESCE(paid_at, created_at)) >=', $dateFrom);
        }
        if ($dateTo !== null) {
            $payBuilder->where('DATE(COALESCE(paid_at, created_at)) <=', $dateTo);
        }

        $periodPayments = $payBuilder->orderBy('id', 'ASC')->get()->getResultArray();

        $methodTotals = ['cash' => 0, 'vietqr_sepay' => 0, 'card' => 0];
        $serviceDirectPaid = 0;
        $serviceFolioPaid = 0;

        $allReservations = $this->db->table('reservations')
            ->select('id, total_amount, deposit_amount, payment_status, status')
            ->where('hotel_id', $hotelId)
            ->get()
            ->getResultArray();
        $resById = [];
        foreach ($allReservations as $r) {
            $resById[(int) $r['id']] = $r;
        }

        $allResPaidRows = $this->db->table('payments')
            ->select('reference_id, COALESCE(SUM(amount), 0) AS sum_val')
            ->where('hotel_id', $hotelId)
            ->where('reference_type', 'reservation')
            ->where('payment_status', 'success')
            ->where('transfer_type', 'in')
            ->groupBy('reference_id')
            ->get()
            ->getResultArray();
        $allPaidByRes = [];
        foreach ($allResPaidRows as $rp) {
            $allPaidByRes[(int) $rp['reference_id']] = (int) $rp['sum_val'];
        }

        $roomDepositCollected = 0;
        $roomExtraCollected = 0;
        $periodResAllocated = [];

        foreach ($periodPayments as $p) {
            $amt = (int) $p['amount'];
            $method = (string) $p['payment_method'];
            if (array_key_exists($method, $methodTotals)) {
                $methodTotals[$method] += $amt;
            }

            if ($p['reference_type'] === 'reservation') {
                $rid = (int) $p['reference_id'];
                $res = $resById[$rid] ?? null;
                $cls = $this->classifyPaymentRow($p, $res);
                if ($cls['categoryCode'] === 'room_deposit') {
                    $depositCap = $res ? (int) $res['deposit_amount'] : $amt;
                    $alreadyAllocated = $periodResAllocated[$rid] ?? 0;
                    $depRoom = max(0, $depositCap - $alreadyAllocated);
                    $depPart = $depositCap > 0 ? min($amt, $depRoom) : 0;
                    $roomDepositCollected += $depPart;
                    $roomExtraCollected += ($amt - $depPart);
                    $periodResAllocated[$rid] = $alreadyAllocated + $depPart;
                } else {
                    $roomExtraCollected += $amt;
                }
            } elseif ($p['reference_type'] === 'room_stay') {
                $serviceFolioPaid += $amt;
            } else {
                $serviceDirectPaid += $amt;
            }
        }
        $servicePaidTotal = $serviceDirectPaid + $serviceFolioPaid;

        $roomBalanceDue = 0;
        $roomCheckedInBalanceDue = 0;
        $roomPendingDepositTotal = 0;
        $roomPendingCount = 0;

        foreach ($allReservations as $r) {
            if ($r['status'] === 'cancelled') {
                continue;
            }
            $rid = (int) $r['id'];
            $paid = $allPaidByRes[$rid] ?? 0;
            if ($paid === 0) {
                if ($r['payment_status'] === 'paid') {
                    $paid = (int) $r['total_amount'];
                } elseif ($r['payment_status'] === 'deposit_paid') {
                    $paid = (int) $r['deposit_amount'];
                }
            }
            $due = max(0, (int) $r['total_amount'] - $paid);
            if (in_array($r['status'], ['confirmed', 'checked_in', 'completed'], true)) {
                $roomBalanceDue += $due;
                if ($r['status'] === 'checked_in') {
                    $roomCheckedInBalanceDue += $due;
                }
            } elseif ($r['status'] === 'pending') {
                $roomPendingCount++;
                $roomPendingDepositTotal += max(0, (int) $r['deposit_amount'] - $paid);
            }
        }

        $openFolioRow = $this->db->table('room_stays')
            ->select('COALESCE(SUM(GREATEST(0, CAST(folio_total AS SIGNED) - CAST(folio_paid AS SIGNED))), 0) AS bal')
            ->where('hotel_id', $hotelId)
            ->where('status', 'active')
            ->get()
            ->getRowArray();

        $unpaidDirectReqRow = $this->db->table('service_requests')
            ->select('COALESCE(SUM(total_amount), 0) AS bal')
            ->where('hotel_id', $hotelId)
            ->where('status !=', 'cancelled')
            ->where('payment_status', 'unpaid')
            ->where('total_amount >', 0)
            ->get()
            ->getRowArray();

        $serviceUnpaidTotal = (int) ($openFolioRow['bal'] ?? 0) + (int) ($unpaidDirectReqRow['bal'] ?? 0);

        return [
            'cashflow' => [
                'cashTotal' => $methodTotals['cash'],
                'vietqrTotal' => $methodTotals['vietqr_sepay'],
                'cardTotal' => $methodTotals['card'],
                'totalCollected' => array_sum($methodTotals),
            ],
            'room' => [
                'depositCollected' => $roomDepositCollected,
                'extraCollected' => $roomExtraCollected,
                'collectedTotal' => $roomDepositCollected + $roomExtraCollected,
                'balanceDue' => $roomBalanceDue,
                'checkedInBalanceDue' => $roomCheckedInBalanceDue,
                'pendingDepositTotal' => $roomPendingDepositTotal,
                'pendingCount' => $roomPendingCount,
            ],
            'service' => [
                'paidTotal' => $servicePaidTotal,
                'directPaid' => $serviceDirectPaid,
                'folioPaid' => $serviceFolioPaid,
                'unpaidTotal' => $serviceUnpaidTotal,
                'totalValue' => $servicePaidTotal + $serviceUnpaidTotal,
            ],
        ];
    }

    private function classifyPaymentRow(array $payment, ?array $reservation): array
    {
        $refType = (string) ($payment['reference_type'] ?? '');
        if ($refType === 'reservation') {
            $code = strtoupper((string) ($payment['payment_code'] ?? ''));
            $content = mb_strtoupper((string) ($payment['transaction_content'] ?? ''));
            $amount = (int) ($payment['amount'] ?? 0);
            $depositAmount = $reservation ? (int) ($reservation['deposit_amount'] ?? 0) : 0;

            $isExplicitExtra = str_starts_with($code, 'FULL-')
                || str_starts_with($code, 'ROOMOUT-')
                || str_contains($content, 'THU THEM')
                || str_contains($content, 'THU THÊM')
                || str_contains($content, 'THU DU')
                || str_contains($content, 'THU ĐỦ');

            $isExplicitDeposit = str_starts_with($code, 'DEP-')
                || str_contains($content, 'COC')
                || str_contains($content, 'CỌC');

            if (!$isExplicitExtra && ($isExplicitDeposit || ($depositAmount > 0 && $amount <= $depositAmount))) {
                return [
                    'sourceGroup' => 'room',
                    'categoryCode' => 'room_deposit',
                    'categoryLabel' => 'Tiền cọc thuê phòng',
                ];
            }

            return [
                'sourceGroup' => 'room',
                'categoryCode' => 'room_extra',
                'categoryLabel' => 'Thu thêm tiền phòng',
            ];
        }

        if ($refType === 'room_stay') {
            return [
                'sourceGroup' => 'service',
                'categoryCode' => 'service_folio',
                'categoryLabel' => 'Quyết toán dịch vụ QR',
            ];
        }

        return [
            'sourceGroup' => 'service',
            'categoryCode' => 'service_qr',
            'categoryLabel' => 'Thu dịch vụ QR',
        ];
    }

    private function resolveDashboardPeriod(array $filters): array
    {
        $rawType = strtolower(trim((string) ($filters['period'] ?? 'month')));
        $type = in_array($rawType, ['day', '7d', 'month', 'year'], true) ? $rawType : 'month';
        $ref = trim((string) ($filters['ref'] ?? ''));

        if ($type === 'day') {
            $day = preg_match('/^\d{4}-\d{2}-\d{2}$/', $ref) ? $ref : date('Y-m-d');
            $ts = strtotime($day) ?: time();
            $day = date('Y-m-d', $ts);
            $isToday = $day === date('Y-m-d');
            return [
                'type' => 'day',
                'ref' => $day,
                'dateFrom' => $day,
                'dateTo' => $day,
                'label' => ($isToday ? 'Hôm nay · ' : 'Ngày ') . date('d/m/Y', $ts),
                'shortLabel' => $isToday ? 'Hôm nay' : date('d/m', $ts),
                'chartTitle' => 'Doanh thu theo khung giờ — ' . date('d/m/Y', $ts),
                'granularity' => 'hour_blocks',
            ];
        }

        if ($type === '7d') {
            $endDay = preg_match('/^\d{4}-\d{2}-\d{2}$/', $ref) ? $ref : date('Y-m-d');
            $endTs = strtotime($endDay) ?: time();
            $endDay = date('Y-m-d', $endTs);
            $startTs = strtotime('-6 days', $endTs);
            $startDay = date('Y-m-d', $startTs);
            return [
                'type' => '7d',
                'ref' => $endDay,
                'dateFrom' => $startDay,
                'dateTo' => $endDay,
                'label' => '7 ngày (' . date('d/m', $startTs) . ' – ' . date('d/m/Y', $endTs) . ')',
                'shortLabel' => '7 ngày qua',
                'chartTitle' => 'Doanh thu 7 ngày (' . date('d/m', $startTs) . ' – ' . date('d/m', $endTs) . ')',
                'granularity' => 'day',
            ];
        }

        if ($type === 'year') {
            $year = preg_match('/^\d{4}$/', $ref) ? $ref : (preg_match('/^(\d{4})/', $ref, $m) ? $m[1] : date('Y'));
            return [
                'type' => 'year',
                'ref' => $year,
                'dateFrom' => "{$year}-01-01",
                'dateTo' => "{$year}-12-31",
                'label' => "Năm {$year}",
                'shortLabel' => "Năm {$year}",
                'chartTitle' => "Doanh thu 12 tháng — Năm {$year}",
                'granularity' => 'month',
            ];
        }

        $ym = preg_match('/^\d{4}-\d{2}$/', $ref)
            ? $ref
            : (preg_match('/^(\d{4}-\d{2})/', $ref, $m) ? $m[1] : date('Y-m'));
        $firstTs = strtotime("{$ym}-01") ?: strtotime(date('Y-m-01'));
        $ym = date('Y-m', $firstTs);
        $lastDay = date('Y-m-t', $firstTs);
        $monthNum = date('m', $firstTs);
        $yearNum = date('Y', $firstTs);

        return [
            'type' => 'month',
            'ref' => $ym,
            'dateFrom' => "{$ym}-01",
            'dateTo' => $lastDay,
            'label' => "Tháng {$monthNum}/{$yearNum}",
            'shortLabel' => "Tháng {$monthNum}/{$yearNum}",
            'chartTitle' => "Doanh thu theo tuần — Tháng {$monthNum}/{$yearNum}",
            'granularity' => 'week',
        ];
    }

    private function computePeriodRoomBalanceDue(int $hotelId, string $dateFrom, string $dateTo): int
    {
        $resRows = $this->db->table('reservations')
            ->select('id, total_amount, deposit_amount, payment_status, status')
            ->where('hotel_id', $hotelId)
            ->whereIn('status', ['confirmed', 'checked_in', 'completed'])
            ->groupStart()
            ->where('DATE(created_at) >=', $dateFrom)
            ->where('DATE(created_at) <=', $dateTo)
            ->orGroupStart()
            ->where('check_in_date >=', $dateFrom)
            ->where('check_in_date <=', $dateTo)
            ->groupEnd()
            ->groupEnd()
            ->get()
            ->getResultArray();

        if (empty($resRows)) {
            return 0;
        }

        $resIds = array_map(static fn ($r) => (int) $r['id'], $resRows);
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
        $paidMap = [];
        foreach ($paidRows as $pr) {
            $paidMap[(int) $pr['reference_id']] = (int) $pr['sum_val'];
        }

        $balanceDue = 0;
        foreach ($resRows as $r) {
            $rid = (int) $r['id'];
            $paid = $paidMap[$rid] ?? 0;
            if ($paid === 0) {
                if ($r['payment_status'] === 'paid') {
                    $paid = (int) $r['total_amount'];
                } elseif ($r['payment_status'] === 'deposit_paid') {
                    $paid = (int) $r['deposit_amount'];
                }
            }
            $balanceDue += max(0, (int) $r['total_amount'] - $paid);
        }

        return $balanceDue;
    }

    private function buildRevenueSeries(int $hotelId, array $spec): array
    {
        $type = $spec['type'];
        $dateFrom = $spec['dateFrom'];
        $dateTo = $spec['dateTo'];
        $series = [];

        if ($type === 'day') {
            $blocks = [
                ['key' => '00-04', 'label' => '00–04h', 'start' => 0, 'end' => 3],
                ['key' => '04-08', 'label' => '04–08h', 'start' => 4, 'end' => 7],
                ['key' => '08-12', 'label' => '08–12h', 'start' => 8, 'end' => 11],
                ['key' => '12-16', 'label' => '12–16h', 'start' => 12, 'end' => 15],
                ['key' => '16-20', 'label' => '16–20h', 'start' => 16, 'end' => 19],
                ['key' => '20-24', 'label' => '20–24h', 'start' => 20, 'end' => 23],
            ];
            $svcRows = $this->db->table('service_requests')
                ->select('HOUR(created_at) AS hr, COALESCE(SUM(total_amount), 0) AS sum_val')
                ->where('hotel_id', $hotelId)
                ->where('status !=', 'cancelled')
                ->where('DATE(created_at)', $dateFrom)
                ->groupBy('HOUR(created_at)')
                ->get()
                ->getResultArray();
            $payRows = $this->db->table('payments')
                ->select('HOUR(COALESCE(paid_at, created_at)) AS hr, reference_type, COALESCE(SUM(amount), 0) AS sum_val')
                ->where('hotel_id', $hotelId)
                ->where('payment_status', 'success')
                ->where('transfer_type', 'in')
                ->where('DATE(COALESCE(paid_at, created_at))', $dateFrom)
                ->groupBy('HOUR(COALESCE(paid_at, created_at)), reference_type')
                ->get()
                ->getResultArray();

            $svcByHr = [];
            foreach ($svcRows as $r) {
                $svcByHr[(int) $r['hr']] = (int) $r['sum_val'];
            }
            $roomByHr = [];
            $payByHr = [];
            foreach ($payRows as $r) {
                $hr = (int) $r['hr'];
                $amt = (int) $r['sum_val'];
                $payByHr[$hr] = ($payByHr[$hr] ?? 0) + $amt;
                if ($r['reference_type'] === 'reservation') {
                    $roomByHr[$hr] = ($roomByHr[$hr] ?? 0) + $amt;
                }
            }

            foreach ($blocks as $b) {
                $roomSum = 0;
                $svcSum = 0;
                $paySum = 0;
                for ($h = $b['start']; $h <= $b['end']; $h++) {
                    $roomSum += $roomByHr[$h] ?? 0;
                    $svcSum += $svcByHr[$h] ?? 0;
                    $paySum += $payByHr[$h] ?? 0;
                }
                $series[] = [
                    'date' => "{$dateFrom}_{$b['key']}",
                    'label' => $b['label'],
                    'rangeLabel' => "{$b['label']} · " . date('d/m/Y', strtotime($dateFrom)),
                    'roomRevenue' => $roomSum,
                    'serviceRevenue' => $svcSum,
                    'collectedPayments' => $paySum,
                ];
            }
            return $series;
        }

        if ($type === '7d') {
            $svcMap = $this->sumServiceRevenueByDate($hotelId, $dateFrom, $dateTo);
            [$roomMap, $payMap] = $this->sumPaymentsByDate($hotelId, $dateFrom, $dateTo);
            $endTs = strtotime($dateTo);
            for ($i = 6; $i >= 0; $i--) {
                $dayTs = strtotime("-{$i} days", $endTs);
                $day = date('Y-m-d', $dayTs);
                $series[] = [
                    'date' => $day,
                    'label' => date('d/m', $dayTs),
                    'rangeLabel' => 'Ngày ' . date('d/m/Y', $dayTs),
                    'roomRevenue' => $roomMap[$day] ?? 0,
                    'serviceRevenue' => $svcMap[$day] ?? 0,
                    'collectedPayments' => $payMap[$day] ?? 0,
                ];
            }
            return $series;
        }

        if ($type === 'month') {
            $svcMap = $this->sumServiceRevenueByDate($hotelId, $dateFrom, $dateTo);
            [$roomMap, $payMap] = $this->sumPaymentsByDate($hotelId, $dateFrom, $dateTo);
            $ym = substr($dateFrom, 0, 7);
            $monthNum = substr($dateFrom, 5, 2);
            $daysInMonth = (int) date('t', strtotime($dateFrom));
            $weekRanges = [
                [1, min(7, $daysInMonth)],
                [8, min(14, $daysInMonth)],
                [15, min(21, $daysInMonth)],
                [22, min(28, $daysInMonth)],
            ];
            if ($daysInMonth > 28) {
                $weekRanges[] = [29, $daysInMonth];
            }

            foreach ($weekRanges as $idx => [$startD, $endD]) {
                $roomSum = 0;
                $svcSum = 0;
                $paySum = 0;
                for ($d = $startD; $d <= $endD; $d++) {
                    $dayStr = sprintf('%s-%02d', $ym, $d);
                    $roomSum += $roomMap[$dayStr] ?? 0;
                    $svcSum += $svcMap[$dayStr] ?? 0;
                    $paySum += $payMap[$dayStr] ?? 0;
                }
                $weekNo = $idx + 1;
                $startPad = str_pad((string) $startD, 2, '0', STR_PAD_LEFT);
                $endPad = str_pad((string) $endD, 2, '0', STR_PAD_LEFT);
                $series[] = [
                    'date' => "{$ym}-W{$weekNo}",
                    'label' => "Tuần {$weekNo}",
                    'subLabel' => "{$startPad}–{$endPad}/{$monthNum}",
                    'rangeLabel' => "Tuần {$weekNo} ({$startPad}/{$monthNum} – {$endPad}/{$monthNum})",
                    'roomRevenue' => $roomSum,
                    'serviceRevenue' => $svcSum,
                    'collectedPayments' => $paySum,
                ];
            }
            return $series;
        }

        $year = substr($dateFrom, 0, 4);
        $svcRows = $this->db->table('service_requests')
            ->select('MONTH(created_at) AS mo, COALESCE(SUM(total_amount), 0) AS sum_val')
            ->where('hotel_id', $hotelId)
            ->where('status !=', 'cancelled')
            ->where('DATE(created_at) >=', $dateFrom)
            ->where('DATE(created_at) <=', $dateTo)
            ->groupBy('MONTH(created_at)')
            ->get()
            ->getResultArray();
        $payRows = $this->db->table('payments')
            ->select('MONTH(COALESCE(paid_at, created_at)) AS mo, reference_type, COALESCE(SUM(amount), 0) AS sum_val')
            ->where('hotel_id', $hotelId)
            ->where('payment_status', 'success')
            ->where('transfer_type', 'in')
            ->where('DATE(COALESCE(paid_at, created_at)) >=', $dateFrom)
            ->where('DATE(COALESCE(paid_at, created_at)) <=', $dateTo)
            ->groupBy('MONTH(COALESCE(paid_at, created_at)), reference_type')
            ->get()
            ->getResultArray();

        $svcByMo = [];
        foreach ($svcRows as $r) {
            $svcByMo[(int) $r['mo']] = (int) $r['sum_val'];
        }
        $roomByMo = [];
        $payByMo = [];
        foreach ($payRows as $r) {
            $mo = (int) $r['mo'];
            $amt = (int) $r['sum_val'];
            $payByMo[$mo] = ($payByMo[$mo] ?? 0) + $amt;
            if ($r['reference_type'] === 'reservation') {
                $roomByMo[$mo] = ($roomByMo[$mo] ?? 0) + $amt;
            }
        }

        for ($mo = 1; $mo <= 12; $mo++) {
            $moPad = str_pad((string) $mo, 2, '0', STR_PAD_LEFT);
            $series[] = [
                'date' => "{$year}-{$moPad}",
                'label' => "T{$mo}",
                'rangeLabel' => "Tháng {$moPad}/{$year}",
                'roomRevenue' => $roomByMo[$mo] ?? 0,
                'serviceRevenue' => $svcByMo[$mo] ?? 0,
                'collectedPayments' => $payByMo[$mo] ?? 0,
            ];
        }
        return $series;
    }

    private function sumServiceRevenueByDate(int $hotelId, string $dateFrom, string $dateTo): array
    {
        $rows = $this->db->table('service_requests')
            ->select('DATE(created_at) AS d, COALESCE(SUM(total_amount), 0) AS sum_val')
            ->where('hotel_id', $hotelId)
            ->where('status !=', 'cancelled')
            ->where('DATE(created_at) >=', $dateFrom)
            ->where('DATE(created_at) <=', $dateTo)
            ->groupBy('DATE(created_at)')
            ->get()
            ->getResultArray();
        $map = [];
        foreach ($rows as $r) {
            $map[(string) $r['d']] = (int) $r['sum_val'];
        }
        return $map;
    }

    private function sumPaymentsByDate(int $hotelId, string $dateFrom, string $dateTo): array
    {
        $rows = $this->db->table('payments')
            ->select('DATE(COALESCE(paid_at, created_at)) AS d, reference_type, COALESCE(SUM(amount), 0) AS sum_val')
            ->where('hotel_id', $hotelId)
            ->where('payment_status', 'success')
            ->where('transfer_type', 'in')
            ->where('DATE(COALESCE(paid_at, created_at)) >=', $dateFrom)
            ->where('DATE(COALESCE(paid_at, created_at)) <=', $dateTo)
            ->groupBy('DATE(COALESCE(paid_at, created_at)), reference_type')
            ->get()
            ->getResultArray();
        $roomMap = [];
        $payMap = [];
        foreach ($rows as $r) {
            $d = (string) $r['d'];
            $amt = (int) $r['sum_val'];
            $payMap[$d] = ($payMap[$d] ?? 0) + $amt;
            if ($r['reference_type'] === 'reservation') {
                $roomMap[$d] = ($roomMap[$d] ?? 0) + $amt;
            }
        }
        return [$roomMap, $payMap];
    }
}
