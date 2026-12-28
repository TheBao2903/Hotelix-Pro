<?php

$routes->group('api/v1/guest', ['namespace' => 'App\Modules\GuestPortal\Controllers'], static function ($routes) {
    $routes->get('qr/(:segment)', 'GuestPortalController::resolveQr/$1');
    $routes->post('verify-pin', 'GuestPortalController::verifyPin', ['filter' => 'ratelimit:10,60']);
    $routes->get('requests', 'GuestPortalController::myRequests');
    $routes->post('requests', 'GuestPortalController::createRequests', ['filter' => 'ratelimit:15,60']);
    $routes->post('walkin-requests', 'GuestPortalController::createWalkInRequests', ['filter' => 'ratelimit:20,60']);
    $routes->post('requests/(:segment)/confirm-payment-demo', 'GuestPortalController::confirmRequestPaymentDemo/$1', ['filter' => 'ratelimit:20,60']);
    $routes->post('requests/(:segment)/cancel', 'GuestPortalController::cancelRequest/$1', ['filter' => 'ratelimit:15,60']);
    $routes->post('requests/(:segment)/review', 'GuestPortalController::submitReview/$1', ['filter' => 'ratelimit:10,60']);
    $routes->get('pass/(:segment)', 'GuestPortalController::servicePass/$1');
    $routes->post('express-checkout', 'GuestPortalController::expressCheckout', ['filter' => 'ratelimit:10,60']);
});
