<?php

$routes->group('api/v1/admin/requests', ['namespace' => 'App\Modules\ServiceRequest\Controllers', 'filter' => 'adminauth:perm_operations,perm_finance'], static function ($routes) {
    $routes->get('', 'ServiceRequestController::index');
    $routes->post('redeem-pass', 'ServiceRequestController::redeemPass', ['filter' => 'adminauth:perm_operations']);
    $routes->get('(:num)', 'ServiceRequestController::detail/$1');
    $routes->post('(:num)/status', 'ServiceRequestController::updateStatus/$1', ['filter' => 'adminauth:perm_operations']);
    $routes->post('(:num)/confirm-payment', 'ServiceRequestController::confirmPayment/$1', ['filter' => 'adminauth:perm_finance,front_desk']);
});

$routes->group('api/v1/admin/reviews', ['namespace' => 'App\Modules\ServiceRequest\Controllers', 'filter' => 'adminauth:perm_dashboard,perm_operations'], static function ($routes) {
    $routes->get('', 'ServiceRequestController::reviews');
    $routes->post('(:num)/resolve', 'ServiceRequestController::resolveReview/$1', ['filter' => 'adminauth:hotel_owner,manager']);
});
