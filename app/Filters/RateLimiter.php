<?php

namespace App\Filters;

use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

class RateLimiter implements FilterInterface
{
    protected int $defaultCapacity = 5;
    protected int $defaultSeconds = 60;

    public function before(RequestInterface $request, $arguments = null)
    {
        $capacity = $this->defaultCapacity;
        $seconds = $this->defaultSeconds;

        if (!empty($arguments)) {
            if (isset($arguments[0]) && is_numeric($arguments[0])) {
                $capacity = (int) $arguments[0];
            }
            if (isset($arguments[1]) && is_numeric($arguments[1])) {
                $seconds = (int) $arguments[1];
            }
        }

        $ip = $request->getIPAddress();
        if (empty($ip) || $ip === '::1') {
            $ip = '127.0.0.1';
        }

        $uriPath = $request->getUri()->getPath();
        $targetUser = '';

        if (strtolower($request->getMethod()) === 'post') {
            $rawInput = $request->getPost('username') ?? $request->getPost('email');
            if (empty($rawInput) && method_exists($request, 'getJSON')) {
                $contentType = $request->getHeaderLine('Content-Type');
                if (stripos($contentType, 'application/json') !== false) {
                    $json = $request->getJSON(true);
                    $rawInput = $json['username'] ?? $json['email'] ?? '';
                }
            }
            if (!empty($rawInput) && is_string($rawInput)) {
                $targetUser = '_' . strtolower(trim($rawInput));
            }
        }

        $throttleKey = md5("ratelimit_{$ip}_{$uriPath}{$targetUser}");
        $throttler = service('throttler');
        $isAllowed = $throttler->check($throttleKey, $capacity, $seconds, 1);

        if (!$isAllowed) {
            $retryAfter = max(1, (int) $throttler->getTokenTime());

            log_message('warning', sprintf(
                '[SECURITY-RATE-LIMIT] IP %s exceeded limit on "%s". Retry after %ds.',
                $ip,
                $uriPath,
                $retryAfter
            ));

            return service('response')
                ->setStatusCode(429)
                ->setHeader('Retry-After', (string) $retryAfter)
                ->setHeader('X-RateLimit-Limit', (string) $capacity)
                ->setHeader('X-RateLimit-Remaining', '0')
                ->setHeader('X-RateLimit-Reset', (string) (time() + $retryAfter))
                ->setJSON([
                    'status' => false,
                    'code' => 429,
                    'message' => "Bạn đã gửi yêu cầu quá nhanh ({$capacity} lần/{$seconds}s). Vui lòng thử lại sau {$retryAfter} giây.",
                    'errors' => ['retry_after' => $retryAfter],
                ]);
        }

        return null;
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        $capacity = $this->defaultCapacity;
        if (!empty($arguments) && isset($arguments[0]) && is_numeric($arguments[0])) {
            $capacity = (int) $arguments[0];
        }
        $response->setHeader('X-RateLimit-Limit', (string) $capacity);
    }
}
