<?php

use App\Services\R2Service;

if (!function_exists('storage_upload')) {
    function storage_upload(string $binary, string $relativeKey, string $mimeType = 'image/jpeg'): string
    {
        $service = new R2Service();
        return $service->uploadOrLocal($binary, $relativeKey, $mimeType);
    }
}
