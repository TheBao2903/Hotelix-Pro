<?php

$routes->group('api/v1/public', ['namespace' => 'App\Modules\Content\Controllers'], static function ($routes) {
    $routes->get('hotel', 'ContentController::publicBootstrap');
    $routes->get('hotel/(:segment)', 'ContentController::publicBootstrap/$1');
    $routes->post('contact', 'ContentController::publicContact', ['filter' => 'ratelimit:10,60']);
});

$routes->group('api/v1/admin/content', ['namespace' => 'App\Modules\Content\Controllers', 'filter' => 'adminauth:perm_content,perm_services'], static function ($routes) {
    $routes->post('upload', 'ContentController::upload');
    $routes->get('(:segment)', 'ContentController::adminList/$1');
    $routes->post('(:segment)', 'ContentController::adminSave/$1', ['filter' => 'adminauth:perm_content']);
    $routes->put('(:segment)/(:num)', 'ContentController::adminSave/$1/$2', ['filter' => 'adminauth:perm_content']);
    $routes->delete('(:segment)/(:num)', 'ContentController::adminDelete/$1/$2', ['filter' => 'adminauth:perm_content']);
});
