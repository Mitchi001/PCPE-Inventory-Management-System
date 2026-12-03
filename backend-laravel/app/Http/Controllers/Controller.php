<?php

namespace App\Http\Controllers;

use App\Services\SettingsAuthSchemaPrerequisites;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

abstract class Controller
{
    protected function authenticatedUserId(Request $request): int
    {
        $sessionUserId = (int) $request->session()->get('user_id', 0);
        if ($sessionUserId > 0) {
            if (Schema::hasColumn('user', 'status_id') && (int) DB::table('user')->where('user_id', $sessionUserId)->value('status_id') !== 16) return 0;
            return $sessionUserId;
        }

        return (int) ($this->apiTokenUser($request)->user_id ?? 0);
    }

    protected function authenticatedUserTypeId(Request $request): int
    {
        $sessionUserTypeId = (int) $request->session()->get('user_type_id', 0);
        if ($sessionUserTypeId > 0) {
            if (Schema::hasColumn('user', 'user_type_id')) return (int) DB::table('user')->where('user_id', $this->authenticatedUserId($request))->value('user_type_id');
            return $sessionUserTypeId;
        }

        return (int) ($this->apiTokenUser($request)->user_type_id ?? 0);
    }

    protected function normalizedUserType(Request $request): string
    {
        if (Schema::hasTable('user_type') && Schema::hasColumn('user', 'user_type_id')) {
            $role = DB::table('user_type')->where('user_type_id', $this->authenticatedUserTypeId($request))->value('role');
            if ($role) return strtolower(trim($role));
        }
        $sessionUserType = strtolower(trim((string) $request->session()->get('user_type', '')));
        if ($sessionUserType !== '') {
            return $sessionUserType;
        }

        return strtolower(trim((string) ($this->apiTokenUser($request)->user_type ?? '')));
    }

    protected function apiTokenUser(Request $request): ?object
    {
        $token = trim((string) $request->bearerToken());
        if ($token === '') {
            return null;
        }

        app(SettingsAuthSchemaPrerequisites::class)->assertScannerTokens();

        return DB::table('scanner_api_token as sat')
            ->join('user as u', 'sat.user_id', '=', 'u.user_id')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->when(Schema::hasColumn('user', 'status_id'), fn ($query) => $query->where('u.status_id', 16))
            ->where('sat.token_hash', hash('sha256', $token))
            ->where(function ($query) {
                $query->whereNull('sat.expires_at')
                    ->orWhere('sat.expires_at', '>', now());
            })
            ->first([
                'u.user_id',
                'u.user_type_id',
                'ut.role as user_type',
            ]);
    }

    protected function isManager(Request $request): bool
    {
        return $this->roleCan($request, 'accountability.manage');
    }

    protected function ensureAuthenticated(Request $request, string $message = 'Unauthorized'): ?JsonResponse
    {
        if ($this->authenticatedUserId($request) <= 0) {
            return response()->json(['message' => $message], 401);
        }

        return null;
    }

    protected function roleCan(Request $request, string $capability): bool
    {
        $role = preg_replace('/[\s_-]+/', ' ', $this->normalizedUserType($request));
        $roleId = $this->authenticatedUserTypeId($request);

        if ($role === '' && $roleId > 0) {
            $role = match ($roleId) {
                1 => 'admin',
                2 => 'property custodian',
                3 => 'end user',
                4 => 'clerk inventory',
                default => '',
            };
        }

        $permissions = [
            'admin' => [
                'users.manage',
                'permissions.manage',
                'reference_data.manage',
                'settings.manage',
                'audit.view',
            ],
            'clerk inventory' => [
                'inventory_sessions.manage',
                'inventory_sessions.join',
                'inventory_counts.scan',
                'inventory_counts.preview',
                'discrepancies.record',
                'verification.manage',
                'inventory_reports.generate',
            ],
            'property custodian' => [
                'assets.manage',
                'qr.manage',
                'accountability.manage',
                'accountability.review',
                'transfer_return.review',
                'discrepancies.review',
                'lifecycle_alerts.view',
                'inspection.assign',
                'inventory_reports.generate',
            ],
            'end user' => [
                'own_assets.view',
                'requests.submit',
                'notifications.view',
            ],
            'technician' => [
                'asset_info.view',
                'maintenance.assigned.view',
                'maintenance.perform',
                'maintenance.status.update',
            ],
            'head technician it' => [
                'users.manage',
                'asset_info.view',
                'maintenance.coordinate',
                'maintenance.assigned.view',
                'maintenance.status.update',
            ],
            'head technician non it' => [
                'users.manage',
                'asset_info.view',
                'maintenance.coordinate',
                'maintenance.assigned.view',
                'maintenance.status.update',
            ],
            'inspector' => [
                'asset_info.view',
                'inspection.assigned.view',
                'inspection.perform',
                'inspection.history.view',
                'discrepancies.review',
            ],
        ];

        $page = [
            'assets.manage' => 'assets', 'qr.manage' => 'propertytags', 'accountability.manage' => 'issuance',
            'inventory_reports.generate' => 'reports', 'reference_data.manage' => 'datamanagement',
            'users.manage' => 'users', 'inspection.assign' => 'inspections', 'lifecycle_alerts.view' => 'alerts',
        ][$capability] ?? null;
        if ($page) {
            $this->ensureUserFeaturePermissionsTable();
            $this->ensureRoleFeaturePermissionsTable();
            foreach ([['user_feature_permission', 'user_id', $this->authenticatedUserId($request)], ['user_type_feature_permission', 'user_type_id', $roleId]] as [$table, $key, $id]) {
                if (Schema::hasTable($table) && DB::table($table)->where($key, $id)->where('page', $page)->where('enabled', 0)->exists()) return false;
            }
        }
        return in_array($capability, $permissions[$role] ?? [], true);
    }

