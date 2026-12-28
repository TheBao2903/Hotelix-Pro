<?php

namespace App\Modules\Auth\Controllers;

use App\Core\BaseController;
use App\Modules\Auth\Services\AuthService;
use CodeIgniter\HTTP\ResponseInterface;

class StaffAdminController extends BaseController
{
    public function index(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $db = db_connect();
        $builder = $db->table('users')
            ->where('hotel_id', $hotelId)
            ->where('role !=', 'super_admin');

        $q = trim((string) ($this->request->getGet('q') ?? ''));
        if ($q !== '') {
            $builder->groupStart()
                ->like('full_name', $q)
                ->orLike('username', $q)
                ->orLike('email', $q)
                ->orLike('phone', $q)
                ->orLike('employee_code', $q)
                ->groupEnd();
        }

        $role = trim((string) ($this->request->getGet('role') ?? ''));
        if ($role !== '' && $role !== 'all') {
            $builder->groupStart()
                ->where('role', $role)
                ->orLike('roles', '"' . $role . '"')
                ->groupEnd();
        }

        $department = trim((string) ($this->request->getGet('department') ?? ''));
        if ($department !== '' && $department !== 'all') {
            $builder->where('department_code', $department);
        }

        $users = $builder->orderBy('id', 'ASC')->get()->getResultArray();

        $data = array_map(static function (array $u): array {
            $roles = AuthService::rolesForUser($u);
            return [
                'id' => (string) $u['id'],
                'employeeCode' => $u['employee_code'] ?: ('HTX' . str_pad((string) $u['id'], 3, '0', STR_PAD_LEFT)),
                'username' => $u['username'],
                'fullName' => $u['full_name'],
                'role' => $roles[0] ?? $u['role'],
                'roles' => $roles,
                'departmentCode' => $u['department_code'] ?? AuthService::departmentForRoles($roles),
                'phone' => $u['phone'] ?? '',
                'email' => $u['email'],
                'shift' => $u['shift'] ?: 'Ca Ngày (07:00 - 16:00)',
                'address' => $u['address'] ?? '',
                'avatar' => $u['avatar'] ?? '',
                'lastLogin' => $u['last_login_at'] ?? null,
                'isActive' => (bool) (int) $u['is_active'],
                'joinedDate' => $u['hire_date'] ?: substr((string) ($u['created_at'] ?? date('Y-m-d')), 0, 10),
            ];
        }, $users);

        return $this->respondSuccess($data, 'Lấy danh sách nhân sự thành công.');
    }

