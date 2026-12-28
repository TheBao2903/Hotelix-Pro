<?php

namespace App\Modules\Notification\Controllers;

use App\Core\BaseController;
use App\Libraries\WebSocketBroadcaster;
use CodeIgniter\HTTP\ResponseInterface;

class BroadcastingAuthController extends BaseController
{
    public function authenticate(): ResponseInterface
    {
        $user = $this->getCurrentUser();
        if (!$user) {
            return $this->respondError('Không có quyền kết nối kênh realtime.', 401);
        }

        $input = $this->getRequestPayload();
        $channelName = trim((string) ($input['channel_name'] ?? ''));
        $socketId = trim((string) ($input['socket_id'] ?? ''));

        if ($channelName === '' || $socketId === '') {
            return $this->respondError('Thiếu channel_name hoặc socket_id.', 422);
        }

        $hotelId = $this->getCurrentHotelId();
        $expectedPrefix = "private-hotel-{$hotelId}-";
        if ($user['role'] !== 'super_admin' && !str_starts_with($channelName, $expectedPrefix)) {
            return $this->respondError('Không có quyền truy cập kênh của khách sạn khác.', 403);
        }

        try {
            $auth = (new WebSocketBroadcaster())->authorizeChannel($channelName, $socketId);
            return response()->setContentType('application/json')->setBody($auth)->setStatusCode(200);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 503);
        }
    }
}
