<?php

namespace App\Modules\Notification\Controllers;

use App\Core\BaseController;
use CodeIgniter\HTTP\ResponseInterface;

class NotificationConfigurationController extends BaseController
{
    public function index(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $rows = db_connect()->table('hotel_settings')
            ->where('hotel_id', $hotelId)
            ->like('setting_key', 'notif_', 'after')
            ->get()
            ->getResultArray();

        $config = [
            'emailEnabled' => false,
            'emailDriver' => (string) env('EMAIL_DRIVER', 'log'),
            'emailFrom' => (string) env('EMAIL_FROM_EMAIL', 'devnmarketvn@gmail.com'),
            'zaloEnabled' => false,
            'zaloOaId' => '',
            'soundAlertEnabled' => true,
            'lowRatingAlertEmail' => '',
        ];

        foreach ($rows as $r) {
            $k = substr((string) $r['setting_key'], 6);
            $decoded = json_decode((string) $r['setting_value'], true);
            $config[$k] = json_last_error() === JSON_ERROR_NONE ? $decoded : $r['setting_value'];
        }

        return $this->respondSuccess($config, 'Lấy cấu hình thông báo thành công.');
    }

    public function update(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $input = $this->getRequestPayload();
        $allowed = ['emailEnabled', 'emailDriver', 'emailFrom', 'zaloEnabled', 'zaloOaId', 'soundAlertEnabled', 'lowRatingAlertEmail'];
        $db = db_connect();
        $now = date('Y-m-d H:i:s');

        foreach ($allowed as $field) {
            if (!array_key_exists($field, $input)) {
                continue;
            }
            $key = 'notif_' . $field;
            $val = json_encode($input[$field], JSON_UNESCAPED_UNICODE);
            $exist = $db->table('hotel_settings')->where('hotel_id', $hotelId)->where('setting_key', $key)->get()->getRowArray();
            if ($exist) {
                $db->table('hotel_settings')->where('id', $exist['id'])->update(['setting_value' => $val, 'updated_at' => $now]);
            } else {
                $db->table('hotel_settings')->insert([
                    'hotel_id' => $hotelId,
                    'setting_key' => $key,
                    'setting_value' => $val,
                    'is_secret' => 0,
                    'updated_at' => $now,
                ]);
            }
        }

        return $this->index();
    }

    public function deliveries(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $page = max(1, (int) ($this->request->getGet('page') ?? 1));
        $pageSize = min(100, max(5, (int) ($this->request->getGet('page_size') ?? 15)));

        $db = db_connect();
        $builder = $db->table('notification_deliveries')->where('hotel_id', $hotelId);

        $channel = trim((string) ($this->request->getGet('channel') ?? ''));
        if ($channel !== '' && $channel !== 'all') {
            $builder->where('channel', $channel);
        }

        $total = $builder->countAllResults(false);
        $items = $builder->orderBy('id', 'DESC')->limit($pageSize, ($page - 1) * $pageSize)->get()->getResultArray();

        return $this->respondSuccess([
            'items' => $items,
            'total' => $total,
            'page' => $page,
            'pageSize' => $pageSize,
        ], 'Lấy lịch sử thông báo thành công.');
    }
}
