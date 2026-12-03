<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class InventoryCountsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $userId = $this->authenticatedUserId($request);
        $helper = $this->helperContext($request);
        if ($userId <= 0 && !$helper) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $this->ensureInventoryTables();
        $view = trim((string) $request->query('view', 'scans'));
        abort_if($helper && !in_array($view, ['scans', 'version'], true), 403, 'Helpers can only view their own scan records.');
        // Reviewers can review all sessions; scanning keeps its existing session scope.
        if ($view === 'review') {
            abort_unless($this->canValidate($request), 403, 'Only authorized reviewers can view inventory findings across sessions.');
            $reviewSessionId = max(0, (int) $request->query('session_id', 0));
            if ($reviewSessionId > 0) {
                abort_unless($this->canAccessSession($request, $reviewSessionId), 403, 'You are not assigned to this inventory session.');
            }
            return response()->json(['records' => $this->records($reviewSessionId, 'review')]);
        }
        $sessionId = $this->resolveSessionId($request, (int) $request->query('session_id', 0));
        $isDisposalView = $view === 'disposal';

        if ($sessionId <= 0 && !$isDisposalView) {
            return response()->json(['records' => []]);
        }

        if ($sessionId > 0 && !$this->canAccessSession($request, $sessionId)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        if ($view === 'version') {
            return response()->json([
                'version' => $this->scanVersion($sessionId),
            ]);
        }

        if ($view === 'session-scans') {
            $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $sessionId)->first();
            abort_unless($scope && in_array($scope->scope_type, ['office', 'department'], true), 422, 'Select an office or department session.');
            $coverage = app(\App\Services\HelperSessionLifecycle::class)->coverageSession($scope);
            abort_unless($this->canAccessSession($request, (int) $coverage->inventory_count_session_id), 403, 'You are not assigned to the main inventory.');
            $officeIds = array_column(app(\App\Services\HelperInvitation::class)->offices($scope), 'office_id');
            return response()->json(['records' => $this->records((int) $coverage->inventory_count_session_id, 'session-scans', null, $officeIds)]);
        }

        return response()->json([
            'records' => match ($view) {
                'discrepancies' => $this->records($sessionId, 'discrepancies'),
                'condition' => $this->records($sessionId, 'condition'),
                'disposal' => $this->disposalRecords($request, $sessionId),
                default => $this->records($sessionId, 'scans', $helper ? (int) $helper->inventory_session_helper_id : null),
            },
        ]);
    }

    private function scanVersion(int $sessionId): array
    {
        $version = DB::table('inventory_count')
            ->where('inventory_count_session_id', $sessionId)
            ->selectRaw('COUNT(*) AS total_scans')
            ->selectRaw('COALESCE(MAX(inventory_count_id), 0) AS latest_scan_id')
            ->selectRaw('MAX(COALESCE(scanned_at, scan_datetime)) AS latest_scanned_at')
            ->first();

        return [
            'total_scans' => (int) ($version->total_scans ?? 0),
            'latest_scan_id' => (int) ($version->latest_scan_id ?? 0),
            'latest_scanned_at' => $version->latest_scanned_at ?? null,
            'latest_rescan_id' => Schema::hasTable('inventory_rescan') ? (int) DB::table('inventory_rescan as r')
                ->join('inventory_count as ic', 'ic.inventory_count_id', '=', 'r.inventory_count_id')
                ->where('ic.inventory_count_session_id', $sessionId)->max('r.rescan_id') : 0,
            'latest_rescan_reviewed_at' => Schema::hasTable('inventory_rescan') ? DB::table('inventory_rescan as r')
                ->join('inventory_count as ic', 'ic.inventory_count_id', '=', 'r.inventory_count_id')
                ->where('ic.inventory_count_session_id', $sessionId)->max('r.reviewed_at') : null,
        ];
    }

    public function store(Request $request): JsonResponse
    {
        $userId = $this->authenticatedUserId($request);
        $helper = $this->helperContext($request);
        if ($userId <= 0 && !$helper) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $this->ensureInventoryTables();
        $action = trim((string) $request->input('action', ''));

        return match ($action) {
            'preview' => $this->preview($request),
            'scan' => $this->scan($request, $userId, $helper),
            'review_finding' => $this->reviewFinding($request),
            'validate_discrepancy' => $this->updateDiscrepancyStatus($request),
            'verify_condition' => $this->updateConditionStatus($request),
            'verify_disposal' => $this->updateDisposalStatus($request),
            'verify_disposal_case' => $this->updateDisposalCaseStatus($request),
            'finalize_disposal' => $this->finalizeDisposal($request),
            'finalize_disposal_case' => $this->finalizeDisposalCase($request),
            default => response()->json(['message' => 'Invalid action'], 400),
        };
    }

    private function scan(Request $request, int $userId, ?object $helper = null): JsonResponse
    {
        if (!$this->canScan($request)) {
            return response()->json(['message' => 'Only Clerk Inventory or registered helpers can scan assets'], 403);
        }

        $sessionId = $this->resolveSessionId($request, (int) $request->input('session_id', 0));
        if ($sessionId <= 0) {
            return response()->json(['message' => 'No active inventory session found'], 400);
        }

        if (!$this->canAccessSession($request, $sessionId)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        $session = $this->sessionRecord($sessionId);
        if (!$session) {
            return response()->json(['message' => 'Inventory session not found'], 404);
        }

        if ((int) ($session->status_id ?? 0) !== 13) {
            return response()->json(['message' => 'Scanning requires an ongoing inventory. Ask the clerk to start or continue the count.'], 423);
        }

        $qrCodeString = trim((string) $request->input('qr_code_string', ''));
        if ($helper && isset($helper->helper_scope_status_id) && (int) $helper->helper_scope_status_id !== 13) {
            return response()->json(['message' => 'Your helper session is not ongoing. Ask the clerk to start or continue your session.'], 423);
        }

        if ($qrCodeString === '') {
            return response()->json(['message' => 'QR code is required'], 400);
        }

        $asset = $this->findAsset($qrCodeString);

        $assetId = (int) ($asset->asset_id ?? 0);
        if (!$helper && $assetId > 0 && !$this->assetWithinSessionScope($session, $asset)) {
            return response()->json(['message' => 'This asset is outside the selected inventory session scope.'], 422);
        }

        if ($helper && isset($helper->helper_scope_office_ids)) {
            abort_if($assetId <= 0, 404, 'Asset not found. Check the property number, including letters and zeros, or scan the asset QR code.');
            abort_unless(in_array((int) $asset->office_id, $helper->helper_scope_office_ids, true), 422, 'This asset is outside the scope of your helper session.');
            $helper->helper_office_id = (int) $asset->office_id;
            $helper->helper_office_name = DB::table('office')->where('office_id', $asset->office_id)->value('office_name');
        }
        if ($helper && $assetId > 0 && (int) $asset->office_id !== (int) $helper->helper_office_id) {
            abort_unless($request->boolean('found_in_assigned_scope'), 422, 'This asset belongs to another office. Confirm it was physically found in your assigned office to report a location discrepancy.');
        }
        $observedConditionRateId = $request->filled('observed_condition_rate_id')
            ? (int) $request->input('observed_condition_rate_id')
            : null;
        $scannedLocationText = trim((string) $request->input('scanned_location', $request->input('scanned_location_text', '')));

        if ($helper) {
            $scannedLocationText = $helper->helper_office_name;
        }
        $isDuplicate = 0;
        if ($assetId > 0) {
            $isDuplicate = DB::table('inventory_count')
                ->where('inventory_count_session_id', $sessionId)
                ->where('asset_id', $assetId)
                ->exists() ? 1 : 0;
        }

        $isConditionMatch = 1;
        if ($assetId > 0 && $observedConditionRateId !== null && $asset->condition_rate_id !== null) {
            $isConditionMatch = (int) ((int) $asset->condition_rate_id === $observedConditionRateId);
        }
        $isDisposalCandidate = $assetId > 0
            && $observedConditionRateId !== null
            && $observedConditionRateId >= 4;

        $isLocationMatch = 1;
        if ($assetId > 0 && $scannedLocationText !== '') {
            $expectedLocation = mb_strtolower(trim((string) ($asset->expected_location_name ?? $asset->office_name ?? '')));
            $observedLocation = mb_strtolower($scannedLocationText);
            $isLocationMatch = ($expectedLocation !== '' && $observedLocation === $expectedLocation) ? 1 : 0;
        }

        if ($helper && $assetId > 0) {
            $isLocationMatch = (int) $asset->office_id === (int) $helper->helper_office_id ? 1 : 0;
        }
        $payload = [
            'inventory_count_session_id' => $sessionId,
            'asset_id' => ($assetId > 0 && !$isDuplicate) ? $assetId : null,
            'qr_code_string' => $qrCodeString,
            'scanned_by_user_id' => $userId > 0 ? $userId : null,
            'scanned_at' => now(),
            'scanned_location_id' => null,
            'scanned_location_text' => $scannedLocationText !== '' ? $scannedLocationText : null,
            'observed_condition_rate_id' => $observedConditionRateId,
            'remarks' => trim((string) $request->input('remarks', '')),
            'is_duplicate' => $isDuplicate,
            'is_location_match' => $assetId > 0 ? $isLocationMatch : 0,
            'is_condition_match' => $assetId > 0 ? $isConditionMatch : 0,
            'discrepancy_status' => 'pending',
            'condition_verification_status' => 'pending',
            'disposal_verification_status' => 'pending',
            'created_at' => now(),
            'updated_at' => now(),
        ];

        if (Schema::hasColumn('inventory_count', 'scan_datetime')) {
            $payload['scan_datetime'] = now();
        }

        if ($helper && Schema::hasColumn('inventory_count', 'inventory_session_helper_id')) {
            $payload['inventory_session_helper_id'] = (int) $helper->inventory_session_helper_id;
            DB::table('inventory_session_helper')
                ->where('inventory_session_helper_id', (int) $helper->inventory_session_helper_id)
                ->update(['last_seen_at' => now(), 'updated_at' => now()]);
        }

        $inventoryCountId = DB::table('inventory_count')->insertGetId($payload);
        $inspectionAssignmentId = null;

        if ($assetId > 0 && !$isDuplicate && !$isDisposalCandidate && ($isLocationMatch === 0 || $isConditionMatch === 0)) {
            $inspectionAssignmentId = $this->createInspectionAssignmentForInventoryCount(
                $inventoryCountId,
                $assetId,
                $userId,
                $isLocationMatch === 0,
                $isConditionMatch === 0,
                $isDisposalCandidate
            );
        }

        return response()->json([
            'success' => true,
            'inventory_count_id' => $inventoryCountId,
            'inspection_assignment_id' => $inspectionAssignmentId,
            'awaiting_report_review' => $isDisposalCandidate && !$isDuplicate,
            'message' => $assetId <= 0
                ? 'Scan saved, but QR is not registered in the asset list.'
                : ($isDuplicate
                    ? 'Duplicate scan recorded.'
                    : ($inspectionAssignmentId
                        ? ($isDisposalCandidate
                            ? 'Asset scanned successfully. Condition assessment was assigned to an inspector.'
                            : 'Asset scanned successfully. Inspector verification was assigned.')
                        : ($isDisposalCandidate ? 'Condition recorded. Include this asset in an unserviceable report for custodian review before inspection.' : 'Asset scanned successfully.'))),
            'asset_name' => $asset->article_name ?? null,
            'property_number' => $asset->property_number ?? null,
            'qr_code_string' => $qrCodeString,
            'expected_location' => $asset->expected_location_name ?? $asset->office_name ?? null,
            'recorded_condition' => $asset->recorded_condition_label ?? null,
            'observed_condition' => $assetId > 0 ? $this->conditionLabelFromId($observedConditionRateId) : null,
            'scanned_location' => $scannedLocationText !== '' ? $scannedLocationText : null,
            'scanned_by_name' => $helper->helper_name ?? null,
            'disposal_candidate' => $isDisposalCandidate,
            'scan_status_label' => $assetId <= 0
                ? 'Unregistered QR'
                : ($isDuplicate ? 'Duplicate scan' : ($isLocationMatch === 0 ? 'Location mismatch' : ($isConditionMatch ? 'Matched' : 'Condition mismatch'))),
        ]);
    }

    private function preview(Request $request): JsonResponse
    {
        if (!$this->canScan($request)) {
            return response()->json(['message' => 'Only Clerk Inventory or registered helpers can preview assets'], 403);
        }

        $helper = $this->helperContext($request);
        $sessionId = $this->resolveSessionId($request, (int) $request->input('session_id', 0));
        $qrCodeString = trim((string) $request->input('qr_code_string', ''));
        $session = $sessionId > 0 ? $this->sessionRecord($sessionId) : null;

        if ($sessionId > 0 && !$this->canAccessSession($request, $sessionId)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        if ($sessionId > 0 && !$session) {
            return response()->json(['message' => 'Inventory session not found'], 404);
        }

        if ($session && (int) ($session->status_id ?? 0) !== 13) {
            return response()->json(['message' => 'Scanning requires an ongoing inventory. Ask the clerk to start or continue the count.'], 423);
        }

        if ($helper && isset($helper->helper_scope_status_id) && (int) $helper->helper_scope_status_id !== 13) {
            return response()->json(['message' => 'Your helper session is not ongoing. Ask the clerk to start or continue your session.'], 423);
        }

        if ($qrCodeString === '') {
            return response()->json(['message' => 'QR code is required'], 400);
        }

        $asset = $this->findAsset($qrCodeString);
        $assetId = (int) ($asset->asset_id ?? 0);
        if (!$helper && $assetId > 0 && $session && !$this->assetWithinSessionScope($session, $asset)) {
            return response()->json(['message' => 'This asset is outside the selected inventory session scope.'], 422);
        }

        $isDuplicate = 0;
        $duplicateRecord = null;

        if ($sessionId > 0 && $assetId > 0) {
            $duplicateRecord = DB::table('inventory_count as ic')
                ->leftJoin('user as u', 'ic.scanned_by_user_id', '=', 'u.user_id')
                ->leftJoin('inventory_session_helper as ish', 'ic.inventory_session_helper_id', '=', 'ish.inventory_session_helper_id')
                ->where('ic.inventory_count_session_id', $sessionId)
                ->where('ic.asset_id', $assetId)
                ->orderByDesc('ic.scanned_at')
                ->orderByDesc('ic.inventory_count_id')
                ->first([
                    'ic.inventory_count_id',
                    'ic.scanned_at',
                    DB::raw("COALESCE(NULLIF(ish.helper_name, ''), NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), '')) AS scanned_by_name"),
                ]);
            $isDuplicate = $duplicateRecord ? 1 : 0;
        }

        if ($helper && isset($helper->helper_scope_office_ids)) {
            abort_if($assetId <= 0, 404, 'Asset not found. Check the property number, including letters and zeros, or scan the asset QR code.');
            abort_unless(in_array((int) $asset->office_id, $helper->helper_scope_office_ids, true), 422, 'This asset is outside the scope of your helper session.');
        }
        return response()->json([
            'requires_scope_confirmation' => $helper && !isset($helper->helper_scope_office_ids) && $assetId > 0 && (int) $asset->office_id !== (int) $helper->helper_office_id,
            'helper_office_name' => $helper->helper_office_name ?? null,
            'asset_found' => $assetId > 0,
            'asset_id' => $assetId > 0 ? $assetId : null,
            'asset_name' => $asset->article_name ?? $qrCodeString,
            'property_number' => $asset->property_number ?? null,
            'qr_code_string' => $qrCodeString,
            'expected_location' => $asset->expected_location_name ?? $asset->office_name ?? '-',
            'location_options' => !$helper && $assetId > 0 ? $this->scanLocationOptions() : [],
            'recorded_condition' => $asset->recorded_condition_label ?? '-',
            'is_duplicate' => $isDuplicate,
            'duplicate_scanned_by' => $duplicateRecord->scanned_by_name ?? null,
            'duplicate_scanned_at' => $duplicateRecord->scanned_at ?? null,
            'status_label' => $assetId <= 0
                ? 'Unregistered QR'
                : ($isDuplicate ? 'Duplicate scan' : 'Ready to scan'),
        ]);
    }

    private function scanLocationOptions(): array
    {
        // Use the same building / room label as the expected-location comparison.
        return DB::table('location')->get(['building', 'location_name', 'room_name'])
            ->map(fn ($location) => trim(implode(' - ', array_filter([
                $location->building,
                $location->location_name ?? $location->room_name,
            ], fn ($part) => $part !== null && $part !== ''))))
            ->concat(DB::table('office')->pluck('office_name')->map(fn ($name) => trim((string) $name)))
            ->filter(fn ($name) => $name !== '')
            ->unique()->sort(SORT_NATURAL | SORT_FLAG_CASE)->values()->all();
    }

    private function reviewFinding(Request $request): JsonResponse
    {
        if (!$this->canValidate($request)) {
            return response()->json(['message' => 'Only authorized reviewers can review inventory findings.'], 403);
        }
        $id = (int) $request->input('inventory_count_id', 0);
        $sessionId = (int) DB::table('inventory_count')->where('inventory_count_id', $id)->value('inventory_count_session_id');
        abort_if($sessionId <= 0, 404, 'Inventory count record not found.');
        abort_unless($this->canAccessSession($request, $sessionId), 403, 'You are not assigned to this inventory session.');
        app(\App\Services\InventoryFindingReview::class)->review(
            $id,
            (string) $request->input('issue_type', ''),
            (string) $request->input('status', ''),
            (string) $request->input('validation_remarks', ''),
            $this->authenticatedUserId($request)
        );
        return response()->json(['message' => 'Inventory finding reviewed.']);
    }

    private function updateDiscrepancyStatus(Request $request): JsonResponse
    {
        if (!$this->canValidate($request)) {
            return response()->json(['message' => 'Only Inspector or Property Custodian can validate discrepancies'], 403);
        }

        $inventoryCountId = (int) $request->input('inventory_count_id', 0);
        $status = $this->normalizeDiscrepancyReviewStatus((string) $request->input('status', 'pending'));
        $userId = $this->authenticatedUserId($request);
        $validationRemarks = trim((string) $request->input('validation_remarks', $request->input('inspector_remarks', '')));

        if ($inventoryCountId <= 0) {
            return response()->json(['message' => 'Invalid inventory count record.'], 400);
        }

        $sessionId = (int) DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->value('inventory_count_session_id');
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Inventory count record not found.'], 404);
        }

        if (!$this->canAccessSession($request, $sessionId)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        if ($validationRemarks === '') {
            return response()->json(['message' => 'Validation remarks are required.'], 422);
        }

        $payload = [
            'discrepancy_status' => $status,
            'discrepancy_verified_by_user_id' => $userId > 0 ? $userId : null,
            'updated_at' => now(),
        ];

        if (Schema::hasColumn('inventory_count', 'discrepancy_remarks')) {
            $payload['discrepancy_remarks'] = $validationRemarks;
        }

        DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->update($payload);

        return response()->json(['message' => 'Discrepancy status updated.']);
    }

    private function updateConditionStatus(Request $request): JsonResponse
    {
        if (!$this->canValidate($request)) {
            return response()->json(['message' => 'Only Inspector or Property Custodian can verify condition'], 403);
        }

        $inventoryCountId = (int) $request->input('inventory_count_id', 0);
        $status = trim((string) $request->input('status', 'pending'));
        $userId = $this->authenticatedUserId($request);
        $validationRemarks = trim((string) $request->input('validation_remarks', $request->input('inspector_remarks', '')));

        if ($inventoryCountId <= 0) {
            return response()->json(['message' => 'Invalid inventory count record.'], 400);
        }

        $sessionId = (int) DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->value('inventory_count_session_id');
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Inventory count record not found.'], 404);
        }

        if (!$this->canAccessSession($request, $sessionId)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        if ($validationRemarks === '') {
            return response()->json(['message' => 'Verification remarks are required.'], 422);
        }

        $payload = [
            'condition_verification_status' => $status,
            'condition_verified_by_user_id' => $userId > 0 ? $userId : null,
            'updated_at' => now(),
        ];

        if (Schema::hasColumn('inventory_count', 'condition_verification_remarks')) {
            $payload['condition_verification_remarks'] = $validationRemarks;
        }

        DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->update($payload);

        return response()->json(['message' => 'Condition verification updated.']);
    }

    private function updateDisposalStatus(Request $request): JsonResponse
    {
        if (!$this->canFinalizeDisposal($request)) {
            return response()->json(['message' => 'Only Property Custodian can approve disposal candidates'], 403);
        }

        $inventoryCountId = (int) $request->input('inventory_count_id', 0);
        $status = $this->normalizeDisposalReviewStatus((string) $request->input('status', 'pending'));
        $userId = $this->authenticatedUserId($request);
        $validationRemarks = trim((string) $request->input('validation_remarks', $request->input('inspector_remarks', '')));

        if ($inventoryCountId <= 0) {
            return response()->json(['message' => 'Invalid inventory count record.'], 400);
        }

        if ($status === '') {
            return response()->json(['message' => 'Invalid disposal verification status.'], 422);
        }

        if ($validationRemarks === '') {
            return response()->json(['message' => 'Validation remarks are required.'], 422);
        }

        $record = DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->first([
                'inventory_count_id',
                'inventory_count_session_id',
                'asset_id',
                'qr_code_string',
                'observed_condition_rate_id',
                'disposal_verification_status',
            ]);
        $sessionId = (int) ($record->inventory_count_session_id ?? 0);
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Inventory count record not found.'], 404);
        }

        if (!$this->canAccessSession($request, $sessionId)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        DB::transaction(function () use ($inventoryCountId, $record, $status, $userId, $validationRemarks, $request) {
            app(\App\Services\DisposalWorkflow::class)->lockForDecision('inventory_count', $inventoryCountId);
            if ($status === 'candidate') app(\App\Services\AssetDisposalPlan::class)->save($request, (int) $record->asset_id, 'inventory_count', $inventoryCountId, $userId);
            $payload = [
                'disposal_verification_status' => $status,
                'updated_at' => now(),
            ];

            if (Schema::hasColumn('inventory_count', 'disposal_verified_by_user_id')) {
                $payload['disposal_verified_by_user_id'] = $userId > 0 ? $userId : null;
            }

            if (Schema::hasColumn('inventory_count', 'disposal_verification_remarks')) {
                $payload['disposal_verification_remarks'] = $validationRemarks;
            }

            DB::table('inventory_count')
                ->where('inventory_count_id', $inventoryCountId)
                ->update($payload);

            $assetId = (int) ($record->asset_id ?? 0);
            if ($assetId > 0 && $status === 'not_candidate') {
                if (Schema::hasTable(\App\Services\UnserviceableAssetFlags::TABLE)) DB::table(\App\Services\UnserviceableAssetFlags::TABLE)->where('disposal_case_id', $disposalCaseId)->update([
                    'status' => 'closed', 'active_asset_id' => null, 'outcome' => 'Disposal declined; repair assessment required. '.$validationRemarks, 'updated_at' => now(),
                ]);
                app(\App\Services\RepairAssessment::class)->request($assetId, $userId, 'Disposal rejected: '.$validationRemarks);
            }
            if ($assetId > 0 && Schema::hasColumn('asset', 'status_id')) {
                DB::table('asset')
                    ->where('asset_id', $assetId)
                    ->update([
                        'status_id' => $status === 'candidate' ? 5 : 4,
                    ]);
            }
        });

        $assetLabel = trim((string) ($record->qr_code_string ?? ''));
        $this->audit(
            $userId,
            sprintf(
                "Disposal verification for inventory count #%d%s marked as %s.",
                $inventoryCountId,
                $assetLabel !== '' ? ' ('.$assetLabel.')' : '',
                str_replace('_', ' ', $status)
            )
        );

        foreach (['assets', 'issuance', 'alerts', 'dashboard', 'reports', 'inspections'] as $prefix) {
            $key = 'cache_version:'.$prefix;
            \Illuminate\Support\Facades\Cache::add($key, 1, now()->addDay());
            \Illuminate\Support\Facades\Cache::increment($key);
        }

        return response()->json([
            'message' => $status === 'candidate'
                ? 'Disposal candidate approved and asset marked as condemned.'
                : 'Disposal rejected. Asset held for repair assessment.',
            'status' => $status,
            'asset_status_id' => $status === 'candidate' ? 5 : 4,
        ]);
    }

    private function finalizeDisposal(Request $request): JsonResponse
    {
        if (!$this->canFinalizeDisposal($request)) {
            return response()->json(['message' => 'Only Property Custodian can finalize disposal'], 403);
        }

        $inventoryCountId = (int) $request->input('inventory_count_id', 0);
        $userId = $this->authenticatedUserId($request);
        $dateDisposed = trim((string) $request->input('date_disposed', ''));
        $modeOfDisposal = trim((string) $request->input('mode_of_disposal', ''));
        $referenceNumber = trim((string) $request->input('reference_number', $request->input('iirup_number', '')));
        $remarks = trim((string) $request->input('remarks', $request->input('validation_remarks', '')));

        if ($inventoryCountId <= 0) {
            return response()->json(['message' => 'Invalid inventory count record.'], 400);
        }

        if (!$this->validDate($dateDisposed) || $dateDisposed > now()->toDateString()) {
            return response()->json(['message' => 'A valid disposal date on or before today is required.'], 422);
        }

        if ($modeOfDisposal === '') {
            return response()->json(['message' => 'Mode of disposal is required.'], 422);
        }

        if ($referenceNumber === '') {
            return response()->json(['message' => 'Reference number is required.'], 422);
        }

        if ($remarks === '') {
            return response()->json(['message' => 'Final disposal remarks are required.'], 422);
        }

        $record = DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->first([
                'inventory_count_id',
                'inventory_count_session_id',
                'asset_id',
                'qr_code_string',
                'disposal_verification_status',
            ]);
        $sessionId = (int) ($record->inventory_count_session_id ?? 0);
        if ($sessionId <= 0) {
            return response()->json(['message' => 'Inventory count record not found.'], 404);
        }

        if (!$this->canAccessSession($request, $sessionId)) {
            return response()->json(['message' => 'You are not assigned to this inventory session.'], 403);
        }

        $assetId = (int) ($record->asset_id ?? 0);
        if ($assetId <= 0) {
            return response()->json(['message' => 'Only registered assets can be finalized for disposal.'], 422);
        }

        if (($record->disposal_verification_status ?? '') !== 'candidate') {
            return response()->json(['message' => 'Only approved disposal candidates can be finalized.'], 409);
        }

        $this->ensureDisposalTables();
        $disposalId = 0;

        DB::transaction(function () use (
            $inventoryCountId,
            $assetId,
            $userId,
            $dateDisposed,
            $modeOfDisposal,
            $referenceNumber,
            $remarks,
            &$disposalId,
            $request
        ) {
            app(\App\Services\DisposalWorkflow::class)->lockForDecision('inventory_count', $inventoryCountId, true);
            $plan = app(\App\Services\AssetDisposalPlan::class)->validateCompletion('inventory_count', $inventoryCountId, $modeOfDisposal);
            $remarks .= '\nReport: '.$plan->report_reference.'; '.$plan->details;
            $sales = $request->validate(['or_number' => 'nullable|string|max:100', 'sale_amount' => 'nullable|numeric|min:0']);
            $disposalTypeId = $this->disposalTypeIdFromMode($modeOfDisposal);
            $disposalPayload = $this->disposalPayload([
                'method_details' => $plan->details,
                'or_number' => $modeOfDisposal === 'Sale' ? ($sales['or_number'] ?? null) : null,
                'sale_amount' => $modeOfDisposal === 'Sale' ? ($sales['sale_amount'] ?? null) : null,
                'date_disposed' => $dateDisposed,
                'asset_id' => $assetId,
                'disposal_type_id' => $disposalTypeId,
                'inventory_count_id' => $inventoryCountId,
                'finalized_by_user_id' => $userId > 0 ? $userId : null,
                'reference_number' => $referenceNumber,
                'iirup_number' => $referenceNumber,
                'remarks' => $remarks,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $disposalId = (int) DB::table('disposal')->insertGetId($disposalPayload);

            if (Schema::hasColumn('asset', 'status_id')) {
                DB::table('asset')
                    ->where('asset_id', $assetId)
                    ->update(['status_id' => 7]);
            }

            DB::table('inventory_count')
                ->where('inventory_count_id', $inventoryCountId)
                ->update([
                    'disposal_verification_status' => 'disposed',
                    'disposal_verification_remarks' => $remarks,
                    'disposal_verified_by_user_id' => $userId > 0 ? $userId : null,
                    'updated_at' => now(),
                ]);
        });

        $assetLabel = trim((string) ($record->qr_code_string ?? ''));
        $this->audit(
            $userId,
            sprintf(
                "Finalized disposal #%d for inventory count #%d%s.",
                $disposalId,
                $inventoryCountId,
                $assetLabel !== '' ? ' ('.$assetLabel.')' : ''
            )
        );

        foreach (['assets', 'issuance', 'alerts', 'dashboard', 'reports', 'inspections'] as $prefix) {
            $key = 'cache_version:'.$prefix;
            \Illuminate\Support\Facades\Cache::add($key, 1, now()->addDay());
            \Illuminate\Support\Facades\Cache::increment($key);
        }

        return response()->json([
            'message' => 'Disposal finalized and asset marked as disposed.',
            'disposal_id' => $disposalId,
            'asset_status_id' => 7,
        ]);
    }

    private function updateDisposalCaseStatus(Request $request): JsonResponse
    {
        if (!$this->canFinalizeDisposal($request)) {
            return response()->json(['message' => 'Only Property Custodian can verify returned-asset disposal cases'], 403);
        }

        $disposalCaseId = (int) $request->input('disposal_case_id', 0);
        $status = $this->normalizeDisposalReviewStatus((string) $request->input('status', 'pending'));
        $userId = $this->authenticatedUserId($request);
        $validationRemarks = trim((string) $request->input('validation_remarks', $request->input('inspector_remarks', '')));

        if ($disposalCaseId <= 0) {
            return response()->json(['message' => 'Invalid disposal case record.'], 400);
        }

        if ($status === '') {
            return response()->json(['message' => 'Invalid disposal verification status.'], 422);
        }

        if ($validationRemarks === '') {
            return response()->json(['message' => 'Validation remarks are required.'], 422);
        }

        $this->ensureDisposalTables();
        $record = DB::table('disposal_case')
            ->where('disposal_case_id', $disposalCaseId)
            ->first(['disposal_case_id', 'asset_id', 'status']);

        if (!$record) {
            return response()->json(['message' => 'Disposal case record not found.'], 404);
        }

        if (($record->status ?? '') === 'disposed') {
            return response()->json(['message' => 'This disposal case is already finalized.'], 409);
        }

        DB::transaction(function () use ($disposalCaseId, $record, $status, $userId, $validationRemarks, $request) {
            app(\App\Services\DisposalWorkflow::class)->lockForDecision('disposal_case', $disposalCaseId);
            if ($status === 'candidate') app(\App\Services\AssetDisposalPlan::class)->save($request, (int) $record->asset_id, 'disposal_case', $disposalCaseId, $userId);
            DB::table('disposal_case')
                ->where('disposal_case_id', $disposalCaseId)
                ->update([
                    'status' => $status,
                    'reviewed_by_user_id' => $userId > 0 ? $userId : null,
                    'validation_remarks' => $validationRemarks,
                    'updated_at' => now(),
                ]);

            $assetId = (int) ($record->asset_id ?? 0);
            if ($assetId > 0 && $status === 'not_candidate') {
                app(\App\Services\RepairAssessment::class)->request($assetId, $userId, 'Disposal rejected: '.$validationRemarks);
            }
            if ($assetId > 0 && Schema::hasColumn('asset', 'status_id')) {
                DB::table('asset')
                    ->where('asset_id', $assetId)
                    ->update([
                        'status_id' => $status === 'candidate' ? 5 : 4,
                    ]);
            }
        });

        $this->audit(
            $userId,
            sprintf(
                'Disposal case #%d marked as %s.',
                $disposalCaseId,
                str_replace('_', ' ', $status)
            )
        );

        foreach (['assets', 'issuance', 'alerts', 'dashboard', 'reports', 'inspections'] as $prefix) {
            $key = 'cache_version:'.$prefix;
            \Illuminate\Support\Facades\Cache::add($key, 1, now()->addDay());
            \Illuminate\Support\Facades\Cache::increment($key);
        }

        return response()->json([
            'message' => $status === 'candidate'
                ? 'Returned asset approved as a disposal candidate and marked as condemned.'
                : 'Disposal rejected. Asset held for repair assessment.',
            'status' => $status,
            'asset_status_id' => $status === 'candidate' ? 5 : 4,
        ]);
    }

    private function finalizeDisposalCase(Request $request): JsonResponse
    {
        if (!$this->canFinalizeDisposal($request)) {
            return response()->json(['message' => 'Only Property Custodian can finalize disposal'], 403);
        }

        $disposalCaseId = (int) $request->input('disposal_case_id', 0);
        $userId = $this->authenticatedUserId($request);
        $dateDisposed = trim((string) $request->input('date_disposed', ''));
        $modeOfDisposal = trim((string) $request->input('mode_of_disposal', ''));
        $referenceNumber = trim((string) $request->input('reference_number', $request->input('iirup_number', '')));
        $remarks = trim((string) $request->input('remarks', $request->input('validation_remarks', '')));

        if ($disposalCaseId <= 0) {
            return response()->json(['message' => 'Invalid disposal case record.'], 400);
        }

        if (!$this->validDate($dateDisposed) || $dateDisposed > now()->toDateString()) {
            return response()->json(['message' => 'A valid disposal date on or before today is required.'], 422);
        }

        if ($modeOfDisposal === '') {
            return response()->json(['message' => 'Mode of disposal is required.'], 422);
        }

        if ($referenceNumber === '') {
            return response()->json(['message' => 'Reference number is required.'], 422);
        }

        if ($remarks === '') {
            return response()->json(['message' => 'Final disposal remarks are required.'], 422);
        }

        $this->ensureDisposalTables();
        $record = DB::table('disposal_case')
            ->where('disposal_case_id', $disposalCaseId)
            ->first(['disposal_case_id', 'asset_id', 'status']);

        if (!$record) {
            return response()->json(['message' => 'Disposal case record not found.'], 404);
        }

        $assetId = (int) ($record->asset_id ?? 0);
        if ($assetId <= 0) {
            return response()->json(['message' => 'Only registered assets can be finalized for disposal.'], 422);
        }

        if (($record->status ?? '') !== 'candidate') {
            return response()->json(['message' => 'Only approved disposal candidates can be finalized.'], 409);
        }

        $disposalId = 0;
        DB::transaction(function () use (
            $disposalCaseId,
            $assetId,
            $userId,
            $dateDisposed,
            $modeOfDisposal,
            $referenceNumber,
            $remarks,
            &$disposalId,
            $request
        ) {
            app(\App\Services\DisposalWorkflow::class)->lockForDecision('disposal_case', $disposalCaseId, true);
            $plan = app(\App\Services\AssetDisposalPlan::class)->validateCompletion('disposal_case', $disposalCaseId, $modeOfDisposal);
            $remarks .= '\nReport: '.$plan->report_reference.'; '.$plan->details;
            $sales = $request->validate(['or_number' => 'nullable|string|max:100', 'sale_amount' => 'nullable|numeric|min:0']);
            $disposalTypeId = $this->disposalTypeIdFromMode($modeOfDisposal);
            $disposalPayload = $this->disposalPayload([
                'method_details' => $plan->details,
                'or_number' => $modeOfDisposal === 'Sale' ? ($sales['or_number'] ?? null) : null,
                'sale_amount' => $modeOfDisposal === 'Sale' ? ($sales['sale_amount'] ?? null) : null,
                'date_disposed' => $dateDisposed,
                'asset_id' => $assetId,
                'disposal_type_id' => $disposalTypeId,
                'finalized_by_user_id' => $userId > 0 ? $userId : null,
                'reference_number' => $referenceNumber,
                'iirup_number' => $referenceNumber,
                'remarks' => $remarks,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $disposalId = (int) DB::table('disposal')->insertGetId($disposalPayload);

            if (Schema::hasColumn('asset', 'status_id')) {
                DB::table('asset')
                    ->where('asset_id', $assetId)
                    ->update(['status_id' => 7]);
            }

            DB::table('disposal_case')
                ->where('disposal_case_id', $disposalCaseId)
                ->update([
                    'status' => 'disposed',
                    'date_disposed' => $dateDisposed,
                    'mode_of_disposal' => $modeOfDisposal,
                    'reference_number' => $referenceNumber,
                    'final_remarks' => $remarks,
                    'disposal_id' => $disposalId,
                    'finalized_by_user_id' => $userId > 0 ? $userId : null,
                    'updated_at' => now(),
                ]);
            if (Schema::hasTable(\App\Services\UnserviceableAssetFlags::TABLE)) DB::table(\App\Services\UnserviceableAssetFlags::TABLE)->where('disposal_case_id', $disposalCaseId)->update([
                'status' => 'disposed', 'active_asset_id' => null, 'outcome' => 'Actual disposal recorded. '.$remarks, 'updated_at' => now(),
            ]);
        });

        $this->audit(
            $userId,
            sprintf('Finalized disposal #%d for disposal case #%d.', $disposalId, $disposalCaseId)
        );

        foreach (['assets', 'issuance', 'alerts', 'dashboard', 'reports', 'inspections'] as $prefix) {
            $key = 'cache_version:'.$prefix;
            \Illuminate\Support\Facades\Cache::add($key, 1, now()->addDay());
            \Illuminate\Support\Facades\Cache::increment($key);
        }

        return response()->json([
            'message' => 'Disposal finalized and returned asset marked as disposed.',
            'disposal_id' => $disposalId,
            'asset_status_id' => 7,
        ]);
    }

    private function disposalRecords(Request $request, int $sessionId): array
    {
        $caseRows = $this->disposalCaseRows($request);
        $inventoryRows = $this->canFinalizeDisposal($request) ? $this->records(0, 'disposal') : ($sessionId > 0 ? $this->records($sessionId, 'disposal') : []);

        foreach ($inventoryRows as $row) {
            $row->source_type = 'inventory_count';
            $row->source_label = 'Physical Count';
            $row->record_key = 'inventory_count:'.(int) ($row->inventory_count_id ?? 0);
        }

        $rows = array_merge($caseRows, $inventoryRows);
        // Fetch supporting data in batches, keeping each disposal tied to its source.
        $countIds = array_values(array_filter(array_map(fn ($row) => (int) ($row->inventory_count_id ?? 0), $inventoryRows)));
        if ($countIds !== [] && Schema::hasTable('disposal')) {
            $finalizations = DB::table('disposal as d')
                ->leftJoin('disposal_type as dt', 'd.disposal_type_id', '=', 'dt.disposal_type_id')
                ->leftJoin('user as u', 'd.finalized_by_user_id', '=', 'u.user_id')
                ->whereIn('d.inventory_count_id', $countIds)->orderByDesc('d.disposal_id')
                ->get(['d.inventory_count_id', 'd.date_disposed', 'dt.mode_of_disposal', 'd.reference_number', 'd.remarks as final_remarks', DB::raw("TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS finalized_by_name")])
                ->unique('inventory_count_id')->keyBy('inventory_count_id');
            foreach ($inventoryRows as $row) {
                $finalization = $finalizations->get($row->inventory_count_id);
                if ($finalization) foreach ((array) $finalization as $key => $value) $row->$key = $value;
            }
        }
        if (Schema::hasTable('asset_return')) {
            $assignmentIds = array_values(array_filter(array_map(fn ($row) => ($row->case_source ?? '') === 'return_inspection' ? (int) ($row->source_reference_id ?? 0) : 0, $caseRows)));
            $receipts = DB::table('asset_return')->whereIn('inspection_assignment_id', $assignmentIds)
                ->get(['inspection_assignment_id', 'received_at', 'received_location', 'receipt_notes'])->keyBy('inspection_assignment_id');
            foreach ($caseRows as $row) {
                $receipt = ($row->case_source ?? '') === 'return_inspection' ? $receipts->get($row->source_reference_id) : null;
                if ($receipt) foreach ((array) $receipt as $key => $value) $row->$key = $value;
            }
        }
        if (Schema::hasTable('inspection_record')) {
            $returnAssignmentIds = array_values(array_filter(array_map(fn ($row) => in_array($row->case_source ?? '', ['return_inspection', 'maintenance_inspection', 'unserviceable_inspection'], true) ? (int) ($row->source_reference_id ?? 0) : 0, $caseRows)));
            $inspections = DB::table('inspection_record as ir')
                ->leftJoin('condition_rate as cr', 'ir.observed_condition_rate_id', '=', 'cr.condition_rate_id')
                ->whereIn('ir.inspection_assignment_id', $returnAssignmentIds)->orderByDesc('ir.inspection_id')
                ->get(['ir.inspection_assignment_id', 'ir.inspection_date', 'ir.observed_location', 'ir.identity_verified', 'ir.location_verified', 'ir.condition_verified', 'cr.condition_label as observed_condition_label', DB::raw((Schema::hasColumn('inspection_record', 'unserviceable_reason') ? 'ir.unserviceable_reason' : 'NULL').' AS unserviceable_reason')])
                ->unique('inspection_assignment_id')->keyBy('inspection_assignment_id');
            foreach ($caseRows as $row) {
                $inspection = in_array($row->case_source ?? '', ['return_inspection', 'maintenance_inspection', 'unserviceable_inspection'], true) ? $inspections->get($row->source_reference_id) : null;
                if ($inspection) foreach ((array) $inspection as $key => $value) $row->$key = $value;
            }
        }
        if (Schema::hasTable('asset_disposal_plan')) {
            $plans = DB::table('asset_disposal_plan')->whereIn('asset_id', array_map(fn ($r) => $r->asset_id, $rows))->get()->keyBy(fn ($p) => $p->source_type.':'.$p->source_id);
            foreach ($rows as $row) {
                $plan = $plans->get($row->record_key);
                $row->disposal_plan = $plan ? ['method' => $plan->method, 'details' => $plan->details, 'report_reference' => $plan->report_reference, 'report_snapshot' => json_decode($plan->report_snapshot, true)] : null;
            }
        }
        usort($rows, function ($left, $right) {
            $leftDate = strtotime((string) ($left->updated_at ?? $left->scanned_at ?? '')) ?: 0;
            $rightDate = strtotime((string) ($right->updated_at ?? $right->scanned_at ?? '')) ?: 0;

            return $rightDate <=> $leftDate;
        });

        $rows = array_slice($rows, 0, 200);
        $readiness = app(\App\Services\DisposalWorkflow::class)->completionReadinessForRecords($rows);
        foreach ($rows as $row) {
            $row->disposal_readiness = $readiness[$row->record_key];
        }
        return $rows;
    }

    private function disposalCaseRows(Request $request): array
    {
        if (!$this->canValidate($request) && !$this->canFinalizeDisposal($request)) {
            return [];
        }

        $this->ensureDisposalTables();
        if (!Schema::hasTable('disposal_case')) {
            return [];
        }

        return DB::select("
            SELECT NULL AS inventory_count_id,
                   dc.disposal_case_id,
                   dc.source AS case_source,
                   dc.source_reference_id,
                   dc.date_disposed,
                   dc.mode_of_disposal,
                   dc.reference_number,
                   dc.validation_remarks,
                   dc.final_remarks,
                   CONCAT('disposal_case:', dc.disposal_case_id) AS record_key,
                   'disposal_case' AS source_type,
                   CASE
                     WHEN dc.source = 'return_inspection' THEN 'Return Inspection'
                     WHEN dc.source = 'maintenance_inspection' THEN 'Maintenance Inspection'
                     WHEN dc.source = 'unserviceable_inspection' THEN 'Unserviceable Asset Inspection'
                     WHEN dc.source = 'inventory_verification' THEN 'Inventory Committee Finding'
                     ELSE 'Disposal Case'
                   END AS source_label,
                   dc.asset_id,
                   a.qr_code_string,
                   dc.created_at AS scanned_at,
                   dc.updated_at,
                   0 AS is_duplicate,
                   1 AS is_location_match,
                   0 AS is_condition_match,
                   'confirmed' AS discrepancy_status,
                   'confirmed' AS condition_verification_status,
                   dc.status AS disposal_verification_status,
                   NULL AS discrepancy_remarks,
                   dc.inspector_findings AS condition_verification_remarks,
                   COALESCE(NULLIF(dc.final_remarks, ''), dc.validation_remarks) AS disposal_verification_remarks,
                   NULL AS remarks,
                   NULL AS scanned_location_text,
                   NULL AS observed_condition_rate_id,
                   dc.recommended_by_user_id AS scanned_by_user_id,
                   a.property_number,
                   a.serial_number,
                   a.description AS asset_description,
                   COALESCE(ar.article_name, a.property_number, CONCAT('Asset #', dc.asset_id)) AS asset_name,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), o.office_name, '-') AS expected_location_name,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), o.office_name, '-') AS scanned_location_name,
                   cr.condition_label AS recorded_condition_label,
                   cr.condition_label AS observed_condition_label,
                   CONCAT(COALESCE(ru.first_name, ''), ' ', COALESCE(ru.last_name, '')) AS scanned_by_name,
                   NULL AS discrepancy_verified_by_name,
                   NULL AS condition_verified_by_name,
                   CONCAT(COALESCE(vu.first_name, ''), ' ', COALESCE(vu.last_name, '')) AS disposal_verified_by_name,
                   CONCAT(COALESCE(fu.first_name, ''), ' ', COALESCE(fu.last_name, '')) AS finalized_by_name,
                   CASE WHEN dc.source = 'inventory_verification' THEN 'Committee finding inspected'
                        WHEN dc.source = 'maintenance_inspection' THEN 'Maintenance inspection'
                        WHEN dc.source = 'unserviceable_inspection' THEN 'Unserviceable asset inspection'
                        WHEN dc.source = 'return_inspection' THEN 'Returned asset inspection'
                        ELSE 'Asset inspection' END AS scan_status_label,
                   COALESCE(NULLIF(dc.reason, ''), 'Inspected asset recommended for disposal') AS disposal_reason
            FROM disposal_case dc
            LEFT JOIN asset a ON dc.asset_id = a.asset_id
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN location l ON a.location_id = l.location_id
            LEFT JOIN office o ON a.office_id = o.office_id
            LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
            LEFT JOIN user ru ON dc.recommended_by_user_id = ru.user_id
            LEFT JOIN user vu ON dc.reviewed_by_user_id = vu.user_id
            LEFT JOIN user fu ON dc.finalized_by_user_id = fu.user_id
            WHERE dc.status IN ('inspector_reviewed', 'candidate', 'not_candidate', 'disposed')
            ORDER BY dc.updated_at DESC, dc.disposal_case_id DESC
            LIMIT 200
        ");
    }

    private function records(int $sessionId, string $view, ?int $helperId = null, ?array $officeIds = null): array
    {
        $whereSql = match ($view) {
            'review', 'discrepancies' => "AND (ic.is_duplicate = 1 OR ic.is_location_match = 0 OR ic.is_condition_match = 0 OR ic.asset_id IS NULL)",
            'condition' => "AND (ic.is_condition_match = 0 OR ic.condition_verification_status <> 'confirmed')",
            'disposal' => "AND ((ic.observed_condition_rate_id >= 4 AND ic.condition_verification_status NOT IN ('confirmed', 'rejected')) OR ic.disposal_verification_status <> 'pending')",
            default => '',
        };

        $allReviewSessions = in_array($view, ['review', 'disposal'], true) && $sessionId === 0;
        $sessionWhere = $allReviewSessions ? '1 = 1' : 'ic.inventory_count_session_id = ?';
        $bindings = $allReviewSessions ? [] : [$sessionId];
        if ($helperId !== null) {
            $sessionWhere .= ' AND ic.inventory_session_helper_id = ?';
            $bindings[] = $helperId;
        }
        if ($officeIds !== null) {
            if (!$officeIds) return [];
            $sessionWhere .= ' AND a.office_id IN ('.implode(',', array_fill(0, count($officeIds), '?')).')';
            $bindings = array_merge($bindings, $officeIds);
        }
        $limitSql = in_array($view, ['review', 'session-scans'], true) ? '' : 'LIMIT 200';

        return DB::select("
            SELECT ic.inventory_count_id,
                   ic.inventory_count_session_id,
                   review_session.session_name,
                   expected_office.office_name AS asset_office_name,
                   NULL AS disposal_case_id,
                   CONCAT('inventory_count:', ic.inventory_count_id) AS record_key,
                   'inventory_count' AS source_type,
                   'Physical Count' AS source_label,
                   ic.asset_id,
                   ic.qr_code_string,
                   COALESCE(ic.scanned_at, ic.scan_datetime) AS scanned_at,
                   ic.is_duplicate,
                   ic.is_location_match,
                   ic.is_condition_match,
                   ic.discrepancy_status,
                   ic.condition_verification_status,
                   ic.disposal_verification_status,
                   ic.discrepancy_remarks,
                   ic.condition_verification_remarks,
                   ic.disposal_verification_remarks,
                   ic.remarks,
                   ic.scanned_location_text,
                   ic.updated_at,
                   ic.observed_condition_rate_id,
                   ic.scanned_by_user_id,
                   a.property_number,
                   a.status_id AS asset_status_id,
                   a.office_id AS asset_office_id,
                   COALESCE(ar.article_name, ic.qr_code_string) AS asset_name,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(expected_location.building, ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''))), ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''), expected_office.office_name, '-') AS expected_location_name,
                   COALESCE(NULLIF(ic.scanned_location_text, ''), NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(expected_location.building, ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''))), ''), NULLIF(COALESCE(expected_location.location_name, expected_location.room_name), ''), expected_office.office_name, '-') AS scanned_location_name,
                   recorded_condition.condition_label AS recorded_condition_label,
                   observed_condition.condition_label AS observed_condition_label,
                   COALESCE(NULLIF(ish.helper_name, ''), NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), '')) AS scanned_by_name,
                   CONCAT(COALESCE(du.first_name, ''), ' ', COALESCE(du.last_name, '')) AS discrepancy_verified_by_name,
                   CONCAT(COALESCE(cu.first_name, ''), ' ', COALESCE(cu.last_name, '')) AS condition_verified_by_name,
                   CONCAT(COALESCE(vu.first_name, ''), ' ', COALESCE(vu.last_name, '')) AS disposal_verified_by_name,
                   CASE
                     WHEN ic.asset_id IS NULL THEN 'Unregistered QR'
                     WHEN ic.is_duplicate = 1 THEN 'Duplicate scan'
                     WHEN ic.is_location_match = 0 THEN 'Location mismatch'
                     WHEN ic.is_condition_match = 0 THEN 'Condition mismatch'
                     ELSE 'Matched'
                   END AS scan_status_label,
                   CASE
                     WHEN ic.observed_condition_rate_id >= 4 THEN 'Poor or unserviceable condition'
                     WHEN ic.is_condition_match = 0 THEN 'Condition mismatch'
                     ELSE 'Pending review'
                   END AS disposal_reason
            FROM inventory_count ic
            JOIN inventory_count_session review_session ON review_session.inventory_count_session_id = ic.inventory_count_session_id
            LEFT JOIN asset a ON ic.asset_id = a.asset_id
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN location expected_location ON a.location_id = expected_location.location_id
            LEFT JOIN office expected_office ON a.office_id = expected_office.office_id
            LEFT JOIN condition_rate recorded_condition ON a.condition_rate_id = recorded_condition.condition_rate_id
            LEFT JOIN condition_rate observed_condition ON ic.observed_condition_rate_id = observed_condition.condition_rate_id
            LEFT JOIN user u ON ic.scanned_by_user_id = u.user_id
            LEFT JOIN inventory_session_helper ish ON ic.inventory_session_helper_id = ish.inventory_session_helper_id
            LEFT JOIN user du ON ic.discrepancy_verified_by_user_id = du.user_id
            LEFT JOIN user cu ON ic.condition_verified_by_user_id = cu.user_id
            LEFT JOIN user vu ON ic.disposal_verified_by_user_id = vu.user_id
            WHERE $sessionWhere
            $whereSql
            ORDER BY ic.scanned_at DESC, ic.inventory_count_id DESC
            $limitSql
        ", $bindings);
    }

    private function findAsset(string $qrCodeString): ?object
    {
        return DB::table('asset as a')
            ->leftJoin('article as ar', 'a.article_id', '=', 'ar.article_id')
            ->leftJoin('location as l', 'a.location_id', '=', 'l.location_id')
            ->leftJoin('office as o', 'a.office_id', '=', 'o.office_id')
            ->leftJoin('condition_rate as cr', 'a.condition_rate_id', '=', 'cr.condition_rate_id')
            ->select([
                'a.asset_id',
                'a.property_number',
                'a.qr_code_string',
                'a.office_id',
                'a.location_id',
                'a.condition_rate_id',
                'o.department_id',
                DB::raw('ar.article_name as article_name'),
                DB::raw('o.office_name as office_name'),
                DB::raw("COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), o.office_name) as expected_location_name"),
                DB::raw('cr.condition_label as recorded_condition_label'),
            ])
            ->where('a.qr_code_string', $qrCodeString)
            ->orWhere('a.property_number', $qrCodeString)
            ->first();
    }

    private function sessionRecord(int $sessionId): ?object
    {
        if ($sessionId <= 0) {
            return null;
        }

        return DB::table('inventory_count_session')
            ->where('inventory_count_session_id', $sessionId)
            ->first([
                'inventory_count_session_id',
                'status_id',
                'scope_type',
                'department_id',
                'assigned_clerk_user_id',
            ]);
    }

    private function assetWithinSessionScope(?object $session, ?object $asset): bool
    {
        if (!$session || !$asset || (int) ($asset->asset_id ?? 0) <= 0) {
            return true;
        }

        if ($session->scope_type === 'all') return true;
        $officeIds = app(\App\Services\InventorySessionScope::class)->officeIds($session);
        return in_array((int) ($asset->office_id ?? 0), $officeIds, true);
    }

    private function conditionLabelFromId(?int $conditionRateId): ?string
    {
        if (!$conditionRateId) {
            return null;
        }

        return DB::table('condition_rate')
            ->where('condition_rate_id', $conditionRateId)
            ->value('condition_label');
    }

    private function normalizeDiscrepancyReviewStatus(string $status): string
    {
        return match (strtolower(trim($status))) {
            'confirmed', 'verified' => 'confirmed',
            'rejected', 'invalid' => 'rejected',
            'recheck', 'recount', 'reinspection' => 'recheck',
            'valid' => 'rejected',
            default => 'pending',
        };
    }

    private function normalizeDisposalReviewStatus(string $status): string
    {
        return match (strtolower(trim($status))) {
            'candidate', 'recommended', 'recommend', 'approved', 'approve' => 'candidate',
            'not_candidate', 'not candidate', 'not-for-disposal', 'not for disposal', 'rejected', 'reject' => 'not_candidate',
            default => '',
        };
    }

    private function validDate(string $value): bool
    {
        if ($value === '') {
            return false;
        }

        $date = date_create_from_format('Y-m-d', $value);

        return $date && $date->format('Y-m-d') === $value;
    }

    private function canFinalizeDisposal(Request $request): bool
    {
        return $this->roleCan($request, 'accountability.manage');
    }

    private function disposalTypeIdFromMode(string $modeOfDisposal): ?int
    {
        $modeOfDisposal = trim($modeOfDisposal);
        if ($modeOfDisposal === '' || !Schema::hasTable('disposal_type')) {
            return null;
        }

        $existingId = (int) DB::table('disposal_type')
            ->whereRaw('LOWER(mode_of_disposal) = ?', [strtolower($modeOfDisposal)])
            ->value('disposal_type_id');
        if ($existingId > 0) {
            return $existingId;
        }

        return (int) DB::table('disposal_type')->insertGetId([
            'mode_of_disposal' => $modeOfDisposal,
        ]);
    }

    private function disposalPayload(array $values): array
    {
        return collect($values)
            ->filter(fn ($_value, $column) => Schema::hasColumn('disposal', $column))
            ->all();
    }

    private function createInspectionAssignmentForInventoryCount(
        int $inventoryCountId,
        int $assetId,
        int $requestedByUserId,
        bool $locationMismatch,
        bool $conditionMismatch,
        bool $disposalCandidate = false
    ): ?int {
        if ($inventoryCountId <= 0 || $assetId <= 0 || !Schema::hasTable('inspection_assignment')) {
            return null;
        }

        $this->ensureInspectionAssignmentInventoryColumn();

        if (Schema::hasColumn('inspection_assignment', 'inventory_count_id')) {
            $existingId = (int) DB::table('inspection_assignment')
                ->where('inventory_count_id', $inventoryCountId)
                ->whereIn('status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'])
                ->value('inspection_assignment_id');
            if ($existingId > 0) {
                return $existingId;
            }
        }

        $inspectorId = $this->leastBusyInspectorId();
        if ($inspectorId <= 0) {
            return null;
        }

        $reasons = [];
        if ($locationMismatch) {
            $reasons[] = 'location mismatch';
        }
        if ($conditionMismatch) {
            $reasons[] = 'condition mismatch';
        }
        if ($disposalCandidate) {
            $reasons[] = 'poor or unserviceable condition requiring assessment';
        }
        if (empty($reasons)) {
            $reasons[] = 'inventory verification';
        }

        $payload = [
            'asset_id' => $assetId,
            'assigned_to_user_id' => $inspectorId,
            'assigned_by_user_id' => $requestedByUserId > 0 ? $requestedByUserId : null,
            'assigned_date' => now(),
            'reason_for_inspection' => 'Inventory scan requires verification: '.implode(' and ', $reasons).'.',
            'priority' => ($conditionMismatch || $disposalCandidate) ? 'High' : 'Normal',
            'status' => 'Assigned',
            'created_at' => now(),
            'updated_at' => now(),
        ];

        if (Schema::hasColumn('inspection_assignment', 'inventory_count_id')) {
            $payload['inventory_count_id'] = $inventoryCountId;
        }

        $assignmentId = (int) DB::table('inspection_assignment')->insertGetId($payload);
        $this->notify(
            [$inspectorId],
            $disposalCandidate ? 'Condition Assessment Assigned' : 'Inventory Verification Assigned',
            $disposalCandidate
                ? 'A scanned asset with poor or unserviceable condition requires assessment for serviceability, repair, or disposal.'
                : 'An inventory scan mismatch has been assigned for inspection.'
        );

        return $assignmentId;
    }

    private function ensureInspectionAssignmentInventoryColumn(): void
    {
        app(\App\Services\InventorySchemaPrerequisites::class)->assertTables(['inspection_assignment']);
    }

    private function leastBusyInspectorId(): int
    {
        if (!Schema::hasTable('user') || !Schema::hasTable('user_type')) {
            return 0;
        }

        return (int) DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->leftJoin('inspection_assignment as ia', function ($join) {
                $join->on('u.user_id', '=', 'ia.assigned_to_user_id')
                    ->whereIn('ia.status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification']);
            })
            ->whereRaw("LOWER(COALESCE(ut.role, '')) = 'inspector'")
            ->groupBy('u.user_id')
            ->orderByRaw('COUNT(ia.inspection_assignment_id) ASC')
            ->orderBy('u.user_id')
            ->value('u.user_id');
    }

    private function notify(array $userIds, string $title, string $message): void
    {
        if (!Schema::hasTable('notification')) {
            return;
        }

        $userIds = array_values(array_unique(array_filter(array_map('intval', $userIds))));
        if ($userIds === []) {
            return;
        }

        $hasUpdatedAt = Schema::hasColumn('notification', 'updated_at');
        $rows = array_map(function ($userId) use ($title, $message, $hasUpdatedAt) {
            $row = [
                'user_id' => $userId,
                'title' => $title,
                'message' => $message,
                'is_read' => 0,
                'created_at' => now(),
            ];
            if ($hasUpdatedAt) {
                $row['updated_at'] = now();
            }

            return $row;
        }, $userIds);

        DB::table('notification')->insert($rows);
    }

    private function audit(int $userId, string $action): void
    {
        if ($userId <= 0 || !Schema::hasTable('audit_trail')) {
            return;
        }

        DB::table('audit_trail')->insert([
            'action' => $action,
            'timestamp' => now(),
            'user_id' => $userId,
        ]);
    }

    private function resolveSessionId(Request $request, int $sessionId): int
    {
        if ($sessionId > 0) {
            return $sessionId;
        }

        $helper = $this->helperContext($request);
        if ($helper) {
            return (int) $helper->inventory_count_session_id;
        }

        $joinedSessionId = $this->joinedSessionId($request);
        if ($joinedSessionId > 0) {
            return $joinedSessionId;
        }

        return (int) DB::table('inventory_count_session')
            ->where('status_id', 13)
            ->orderByDesc('inventory_count_session_id')
            ->value('inventory_count_session_id');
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

    private function canScan(Request $request): bool
    {
        if ($this->helperContext($request)) {
            return true;
        }

        $role = $this->normalizedUserType($request);

        return $this->roleCan($request, 'inventory_counts.scan')
            || $this->roleCan($request, 'inventory_counts.preview');
    }

    private function canValidate(Request $request): bool
    {
        $role = $this->normalizedUserType($request);

        return $this->roleCan($request, 'discrepancies.review');
    }

    private function canAccessSession(Request $request, int $sessionId): bool
    {
        if ($sessionId <= 0) {
            return false;
        }

        $helper = $this->helperContext($request);
        if ($helper) {
            return (int) $helper->inventory_count_session_id === $sessionId;
        }

        $session = DB::table('inventory_count_session')
            ->where('inventory_count_session_id', $sessionId)
            ->first(['inventory_count_session_id', 'assigned_clerk_user_id']);
        if (!$session) {
            return false;
        }

        $role = $this->normalizedUserType($request);
        $userId = $this->authenticatedUserId($request);

        if ($this->roleCan($request, 'discrepancies.review')) {
            return true;
        }

        if ($role === 'clerk inventory') {
            return (int) ($session->assigned_clerk_user_id ?? 0) === $userId;
        }

        return false;
    }

    private function helperContext(Request $request): ?object
    {
        $token = trim((string) $request->input('helper_token', $request->query('helper_token', '')));
        $helper = app(\App\Services\HelperInvitation::class)->context($token);
        // A supplied invalid helper token must never fall back to a signed-in clerk's permissions.
        abort_if($token !== '' && !$helper, 403, 'Helper access expired or was revoked. Ask the clerk for a new invitation.');
        return $helper;
    }

    private function ensureInventoryTables(): void
    {
        app(\App\Services\InventorySchemaPrerequisites::class)->assertCore();
        $this->ensureDisposalTables();
    }

    private function ensureDisposalTables(): void
    {
        app(\App\Services\InventorySchemaPrerequisites::class)->assertTables(['disposal_type', 'disposal', 'disposal_case']);
        app(\App\Services\HistoricalReferencePrerequisites::class)->assertDisposalModes();
    }

}
