<?php

namespace App\Modules\ServiceCatalog\Controllers;

use App\Core\BaseController;
use App\Modules\ServiceCatalog\Services\ServiceCatalogService;
use App\Modules\Tenant\Services\TenantService;
use CodeIgniter\HTTP\ResponseInterface;

class ServiceCatalogController extends BaseController
{
    public function publicCatalog(): ResponseInterface
    {
        $slug = trim((string) ($this->request->getGet('hotel') ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($slug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }

        $service = new ServiceCatalogService();
        $pricingGroup = $this->request->getGet('pricing_group');
        $categories = $service->listCategories($hotel['id'], true, is_string($pricingGroup) ? $pricingGroup : null);
        $services = $service->listServices($hotel['id'], [
            'pricing_group' => $pricingGroup,
            'category' => $this->request->getGet('category'),
            'featured' => $this->request->getGet('featured'),
            'q' => $this->request->getGet('q'),
        ], true);

        return $this->respondSuccess([
            'categories' => $categories,
            'services' => $services['items'],
        ], 'Lấy danh mục dịch vụ thành công.');
    }

    public function adminCategories(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $categories = (new ServiceCatalogService())->listCategories($hotelId, false);
        return $this->respondSuccess($categories, 'Lấy danh sách danh mục thành công.');
    }

    public function adminList(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $service = new ServiceCatalogService();
        $data = $service->listServices($hotelId, [
            'pricing_group' => $this->request->getGet('pricing_group'),
            'category_id' => $this->request->getGet('category_id'),
            'department' => $this->request->getGet('department'),
            'is_active' => $this->request->getGet('is_active'),
            'q' => $this->request->getGet('q'),
            'page' => $this->request->getGet('page'),
            'page_size' => $this->request->getGet('page_size'),
        ], false);
        $data['categories'] = $service->listCategories($hotelId, false);
        return $this->respondSuccess($data, 'Lấy danh sách dịch vụ thành công.');
    }

    public function adminCreate(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $item = (new ServiceCatalogService())->saveService($hotelId, null, $this->getRequestPayload());
            return $this->respondSuccess($item, 'Thêm dịch vụ mới thành công.', 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminUpdate($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $item = (new ServiceCatalogService())->saveService($hotelId, (int) $id, $this->getRequestPayload());
            return $this->respondSuccess($item, 'Cập nhật dịch vụ thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminToggle($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $res = (new ServiceCatalogService())->toggleService($hotelId, (int) $id);
            return $this->respondSuccess($res, $res['isActive'] ? 'Đã mở bán dịch vụ.' : 'Đã tạm ẩn dịch vụ.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function adminDelete($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            (new ServiceCatalogService())->deleteService($hotelId, (int) $id);
            return $this->respondSuccess(null, 'Đã xóa dịch vụ.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }
}
