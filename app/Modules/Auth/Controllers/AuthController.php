<?php

namespace App\Modules\Auth\Controllers;

use App\Core\BaseController;
use App\Modules\Auth\Services\AuthService;
use CodeIgniter\HTTP\ResponseInterface;

class AuthController extends BaseController
{
    public function login(): ResponseInterface
    {
        $input = $this->getRequestPayload();
        $login = trim((string) ($input['username'] ?? $input['email'] ?? ''));
        $password = (string) ($input['password'] ?? '');

        if ($login === '' || $password === '') {
            return $this->respondError('Vui lòng nhập tài khoản và mật khẩu.', 422);
        }

        $db = db_connect();
        $user = $db->table('users')
            ->groupStart()
            ->where('username', $login)
            ->orWhere('email', $login)
            ->groupEnd()
            ->get()
            ->getRowArray();

        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            return $this->respondError('Tên đăng nhập hoặc mật khẩu không chính xác.', 401);
        }

        if ((int) $user['is_active'] !== 1) {
            return $this->respondError('Tài khoản đang bị tạm khóa. Vui lòng liên hệ quản lý.', 403);
        }

        if (password_needs_rehash((string) $user['password_hash'], PASSWORD_DEFAULT)) {
            $db->table('users')->where('id', $user['id'])->update([
                'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            ]);
        }

        $plainToken = bin2hex(random_bytes(32));
        $expiresAt = gmdate('Y-m-d H:i:s', time() + 86400 * 7);

        $db->table('auth_sessions')->insert([
            'user_id' => (int) $user['id'],
            'hotel_id' => $user['hotel_id'] !== null ? (int) $user['hotel_id'] : null,
            'token_hash' => hash('sha256', $plainToken),
            'ip_address' => (string) $this->request->getIPAddress(),
            'user_agent' => mb_substr((string) $this->request->getUserAgent(), 0, 255),
            'expires_at' => $expiresAt,
            'created_at' => gmdate('Y-m-d H:i:s'),
        ]);

        $db->table('users')->where('id', $user['id'])->update([
            'last_login_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respondSuccess([
            'token' => $plainToken,
            'expiresAt' => $expiresAt,
            'user' => AuthService::present($user),
        ], 'Đăng nhập thành công.');
    }

    public function logout(): ResponseInterface
    {
        $token = AuthService::bearer($this->request);
        if ($token !== '') {
            db_connect()->table('auth_sessions')->where('token_hash', hash('sha256', $token))->delete();
        }
        return $this->respondSuccess(null, 'Đã đăng xuất khỏi hệ thống.');
    }

    public function me(): ResponseInterface
    {
        $user = $this->getCurrentUser();
        if (!$user) {
            return $this->respondError('Phiên đăng nhập không hợp lệ.', 401);
        }
        return $this->respondSuccess(AuthService::present($user), 'Lấy thông tin tài khoản thành công.');
    }

    public function updateProfile(): ResponseInterface
    {
        $user = $this->getCurrentUser();
        if (!$user) {
            return $this->respondError('Phiên đăng nhập không hợp lệ.', 401);
        }

        $input = $this->getRequestPayload();
        $update = ['updated_at' => date('Y-m-d H:i:s')];

        if (isset($input['fullName'])) {
            $update['full_name'] = trim((string) $input['fullName']);
        }
        if (isset($input['phone'])) {
            $update['phone'] = trim((string) $input['phone']);
        }
        if (isset($input['address'])) {
            $update['address'] = trim((string) $input['address']);
        }
        if (isset($input['avatar'])) {
            $update['avatar'] = trim((string) $input['avatar']);
        }

        $db = db_connect();
        $db->table('users')->where('id', (int) $user['id'])->update($update);
        $fresh = $db->table('users')->where('id', (int) $user['id'])->get()->getRowArray();

        return $this->respondSuccess(AuthService::present($fresh), 'Cập nhật hồ sơ thành công.');
    }

    public function changePassword(): ResponseInterface
    {
        $user = $this->getCurrentUser();
        if (!$user) {
            return $this->respondError('Phiên đăng nhập không hợp lệ.', 401);
        }

        $input = $this->getRequestPayload();
        $currentPassword = (string) ($input['currentPassword'] ?? '');
        $newPassword = (string) ($input['newPassword'] ?? '');

        if (!password_verify($currentPassword, (string) $user['password_hash'])) {
            return $this->respondError('Mật khẩu hiện tại không đúng.', 422);
        }
        if (strlen($newPassword) < 6) {
            return $this->respondError('Mật khẩu mới phải có ít nhất 6 ký tự.', 422);
        }

        $db = db_connect();
        $db->table('users')->where('id', (int) $user['id'])->update([
            'password_hash' => password_hash($newPassword, PASSWORD_DEFAULT),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        return $this->respondSuccess(null, 'Đổi mật khẩu thành công.');
    }
}
