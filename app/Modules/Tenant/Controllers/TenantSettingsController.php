<?php

namespace App\Modules\Tenant\Controllers;

use App\Core\BaseController;
use App\Modules\Tenant\Services\TenantService;
use CodeIgniter\HTTP\ResponseInterface;

class TenantSettingsController extends BaseController
{
    public function index(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $service = new TenantService();
        $hotel = $service->getHotelById($hotelId);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy thông tin khách sạn.', 404);
        }

        return $this->respondSuccess([
            'hotel' => $hotel,
            'settings' => $service->getSettingsMap($hotelId, false),
        ], 'Lấy cấu hình khách sạn thành công.');
    }

    public function update(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $payload = $this->getRequestPayload();
        $service = new TenantService();

        try {
            $result = $service->updateHotelAndSettings($hotelId, $payload);
            return $this->respondSuccess($result, 'Cập nhật cấu hình khách sạn thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }
}
