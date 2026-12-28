<?php

$routes->group('api/v1/vouchers', ['namespace' => 'App\Modules\Voucher\Controllers'], static function ($routes) {
    $routes->get('active', 'VoucherController::getActive');
    $routes->post('apply', 'VoucherController::apply');
});

$routes->group('api/v1/admin/vouchers', ['namespace' => 'App\Modules\Voucher\Controllers', 'filter' => 'adminauth:perm_vouchers'], static function ($routes) {
    $routes->get('', 'VoucherController::adminList');
    $routes->post('', 'VoucherController::adminSave');
    $routes->put('(:num)', 'VoucherController::adminSave/$1');
    $routes->patch('(:num)/toggle', 'VoucherController::adminToggle/$1');
    $routes->delete('(:num)', 'VoucherController::adminDelete/$1');
});
