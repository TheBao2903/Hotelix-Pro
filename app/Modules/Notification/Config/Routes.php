<?php

$routes->group('api/v1/broadcasting', ['namespace' => 'App\Modules\Notification\Controllers'], static function ($routes) {
    $routes->post('auth', 'BroadcastingAuthController::authenticate', ['filter' => 'adminauth']);
});

$routes->group('api/v1/admin/notification-settings', ['namespace' => 'App\Modules\Notification\Controllers', 'filter' => 'adminauth:perm_settings'], static function ($routes) {
    $routes->get('', 'NotificationConfigurationController::index');
    $routes->put('', 'NotificationConfigurationController::update');
    $routes->post('', 'NotificationConfigurationController::update');
    $routes->get('deliveries', 'NotificationConfigurationController::deliveries');
});