    protected function ensureCan(Request $request, string $capability, string $message = 'Forbidden'): ?JsonResponse
    {
        $authGuard = $this->ensureAuthenticated($request);
        if ($authGuard !== null) {
            return $authGuard;
        }

        if (!$this->roleCan($request, $capability)) {
            return response()->json(['message' => $message], 403);
        }

        return null;
    }

    protected function ensureManager(Request $request, string $message = 'Forbidden'): ?JsonResponse
    {
        $authGuard = $this->ensureAuthenticated($request);
        if ($authGuard !== null) {
            return $authGuard;
        }

        if (!$this->isManager($request)) {
            return response()->json(['message' => $message], 403);
        }

        return null;
    }

    protected function ensureRoleFeaturePermissionsTable(): void
    {
        app(SettingsAuthSchemaPrerequisites::class)->assertRolePermissions();
    }

    protected function ensureUserFeaturePermissionsTable(): void
    {
        app(SettingsAuthSchemaPrerequisites::class)->assertUserPermissions();
    }

    protected function disabledFeaturePagesForRole(int $userTypeId): array
    {
        if ($userTypeId <= 0) {
            return [];
        }

        $this->ensureRoleFeaturePermissionsTable();

        return DB::table('user_type_feature_permission')
            ->where('user_type_id', $userTypeId)
            ->where('enabled', 0)
            ->pluck('page')
            ->map(fn ($page) => (string) $page)
            ->values()
            ->all();
    }

    protected function disabledFeaturePagesForUser(int $userId, int $userTypeId): array
    {
        if ($userId <= 0) {
            return [];
        }

        $this->ensureUserFeaturePermissionsTable();

        $userPages = DB::table('user_feature_permission')
            ->where('user_id', $userId)
            ->where('enabled', 0)
            ->pluck('page')
            ->map(fn ($page) => (string) $page)
            ->all();
        return array_values(array_unique(array_merge($userPages, $this->disabledFeaturePagesForRole($userTypeId))));
    }

    protected function hashPassword(string $password): string
    {
        return Hash::make($password);
    }

    protected function verifyStoredPassword(string $plainPassword, ?string $storedPassword): bool
    {
        if (!is_string($storedPassword) || trim($storedPassword) === '') {
            return false;
        }

        return $this->looksLikePasswordHash($storedPassword)
            ? Hash::check($plainPassword, $storedPassword)
            : hash_equals($storedPassword, $plainPassword);
    }

    protected function passwordNeedsRehash(?string $storedPassword): bool
    {
        if (!is_string($storedPassword) || trim($storedPassword) === '') {
            return true;
        }

        if (!$this->looksLikePasswordHash($storedPassword)) {
            return true;
        }

        return Hash::needsRehash($storedPassword);
    }

    protected function upgradeLegacyPassword(
        string $table,
        string $primaryKeyColumn,
        int $recordId,
        string $plainPassword,
        ?string $storedPassword
    ): void {
        if ($recordId <= 0) {
            return;
        }

        if (!$this->verifyStoredPassword($plainPassword, $storedPassword)) {
            return;
        }

        if (!$this->passwordNeedsRehash($storedPassword)) {
            return;
        }

        DB::table($table)
            ->where($primaryKeyColumn, $recordId)
            // A reset or user change may have replaced the verified value since
            // it was read. A compatibility rehash must never overwrite it.
            ->where('password', $storedPassword)
            ->update(['password' => $this->hashPassword($plainPassword)]);
    }

    protected function looksLikePasswordHash(?string $value): bool
    {
        if (!is_string($value) || trim($value) === '') {
            return false;
        }

        return preg_match('/^\$2y\$/', $value) === 1
            || preg_match('/^\$argon2(id|i)\$/', $value) === 1;
    }
}
