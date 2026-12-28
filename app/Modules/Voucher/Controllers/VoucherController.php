<?php

namespace App\Modules\Voucher\Controllers;

use App\Core\BaseController;
use App\Modules\Tenant\Services\TenantService;
use App\Modules\Voucher\Services\VoucherService;
use CodeIgniter\HTTP\ResponseInterface;

class VoucherController extends BaseController
{
    public function getActive(): ResponseInterface
    {
        $slug = trim((string) ($this->request->getGet('hotel') ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($slug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }
        $appliesTo = trim((string) ($this->request->getGet('applies_to') ?? 'all'));
        $items = (new VoucherService())->listActive($hotel['id'], $appliesTo);
        return $this->respondSuccess($items, 'Lấy danh sách mã ưu đãi thành công.');
    }

    public function apply(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $slug = trim((string) ($input['hotelSlug'] ?? 'hotelix'));
        $hotel = (new TenantService())->resolveHotelBySlug($slug);
        if (!$hotel) {
            return $this->respondError('Không tìm thấy khách sạn.', 404);
        }

        $code = trim((string) ($input['code'] ?? ''));
        $subtotal = max(0, (int) ($input['subtotal'] ?? 0));
        $context = in_array($input['context'] ?? '', ['service', 'reservation'], true) ? (string) $input['context'] : 'service';

        try {
            $res = (new VoucherService())->validateAndCalculate($hotel['id'], $code, $subtotal, $context);
            return $this->respondSuccess($res, 'Áp dụng mã ưu đãi thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function adminList(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $db = db_connect();
        $builder = $db->table('vouchers')->where('hotel_id', $hotelId);

        $q = trim((string) ($this->request->getGet('q') ?? ''));
        if ($q !== '') {
            $builder->groupStart()
                ->like('code', $q)
                ->orLike('title_vi', $q)
                ->orLike('title_en', $q)
                ->groupEnd();
        }

        $appliesTo = trim((string) ($this->request->getGet('applies_to') ?? ''));
        if ($appliesTo !== '' && $appliesTo !== 'all') {
            $builder->where('applies_to', $appliesTo);
        }

        $rows = $builder->orderBy('id', 'DESC')->get()->getResultArray();
        $service = new VoucherService($db);
        return $this->respondSuccess(array_map([$service, 'present'], $rows), 'Lấy danh sách voucher thành công.');
    }

    public function adminSave($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $input = $this->getRequestPayload();
        $code = strtoupper(trim((string) ($input['code'] ?? '')));
        $titleVi = trim((string) ($input['titleVi'] ?? ''));
        $titleEn = trim((string) ($input['titleEn'] ?? $titleVi));

        if ($code === '' || $titleVi === '') {
            return $this->respondError('Vui lòng nhập mã voucher và tên chương trình.', 422);
        }

        $db = db_connect();
        $dup = $db->table('vouchers')->where('hotel_id', $hotelId)->where('code', $code);
        if ($id) {
            $dup->where('id !=', (int) $id);
        }
        if ($dup->countAllResults() > 0) {
            return $this->respondError("Mã ưu đãi '{$code}' đã tồn tại.", 422);
        }

        $now = date('Y-m-d H:i:s');
        $row = [
            'hotel_id' => $hotelId,
            'code' => $code,
            'title_vi' => $titleVi,
            'title_en' => $titleEn,
            'description_vi' => trim((string) ($input['descriptionVi'] ?? '')),
            'description_en' => trim((string) ($input['descriptionEn'] ?? '')),
            'discount_type' => in_array($input['discountType'] ?? '', ['percent', 'fixed'], true) ? $input['discountType'] : 'percent',
            'discount_value' => max(0, (int) ($input['discountValue'] ?? 0)),
            'min_order_amount' => max(0, (int) ($input['minOrderAmount'] ?? 0)),
            'max_discount' => isset($input['maxDiscount']) && $input['maxDiscount'] !== '' ? (int) $input['maxDiscount'] : null,
            'usage_limit' => isset($input['usageLimit']) && $input['usageLimit'] !== '' ? (int) $input['usageLimit'] : null,
            'applies_to' => in_array($input['appliesTo'] ?? '', ['all', 'service', 'reservation'], true) ? $input['appliesTo'] : 'all',
            'starts_at' => !empty($input['startsAt']) ? (string) $input['startsAt'] : null,
            'ends_at' => !empty($input['endsAt']) ? (string) $input['endsAt'] : null,
            'is_active' => isset($input['isActive']) ? ((int) $input['isActive'] ? 1 : 0) : 1,
            'updated_at' => $now,
        ];

        if ($id) {
            $exist = $db->table('vouchers')->where('hotel_id', $hotelId)->where('id', (int) $id)->get()->getRowArray();
            if (!$exist) {
                return $this->respondError('Không tìm thấy voucher.', 404);
            }
            $db->table('vouchers')->where('id', (int) $id)->update($row);
        } else {
            $row['created_at'] = $now;
            $db->table('vouchers')->insert($row);
            $id = (int) $db->insertID();
        }

        $fresh = $db->table('vouchers')->where('id', (int) $id)->get()->getRowArray();
        return $this->respondSuccess((new VoucherService($db))->present($fresh), 'Lưu mã ưu đãi thành công.', $id ? 200 : 201);
    }

    public function adminToggle($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $db = db_connect();
        $row = $db->table('vouchers')->where('hotel_id', $hotelId)->where('id', (int) $id)->get()->getRowArray();
        if (!$row) {
            return $this->respondError('Không tìm thấy voucher.', 404);
        }
        $next = (int) $row['is_active'] ? 0 : 1;
        $db->table('vouchers')->where('id', (int) $id)->update(['is_active' => $next, 'updated_at' => date('Y-m-d H:i:s')]);
        return $this->respondSuccess(['id' => (int) $id, 'isActive' => (bool) $next], $next ? 'Đã kích hoạt voucher.' : 'Đã tạm dừng voucher.');
    }

    public function adminDelete($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $db = db_connect();
        $row = $db->table('vouchers')->where('hotel_id', $hotelId)->where('id', (int) $id)->get()->getRowArray();
        if (!$row) {
            return $this->respondError('Không tìm thấy voucher.', 404);
        }
        $db->table('vouchers')->where('hotel_id', $hotelId)->where('id', (int) $id)->delete();
        return $this->respondSuccess(null, 'Đã xóa mã ưu đãi.');
    }
}
