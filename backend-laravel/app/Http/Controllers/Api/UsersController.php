<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AccountAudit;
use App\Services\AccountCredentialStatus;
use App\Services\FundTechnicianPrerequisites;
use App\Services\WorkflowAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class UsersController extends Controller
{
    private const MANAGEABLE_FEATURE_PAGES = [
        'dashboard',
        'assets',
        'issuance',
        'inventorySessions',
        'inspections',
        'reports',
        'alerts',
        'propertytags',
        'endusers',
        'datamanagement',
        'clerkInventorySessions',
        'physicalCount',
        'scannedAssets',
        'discrepancyPreview',
        'physicalCountReview',
        'discrepancyValidation',
        'conditionVerification',
        'disposalVerification',
        'notifications',
        'technicianDashboard',
        'maintenance',
        'maintenanceWork',
        'maintenanceRequests',
        'maintenanceCalendar',
        'maintenanceAssigned',
        'maintenanceWorkload',
        'inspectorAssigned',
        'inspectorScan',
        'inspectorHistory',
        'overview',
        'documents',
        'requests',
        'profile',
        'settings',
    ];

    public function index(Request $request): JsonResponse
    {
        if ($request->query('mode') === 'responsibilities') {
            if ($guard = $this->ensureUserManager($request)) return $guard;
            $target = $this->targetUserManagementRow((int) $request->query('user_id'));
            if ($guard = $this->ensureCanManageTargetUser($request, (int) $request->query('user_id'), (string) ($target->user_type ?? ''), (string) ($target->technician_specialization ?? ''))) return $guard;
            return response()->json(\App\Services\AccountPolicy::responsibilities((int) $request->query('user_id')));
        }
        if ($request->query('mode') === 'audit') {
            if ($guard = $this->ensureCan($request, 'audit.view')) return $guard;
            $result = app(\App\Services\AuditTrailQuery::class)->search($request);
            return response()->json([...$result->toArray(), 'role_labels' => DB::table('user_type')->pluck('role', 'user_type_id')]);
        }
        $guard = $this->ensureUserManager($request);
        if ($guard !== null) {
            return $guard;
        }

        $this->ensureTechnicianSpecializationColumn();
        $this->ensureInspectorRole();
        $this->ensureHeadTechnicianRoles();
        $this->ensureRoleFeaturePermissionsTable();
        $this->ensureUserFeaturePermissionsTable();

        $manager = $this->currentUserManagementContext($request);
        $payload = Cache::remember($this->cacheKey('users:index:'.$manager['role'].':'.$manager['specialization']), now()->addSeconds(20), function () use ($manager) {
            $specializationSelect = Schema::hasColumn('user', 'technician_specialization')
                ? "COALESCE(u.technician_specialization, '') AS technician_specialization"
                : "'' AS technician_specialization";

            $usersQuery = DB::table('user as u')
                ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
                ->leftJoin('status as s', 'u.status_id', '=', 's.status_id')
                ->select([
                    'u.user_id',
                    'u.username',
                    'u.first_name',
                    'u.middle_name',
                    'u.last_name',
                    'u.position',
                    DB::raw($specializationSelect),
                    'u.contact_number',
                    'u.email',
                    'u.user_type_id',
                    'ut.role as user_type',
                    'u.status_id',
                    's.status_label',
                ]);

            if (!$manager['is_admin']) {
                $usersQuery->whereRaw("LOWER(COALESCE(ut.role, '')) = 'technician'")
                    ->where('u.technician_specialization', $manager['specialization']);
            }

            $users = $usersQuery->orderBy('u.last_name')
                ->orderBy('u.first_name')
                ->get();

            $rolesQuery = DB::table('user_type')->select(['user_type_id', 'role']);
            if (!$manager['is_admin']) {
                $rolesQuery->where('role', 'Technician');
            }

            return [
                'success' => true,
                'users' => $users,
                'roles' => $rolesQuery
                    ->orderBy('user_type_id')
                    ->get(),
                'stats' => $this->adminStats($users->count()),
                'recent_activity' => $this->recentActivity(),
                'role_permissions' => $this->rolePermissions(),
                'user_permissions' => $this->userPermissions(),
                'total' => $users->count(),
            ];
        });

        // Account rows may be cached; credential state must reflect subsequent
        // self-service password changes immediately, without caching secrets.
        $payload['users'] = app(AccountCredentialStatus::class)->attach($payload['users']);
        return response()->json($payload);
    }

    public function store(Request $request): JsonResponse
    {
        $guard = $this->ensureUserManager($request);
        if ($guard !== null) {
            return $guard;
        }

        $this->ensureTechnicianSpecializationColumn();
        $this->ensureHeadTechnicianRoles();

        return match ((string) $request->input('action', '')) {
            'create' => $this->create($request),
            'update' => $this->update($request),
            'set_status' => $this->setStatus($request),
            'reset_password' => $this->resetPassword($request),
            'update_role_permissions' => $this->updateRolePermissions($request),
            'update_user_permissions' => $this->updateUserPermissions($request),
            'delete' => $this->delete($request),
            default => response()->json(['success' => false, 'error' => 'Invalid action'], 400),
        };
    }

    private function create(Request $request): JsonResponse
    {
        $data = $request->validate([
            'first_name' => ['required', 'string'],
            'middle_name' => ['nullable', 'string'],
            'last_name' => ['required', 'string'],
            'username' => ['required', 'string'],
            'email' => ['nullable', 'string'],
            'position' => ['nullable', 'string'],
            'contact_number' => ['nullable', 'string'],
            'technician_specialization' => ['nullable', 'string'],
            'user_type_id' => ['required', 'integer'],
            'status_id' => ['nullable', 'integer', 'in:16,17'],
        ]);

        if (!DB::table('user_type')->where('user_type_id', (int) $data['user_type_id'])->exists()) {
            return response()->json(['success' => false, 'error' => 'Invalid user role'], 400);
        }

        if (DB::table('user')->where('username', $data['username'])->exists()) {
            return response()->json(['success' => false, 'error' => 'Username already exists'], 400);
        }

        $roleName = $this->roleNameById((int) $data['user_type_id']);
        $technicianSpecialization = $this->normalizedTechnicianSpecialization($data['technician_specialization'] ?? null);
        $headSpecialization = $this->headTechnicianSpecialization($roleName);
        if ($headSpecialization !== null) {
            $technicianSpecialization = $headSpecialization;
        }
        if ($this->isTechnicianLikeRole($roleName) && $technicianSpecialization === null) {
            return response()->json(['success' => false, 'error' => 'Technician type is required for technician users'], 400);
        }
        $guard = $this->ensureCanManageTargetUser($request, null, $roleName, $technicianSpecialization);
        if ($guard !== null) {
            return $guard;
        }

        $temporaryPassword = $this->generateTemporaryPassword();
        $payload = [
            'username' => $data['username'],
            'password' => $this->hashPassword($temporaryPassword),
            'first_name' => $data['first_name'],
            'middle_name' => $data['middle_name'] ?? '',
            'last_name' => $data['last_name'],
            'position' => $data['position'] ?? '',
            'contact_number' => $data['contact_number'] ?? '',
            'email' => $data['email'] ?? '',
            'user_type_id' => (int) $data['user_type_id'],
            'status_id' => (int) ($data['status_id'] ?? 16),
            'profile_image' => 'default_profile.png',
        ];

        if (Schema::hasColumn('user', 'technician_specialization')) {
            $payload['technician_specialization'] = $this->isTechnicianLikeRole($roleName) ? $technicianSpecialization : null;
        }

        $userId = DB::transaction(function () use ($payload, $request) {
            DB::table('user_type')->where('user_type_id', 1)->lockForUpdate()->first();
            $id = DB::table('user')->insertGetId($payload);
            WorkflowAudit::record('User account created', $this->authenticatedUserId($request), [
                'target_user_id' => $id, 'user_type_id' => $payload['user_type_id'], 'status_id' => $payload['status_id'],
                ...AccountCredentialStatus::event('temporary', 'users.create'),
            ]);
            return $id;
        });
        $this->flushUserCaches();

        return response()->json([
            'success' => true,
            'message' => 'User created successfully',
            'user_id' => $userId,
            'temporary_password' => $temporaryPassword,
            'password_status' => app(AccountCredentialStatus::class)->forUser((int) $userId),
        ]);
    }

    private function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'user_id' => ['required', 'integer'],
            'first_name' => ['required', 'string'],
            'middle_name' => ['nullable', 'string'],
            'last_name' => ['required', 'string'],
            'email' => ['nullable', 'string'],
            'position' => ['nullable', 'string'],
            'contact_number' => ['nullable', 'string'],
            'technician_specialization' => ['nullable', 'string'],
            'user_type_id' => ['required', 'integer'],
            'status_id' => ['nullable', 'integer', 'in:16,17'],
        ]);

        $sessionUserId = (int) $request->session()->get('user_id');
        if ((int) $data['user_id'] === $sessionUserId && (int) $data['user_type_id'] !== 1) {
            return response()->json(['success' => false, 'error' => 'You cannot remove your own manager role'], 400);
        }

        if (!DB::table('user_type')->where('user_type_id', (int) $data['user_type_id'])->exists()) {
            return response()->json(['success' => false, 'error' => 'Invalid user role'], 400);
        }

        $roleName = $this->roleNameById((int) $data['user_type_id']);
        $technicianSpecialization = $this->normalizedTechnicianSpecialization($data['technician_specialization'] ?? null);
        $headSpecialization = $this->headTechnicianSpecialization($roleName);
        if ($headSpecialization !== null) {
            $technicianSpecialization = $headSpecialization;
        }
        if ($this->isTechnicianLikeRole($roleName) && $technicianSpecialization === null) {
            return response()->json(['success' => false, 'error' => 'Technician type is required for technician users'], 400);
        }
        $guard = $this->ensureCanManageTargetUser($request, (int) $data['user_id'], $roleName, $technicianSpecialization);
        if ($guard !== null) {
            return $guard;
        }

        $payload = [
            'first_name' => $data['first_name'],
            'middle_name' => $data['middle_name'] ?? '',
            'last_name' => $data['last_name'],
            'email' => $data['email'] ?? '',
            'position' => $data['position'] ?? '',
            'contact_number' => $data['contact_number'] ?? '',
            'user_type_id' => (int) $data['user_type_id'],
            'status_id' => (int) ($data['status_id'] ?? 16),
        ];

        if (Schema::hasColumn('user', 'technician_specialization')) {
            $payload['technician_specialization'] = $this->isTechnicianLikeRole($roleName) ? $technicianSpecialization : null;
        }

        AccountAudit::update((int) $data['user_id'], $this->authenticatedUserId($request), 'User account updated', $payload);
        $this->flushUserCaches();

        return response()->json(['success' => true, 'message' => 'User updated successfully']);
    }

    private function resetPassword(Request $request): JsonResponse
    {
        $userId = (int) $request->input('user_id');
        if ($userId <= 0) {
            return response()->json(['success' => false, 'error' => 'Invalid user ID'], 400);
        }

        $target = $this->targetUserManagementRow($userId);
        $guard = $this->ensureCanManageTargetUser(
            $request,
            $userId,
            (string) ($target->user_type ?? ''),
            (string) ($target->technician_specialization ?? '')
        );
        if ($guard !== null) {
            return $guard;
        }

        $temporaryPassword = $this->generateTemporaryPassword();

        $resetGuard = DB::transaction(function () use ($userId, $temporaryPassword, $request) {
            AccountAudit::lockUser($userId);
            // A target role/specialization may have changed since the first check.
            $lockedTarget = $this->targetUserManagementRow($userId);
            $guard = $this->ensureCanManageTargetUser($request, $userId,
                (string) ($lockedTarget->user_type ?? ''), (string) ($lockedTarget->technician_specialization ?? ''));
            if ($guard !== null) return $guard;
            AccountAudit::update($userId, $this->authenticatedUserId($request), 'User password reset', ['password' => $this->hashPassword($temporaryPassword)], AccountCredentialStatus::event('temporary', 'users.reset_password'));
            return null;
        });
        if ($resetGuard !== null) return $resetGuard;
        $this->flushUserCaches();

        return response()->json([
            'success' => true,
            'message' => 'Password reset successfully',
            'temporary_password' => $temporaryPassword,
            'password_status' => app(AccountCredentialStatus::class)->forUser($userId),
        ]);
    }

    private function delete(Request $request): JsonResponse
    {
        $userId = (int) $request->input('user_id');
        if ($userId <= 0) {
            return response()->json(['success' => false, 'error' => 'Invalid user ID'], 400);
        }

        if ($userId === (int) $request->session()->get('user_id')) {
            return response()->json(['success' => false, 'error' => 'You cannot delete your own account'], 400);
        }

        $target = $this->targetUserManagementRow($userId);
        $guard = $this->ensureCanManageTargetUser(
            $request,
            $userId,
            (string) ($target->user_type ?? ''),
            (string) ($target->technician_specialization ?? '')
        );
        if ($guard !== null) {
            return $guard;
        }

        $this->ensureUserFeaturePermissionsTable();

        DB::transaction(function () use ($userId, $request) {
            DB::table('user_type')->where('user_type_id', 1)->lockForUpdate()->first();
            abort_unless(DB::table('user')->where('user_id', $userId)->lockForUpdate()->first(), 404, 'User not found');
            \App\Services\AccountPolicy::guardChange(DB::table('user')->where('user_id', $userId)->first(), ['status_id' => 17], $this->authenticatedUserId($request));
            foreach ([['accountability_document', 'issued_to_user_id'], ['inspection_assignment', 'assigned_to_user_id'], ['asset_maintenance_log', 'requested_by_user_id'], ['asset_maintenance_log', 'technician_user_id'], ['audit_trail', 'user_id']] as [$table, $column]) {
                abort_if(Schema::hasColumn($table, $column) && DB::table($table)->where($column, $userId)->exists(), 409, 'This account has linked records. Deactivate it to preserve its history.');
            }
            DB::table('user_feature_permission')->where('user_id', $userId)->delete();
            DB::table('user')->where('user_id', $userId)->delete();
            WorkflowAudit::record('User account deleted', $this->authenticatedUserId($request), ['target_user_id' => $userId]);
        });
        $this->flushUserCaches();

        return response()->json(['success' => true, 'message' => 'User deleted successfully']);
    }

    private function updateRolePermissions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'user_type_id' => ['required', 'integer'],
            'disabled_pages' => ['nullable', 'array'],
            'disabled_pages.*' => ['string'],
        ]);

        $userTypeId = (int) $data['user_type_id'];
        $roleName = $this->roleNameById($userTypeId);
        $manager = $this->currentUserManagementContext($request);

        if ($roleName === '') {
            return response()->json(['success' => false, 'error' => 'Invalid user role'], 400);
        }

        if (!$manager['is_admin']) {
            return response()->json(['success' => false, 'error' => 'Only Admin can update role-wide functions'], 403);
        }

        if (strtolower($roleName) === 'admin') {
            return response()->json(['success' => false, 'error' => 'Admin functions cannot be disabled'], 400);
        }

        $disabledPages = collect($data['disabled_pages'] ?? [])
            ->map(fn ($page) => trim((string) $page))
            ->filter(fn ($page) => in_array($page, self::MANAGEABLE_FEATURE_PAGES, true))
            ->unique()
            ->values()
            ->all();

        $this->ensureRoleFeaturePermissionsTable();

        DB::transaction(function () use ($userTypeId, $disabledPages, $request) {
            $before = DB::table('user_type_feature_permission')->where('user_type_id', $userTypeId)->where('enabled', 0)->pluck('page')->sort()->values()->all();
            DB::table('user_type_feature_permission')
                ->where('user_type_id', $userTypeId)
                ->delete();

            foreach ($disabledPages as $page) {
                DB::table('user_type_feature_permission')->insert([
                    'user_type_id' => $userTypeId,
                    'page' => $page,
                    'enabled' => 0,
                ]);
            }
            $after = collect($disabledPages)->sort()->values()->all();
            if ($before !== $after) WorkflowAudit::record('Role permissions updated', $this->authenticatedUserId($request), [
                'target_user_type_id' => $userTypeId, 'disabled_pages_before' => $before, 'disabled_pages_after' => $after,
            ]);
        });

        $this->flushUserCaches();

        return response()->json([
            'success' => true,
            'message' => 'Role functions updated successfully',
            'role_permissions' => $this->rolePermissions(),
        ]);
    }

    private function updateUserPermissions(Request $request): JsonResponse
    {
        $data = $request->validate([
            'user_id' => ['required', 'integer'],
            'disabled_pages' => ['nullable', 'array'],
            'disabled_pages.*' => ['string'],
        ]);

        $userId = (int) $data['user_id'];
        $user = DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->where('u.user_id', $userId)
            ->first(['u.user_id', 'u.user_type_id', 'ut.role as user_type']);

        if (!$user) {
            return response()->json(['success' => false, 'error' => 'User not found'], 404);
        }

        $target = $this->targetUserManagementRow($userId);
        $guard = $this->ensureCanManageTargetUser(
            $request,
            $userId,
            (string) ($target->user_type ?? ''),
            (string) ($target->technician_specialization ?? '')
        );
        if ($guard !== null) {
            return $guard;
        }

        if (strtolower((string) $user->user_type) === 'admin') {
            return response()->json(['success' => false, 'error' => 'Admin functions cannot be disabled'], 400);
        }

        $disabledPages = collect($data['disabled_pages'] ?? [])
            ->map(fn ($page) => trim((string) $page))
            ->filter(fn ($page) => in_array($page, self::MANAGEABLE_FEATURE_PAGES, true))
            ->unique()
            ->values()
            ->all();

        $this->ensureUserFeaturePermissionsTable();

        DB::transaction(function () use ($userId, $disabledPages, $request) {
            $before = DB::table('user_feature_permission')->where('user_id', $userId)->where('enabled', 0)->pluck('page')->sort()->values()->all();
            DB::table('user_feature_permission')
                ->where('user_id', $userId)
                ->delete();

            foreach ($disabledPages as $page) {
                DB::table('user_feature_permission')->insert([
                    'user_id' => $userId,
                    'page' => $page,
                    'enabled' => 0,
                ]);
            }
            $after = collect($disabledPages)->sort()->values()->all();
            if ($before !== $after) WorkflowAudit::record('User permissions updated', $this->authenticatedUserId($request), [
                'target_user_id' => $userId, 'disabled_pages_before' => $before, 'disabled_pages_after' => $after,
            ]);
        });

        $this->flushUserCaches();

        return response()->json([
            'success' => true,
            'message' => 'User functions updated successfully',
            'user_permissions' => $this->userPermissions(),
        ]);
    }

    private function adminStats(int $totalUsers): array
    {
        return [
            'total_users' => $totalUsers,
            'total_assets' => $this->scalarInt('SELECT COUNT(*) AS total FROM asset'),
            'critical_assets' => $this->scalarInt("
                SELECT COUNT(*) AS total
                FROM asset a
                LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
                WHERE a.condition_rate_id = 5 OR cr.condition_label = 'Unserviceable'
            "),
            'pending_issuance_approvals' => $this->scalarInt('SELECT COUNT(*) AS total FROM issuance WHERE status_id = 8'),
            'assets_under_maintenance' => $this->scalarInt('SELECT COUNT(*) AS total FROM asset WHERE status_id = 4'),
            'ongoing_count_sessions' => $this->scalarInt('SELECT COUNT(*) AS total FROM inventory_count_session WHERE status_id = 13'),
            'total_scanned_ongoing' => $this->scalarInt("
                SELECT COUNT(*) AS total
                FROM inventory_count ic
                INNER JOIN inventory_count_session ics ON ic.inventory_count_session_id = ics.inventory_count_session_id
                WHERE ics.status_id = 13
            "),
            'discrepancies_found' => $this->scalarInt("
                SELECT COUNT(*) AS total
                FROM inventory_count ic
                INNER JOIN inventory_count_session ics ON ic.inventory_count_session_id = ics.inventory_count_session_id
                INNER JOIN asset a ON ic.asset_id = a.asset_id
                WHERE ics.status_id = 13
                  AND (
                      (ic.observed_condition_rate_id IS NOT NULL AND a.condition_rate_id IS NOT NULL AND ic.observed_condition_rate_id <> a.condition_rate_id)
                      OR
                      (ic.scanned_location_id IS NOT NULL AND a.location_id IS NOT NULL AND ic.scanned_location_id <> a.location_id)
                  )
            "),
            'high_risk_assets' => $this->scalarInt("
                SELECT COUNT(*) AS total
                FROM asset a
                LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
                WHERE a.status_id IN (4, 6)
                   OR a.condition_rate_id = 5
                   OR cr.condition_label = 'Unserviceable'
            "),
            'medium_risk_assets' => $this->scalarInt('SELECT COUNT(*) AS total FROM asset WHERE condition_rate_id IN (3, 4)'),
            'low_risk_assets' => $this->scalarInt('SELECT COUNT(*) AS total FROM asset WHERE condition_rate_id IN (1, 2)'),
        ];
    }

    private function ensureTechnicianSpecializationColumn(): void
    {
        app(FundTechnicianPrerequisites::class)->assertTechnicianSchema();
    }

    private function ensureInspectorRole(): void
    {
        app(FundTechnicianPrerequisites::class)->requiredRoleId('Inspector');
    }

    private function ensureHeadTechnicianRoles(): void
    {
        app(FundTechnicianPrerequisites::class)->requiredRoleId('Head Technician - IT');
        app(FundTechnicianPrerequisites::class)->requiredRoleId('Head Technician - Non-IT');
    }

    private function roleNameById(int $userTypeId): string
    {
        return (string) DB::table('user_type')->where('user_type_id', $userTypeId)->value('role');
    }

    private function rolePermissions(): array
    {
        $this->ensureRoleFeaturePermissionsTable();

        $permissions = [];
        $roles = DB::table('user_type')->get(['user_type_id']);
        foreach ($roles as $role) {
            $permissions[(string) $role->user_type_id] = [];
        }

        $rows = DB::table('user_type_feature_permission')
            ->where('enabled', 0)
            ->get(['user_type_id', 'page']);

        foreach ($rows as $row) {
            $roleKey = (string) $row->user_type_id;
            $permissions[$roleKey] ??= [];
            $permissions[$roleKey][] = (string) $row->page;
        }

        return $permissions;
    }

    private function userPermissions(): array
    {
        $this->ensureUserFeaturePermissionsTable();

        $permissions = [];
        $rows = DB::table('user_feature_permission')
            ->where('enabled', 0)
            ->get(['user_id', 'page']);

        foreach ($rows as $row) {
            $userKey = (string) $row->user_id;
            $permissions[$userKey] ??= [];
            $permissions[$userKey][] = (string) $row->page;
        }

        return $permissions;
    }

    private function normalizedTechnicianSpecialization(mixed $value): ?string
    {
        $normalized = strtolower(trim((string) $value));

        return in_array($normalized, ['it', 'non_it'], true) ? $normalized : null;
    }

    private function isTechnicianLikeRole(string $role): bool
    {
        return str_contains(strtolower($role), 'technician');
    }

    private function headTechnicianSpecialization(string $role): ?string
    {
        $normalized = strtolower(trim($role));
        if ($normalized === 'head technician - it') {
            return 'it';
        }
        if ($normalized === 'head technician - non-it') {
            return 'non_it';
        }

        return null;
    }

    private function currentUserManagementContext(Request $request): array
    {
        $userId = $this->authenticatedUserId($request);
        $row = DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->where('u.user_id', $userId)
            ->first([
                'u.user_id',
                'ut.role as role',
                DB::raw((Schema::hasColumn('user', 'technician_specialization') ? "COALESCE(u.technician_specialization, '')" : "''").' AS technician_specialization'),
            ]);

        $role = (string) ($row->role ?? $request->session()->get('user_type', ''));
        $headSpecialization = $this->headTechnicianSpecialization($role);

        return [
            'user_id' => $userId,
            'role' => $role,
            'is_admin' => strtolower(trim($role)) === 'admin',
            'specialization' => $headSpecialization ?? (string) ($row->technician_specialization ?? ''),
        ];
    }

    private function ensureUserManager(Request $request): ?JsonResponse
    {
        $context = $this->currentUserManagementContext($request);
        if ($context['user_id'] <= 0) {
            return response()->json(['success' => false, 'error' => 'Forbidden'], 403);
        }

        if ($context['is_admin'] || $this->headTechnicianSpecialization($context['role']) !== null) {
            return null;
        }

        return response()->json(['success' => false, 'error' => 'Forbidden'], 403);
    }

    private function targetUserManagementRow(int $userId): ?object
    {
        if ($userId <= 0) {
            return null;
        }

        return DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->where('u.user_id', $userId)
            ->first([
                'u.user_id',
                'ut.role as user_type',
                DB::raw((Schema::hasColumn('user', 'technician_specialization') ? "COALESCE(u.technician_specialization, '')" : "''").' AS technician_specialization'),
            ]);
    }

    private function ensureCanManageTargetUser(Request $request, ?int $targetUserId, string $targetRole, ?string $targetSpecialization): ?JsonResponse
    {
        $manager = $this->currentUserManagementContext($request);
        if ($manager['is_admin']) {
            return null;
        }

        if ($targetUserId !== null && !$this->targetUserManagementRow($targetUserId)) {
            return response()->json(['success' => false, 'error' => 'User not found'], 404);
        }

        if (strtolower(trim($targetRole)) !== 'technician') {
            return response()->json(['success' => false, 'error' => 'Head technicians can manage technician accounts only'], 403);
        }

        if ((string) $targetSpecialization !== (string) $manager['specialization']) {
            return response()->json(['success' => false, 'error' => 'This technician is outside your assigned technician type'], 403);
        }

        return null;
    }

    private function recentActivity(): array
    {
        return DB::select("
            SELECT at.audit_trail_id, at.action, at.timestamp,
                   u.username,
                   CASE
                     WHEN LOWER(at.action) LIKE '%issuance%' OR LOWER(at.action) LIKE '%issued%' THEN 'Issuance'
                     WHEN LOWER(at.action) LIKE '%count%' OR LOWER(at.action) LIKE '%scan%' THEN 'Count'
                     WHEN LOWER(at.action) LIKE '%disposal%' OR LOWER(at.action) LIKE '%disposed%' THEN 'Disposal'
                     WHEN LOWER(at.action) LIKE '%asset%' OR LOWER(at.action) LIKE '%classification%' THEN 'Asset'
                     ELSE 'System'
                   END AS module
            FROM audit_trail at
            LEFT JOIN user u ON at.user_id = u.user_id
            ORDER BY at.timestamp DESC
            LIMIT 10
        ");
    }

    private function scalarInt(string $sql): int
    {
        try {
            $row = DB::selectOne($sql);
        } catch (\Throwable) {
            return 0;
        }

        return (int) ($row->total ?? 0);
    }

    private function ensureAdmin(Request $request): ?JsonResponse
    {
        $userId = $this->authenticatedUserId($request);
        $userType = $this->normalizedUserType($request);
        $userTypeId = $this->authenticatedUserTypeId($request);

        if (!$userId || !($userTypeId === 1 || $userType === 'admin')) {
            return response()->json(['success' => false, 'error' => 'Forbidden'], 403);
        }

        return null;
    }

    private function generateTemporaryPassword(): string
    {
        return Str::random(max(12, \App\Services\AccountPolicy::minimumPasswordLength()));
    }

    private function setStatus(Request $request): JsonResponse
    {
        $data = $request->validate(['user_id' => ['required', 'integer'], 'status_id' => ['required', 'integer', 'in:16,17']]);
        $target = $this->targetUserManagementRow($data['user_id']);
        if ($guard = $this->ensureCanManageTargetUser($request, $data['user_id'], (string) ($target->user_type ?? ''), (string) ($target->technician_specialization ?? ''))) return $guard;
        AccountAudit::update($data['user_id'], $this->authenticatedUserId($request), $data['status_id'] === 16 ? 'User account reactivated' : 'User account deactivated', ['status_id' => $data['status_id']]);
        $this->flushUserCaches();
        return response()->json(['success' => true]);
    }

    private function flushUserCaches(): void
    {
        $this->bumpCacheVersion('users');
        $this->bumpCacheVersion('end-users');
        $this->bumpCacheVersion('settings');
        $this->bumpCacheVersion('messages');
        $this->bumpCacheVersion('data-management');
    }

    private function cacheKey(string $key): string
    {
        return $key.':v'.$this->cacheVersion(strtok($key, ':') ?: $key);
    }

    private function cacheVersion(string $prefix): int
    {
        return (int) Cache::get('cache_version:'.$prefix, 1);
    }

    private function bumpCacheVersion(string $prefix): void
    {
        $versionKey = 'cache_version:'.$prefix;
        Cache::add($versionKey, 1, now()->addDay());
        Cache::increment($versionKey);
    }
}
