<?php

$routes->group('api/v1/public/chat', ['namespace' => 'App\Modules\AiChat\Controllers'], static function ($routes) {
    $routes->post('ask', 'AiChatController::ask', ['filter' => 'ratelimit:20,60']);
});
