<?php

$routes->group('api/v1/public/reservations', ['namespace' => 'App\Modules\Reservation\Controllers'], static function ($routes) {
    $routes->post('availability', 'ReservationController::availability');
    $routes->post('', 'ReservationController::create', ['filter' => 'ratelimit:10,60']);
    $routes->get('lookup', 'ReservationController::lookup', ['filter' => 'ratelimit:20,60']);
});

$routes->group('api/v1/admin/reservations', ['namespace' => 'App\Modules\Reservation\Controllers', 'filter' => 'adminauth:perm_reservations,perm_finance'], static function ($routes) {
    $routes->get('', 'ReservationController::adminList');
    $routes->get('(:num)', 'ReservationController::adminDetail/$1');
    $routes->post('(:num)/status', 'ReservationController::adminUpdateStatus/$1', ['filter' => 'adminauth:perm_reservations']);
    $routes->post('(:num)/check-in', 'ReservationController::adminCheckIn/$1', ['filter' => 'adminauth:perm_reservations']);
});
