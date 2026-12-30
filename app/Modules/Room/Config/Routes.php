<?php

$routes->group('api/v1/public/room-types', ['namespace' => 'App\Modules\Room\Controllers'], static function ($routes) {
    $routes->get('', 'RoomController::publicRoomTypes');
    $routes->get('(:segment)', 'RoomController::publicRoomTypeDetail/$1');
});

$routes->group('api/v1/public/rooms', ['namespace' => 'App\Modules\Room\Controllers'], static function ($routes) {
    $routes->get('', 'RoomController::publicRoomTypes');
    $routes->get('(:segment)', 'RoomController::publicRoomTypeDetail/$1');
});

$routes->group('api/v1/admin/room-types', ['namespace' => 'App\Modules\Room\Controllers', 'filter' => 'adminauth:perm_content,perm_rooms'], static function ($routes) {
    $routes->get('', 'RoomController::adminRoomTypes');
    $routes->post('', 'RoomController::saveRoomType', ['filter' => 'adminauth:perm_content']);
    $routes->put('(:num)', 'RoomController::saveRoomType/$1', ['filter' => 'adminauth:perm_content']);
    $routes->patch('(:num)/toggle', 'RoomController::toggleRoomType/$1', ['filter' => 'adminauth:perm_content']);
});

$routes->group('api/v1/admin/rooms', ['namespace' => 'App\Modules\Room\Controllers', 'filter' => 'adminauth:perm_rooms,perm_finance'], static function ($routes) {
    $routes->get('', 'RoomController::adminMap');
    $routes->post('(:num)/status', 'RoomController::updateStatus/$1', ['filter' => 'adminauth:perm_rooms']);
    $routes->post('(:num)/check-in', 'RoomController::checkIn/$1', ['filter' => 'adminauth:hotel_owner,manager,front_desk']);
});

$routes->group('api/v1/admin/stays', ['namespace' => 'App\Modules\Room\Controllers', 'filter' => 'adminauth:perm_rooms,perm_finance'], static function ($routes) {
    $routes->get('(:num)/folio', 'RoomController::stayFolio/$1');
    $routes->post('(:num)/check-out', 'RoomController::checkOut/$1', ['filter' => 'adminauth:hotel_owner,manager,front_desk']);
    $routes->post('(:num)/regenerate-pin', 'RoomController::regeneratePin/$1', ['filter' => 'adminauth:hotel_owner,manager,front_desk']);
});

$routes->group('api/v1/public/restaurant', ['namespace' => 'App\Modules\Room\Controllers'], static function ($routes) {
    $routes->get('tables/summary', 'RestaurantTableController::publicSummary');
});

$routes->group('api/v1/guest/dining-sessions', ['namespace' => 'App\Modules\Room\Controllers'], static function ($routes) {
    $routes->post('(:segment)/checkin', 'RestaurantTableController::guestCheckIn/$1', ['filter' => 'ratelimit:20,60']);
});

$routes->group('api/v1/admin/tables', ['namespace' => 'App\Modules\Room\Controllers', 'filter' => 'adminauth:perm_tables,perm_operations,perm_rooms,perm_finance'], static function ($routes) {
    $routes->get('', 'RestaurantTableController::adminIndex');
    $routes->put('security', 'RestaurantTableController::updateSecurity', ['filter' => 'adminauth:hotel_owner,manager,front_desk,fnb']);
    $routes->get('(:num)', 'RestaurantTableController::adminDetail/$1');
    $routes->post('(:num)/seat', 'RestaurantTableController::seat/$1');
    $routes->post('(:num)/open', 'RestaurantTableController::openSession/$1');
    $routes->post('(:num)/transfer', 'RestaurantTableController::transfer/$1');
    $routes->post('(:num)/settle', 'RestaurantTableController::settle/$1');
    $routes->post('(:num)/cleaned', 'RestaurantTableController::cleaned/$1');
    $routes->post('(:num)/cancel', 'RestaurantTableController::cancel/$1');
    $routes->post('(:num)/rotate-qr', 'RestaurantTableController::rotateQr/$1', ['filter' => 'adminauth:hotel_owner,manager,front_desk,fnb']);
});
