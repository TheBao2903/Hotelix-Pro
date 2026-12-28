<?php

namespace Config;

use CodeIgniter\Config\BaseService;


class Services extends BaseService
{

    public static function redisCache(bool $getShared = true)
    {
        if ($getShared) {
            return static::getSharedInstance('redisCache');
        }

        $host = env('redis.cache.host', '127.0.0.1');
        $port = (int) env('redis.cache.port', 6379);
        $pass = env('redis.cache.password', null);
        $timeout = (float) env('redis.cache.timeout', 1.5);
        $database = (int) env('redis.cache.database', 0);

        if (class_exists('\Redis')) {
            $redis = new \Redis();
            try {
                $redis->connect($host, $port, $timeout);
                if (!empty($pass)) {
                    $redis->auth($pass);
                }
                if ($database > 0) {
                    $redis->select($database);
                }
                return $redis;
            } catch (\Throwable $e) {
                log_message('error', '[RedisCache] Native Redis connection failed: ' . $e->getMessage());
            }
        }


        if (class_exists('\Predis\Client')) {
            $params = [
                'scheme'   => 'tcp',
                'host'     => $host,
                'port'     => $port,
                'timeout'  => $timeout,
                'database' => $database,
            ];
            if (!empty($pass)) {
                $params['password'] = $pass;
            }
            return new \Predis\Client($params);
        }

        throw new \RuntimeException('Neither phpredis extension nor Predis library is available.');
    }


    public static function redisLock(bool $getShared = true)
    {
        if ($getShared) {
            return static::getSharedInstance('redisLock');
        }

        $host = env('redis.lock.host', '127.0.0.1');
        $port = (int) env('redis.lock.port', 6380);
        $pass = env('redis.lock.password', null);
        $timeout = (float) env('redis.lock.timeout', 2.5);
        $database = (int) env('redis.lock.database', 0);

        if (class_exists('\Redis')) {
            $redis = new \Redis();
            try {
                $redis->connect($host, $port, $timeout);
                if (!empty($pass)) {
                    $redis->auth($pass);
                }
                if ($database > 0) {
                    $redis->select($database);
                }
                return $redis;
            } catch (\Throwable $e) {
                log_message('error', '[RedisLock] Native Redis connection failed: ' . $e->getMessage());
            }
        }


        if (class_exists('\Predis\Client')) {
            $params = [
                'scheme'   => 'tcp',
                'host'     => $host,
                'port'     => $port,
                'timeout'  => $timeout,
                'database' => $database,
            ];
            if (!empty($pass)) {
                $params['password'] = $pass;
            }
            return new \Predis\Client($params);
        }

        throw new \RuntimeException('Neither phpredis extension nor Predis library is available.');
    }
}
