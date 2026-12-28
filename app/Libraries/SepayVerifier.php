<?php

namespace App\Libraries;

class SepayVerifier
{
    public static function verifyWebhook(string $apiKeyFromHeader, ?string $expectedKey = null): bool
    {
        $expectedKey ??= env('SEPAY_API_KEY');
        if (empty($expectedKey)) {
            return false;
        }
        return hash_equals((string) $expectedKey, trim($apiKeyFromHeader));
    }

    public static function isIncomingTransfer(array $payload): bool
    {
        $transferType = strtolower((string) ($payload['transferType'] ?? $payload['transfer_type'] ?? ''));
        return $transferType === 'in';
    }
}
