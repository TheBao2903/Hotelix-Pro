<?php

$routes->get('api/v1/public/services', 'ServiceCatalogController::publicCatalog', ['namespace' => 'App\Modules\ServiceCatalog\Controllers']);

$routes->group('api/v1/admin/service-categories', ['namespace' => 'App\Modules\ServiceCatalog\Controllers', 'filter' => 'adminauth:perm_services'], static function ($routes) {
    $routes->get('', 'ServiceCatalogController::adminCategories');
});

$routes->group('api/v1/admin/services', ['namespace' => 'App\Modules\ServiceCatalog\Controllers', 'filter' => 'adminauth:perm_services'], static function ($routes) {
    $routes->get('', 'ServiceCatalogController::adminList');
    $routes->post('', 'ServiceCatalogController::adminCreate', ['filter' => 'adminauth:hotel_owner,manager']);
    $routes->put('(:num)', 'ServiceCatalogController::adminUpdate/$1', ['filter' => 'adminauth:hotel_owner,manager']);
    $routes->patch('(:num)/toggle', 'ServiceCatalogController::adminToggle/$1', ['filter' => 'adminauth:perm_services']);
    $routes->delete('(:num)', 'ServiceCatalogController::adminDelete/$1', ['filter' => 'adminauth:hotel_owner,manager']);
});
