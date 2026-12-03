<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\SettingsAuthSchemaPrerequisites;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $userId = $this->authenticatedUserId($request);

        if (!$userId) {
            return response()->json(['authenticated' => false]);
        }

        $user = $this->findUserById((int) $userId);

        if (!$user) {
            $request->session()->invalidate();

            return response()->json(['authenticated' => false]);
        }

        return response()->json([
            'authenticated' => true,
            'user' => $this->transformUser($request, $user),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $action = (string) $request->input('action', '');

        if ($action === 'logout') {
            $this->deleteScannerToken($request);
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json([
                'success' => true,
                'message' => 'Logged out successfully',
            ]);
        }

        $validated = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $user = $this->findUserByUsername($validated['username']);
        if ($user && Schema::hasColumn('user', 'status_id') && (int) DB::table('user')->where('user_id', $user->user_id)->value('status_id') !== 16) {
            return response()->json(['error' => 'This account is inactive. Contact the administrator.'], 403);
        }

        if (!$user || !$this->verifyStoredPassword($validated['password'], $user->password)) {
            return response()->json([
                'error' => 'Invalid username or password',
            ], 401);
        }

        // Verify all login-response infrastructure before password/token business writes.
        app(SettingsAuthSchemaPrerequisites::class)->assertAuthentication();

        $this->upgradeLegacyPassword('user', 'user_id', (int) $user->user_id, $validated['password'], $user->password);

        $token = Str::random(64);
        $this->persistScannerToken((int) $user->user_id, $token);

        $request->session()->regenerate();
        $request->session()->put([
            'user_id' => $user->user_id,
            'username' => $user->username,
            'token' => $token,
            'user_type' => $user->user_type,
            'user_type_id' => $user->user_type_id,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Login successful',
            'token' => $token,
            'user' => $this->transformUser($request, $user),
        ]);
    }

    private function findUserById(int $userId): ?object
    {
        return DB::table('user as u')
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
                'ut.role as user_type',
            ])
            ->where('u.user_id', $userId)
            ->first();
    }

    private function persistScannerToken(int $userId, string $token): void
    {
        $this->ensureScannerTokenTable();

        DB::table('scanner_api_token')->insert([
            'token_hash' => hash('sha256', $token),
            'user_id' => $userId,
            'expires_at' => now()->addHours(12),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function deleteScannerToken(Request $request): void
    {
        $token = trim((string) $request->bearerToken() ?: $request->session()->get('token', ''));
        if ($token === '') {
            return;
        }

        $this->ensureScannerTokenTable();

        DB::table('scanner_api_token')
            ->where('token_hash', hash('sha256', $token))
            ->delete();
    }

    private function ensureScannerTokenTable(): void
    {
        app(SettingsAuthSchemaPrerequisites::class)->assertScannerTokens();
    }

    private function findUserByUsername(string $username): ?object
    {
        return DB::table('user as u')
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
                'u.password',
                'u.user_type_id',
                'ut.role as user_type',
            ])
            ->where('u.username', $username)
            ->first();
    }

    private function transformUser(Request $request, object $user): array
    {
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
            'disabled_pages' => $this->disabledFeaturePagesForUser((int) $user->user_id, (int) $user->user_type_id),
        ];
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
}
