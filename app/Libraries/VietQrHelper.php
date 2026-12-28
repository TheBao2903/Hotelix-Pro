<?php

namespace App\Libraries;

class VietQrHelper
{
    public static function generateQrUrl(
        float|int|string $amount,
        string $description,
        ?string $bankCode = null,
        ?string $accountNo = null,
        ?string $accountName = null
    ): string {
        $bankCode = $bankCode ?: env('SEPAY_BANK_CODE');
        $accountNo = $accountNo ?: env('SEPAY_ACCOUNT_NO');
        $accountName = $accountName ?: env('SEPAY_ACCOUNT_NAME', '');

        if (!$bankCode || !$accountNo) {
            throw new \InvalidArgumentException('Chưa cấu hình tài khoản ngân hàng nhận tiền.');
        }

        $encodedDesc = urlencode($description);
        $encodedName = urlencode((string) $accountName);

        return "https://img.vietqr.io/image/{$bankCode}-{$accountNo}-compact2.png?amount={$amount}&addInfo={$encodedDesc}&accountName={$encodedName}";
    }
}
