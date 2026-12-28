<?php

use CodeIgniter\Router\RouteCollection;

$routes->get('/', 'Home::index');
$routes->get('admin', static function () {
    return redirect()->to(base_url('admin/'));
});

$modulesPath = APPPATH . 'Modules/';
if (is_dir($modulesPath)) {
    $modules = scandir($modulesPath);
    foreach ($modules as $module) {
        if ($module === '.' || $module === '..') {
            continue;
        }
        $routeFile = $modulesPath . $module . '/Config/Routes.php';
        if (is_file($routeFile)) {
            require $routeFile;
        }
    }
}
