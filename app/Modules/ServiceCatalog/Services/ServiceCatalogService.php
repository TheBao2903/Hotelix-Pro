<?php

namespace App\Modules\ServiceCatalog\Services;

use App\Core\BaseService;

class ServiceCatalogService extends BaseService
{
    public function listCategories(int $hotelId, bool $activeOnly = false, ?string $pricingGroup = null): array
    {
        $builder = $this->db->table('service_categories')->where('hotel_id', $hotelId);
        if ($activeOnly) {
            $builder->where('is_active', 1);
        }
        if ($pricingGroup !== null && in_array($pricingGroup, ['paid', 'free'], true)) {
            $builder->where('pricing_group', $pricingGroup);
        }
        $rows = $builder->orderBy('sort_order', 'ASC')->orderBy('id', 'ASC')->get()->getResultArray();

        $counts = $this->db->table('services')
            ->select('category_id, COUNT(*) AS cnt')
            ->where('hotel_id', $hotelId)
            ->groupBy('category_id')
            ->get()
            ->getResultArray();
        $countMap = [];
        foreach ($counts as $c) {
            $countMap[(int) $c['category_id']] = (int) $c['cnt'];
        }

        return array_map(fn (array $r) => $this->presentCategory($r, $countMap[(int) $r['id']] ?? 0), $rows);
    }

    public function listServices(int $hotelId, array $filters = [], bool $publicOnly = false): array
    {
        $builder = $this->db->table('services s')
            ->select('s.*, c.slug AS category_slug, c.name_vi AS category_name_vi, c.name_en AS category_name_en, c.pricing_group')
            ->join('service_categories c', 'c.id = s.category_id', 'left')
            ->where('s.hotel_id', $hotelId);

        if ($publicOnly) {
            $builder->where('s.is_active', 1)->where('c.is_active', 1);
        } else {
            if (isset($filters['is_active']) && $filters['is_active'] !== '' && $filters['is_active'] !== 'all') {
                $builder->where('s.is_active', (int) $filters['is_active']);
            }
        }

        if (!empty($filters['pricing_group']) && in_array($filters['pricing_group'], ['paid', 'free'], true)) {
            $builder->where('c.pricing_group', (string) $filters['pricing_group']);
        }
        if (!empty($filters['category']) && $filters['category'] !== 'all') {
            if (is_numeric($filters['category'])) {
                $builder->where('s.category_id', (int) $filters['category']);
            } else {
                $builder->where('c.slug', (string) $filters['category']);
            }
        }
        if (!empty($filters['category_id']) && $filters['category_id'] !== 'all') {
            $builder->where('s.category_id', (int) $filters['category_id']);
        }
        if (!empty($filters['department']) && $filters['department'] !== 'all') {
            $builder->where('s.department_code', (string) $filters['department']);
        }
        if (!empty($filters['featured'])) {
            $builder->where('s.is_featured', 1);
        }
        if (!empty($filters['q'])) {
            $q = trim((string) $filters['q']);
            $builder->groupStart()
                ->like('s.name_vi', $q)
                ->orLike('s.name_en', $q)
                ->orLike('s.short_desc_vi', $q)
                ->groupEnd();
        }

        $total = $builder->countAllResults(false);
        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = $publicOnly ? 200 : min(100, max(5, (int) ($filters['page_size'] ?? 15)));

        $rows = $builder
            ->orderBy('c.sort_order', 'ASC')
            ->orderBy('s.sort_order', 'ASC')
            ->orderBy('s.id', 'ASC')
            ->limit($pageSize, ($page - 1) * $pageSize)
            ->get()
            ->getResultArray();

        $serviceIds = array_map(static fn ($r) => (int) $r['id'], $rows);
        $optionsMap = [];
        if (!empty($serviceIds)) {
            $opts = $this->db->table('service_options')
                ->where('hotel_id', $hotelId)
                ->where('is_active', 1)
                ->whereIn('service_id', $serviceIds)
                ->orderBy('sort_order', 'ASC')
                ->get()
                ->getResultArray();
            foreach ($opts as $o) {
                $optionsMap[(int) $o['service_id']][] = [
                    'id' => (int) $o['id'],
                    'nameVi' => $o['name_vi'],
                    'nameEn' => $o['name_en'],
                    'priceDelta' => (int) $o['price_delta'],
                ];
            }
        }

        $items = array_map(fn (array $r) => $this->presentService($r, $optionsMap[(int) $r['id']] ?? []), $rows);

        return [
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'pageSize' => $pageSize,
        ];
    }

