<?php

namespace App\Modules\Content\Services;

use App\Core\BaseService;
use App\Modules\Notification\Services\NotificationHub;
use App\Modules\Room\Services\RoomService;
use App\Modules\ServiceCatalog\Services\ServiceCatalogService;
use App\Modules\Tenant\Services\TenantService;
use App\Modules\Voucher\Services\VoucherService;

class ContentService extends BaseService
{
    public const ALLOWED_KINDS = ['site', 'hero_slide', 'compendium', 'gallery', 'policy', 'contact_inquiry'];

    public function publicBootstrap(string $hotelSlug = 'hotelix'): array
    {
        $tenantService = new TenantService($this->db);
        $hotel = $tenantService->resolveHotelBySlug($hotelSlug);
        if (!$hotel) {
            throw new \RuntimeException('Không tìm thấy khách sạn.');
        }

        $hotelId = $hotel['id'];
        $settings = $tenantService->getSettingsMap($hotelId, false);
        $roomTypes = (new RoomService($this->db))->getRoomTypes($hotelId, true);
        $catalogService = new ServiceCatalogService($this->db);
        $categories = $catalogService->listCategories($hotelId, true);
        $featuredDining = $catalogService->listServices($hotelId, ['category' => 'fnb', 'featured' => 1], true)['items'];
        $allServices = $catalogService->listServices($hotelId, [], true)['items'];
        $vouchers = (new VoucherService($this->db))->listActive($hotelId, 'all');

        $heroSlides = $this->listByKind($hotelId, 'hero_slide', true)['items'];
        $compendium = $this->listByKind($hotelId, 'compendium', true)['items'];
        $siteItems = $this->listByKind($hotelId, 'site', true)['items'];

        $demoRoom = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('room_number', '305')
            ->get()
            ->getRowArray();

        $lobbyRoom = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('room_number', 'LOBBY')
            ->get()
            ->getRowArray();

        $restaurantRoom = $this->db->table('hotel_rooms')
            ->where('hotel_id', $hotelId)
            ->where('room_number', 'RESTAURANT')
            ->get()
            ->getRowArray();

        $tableService = new \App\Modules\Room\Services\RestaurantTableService($this->db);
        $tableSummary = $tableService->getPublicSummary($hotelId);
        $tableRows = $this->db->table('restaurant_tables')
            ->where('hotel_id', $hotelId)
            ->where('is_active', 1)
            ->orderBy('sort_order', 'ASC')
            ->get()
            ->getResultArray();

        return [
            'hotel' => $hotel,
            'siteProfile' => $siteItems[0]['data'] ?? [],
            'utilities' => [
                'wifiSsid' => $settings['wifi_ssid'] ?? '',
                'wifiPassword' => $settings['wifi_password'] ?? '',
                'breakfastHours' => $settings['breakfast_hours'] ?? '06:30 - 09:30',
                'checkInTime' => $settings['checkin_time'] ?? '14:00',
                'checkOutTime' => $settings['checkout_time'] ?? '12:00',
                'hotlineZalo' => $settings['hotline_zalo'] ?? ($hotel['phone'] ?? ''),
                'requireRoomPin' => (bool) ($settings['require_room_pin'] ?? true),
                'depositPercent' => (int) ($settings['deposit_percent'] ?? 30),
                'demoPaymentEnabled' => filter_var($settings['demo_payment_enabled'] ?? 'true', FILTER_VALIDATE_BOOLEAN),
                'autoCheckinEnabled' => filter_var($settings['auto_checkin_enabled'] ?? 'true', FILTER_VALIDATE_BOOLEAN),
            ],
            'heroSlides' => $heroSlides,
            'roomTypes' => $roomTypes,
            'categories' => $categories,
            'featuredDining' => $featuredDining,
            'services' => $allServices,
            'compendium' => $compendium,
            'vouchers' => $vouchers,
            'demoRoom' => $demoRoom ? [
                'roomNumber' => $demoRoom['room_number'],
                'qrToken' => $demoRoom['qr_token'],
                'qrPath' => "/h/{$hotel['slug']}/q/{$demoRoom['qr_token']}",
            ] : null,
            'lobbyQr' => $lobbyRoom ? [
                'roomNumber' => $lobbyRoom['room_number'],
                'displayNameVi' => $lobbyRoom['display_name_vi'],
                'displayNameEn' => $lobbyRoom['display_name_en'],
                'qrToken' => $lobbyRoom['qr_token'],
                'qrPath' => "/h/{$hotel['slug']}/q/{$lobbyRoom['qr_token']}",
            ] : null,
            'restaurantQr' => $restaurantRoom ? [
                'roomNumber' => $restaurantRoom['room_number'],
                'displayNameVi' => $restaurantRoom['display_name_vi'],
                'displayNameEn' => $restaurantRoom['display_name_en'],
                'qrToken' => $restaurantRoom['qr_token'],
                'qrPath' => "/h/{$hotel['slug']}/q/{$restaurantRoom['qr_token']}",
            ] : null,
            'tableSummary' => $tableSummary,
            'restaurantTables' => array_map(static fn (array $tb) => [
                'id' => (int) $tb['id'],
                'roomNumber' => $tb['table_code'],
                'tableCode' => $tb['table_code'],
                'displayNameVi' => $tb['display_name_vi'],
                'displayNameEn' => $tb['display_name_en'],
                'tableGroup' => $tb['table_group'],
                'capacity' => (int) $tb['capacity'],
                'tableStatus' => $tb['table_status'],
                'qrToken' => $tb['qr_token'],
                'qrPath' => "/h/{$hotel['slug']}/q/{$tb['qr_token']}",
            ], $tableRows),
        ];
    }

