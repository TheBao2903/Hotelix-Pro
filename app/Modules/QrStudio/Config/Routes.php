<?php

$routes->group('api/v1/admin/qr', ['namespace' => 'App\Modules\QrStudio\Controllers', 'filter' => 'adminauth:perm_qr_studio'], static function ($routes) {
    $routes->get('', 'QrStudioController::index');
    $routes->post('rooms', 'QrStudioController::createLocation', ['filter' => 'adminauth:hotel_owner,manager']);
    $routes->post('(:num)/rotate', 'QrStudioController::rotate/$1', ['filter' => 'adminauth:hotel_owner,manager']);
});
