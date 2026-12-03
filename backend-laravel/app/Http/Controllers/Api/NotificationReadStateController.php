<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class NotificationReadStateController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if ($guard = $this->ensureAuthenticated($request)) return $guard;
        $this->requireStorage();

        return response()->json(['read_ids' => DB::table('notification_read_receipt')
            ->where('user_id', $this->authenticatedUserId($request))
            ->orderBy('notification_key')->pluck('notification_key')]);
    }

    public function store(Request $request): JsonResponse
    {
        if ($guard = $this->ensureAuthenticated($request)) return $guard;
        $this->requireStorage();
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:500'],
            'ids.*' => ['required', 'string', 'max:191', 'distinct', 'regex:/\A[a-zA-Z0-9_.:\-]+\z/'],
        ]);
        $userId = $this->authenticatedUserId($request);
        $now = now();
        DB::table('notification_read_receipt')->insertOrIgnore(array_map(fn ($key) => [
            'user_id' => $userId, 'notification_key' => $key, 'read_at' => $now,
        ], $validated['ids']));

        return response()->json(['read_ids' => $validated['ids']]);
    }

    private function requireStorage(): void
    {
        abort_unless(Schema::hasTable('notification_read_receipt'), 503, 'Notification read storage is not installed.');
    }
}
