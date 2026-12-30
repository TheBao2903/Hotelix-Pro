<?php

namespace App\Modules\GuestPortal\Controllers;

use App\Core\BaseController;
use App\Modules\GuestPortal\Services\GuestPortalService;
use CodeIgniter\HTTP\ResponseInterface;

class GuestPortalController extends BaseController
{
    public function resolveQr(string $qrToken): ResponseInterface
    {
        $sessionToken = trim($this->request->getHeaderLine('X-Guest-Session'));
        try {
            $data = (new GuestPortalService())->resolveQr($qrToken, $sessionToken);
            return $this->respondSuccess($data, 'Tải cổng dịch vụ QR thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function verifyPin(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        try {
            $data = (new GuestPortalService())->verifyPin($input);
            return $this->respondSuccess($data, 'Xác thực phòng thành công.');
        } catch (\InvalidArgumentException $e) {
            return $this->respondError($e->getMessage(), 422);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function createRequests(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $sessionToken = trim($this->request->getHeaderLine('X-Guest-Session'));
        $qrToken = trim((string) ($input['qrToken'] ?? $input['qr_token'] ?? ''));
        $service = new GuestPortalService();

        try {
            $ctx = $service->resolveGuestContext($sessionToken, $qrToken);
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }

        try {
            $data = $service->createRequests($ctx, $input);
            return $this->respondSuccess($data, 'Đã gửi yêu cầu đến bộ phận phục vụ.', 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function myRequests(): ResponseInterface
    {
        $sessionToken = trim($this->request->getHeaderLine('X-Guest-Session'));
        $qrToken = trim((string) ($this->request->getGet('qr_token') ?? ''));
        $service = new GuestPortalService();

        try {
            $ctx = $service->resolveGuestContext($sessionToken, $qrToken);
            $data = $service->listMyRequests($ctx);
            return $this->respondSuccess($data, 'Lấy danh sách yêu cầu của phòng thành công.');
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 400);
        }
    }

    public function cancelRequest(string $requestCode): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $sessionToken = trim($this->request->getHeaderLine('X-Guest-Session'));
        $qrToken = trim((string) ($input['qrToken'] ?? ''));
        $service = new GuestPortalService();

        try {
            $ctx = $service->resolveGuestContext($sessionToken, $qrToken);
            $data = $service->cancelRequest($ctx, $requestCode);
            return $this->respondSuccess($data, 'Đã hủy yêu cầu dịch vụ.');
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function submitReview(string $requestCode): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $sessionToken = trim($this->request->getHeaderLine('X-Guest-Session'));
        $qrToken = trim((string) ($input['qrToken'] ?? ''));
        $rating = (int) ($input['rating'] ?? 0);
        $comment = trim((string) ($input['comment'] ?? ''));
        $service = new GuestPortalService();

        try {
            $ctx = $service->resolveGuestContext($sessionToken, $qrToken);
            $data = $service->submitReview($ctx, $requestCode, $rating, $comment);
            return $this->respondSuccess($data, 'Cảm ơn quý khách đã gửi đánh giá.', 201);
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function createWalkInRequests(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        try {
            $data = (new GuestPortalService())->createWalkInRequests($input);
            return $this->respondSuccess($data, 'Đã tạo đơn dịch vụ thành công. Vui lòng thanh toán VietQR để nhận mã QR dịch vụ.', 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function confirmRequestPaymentDemo(string $codeOrPass): ResponseInterface
    {
        try {
            $data = (new GuestPortalService())->confirmRequestPaymentDemo($codeOrPass);
            return $this->respondSuccess($data, 'Đã xác nhận thanh toán VietQR và cấp mã QR dịch vụ.');
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 403);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function servicePass(string $tokenOrCode): ResponseInterface
    {
        try {
            $data = (new GuestPortalService())->getServicePass($tokenOrCode);
            return $this->respondSuccess($data, 'Lấy thông tin mã QR dịch vụ thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 404);
        }
    }

    public function expressCheckout(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $sessionToken = trim($this->request->getHeaderLine('X-Guest-Session'));
        $qrToken = trim((string) ($input['qrToken'] ?? ''));
        $demoSettle = !empty($input['demoSettleFolio']);
        $service = new GuestPortalService();

        try {
            $ctx = $service->resolveGuestContext($sessionToken, $qrToken);
            $data = $service->requestExpressCheckout($ctx, $demoSettle);
            return $this->respondSuccess($data, 'Đã gửi yêu cầu chuẩn bị trả phòng đến Lễ tân.');
        } catch (\DomainException $e) {
            return $this->respondError($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }
}
