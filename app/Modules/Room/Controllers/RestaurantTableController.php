<?php

namespace App\Modules\Room\Controllers;

use App\Core\BaseController;
use App\Modules\Room\Services\RestaurantTableService;
use App\Modules\Tenant\Services\TenantService;
use CodeIgniter\HTTP\ResponseInterface;

class RestaurantTableController extends BaseController
{
    public function publicSummary(): ResponseInterface
    {
        try {
            $slug = trim((string) ($this->request->getGet('hotel') ?? 'hotelix'));
            $hotel = (new TenantService())->resolveHotelBySlug($slug);
            $hotelId = $hotel ? (int) $hotel['id'] : 1;
            $data = (new RestaurantTableService())->getPublicSummary($hotelId);
            return $this->respondSuccess($data, 'Lấy thống kê bàn ăn thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function guestCheckIn(string $sessionCode): ResponseInterface
    {
        try {
            $data = (new RestaurantTableService())->guestCheckInToTable($sessionCode);
            return $this->respondSuccess($data, 'Đã xác nhận ngồi tại bàn.');
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 400);
        } catch (\RuntimeException $e) {
            return $this->respondError($e->getMessage(), 404);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function adminIndex(): ResponseInterface
    {
        try {
            $hotelId = $this->getCurrentHotelId();
            $filters = [
                'group' => $this->request->getGet('group') ?? 'all',
                'status' => $this->request->getGet('status') ?? 'all',
                'q' => $this->request->getGet('q') ?? '',
            ];
            $data = (new RestaurantTableService())->listTables($hotelId, $filters);
            return $this->respondSuccess($data, 'Lấy sơ đồ 34 bàn ăn thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function adminDetail($id = null): ResponseInterface
    {
        try {
            $data = (new RestaurantTableService())->getTableDetail($this->getCurrentHotelId(), (int) $id);
            return $this->respondSuccess($data, 'Lấy chi tiết bàn ăn thành công.');
        } catch (\RuntimeException $e) {
            return $this->respondError($e->getMessage(), 404);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function seat($id = null): ResponseInterface
    {
        try {
            $data = (new RestaurantTableService())->seatReservedTable($this->getCurrentHotelId(), (int) $id, $this->getCurrentUser() ?? []);
            return $this->respondSuccess($data, 'Đã xác nhận khách vào bàn.');
        } catch (\RuntimeException $e) {
            return $this->respondError($e->getMessage(), 400);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function openSession($id = null): ResponseInterface
    {
        try {
            $input = $this->getRequestPayload();
            $data = (new RestaurantTableService())->openManualSession($this->getCurrentHotelId(), (int) $id, $input, $this->getCurrentUser() ?? []);
            return $this->respondSuccess($data, 'Đã mở bàn phục vụ thành công.');
        } catch (\InvalidArgumentException | \RuntimeException $e) {
            return $this->respondError($e->getMessage(), 400);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function transfer($id = null): ResponseInterface
    {
        try {
            $input = $this->getRequestPayload();
            $toTableId = (int) ($input['toTableId'] ?? $input['to_table_id'] ?? 0);
            if ($toTableId <= 0) {
                return $this->respondError('Vui lòng chọn bàn đích muốn chuyển.', 422);
            }
            $data = (new RestaurantTableService())->transferTable($this->getCurrentHotelId(), (int) $id, $toTableId, $this->getCurrentUser() ?? []);
            return $this->respondSuccess($data, 'Đã chuyển bàn và đồng bộ toàn bộ đơn món.');
        } catch (\InvalidArgumentException | \RuntimeException $e) {
            return $this->respondError($e->getMessage(), 400);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function settle($id = null): ResponseInterface
    {
        try {
            $input = $this->getRequestPayload();
            $method = trim((string) ($input['paymentMethod'] ?? $input['payment_method'] ?? 'cash'));
            $note = trim((string) ($input['note'] ?? ''));
            $data = (new RestaurantTableService())->settleAndCloseTable($this->getCurrentHotelId(), (int) $id, $method, $this->getCurrentUser() ?? [], $note);
            return $this->respondSuccess($data, 'Đã thanh toán bill, ghi sổ quỹ và gửi phiếu dọn bàn sang Buồng phòng.');
        } catch (\InvalidArgumentException | \DomainException | \RuntimeException $e) {
            return $this->respondError($e->getMessage(), 400);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function cleaned($id = null): ResponseInterface
    {
        try {
            $data = (new RestaurantTableService())->markTableCleaned($this->getCurrentHotelId(), (int) $id, $this->getCurrentUser() ?? []);
            return $this->respondSuccess($data, 'Đã xác nhận dọn bàn xong → Bàn trống sẵn sàng.');
        } catch (\RuntimeException $e) {
            return $this->respondError($e->getMessage(), 404);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function cancel($id = null): ResponseInterface
    {
        try {
            $input = $this->getRequestPayload();
            $reason = trim((string) ($input['reason'] ?? ''));
            $data = (new RestaurantTableService())->cancelTableSession($this->getCurrentHotelId(), (int) $id, $this->getCurrentUser() ?? [], $reason);
            return $this->respondSuccess($data, 'Đã hủy phiên bàn và nhả bàn về Trống.');
        } catch (\DomainException | \RuntimeException $e) {
            return $this->respondError($e->getMessage(), 400);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function rotateQr($id = null): ResponseInterface
    {
        try {
            $data = (new RestaurantTableService())->rotateTableQr($this->getCurrentHotelId(), (int) $id);
            return $this->respondSuccess($data, 'Đã cấp mã QR mới cho bàn, vô hiệu hóa toàn bộ ảnh QR cũ.');
        } catch (\RuntimeException $e) {
            return $this->respondError($e->getMessage(), 404);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    public function updateSecurity(): ResponseInterface
    {
        try {
            $input = $this->getRequestPayload();
            $data = (new RestaurantTableService())->updateSecuritySettings($this->getCurrentHotelId(), $input);
            return $this->respondSuccess($data, 'Đã cập nhật cấu hình bảo mật QR tại bàn.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }
}
