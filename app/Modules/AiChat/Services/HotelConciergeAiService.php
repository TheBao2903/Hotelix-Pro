<?php

namespace App\Modules\AiChat\Services;

use App\Core\BaseService;
use App\Modules\Room\Services\RoomService;
use App\Modules\ServiceCatalog\Services\ServiceCatalogService;
use App\Modules\Tenant\Services\TenantService;
use App\Modules\Voucher\Services\VoucherService;

class HotelConciergeAiService extends BaseService
{
    public function ask(string $hotelSlug, string $message, array $history = [], string $lang = 'vi'): array
    {
        $tenantService = new TenantService($this->db);
        $hotel = $tenantService->resolveHotelBySlug($hotelSlug);
        if (!$hotel) {
            throw new \RuntimeException('Không tìm thấy khách sạn.');
        }

        $hotelId = $hotel['id'];
        $settings = $tenantService->getSettingsMap($hotelId, false);
        $roomTypes = (new RoomService($this->db))->getRoomTypes($hotelId, true);
        $services = (new ServiceCatalogService($this->db))->listServices($hotelId, [], true)['items'];
        $vouchers = (new VoucherService($this->db))->listActive($hotelId, 'all');

        $apiKey = trim((string) env('GEMINI_API_KEY', ''));
        if ($apiKey !== '') {
            $geminiReply = $this->callGemini($apiKey, $hotel, $settings, $roomTypes, $services, $vouchers, $message, $history, $lang);
            if ($geminiReply !== null) {
                return ['reply' => $geminiReply, 'source' => 'gemini'];
            }
        }

        return [
            'reply' => $this->fallbackReply($hotel, $settings, $roomTypes, $services, $vouchers, $message, $lang),
            'source' => 'concierge_db',
        ];
    }

    private function callGemini(
        string $apiKey,
        array $hotel,
        array $settings,
        array $roomTypes,
        array $services,
        array $vouchers,
        string $message,
        array $history,
        string $lang
    ): ?string {
        $model = trim((string) env('GEMINI_MODEL', 'gemini-2.5-flash'));
        $roomLines = array_map(static fn ($r) => "- {$r['nameVi']} ({$r['areaSqm']}m2, {$r['maxGuests']} pax): " . number_format($r['basePrice'], 0, ',', '.') . ' VND/night', $roomTypes);
        $svcLines = array_map(static fn ($s) => "- {$s['nameVi']} / {$s['nameEn']}: " . ($s['isFree'] ? 'Free' : number_format($s['price'], 0, ',', '.') . ' VND'), $services);
        $voucherLines = array_map(static fn ($v) => "- {$v['code']}: {$v['titleVi']}", $vouchers);

        $systemPrompt = "You are the warm, concise boutique hotel concierge of {$hotel['name']} ({$hotel['addressVi']}, Hotline: {$hotel['phone']}).\n"
            . "Reply strictly in " . ($lang === 'en' ? 'English' : 'Vietnamese') . " under 120 words.\n"
            . "Wi-Fi: {$settings['wifi_ssid']} / Password: {$settings['wifi_password']}. Breakfast: {$settings['breakfast_hours']}. Check-in: {$settings['checkin_time']}, Check-out: {$settings['checkout_time']}.\n"
            . "Room Types:\n" . implode("\n", $roomLines) . "\n"
            . "In-Room QR Services:\n" . implode("\n", $svcLines) . "\n"
            . "Active Vouchers:\n" . implode("\n", $voucherLines);

        $contents = [];
        foreach (array_slice($history, -6) as $turn) {
            $role = (($turn['role'] ?? 'user') === 'assistant' || ($turn['role'] ?? '') === 'model') ? 'model' : 'user';
            $text = trim((string) ($turn['content'] ?? $turn['text'] ?? ''));
            if ($text !== '') {
                $contents[] = ['role' => $role, 'parts' => [['text' => $text]]];
            }
        }
        $contents[] = ['role' => 'user', 'parts' => [['text' => $message]]];

        $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key=" . urlencode($apiKey);
        $payload = json_encode([
            'systemInstruction' => ['parts' => [['text' => $systemPrompt]]],
            'contents' => $contents,
            'generationConfig' => ['temperature' => 0.4, 'maxOutputTokens' => 350],
        ], JSON_UNESCAPED_UNICODE);

        $ch = curl_init($endpoint);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 12);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        $raw = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($code >= 200 && $code < 300 && is_string($raw)) {
            $decoded = json_decode($raw, true);
            $text = trim((string) ($decoded['candidates'][0]['content']['parts'][0]['text'] ?? ''));
            if ($text !== '') {
                return $text;
            }
        }

