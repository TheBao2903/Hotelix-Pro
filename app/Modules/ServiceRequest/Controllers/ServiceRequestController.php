<?php

namespace App\Modules\ServiceRequest\Controllers;

use App\Core\BaseController;
use App\Modules\ServiceRequest\Services\ServiceRequestService;
use CodeIgniter\HTTP\ResponseInterface;

class ServiceRequestController extends BaseController
{
    public function index(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser() ?? [];
        $filters = [
            'department' => $this->request->getGet('department'),
            'status' => $this->request->getGet('status'),
            'payment_status' => $this->request->getGet('payment_status'),
            'priority' => $this->request->getGet('priority'),
            'date' => $this->request->getGet('date'),
            'q' => $this->request->getGet('q'),
            'page' => $this->request->getGet('page'),
            'page_size' => $this->request->getGet('page_size'),
        ];

        $data = (new ServiceRequestService())->adminList($hotelId, $user, $filters);
        return $this->respondSuccess($data, 'Lấy danh sách yêu cầu dịch vụ thành công.');
    }

    public function detail($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $data = (new ServiceRequestService())->getDetail($hotelId, (int) $id);
            return $this->respondSuccess($data, 'Lấy chi tiết yêu cầu thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function updateStatus($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser() ?? [];
        $input = $this->getRequestPayload();
        $nextStatus = trim((string) ($input['status'] ?? ''));
        $note = trim((string) ($input['staffNote'] ?? $input['note'] ?? ''));

        try {
            $data = (new ServiceRequestService())->transitionStatus($hotelId, (int) $id, $nextStatus, $user, $note);
            return $this->respondSuccess($data, 'Cập nhật trạng thái yêu cầu thành công.');
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 403);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function confirmPayment($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser() ?? [];
        $input = $this->getRequestPayload();
        $method = trim((string) ($input['paymentMethod'] ?? 'cash'));

        try {
            $data = (new ServiceRequestService())->confirmPayment($hotelId, (int) $id, $method, (int) ($user['id'] ?? 0));
            return $this->respondSuccess($data, 'Xác nhận thanh toán đơn dịch vụ thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function reviews(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $onlyAlerts = (bool) $this->request->getGet('only_alerts');
        $items = (new ServiceRequestService())->listReviews($hotelId, ['only_alerts' => $onlyAlerts]);
        return $this->respondSuccess($items, 'Lấy danh sách đánh giá dịch vụ thành công.');
    }

    public function resolveReview($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser() ?? [];
        try {
            $data = (new ServiceRequestService())->resolveReviewAlert($hotelId, (int) $id, (int) ($user['id'] ?? 0));
            return $this->respondSuccess($data, 'Đã đánh dấu xử lý phản hồi khách hàng.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function redeemPass(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser() ?? [];
        $input = $this->getRequestPayload();
        $code = trim((string) ($input['code'] ?? $input['passQrToken'] ?? ''));

        try {
            $data = (new ServiceRequestService())->redeemPass($hotelId, $code, $user);
            return $this->respondSuccess($data, 'Đã soát mã QR dịch vụ thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }
}
