<?php

$routes->group('api/v1/payment', ['namespace' => 'App\Modules\PaymentSepay\Controllers'], static function ($routes) {
    $routes->post('sepay-webhook', 'PaymentController::handleWebhook');
    $routes->post('generate-qr', 'PaymentController::generateQr', ['filter' => 'adminauth:hotel_owner,manager,front_desk,accounting']);
});
