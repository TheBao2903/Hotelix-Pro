<?php

namespace App\Modules\Notification\Services;

use App\Libraries\WebSocketBroadcaster;

class NotificationHub
{
    public static function send(int $hotelId, string $event, array $recipients, array $payload, array $channels = ['websocket']): void
    {
        $queueService = new DatabaseQueueService();

        if (in_array('websocket', $channels, true)) {
            $channelName = (string) ($payload['channel'] ?? "private-hotel-{$hotelId}-ops");
            $data = $payload['data'] ?? $payload;
            try {
                $ok = (new WebSocketBroadcaster())->trigger($channelName, $event, $data);
                if ($ok) {
                    $queueService->logDelivery($hotelId, $event, 'websocket', $channelName, 'sent');
                }
            } catch (\Throwable $e) {
                log_message('warning', "[NotificationHub] WebSocket failed ({$event}): " . $e->getMessage());
            }
        }

        $heavyChannels = array_values(array_diff($channels, ['websocket']));
        if (!empty($heavyChannels)) {
            try {
                $queueService->push($hotelId, 'notifications', [
                    'event' => $event,
                    'recipients' => $recipients,
                    'payload' => $payload,
                    'channels' => $heavyChannels,
                    'created_at' => time(),
                ]);
            } catch (\Throwable $e) {
                log_message('error', '[NotificationHub] Queue push failed: ' . $e->getMessage());
            }
        }
    }
}