        return null;
    }

    private function fallbackReply(
        array $hotel,
        array $settings,
        array $roomTypes,
        array $services,
        array $vouchers,
        string $message,
        string $lang
    ): string {
        $q = mb_strtolower($message, 'UTF-8');
        $isEn = $lang === 'en';

        if (str_contains($q, 'wifi') || str_contains($q, 'wi-fi') || str_contains($q, 'mạng') || str_contains($q, 'internet')) {
            $ssid = $settings['wifi_ssid'] ?? 'Hotelix_DaLat_5G';
            $pass = $settings['wifi_password'] ?? 'hotelix2026';
            return $isEn
                ? "Complimentary high-speed Wi-Fi at {$hotel['name']}: Network '{$ssid}', Password '{$pass}'."
                : "Wi-Fi miễn phí tại {$hotel['name']}: Tên mạng '{$ssid}' · Mật khẩu '{$pass}'. Quý khách có thể sao chép 1 chạm tại Cổng QR Phòng.";
        }

        if (str_contains($q, 'sáng') || str_contains($q, 'breakfast') || str_contains($q, 'check-in') || str_contains($q, 'check-out') || str_contains($q, 'giờ')) {
            $bf = $settings['breakfast_hours'] ?? '06:30 - 09:30';
            $ci = $settings['checkin_time'] ?? '14:00';
            $co = $settings['checkout_time'] ?? '12:00';
            return $isEn
                ? "Breakfast is served {$bf} at Floor 1 Restaurant. Check-in starts at {$ci} and Check-out is before {$co}."
                : "Bữa sáng phục vụ từ {$bf} tại Nhà hàng Tầng 1 (hoặc gọi lên phòng qua QR). Giờ nhận phòng từ {$ci} và trả phòng trước {$co}.";
        }

        if (str_contains($q, 'xe') || str_contains($q, 'sân bay') || str_contains($q, 'airport') || str_contains($q, 'motorbike') || str_contains($q, 'scooter')) {
            return $isEn
                ? "We offer Lien Khuong Airport private sedan transfer (320,000 VND/trip) and daily scooter rental (150,000 VND/day with 2 helmets). Book directly in the Room QR Service portal."
                : "Hotelix Đà Lạt có xe riêng đưa đón sân bay Liên Khương (320.000đ/chuyến) và thuê xe máy tay ga giao tận sảnh (150.000đ/ngày kèm 2 mũ bảo hiểm). Quý khách đặt lịch ngay tại mục Xe & Thuê xe trên Cổng QR Phòng.";
        }

        if (str_contains($q, 'spa') || str_contains($q, 'tour') || str_contains($q, 'mây') || str_contains($q, 'massage')) {
            return $isEn
                ? "Our guests love Da Lat Herbal Massage & Steam (380,000 VND/60m) and Cau Dat Cloud Hunting Tour (450,000 VND/guest). Select your preferred time slot in our QR Service menu."
                : "Quý khách có thể đặt lịch Massage & Xông hơi thảo mộc Đà Lạt (380.000đ/60p) hoặc Tour săn mây Cầu Đất khởi hành 04:30 (450.000đ/khách) trực tiếp trong mục Spa & Tour Đà Lạt.";
        }

        if (str_contains($q, 'ăn') || str_contains($q, 'món') || str_contains($q, 'lẩu') || str_contains($q, 'trà') || str_contains($q, 'cà phê') || str_contains($q, 'food') || str_contains($q, 'menu')) {
            return $isEn
                ? "Signature in-room dining includes Da Lat Basil Chicken Hotpot (320,000 VND), European Breakfast (125,000 VND), Artichoke Honey Tea Set (95,000 VND), and Cau Dat Filter Coffee (55,000 VND)."
                : "Các món được yêu thích nhất tại Hotelix Đà Lạt gồm: Lẩu gà lá é (320.000đ), Bữa sáng kiểu Âu (125.000đ), Trà Atisô mật ong & Bánh ngọt (95.000đ) và Cà phê Cầu Đất phin gỗ (55.000đ).";
        }

        if (str_contains($q, 'giặt') || str_contains($q, 'laundry')) {
            return $isEn
                ? "Same-day wash & dry is 45,000 VND/kg and steam ironing is 35,000 VND/item, picked up and delivered straight to your room."
                : "Dịch vụ giặt sấy nhanh trong ngày giá 45.000đ/kg và ủi hơi nước 35.000đ/chiếc, Buồng phòng nhận và trả tận phòng.";
        }

        if (str_contains($q, 'voucher') || str_contains($q, 'giảm') || str_contains($q, 'ưu đãi') || str_contains($q, 'promo')) {
            $codes = implode(', ', array_map(static fn ($v) => "{$v['code']} ({$v['titleVi']})", $vouchers));
            return $isEn
                ? "Active offers at {$hotel['name']}: {$codes}."
                : "Các mã ưu đãi đang áp dụng tại {$hotel['name']}: {$codes}.";
        }

        if (str_contains($q, 'phòng') || str_contains($q, 'room') || str_contains($q, 'giá') || str_contains($q, 'price')) {
            $list = implode(' · ', array_map(static fn ($r) => "{$r['nameVi']} (" . number_format($r['basePrice'], 0, ',', '.') . 'đ)', $roomTypes));
            return $isEn
                ? "{$hotel['name']} offers 4 boutique room categories: {$list}."
                : "{$hotel['name']} có 4 hạng phòng Châu Âu (20 phòng): {$list}. Quý khách có thể xem phòng trống ngay tại mục Đặt phòng.";
        }

        return $isEn
            ? "Welcome to {$hotel['name']}! Ask me about Wi-Fi, breakfast hours, room types, in-room dining, airport transfer, Da Lat tours, or scan your room QR code for instant service. Hotline: {$hotel['phone']}."
            : "Xin chào quý khách đến với {$hotel['name']}! Tôi có thể hỗ trợ thông tin Wi-Fi, bữa sáng, hạng phòng, thực đơn tại phòng, thuê xe, tour săn mây Đà Lạt hoặc ưu đãi đang áp dụng. Hotline Lễ tân 24/7: {$hotel['phone']}.";
    }
}
