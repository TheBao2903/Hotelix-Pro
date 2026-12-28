<?php

$routes->group('api/v1/admin/settings', ['namespace' => 'App\Modules\Tenant\Controllers', 'filter' => 'adminauth:perm_settings'], static function ($routes) {
    $routes->get('', 'TenantSettingsController::index');
    $routes->put('', 'TenantSettingsController::update');
    $routes->post('', 'TenantSettingsController::update');
});