    public function saveService(int $hotelId, ?int $id, array $input): array
    {
        $categoryId = (int) ($input['categoryId'] ?? $input['category_id'] ?? 0);
        $nameVi = trim((string) ($input['nameVi'] ?? $input['name_vi'] ?? ''));
        $nameEn = trim((string) ($input['nameEn'] ?? $input['name_en'] ?? $nameVi));

        if ($categoryId <= 0 || $nameVi === '') {
            throw new \InvalidArgumentException('Vui lòng chọn danh mục và nhập tên dịch vụ.');
        }

        $category = $this->db->table('service_categories')
            ->where('hotel_id', $hotelId)
            ->where('id', $categoryId)
            ->get()
            ->getRowArray();
        if (!$category) {
            throw new \InvalidArgumentException('Danh mục dịch vụ không tồn tại.');
        }

        $slug = trim((string) ($input['slug'] ?? ''));
        if ($slug === '') {
            $slug = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $nameVi) ?: $nameVi), '-'));
            if ($slug === '') {
                $slug = 'service-' . time();
            }
        }

        $dup = $this->db->table('services')->where('hotel_id', $hotelId)->where('slug', $slug);
        if ($id) {
            $dup->where('id !=', $id);
        }
        if ($dup->countAllResults() > 0) {
            $slug .= '-' . random_int(10, 99);
        }

        $isFree = $category['pricing_group'] === 'free' ? 1 : (!empty($input['isFree']) ? 1 : 0);
        $price = $isFree ? 0 : max(0, (int) ($input['price'] ?? 0));
        $dept = trim((string) ($input['departmentCode'] ?? $input['department_code'] ?? $category['default_department']));
        if (!in_array($dept, ['front_desk', 'housekeeping', 'fnb', 'maintenance', 'spa'], true)) {
            $dept = (string) $category['default_department'];
        }
        $serviceType = trim((string) ($input['serviceType'] ?? $input['service_type'] ?? 'product'));
        if (!in_array($serviceType, ['product', 'booking', 'housekeeping', 'maintenance'], true)) {
            $serviceType = 'product';
        }

        $now = date('Y-m-d H:i:s');
        $row = [
            'hotel_id' => $hotelId,
            'category_id' => $categoryId,
            'slug' => $slug,
            'name_vi' => $nameVi,
            'name_en' => $nameEn,
            'short_desc_vi' => trim((string) ($input['shortDescVi'] ?? $input['short_desc_vi'] ?? '')),
            'short_desc_en' => trim((string) ($input['shortDescEn'] ?? $input['short_desc_en'] ?? '')),
            'description_vi' => trim((string) ($input['descriptionVi'] ?? $input['description_vi'] ?? '')),
            'description_en' => trim((string) ($input['descriptionEn'] ?? $input['description_en'] ?? '')),
            'image_url' => trim((string) ($input['imageUrl'] ?? $input['image_url'] ?? '')) ?: null,
            'service_type' => $serviceType,
            'department_code' => $dept,
            'price' => $price,
            'unit_vi' => trim((string) ($input['unitVi'] ?? $input['unit_vi'] ?? '')) ?: null,
            'unit_en' => trim((string) ($input['unitEn'] ?? $input['unit_en'] ?? '')) ?: null,
            'is_free' => $isFree,
            'requires_schedule' => !empty($input['requiresSchedule']) ? 1 : 0,
            'available_from' => !empty($input['availableFrom']) ? (string) $input['availableFrom'] : null,
            'available_to' => !empty($input['availableTo']) ? (string) $input['availableTo'] : null,
            'sla_minutes' => max(5, (int) ($input['slaMinutes'] ?? 15)),
            'is_featured' => !empty($input['isFeatured']) ? 1 : 0,
            'sort_order' => (int) ($input['sortOrder'] ?? 0),
            'is_active' => isset($input['isActive']) ? ((int) $input['isActive'] ? 1 : 0) : 1,
            'updated_at' => $now,
        ];

        if ($id) {
            $exist = $this->db->table('services')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();
            if (!$exist) {
                throw new \RuntimeException('Không tìm thấy dịch vụ.');
            }
            $this->db->table('services')->where('id', $id)->update($row);
        } else {
            $row['created_at'] = $now;
            $this->db->table('services')->insert($row);
            $id = (int) $this->db->insertID();
        }

        if (isset($input['options']) && is_array($input['options'])) {
            $this->db->table('service_options')->where('hotel_id', $hotelId)->where('service_id', $id)->delete();
            foreach ($input['options'] as $idx => $opt) {
                $optNameVi = trim((string) ($opt['nameVi'] ?? ''));
                if ($optNameVi === '') {
                    continue;
                }
                $this->db->table('service_options')->insert([
                    'hotel_id' => $hotelId,
                    'service_id' => $id,
                    'name_vi' => $optNameVi,
                    'name_en' => trim((string) ($opt['nameEn'] ?? $optNameVi)),
                    'price_delta' => (int) ($opt['priceDelta'] ?? 0),
                    'sort_order' => $idx + 1,
                    'is_active' => 1,
                ]);
            }
        }

        $fresh = $this->db->table('services s')
            ->select('s.*, c.slug AS category_slug, c.name_vi AS category_name_vi, c.name_en AS category_name_en, c.pricing_group')
            ->join('service_categories c', 'c.id = s.category_id', 'left')
            ->where('s.id', $id)
            ->get()
            ->getRowArray();

        $opts = $this->db->table('service_options')->where('service_id', $id)->where('is_active', 1)->orderBy('sort_order', 'ASC')->get()->getResultArray();
        return $this->presentService($fresh, array_map(static fn ($o) => [
            'id' => (int) $o['id'],
            'nameVi' => $o['name_vi'],
            'nameEn' => $o['name_en'],
            'priceDelta' => (int) $o['price_delta'],
        ], $opts));
    }

    public function toggleService(int $hotelId, int $id): array
    {
        $row = $this->db->table('services')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();
        if (!$row) {
            throw new \RuntimeException('Không tìm thấy dịch vụ.');
        }
        $next = (int) $row['is_active'] ? 0 : 1;
        $this->db->table('services')->where('id', $id)->update([
            'is_active' => $next,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        return ['id' => $id, 'isActive' => (bool) $next];
    }

    public function deleteService(int $hotelId, int $id): void
    {
        $row = $this->db->table('services')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();
        if (!$row) {
            throw new \RuntimeException('Không tìm thấy dịch vụ.');
        }
        $this->db->table('services')->where('hotel_id', $hotelId)->where('id', $id)->delete();
    }

    private function presentCategory(array $r, int $serviceCount): array
    {
        return [
            'id' => (int) $r['id'],
            'slug' => $r['slug'],
            'nameVi' => $r['name_vi'],
            'nameEn' => $r['name_en'],
            'descriptionVi' => $r['description_vi'] ?? '',
            'descriptionEn' => $r['description_en'] ?? '',
            'icon' => $r['icon'],
            'pricingGroup' => $r['pricing_group'],
            'defaultDepartment' => $r['default_department'],
            'sortOrder' => (int) $r['sort_order'],
            'isActive' => (bool) (int) $r['is_active'],
            'serviceCount' => $serviceCount,
        ];
    }

    private function presentService(array $r, array $options): array
    {
        return [
            'id' => (int) $r['id'],
            'categoryId' => (int) $r['category_id'],
            'categorySlug' => $r['category_slug'] ?? '',
            'categoryNameVi' => $r['category_name_vi'] ?? '',
            'categoryNameEn' => $r['category_name_en'] ?? '',
            'pricingGroup' => $r['pricing_group'] ?? ((int) $r['is_free'] ? 'free' : 'paid'),
            'slug' => $r['slug'],
            'nameVi' => $r['name_vi'],
            'nameEn' => $r['name_en'],
            'shortDescVi' => $r['short_desc_vi'] ?? '',
            'shortDescEn' => $r['short_desc_en'] ?? '',
            'descriptionVi' => $r['description_vi'] ?? '',
            'descriptionEn' => $r['description_en'] ?? '',
            'imageUrl' => $r['image_url'] ?? '',
            'serviceType' => $r['service_type'],
            'departmentCode' => $r['department_code'],
            'price' => (int) $r['price'],
            'unitVi' => $r['unit_vi'] ?? '',
            'unitEn' => $r['unit_en'] ?? '',
            'isFree' => (bool) (int) $r['is_free'],
            'requiresSchedule' => (bool) (int) $r['requires_schedule'],
            'availableFrom' => $r['available_from'],
            'availableTo' => $r['available_to'],
            'slaMinutes' => (int) $r['sla_minutes'],
            'isFeatured' => (bool) (int) $r['is_featured'],
            'sortOrder' => (int) $r['sort_order'],
            'isActive' => (bool) (int) $r['is_active'],
            'options' => $options,
        ];
    }
}
