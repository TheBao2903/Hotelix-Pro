<?php

namespace App\Modules\Finance\Controllers;

use App\Core\BaseController;
use App\Modules\Finance\Services\FinanceService;
use CodeIgniter\HTTP\ResponseInterface;

class FinanceController extends BaseController
{
    public function dashboard(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $data = (new FinanceService())->dashboardSummary($hotelId, [
            'period' => $this->request->getGet('period'),
            'ref' => $this->request->getGet('ref'),
        ]);
        return $this->respondSuccess($data, 'Lấy tổng quan vận hành thành công.');
    }

    public function payments(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $data = (new FinanceService())->listPayments($hotelId, [
            'payment_method' => $this->request->getGet('payment_method'),
            'payment_status' => $this->request->getGet('payment_status'),
            'source_group' => $this->request->getGet('source_group'),
            'reference_type' => $this->request->getGet('reference_type'),
            'date_from' => $this->request->getGet('date_from'),
            'date_to' => $this->request->getGet('date_to'),
            'q' => $this->request->getGet('q'),
            'page' => $this->request->getGet('page'),
            'page_size' => $this->request->getGet('page_size'),
        ]);
        return $this->respondSuccess($data, 'Lấy lịch sử giao dịch thành công.');
    }

    public function paymentDetail(int $id): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $data = (new FinanceService())->getPaymentDetail($hotelId, $id);
        if (!$data) {
            return $this->respondError('Không tìm thấy giao dịch.', 404);
        }
        return $this->respondSuccess($data, 'Lấy chi tiết giao dịch thành công.');
    }

    public function createPayment(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $user = $this->getCurrentUser();
        $key = trim($this->request->getHeaderLine('Idempotency-Key'));
        if ($key === '') {
            $key = 'auto-' . bin2hex(random_bytes(8));
        }

        try {
            $res = (new FinanceService())->recordPayment($hotelId, $this->getRequestPayload(), (int) ($user['id'] ?? 0), $key);
            return $this->respondSuccess($res, 'Ghi nhận thanh toán thành công.', 201);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }
}
