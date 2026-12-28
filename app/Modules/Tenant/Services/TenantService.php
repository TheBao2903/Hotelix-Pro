<?php

namespace App\Modules\Tenant\Services;

use App\Core\BaseService;

class TenantService extends BaseService
{
    public function getHotelById(int $hotelId): ?array
    {
        $row = $this->db->table('hotels')->where('id', $hotelId)->get()->getRowArray();
        return $row ? $this->presentHotel($row) : null;
    }

    public function resolveHotelBySlug(string $slug = 'hotelix'): ?array
    {
        $clean = trim($slug) !== '' ? trim($slug) : 'hotelix';
        $row = $this->db->table('hotels')
            ->where('slug', $clean)
            ->where('status', 'active')
            ->get()
            ->getRowArray();
        return $row ? $this->presentHotel($row) : null;
    }

    public function getSettingsMap(int $hotelId, bool $includeSecrets = false): array
    {
        $builder = $this->db->table('hotel_settings')->where('hotel_id', $hotelId);
        if (!$includeSecrets) {
            $builder->where('is_secret', 0);
        }
        $rows = $builder->get()->getResultArray();
        $map = [];
        foreach ($rows as $row) {
            $map[$row['setting_key']] = $this->castSettingValue((string) $row['setting_key'], $row['setting_value']);
        }
        return $map;
    }

    public function getSetting(int $hotelId, string $key, mixed $default = null): mixed
    {
        $row = $this->db->table('hotel_settings')
            ->where('hotel_id', $hotelId)
            ->where('setting_key', $key)
            ->get()
            ->getRowArray();
        if (!$row) {
            return $default;
        }
        return $this->castSettingValue($key, $row['setting_value']);
    }

    public function getBankConfig(int $hotelId): array
    {
        $settings = $this->getSettingsMap($hotelId, true);
        return [
            'bank_code' => (string) ($settings['sepay_bank_code'] ?? env('SEPAY_BANK_CODE', 'MB')),
            'account_no' => (string) ($settings['sepay_account_no'] ?? env('SEPAY_ACCOUNT_NO', '')),
            'account_name' => (string) ($settings['sepay_account_name'] ?? env('SEPAY_ACCOUNT_NAME', 'HOTELIX DA LAT')),
            'prefix' => (string) ($settings['sepay_prefix'] ?? env('SEPAY_PREFIX', 'HTX')),
            'api_key' => (string) ($settings['sepay_api_key'] ?? env('SEPAY_API_KEY', '')),
        ];
    }

    public function updateHotelAndSettings(int $hotelId, array $input): array
    {
        return $this->transaction(function () use ($hotelId, $input) {
            $hotelFields = [
                'name' => 'name',
                'starRating' => 'star_rating',
                'taglineVi' => 'tagline_vi',
                'taglineEn' => 'tagline_en',
                'addressVi' => 'address_vi',
                'addressEn' => 'address_en',
                'phone' => 'phone',
                'email' => 'email',
                'logoUrl' => 'logo_url',
            ];

            $hotelUpdate = [];
            foreach ($hotelFields as $inKey => $dbCol) {
                if (array_key_exists($inKey, $input)) {
                    $hotelUpdate[$dbCol] = $inKey === 'starRating' ? max(1, min(5, (int) $input[$inKey])) : trim((string) $input[$inKey]);
                } elseif (array_key_exists($dbCol, $input)) {
                    $hotelUpdate[$dbCol] = $dbCol === 'star_rating' ? max(1, min(5, (int) $input[$dbCol])) : trim((string) $input[$dbCol]);
                }
            }

            if (!empty($hotelUpdate)) {
                $hotelUpdate['updated_at'] = date('Y-m-d H:i:s');
                $this->db->table('hotels')->where('id', $hotelId)->update($hotelUpdate);
            }

            $allowedSettings = [
                'require_room_pin' => 0,
                'wifi_ssid' => 0,
                'wifi_password' => 0,
                'breakfast_hours' => 0,
                'checkin_time' => 0,
                'checkout_time' => 0,
                'hotline_zalo' => 0,
                'default_sla_minutes' => 0,
                'deposit_percent' => 0,
                'sepay_bank_code' => 0,
                'sepay_account_no' => 0,
                'sepay_account_name' => 0,
                'sepay_prefix' => 0,
                'sepay_api_key' => 1,
                'enable_spa_department' => 0,
            ];

            $settingsInput = is_array($input['settings'] ?? null) ? $input['settings'] : $input;
            $now = date('Y-m-d H:i:s');

            foreach ($allowedSettings as $key => $isSecret) {
                if (!array_key_exists($key, $settingsInput)) {
                    continue;
                }
                $rawVal = $settingsInput[$key];
                if (is_bool($rawVal)) {
                    $val = $rawVal ? 'true' : 'false';
                } else {
                    $val = trim((string) $rawVal);
                }

                $exists = $this->db->table('hotel_settings')
                    ->where('hotel_id', $hotelId)
                    ->where('setting_key', $key)
                    ->get()
                    ->getRowArray();

                if ($exists) {
                    $this->db->table('hotel_settings')
                        ->where('id', $exists['id'])
                        ->update(['setting_value' => $val, 'is_secret' => $isSecret, 'updated_at' => $now]);
                } else {
                    $this->db->table('hotel_settings')->insert([
                        'hotel_id' => $hotelId,
                        'setting_key' => $key,
                        'setting_value' => $val,
                        'is_secret' => $isSecret,
                        'updated_at' => $now,
                    ]);
                }
            }

            return [
                'hotel' => $this->getHotelById($hotelId),
                'settings' => $this->getSettingsMap($hotelId, false),
            ];
        });
    }

    private function castSettingValue(string $key, ?string $value): mixed
    {
        if (in_array($key, ['require_room_pin', 'enable_spa_department'], true)) {
            return in_array(strtolower((string) $value), ['1', 'true', 'yes'], true);
        }
        if (in_array($key, ['default_sla_minutes', 'deposit_percent'], true)) {
            return (int) $value;
        }
        return (string) ($value ?? '');
    }

    private function presentHotel(array $row): array
    {
        $flags = [];
        if (!empty($row['feature_flags'])) {
            $decoded = json_decode((string) $row['feature_flags'], true);
            if (is_array($decoded)) {
                $flags = $decoded;
            }
        }
        return [
            'id' => (int) $row['id'],
            'slug' => $row['slug'],
            'name' => $row['name'],
            'starRating' => (int) $row['star_rating'],
            'taglineVi' => $row['tagline_vi'] ?? '',
            'taglineEn' => $row['tagline_en'] ?? '',
            'addressVi' => $row['address_vi'] ?? '',
            'addressEn' => $row['address_en'] ?? '',
            'phone' => $row['phone'] ?? '',
            'email' => $row['email'] ?? '',
            'logoUrl' => $row['logo_url'] ?? '',
            'planCode' => $row['plan_code'],
            'featureFlags' => $flags,
            'timezone' => $row['timezone'],
            'status' => $row['status'],
        ];
    }
}
