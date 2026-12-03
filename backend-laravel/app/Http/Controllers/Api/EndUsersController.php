<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AccountAudit;
use App\Services\AccountCredentialStatus;
use App\Services\WorkflowAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class EndUsersController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $guard = $this->ensureAuthenticated($request);
        if ($guard !== null) {
            return $guard;
        }

        $canManage = $this->roleCan($request, 'users.manage') || $this->roleCan($request, 'accountability.manage');

        $endUsers = DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->leftJoin('office as o', 'u.office_id', '=', 'o.office_id')
            ->where('u.user_type_id', 3)
            ->orderBy('u.first_name')
            ->get($canManage
                ? [
                    'u.user_id',
                    'u.first_name',
                    'u.middle_name',
                    'u.last_name',
                    'u.username',
                    'u.position',
                    'u.contact_number',
                    'u.email',
                    'u.office_id',
                    'u.profile_image',
                    'o.office_name',
                    'ut.role as user_type',
                ]
                : [
                    'u.user_id',
                    'u.first_name',
                    'u.middle_name',
                    'u.last_name',
                    'u.username',
                    'u.office_id',
                    'o.office_name',
                    'ut.role as user_type',
                ]);

        $positions = $canManage
            ? DB::table('user')
                ->where('user_type_id', 3)
                ->whereNotNull('position')
                ->where('position', '<>', '')
                ->distinct()
                ->orderBy('position')
                ->pluck('position')
                ->values()
            : collect();

        $offices = $canManage
            ? DB::table('office')
                ->select(['office_id', 'office_name'])
                ->orderBy('office_name')
                ->get()
            : collect();

        if ($canManage) $endUsers = app(AccountCredentialStatus::class)->attach($endUsers);
        return response()->json([
            'success' => true,
            'end_users' => $endUsers,
            'positions' => $positions,
            'offices' => $offices,
            'total' => $endUsers->count(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $guard = $this->ensureCan($request, 'users.manage', 'Only Admin can manage end user accounts');
        if ($guard !== null) {
            return $guard;
        }

        return match ((string) $request->input('action', '')) {
            'create' => $this->create($request),
            'update' => $this->update($request),
            'reset_password' => $this->resetPassword($request),
            'delete' => $this->delete($request),
            default => response()->json(['error' => 'Invalid action'], 400),
        };
    }

    private function create(Request $request): JsonResponse
    {
        $data = $request->validate([
            'first_name' => ['required', 'string'],
            'middle_name' => ['nullable', 'string'],
            'last_name' => ['required', 'string'],
            'username' => ['required', 'string'],
            'email' => ['required', 'string'],
            'position' => ['nullable', 'string'],
            'contact_number' => ['nullable', 'string'],
            'office_id' => ['nullable', 'integer'],
        ]);

        if (DB::table('user')->where('username', $data['username'])->exists()) {
            return response()->json(['error' => 'Username already exists'], 400);
        }

        $temporaryPassword = $this->generateTemporaryPassword();
        $payload = [
            'username' => $data['username'],
            'password' => $this->hashPassword($temporaryPassword),
            'first_name' => $data['first_name'],
            'middle_name' => $data['middle_name'] ?? '',
            'last_name' => $data['last_name'],
            'email' => $data['email'],
            'position' => $data['position'] ?? '',
            'contact_number' => $data['contact_number'] ?? '',
            'office_id' => $data['office_id'] ?? null,
            'user_type_id' => 3,
            'status_id' => 16,
            'profile_image' => 'default_profile.png',
        ];
        $userId = DB::transaction(function () use ($payload, $request) {
            DB::table('user_type')->where('user_type_id', 1)->lockForUpdate()->first();
            $id = DB::table('user')->insertGetId($payload);
            WorkflowAudit::record('End user account created', $this->authenticatedUserId($request), [
                'target_user_id' => $id, ...AccountCredentialStatus::event('temporary', 'end_users.create'),
            ]);
            return $id;
        });

        return response()->json([
            'success' => true,
            'message' => 'End user created successfully',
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
            'office_id' => ['nullable', 'integer'],
        ]);

        DB::table('user')
            ->where('user_id', (int) $data['user_id'])
            ->where('user_type_id', 3)
            ->update([
                'first_name' => $data['first_name'],
                'middle_name' => $data['middle_name'] ?? '',
                'last_name' => $data['last_name'],
                'email' => $data['email'] ?? '',
                'position' => $data['position'] ?? '',
                'contact_number' => $data['contact_number'] ?? '',
                'office_id' => $data['office_id'] ?? null,
            ]);

        return response()->json([
            'success' => true,
            'message' => 'End user updated successfully',
        ]);
    }

    private function resetPassword(Request $request): JsonResponse
    {
        $userId = (int) $request->input('user_id');
        if ($userId <= 0) {
            return response()->json(['error' => 'Invalid user ID'], 400);
        }

        $temporaryPassword = $this->generateTemporaryPassword();

        if (!DB::table('user')->where('user_id', $userId)->where('user_type_id', 3)->exists()) {
            return response()->json(['error' => 'User not found'], 400);
        }
        DB::transaction(function () use ($userId, $temporaryPassword, $request) {
            $target = AccountAudit::lockUser($userId);
            abort_unless((int) $target->user_type_id === 3, 409, 'This account is no longer an End User. Refresh before resetting.');
            AccountAudit::update($userId, $this->authenticatedUserId($request), 'End user password reset',
                ['password' => $this->hashPassword($temporaryPassword)], AccountCredentialStatus::event('temporary', 'end_users.reset_password'));
        });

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
            return response()->json(['error' => 'Invalid user ID'], 400);
        }

        DB::table('user')->where('user_id', $userId)->where('user_type_id', 3)->delete();

        return response()->json([
            'success' => true,
            'message' => 'End user deleted successfully',
        ]);
    }

    private function generateTemporaryPassword(): string
    {
        return Str::random(max(12, \App\Services\AccountPolicy::minimumPasswordLength()));
    }
}
