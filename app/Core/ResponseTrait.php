<?php

namespace App\Core;

use CodeIgniter\HTTP\ResponseInterface;

trait ResponseTrait
{
    protected function respondSuccess($data = null, string $message = 'Success', int $statusCode = 200): ResponseInterface
    {
        return response()->setJSON([
            'status' => true,
            'code' => $statusCode,
            'message' => $message,
            'data' => $data,
        ])->setStatusCode($statusCode);
    }

    protected function respondError(string $message = 'Error', int $statusCode = 400, $errors = null): ResponseInterface
    {
        return response()->setJSON([
            'status' => false,
            'code' => $statusCode,
            'message' => $message,
            'errors' => $errors,
        ])->setStatusCode($statusCode);
    }
}
