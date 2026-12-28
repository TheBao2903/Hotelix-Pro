<?php

namespace App\Modules\PaymentSepay\Controllers;

use App\Core\BaseController;
use App\Libraries\VietQrHelper;
use App\Modules\PaymentSepay\Services\SepayPaymentService;
use App\Modules\Tenant\Services\TenantService;
use CodeIgniter\HTTP\ResponseInterface;

class PaymentController extends BaseController
{
    public function handleWebhook(): ResponseInterface
    {
        $payload = $this->getRequestPayload();
        $authHeader = $this->request->getHeaderLine('Authorization');

        try {
            $result = (new SepayPaymentService())->processWebhook($payload, $authHeader);
            return $this->respondSuccess($result, 'Webhook đã được xử lý.');
        } catch (\UnexpectedValueException $e) {
            return $this->respondError($e->getMessage(), 401);
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }

    public function generateQr(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $input = $this->getRequestPayload();
        $amount = max(0, (int) ($input['amount'] ?? 0));
        $description = trim((string) ($input['description'] ?? 'HOTELIX'));

        if ($amount <= 0) {
            return $this->respondError('Số tiền tạo mã VietQR phải lớn hơn 0.', 422);
        }

        $bank = (new TenantService())->getBankConfig($hotelId);
        try {
            $qrUrl = VietQrHelper::generateQrUrl(
                $amount,
                $description,
                $bank['bank_code'],
                $bank['account_no'],
                $bank['account_name']
            );
            return $this->respondSuccess([
                'qrUrl' => $qrUrl,
                'amount' => $amount,
                'description' => $description,
                'bankCode' => $bank['bank_code'],
                'accountNo' => $bank['account_no'],
                'accountName' => $bank['account_name'],
            ], 'Tạo mã VietQR thành công.');
        } catch (\Throwable $e) {
            return $this->respondError($e->getMessage(), 422);
        }
    }
}
