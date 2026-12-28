<?php

namespace Config;

use CodeIgniter\Config\AutoloadConfig;

class Autoload extends AutoloadConfig
{
    public $psr4 = [
        APP_NAMESPACE => APPPATH,
    ];

    public $classmap = [];

    public $files = [];

    public $helpers = [];

    public function __construct()
    {
        parent::__construct();

        $modulesPath = APPPATH . 'Modules/';
        if (is_dir($modulesPath)) {
            $modules = scandir($modulesPath);
            foreach ($modules as $mod) {
                if ($mod === '.' || $mod === '..') {
                    continue;
                }
                $dir = $modulesPath . $mod;
                if (is_dir($dir)) {
                    $this->psr4['App\\Modules\\' . $mod] = $dir;
                }
            }
        }
    }
}