    public function listByKind(int $hotelId, string $kind, bool $publicOnly = false, array $filters = []): array
    {
        if (!in_array($kind, self::ALLOWED_KINDS, true)) {
            throw new \InvalidArgumentException('Loại nội dung không hợp lệ.');
        }

        $builder = $this->db->table('hotel_contents')
            ->where('hotel_id', $hotelId)
            ->where('kind', $kind)
            ->where('deleted_at', null);

        if ($publicOnly) {
            $builder->where('status', 'published');
        } elseif (!empty($filters['status']) && $filters['status'] !== 'all') {
            $statusFilter = (string) $filters['status'];
            if ($kind === 'contact_inquiry') {
                if ($statusFilter === 'replied') {
                    $statusFilter = 'archived';
                } elseif ($statusFilter === 'new') {
                    $statusFilter = 'published';
                }
            }
            $builder->where('status', $statusFilter);
        }

        if (!empty($filters['q'])) {
            $q = trim((string) $filters['q']);
            $builder->groupStart()
                ->like('title_vi', $q)
                ->orLike('title_en', $q)
                ->orLike('slug', $q)
                ->groupEnd();
        }

        $total = $builder->countAllResults(false);
        $page = max(1, (int) ($filters['page'] ?? 1));
        $pageSize = $publicOnly ? 100 : min(100, max(5, (int) ($filters['page_size'] ?? 15)));

        $rows = $builder
            ->orderBy('sort_order', 'ASC')
            ->orderBy('id', 'DESC')
            ->limit($pageSize, ($page - 1) * $pageSize)
            ->get()
            ->getResultArray();

        return [
            'items' => array_map([$this, 'present'], $rows),
            'total' => $total,
            'page' => $page,
            'pageSize' => $pageSize,
        ];
    }

