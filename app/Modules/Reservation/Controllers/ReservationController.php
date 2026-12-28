<?php

namespace App\Modules\Reservation\Controllers;

use App\Core\BaseController;
use App\Modules\Reservation\Services\ReservationService;
use App\Modules\Tenant\Services\TenantService;
use CodeIgniter\HTTP\ResponseInterface;

class ReservationController extends BaseController
{
    public function availability(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $hotelSlug = trim((string) ($input['hotelSlug'] ?? $this->request->getGet('hotel') ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($hotelSlug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }

        $checkIn = trim((string) ($input['checkInDate'] ?? $this->request->getGet('check_in') ?? ''));
        $checkOut = trim((string) ($input['checkOutDate'] ?? $this->request->getGet('check_out') ?? ''));
        $guests = max(1, (int) ($input['guests'] ?? $this->request->getGet('guests') ?? 2));
        $roomTypeId = !empty($input['roomTypeId']) ? (int) $input['roomTypeId'] : null;

        try {
            $data = (new ReservationService())->checkAvailability($hotel['id'], $checkIn, $checkOut, $guests, $roomTypeId);
            return $this->respondSuccess($data, 'Kiểm tra phòng trống thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function create(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $hotelSlug = trim((string) ($input['hotelSlug'] ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($hotelSlug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }

        try {
            $data = (new ReservationService())->create($hotel['id'], $input);
            return $this->respondSuccess($data, 'Đặt phòng thành công.', 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function lookup(): ResponseInterface
    {
        $hotelSlug = trim((string) ($this->request->getGet('hotel') ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($hotelSlug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }

        $code = trim((string) ($this->request->getGet('code') ?? ''));
        $phone = trim((string) ($this->request->getGet('phone') ?? ''));

        $data = (new ReservationService())->lookup($hotel['id'], $code, $phone);
        if (!$data) {
            return $this->respondError('Không tìm thấy đơn đặt phòng phù hợp.', 404);
        }
        return $this->respondSuccess($data, 'Tra cứu đơn đặt phòng thành công.');
    }

    public function adminList(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $filters = [
            'status' => $this->request->getGet('status'),
            'payment_status' => $this->request->getGet('payment_status'),
            'date' => $this->request->getGet('date'),
            'q' => $this->request->getGet('q'),
            'page' => $this->request->getGet('page'),
            'page_size' => $this->request->getGet('page_size'),
        ];

        $data = (new ReservationService())->adminList($hotelId, $filters);
        return $this->respondSuccess($data, 'Lấy danh sách đặt phòng thành công.');
    }

    public function adminDetail($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $data = (new ReservationService())->getDetailById($hotelId, (int) $id);
            return $this->respondSuccess($data, 'Lấy chi tiết đặt phòng thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function adminUpdateStatus($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser();
        $input = $this->getRequestPayload();

        try {
            $data = (new ReservationService())->updateStatus($hotelId, (int) $id, $input, (int) ($user['id'] ?? 0));
            return $this->respondSuccess($data, 'Cập nhật trạng thái đặt phòng thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminCheckIn($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser();
        $input = $this->getRequestPayload();
        $roomId = (int) ($input['roomId'] ?? $input['room_id'] ?? 0);

        if ($roomId <= 0) {
            return $this->respondError('Vui lòng chọn số phòng để Check-in.', 422);
        }

        try {
            $data = (new ReservationService())->convertToCheckIn($hotelId, (int) $id, $roomId, (int) ($user['id'] ?? 0));
            return $this->respondSuccess($data, 'Check-in từ đơn đặt phòng thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }
}
