<?php

namespace App\Filters;

use App\Modules\Auth\Services\AuthService;
use CodeIgniter\Filters\FilterInterface;
use CodeIgniter\HTTP\RequestInterface;
use CodeIgniter\HTTP\ResponseInterface;

class AdminAuth implements FilterInterface
{
    public function before(RequestInterface $request, $arguments = null)
    {
        $user = AuthService::user($request);
        if (!$user) {
            return service('response')->setStatusCode(401)->setJSON([
                'status' => false,
                'code' => 401,
                'message' => 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.',
            ]);
        }

        if (AuthService::userHasAnyRole($user, ['super_admin'])) {
            return null;
        }

        if ($arguments) {
            $permArgs = [];
            $roleArgs = [];
            foreach ($arguments as $arg) {
                $val = trim((string) $arg);
                if (str_starts_with($val, 'perm_')) {
                    $permArgs[] = substr($val, 5);
                } elseif ($val !== '') {
                    $roleArgs[] = $val;
                }
            }

            $allowed = false;
            if (!empty($roleArgs) && AuthService::userHasAnyRole($user, $roleArgs)) {
                $allowed = true;
            }
            if (!$allowed && !empty($permArgs)) {
                $userPerms = AuthService::permissionsForUser($user);
                foreach ($permArgs as $perm) {
                    if (in_array($perm, $userPerms, true)) {
                        $allowed = true;
                        break;
                    }
                }
            }

            if (!$allowed) {
                return service('response')->setStatusCode(403)->setJSON([
                    'status' => false,
                    'code' => 403,
                    'message' => 'Bạn không có quyền thực hiện thao tác này.',
                ]);
            }
        } elseif (!AuthService::userHasAnyRole($user, AuthService::STAFF_ROLES)) {
            return service('response')->setStatusCode(403)->setJSON([
                'status' => false,
                'code' => 403,
                'message' => 'Bạn không có quyền truy cập hệ thống quản trị.',
            ]);
        }

        return null;
    }

    public function after(RequestInterface $request, ResponseInterface $response, $arguments = null)
    {
        $response->setHeader('Cache-Control', 'no-store');
    }
}
