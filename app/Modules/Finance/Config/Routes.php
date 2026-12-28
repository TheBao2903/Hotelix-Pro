<?php

$routes->group('api/v1/admin', ['namespace' => 'App\Modules\Finance\Controllers'], static function ($routes) {
    $routes->get('dashboard/summary', 'FinanceController::dashboard', ['filter' => 'adminauth:perm_dashboard']);
    $routes->get('finance/payments', 'FinanceController::payments', ['filter' => 'adminauth:perm_finance']);
    $routes->get('finance/payments/(:num)', 'FinanceController::paymentDetail/$1', ['filter' => 'adminauth:perm_finance']);
    $routes->post('finance/payments', 'FinanceController::createPayment', ['filter' => 'adminauth:perm_finance']);
});
