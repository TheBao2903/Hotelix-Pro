<?php

namespace App\Libraries;

use Pusher\Pusher;

class WebSocketBroadcaster
{
    protected ?Pusher $pusher = null;

    public function __construct()
    {
        $appId = (string) env('PUSHER_APP_ID', '');
        $appKey = (string) env('PUSHER_APP_KEY', '');
        $appSecret = (string) env('PUSHER_APP_SECRET', '');
        if ($appId === '' || $appKey === '' || $appSecret === '') {
            return;
        }

        $host = (string) env('PUSHER_HOST', '127.0.0.1');
        $port = (int) env('PUSHER_PORT', 6001);
        $scheme = (string) env('PUSHER_SCHEME', 'http');

        try {
            $this->pusher = new Pusher($appKey, $appSecret, $appId, [
                'host' => $host,
                'port' => $port,
                'scheme' => $scheme,
                'useTLS' => $scheme === 'https',
                'encrypted' => $scheme === 'https',
                'timeout' => 2,
            ]);
        } catch (\Throwable $e) {
            log_message('warning', '[WebSocketBroadcaster] Init failed: ' . $e->getMessage());
        }
    }

    public function trigger(string $channel, string $event, array $data): bool
    {
        if (!$this->pusher) {
            return false;
        }

        try {
            $this->pusher->trigger($channel, $event, $data);
            return true;
        } catch (\Throwable $e) {
            log_message('warning', "[WebSocketBroadcaster] Broadcast to {$channel}:{$event} failed: " . $e->getMessage());
            return false;
        }
    }

    public function authorizeChannel(string $channelName, string $socketId, ?string $customData = null): string
    {
        if (!$this->pusher) {
            throw new \RuntimeException('Pusher client not initialized.');
        }

        return $this->pusher->authorizeChannel($channelName, $socketId, $customData);
    }
}
