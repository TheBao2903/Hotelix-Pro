<?php

namespace App\Modules\Content\Controllers;

use App\Core\BaseController;
use App\Modules\Content\Services\ContentService;
use App\Services\R2Service;
use CodeIgniter\HTTP\ResponseInterface;

class ContentController extends BaseController
{
    public function publicBootstrap(?string $slug = 'hotelix'): ResponseInterface
    {
        try {
            $data = (new ContentService())->publicBootstrap($slug ?: 'hotelix');
            return $this->respondSuccess($data, 'Tải dữ liệu khách sạn thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function publicContact(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $hotelSlug = trim((string) ($input['hotelSlug'] ?? 'hotelix'));
        try {
            $data = (new ContentService())->submitContact($hotelSlug, $input);
            return $this->respondSuccess($data, 'Đã gửi liên hệ tới Lễ tân Hotelix Đà Lạt.', 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminList(string $kind): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            $data = (new ContentService())->listByKind($hotelId, $kind, false, [
                'status' => $this->request->getGet('status'),
                'q' => $this->request->getGet('q'),
                'page' => $this->request->getGet('page'),
                'page_size' => $this->request->getGet('page_size'),
            ]);
            return $this->respondSuccess($data, 'Lấy danh sách nội dung thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminSave(string $kind, $id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser();
        try {
            $data = (new ContentService())->saveContent(
                $hotelId,
                $kind,
                $id !== null ? (int) $id : null,
                $this->getRequestPayload(),
                (int) ($user['id'] ?? 0)
            );
            return $this->respondSuccess($data, 'Lưu nội dung thành công.', $id ? 200 : 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminDelete(string $kind, $id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        try {
            (new ContentService())->deleteContent($hotelId, $kind, (int) $id);
            return $this->respondSuccess(null, 'Đã xóa nội dung.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function upload(): ResponseInterface
    {
        $file = $this->request->getFile('file');
        if (!$file || !$file->isValid()) {
            return $this->respondError('Vui lòng chọn tệp ảnh hợp lệ.', 422);
        }

        $mime = $file->getMimeType();
        $allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        if (!isset($allowed[$mime])) {
            return $this->respondError('Chỉ hỗ trợ định dạng JPG, PNG hoặc WEBP.', 422);
        }
        if ($file->getSize() > 5 * 1024 * 1024) {
            return $this->respondError('Dung lượng ảnh tối đa 5MB.', 422);
        }

        $hotelId = $this->getCurrentHotelId();
        $ext = $allowed[$mime];
        $key = "hotel_{$hotelId}/" . date('Ym') . '/' . bin2hex(random_bytes(8)) . '.' . $ext;
        $binary = file_get_contents($file->getTempName());

        $url = (new R2Service())->uploadOrLocal($binary, $key, $mime);
        return $this->respondSuccess(['url' => $url, 'key' => $key], 'Tải ảnh lên thành công.', 201);
    }
}
