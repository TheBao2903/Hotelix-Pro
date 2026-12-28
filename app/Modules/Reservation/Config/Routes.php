<?php

$routes->group('api/v1/public/reservations', ['namespace' => 'App\Modules\Reservation\Controllers'], static function ($routes) {
    $routes->get('vacant-rooms', 'ReservationController::vacantRooms');
    $routes->post('availability', 'ReservationController::availability');
    $routes->post('', 'ReservationController::create', ['filter' => 'ratelimit:15,60']);
    $routes->get('lookup', 'ReservationController::lookup', ['filter' => 'ratelimit:30,60']);
    $routes->get('checkin-pass/(:segment)', 'ReservationController::checkInPass/$1');
    $routes->post('self-checkin', 'ReservationController::selfCheckIn', ['filter' => 'ratelimit:20,60']);
    $routes->post('(:segment)/confirm-payment-demo', 'ReservationController::confirmPaymentDemo/$1', ['filter' => 'ratelimit:20,60']);
});

$routes->group('api/v1/admin/reservations', ['namespace' => 'App\Modules\Reservation\Controllers', 'filter' => 'adminauth:perm_reservations,perm_finance'], static function ($routes) {
    $routes->get('', 'ReservationController::adminList');
    $routes->post('scan-qr', 'ReservationController::adminScanQr', ['filter' => 'adminauth:perm_reservations']);
    $routes->get('(:num)', 'ReservationController::adminDetail/$1');
    $routes->post('(:num)/status', 'ReservationController::adminUpdateStatus/$1', ['filter' => 'adminauth:perm_reservations']);
    $routes->post('(:num)/check-in', 'ReservationController::adminCheckIn/$1', ['filter' => 'adminauth:perm_reservations']);
});