    public function create(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $current = $this->getCurrentUser();
        $input = $this->getRequestPayload();

        $username = trim((string) ($input['username'] ?? ''));
        $email = trim((string) ($input['email'] ?? ''));
        $fullName = trim((string) ($input['fullName'] ?? $input['full_name'] ?? ''));
        $password = (string) ($input['password'] ?? 'Hotelix@2026');
        $roles = AuthService::normalizeRoles($input['roles'] ?? null, isset($input['role']) ? (string) $input['role'] : 'front_desk', false);
        if (empty($roles)) {
            return $this->respondError('Vui lòng chọn ít nhất một vai trò hợp lệ.', 422);
        }
        if (in_array('hotel_owner', $roles, true)) {
            return $this->respondError('Không thể cấp thêm vai trò Chủ khách sạn.', 403);
        }
        if (!$this->isTopAdmin($current) && in_array('manager', $roles, true)) {
            return $this->respondError('Chỉ Chủ khách sạn mới được phân vai trò Quản lý.', 403);
        }
        $role = $roles[0];
        $department = AuthService::departmentForRoles($roles);

        if ($username === '' || $fullName === '' || $email === '') {
            return $this->respondError('Vui lòng điền đầy đủ tài khoản, họ tên và email.', 422);
        }

        $db = db_connect();
        if ($db->table('users')->where('username', $username)->countAllResults() > 0) {
            return $this->respondError("Tên tài khoản '{$username}' đã tồn tại.", 422);
        }
        if ($db->table('users')->where('email', $email)->countAllResults() > 0) {
            return $this->respondError("Email '{$email}' đã tồn tại.", 422);
        }

        $employeeCode = trim((string) ($input['employeeCode'] ?? ''));
        if ($employeeCode === '') {
            $maxId = (int) ($db->table('users')->selectMax('id')->get()->getRow()->id ?? 0);
            $employeeCode = 'HTX' . str_pad((string) ($maxId + 1), 3, '0', STR_PAD_LEFT);
        }

        $now = date('Y-m-d H:i:s');
        $hireDate = trim((string) ($input['joinedDate'] ?? date('Y-m-d')));
        $isActive = isset($input['isActive']) ? ((int) $input['isActive'] ? 1 : 0) : 1;

        $db->table('users')->insert([
            'hotel_id' => $hotelId,
            'employee_code' => $employeeCode,
            'username' => $username,
            'email' => $email,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'full_name' => $fullName,
            'phone' => trim((string) ($input['phone'] ?? '')),
            'role' => $role,
            'roles' => json_encode($roles, JSON_UNESCAPED_UNICODE),
            'department_code' => $department,
            'shift' => trim((string) ($input['shift'] ?? 'Ca Ngày (07:00 - 16:00)')),
            'hire_date' => $hireDate,
            'address' => trim((string) ($input['address'] ?? '')),
            'is_active' => $isActive,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $newId = (string) $db->insertID();
        return $this->respondSuccess([
            'id' => $newId,
            'employeeCode' => $employeeCode,
            'username' => $username,
            'fullName' => $fullName,
            'role' => $role,
            'roles' => $roles,
            'departmentCode' => $department,
            'email' => $email,
            'phone' => trim((string) ($input['phone'] ?? '')),
            'isActive' => (bool) $isActive,
            'joinedDate' => $hireDate,
        ], "Đã tạo tài khoản cho nhân sự {$fullName}.", 201);
    }

    public function update($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $id = (int) $id;
        if ($id <= 0) {
            return $this->respondError('ID nhân sự không hợp lệ.', 400);
        }

        $db = db_connect();
        $user = $db->table('users')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();
        if (!$user) {
            return $this->respondError('Không tìm thấy nhân sự.', 404);
        }

        $input = $this->getRequestPayload();
        $current = $this->getCurrentUser();
        $existingRoles = AuthService::rolesForUser($user);
        $isOwner = in_array('hotel_owner', $existingRoles, true);

        if (!$this->canManageTarget($current, $user)) {
            return $this->respondError('Chỉ Chủ khách sạn mới được chỉnh sửa tài khoản Chủ khách sạn hoặc Quản lý.', 403);
        }

        $update = ['updated_at' => date('Y-m-d H:i:s')];
        if (isset($input['fullName'])) {
            $update['full_name'] = trim((string) $input['fullName']);
        }
        if (isset($input['phone'])) {
            $update['phone'] = trim((string) $input['phone']);
        }
        if (isset($input['email'])) {
            $email = trim((string) $input['email']);
            if ($email !== '' && $email !== $user['email']) {
                if ($db->table('users')->where('email', $email)->where('id !=', $id)->countAllResults() > 0) {
                    return $this->respondError("Email '{$email}' đã được sử dụng.", 422);
                }
                $update['email'] = $email;
            }
        }
        if (array_key_exists('roles', $input) || isset($input['role'])) {
            $nextRoles = AuthService::normalizeRoles($input['roles'] ?? null, isset($input['role']) ? (string) $input['role'] : null, false);
            if (empty($nextRoles)) {
                return $this->respondError('Nhân sự cần ít nhất một vai trò hợp lệ.', 422);
            }
            if ($isOwner && !in_array('hotel_owner', $nextRoles, true)) {
                return $this->respondError('Không thể gỡ quyền Chủ khách sạn.', 403);
            }
            if (!$isOwner && in_array('hotel_owner', $nextRoles, true)) {
                return $this->respondError('Không thể cấp thêm vai trò Chủ khách sạn.', 403);
            }
            if (!$this->isTopAdmin($current) && in_array('manager', $nextRoles, true)) {
                return $this->respondError('Chỉ Chủ khách sạn mới được phân vai trò Quản lý.', 403);
            }
            $update['role'] = $nextRoles[0];
            $update['roles'] = json_encode($nextRoles, JSON_UNESCAPED_UNICODE);
            $update['department_code'] = AuthService::departmentForRoles($nextRoles);
            if ($nextRoles !== $existingRoles && (!$current || (int) $current['id'] !== $id)) {
                $db->table('auth_sessions')->where('user_id', $id)->delete();
            }
        }
        if (isset($input['shift'])) {
            $update['shift'] = trim((string) $input['shift']);
        }
        if (isset($input['address'])) {
            $update['address'] = trim((string) $input['address']);
        }
        if (isset($input['isActive'])) {
            $update['is_active'] = (int) $input['isActive'] ? 1 : 0;
        }
        if (!empty($input['password'])) {
            $update['password_hash'] = password_hash((string) $input['password'], PASSWORD_DEFAULT);
        }

        $db->table('users')->where('hotel_id', $hotelId)->where('id', $id)->update($update);
        $fresh = $db->table('users')->where('id', $id)->get()->getRowArray();

        return $this->respondSuccess(AuthService::present($fresh), 'Cập nhật nhân sự thành công.');
    }

    public function delete($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $id = (int) $id;
        $current = $this->getCurrentUser();

        if ($id <= 0) {
            return $this->respondError('ID nhân sự không hợp lệ.', 400);
        }
        if ($current && (int) $current['id'] === $id) {
            return $this->respondError('Không thể tự xóa tài khoản đang đăng nhập.', 403);
        }

        $db = db_connect();
        $user = $db->table('users')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();
        if (!$user) {
            return $this->respondError('Không tìm thấy nhân sự.', 404);
        }
        if (AuthService::userHasAnyRole($user, ['hotel_owner'])) {
            return $this->respondError('Không thể xóa tài khoản Chủ khách sạn.', 403);
        }
        if (!$this->canManageTarget($current, $user)) {
            return $this->respondError('Chỉ Chủ khách sạn mới được xóa tài khoản Quản lý.', 403);
        }

        $db->table('auth_sessions')->where('user_id', $id)->delete();
        $db->table('users')->where('hotel_id', $hotelId)->where('id', $id)->delete();

        return $this->respondSuccess(null, 'Đã xóa tài khoản nhân sự.');
    }

    public function toggleStatus($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $id = (int) $id;
        $current = $this->getCurrentUser();
        if ($current && (int) $current['id'] === $id) {
            return $this->respondError('Không thể tự khóa tài khoản đang đăng nhập.', 403);
        }
        $db = db_connect();
        $user = $db->table('users')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();

        if (!$user) {
            return $this->respondError('Không tìm thấy nhân sự.', 404);
        }
        if (AuthService::userHasAnyRole($user, ['hotel_owner'])) {
            return $this->respondError('Không thể khóa tài khoản Chủ khách sạn.', 403);
        }
        if (!$this->canManageTarget($current, $user)) {
            return $this->respondError('Chỉ Chủ khách sạn mới được khóa hoặc mở khóa tài khoản Quản lý.', 403);
        }

        $next = (int) $user['is_active'] ? 0 : 1;
        $db->table('users')->where('id', $id)->update([
            'is_active' => $next,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        if ($next === 0) {
            $db->table('auth_sessions')->where('user_id', $id)->delete();
        }

        return $this->respondSuccess(['id' => (string) $id, 'isActive' => (bool) $next], $next ? 'Đã kích hoạt tài khoản.' : 'Đã tạm khóa tài khoản.');
    }

    public function resetPassword($id = null): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $id = (int) $id;
        $current = $this->getCurrentUser();
        $input = $this->getRequestPayload();
        $password = trim((string) ($input['password'] ?? 'Hotelix@' . date('Y')));

        if (strlen($password) < 6) {
            return $this->respondError('Mật khẩu mới tối thiểu 6 ký tự.', 422);
        }

        $db = db_connect();
        $user = $db->table('users')->where('hotel_id', $hotelId)->where('id', $id)->get()->getRowArray();
        if (!$user) {
            return $this->respondError('Không tìm thấy nhân sự.', 404);
        }
        if (!$this->canManageTarget($current, $user)) {
            return $this->respondError('Chỉ Chủ khách sạn mới được đặt lại mật khẩu của Chủ khách sạn hoặc Quản lý.', 403);
        }

        $db->table('users')->where('id', $id)->update([
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        $db->table('auth_sessions')->where('user_id', $id)->delete();

        return $this->respondSuccess(['id' => (string) $id, 'password' => $password], 'Đã đặt lại mật khẩu thành công.');
    }

    public function batchAction(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $input = $this->getRequestPayload();
        $action = trim((string) ($input['action'] ?? ''));
        $ids = is_array($input['ids'] ?? null) ? array_map('intval', $input['ids']) : [];

        if (empty($ids)) {
            return $this->respondError('Vui lòng chọn ít nhất một tài khoản.', 422);
        }

        $current = $this->getCurrentUser();
        $db = db_connect();
        $eligible = $db->table('users')
            ->select('id, role, roles')
            ->where('hotel_id', $hotelId)
            ->whereIn('id', $ids)
            ->get()
            ->getResultArray();
        $safeIds = [];
        foreach ($eligible as $row) {
            if (AuthService::userHasAnyRole($row, ['hotel_owner'])) {
                continue;
            }
            if (!$this->canManageTarget($current, $row)) {
                continue;
            }
            $safeIds[] = (int) $row['id'];
        }

        if (empty($safeIds)) {
            return $this->respondError('Không có tài khoản hợp lệ để thao tác.', 422);
        }

        $now = date('Y-m-d H:i:s');
        if ($action === 'lock') {
            $db->table('users')->whereIn('id', $safeIds)->update(['is_active' => 0, 'updated_at' => $now]);
            $db->table('auth_sessions')->whereIn('user_id', $safeIds)->delete();
            return $this->respondSuccess(null, 'Đã tạm khóa ' . count($safeIds) . ' tài khoản.');
        }
        if ($action === 'activate') {
            $db->table('users')->whereIn('id', $safeIds)->update(['is_active' => 1, 'updated_at' => $now]);
            return $this->respondSuccess(null, 'Đã kích hoạt ' . count($safeIds) . ' tài khoản.');
        }
        if ($action === 'change_shift') {
            $shift = trim((string) ($input['shift'] ?? ''));
            if ($shift === '') {
                return $this->respondError('Vui lòng chọn ca trực mới.', 422);
            }
            $db->table('users')->whereIn('id', $safeIds)->update(['shift' => $shift, 'updated_at' => $now]);
            return $this->respondSuccess(null, 'Đã cập nhật ca trực cho ' . count($safeIds) . ' nhân sự.');
        }
        if ($action === 'delete') {
            $db->table('auth_sessions')->whereIn('user_id', $safeIds)->delete();
            $db->table('users')->whereIn('id', $safeIds)->delete();
            return $this->respondSuccess(null, 'Đã xóa ' . count($safeIds) . ' tài khoản.');
        }

        return $this->respondError('Thao tác hàng loạt không hợp lệ.', 400);
    }

    public function getPermissions(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $rows = db_connect()->table('role_permissions')->where('hotel_id', $hotelId)->get()->getResultArray();
        $matrix = [];
        foreach ($rows as $row) {
            $matrix[$row['role']] = json_decode((string) $row['permissions'], true) ?? [];
        }
        return $this->respondSuccess(['permissions' => $matrix], 'Lấy ma trận phân quyền thành công.');
    }

    public function savePermissions(): ResponseInterface
    {
        $hotelId = $this->getCurrentHotelId();
        $current = $this->getCurrentUser();
        $isTop = $this->isTopAdmin($current);
        $input = $this->getRequestPayload();
        $permissions = is_array($input['permissions'] ?? null) ? $input['permissions'] : $input;
        $db = db_connect();
        $now = date('Y-m-d H:i:s');

        foreach ($permissions as $role => $keys) {
            $roleStr = (string) $role;
            if (!in_array($roleStr, AuthService::STAFF_ROLES, true) || !is_array($keys)) {
                continue;
            }
            if (in_array($roleStr, ['super_admin', 'hotel_owner'], true)) {
                continue;
            }
            if (!$isTop && $roleStr === 'manager') {
                continue;
            }
            $encoded = json_encode(array_values($keys), JSON_UNESCAPED_UNICODE);
            $exist = $db->table('role_permissions')
                ->where('hotel_id', $hotelId)
                ->where('role', $roleStr)
                ->get()
                ->getRowArray();

            if ($exist) {
                $db->table('role_permissions')->where('id', $exist['id'])->update([
                    'permissions' => $encoded,
                    'updated_at' => $now,
                ]);
            } else {
                $db->table('role_permissions')->insert([
                    'hotel_id' => $hotelId,
                    'role' => $roleStr,
                    'permissions' => $encoded,
                    'updated_at' => $now,
                ]);
            }
        }

        return $this->respondSuccess(['permissions' => $permissions], 'Lưu ma trận phân quyền thành công.');
    }

    private function isTopAdmin(?array $actor): bool
    {
        return $actor !== null && AuthService::userHasAnyRole($actor, ['super_admin', 'hotel_owner']);
    }

    private function canManageTarget(?array $actor, array $target): bool
    {
        if ($this->isTopAdmin($actor)) {
            return true;
        }
        return !AuthService::userHasAnyRole($target, ['super_admin', 'hotel_owner', 'manager']);
    }
}
