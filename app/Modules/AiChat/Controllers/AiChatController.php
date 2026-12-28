<?php

namespace App\Modules\AiChat\Controllers;

use App\Core\BaseController;
use App\Modules\AiChat\Services\HotelConciergeAiService;
use CodeIgniter\HTTP\ResponseInterface;

class AiChatController extends BaseController
{
    public function ask(): ResponseInterface
    {
        $body = $this->getRequestPayload();
        $message = trim((string) ($body['message'] ?? ''));
        $history = is_array($body['history'] ?? null) ? $body['history'] : [];
        $lang = (($body['lang'] ?? 'vi') === 'en') ? 'en' : 'vi';
        $hotelSlug = trim((string) ($body['hotelSlug'] ?? 'hotelix'));

        if ($message === '') {
            return $this->respondError('Vui lòng nhập câu hỏi.', 422);
        }
        if (mb_strlen($message) > 600) {
            return $this->respondError('Câu hỏi tối đa 600 ký tự.', 422);
        }

        try {
            $result = (new HotelConciergeAiService())->ask($hotelSlug, $message, $history, $lang);
            return $this->respondSuccess($result, 'Phản hồi trợ lý thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }
}
