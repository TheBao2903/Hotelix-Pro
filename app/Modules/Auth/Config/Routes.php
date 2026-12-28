<?php

$routes->group('api/v1/auth', ['namespace' => 'App\Modules\Auth\Controllers'], static function ($routes) {
    $routes->post('login', 'AuthController::login', ['filter' => 'ratelimit:10,60']);
    $routes->post('logout', 'AuthController::logout', ['filter' => 'adminauth']);
    $routes->get('me', 'AuthController::me', ['filter' => 'adminauth']);
    $routes->put('profile', 'AuthController::updateProfile', ['filter' => 'adminauth']);
    $routes->post('change-password', 'AuthController::changePassword', ['filter' => 'adminauth']);
});

$routes->group('api/v1/admin/staff', ['namespace' => 'App\Modules\Auth\Controllers', 'filter' => 'adminauth:perm_staff'], static function ($routes) {
    $routes->get('', 'StaffAdminController::index');
    $routes->post('', 'StaffAdminController::create');
    $routes->get('permissions', 'StaffAdminController::getPermissions');
    $routes->post('permissions', 'StaffAdminController::savePermissions');
    $routes->put('(:num)', 'StaffAdminController::update/$1');
    $routes->delete('(:num)', 'StaffAdminController::delete/$1');
    $routes->patch('(:num)/toggle', 'StaffAdminController::toggleStatus/$1');
    $routes->post('(:num)/reset-password', 'StaffAdminController::resetPassword/$1');
    $routes->post('batch', 'StaffAdminController::batchAction');
});
