<?php

namespace App\Modules\Voucher\Services;

use App\Core\BaseService;

class VoucherService extends BaseService
{
    public function listActive(int $hotelId, string $appliesTo = 'all'): array
    {
        $now = date('Y-m-d H:i:s');
        $builder = $this->db->table('vouchers')
            ->where('hotel_id', $hotelId)
            ->where('is_active', 1)
            ->groupStart()
            ->where('starts_at', null)
            ->orWhere('starts_at <=', $now)
            ->groupEnd()
            ->groupStart()
            ->where('ends_at', null)
            ->orWhere('ends_at >=', $now)
            ->groupEnd();

        if ($appliesTo !== 'all') {
            $builder->whereIn('applies_to', ['all', $appliesTo]);
        }

        $rows = $builder->orderBy('id', 'DESC')->get()->getResultArray();
        $result = [];
        foreach ($rows as $row) {
            if ($row['usage_limit'] !== null && (int) $row['used_count'] >= (int) $row['usage_limit']) {
                continue;
            }
            $result[] = $this->present($row);
        }
        return $result;
    }

    public function validateAndCalculate(int $hotelId, string $code, int $subtotal, string $context = 'service'): array
    {
        $cleanCode = strtoupper(trim($code));
        if ($cleanCode === '') {
            throw new \InvalidArgumentException('Vui lòng nhập mã ưu đãi.');
        }

        $voucher = $this->db->table('vouchers')
            ->where('hotel_id', $hotelId)
            ->where('code', $cleanCode)
            ->get()
            ->getRowArray();

        if (!$voucher || (int) $voucher['is_active'] !== 1) {
            throw new \InvalidArgumentException('Mã ưu đãi không tồn tại hoặc đã ngừng áp dụng.');
        }

        $now = time();
        if (!empty($voucher['starts_at']) && strtotime((string) $voucher['starts_at']) > $now) {
            throw new \InvalidArgumentException('Mã ưu đãi chưa đến thời gian áp dụng.');
        }
        if (!empty($voucher['ends_at']) && strtotime((string) $voucher['ends_at']) < $now) {
            throw new \InvalidArgumentException('Mã ưu đãi đã hết hạn.');
        }
        if ($voucher['usage_limit'] !== null && (int) $voucher['used_count'] >= (int) $voucher['usage_limit']) {
            throw new \InvalidArgumentException('Mã ưu đãi đã hết lượt sử dụng.');
        }
        if ($voucher['applies_to'] !== 'all' && $voucher['applies_to'] !== $context) {
            throw new \InvalidArgumentException('Mã ưu đãi không áp dụng cho loại giao dịch này.');
        }

        $minOrder = (int) $voucher['min_order_amount'];
        if ($subtotal < $minOrder) {
            throw new \InvalidArgumentException('Đơn hàng chưa đạt giá trị tối thiểu ' . number_format($minOrder, 0, ',', '.') . 'đ.');
        }

        if ($voucher['discount_type'] === 'percent') {
            $discount = (int) floor($subtotal * ((int) $voucher['discount_value']) / 100);
            if ($voucher['max_discount'] !== null) {
                $discount = min($discount, (int) $voucher['max_discount']);
            }
        } else {
            $discount = (int) $voucher['discount_value'];
        }

        $discount = max(0, min($discount, $subtotal));

        return [
            'voucher' => $this->present($voucher),
            'discountAmount' => $discount,
            'finalAmount' => max(0, $subtotal - $discount),
        ];
    }

    public function incrementUsage(int $hotelId, string $code): void
    {
        $cleanCode = strtoupper(trim($code));
        if ($cleanCode === '') {
            return;
        }
        $this->db->table('vouchers')
            ->where('hotel_id', $hotelId)
            ->where('code', $cleanCode)
            ->set('used_count', 'used_count + 1', false)
            ->update();
    }

    public function present(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'code' => $row['code'],
            'titleVi' => $row['title_vi'],
            'titleEn' => $row['title_en'],
            'descriptionVi' => $row['description_vi'] ?? '',
            'descriptionEn' => $row['description_en'] ?? '',
            'discountType' => $row['discount_type'],
            'discountValue' => (int) $row['discount_value'],
            'minOrderAmount' => (int) $row['min_order_amount'],
            'maxDiscount' => $row['max_discount'] !== null ? (int) $row['max_discount'] : null,
            'usageLimit' => $row['usage_limit'] !== null ? (int) $row['usage_limit'] : null,
            'usedCount' => (int) $row['used_count'],
            'appliesTo' => $row['applies_to'],
            'startsAt' => $row['starts_at'],
            'endsAt' => $row['ends_at'],
            'isActive' => (bool) (int) $row['is_active'],
        ];
    }
}
