<?php

namespace App\Core;

use App\Modules\Auth\Services\AuthService;
use CodeIgniter\Controller;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;
use Psr\Log\LoggerInterface;

abstract class BaseController extends Controller
{
    use ResponseTrait;

    protected $request;

    protected $helpers = ['url', 'form', 'format', 'storage'];

    public function initController(RequestInterface $request, ResponseInterface $response, LoggerInterface $logger)
    {
        parent::initController($request, $response, $logger);
    }

    protected function getCurrentUser(): ?array
    {
        return AuthService::user($this->request);
    }

    protected function getCurrentHotelId(): int
    {
        $user = $this->getCurrentUser();
        if ($user && !empty($user['hotel_id'])) {
            return (int) $user['hotel_id'];
        }
        return 1;
    }

    protected function getRequestPayload(): array
    {
        if (str_contains($this->request->getHeaderLine('Content-Type'), 'application/json')) {
            return $this->request->getJSON(true) ?? [];
        }
        return $this->request->getPost() ?? [];
    }
}