    public function saveContent(int $hotelId, string $kind, ?int $id, array $input, int $actorId): array
    {
        if (!in_array($kind, self::ALLOWED_KINDS, true)) {
            throw new \InvalidArgumentException('Loại nội dung không hợp lệ.');
        }

        $titleVi = trim((string) ($input['titleVi'] ?? $input['title_vi'] ?? $input['title'] ?? ''));
        $titleEn = trim((string) ($input['titleEn'] ?? $input['title_en'] ?? $titleVi));
        $slug = trim((string) ($input['slug'] ?? ''));
        $rawStatus = trim((string) ($input['status'] ?? ''));
        $sortOrder = max(0, (int) ($input['sortOrder'] ?? $input['sort_order'] ?? 0));
        $data = is_array($input['data'] ?? null) ? $input['data'] : [];

        if ($kind === 'contact_inquiry') {
            if (in_array($rawStatus, ['replied', 'resolved', 'archived'], true)) {
                $status = 'archived';
                $data['handled'] = true;
            } else {
                $status = 'published';
                $data['handled'] = !empty($data['handled']);
            }
        } else {
            $status = in_array($rawStatus, ['draft', 'published', 'archived'], true) ? $rawStatus : 'published';
        }

        if ($titleVi === '') {
            throw new \InvalidArgumentException('Vui lòng nhập tiêu đề nội dung.');
        }
        if ($slug === '') {
            $slug = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $titleVi) ?: $titleVi), '-'));
            if ($slug === '') {
                $slug = $kind . '-' . time();
            }
        }

        $now = date('Y-m-d H:i:s');
        $payload = [
            'hotel_id' => $hotelId,
            'kind' => $kind,
            'slug' => $slug,
            'title_vi' => $titleVi,
            'title_en' => $titleEn,
            'status' => $status,
            'sort_order' => $sortOrder,
            'data' => json_encode($data, JSON_UNESCAPED_UNICODE),
            'updated_by' => $actorId,
            'updated_at' => $now,
        ];

        if ($id) {
            $exist = $this->db->table('hotel_contents')
                ->where('hotel_id', $hotelId)
                ->where('kind', $kind)
                ->where('id', $id)
                ->where('deleted_at', null)
                ->get()
                ->getRowArray();
            if (!$exist) {
                throw new \RuntimeException('Không tìm thấy nội dung.');
            }
            $payload['version'] = (int) $exist['version'] + 1;
            $this->db->table('hotel_contents')->where('id', $id)->update($payload);
        } else {
            $dup = $this->db->table('hotel_contents')
                ->where('hotel_id', $hotelId)
                ->where('kind', $kind)
                ->where('slug', $slug)
                ->countAllResults();
            if ($dup > 0) {
                $payload['slug'] = $slug . '-' . random_int(10, 99);
            }
            $payload['version'] = 1;
            $payload['created_at'] = $now;
            $this->db->table('hotel_contents')->insert($payload);
            $id = (int) $this->db->insertID();
        }

        $fresh = $this->db->table('hotel_contents')->where('id', $id)->get()->getRowArray();
        return $this->present($fresh);
    }

    public function deleteContent(int $hotelId, string $kind, int $id): void
    {
        if ($kind === 'site') {
            throw new \InvalidArgumentException('Không thể xóa cấu hình chính của khách sạn.');
        }
        $exist = $this->db->table('hotel_contents')
            ->where('hotel_id', $hotelId)
            ->where('kind', $kind)
            ->where('id', $id)
            ->where('deleted_at', null)
            ->get()
            ->getRowArray();
        if (!$exist) {
            throw new \RuntimeException('Không tìm thấy nội dung.');
        }
        $this->db->table('hotel_contents')->where('id', $id)->update(['deleted_at' => date('Y-m-d H:i:s')]);
    }

    public function submitContact(string $hotelSlug, array $input): array
    {
        $hotel = (new TenantService($this->db))->resolveHotelBySlug($hotelSlug);
        if (!$hotel) {
            throw new \RuntimeException('Không tìm thấy khách sạn.');
        }

        $name = trim((string) ($input['fullName'] ?? $input['name'] ?? ''));
        $phone = trim((string) ($input['phone'] ?? ''));
        $email = trim((string) ($input['email'] ?? ''));
        $message = trim((string) ($input['message'] ?? ''));

        if ($name === '' || ($phone === '' && $email === '') || $message === '') {
            throw new \InvalidArgumentException('Vui lòng nhập họ tên, số điện thoại/email và nội dung liên hệ.');
        }

        $saved = $this->saveContent($hotel['id'], 'contact_inquiry', null, [
            'titleVi' => "Liên hệ từ {$name}",
            'titleEn' => "Inquiry from {$name}",
            'slug' => 'contact-' . date('YmdHis') . '-' . random_int(10, 99),
            'status' => 'published',
            'data' => [
                'fullName' => $name,
                'phone' => $phone,
                'email' => $email,
                'message' => $message,
                'handled' => false,
            ],
        ], 0);

        NotificationHub::send($hotel['id'], 'contact_inquiry_created', [], $saved, ['websocket']);
        return $saved;
    }

    private function present(array $r): array
    {
        $decoded = json_decode((string) $r['data'], true) ?? [];
        $status = $r['status'];
        if ($r['kind'] === 'contact_inquiry') {
            $status = (!empty($decoded['handled']) || $r['status'] === 'archived') ? 'replied' : 'new';
        }
        return [
            'id' => (int) $r['id'],
            'kind' => $r['kind'],
            'slug' => $r['slug'],
            'titleVi' => $r['title_vi'],
            'titleEn' => $r['title_en'] ?? $r['title_vi'],
            'status' => $status,
            'sortOrder' => (int) $r['sort_order'],
            'version' => (int) $r['version'],
            'data' => $decoded,
            'createdAt' => $r['created_at'],
            'updatedAt' => $r['updated_at'],
        ];
    }
}
