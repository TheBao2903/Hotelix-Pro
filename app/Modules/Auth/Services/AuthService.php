<?php

namespace App\Modules\Auth\Services;

final class AuthService
{
    public const STAFF_ROLES = [
        'super_admin',
        'hotel_owner',
        'manager',
        'front_desk',
        'housekeeping',
        'fnb',
        'maintenance',
        'spa',
        'accounting',
    ];

    public const DEPARTMENTS = [
        'front_desk',
        'housekeeping',
        'fnb',
        'maintenance',
        'spa',
    ];

    public const ALL_FEATURES = [
        'dashboard',
        'operations',
        'reservations',
        'rooms',
        'tables',
        'services',
        'qr_studio',
        'finance',
        'vouchers',
        'content',
        'staff',
        'settings',
    ];

    public const DEFAULT_ROLE_PERMISSIONS = [
        'super_admin' => self::ALL_FEATURES,
        'hotel_owner' => self::ALL_FEATURES,
        'manager' => self::ALL_FEATURES,
        'front_desk' => ['dashboard', 'operations', 'reservations', 'rooms', 'tables', 'services', 'qr_studio', 'finance', 'content'],
        'housekeeping' => ['operations', 'rooms', 'tables'],
        'fnb' => ['operations', 'tables', 'services'],
        'maintenance' => ['operations', 'rooms'],
        'spa' => ['operations', 'services'],
        'accounting' => ['dashboard', 'reservations', 'rooms', 'tables', 'finance'],
    ];

    public static function rolesForUser(array $user): array
    {
        $raw = $user['roles'] ?? null;
        $list = [];
        if (is_array($raw)) {
            $list = $raw;
        } elseif (is_string($raw) && trim($raw) !== '') {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                $list = $decoded;
            }
        }

        $clean = [];
        foreach ($list as $item) {
            $r = strtolower(trim((string) $item));
            if ($r !== '' && in_array($r, self::STAFF_ROLES, true) && !in_array($r, $clean, true)) {
                $clean[] = $r;
            }
        }

        $primary = strtolower(trim((string) ($user['role'] ?? '')));
        if (empty($clean) && $primary !== '' && in_array($primary, self::STAFF_ROLES, true)) {
            $clean[] = $primary;
        }
        if (empty($clean)) {
            $clean[] = 'front_desk';
        }

        return $clean;
    }

    public static function normalizeRoles($rolesInput, ?string $fallbackRole = null, bool $allowSuperAdmin = false): array
    {
        $items = [];
        if (is_array($rolesInput)) {
            $items = $rolesInput;
        } elseif (is_string($rolesInput) && trim($rolesInput) !== '') {
            $items = [trim($rolesInput)];
        } elseif ($fallbackRole !== null && trim($fallbackRole) !== '') {
            $items = [trim($fallbackRole)];
        }

        $clean = [];
        foreach ($items as $item) {
            $r = strtolower(trim((string) $item));
            if ($r === '' || !in_array($r, self::STAFF_ROLES, true)) {
                continue;
            }
            if (!$allowSuperAdmin && $r === 'super_admin') {
                continue;
            }
            if (!in_array($r, $clean, true)) {
                $clean[] = $r;
            }
        }

        usort($clean, static function (string $a, string $b): int {
            $order = array_flip(self::STAFF_ROLES);
            return ($order[$a] ?? 99) <=> ($order[$b] ?? 99);
        });

        return $clean;
    }

    public static function userHasAnyRole(array $user, array $allowedRoles): bool
    {
        $roles = self::rolesForUser($user);
        if (in_array('super_admin', $roles, true)) {
            return true;
        }
        foreach ($roles as $r) {
            if (in_array($r, $allowedRoles, true)) {
                return true;
            }
        }
        return false;
    }

    public static function departmentForRole(string $role): ?string
    {
        $normalized = strtolower(trim($role));
        return in_array($normalized, self::DEPARTMENTS, true) ? $normalized : null;
    }

    public static function departmentForRoles(array $roles): ?string
    {
        foreach ($roles as $r) {
            $dept = self::departmentForRole((string) $r);
            if ($dept !== null) {
                return $dept;
            }
        }
        return null;
    }

    public static function permissionsForUser(array $user): array
    {
        $roles = self::rolesForUser($user);
        if (in_array('super_admin', $roles, true) || in_array('hotel_owner', $roles, true)) {
            return self::ALL_FEATURES;
        }

        $hotelId = isset($user['hotel_id']) ? (int) $user['hotel_id'] : 0;
        $dbMap = [];
        if ($hotelId > 0) {
            try {
                $rows = db_connect()->table('role_permissions')
                    ->where('hotel_id', $hotelId)
                    ->whereIn('role', $roles)
                    ->get()
                    ->getResultArray();
                foreach ($rows as $row) {
                    if (!empty($row['permissions'])) {
                        $decoded = json_decode((string) $row['permissions'], true);
                        if (is_array($decoded)) {
                            $dbMap[(string) $row['role']] = array_values(array_unique(array_map('strval', $decoded)));
                        }
                    }
                }
            } catch (\Throwable $e) {
            }
        }

        $merged = [];
        foreach ($roles as $role) {
            $perms = $dbMap[$role] ?? (self::DEFAULT_ROLE_PERMISSIONS[$role] ?? ['dashboard', 'operations']);
            foreach ($perms as $p) {
                $merged[$p] = true;
            }
        }

        return array_keys($merged);
    }

    public static function bearer($request): string
    {
        return preg_match('/^Bearer ([a-f0-9]{64})$/D', $request->getHeaderLine('Authorization'), $m) ? $m[1] : '';
    }

    public static function user($request): ?array
    {
        $token = self::bearer($request);
        if ($token === '') {
            return null;
        }

        return db_connect()->table('auth_sessions s')
            ->select('u.*')
            ->join('users u', 'u.id = s.user_id')
            ->where('s.token_hash', hash('sha256', $token))
            ->where('s.expires_at >', gmdate('Y-m-d H:i:s'))
            ->where('u.is_active', 1)
            ->get()
            ->getRowArray();
    }

    public static function present(array $user): array
    {
        $roles = self::rolesForUser($user);
        return [
            'id' => (string) $user['id'],
            'hotelId' => isset($user['hotel_id']) ? (int) $user['hotel_id'] : null,
            'employeeCode' => $user['employee_code'] ?? '',
            'username' => $user['username'],
            'fullName' => $user['full_name'],
            'email' => $user['email'],
            'phone' => $user['phone'] ?? '',
            'role' => $roles[0] ?? ($user['role'] ?? 'front_desk'),
            'roles' => $roles,
            'departmentCode' => $user['department_code'] ?? '',
            'shift' => $user['shift'] ?? '',
            'avatar' => $user['avatar'] ?? '',
            'permissions' => self::permissionsForUser($user),
        ];
    }
}
