<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AccountAudit;
use App\Services\WorkflowAudit;
use App\Services\SettingsAuthSchemaPrerequisites;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SettingsController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $userId = $this->authenticatedUserId($request);

        if ($userId <= 0) {
            return response()->json(['error' => 'Not authenticated'], 401);
        }

        $user = $this->findUserById($request, $userId);

        if (!$user) {
            return response()->json(['error' => 'User not found'], 404);
        }

        if ($this->canManageSystemSettings($request)) {
            $this->ensureSystemSettingsTable();
            $user['system_settings'] = $this->getSystemSettings();
        }

        $user['minimum_password_length'] = \App\Services\AccountPolicy::minimumPasswordLength();
        return response()->json($user);
    }

    public function store(Request $request): JsonResponse
    {
        $userId = $this->authenticatedUserId($request);
        $userTypeId = $this->authenticatedUserTypeId($request);

        if ($userId <= 0) {
            return response()->json(['error' => 'Not authenticated'], 401);
        }

        $action = (string) $request->input('action', '');

        return match ($action) {
            'update_system_settings' => $this->updateSystemSettings($request, $userTypeId),
            'update_profile' => $this->updateProfile($request, $userId),
            'update_profile_picture' => $this->updateProfilePicture($request, $userId),
            'change_password' => $this->changePassword($request, $userId),
            default => response()->json(['message' => 'Invalid action'], 400),
        };
    }

    private function findUserById(Request $request, int $userId): ?array
    {
        $user = DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->select([
                'u.user_id',
                'u.first_name',
                'u.middle_name',
                'u.last_name',
                'u.username',
                'u.position',
                'u.contact_number',
                'u.email',
                'u.profile_image',
                'u.user_type_id',
                'u.office_id',
                'u.department_id',
                'ut.role as user_type',
            ])
            ->where('u.user_id', $userId)
            ->first();

        if (!$user) {
            return null;
        }

        $profilePicture = null;

        if (!empty($user->profile_image) && $user->profile_image !== 'default_profile.png') {
            $profilePicture = $this->profilePictureUrl($request, $user->profile_image);
        }

        return [
            'user_id' => $user->user_id,
            'first_name' => $user->first_name,
            'middle_name' => $user->middle_name,
            'last_name' => $user->last_name,
            'username' => $user->username,
            'position' => $user->position,
            'contact_number' => $user->contact_number,
            'email' => $user->email,
            'profile_image' => $user->profile_image,
            'profile_picture' => $profilePicture,
            'user_type_id' => $user->user_type_id,
            'user_type' => $user->user_type,
            'office_id' => $user->office_id,
            'department_id' => $user->department_id,
            'disabled_pages' => $this->disabledFeaturePagesForUser((int) $user->user_id, (int) $user->user_type_id),
        ];
    }

    private function ensureSystemSettingsTable(): void
    {
        app(SettingsAuthSchemaPrerequisites::class)->assertSettings();
    }

    private function getSystemSettings(): array
    {
        $defaults = [
            'default_useful_life_years' => '5',
            'aging_threshold_percent' => '70',
            'critical_risk_threshold_percent' => '90',
            'enable_predictive_alerts' => '1',
            'physical_count_frequency' => 'Annual',
            'allow_multiple_scans' => '0',
            'auto_close_session_days' => '30',
            'allow_reopen_completed_session' => '0',
            'enable_email_notifications' => '0',
            'enable_in_app_notifications' => '1',
            'notify_asset_critical' => '1',
            'notify_issuance_submitted' => '1',
            'notify_count_session_completed' => '1',
            'minimum_password_length' => '8',
            'force_password_change_days' => '90',
            'maximum_login_attempts' => '5',
            'session_timeout_minutes' => '30',
            'enable_2fa' => '0',
            'system_name' => 'Physical Count of Property & Equipment Inventory Management System',
            'campus_name' => 'BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS',
            'contact_email' => 'admin@bisu.local',
            'version_number' => '1.0.0',
            'logo_url' => '/logo.png',
        ];

        $rows = DB::table('system_settings')->get(['setting_key', 'setting_value']);

        foreach ($rows as $row) {
            $defaults[$row->setting_key] = $row->setting_value;
        }

        return $defaults;
    }

    private function saveSystemSettings(array $settings): void
    {
        foreach ($settings as $key => $value) {
            DB::table('system_settings')->updateOrInsert(
                ['setting_key' => $key],
                ['setting_value' => (string) $value]
            );
        }
    }

    private function normalizeSystemSettings(array $payload): array
    {
        return [
            'default_useful_life_years' => max(1, (int) ($payload['default_useful_life_years'] ?? 5)),
            'aging_threshold_percent' => max(1, min(100, (int) ($payload['aging_threshold_percent'] ?? 70))),
            'critical_risk_threshold_percent' => max(1, min(100, (int) ($payload['critical_risk_threshold_percent'] ?? 90))),
            'enable_predictive_alerts' => !empty($payload['enable_predictive_alerts']) ? 1 : 0,
            'physical_count_frequency' => in_array(($payload['physical_count_frequency'] ?? 'Annual'), ['Annual', 'Semi-Annual'], true)
                ? $payload['physical_count_frequency']
                : 'Annual',
            'allow_multiple_scans' => !empty($payload['allow_multiple_scans']) ? 1 : 0,
            'auto_close_session_days' => max(1, (int) ($payload['auto_close_session_days'] ?? 30)),
            'allow_reopen_completed_session' => !empty($payload['allow_reopen_completed_session']) ? 1 : 0,
            'enable_email_notifications' => !empty($payload['enable_email_notifications']) ? 1 : 0,
            'enable_in_app_notifications' => !empty($payload['enable_in_app_notifications']) ? 1 : 0,
            'notify_asset_critical' => !empty($payload['notify_asset_critical']) ? 1 : 0,
            'notify_issuance_submitted' => !empty($payload['notify_issuance_submitted']) ? 1 : 0,
            'notify_count_session_completed' => !empty($payload['notify_count_session_completed']) ? 1 : 0,
            'minimum_password_length' => max(8, min(72, (int) ($payload['minimum_password_length'] ?? 8))),
            'force_password_change_days' => max(0, (int) ($payload['force_password_change_days'] ?? 90)),
            'maximum_login_attempts' => max(1, (int) ($payload['maximum_login_attempts'] ?? 5)),
            'session_timeout_minutes' => max(5, (int) ($payload['session_timeout_minutes'] ?? 30)),
            'enable_2fa' => !empty($payload['enable_2fa']) ? 1 : 0,
            'system_name' => trim((string) ($payload['system_name'] ?? 'Physical Count of Property & Equipment Inventory Management System')),
            'campus_name' => trim((string) ($payload['campus_name'] ?? 'BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS')),
            'contact_email' => trim((string) ($payload['contact_email'] ?? 'admin@bisu.local')),
            'version_number' => trim((string) ($payload['version_number'] ?? '1.0.0')),
            'logo_url' => trim((string) ($payload['logo_url'] ?? '/logo.png')),
        ];
    }

    private function updateSystemSettings(Request $request, int $userTypeId): JsonResponse
    {
        if (!$this->canManageSystemSettings($request)) {
            return response()->json(['message' => 'Only Admin can update system settings'], 403);
        }

        $this->ensureSystemSettingsTable();

        $payload = $request->input('settings', []);
        $request->validate([
            'settings' => ['sometimes', 'array'],
            'settings.minimum_password_length' => ['sometimes', 'integer', 'between:8,72'],
            'settings.default_useful_life_years' => ['sometimes', 'integer', 'between:1,100'],
            'settings.physical_count_frequency' => ['sometimes', 'in:Annual,Semi-Annual'],
            'settings.campus_name' => ['sometimes', 'required', 'string', 'max:255'],
        ]);
        $current = $this->getSystemSettings();
        $normalized = $this->normalizeSystemSettings(array_replace($current, is_array($payload) ? $payload : []));
        $editable = ['default_useful_life_years', 'physical_count_frequency', 'minimum_password_length', 'campus_name'];
        $normalizedCurrent = $this->normalizeSystemSettings($current);
        foreach ($normalized as $key => $value) {
            abort_if(!in_array($key, $editable, true) && $value !== $normalizedCurrent[$key], 422, "The setting '$key' is not connected to an implemented workflow and cannot be changed.");
        }
        $normalized = array_intersect_key($normalized, array_flip($editable));

        DB::transaction(function () use ($normalized, $request) {
            $before = DB::table('system_settings')->lockForUpdate()->pluck('setting_value', 'setting_key')->all();
            $changed = [];
            foreach ($normalized as $key => $value) {
                if (!array_key_exists($key, $before) || (string) $before[$key] !== (string) $value) $changed[] = $key;
            }
            $this->saveSystemSettings($normalized);
            if ($changed) WorkflowAudit::record('System settings updated', $this->authenticatedUserId($request), ['changed_settings' => $changed]);
        });

        return response()->json([
            'message' => 'System settings updated successfully!',
            'system_settings' => $this->getSystemSettings(),
        ]);
    }

    private function updateProfilePicture(Request $request, int $userId): JsonResponse
    {
        if (!$request->hasFile('profile_picture') || !$request->file('profile_picture')->isValid()) {
            return response()->json(['message' => 'Please select a valid profile picture to upload'], 400);
        }

        $file = $request->file('profile_picture');
        $allowedMimeTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/jpg'];

        if (!in_array($file->getMimeType(), $allowedMimeTypes, true)) {
            return response()->json(['message' => 'Please select a valid profile picture to upload'], 400);
        }

        $directory = base_path('..'.DIRECTORY_SEPARATOR.'uploads'.DIRECTORY_SEPARATOR.'profile_pictures');

        if (!is_dir($directory)) {
            mkdir($directory, 0755, true);
        }

        $originalName = pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME);
        $safeOriginalName = preg_replace('/[^A-Za-z0-9_-]+/', '_', $originalName) ?: 'profile';
        $extension = strtolower($file->getClientOriginalExtension());
        $fileName = time().'_'.$safeOriginalName.'.'.$extension;
        $file->move($directory, $fileName);

        AccountAudit::update($userId, $userId, 'Profile picture updated', [
            'profile_image' => $fileName,
        ]);

        return response()->json([
            'message' => 'Profile picture updated successfully!',
            'profile_picture' => $this->profilePictureUrl($request, $fileName).'?t='.time(),
            'profile_image' => $fileName,
        ]);
    }

    private function updateProfile(Request $request, int $userId): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string'],
            'last_name' => ['required', 'string'],
            'username' => ['required', 'string'],
        ]);

        AccountAudit::update($userId, $userId, 'Profile updated', [
            'first_name' => $validated['first_name'],
            'last_name' => $validated['last_name'],
            'username' => $validated['username'],
        ]);

        if ($request->hasFile('profile_picture')) {
            $pictureResponse = $this->updateProfilePicture($request, $userId);
            $payload = $pictureResponse->getData(true);
            $payload['message'] = 'Profile updated successfully!';

            return response()->json($payload, $pictureResponse->getStatusCode());
        }

        return response()->json(['message' => 'Profile updated successfully!']);
    }

    private function changePassword(Request $request, int $userId): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'new_password' => ['required', 'string'],
        ]);

        return DB::transaction(function () use ($request, $userId, $validated) {
            $user = AccountAudit::lockUser($userId);
            if (!$this->verifyStoredPassword($validated['current_password'], $user->password)) {
                return response()->json(['message' => 'Current password is incorrect'], 401);
            }
            $request->validate(['new_password' => ['min:'.\App\Services\AccountPolicy::minimumPasswordLength(), 'max:72']]);
            if ($this->verifyStoredPassword($validated['new_password'], $user->password)) {
                throw \Illuminate\Validation\ValidationException::withMessages(['new_password' => 'Choose a new password different from your current password.']);
            }
            AccountAudit::update($userId, $userId, 'Password changed', [
                'password' => $this->hashPassword($validated['new_password']),
            ], \App\Services\AccountCredentialStatus::event('user_set', 'settings.change_password'));
            return response()->json(['message' => 'Password changed successfully!']);
        });
    }

    private function profilePictureUrl(Request $request, string $profileImage): string
    {
        $baseUrl = rtrim(
            (string) env(
                'PROFILE_PICTURE_BASE_URL',
                $request->getScheme().'://'.$request->getHost().'/PCPE-Inventory-Management-System/uploads/profile_pictures'
            ),
            '/'
        );

        return $baseUrl.'/'.$profileImage;
    }

    private function canManageSystemSettings(Request $request): bool
    {
        $userType = strtolower(trim((string) $request->session()->get('user_type', '')));
        $userTypeId = (int) $request->session()->get('user_type_id', 0);

        return $userTypeId === 1 || $userType === 'admin';
    }
}
