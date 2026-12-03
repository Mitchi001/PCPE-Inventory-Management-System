<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class InventorySessionsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if (!$this->authenticatedUserId($request)) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $mode = trim((string) $request->query('mode', 'list'));
        if ($mode === 'scanner') {
            abort_unless($this->normalizedRole($request) === 'clerk inventory', 403, 'Only inventory clerks can use the main inventory scanner.');
            $payload = app(\App\Services\ScannerInventory::class)->resolve($this->authenticatedUserId($request));
            if ($payload['inventory']) {
                $payload['inventory'] = $this->withSessionProgress($payload['inventory']);
            }
            return response()->json($payload);
        }

        $this->ensureInventoryTables();

        return match ($mode) {
            'current' => response()->json([
                'current_session' => $this->currentSession($request),
                'joined_session_id' => $this->joinedSessionId($request),
                'joined_session' => $this->joinedSession($request),
            ]),
            'monitor' => response()->json($this->monitorPayload($request)),
            'target-assets' => $this->targetAssets($request),
            default => response()->json([
                'inventory_year' => (int) now()->year,
                'sessions' => $this->sessions($request),
                'current_session' => $this->currentSession($request),
                'joined_session_id' => $this->joinedSessionId($request),
                'joined_session' => $this->joinedSession($request),
                'clerks' => $this->staffByRole('Clerk Inventory'),
                'scope_options' => $this->scopeOptions(),
            ]),
        };
    }

    private function targetAssets(Request $request): JsonResponse
    {
        $sessionId = (int) $request->query('session_id', 0);
        if ($sessionId <= 0) {
            $sessionId = (int) ($this->joinedSessionId($request) ?: ($this->currentSession($request)->inventory_count_session_id ?? 0));
        }

        if ($sessionId <= 0) {
            return response()->json([
                'assets' => [],
                'summary' => [
                    'total' => 0,
                    'scanned' => 0,
                    'missing' => 0,
                ],
            ]);
        }

        $session = DB::table('inventory_count_session')
            ->where('inventory_count_session_id', $sessionId)
            ->first();

        if (!$session) {
            return response()->json(['message' => 'Inventory session not found'], 404);
        }

        $scanCountSql = 'SELECT COUNT(*) FROM inventory_count ic WHERE ic.inventory_count_session_id = ? AND ic.asset_id = a.asset_id';
        $coverageSessionId = app(\App\Services\HelperSessionLifecycle::class)->coverageSession($session)->inventory_count_session_id;
        $lastScannedSql = 'SELECT MAX(COALESCE(ic.scanned_at, ic.scan_datetime)) FROM inventory_count ic WHERE ic.inventory_count_session_id = ? AND ic.asset_id = a.asset_id';

        $query = app(\App\Services\PhysicalVerification::class)->assets($session)
            ->leftJoin('unit_of_measure as um', 'a.unit_of_measure_id', '=', 'um.unit_of_measure_id')
            ->leftJoin('article as ar', 'a.article_id', '=', 'ar.article_id')
            ->leftJoin('office as o', 'a.office_id', '=', 'o.office_id')
            ->leftJoin('department as d', 'o.department_id', '=', 'd.department_id')
            ->leftJoin('location as l', 'a.location_id', '=', 'l.location_id')
            ->leftJoin('condition_rate as cr', 'a.condition_rate_id', '=', 'cr.condition_rate_id')
            ->select([
                'a.asset_id',
                'a.property_number',
                'a.qr_code_string',
                'a.description',
                DB::raw("COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure"),
                DB::raw('COALESCE(a.asset_value, 0) AS asset_value'),
                DB::raw('COALESCE(ar.article_name, a.property_number, a.qr_code_string) AS asset_name'),
                'o.office_name',
                'd.department_name',
                'cr.condition_label',
                DB::raw("COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), o.office_name, '-') AS expected_location_name"),
            ])
            ->selectRaw("($scanCountSql) AS scan_count", [$coverageSessionId])
            ->selectRaw("($lastScannedSql) AS last_scanned_at", [$coverageSessionId]);

        $scopeType = strtolower(trim((string) ($session->scope_type ?? '')));
        $scopeId = (int) ($session->department_id ?? 0);

        if ($scopeType === 'department' && $scopeId > 0) {
            $query->where('o.department_id', $scopeId);
        } elseif ($scopeType === 'office') {
            $officeIds = $this->officeIdsForSession($session);
            if (!empty($officeIds)) {
                $query->whereIn('a.office_id', $officeIds);
            }
        }

        $assets = $query
            ->orderBy('o.office_name')
            ->orderBy('ar.article_name')
            ->orderBy('a.property_number')
            ->get()
            ->map(function ($asset) {
                $asset->scan_count = (int) ($asset->scan_count ?? 0);
                $asset->scan_status = $asset->scan_count > 0 ? 'Scanned' : 'Missing';
                return $asset;
            });

        $scanned = $assets->filter(fn ($asset) => (int) ($asset->scan_count ?? 0) > 0)->count();

        return response()->json([
            'assets' => $assets->values(),
            'summary' => [
                'total' => $assets->count(),
                'scanned' => $scanned,
                'missing' => max(0, $assets->count() - $scanned),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->ensureInventoryTables();
        $action = trim((string) $request->input('action', ''));

        if ($action === 'helper_preview') {
            return response()->json(app(\App\Services\HelperInvitation::class)->preview((string) $request->input('session_qr_code', '')));
        }
        if ($action === 'helper_join') {
            return response()->json(app(\App\Services\HelperInvitation::class)->join((string) $request->input('session_qr_code', ''), (string) $request->input('device_id', ''), (string) $request->input('helper_name', '')));
        }

        $userId = $this->authenticatedUserId($request);
        if (!$userId) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        return match ($action) {
            'helper_session_cards', 'helper_session_qr', 'helper_session_revoke' => $this->helperSessionCards($request, $userId),
            'helper_invitations', 'helper_invite', 'helper_revoke' => $this->manageHelperInvitations($request, $userId),
            'start_inventory' => $this->startInventory($request, $userId),
            'create' => $this->create($request, $userId),
            'schedule' => $this->schedule($request),
            'start' => $this->start($request),
            'pause' => $this->pause($request),
            'continue' => $this->continue($request),
            'close' => $this->close($request),
            'reopen' => $this->reopen($request),
            'join' => $this->join($request),
            default => response()->json(['message' => 'Invalid action'], 400),
        };
    }

    private function startInventory(Request $request, int $userId): JsonResponse
    {
        abort_unless($this->canManageSessions($request), 403, 'Only Clerk Inventory can start inventory.');
        $data = $request->validate(['inventory_year' => ['required', 'integer']]);
        $session = app(\App\Services\YearInventory::class)->start((int) $data['inventory_year'], $userId);
        $this->persistJoinedSessionForUser($userId, $session->inventory_count_session_id);
        $request->session()->put('joined_inventory_session_id', $session->inventory_count_session_id);
        return response()->json(['message' => 'Inventory is ready. Any previous ongoing count assigned to you was paused.', 'inventory_count_session_id' => $session->inventory_count_session_id]);
    }

    private function create(Request $request, int $userId): JsonResponse
    {
        if (!$this->canManageSessions($request)) {
            return response()->json(['message' => 'Only Clerk Inventory can create sessions'], 403);
        }

        $data = $request->validate([
            'session_name' => ['required', 'string'],
            'scope_type' => ['required', 'string', 'in:department,office'],
            'scope_department_id' => ['nullable', 'integer'],
            'scope_office_ids' => ['nullable', 'array'],
            'scope_office_ids.*' => ['integer'],
            'remarks' => ['nullable', 'string'],
            'scheduled_start_date' => ['nullable', 'date_format:Y-m-d', 'required_with:scheduled_end_date'],
            'scheduled_end_date' => ['nullable', 'date_format:Y-m-d', 'required_with:scheduled_start_date', 'after_or_equal:scheduled_start_date'],
            'helpers' => ['sometimes', 'array', 'max:50'],
            'helpers.*.helper_name' => ['nullable', 'string', 'max:120'],
            'helpers.*.office_id' => ['required', 'integer'],
            'helpers.*.expires_hours' => ['required', 'integer', 'min:1', 'max:168'],
        ]);
        // Responsibility comes from the authenticated creator, never a submitted user ID.

        $scope = $this->resolveScopePayload($data);

        if ($this->hasOverlappingOpenSession($scope)) {
            throw ValidationException::withMessages([
                'scope_office_ids' => ['A planned or ongoing session already covers one or more selected offices. Close or complete that session first.'],
            ]);
        }

        return DB::transaction(function () use ($data, $scope, $userId) {
        $sessionId = DB::table('inventory_count_session')->insertGetId([
            'inventory_year' => (int) date('Y'),
            'session_name' => trim((string) $data['session_name']),
            'scheduled_start_date' => $data['scheduled_start_date'] ?? null,
            'scheduled_end_date' => $data['scheduled_end_date'] ?? null,
            'scope_type' => $scope['scope_type'],
            'department_id' => $scope['department_id'],
            'created_by_user_id' => $userId,
            'assigned_clerk_user_id' => $userId,
            'remarks' => trim((string) ($data['remarks'] ?? '')),
            'status_id' => 12,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        app(\App\Services\InventorySessionScope::class)->saveOffices($sessionId, $scope['office_ids']);

        $helperInvitations = [];
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $sessionId)->first();
        foreach ($data['helpers'] ?? [] as $helper) {
            $invitation = app(\App\Services\HelperInvitation::class)->createScope($session, (int) $helper['office_id'], (int) $helper['expires_hours'], $userId);
            $helperInvitations[] = $invitation + ['helper_name' => 'Office scope', 'office_name' => DB::table('office')->where('office_id', $helper['office_id'])->value('office_name')];
        }
        return response()->json([
            'message' => 'Inventory session created successfully.',
            'inventory_count_session_id' => $sessionId,
            'helper_invitations' => $helperInvitations,
        ]);
        });
    }

    private function schedule(Request $request): JsonResponse
    {
        abort_unless($this->canManageSessions($request), 403, 'Only Clerk Inventory can schedule sessions.');
        $data = $request->validate([
            'scheduled_start_date' => ['nullable', 'date_format:Y-m-d', 'required_with:scheduled_end_date'],
            'scheduled_end_date' => ['nullable', 'date_format:Y-m-d', 'required_with:scheduled_start_date', 'after_or_equal:scheduled_start_date'],
        ]);
        return DB::transaction(function () use ($request, $data) {
            $session = DB::table('inventory_count_session')->where('inventory_count_session_id', (int) $request->input('session_id'))->lockForUpdate()->first();
            abort_unless($session, 404, 'Session not found.');
            abort_unless($this->canControlSession($request, $session), 403, 'Only assigned clerks can change this schedule.');
            abort_unless(in_array($session->scope_type, ['office', 'department'], true) && in_array((int) $session->status_id, [12, 13, 16], true), 409, 'Only open helper sessions can be scheduled.');
            DB::table('inventory_count_session')->where('inventory_count_session_id', $session->inventory_count_session_id)->update([
                'scheduled_start_date' => $data['scheduled_start_date'] ?? null,
                'scheduled_end_date' => $data['scheduled_end_date'] ?? null, 'updated_at' => now(),
            ]);
            return response()->json(['message' => 'Session schedule saved.']);
        });
    }

    private function helperSessionCards(Request $request, int $userId): JsonResponse
    {
        $inventory = DB::table('inventory_count_session')->where('inventory_count_session_id', (int) $request->input('session_id'))->first();
        abort_unless($inventory && $inventory->scope_type === 'all', 404, 'Main inventory not found.');
        abort_unless($this->canManageSessions($request) && $this->canControlSession($request, $inventory), 403, 'Only an assigned clerk can manage helper sessions.');
        $service = app(\App\Services\HelperInvitation::class);
        $scopeId = (int) $request->input('scope_session_id');
        if (in_array($request->input('action'), ['helper_session_qr', 'helper_session_revoke'], true)) {
            $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $scopeId)->first();
            abort_unless($scope && in_array($scope->scope_type, ['office', 'department'], true) && (int) ($scope->inventory_year ?: substr($scope->created_at ?? '', 0, 4)) === (int) $inventory->inventory_year, 422, 'Select a helper session from this inventory year.');
            abort_unless($this->canControlSession($request, $scope), 403, 'You are not assigned to this helper session.');
            $invites = DB::table('inventory_helper_session_scope as b')->join('inventory_helper_invitation as i', 'i.id', '=', 'b.invitation_id')->where('b.scope_session_id', $scopeId)->where('i.inventory_count_session_id', $inventory->inventory_count_session_id);
            if ($request->input('action') === 'helper_session_revoke') {
                DB::table('inventory_helper_invitation')->whereIn('id', $invites->pluck('i.id')->all())->update(['revoked_at' => now(), 'updated_at' => now()]);
            } else {
                abort_unless(in_array((int) $inventory->status_id, [12, 13, 16], true) && in_array((int) $scope->status_id, [12, 13, 16], true), 422, 'Both the inventory and helper session must be open.');
                $existing = $invites->whereNull('i.revoked_at')->where('i.expires_at', '>', now())->orderByDesc('i.id')->first(['b.encrypted_qr', 'i.id', 'i.expires_at']);
                if ($existing) {
                    $qr = ['invitation_id' => $existing->id, 'qr_code' => \Illuminate\Support\Facades\Crypt::decryptString($existing->encrypted_qr), 'expires_at' => $existing->expires_at];
                } else {
                    $qr = $service->createSessionScope($inventory, $scope, (int) $request->input('expires_hours', 24), $userId);
                    $qr['expires_at'] = DB::table('inventory_helper_invitation')->where('id', $qr['invitation_id'])->value('expires_at');
                }
                return response()->json($qr + ['scope_name' => implode(', ', array_column($service->offices($scope), 'office_name')), 'session_name' => $scope->session_name]);
            }
        }
        $cards = [];
        foreach ($this->sessions($request) as $scope) {
            if (!in_array($scope->scope_type, ['office', 'department'], true) || (int) $scope->inventory_year !== (int) $inventory->inventory_year) continue;
            $coverageScope = app(\App\Services\HelperSessionLifecycle::class)->coverageSession($scope);
            $coverage = app(\App\Services\InventoryCoverage::class)->summary($coverageScope);
            $members = DB::table('inventory_helper_session_scope as b')->join('inventory_helper_invitation as i', 'i.id', '=', 'b.invitation_id')
                ->join('inventory_helper_scope_member as m', 'm.invitation_id', '=', 'i.id')->join('inventory_session_helper as h', 'h.inventory_session_helper_id', '=', 'm.inventory_session_helper_id')
                ->where('b.scope_session_id', $scope->inventory_count_session_id)->where('i.inventory_count_session_id', $inventory->inventory_count_session_id)
                ->get(['h.inventory_session_helper_id', 'h.helper_name', 'i.revoked_at', 'i.expires_at']);
            $cards[] = ['id' => $scope->inventory_count_session_id, 'name' => $scope->session_name, 'scope' => implode(', ', array_column($service->offices($scope), 'office_name')),
                'scheduled_start_date' => $scope->scheduled_start_date, 'scheduled_end_date' => $scope->scheduled_end_date, 'started_at' => $scope->started_at,
                'status' => $scope->status_label, 'can_join' => in_array((int) $scope->status_id, [12, 13, 16], true) && in_array((int) $inventory->status_id, [12, 13, 16], true), 'coverage' => $coverage, 'members' => $members];
        }
        return response()->json(['sessions' => $cards]);
    }

    private function manageHelperInvitations(Request $request, int $userId): JsonResponse
    {
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', (int) $request->input('session_id'))->first();
        abort_unless($session, 404, 'Inventory session not found.');
        abort_unless($this->canManageSessions($request) && $this->canControlSession($request, $session), 403, 'Only an assigned clerk can manage helper invitations.');
        $service = app(\App\Services\HelperInvitation::class);
        if ($request->input('action') === 'helper_invite') {
            return response()->json($service->createScope($session, (int) $request->input('office_id'), (int) $request->input('expires_hours', 24), $userId));
        }
        if ($request->input('action') === 'helper_revoke') {
            DB::table('inventory_helper_invitation')->where('id', (int) $request->input('invitation_id'))->where('inventory_count_session_id', $session->inventory_count_session_id)->update(['revoked_at' => now(), 'updated_at' => now()]);
        }
        return response()->json([
            'offices' => $service->offices($session),
            'invitations' => DB::table('inventory_helper_invitation as i')->join('office as o', 'i.office_id', '=', 'o.office_id')
                ->where('i.inventory_count_session_id', $session->inventory_count_session_id)
                ->select('i.id', 'i.helper_name', 'o.office_name', 'i.expires_at', 'i.revoked_at', 'i.inventory_session_helper_id')->orderByDesc('i.id')->get()->map(function ($invitation) {
                    $invitation->members = DB::table('inventory_helper_scope_member as m')->join('inventory_session_helper as h', 'h.inventory_session_helper_id', '=', 'm.inventory_session_helper_id')->where('m.invitation_id', $invitation->id)
                        ->select('h.inventory_session_helper_id', 'h.helper_name')
                        ->selectSub(DB::table('inventory_count as ic')->selectRaw('COUNT(*)')->whereColumn('ic.inventory_session_helper_id', 'h.inventory_session_helper_id')->whereColumn('ic.inventory_count_session_id', 'h.inventory_count_session_id'), 'total_scans')
                        ->selectSub(DB::table('inventory_count as ic')->selectRaw('MAX(COALESCE(ic.scanned_at, ic.scan_datetime))')->whereColumn('ic.inventory_session_helper_id', 'h.inventory_session_helper_id')->whereColumn('ic.inventory_count_session_id', 'h.inventory_count_session_id'), 'last_scanned_at')->get();
                    return $invitation;
                }),
        ]);
    }

    private function sessionIdFromQrValue(string $value): int
    {
        $clean = trim($value);
        if ($clean === '') {
            return 0;
        }

        if (preg_match('/PCPE_SESSION:(\d+)/i', $clean, $matches) === 1) {
            return (int) $matches[1];
        }

        if (preg_match('/session[_-]?id=(\d+)/i', $clean, $matches) === 1) {
            return (int) $matches[1];
        }

        return ctype_digit($clean) ? (int) $clean : 0;
    }

    private function start(Request $request): JsonResponse
    {
        if (!$this->canManageSessions($request)) {
            return response()->json(['message' => 'Only Clerk Inventory can start sessions'], 403);
        }

        $sessionId = (int) $request->input('session_id', 0);
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Invalid session ID'], 400);
        }

        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $sessionId)->first();
        abort_unless($session, 404, 'Inventory session not found.');
        abort_unless($this->canControlSession($request, $session), 403, 'Only assigned clerks can start this count.');
        if ($session->scope_type === 'all') {
            $request->merge(['inventory_year' => $session->inventory_year]);
            return $this->startInventory($request, $this->authenticatedUserId($request));
        }
        $parent = app(\App\Services\HelperSessionLifecycle::class)->start($session);
        $userId = $this->authenticatedUserId($request);
        $this->persistJoinedSessionForUser($userId, $parent->inventory_count_session_id);
        $request->session()->put('joined_inventory_session_id', $parent->inventory_count_session_id);
        return response()->json(['message' => 'Helper session started. Other helper sessions remain running.']);
    }

    private function reopen(Request $request): JsonResponse
    {
        $data = $request->validate(['session_id' => 'required|integer', 'reason' => 'required|string|max:4000']);
        abort_unless(trim($data['reason']) !== '', 422, 'A reopening reason is required.');
        return DB::transaction(function () use ($request, $data) {
            $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $data['session_id'])->lockForUpdate()->first();
            abort_unless($session, 404, 'Inventory session not found.');
            abort_unless($this->canControlSession($request, $session), 403, 'Only an assigned clerk can reopen this count.');
            abort_unless((int) $session->status_id === 14 && empty($session->parent_inventory_session_id), 409, 'Only a completed main count can be reopened.');
            abort_unless(Schema::hasColumn('inventory_count_session', 'revision_number'), 503, 'Install the final workflow migration first.');
            $revision = (int) $session->revision_number + 1;
            DB::table('inventory_count_session')->where('inventory_count_session_id', $data['session_id'])->update([
                'status_id' => 16, 'revision_number' => $revision, 'reopened_at' => now(), 'ended_at' => null, 'updated_at' => now(),
            ]);
            \App\Services\WorkflowAudit::record('Inventory session reopened', $this->authenticatedUserId($request), [
                'inventory_count_session_id' => $data['session_id'], 'reason' => trim($data['reason']), 'revision_number' => $revision,
            ]);
            return response()->json(['message' => 'Count reopened for correction. Previous decisions and report versions are preserved.', 'revision_number' => $revision]);
        });
    }

    private function close(Request $request): JsonResponse
    {
        if (!$this->canManageSessions($request)) {
            return response()->json(['message' => 'Only Clerk Inventory can close sessions'], 403);
        }

        $sessionId = (int) $request->input('session_id', 0);
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Invalid session ID'], 400);
        }

        return DB::transaction(function () use ($request, $sessionId) {
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $sessionId)->lockForUpdate()->first();
        abort_unless($session, 404, 'Inventory count not found.');
        abort_unless($this->canControlSession($request, $session), 403, 'Only an assigned clerk can close this count.');

        abort_unless(in_array((int) $session->status_id, [13, 16], true), 409, 'Only ongoing or paused counts can be completed.');
        $coverageSession = app(\App\Services\HelperSessionLifecycle::class)->coverageSession($session);
        app(\App\Services\InventoryCoverage::class)->assertComplete($coverageSession);
        if ($coverageSession->inventory_count_session_id !== $session->inventory_count_session_id) {
            DB::table('inventory_count_session')->where('inventory_count_session_id', $sessionId)->update(['parent_inventory_session_id' => $coverageSession->inventory_count_session_id]);
        }

        DB::table('inventory_count_session')
            ->where('inventory_count_session_id', $sessionId)
            ->update([
                'status_id' => 14,
                'ended_at' => now(),
                'updated_at' => now(),
            ]);

        $this->clearJoinedSessionsForSessionIds([$sessionId]);

        return response()->json(['message' => 'Physical count completed. All eligible assets have confirmed Found or Not Found results. Discrepancy reconciliation remains separate.']);
        });
    }

    private function pause(Request $request): JsonResponse
    {
        $sessionId = (int) $request->input('session_id', 0);
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Invalid session ID'], 400);
        }

        $session = DB::table('inventory_count_session')
            ->where('inventory_count_session_id', $sessionId)
            ->first();

        if (!$session) {
            return response()->json(['message' => 'Inventory session not found'], 404);
        }

        if (!$this->canControlSession($request, $session)) {
            return response()->json(['message' => 'You cannot pause this count.'], 403);
        }

        if ((int) ($session->status_id ?? 0) !== 13) {
            return response()->json(['message' => 'Only an ongoing count can be paused.'], 400);
        }

        DB::table('inventory_count_session')
            ->where('inventory_count_session_id', $sessionId)
            ->update([
                'status_id' => 16,
                'updated_at' => now(),
            ]);

        $userId = $this->authenticatedUserId($request);
        if ($session->scope_type === 'all') {
            $this->persistJoinedSessionForUser($userId, $sessionId);
            $request->session()->put('joined_inventory_session_id', $sessionId);
        }
        return response()->json(['message' => 'Physical count paused.']);
    }

    private function continue(Request $request): JsonResponse
    {
        return $this->start($request);
    }

    private function join(Request $request): JsonResponse
    {
        if (!$this->canJoinSessions($request)) {
            return response()->json(['message' => 'Only Clerk Inventory can join sessions'], 403);
        }

        $userId = $this->authenticatedUserId($request);
        if ($userId <= 0) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $sessionId = (int) $request->input('session_id', 0);
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Invalid session ID'], 400);
        }

        $session = DB::table('inventory_count_session')
            ->where('inventory_count_session_id', $sessionId)
            ->first();

        if (!$session) {
            return response()->json(['message' => 'Inventory session not found'], 404);
        }

        if (!in_array((int) ($session->status_id ?? 0), [12, 13], true)) {
            return response()->json(['message' => 'Only planned or ongoing sessions can be joined'], 400);
        }

        if (!$this->canAccessSessionForUser($request, $session)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        $this->persistJoinedSessionForUser($userId, $sessionId);
        $request->session()->put('joined_inventory_session_id', $sessionId);

        return response()->json([
            'message' => 'Inventory session joined successfully.',
            'joined_session_id' => $sessionId,
            'joined_session' => $this->joinedSession($request),
        ]);
    }

    private function sessions(Request $request): array
    {
        $role = $this->normalizedRole($request);
        $userId = $this->authenticatedUserId($request);
        $visibilitySql = '';
        $bindings = [];

        if ($role === 'clerk inventory') {
            $visibilitySql = 'AND ics.assigned_clerk_user_id = ?';
            $bindings[] = $userId;
        }

        $revisionSelect = Schema::hasColumn('inventory_count_session', 'revision_number') ? 'ics.revision_number, ics.reopened_at,' : '1 AS revision_number, NULL AS reopened_at,';
        $sessions = DB::select("
            SELECT $revisionSelect ics.inventory_count_session_id,
                   COALESCE(ics.inventory_year, YEAR(ics.created_at)) AS inventory_year,
                   ics.session_name,
                   ics.scope_type,
                   ics.department_id,
                   ics.status_id,
                   CASE
                     WHEN ics.status_id = 13 THEN 'Ongoing'
                     WHEN ics.status_id = 14 THEN 'Completed'
                     WHEN ics.status_id = 15 THEN 'Cancelled'
                     WHEN ics.status_id = 16 THEN 'Paused'
                     ELSE 'Planned'
                   END AS status_label,
                   ics.remarks,
                   ics.assigned_clerk_user_id,
                   CONCAT(COALESCE(cu.first_name, ''), ' ', COALESCE(cu.last_name, '')) AS assigned_clerk_name,
                   CONCAT(COALESCE(cu.first_name, ''), ' ', COALESCE(cu.last_name, '')) AS assigned_clerk_names,
                   ics.assigned_clerk_user_id AS assigned_clerk_user_ids,
                   CASE WHEN ics.assigned_clerk_user_id IS NULL THEN 0 ELSE 1 END AS assigned_clerk_count,
                   ics.scheduled_start_date, ics.scheduled_end_date, ics.parent_inventory_session_id,
                   ics.started_at,
                   ics.ended_at,
                   COALESCE(metrics.total_scanned, 0) AS total_scanned,
                   COALESCE(metrics.unique_scanned_assets, 0) AS unique_scanned_assets,
                   COALESCE(metrics.discrepancy_count, 0) AS discrepancy_count,
                   COALESCE(metrics.duplicates, 0) AS duplicates,
                   COALESCE(metrics.pending_validation, 0) AS pending_validation
            FROM inventory_count_session ics
            LEFT JOIN user cu ON ics.assigned_clerk_user_id = cu.user_id
            LEFT JOIN (
                SELECT inventory_count_session_id,
                       COUNT(*) AS total_scanned,
                       COUNT(DISTINCT asset_id) AS unique_scanned_assets,
                       SUM(
                           CASE
                             WHEN is_duplicate = 1 OR is_location_match = 0 OR is_condition_match = 0 OR asset_id IS NULL
                             THEN 1
                             ELSE 0
                           END
                       ) AS discrepancy_count,
                       SUM(CASE WHEN is_duplicate = 1 THEN 1 ELSE 0 END) AS duplicates,
                       SUM(
                           CASE
                             WHEN (is_duplicate = 1 OR is_location_match = 0 OR is_condition_match = 0 OR asset_id IS NULL)
                                  AND discrepancy_status = 'pending'
                             THEN 1
                             ELSE 0
                           END
                       ) AS pending_validation
                FROM inventory_count
                GROUP BY inventory_count_session_id
            ) metrics ON ics.inventory_count_session_id = metrics.inventory_count_session_id
            WHERE 1=1
            $visibilitySql
            ORDER BY ics.created_at DESC, ics.inventory_count_session_id DESC
            LIMIT 30
        ", $bindings);

        return array_map(fn ($session) => $this->withSessionProgress($session), $sessions);
    }

    private function currentSession(Request $request): ?object
    {
        $role = $this->normalizedRole($request);
        $userId = $this->authenticatedUserId($request);
        $joinedSession = $this->joinedSession($request);
        if ($joinedSession && in_array((int) ($joinedSession->status_id ?? 0), [13, 16], true)) {
            return $joinedSession;
        }

        $visibilitySql = '';
        $bindings = [];

        if ($role === 'clerk inventory') {
            $visibilitySql = 'AND ics.assigned_clerk_user_id = ?';
            $bindings[] = $userId;
        }

        $session = DB::selectOne("
            SELECT ics.inventory_count_session_id,
                   COALESCE(ics.inventory_year, YEAR(ics.created_at)) AS inventory_year,
                   ics.session_name,
                   ics.scope_type,
                   ics.department_id,
                   ics.status_id,
                   CASE
                     WHEN ics.status_id = 13 THEN 'Ongoing'
                     WHEN ics.status_id = 14 THEN 'Completed'
                     WHEN ics.status_id = 15 THEN 'Cancelled'
                     WHEN ics.status_id = 16 THEN 'Paused'
                     ELSE 'Planned'
                   END AS status_label,
                   ics.remarks,
                   CONCAT(COALESCE(cu.first_name, ''), ' ', COALESCE(cu.last_name, '')) AS assigned_clerk_name,
                   CONCAT(COALESCE(cu.first_name, ''), ' ', COALESCE(cu.last_name, '')) AS assigned_clerk_names,
                   ics.assigned_clerk_user_id AS assigned_clerk_user_ids,
                   CASE WHEN ics.assigned_clerk_user_id IS NULL THEN 0 ELSE 1 END AS assigned_clerk_count,
                   ics.assigned_clerk_user_id,
                   ics.scheduled_start_date, ics.scheduled_end_date, ics.parent_inventory_session_id,
                   ics.started_at,
                   ics.ended_at,
                   (
                       SELECT COUNT(*)
                       FROM inventory_count ic
                       WHERE ic.inventory_count_session_id = ics.inventory_count_session_id
                   ) AS total_scanned,
                   (
                       SELECT COUNT(DISTINCT ic.asset_id)
                       FROM inventory_count ic
                       WHERE ic.inventory_count_session_id = ics.inventory_count_session_id
                         AND ic.asset_id IS NOT NULL
                   ) AS unique_scanned_assets,
                   (
                       SELECT COUNT(*)
                       FROM inventory_count ic
                       WHERE ic.inventory_count_session_id = ics.inventory_count_session_id
                         AND (ic.is_duplicate = 1 OR ic.is_location_match = 0 OR ic.is_condition_match = 0 OR ic.asset_id IS NULL)
                   ) AS discrepancy_count,
                   (
                       SELECT COUNT(*)
                       FROM inventory_count ic
                       WHERE ic.inventory_count_session_id = ics.inventory_count_session_id
                         AND ic.is_duplicate = 1
                   ) AS duplicates,
                   (
                       SELECT COUNT(*)
                       FROM inventory_count ic
                       WHERE ic.inventory_count_session_id = ics.inventory_count_session_id
                         AND (ic.is_duplicate = 1 OR ic.is_location_match = 0 OR ic.is_condition_match = 0 OR ic.asset_id IS NULL)
                         AND ic.discrepancy_status = 'pending'
                   ) AS pending_validation
            FROM inventory_count_session ics
            LEFT JOIN user cu ON ics.assigned_clerk_user_id = cu.user_id
            WHERE ics.status_id IN (13, 16)
            $visibilitySql
            ORDER BY CASE WHEN ics.scope_type = 'all' THEN 0 ELSE 1 END, CASE WHEN ics.status_id = 13 THEN 0 ELSE 1 END, ics.started_at DESC, ics.inventory_count_session_id DESC
            LIMIT 1
        ", $bindings);

        return $session ? $this->withSessionProgress($session) : null;
    }

    private function monitorPayload(Request $request): array
    {
        if ($request->filled('session_id')) {
            $selectedSession = DB::table('inventory_count_session')->where('inventory_count_session_id', (int) $request->query('session_id'))->first();
            abort_unless($selectedSession, 404, 'Inventory not found.');
            abort_unless($this->canAccessSessionForUser($request, $selectedSession), 403, 'You are not assigned to this inventory.');
            $currentSession = null;
            $joinedSession = null;
            $joinedSessionId = 0;
        } else {
            $currentSession = $this->currentSession($request);
            $joinedSession = $this->joinedSession($request);
            $joinedSessionId = $this->joinedSessionId($request);
            $selectedSession = $joinedSession ?: $currentSession;
        }
        $sessionId = (int) ($selectedSession->inventory_count_session_id ?? 0);

        if ($sessionId <= 0) {
            return [
                'current_session' => $currentSession,
                'joined_session_id' => $joinedSessionId,
                'joined_session' => $joinedSession,
                'stats' => [
                    'total_scanned' => 0,
                    'unique_scanned_assets' => 0,
                    'target_assets' => 0,
                    'remaining_assets' => 0,
                    'completion_percent' => 0,
                    'duplicates' => 0,
                    'discrepancies' => 0,
                    'verified' => 0,
                    'pending_validation' => 0,
                    'disposal_candidates' => 0,
                ],
                'scan_contributors' => [],
                'latest_scans' => [],
                'discrepancies' => [],
            ];
        }

        $coverage = app(\App\Services\InventoryCoverage::class)->summary($selectedSession);
        $targetAssets = $coverage['target'];
        $uniqueScannedAssets = $coverage['scanned'];
        $remainingAssets = max(0, $targetAssets - $uniqueScannedAssets);
        $completionPercent = $targetAssets > 0 ? round(min(100, ($uniqueScannedAssets / $targetAssets) * 100), 1) : 0;

        return [
            'current_session' => $currentSession,
            'joined_session_id' => $joinedSessionId,
            'joined_session' => $joinedSession,
            'stats' => [
                'total_scanned' => $this->scalarInt('SELECT COUNT(*) AS total FROM inventory_count WHERE inventory_count_session_id = ?', [$sessionId]),
                'unique_scanned_assets' => $uniqueScannedAssets,
                'target_assets' => $targetAssets,
                'remaining_assets' => $remainingAssets,
                'completion_percent' => $completionPercent,
                'duplicates' => $this->scalarInt('SELECT COUNT(*) AS total FROM inventory_count WHERE inventory_count_session_id = ? AND is_duplicate = 1', [$sessionId]),
                'discrepancies' => $this->scalarInt('SELECT COUNT(*) AS total FROM inventory_count WHERE inventory_count_session_id = ? AND (is_duplicate = 1 OR is_location_match = 0 OR is_condition_match = 0 OR asset_id IS NULL)', [$sessionId]),
                'verified' => $this->scalarInt("SELECT COUNT(*) AS total FROM inventory_count WHERE inventory_count_session_id = ? AND discrepancy_status IN ('valid', 'invalid', 'confirmed', 'rejected', 'recheck')", [$sessionId]),
                'pending_validation' => $this->scalarInt("SELECT COUNT(*) AS total FROM inventory_count WHERE inventory_count_session_id = ? AND (is_duplicate = 1 OR is_location_match = 0 OR is_condition_match = 0 OR asset_id IS NULL) AND discrepancy_status = 'pending'", [$sessionId]),
                'disposal_candidates' => $this->scalarInt("SELECT COUNT(*) AS total FROM inventory_count WHERE inventory_count_session_id = ? AND disposal_verification_status = 'candidate'", [$sessionId]),
                'my_scans' => $this->scalarInt('SELECT COUNT(*) AS total FROM inventory_count WHERE inventory_count_session_id = ? AND scanned_by_user_id = ?', [$sessionId, $this->authenticatedUserId($request)]),
            ],
            'review_summary' => $this->reviewSummary($sessionId),
            'selected_session' => $selectedSession,
            'verification_summary' => app(\App\Services\PhysicalVerification::class)->summary($selectedSession),
            'helper_activity' => $this->helperActivity($selectedSession),
            'scan_contributors' => $this->scanContributors($sessionId),
            'latest_scans' => $this->scanRecords($sessionId, 8, false),
            'discrepancies' => $this->scanRecords($sessionId, 8, true),
        ];
    }

    private function reviewSummary(int $sessionId): array
    {
        $summary = ['pending' => 0, 'recheck' => 0, 'reviewed' => 0, 'unknown' => 0];
        $rows = DB::table('inventory_count')->where('inventory_count_session_id', $sessionId)
            ->where(function ($query) { $query->where('is_duplicate', 1)->orWhere('is_location_match', 0)->orWhere('is_condition_match', 0)->orWhereNull('asset_id'); })
            ->select('discrepancy_status')->get();
        foreach ($rows as $row) {
            $status = strtolower(trim($row->discrepancy_status ?? 'pending'));
            $key = match ($status) {
                '', 'pending' => 'pending',
                'recheck', 'recount', 'reinspection' => 'recheck',
                'confirmed', 'verified', 'rejected', 'valid', 'invalid' => 'reviewed',
                default => 'unknown',
            };
            $summary[$key]++;
        }
        return $summary;
    }

    private function helperActivity(object $session): array
    {
        if (!Schema::hasTable('inventory_helper_invitation')) return [];
        $offices = array_map(fn ($office) => (int) $office->office_id, app(\App\Services\HelperInvitation::class)->offices($session));
        $rows = DB::table('inventory_helper_invitation as i')
            ->join('inventory_helper_scope_member as m', 'm.invitation_id', '=', 'i.id')
            ->join('inventory_session_helper as h', 'h.inventory_session_helper_id', '=', 'm.inventory_session_helper_id')
            ->join('office as o', 'o.office_id', '=', 'i.office_id')
            ->where('i.inventory_count_session_id', $session->inventory_count_session_id)
            ->select('i.id as invitation_id', 'h.inventory_session_helper_id as id', 'h.helper_name', 'i.office_id', 'o.office_name', 'i.expires_at', 'i.revoked_at', 'h.inventory_session_helper_id')->orderByDesc('i.id')->get();
        $scans = DB::table('inventory_count')->where('inventory_count_session_id', $session->inventory_count_session_id)
            ->whereNotNull('inventory_session_helper_id')->groupBy('inventory_session_helper_id')
            ->selectRaw('inventory_session_helper_id, COUNT(*) AS total_scans, MAX(COALESCE(scanned_at, scan_datetime)) AS last_scanned_at')->get()->keyBy('inventory_session_helper_id');
        foreach ($rows as $row) {
            $row->access_status = $row->revoked_at ? 'Revoked' : (now()->gte($row->expires_at) ? 'Expired' :
                (!in_array((int) $session->status_id, [12, 13, 16], true) || !in_array((int) $row->office_id, $offices, true) ? 'Inactive' : ($row->inventory_session_helper_id ? 'Joined' : 'Ready to join')));
            try {
                $scope = app(\App\Services\HelperInvitation::class)->sessionScope((object) ['id' => $row->invitation_id]);
                if ($scope) $row->office_name = implode(', ', array_column(app(\App\Services\HelperInvitation::class)->offices($scope), 'office_name'));
            } catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { $row->access_status = 'Inactive'; }
            $activity = $scans->get($row->inventory_session_helper_id);
            $row->total_scans = (int) ($activity->total_scans ?? 0);
            $row->last_scanned_at = $activity->last_scanned_at ?? null;
        }
        return $rows->all();
    }

    private function scanContributors(int $sessionId): array
    {
        return DB::select("
            SELECT ic.scanned_by_user_id AS user_id,
                   TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS full_name,
                   COUNT(*) AS total_scans,
                   MAX(COALESCE(ic.scanned_at, ic.scan_datetime)) AS last_scanned_at
            FROM inventory_count ic
            LEFT JOIN user u ON ic.scanned_by_user_id = u.user_id
            LEFT JOIN inventory_session_helper h ON h.inventory_session_helper_id = ic.inventory_session_helper_id
            WHERE ic.inventory_count_session_id = ? AND ic.inventory_session_helper_id IS NULL
            GROUP BY ic.scanned_by_user_id, u.first_name, u.last_name
            ORDER BY total_scans DESC, last_scanned_at DESC
            LIMIT 8
        ", [$sessionId]);
    }

    private function scanRecords(int $sessionId, int $limit = 12, bool $discrepanciesOnly = false): array
    {
        $safeLimit = max(1, min(50, $limit));
        $where = $discrepanciesOnly
            ? "AND (ic.is_duplicate = 1 OR ic.is_location_match = 0 OR ic.is_condition_match = 0 OR ic.asset_id IS NULL)"
            : '';

        return DB::select("
            SELECT ic.inventory_count_id,
                   ic.asset_id,
                   ic.qr_code_string,
                   COALESCE(ic.scanned_at, ic.scan_datetime) AS scanned_at,
                   ic.is_duplicate,
                   ic.is_location_match,
                   ic.is_condition_match,
                   ic.discrepancy_status,
                   ic.condition_verification_status,
                   ic.disposal_verification_status,
                   ic.remarks,
                   ic.scanned_location_text,
                   ic.updated_at,
                   a.property_number,
                   COALESCE(ar.article_name, ic.qr_code_string) AS asset_name,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(expected_location.building, ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''))), ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''), expected_office.office_name, '-') AS expected_location_name,
                   COALESCE(NULLIF(ic.scanned_location_text, ''), NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(expected_location.building, ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''))), ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''), expected_office.office_name, '-') AS scanned_location_name,
                   recorded_condition.condition_label AS recorded_condition_label,
                   observed_condition.condition_label AS observed_condition_label,
                   COALESCE(h.helper_name, CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS scanned_by_name,
                   CASE
                     WHEN ic.asset_id IS NULL THEN 'Unregistered QR'
                     WHEN ic.is_duplicate = 1 THEN 'Duplicate scan'
                     WHEN ic.is_location_match = 0 THEN 'Location mismatch'
                     WHEN ic.is_condition_match = 0 THEN 'Condition mismatch'
                     ELSE 'Matched'
                   END AS scan_status_label
            FROM inventory_count ic
            LEFT JOIN asset a ON ic.asset_id = a.asset_id
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN location expected_location ON a.location_id = expected_location.location_id
            LEFT JOIN office expected_office ON a.office_id = expected_office.office_id
            LEFT JOIN condition_rate recorded_condition ON a.condition_rate_id = recorded_condition.condition_rate_id
            LEFT JOIN condition_rate observed_condition ON ic.observed_condition_rate_id = observed_condition.condition_rate_id
            LEFT JOIN user u ON ic.scanned_by_user_id = u.user_id
            LEFT JOIN inventory_session_helper h ON h.inventory_session_helper_id = ic.inventory_session_helper_id
            WHERE ic.inventory_count_session_id = ?
            $where
            ORDER BY ic.scanned_at DESC, ic.inventory_count_id DESC
            LIMIT $safeLimit
        ", [$sessionId]);
    }

    private function staffByRole(string $role): array
    {
        return DB::select("
            SELECT u.user_id,
                   CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS full_name
            FROM user u
            INNER JOIN user_type ut ON u.user_type_id = ut.user_type_id
            WHERE ut.role = ?
            ORDER BY full_name ASC
        ", [$role]);
    }

    private function scopeOptions(): array
    {
        return [
            'departments' => DB::select("
                SELECT d.department_id,
                       d.department_name,
                       COUNT(a.asset_id) AS asset_count
                FROM department d
                LEFT JOIN office o ON o.department_id = d.department_id
                LEFT JOIN asset a ON a.office_id = o.office_id
                GROUP BY d.department_id, d.department_name
                ORDER BY d.department_name ASC
            "),
            'offices' => DB::select("
                SELECT o.office_id,
                       o.office_name,
                       o.department_id,
                       d.department_name,
                       COUNT(a.asset_id) AS asset_count
                FROM office o
                LEFT JOIN department d ON o.department_id = d.department_id
                LEFT JOIN asset a ON a.office_id = o.office_id
                GROUP BY o.office_id, o.office_name, o.department_id, d.department_name
                ORDER BY COALESCE(d.department_name, 'Independent Offices') ASC, o.office_name ASC
            "),
        ];
    }

    private function resolveScopePayload(array $data): array
    {
        if (($data['scope_type'] ?? 'office') === 'department') {
            $departmentId = (int) ($data['scope_department_id'] ?? 0);
            if ($departmentId <= 0 || !DB::table('department')->where('department_id', $departmentId)->exists()) {
                throw ValidationException::withMessages(['scope_department_id' => ['Select an existing department.']]);
            }
            return ['scope_type' => 'department', 'department_id' => $departmentId, 'office_ids' => []];
        }
        $officeIds = collect($data['scope_office_ids'] ?? [])->map(fn ($id) => (int) $id)->filter(fn ($id) => $id > 0)->unique()->values()->all();
        if (!$officeIds || DB::table('office')->whereIn('office_id', $officeIds)->count() !== count($officeIds)) {
            throw ValidationException::withMessages(['scope_office_ids' => ['Select at least one existing office.']]);
        }
        return ['scope_type' => 'office', 'department_id' => null, 'office_ids' => $officeIds];
    }

    private function joinedSessionId(Request $request): int
    {
        $userId = $this->authenticatedUserId($request);
        if ($userId > 0) {
            $joinedSessionId = (int) DB::table('inventory_user_session_join')
                ->where('user_id', $userId)
                ->value('inventory_count_session_id');

            if ($joinedSessionId > 0) {
                $request->session()->put('joined_inventory_session_id', $joinedSessionId);

                return $joinedSessionId;
            }
        }

        $legacyJoinedSessionId = (int) $request->session()->get('joined_inventory_session_id', 0);
        // Legacy browser selection is read-only. Only an explicit join persists membership.

        return $legacyJoinedSessionId;
    }

    private function joinedSession(Request $request): ?object
    {
        $joinedSessionId = $this->joinedSessionId($request);
        if ($joinedSessionId <= 0) {
            return null;
        }

        foreach ($this->sessions($request) as $session) {
            if (
                (int) ($session->inventory_count_session_id ?? 0) === $joinedSessionId
                && in_array((int) ($session->status_id ?? 0), [12, 13, 16], true)
            ) {
                return $session;
            }
        }

        $this->clearJoinedSessionForUser($this->authenticatedUserId($request));
        $request->session()->forget('joined_inventory_session_id');

        return null;
    }

    private function ensureInventoryTables(): void
    {
        app(\App\Services\InventorySchemaPrerequisites::class)->assertCore();
    }

    private function scalarInt(string $sql, array $bindings = []): int
    {
        $row = DB::selectOne($sql, $bindings);

        return (int) ($row->total ?? 0);
    }

    protected function authenticatedUserId(Request $request): int
    {
        return parent::authenticatedUserId($request);
    }

    private function normalizedRole(Request $request): string
    {
        return $this->normalizedUserType($request);
    }

    private function canManageSessions(Request $request): bool
    {
        $role = $this->normalizedRole($request);

        return $this->roleCan($request, 'inventory_sessions.manage');
    }

    private function canJoinSessions(Request $request): bool
    {
        $role = $this->normalizedRole($request);

        return $this->roleCan($request, 'inventory_sessions.join');
    }

    private function canAccessSessionForUser(Request $request, object $session): bool
    {
        $role = $this->normalizedRole($request);
        $userId = $this->authenticatedUserId($request);

        if ($this->roleCan($request, 'discrepancies.review')) {
            return true;
        }

        if ($role === 'clerk inventory') {
            return (int) ($session->assigned_clerk_user_id ?? 0) === $userId;
        }

        return false;
    }

    private function canControlSession(Request $request, object $session): bool
    {
        $role = $this->normalizedRole($request);
        return $role === 'clerk inventory' && $this->canAccessSessionForUser($request, $session);
    }

    private function persistJoinedSessionForUser(int $userId, int $sessionId): void
    {
        if ($userId <= 0 || $sessionId <= 0) {
            return;
        }

        $existing = DB::table('inventory_user_session_join')
            ->where('user_id', $userId)
            ->exists();

        if ($existing) {
            DB::table('inventory_user_session_join')
                ->where('user_id', $userId)
                ->update([
                    'inventory_count_session_id' => $sessionId,
                    'updated_at' => now(),
                ]);

            return;
        }

        DB::table('inventory_user_session_join')->insert([
            'user_id' => $userId,
            'inventory_count_session_id' => $sessionId,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function clearJoinedSessionForUser(int $userId): void
    {
        if ($userId <= 0) {
            return;
        }

        DB::table('inventory_user_session_join')
            ->where('user_id', $userId)
            ->delete();
    }

    private function clearJoinedSessionsForSessionIds(array $sessionIds): void
    {
        $cleanSessionIds = collect($sessionIds)
            ->map(fn ($value) => (int) $value)
            ->filter(fn ($value) => $value > 0)
            ->unique()
            ->values()
            ->all();

        if (empty($cleanSessionIds)) {
            return;
        }

        DB::table('inventory_user_session_join')
            ->whereIn('inventory_count_session_id', $cleanSessionIds)
            ->delete();
    }

    private function withSessionProgress(object $session): object
    {
        $session = app(\App\Services\InventorySessionScope::class)->describe($session);
        $session->historical_scanned_assets = app(\App\Services\InventoryCoverage::class)->summary($session)['scanned'];
        $coverageSession = app(\App\Services\HelperSessionLifecycle::class)->coverageSession($session);
        $session->progress_inventory_session_id = $coverageSession->inventory_count_session_id;
        $session->review_scope_office_ids = in_array($session->scope_type, ['office', 'department'], true)
            ? array_column(app(\App\Services\HelperInvitation::class)->offices($session), 'office_id') : null;
        $scans = DB::table('inventory_count as ic')->leftJoin('asset as a', 'a.asset_id', '=', 'ic.asset_id')
            ->where('ic.inventory_count_session_id', $coverageSession->inventory_count_session_id);
        if ($session->review_scope_office_ids !== null) $scans->whereIn('a.office_id', $session->review_scope_office_ids);
        $session->total_scanned = (clone $scans)->count();
        $session->pending_validation = 0;
        foreach ((clone $scans)->select('ic.*', 'a.status_id as asset_status_id')->get() as $scan) {
            if ((int) $scan->asset_status_id === 7 || $scan->disposal_verification_status === 'disposed') continue;
            $pending = fn ($status) => in_array(strtolower(trim($status ?: 'pending')), ['pending', 'recheck', 'recount', 'reinspection'], true);
            $other = $scan->asset_id === null || (int) $scan->is_duplicate === 1 || (int) $scan->is_location_match === 0;
            if ($other && $pending($scan->discrepancy_status)) $session->pending_validation++;
            if ($scan->asset_id !== null && (int) $scan->is_condition_match === 0) {
                $status = $scan->condition_verification_status ?: 'pending';
                if (!$other && $status === 'pending' && !$pending($scan->discrepancy_status)) $status = $scan->discrepancy_status;
                if ($pending($status)) $session->pending_validation++;
            }
        }
        $coverage = app(\App\Services\InventoryCoverage::class)->summary($coverageSession);
        $targetAssets = $coverage['target'];
        $uniqueScannedAssets = $coverage['scanned'];
        $session->target_assets = $targetAssets;
        $session->unique_scanned_assets = $uniqueScannedAssets;
        $session->remaining_assets = max(0, $targetAssets - $uniqueScannedAssets);
        $session->verification_remaining_assets = app(\App\Services\PhysicalVerification::class)->unresolved($coverageSession);
        $session->completion_percent = $targetAssets > 0
            ? round(min(100, ($uniqueScannedAssets / $targetAssets) * 100), 1)
            : 0;

        return $session;
    }

    private function hasOverlappingOpenSession(array $scope): bool
    {
        $newOfficeIds = $this->officeIdsForScope($scope);
        if (empty($newOfficeIds)) {
            return false;
        }

        $openSessions = DB::table('inventory_count_session')
            ->where('scope_type', '<>', 'all')
            ->whereIn('status_id', [12, 13, 16])
            ->get(['inventory_count_session_id', 'scope_type', 'department_id']);

        foreach ($openSessions as $session) {
            if (!empty(array_intersect($newOfficeIds, $this->officeIdsForSession($session)))) {
                return true;
            }
        }

        return false;
    }

    private function officeIdsForScope(array $scope): array
    {
        return app(\App\Services\InventorySessionScope::class)->officeIds($scope);
    }

    private function officeIdsForSession(object $session): array
    {
        return app(\App\Services\InventorySessionScope::class)->officeIds($session);
    }

    private function sessionTargetAssets(?object $session): int
    {
        if (!$session) return 0;
        return app(\App\Services\InventorySessionScope::class)->apply(DB::table('asset'), $session, 'office_id')->count();
    }
}
