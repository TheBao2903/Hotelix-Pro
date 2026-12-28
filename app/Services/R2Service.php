<?php

namespace App\Services;

class R2Service
{
    private string $accountId;
    private string $accessKey;
    private string $secretKey;
    private string $bucket;
    private string $publicUrl;

    public function __construct()
    {
        $this->accountId = (string) env('R2_ACCOUNT_ID', '');
        $this->accessKey = (string) env('R2_ACCESS_KEY_ID', '');
        $this->secretKey = (string) env('R2_SECRET_ACCESS_KEY', '');
        $this->bucket = (string) env('R2_BUCKET_NAME', '');
        $this->publicUrl = rtrim((string) env('R2_PUBLIC_URL', ''), '/');
    }

    public function isConfigured(): bool
    {
        return $this->accountId !== ''
            && $this->accessKey !== ''
            && $this->secretKey !== ''
            && $this->bucket !== ''
            && $this->publicUrl !== '';
    }

    public function uploadOrLocal(string $fileContent, string $key, string $mimeType = 'image/jpeg'): string
    {
        if ($this->isConfigured()) {
            $remote = $this->upload($fileContent, $key, $mimeType);
            if ($remote !== null) {
                return $remote;
            }
        }

        $cleanKey = ltrim(str_replace(['..', '\\'], ['', '/'], $key), '/');
        $targetPath = FCPATH . 'uploads/' . $cleanKey;
        $targetDir = dirname($targetPath);
        if (!is_dir($targetDir)) {
            mkdir($targetDir, 0755, true);
        }
        file_put_contents($targetPath, $fileContent);

        return '/uploads/' . $cleanKey;
    }

    public function upload(string $fileContent, string $key, string $mimeType = 'image/jpeg'): ?string
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $host = "{$this->accountId}.r2.cloudflarestorage.com";
        $cleanKey = ltrim($key, '/');
        $endpoint = "https://{$host}/{$this->bucket}/{$cleanKey}";

        $region = 'auto';
        $service = 's3';
        $timestamp = gmdate('Ymd\THis\Z');
        $date = gmdate('Ymd');
        $payloadHash = hash('sha256', $fileContent);
        $canonicalUri = "/{$this->bucket}/{$cleanKey}";

        $headers = [
            'host' => $host,
            'x-amz-content-sha256' => $payloadHash,
            'x-amz-date' => $timestamp,
        ];
        ksort($headers);

        $canonicalHeaders = '';
        $signedHeadersArr = [];
        foreach ($headers as $k => $v) {
            $canonicalHeaders .= strtolower($k) . ':' . trim($v) . "\n";
            $signedHeadersArr[] = strtolower($k);
        }
        $signedHeaders = implode(';', $signedHeadersArr);

        $canonicalRequest = "PUT\n{$canonicalUri}\n\n{$canonicalHeaders}\n{$signedHeaders}\n{$payloadHash}";
        $algorithm = 'AWS4-HMAC-SHA256';
        $credentialScope = "{$date}/{$region}/{$service}/aws4_request";
        $stringToSign = "{$algorithm}\n{$timestamp}\n{$credentialScope}\n" . hash('sha256', $canonicalRequest);

        $kDate = hash_hmac('sha256', $date, "AWS4{$this->secretKey}", true);
        $kRegion = hash_hmac('sha256', $region, $kDate, true);
        $kService = hash_hmac('sha256', $service, $kRegion, true);
        $kSigning = hash_hmac('sha256', 'aws4_request', $kService, true);
        $signature = hash_hmac('sha256', $stringToSign, $kSigning);

        $authHeader = "{$algorithm} Credential={$this->accessKey}/{$credentialScope}, SignedHeaders={$signedHeaders}, Signature={$signature}";

        $ch = curl_init($endpoint);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'PUT');
        curl_setopt($ch, CURLOPT_POSTFIELDS, $fileContent);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 30);

        $caPath = 'D:/xampp/perl/vendor/lib/Mozilla/CA/cacert.pem';
        if (file_exists($caPath)) {
            curl_setopt($ch, CURLOPT_CAINFO, $caPath);
        }

        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            "Host: {$host}",
            "x-amz-date: {$timestamp}",
            "x-amz-content-sha256: {$payloadHash}",
            "Content-Type: {$mimeType}",
            "Authorization: {$authHeader}",
        ]);

        curl_exec($ch);
        $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode >= 200 && $httpCode < 300) {
            return "{$this->publicUrl}/{$cleanKey}";
        }

        return null;
    }
}
