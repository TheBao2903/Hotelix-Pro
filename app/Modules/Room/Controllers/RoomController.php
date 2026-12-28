<?php

namespace App\Modules\Room\Controllers;

use App\Core\BaseController;
use App\Modules\Room\Services\RoomService;
use App\Modules\Tenant\Services\TenantService;
use CodeIgniter\HTTP\ResponseInterface;

class RoomController extends BaseController
{
    public function publicRoomTypes(): ResponseInterface
    {
        $slug = trim((string) ($this->request->getGet('hotel') ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($slug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }
        $items = (new RoomService())->getRoomTypes($hotel['id'], true);
        return $this->respondSuccess($items, 'Lấy danh sách hạng phòng thành công.');
    }

    public function publicRoomTypeDetail(string $roomSlug): ResponseInterface
    {
        $hotelSlug = trim((string) ($this->request->getGet('hotel') ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($hotelSlug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }
        $roomType = (new RoomService())->getRoomTypeBySlug($hotel['id'], $roomSlug);
        if (!$roomType) {
            return $this->respondError('Không tìm thấy hạng phòng.', 404);
        }
        return $this->respondSuccess($roomType, 'Lấy chi tiết hạng phòng thành công.');
    }

    public function adminRoomTypes(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $items = (new RoomService())->getRoomTypes($hotelId, false);
        return $this->respondSuccess($items, 'Lấy danh sách hạng phòng thành công.');
    }

    public function saveRoomType($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $item = (new RoomService())->saveRoomType(
                $hotelId,
                $id !== null ? (int) $id : null,
                $this->getRequestPayload()
            );
            return $this->respondSuccess($item, 'Lưu hạng phòng thành công.', $id ? 200 : 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function toggleRoomType($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $res = (new RoomService())->toggleRoomType($hotelId, (int) $id);
            return $this->respondSuccess($res, 'Cập nhật trạng thái hạng phòng thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminMap(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $filters = [
            'zone_id' => $this->request->getGet('zone_id'),
            'location_type' => $this->request->getGet('location_type'),
            'occupancy' => $this->request->getGet('occupancy'),
            'housekeeping_status' => $this->request->getGet('housekeeping_status'),
            'q' => $this->request->getGet('q'),
        ];

        $data = (new RoomService())->getRoomMap($hotelId, $filters);
        return $this->respondSuccess($data, 'Lấy sơ đồ phòng thành công.');
    }

    public function updateStatus($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser();
        $input = $this->getRequestPayload();
        $status = trim((string) ($input['housekeepingStatus'] ?? $input['status'] ?? ''));

        try {
            $roles = \App\Modules\Auth\Services\AuthService::rolesForUser($user ?? []);
            $result = (new RoomService())->updateHousekeepingStatus($hotelId, (int) $id, $status, $roles);
            return $this->respondSuccess($result, 'Cập nhật trạng thái phòng thành công.');
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 403);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function checkIn($roomId = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser();
        $input = $this->getRequestPayload();

        try {
            $result = (new RoomService())->checkIn($hotelId, (int) $roomId, $input, (int) ($user['id'] ?? 0));
            return $this->respondSuccess($result, 'Check-in phòng và cấp mã PIN thành công.', 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function stayFolio($stayId = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $data = (new RoomService())->getStayFolio($hotelId, (int) $stayId);
            return $this->respondSuccess($data, 'Lấy bảng kê công nợ phòng thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function checkOut($stayId = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser();
        $input = $this->getRequestPayload();

        try {
            $data = (new RoomService())->checkOut($hotelId, (int) $stayId, $input, (int) ($user['id'] ?? 0));
            return $this->respondSuccess($data, 'Check-out và đóng phiên QR phòng thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function regeneratePin($stayId = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $data = (new RoomService())->regeneratePin($hotelId, (int) $stayId);
            return $this->respondSuccess($data, 'Đã cấp mã PIN 4 số mới cho phòng.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }
}
