<?php

namespace App\Modules\Notification\Services;

use App\Core\BaseService;

class DatabaseQueueService extends BaseService
{
    public function push(int $hotelId, string $queue, array $payload, int $delaySeconds = 0): int
    {
        $availableAt = gmdate('Y-m-d H:i:s', time() + max(0, $delaySeconds));
        $this->db->table('notifications_queue')->insert([
            'hotel_id' => $hotelId,
            'queue' => $queue,
            'payload' => json_encode($payload, JSON_UNESCAPED_UNICODE),
            'attempts' => 0,
            'available_at' => $availableAt,
            'created_at' => gmdate('Y-m-d H:i:s'),
        ]);
        return (int) $this->db->insertID();
    }

    public function logDelivery(int $hotelId, string $event, string $channel, string $recipient, string $status = 'sent', ?string $error = null): void
    {
        try {
            $this->db->table('notification_deliveries')->insert([
                'hotel_id' => $hotelId,
                'event' => $event,
                'channel' => $channel,
                'recipient' => mb_substr($recipient, 0, 200),
                'status' => $status,
                'error_message' => $error ? mb_substr($error, 0, 500) : null,
                'sent_at' => date('Y-m-d H:i:s'),
            ]);
        } catch (\Throwable $e) {
            log_message('warning', '[DatabaseQueueService::logDelivery] ' . $e->getMessage());
        }
    }
}
