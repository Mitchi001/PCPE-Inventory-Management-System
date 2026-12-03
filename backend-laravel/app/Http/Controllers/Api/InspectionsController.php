<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class InspectionsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $guard = $this->ensureAuthenticated($request);
        if ($guard !== null) {
            return $guard;
        }

        $this->ensureInspectionTables();
        $action = trim((string) $request->query('action', 'dashboard'));

        return match ($action) {
            'options' => $this->options($request),
            'assignments' => $this->assignments($request),
            'history' => $this->history($request),
            'detail' => $this->detail($request),
            'search_asset' => $this->searchAsset($request),
            default => $this->dashboard($request),
        };
    }

    public function store(Request $request): JsonResponse
    {
        $guard = $this->ensureAuthenticated($request);
        if ($guard !== null) {
            return $guard;
        }

        $this->ensureInspectionTables();
        $action = trim((string) $request->input('action', ''));

        return match ($action) {
            'assign' => $this->assign($request),
            'start' => $this->start($request),
            'scan' => $this->scan($request),
            'submit' => $this->submit($request),
            'request_clarification' => $this->requestClarification($request),
            'cancel' => $this->cancel($request),
            default => response()->json(['message' => 'Invalid action'], 400),
        };
    }

    private function dashboard(Request $request): JsonResponse
    {
        $userId = $this->authenticatedUserId($request);
        $isManager = $this->isInspectionManager($request);
        $base = DB::table('inspection_assignment');
        if (!$isManager) {
            $base->where('assigned_to_user_id', $userId);
        }

        $rows = $base->selectRaw('status, COUNT(*) AS total')->groupBy('status')->get();
        $stats = ['pending' => 0, 'in_progress' => 0, 'completed' => 0, 'total' => 0];
        foreach ($rows as $row) {
            $key = $this->statusKey((string) $row->status);
            if (isset($stats[$key])) {
                $stats[$key] += (int) $row->total;
            }
            $stats['total'] += (int) $row->total;
        }

        return response()->json([
            'success' => true,
            'stats' => $stats,
            'assigned_inspections' => $this->assignmentRows($request, 8),
            'recent_inspections' => $this->historyRows($request, 8),
            'is_manager' => $isManager,
        ]);
    }

    private function options(Request $request): JsonResponse
    {
        if (!$this->isInspectionManager($request)) {
            return response()->json(['message' => 'Only Property Custodian can load assignment options'], 403);
        }

        return response()->json([
            'inspectors' => $this->inspectorOptions(),
            'assets' => $this->assetOptions(),
            'conditions' => $this->conditionOptions(),
        ]);
    }

    private function assignments(Request $request): JsonResponse
    {
        $request->validate(['report_id' => 'sometimes|integer|min:1']);
        return response()->json([
            'assignments' => $this->assignmentRows($request, 200),
            'conditions' => $this->conditionOptions(),
        ]);
    }

    private function history(Request $request): JsonResponse
    {
        return response()->json([
            'records' => $this->historyRows($request, 200),
        ]);
    }

    private function detail(Request $request): JsonResponse
    {
        $assignmentId = (int) $request->query('inspection_assignment_id', 0);
        if ($assignmentId <= 0) {
            return response()->json(['message' => 'Invalid inspection assignment'], 400);
        }

        $assignment = collect($this->assignmentRows($request, 1, $assignmentId))->first();
        if (!$assignment) {
            return response()->json(['message' => 'Inspection assignment not found'], 404);
        }

        $flag = Schema::hasTable(\App\Services\UnserviceableAssetFlags::TABLE)
            ? DB::table(\App\Services\UnserviceableAssetFlags::TABLE)->where('inspection_assignment_id', $assignmentId)->first() : null;
        return response()->json([
            'assignment' => $assignment,
            'asset' => $this->assetDetail((int) $assignment->asset_id),
            'group_assets' => [],
            'current_inspections' => $this->assignmentInspectionRecords($assignmentId),
            'previous_inspections' => $this->assetInspectionHistory((int) $assignment->asset_id, $assignmentId),
            'maintenance_history' => $this->maintenanceHistory((int) $assignment->asset_id),
            'linked_return' => $this->linkedReturn($assignmentId, (int) $assignment->asset_id),
            'unserviceable_flag' => $flag,
            'unserviceable_observations' => $flag ? DB::table(\App\Services\UnserviceableAssetFlags::TABLE)->where(fn ($query) => $query->where('flag_id', $flag->flag_id)->orWhere('parent_flag_id', $flag->flag_id))->orderBy('flag_id')->get() : [],
            'conditions' => $this->conditionOptions(),
            'locations' => $this->locationOptions(),
        ]);
    }

    private function locationOptions(): array
    {
        return DB::table('location as l')->leftJoin('office as o', 'o.office_id', '=', 'l.office_id')
            ->orderBy('l.building')->orderBy('l.location_name')->orderBy('l.location_id')
            ->get(['l.location_id', 'l.location_name', 'l.room_name', 'l.building', 'o.office_name'])
            ->map(fn ($location) => [...(array) $location, 'label' => $this->locationLabel($location)])->all();
    }

    private function locationLabel(object $location): string
    {
        $name = trim((string) ($location->location_name ?? '')) ?: trim((string) ($location->room_name ?? ''));
        $label = implode(' - ', array_filter([trim((string) ($location->building ?? '')), $name], fn ($part) => $part !== ''));
        return $label !== '' ? $label : 'Location #'.$location->location_id;
    }

    // Called only after detail() has checked access to the inspection assignment.
    // Never substitute a newer return request belonging to the same asset.
    private function linkedReturn(int $assignmentId, int $assetId): ?object
    {
        if (!Schema::hasTable('asset_return')) return null;
        $record = DB::table('asset_return')
            ->where('inspection_assignment_id', $assignmentId)
            ->where('asset_id', $assetId)
            ->first();
        if (!$record) return null;

        $request = Schema::hasTable('asset_maintenance_log')
            ? DB::table('asset_maintenance_log')->where('maintenance_log_id', $record->maintenance_log_id)->where('asset_id', $assetId)->first()
            : null;
        $record->request_reason = $request->fault_type ?? $request->remarks ?? null;
        $record->requested_at = $request->created_at ?? $request->maintenance_date ?? null;
        $record->custodian_notes = $request->work_done ?? null;
        return $record;
    }

    private function searchAsset(Request $request): JsonResponse
    {
        $query = trim((string) $request->query('q', ''));
        if ($query === '') {
            return response()->json(['assets' => []]);
        }

        $assets = $this->assetSearchQuery($query)->limit(20)->get();
        return response()->json(['assets' => $assets]);
    }

    private function assign(Request $request): JsonResponse
    {
        if (!$this->isInspectionManager($request)) {
            return response()->json(['message' => 'Only Property Custodian can assign inspections'], 403);
        }

        $data = $request->validate([
            'asset_id' => ['required', 'integer'],
            'assigned_to_user_id' => ['required', 'integer'],
            'inventory_count_id' => ['nullable', 'integer'],
            'reason_for_inspection' => ['nullable', 'string', 'max:255'],
            'priority' => ['nullable', 'string', 'max:30'],
        ]);

        $assetId = (int) $data['asset_id'];
        $inspectorId = (int) $data['assigned_to_user_id'];
        $inventoryCountId = (int) ($data['inventory_count_id'] ?? 0);
        if (!$this->assetExists($assetId)) {
            return response()->json(['message' => 'Asset not found'], 404);
        }
        if (!$this->isInspectorUser($inspectorId)) {
            return response()->json(['message' => 'Selected user is not an Inspector'], 422);
        }
        if ($inventoryCountId > 0 && !$this->inventoryCountBelongsToAsset($inventoryCountId, $assetId)) {
            return response()->json(['message' => 'Inventory count record does not match the selected asset'], 422);
        }

        if ($inventoryCountId > 0 && (int) DB::table('inventory_count')->where('inventory_count_id', $inventoryCountId)->value('observed_condition_rate_id') >= 4) {
            return response()->json(['message' => 'Accept and assign this unserviceable report from Submitted Reports first.'], 409);
        }

        $activeExists = DB::table('inspection_assignment')
            ->where('asset_id', $assetId)
            ->whereIn('status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'])
            ->exists();
        if ($activeExists) {
            return response()->json(['message' => 'This asset already has an active inspection assignment'], 409);
        }

        $payload = [
            'asset_id' => $assetId,
            'assigned_to_user_id' => $inspectorId,
            'assigned_by_user_id' => $this->authenticatedUserId($request),
            'assigned_date' => now(),
            'reason_for_inspection' => trim((string) ($data['reason_for_inspection'] ?? '')),
            'priority' => $this->normalizePriority((string) ($data['priority'] ?? 'Normal')),
            'status' => 'Assigned',
            'created_at' => now(),
            'updated_at' => now(),
        ];

        if ($inventoryCountId > 0 && Schema::hasColumn('inspection_assignment', 'inventory_count_id')) {
            $payload['inventory_count_id'] = $inventoryCountId;
        }

        $assignmentId = DB::table('inspection_assignment')->insertGetId($payload);

        $this->audit($this->authenticatedUserId($request), 'Created inspection assignment #'.$assignmentId);
        $this->notify([$inspectorId], 'Inspection Assigned', 'A property/equipment inspection has been assigned to you.');
        $this->flushCaches();

        return response()->json(['success' => true, 'message' => 'Inspection assignment created.', 'inspection_assignment_id' => $assignmentId]);
    }

    private function start(Request $request): JsonResponse
    {
        $assignment = $this->ownedAssignment($request, (int) $request->input('inspection_assignment_id', 0));
        if (!$assignment) {
            return response()->json(['message' => 'Inspection assignment not found or not assigned to you'], 404);
        }
        if (in_array(strtolower((string) $assignment->status), ['completed', 'cancelled'], true)) {
            return response()->json(['message' => 'Closed inspections cannot be restarted'], 409);
        }
        DB::table('inspection_assignment')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->update([
            'status' => 'In Progress',
            'started_at' => $assignment->started_at ?: now(),
            'updated_at' => now(),
        ]);

        $this->audit($this->authenticatedUserId($request), 'Started inspection assignment #'.$assignment->inspection_assignment_id);
        $this->flushCaches();

        return response()->json(['success' => true, 'message' => 'Inspection started.']);
    }

    private function scan(Request $request): JsonResponse
    {
        $assignment = $this->ownedAssignment($request, (int) $request->input('inspection_assignment_id', 0));
        if (!$assignment) {
            return response()->json(['message' => 'Inspection assignment not found or not assigned to you'], 404);
        }

        $scanValue = trim((string) $request->input('qr_code_string', $request->input('q', '')));
        if ($scanValue === '') {
            return response()->json(['message' => 'QR code or asset search value is required'], 422);
        }

        $asset = $this->findAssetByValue($scanValue);
        if (!$asset) {
            return response()->json(['asset_found' => false, 'message' => 'Asset not found'], 404);
        }

        $assignedAssetId = (int) $assignment->asset_id;
        $scannedAssetId = (int) $asset->asset_id;
        $this->audit($this->authenticatedUserId($request), 'Scanned QR for inspection assignment #'.$assignment->inspection_assignment_id);

        return response()->json([
            'asset_found' => true,
            'asset' => $asset,
            'assigned_to_inspector' => $assignedAssetId === $scannedAssetId,
            'message' => $assignedAssetId === $scannedAssetId
                ? 'Asset record retrieved. Continue physical verification.'
                : 'This asset is not the one assigned for this inspection.',
        ], $assignedAssetId === $scannedAssetId ? 200 : 409);
    }

    private function submit(Request $request): JsonResponse
    {
        $assignment = $this->ownedAssignment($request, (int) $request->input('inspection_assignment_id', 0));
        if (!$assignment) return response()->json(['message' => 'Inspection assignment not found or not assigned to you'], 404);
        abort_if(in_array($assignment->status, ['Completed', 'Cancelled'], true), 409, 'This inspection is already closed.');
        $reason = strtolower(trim((string) ($assignment->reason_for_inspection ?? '')));
        $isAcquisitionInspection = strtolower(trim((string) ($assignment->inspection_scope ?? ''))) === 'delivery'
            || str_starts_with($reason, 'verify new asset registration')
            || str_starts_with($reason, 'verify new asset delivery');
        abort_if($isAcquisitionInspection, 409, 'Acquisition inspection is outside system scope. The custodian registers already accepted assets.');

        $unserviceable = (int) $request->input('observed_condition_rate_id') >= 5;
        if (is_string($request->input('unserviceable_reason'))) {
            $request->merge(['unserviceable_reason' => trim($request->input('unserviceable_reason'))]);
        }
        $data = $request->validate([
            'inspection_date' => ['required', 'date', 'before_or_equal:today'],
            'unserviceable_reason' => [Rule::requiredIf($unserviceable), 'nullable', 'string', 'max:2000'],
            'appraised_value' => ['nullable', 'numeric', 'min:0'],
            'observed_location_id' => ['required', 'integer', 'exists:location,location_id'],
            'observed_condition_rate_id' => ['required', 'integer'],
            'identity_verified' => ['required', 'boolean'],
            'location_verified' => ['required', 'boolean'],
            'condition_verified' => ['required', 'boolean'],
            'findings' => ['required', 'string'],
            'remarks' => ['nullable', 'string'],
        ], ['unserviceable_reason.required' => 'Explain why the asset is unserviceable before submitting the inspection.']);
        $data['unserviceable_reason'] = $unserviceable ? trim($data['unserviceable_reason']) : null;
        abort_if($unserviceable && !Schema::hasColumn('inspection_record', 'unserviceable_reason'), 503, 'Install the inspection reason migration before submitting an unserviceable inspection.');

        if (!DB::table('condition_rate')->where('condition_rate_id', (int) $data['observed_condition_rate_id'])->exists()) {
            return response()->json(['message' => 'Observed condition is invalid'], 422);
        }

        $registrationApproved = (bool) $data['identity_verified']
            && (bool) $data['location_verified']
            && (bool) $data['condition_verified'];
        $registrationAsset = Schema::hasColumn('asset', 'registration_status')
            ? DB::table('asset')
                ->where('asset_id', (int) $assignment->asset_id)
                ->first(['asset_id', 'property_number', 'registration_status', 'registration_requested_by_user_id'])
            : null;
        $isRegistrationInspection = $registrationAsset
            && (string) ($registrationAsset->registration_status ?? '') === 'Pending Inspection';
        $isReturnInspection = $this->isReturnInspectionAssignment($assignment);

        if ($isRegistrationInspection && !$registrationApproved && trim((string) ($data['remarks'] ?? '')) === '') {
            return response()->json(['message' => 'Remarks are required when returning an asset for correction.'], 422);
        }

        if ($isReturnInspection && !$registrationApproved) {
            return response()->json(['message' => 'Verify asset identity, location, and condition before completing the return inspection. Resolve discrepancies or request clarification first.'], 422);
        }
        // Verify the deployed disposal prerequisite before the business transaction.
        if ($isReturnInspection && (int) $data['observed_condition_rate_id'] >= 5) {
            $this->ensureDisposalCaseTable();
        }

        $inspectionId = DB::transaction(function () use ($assignment, $data, $request, $isRegistrationInspection, $isReturnInspection, $registrationApproved) {
            $linkedReport = app(\App\Services\ReportInspectionWorkflow::class)->lockReport((int) $assignment->inspection_assignment_id);
            if ($isReturnInspection && Schema::hasTable('asset_return')) {
                DB::table('asset_return')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->lockForUpdate()->first();
            }
            $lockedAssignment = DB::table('inspection_assignment')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->lockForUpdate()->first();
            abort_unless($lockedAssignment && in_array(strtolower($lockedAssignment->status), ['assigned', 'pending', 'in progress', 'returned for clarification']), 409, 'This inspection can no longer be submitted.');
            $lockedAsset = DB::table('asset')->where('asset_id', $assignment->asset_id)->lockForUpdate()->first();
            abort_if($lockedAsset && (int) $lockedAsset->status_id === 7, 409, 'Disposed assets cannot be changed by inspection.');
            $observedLocation = DB::table('location')->where('location_id', $data['observed_location_id'])->lockForUpdate()->first();
            abort_unless($observedLocation, 422, 'The selected observed location is no longer registered. Refresh and select a location.');
            $inspectionId = DB::table('inspection_record')->insertGetId([
                'asset_id' => (int) $assignment->asset_id,
                'inspector_user_id' => $this->authenticatedUserId($request),
                'inspection_assignment_id' => (int) $assignment->inspection_assignment_id,
                'inspection_date' => $data['inspection_date'],
                'observed_location' => mb_substr($this->locationLabel($observedLocation), 0, 255),
                'observed_location_id' => (int) $observedLocation->location_id,
                'observed_condition_rate_id' => (int) $data['observed_condition_rate_id'],
                'identity_verified' => (int) (bool) $data['identity_verified'],
                'location_verified' => (int) (bool) $data['location_verified'],
                'condition_verified' => (int) (bool) $data['condition_verified'],
                'findings' => trim((string) $data['findings']),
                ...(Schema::hasColumn('inspection_record', 'unserviceable_reason') ? ['unserviceable_reason' => $data['unserviceable_reason']] : []),
                'remarks' => trim((string) ($data['remarks'] ?? '')),
                'inspection_status' => $isRegistrationInspection && $registrationApproved ? 'Details Approved' : 'Completed',
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            if ($isRegistrationInspection) {
                $assetUpdate = [
                    'registration_status' => $registrationApproved ? 'Registered' : 'Returned for Correction',
                    'registration_reviewed_at' => now(),
                    'registration_remarks' => trim((string) ($data['remarks'] ?? $data['findings'] ?? '')),
                ];

                if ($registrationApproved && Schema::hasColumn('asset', 'condition_rate_id')) {
                    $assetUpdate['condition_rate_id'] = (int) $data['observed_condition_rate_id'];
                }
                if (Schema::hasColumn('asset', 'registration_correction_note')) {
                    $assetUpdate['registration_correction_note'] = null;
                }

                DB::table('asset')->where('asset_id', (int) $assignment->asset_id)->update($assetUpdate);
            }

            if ($isReturnInspection) {
                $returnRecord = Schema::hasTable('asset_return') ? DB::table('asset_return')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->first() : null;
                if ($returnRecord && !$returnRecord->received_at) {
                    abort_unless($returnRecord->status === 'inspection', 409, 'This return is no longer awaiting inspection.');
                    DB::table('asset_return')->where('asset_return_id', $returnRecord->asset_return_id)->update(['status' => 'for_approval', 'updated_at' => now()]);
                    DB::table('asset_maintenance_log')->where('maintenance_log_id', $returnRecord->maintenance_log_id)->update(['work_done' => 'Inspection completed. Awaiting custodian return decision.']);
                } else {
                    $this->applyReceivedReturnInspection((int) $assignment->inspection_assignment_id);
                }
            }

            DB::table('inspection_assignment')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->update([
                'status' => 'Completed',
                'completed_at' => now(),
                'updated_at' => now(),
            ]);

            if (strtolower($assignment->inspection_scope ?? '') === 'maintenance') {
                $condition = (int) $data['observed_condition_rate_id'];
                $issued = DB::table('issuance')->where('asset_id', $assignment->asset_id)->where('status_id', 2)->exists();
                DB::table('asset')->where('asset_id', $assignment->asset_id)->update(['condition_rate_id' => $condition, 'status_id' => $issued ? 2 : ($condition <= 3 ? 1 : 4)]);
                $this->createReturnedAssetDisposalCase($assignment, $this->authenticatedUserId($request), $condition, $data);
                if ($condition === 4) app(\App\Services\RepairAssessment::class)->request((int) $assignment->asset_id, $this->authenticatedUserId($request), 'Maintenance inspection: '.$data['findings']);
            }
            $this->applyInspectionResultToInventoryCount($assignment, $data, $request);

            if (Schema::hasColumn('inspection_record', 'appraised_value')) DB::table('inspection_record')->where('inspection_id', $inspectionId)->update(['appraised_value' => $data['appraised_value'] ?? null]);
            if ($linkedReport) app(\App\Services\ReportInspectionWorkflow::class)->sync($linkedReport, $assignment, $data, $this->authenticatedUserId($request));
            app(\App\Services\UnserviceableAssetFlags::class)->completeInspection($assignment, $data, $this->authenticatedUserId($request));
            return $inspectionId;
        });

        $this->audit($this->authenticatedUserId($request), 'Completed inspection assignment #'.$assignment->inspection_assignment_id);
        if ($isRegistrationInspection) {
            $propertyNumber = (string) ($registrationAsset->property_number ?? ('Asset #'.$assignment->asset_id));
            $managerIds = $this->managerUserIds();
            $requesterId = (int) ($registrationAsset->registration_requested_by_user_id ?? 0);
            if ($requesterId > 0) {
                $managerIds[] = $requesterId;
            }

            $this->notify(
                $managerIds,
                $registrationApproved ? 'Asset Registration Approved' : 'Asset Registration Needs Correction',
                $registrationApproved
                    ? 'An Inspector approved '.$propertyNumber.'. Print and attach the property tag.'
                    : 'An Inspector returned '.$propertyNumber.' for correction: '.trim((string) ($data['remarks'] ?? $data['findings'] ?? ''))
            );
        } elseif ($isReturnInspection) {
            $this->notifyManagers('Returned Asset Inspection Completed', 'An Inspector submitted returned-asset findings. Review the return request for the next action. Unreceived assets remain under their existing accountability.');
        } else {
            $this->notifyManagers('Inspection Completed', 'An Inspector submitted findings for an assigned asset.');
        }
        $this->flushCaches();

        return response()->json([
            'success' => true,
            'message' => $isRegistrationInspection
                ? ($registrationApproved
                    ? 'Details approved. Assets are now registered and ready for property tag printing.'
                    : 'Inspection submitted. Asset registration returned for correction.')
                : ($isReturnInspection
                    ? 'Return inspection submitted. The custodian must approve and confirm receipt before an unreceived return is completed.'
                    : 'Inspection submitted.'),
            'inspection_id' => $inspectionId,
        ]);
    }

    private function requestClarification(Request $request): JsonResponse
    {
        if (!$this->isInspectionManager($request)) {
            return response()->json(['message' => 'Only Property Custodian can return inspections'], 403);
        }

        $data = $request->validate([
            'inspection_assignment_id' => ['required', 'integer'],
            'clarification_reason' => ['required', 'string', 'max:500'],
        ]);

        $assignment = DB::table('inspection_assignment')
            ->where('inspection_assignment_id', (int) $data['inspection_assignment_id'])
            ->first();
        if (!$assignment) {
            return response()->json(['message' => 'Inspection assignment not found'], 404);
        }
        if (in_array((string) $assignment->status, ['Cancelled', 'Returned for Clarification'], true)) {
            return response()->json(['message' => 'This assignment cannot be returned for clarification'], 409);
        }

        if ($this->isReturnInspectionAssignment($assignment) && strtolower($assignment->status) === 'completed') {
            return response()->json(['message' => 'Completed return inspections are part of the asset history. Create a new assessment instead of reopening a completed return.'], 409);
        }
        if (strtolower($assignment->inspection_scope ?? '') === 'unserviceable' && strtolower($assignment->status) === 'completed') {
            return response()->json(['message' => 'Completed unserviceable assessments are preserved in history. Record a new assessment after reviewing the current disposal decision.'], 409);
        }

        DB::table('inspection_assignment')
            ->where('inspection_assignment_id', $assignment->inspection_assignment_id)
            ->update([
                'status' => 'Returned for Clarification',
                'clarification_reason' => trim((string) $data['clarification_reason']),
                'clarification_requested_by_user_id' => $this->authenticatedUserId($request),
                'clarification_requested_at' => now(),
                'completed_at' => null,
                'updated_at' => now(),
            ]);

        $this->audit($this->authenticatedUserId($request), 'Returned inspection assignment #'.$assignment->inspection_assignment_id.' for clarification');
        $this->notify([(int) $assignment->assigned_to_user_id], 'Inspection Clarification Needed', 'A submitted inspection was returned for clarification.');
        $this->flushCaches();

        return response()->json(['success' => true, 'message' => 'Inspection returned for clarification.']);
    }

    private function cancel(Request $request): JsonResponse
    {
        if (!$this->isInspectionManager($request)) {
            return response()->json(['message' => 'Only Property Custodian can cancel inspections'], 403);
        }

        $assignmentId = (int) $request->input('inspection_assignment_id', 0);
        if ($assignmentId <= 0) {
            return response()->json(['message' => 'Invalid inspection assignment'], 400);
        }

        DB::transaction(function () use ($assignmentId) {
            // Use the same lock order as receipt/assignment.
            $returnRecord = Schema::hasTable('asset_return')
                ? DB::table('asset_return')->where('inspection_assignment_id', $assignmentId)->lockForUpdate()->first()
                : null;
            $changed = DB::table('inspection_assignment')->where('inspection_assignment_id', $assignmentId)
                ->whereNotIn('status', ['Completed', 'Cancelled'])
                ->update(['status' => 'Cancelled', 'updated_at' => now()]);
            abort_unless($changed === 1, 409, 'This inspection cannot be cancelled.');
            if ($returnRecord) {
                DB::table('asset_return')->where('asset_return_id', $returnRecord->asset_return_id)->update([
                    'status' => 'awaiting_assignment', 'inspection_assignment_id' => null, 'updated_at' => now(),
                ]);
            }
        });

        $this->audit($this->authenticatedUserId($request), 'Cancelled inspection assignment #'.$assignmentId);
        $this->flushCaches();

        return response()->json(['success' => true, 'message' => 'Inspection assignment cancelled.']);
    }

    private function assignmentRows(Request $request, int $limit = 200, int $assignmentId = 0): array
    {
        $hasInventoryCountLink = Schema::hasTable('inventory_count')
            && Schema::hasColumn('inspection_assignment', 'inventory_count_id');

        $query = DB::table('inspection_assignment as ia')
            ->leftJoin('asset as a', 'ia.asset_id', '=', 'a.asset_id')
            ->leftJoin('article as ar', 'a.article_id', '=', 'ar.article_id')
            ->leftJoin('classification as c', 'a.classification_id', '=', 'c.classification_id')
            ->leftJoin('office as o', 'a.office_id', '=', 'o.office_id')
            ->leftJoin('location as l', 'a.location_id', '=', 'l.location_id')
            ->leftJoin('condition_rate as cr', 'a.condition_rate_id', '=', 'cr.condition_rate_id')
            ->leftJoin('supplier as s', function ($join) {
                $join->on('s.supplier_id', '=', DB::raw('COALESCE(ia.supplier_id, a.supplier_id)'));
            })
            ->leftJoin('delivery as dl', function ($join) {
                $join->on('dl.delivery_id', '=', DB::raw('COALESCE(ia.delivery_id, 0)'));
            })
            ->leftJoin('user as inspector', 'ia.assigned_to_user_id', '=', 'inspector.user_id')
            ->leftJoin('user as assigner', 'ia.assigned_by_user_id', '=', 'assigner.user_id');

        if ($hasInventoryCountLink) {
            $query->leftJoin('inventory_count as ic', 'ia.inventory_count_id', '=', 'ic.inventory_count_id');
        }

        $query->select([
                'ia.*',
                $hasInventoryCountLink ? 'ic.inventory_count_session_id' : DB::raw('NULL AS inventory_count_session_id'),
                $hasInventoryCountLink ? 'ic.is_duplicate' : DB::raw('NULL AS is_duplicate'),
                $hasInventoryCountLink ? 'ic.is_location_match' : DB::raw('NULL AS is_location_match'),
                $hasInventoryCountLink ? 'ic.is_condition_match' : DB::raw('NULL AS is_condition_match'),
                $hasInventoryCountLink ? 'ic.discrepancy_status' : DB::raw('NULL AS discrepancy_status'),
                $hasInventoryCountLink ? 'ic.condition_verification_status' : DB::raw('NULL AS condition_verification_status'),
                'a.property_number',
                'a.qr_code_string',
                'a.serial_number',
                DB::raw((Schema::hasColumn('inspection_assignment', 'inspection_scope') ? 'ia.inspection_scope' : "'Asset'").' AS inspection_scope'),
                DB::raw((Schema::hasColumn('inspection_assignment', 'po_number') ? 'COALESCE(ia.po_number, a.po_number)' : 'a.po_number').' AS po_number'),
                DB::raw((Schema::hasColumn('inspection_assignment', 'delivery_id') ? 'ia.delivery_id' : 'NULL').' AS delivery_id'),
                DB::raw('dl.delivery_code AS delivery_code'),
                DB::raw('s.supplier_name AS supplier_name'),
                DB::raw('0 AS group_asset_count'),
                DB::raw('ar.article_name AS asset_name'),
                'c.classification_name',
                'o.office_name',
                'cr.condition_label',
                DB::raw("COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), o.office_name, '-') AS current_location"),
                DB::raw("NULLIF(TRIM(CONCAT(COALESCE(inspector.first_name, ''), ' ', COALESCE(inspector.last_name, ''))), '') AS inspector_name"),
                DB::raw("NULLIF(TRIM(CONCAT(COALESCE(assigner.first_name, ''), ' ', COALESCE(assigner.last_name, ''))), '') AS assigned_by_name"),
            ]);

        if (Schema::hasTable('asset_return')) {
            $query->leftJoin('asset_return as arw', 'arw.inspection_assignment_id', '=', 'ia.inspection_assignment_id')
                ->addSelect(['arw.received_location', 'arw.receipt_notes', 'arw.received_at']);
        }

        if (!$this->isInspectionManager($request)) {
            $query->where('ia.assigned_to_user_id', $this->authenticatedUserId($request));
        }
        if ($assignmentId === 0 && $request->filled('report_id')) {
            abort_unless(Schema::hasTable('report_inspection_assignment'), 503, 'Report inspection links are unavailable.');
            $query->whereIn('ia.inspection_assignment_id', DB::table('report_inspection_assignment')
                ->where('report_id', (int) $request->query('report_id'))->select('inspection_assignment_id'));
        }
        if ($assignmentId > 0) {
            $query->where('ia.inspection_assignment_id', $assignmentId);
        }

        $rows = $query->orderByRaw("FIELD(ia.status, 'Returned for Clarification', 'In Progress', 'Assigned', 'Pending', 'Completed', 'Cancelled')")
            ->orderByDesc('ia.assigned_date')
            ->limit($limit)
            ->get()
            ->all();
        return $this->withSharedReportLinks($rows);
    }

    private function historyRows(Request $request, int $limit): array
    {
        $query = DB::table('inspection_record as ir')
            ->leftJoin('inspection_assignment as ia', 'ir.inspection_assignment_id', '=', 'ia.inspection_assignment_id')
            ->leftJoin('asset as a', 'ir.asset_id', '=', 'a.asset_id')
            ->leftJoin('article as ar', 'a.article_id', '=', 'ar.article_id')
            ->leftJoin('condition_rate as cr', 'ir.observed_condition_rate_id', '=', 'cr.condition_rate_id')
            ->leftJoin('user as u', 'ir.inspector_user_id', '=', 'u.user_id')
            ->select([
                'ir.*',
                'a.property_number',
                DB::raw('ar.article_name AS asset_name'),
                'cr.condition_label AS observed_condition_label',
                'ia.status AS assignment_status',
                'ia.reason_for_inspection',
                DB::raw((Schema::hasColumn('inspection_assignment', 'inspection_scope') ? 'ia.inspection_scope' : "'Asset'").' AS inspection_scope'),
                DB::raw((Schema::hasColumn('inspection_assignment', 'inventory_count_id') ? 'ia.inventory_count_id' : 'NULL').' AS inventory_count_id'),
                DB::raw("NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), '') AS inspector_name"),
            ]);

        if (!$this->isInspectionManager($request)) {
            $query->where('ir.inspector_user_id', $this->authenticatedUserId($request));
        }

        $rows = $query->orderByDesc('ir.inspection_date')
            ->orderByDesc('ir.inspection_id')
            ->limit($limit)
            ->get()
            ->all();
        return $this->withSharedReportLinks($rows);
    }

    // Enrich only rows that have already passed the assignment/history access filters.
    private function withSharedReportLinks(array $rows): array
    {
        $assignmentIds = array_values(array_unique(array_filter(array_map(
            fn ($row) => (int) ($row->inspection_assignment_id ?? 0), $rows
        ))));
        $links = $assignmentIds && Schema::hasTable('report_inspection_assignment')
            ? DB::table('report_inspection_assignment')->whereIn('inspection_assignment_id', $assignmentIds)
                ->pluck('report_id', 'inspection_assignment_id')
            : collect();
        foreach ($rows as $row) {
            $reportId = (int) $links->get((int) ($row->inspection_assignment_id ?? 0), 0);
            $row->shared_report_id = $reportId > 0 ? $reportId : null;
        }
        return $rows;
    }

    private function assetDetail(int $assetId): ?object
    {
        if ($assetId <= 0) {
            return null;
        }

        return $this->assetSearchQuery('', $assetId)->first();
    }

    private function assetInspectionHistory(int $assetId, int $currentAssignmentId): array
    {
        return DB::table('inspection_record as ir')
            ->leftJoin('condition_rate as cr', 'ir.observed_condition_rate_id', '=', 'cr.condition_rate_id')
            ->leftJoin('user as u', 'ir.inspector_user_id', '=', 'u.user_id')
            ->where('ir.asset_id', $assetId)
            ->where(function ($query) use ($currentAssignmentId) {
                $query->whereNull('ir.inspection_assignment_id')
                    ->orWhere('ir.inspection_assignment_id', '<>', $currentAssignmentId);
            })
            ->orderByDesc('ir.inspection_date')
            ->limit(20)
            ->get([
                'ir.inspection_id',
                'ir.inspection_date',
                'ir.observed_location_id',
                'ir.observed_location',
                'ir.findings',
                DB::raw((Schema::hasColumn('inspection_record', 'unserviceable_reason') ? 'ir.unserviceable_reason' : 'NULL').' AS unserviceable_reason'),
                'ir.remarks',
                'ir.identity_verified',
                'ir.location_verified',
                'ir.condition_verified',
                'cr.condition_label AS observed_condition_label',
                DB::raw("NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), '') AS inspector_name"),
            ])
            ->all();
    }

    private function assignmentInspectionRecords(int $assignmentId): array
    {
        if ($assignmentId <= 0) {
            return [];
        }

        return DB::table('inspection_record as ir')
            ->leftJoin('condition_rate as cr', 'ir.observed_condition_rate_id', '=', 'cr.condition_rate_id')
            ->leftJoin('user as u', 'ir.inspector_user_id', '=', 'u.user_id')
            ->where('ir.inspection_assignment_id', $assignmentId)
            ->orderByDesc('ir.inspection_date')
            ->orderByDesc('ir.inspection_id')
            ->limit(10)
            ->get([
                'ir.inspection_id',
                'ir.inspection_date',
                'ir.observed_location_id',
                'ir.observed_location',
                'ir.inspection_status',
                DB::raw('(ir.inspection_id = (SELECT MAX(latest_ir.inspection_id) FROM inspection_record latest_ir WHERE latest_ir.inspection_assignment_id = ir.inspection_assignment_id)) AS is_latest_result'),
                'ir.findings',
                DB::raw((Schema::hasColumn('inspection_record', 'unserviceable_reason') ? 'ir.unserviceable_reason' : 'NULL').' AS unserviceable_reason'),
                'ir.remarks',
                'ir.identity_verified',
                'ir.location_verified',
                'ir.condition_verified',
                'cr.condition_label AS observed_condition_label',
                DB::raw("NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), '') AS inspector_name"),
            ])
            ->all();
    }

    private function maintenanceHistory(int $assetId): array
    {
        if (!Schema::hasTable('asset_maintenance_log')) {
            return [];
        }

        return DB::table('asset_maintenance_log')
            ->where('asset_id', $assetId)
            ->orderByDesc('maintenance_date')
            ->limit(20)
            ->get()
            ->all();
    }

    private function assetSearchQuery(string $search = '', int $assetId = 0): \Illuminate\Database\Query\Builder
    {
        $issuanceOrderDate = Schema::hasColumn('issuance', 'date_issued')
            ? 'i2.date_issued'
            : (Schema::hasColumn('issuance', 'issuance_date') ? 'i2.issuance_date' : 'NOW()');

        $query = DB::table('asset as a')
            ->leftJoin('article as ar', 'a.article_id', '=', 'ar.article_id')
            ->leftJoin('classification as c', 'a.classification_id', '=', 'c.classification_id')
            ->leftJoin('office as o', 'a.office_id', '=', 'o.office_id')
            ->leftJoin('department as d', 'o.department_id', '=', 'd.department_id')
            ->leftJoin('location as l', 'a.location_id', '=', 'l.location_id')
            ->leftJoin('supplier as sup', 'a.supplier_id', '=', 'sup.supplier_id')
            ->leftJoin('condition_rate as cr', 'a.condition_rate_id', '=', 'cr.condition_rate_id')
            ->leftJoin('status as s', 'a.status_id', '=', 's.status_id')
            ->leftJoin('issuance as active_issue', function ($join) use ($issuanceOrderDate) {
                $join->on('active_issue.issuance_id', '=', DB::raw("
                    (
                    SELECT i2.issuance_id
                    FROM issuance i2
                    WHERE i2.asset_id = a.asset_id
                      AND i2.status_id = 2
                    ORDER BY COALESCE($issuanceOrderDate, NOW()) DESC, i2.issuance_id DESC
                    LIMIT 1
                    )
                "));
            })
            ->leftJoin('accountability_document as ad', 'active_issue.accountability_document_id', '=', 'ad.accountability_document_id')
            ->leftJoin('user as holder', 'ad.issued_to_user_id', '=', 'holder.user_id')
            ->select([
                'a.asset_id',
                'a.location_id',
                'a.property_number',
                'a.qr_code_string',
                'a.serial_number',
                'a.description',
                'a.asset_value',
                'a.po_number',
                'a.supplier_id',
                'sup.supplier_name',
                DB::raw((Schema::hasColumn('asset', 'brand') ? 'a.brand' : "''").' AS brand'),
                DB::raw((Schema::hasColumn('asset', 'model') ? 'a.model' : "''").' AS model'),
                'a.condition_rate_id',
                'a.status_id',
                DB::raw((Schema::hasColumn('asset', 'registration_status') ? 'a.registration_status' : 'NULL').' AS registration_status'),
                DB::raw((Schema::hasColumn('asset', 'registration_remarks') ? 'a.registration_remarks' : 'NULL').' AS registration_remarks'),
                DB::raw((Schema::hasColumn('asset', 'registration_correction_note') ? 'a.registration_correction_note' : 'NULL').' AS registration_correction_note'),
                DB::raw('ar.article_name AS asset_name'),
                'c.classification_name',
                'o.office_name',
                'd.department_name',
                'cr.condition_label',
                's.status_label',
                DB::raw("COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), o.office_name, '-') AS current_location"),
                DB::raw("NULLIF(TRIM(CONCAT(COALESCE(holder.first_name, ''), ' ', COALESCE(holder.last_name, ''))), '') AS accountable_person"),
            ]);

        if ($assetId > 0) {
            $query->where('a.asset_id', $assetId);
        } elseif ($search !== '') {
            $like = '%'.$search.'%';
            $query->where(function ($q) use ($search, $like) {
                $q->where('a.property_number', 'like', $like)
                    ->orWhere('a.qr_code_string', 'like', $like)
                    ->orWhere('a.serial_number', 'like', $like)
                    ->orWhere('ar.article_name', 'like', $like);
                if (is_numeric($search)) {
                    $q->orWhere('a.asset_id', (int) $search);
                }
            });
        }

        return $query->orderByDesc('a.asset_id');
    }

    private function findAssetByValue(string $value): ?object
    {
        return $this->assetSearchQuery($value)->where(function ($query) use ($value) {
            $query->where('a.qr_code_string', $value)
                ->orWhere('a.property_number', $value)
                ->orWhere('a.serial_number', $value);
            if (is_numeric($value)) {
                $query->orWhere('a.asset_id', (int) $value);
            }
        })->first();
    }

    private function inspectorOptions(): array
    {
        return DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->whereRaw("LOWER(COALESCE(ut.role, '')) = 'inspector'")
            ->orderBy('u.last_name')
            ->orderBy('u.first_name')
            ->get([
                'u.user_id',
                'u.username',
                DB::raw("COALESCE(NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), ''), u.username) AS full_name"),
            ])
            ->all();
    }

    private function assetOptions(): array
    {
        return $this->assetSearchQuery()->limit(300)->get()->all();
    }

    private function conditionOptions(): array
    {
        return DB::table('condition_rate')
            ->orderBy('condition_rate_id')
            ->get(['condition_rate_id', 'condition_label'])
            ->all();
    }

    private function isReturnInspectionAssignment(object $assignment): bool
    {
        $scope = strtolower(trim((string) ($assignment->inspection_scope ?? '')));
        $reason = strtolower(trim((string) ($assignment->reason_for_inspection ?? '')));

        return $scope === 'return' || str_contains($reason, 'returned asset');
    }

    public function applyReceivedReturnInspection(int $assignmentId): void
    {
        $assignment = DB::table('inspection_assignment')->where('inspection_assignment_id', $assignmentId)->first();
        $inspection = DB::table('inspection_record')->where('inspection_assignment_id', $assignmentId)->orderByDesc('inspection_id')->first();
        abort_unless($assignment && $inspection, 409, 'Completed inspection findings are missing.');
        $returnRecord = Schema::hasTable('asset_return') ? DB::table('asset_return')->where('inspection_assignment_id', $assignmentId)->first() : null;
        abort_if($returnRecord && !$returnRecord->received_at, 409, 'Physical receipt is required before releasing this asset.');
        $condition = (int) $inspection->observed_condition_rate_id;
        DB::table('asset')->where('asset_id', $assignment->asset_id)->update($this->returnedAssetInspectionUpdate($condition));
        if ($returnRecord) {
            DB::table('asset_return')->where('asset_return_id', $returnRecord->asset_return_id)->update(['status' => 'completed', 'updated_at' => now()]);
            DB::table('issuance')->where('issuance_id', $returnRecord->issuance_id)->update(['returned_condition_rate_id' => $condition]);
        }
        if ($condition === 4) app(\App\Services\RepairAssessment::class)->request((int) $assignment->asset_id, (int) $inspection->inspector_user_id, 'Return inspection #'.$assignmentId.': '.$inspection->findings);
        $this->createReturnedAssetDisposalCase($assignment, (int) $inspection->inspector_user_id, $condition, (array) $inspection);
    }

    private function returnedAssetInspectionUpdate(int $conditionRateId): array
    {
        $payload = [];

        if (Schema::hasColumn('asset', 'condition_rate_id')) {
            $payload['condition_rate_id'] = $conditionRateId;
        }

        if (Schema::hasColumn('asset', 'status_id')) {
            $payload['status_id'] = match (true) {
                $conditionRateId >= 5 => 4,
                $conditionRateId === 4 => 4,
                default => 1,
            };
        }

        return $payload;
    }

    private function createReturnedAssetDisposalCase(object $assignment, int $inspectorUserId, int $conditionRateId, array $data): void
    {
        if ($conditionRateId < 5 || !Schema::hasTable('asset')) {
            return;
        }

        if (!Schema::hasTable('disposal_case')) {
            return;
        }

        $assetId = (int) $assignment->asset_id;
        $existingOpenCase = DB::table('disposal_case')
            ->where('asset_id', $assetId)
            ->whereIn('status', ['inspector_reviewed', 'candidate'])
            ->exists();
        if ($existingOpenCase) {
            return;
        }

        DB::table('disposal_case')->insert([
            'asset_id' => $assetId,
            'source' => strtolower($assignment->inspection_scope ?? '') === 'maintenance' ? 'maintenance_inspection' : 'return_inspection',
            'source_reference_id' => (int) $assignment->inspection_assignment_id,
            'recommended_by_user_id' => $inspectorUserId > 0 ? $inspectorUserId : null,
            'reason' => trim((string) ($data['unserviceable_reason'] ?? '')) ?: 'Asset inspected as Unserviceable after return or maintenance review.',
            'inspector_findings' => trim((string) ($data['findings'] ?? '')),
            'status' => 'inspector_reviewed',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function ensureDisposalCaseTable(): void
    {
        app(\App\Services\InspectionSchemaPrerequisites::class)->assertDisposalCase();
    }

    private function ownedAssignment(Request $request, int $assignmentId): ?object
    {
        if ($assignmentId <= 0) {
            return null;
        }

        $query = DB::table('inspection_assignment')->where('inspection_assignment_id', $assignmentId);
        if (!$this->isInspectionManager($request)) {
            $query->where('assigned_to_user_id', $this->authenticatedUserId($request));
        }

        return $query->first();
    }

    private function isInspectionManager(Request $request): bool
    {
        return $this->normalizedUserType($request) === 'property custodian'
            || $this->authenticatedUserTypeId($request) === 2;
    }

    private function isInspectorUser(int $userId): bool
    {
        return DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->where('u.user_id', $userId)
            ->whereRaw("LOWER(COALESCE(ut.role, '')) = 'inspector'")
            ->exists();
    }

    private function assetExists(int $assetId): bool
    {
        return DB::table('asset')->where('asset_id', $assetId)->exists();
    }

    private function inventoryCountBelongsToAsset(int $inventoryCountId, int $assetId): bool
    {
        if ($inventoryCountId <= 0 || $assetId <= 0 || !Schema::hasTable('inventory_count')) {
            return false;
        }

        return DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->where('asset_id', $assetId)
            ->exists();
    }

    private function applyInspectionResultToInventoryCount(object $assignment, array $data, Request $request): void
    {
        if (!Schema::hasTable('inventory_count') || !Schema::hasColumn('inspection_assignment', 'inventory_count_id')) {
            return;
        }

        $inventoryCountId = (int) ($assignment->inventory_count_id ?? 0);
        if ($inventoryCountId <= 0) {
            return;
        }

        $identityVerified = (bool) $data['identity_verified'];
        $locationVerified = (bool) $data['location_verified'];
        $conditionVerified = (bool) $data['condition_verified'];
        $remarks = trim((string) ($data['remarks'] ?? ''));
        $findings = trim((string) ($data['findings'] ?? ''));
        $verificationNote = $remarks !== '' ? $remarks : $findings;
        if (!empty($data['unserviceable_reason'])) {
            $verificationNote = 'Reason for unserviceable condition: '.$data['unserviceable_reason']."\n".$verificationNote;
        }
        $userId = $this->authenticatedUserId($request);

        // The scan remains the clerk's observation; the inspection is a separate
        // assessment and is the only source of the confirmed asset condition.
        $verified = $identityVerified && $locationVerified && $conditionVerified;
        $condition = (int) $data['observed_condition_rate_id'];
        if ($verified) {
            abort_if(DB::table('inventory_count')->where('asset_id', $assignment->asset_id)->where('inventory_count_id', '>', $inventoryCountId)->exists(), 409, 'A newer inventory observation exists. Inspect the latest finding before updating this asset.');
            $asset = DB::table('asset')->where('asset_id', $assignment->asset_id)->lockForUpdate()->first();
            app(\App\Services\TransferRequestWorkflow::class)->ensureNoOpenRequest((int) $assignment->asset_id);
            abort_if(in_array((int) $asset->status_id, [5, 6, 7], true), 409, 'This asset requires custodian review before its condition can change.');
            $issued = DB::table('issuance')->where('asset_id', $assignment->asset_id)->where('status_id', 2)->exists();
            DB::table('asset')->where('asset_id', $assignment->asset_id)->update([
                'condition_rate_id' => $condition,
                'status_id' => $condition >= 4 ? 4 : ($issued ? 2 : 1),
            ]);
            if ($condition === 4) {
                app(\App\Services\RepairAssessment::class)->request((int) $assignment->asset_id, $userId, 'Inventory inspection #'.$assignment->inspection_assignment_id.': '.$findings);
            }
        }

        $payload = [
            'discrepancy_status' => ($identityVerified && $locationVerified) ? 'confirmed' : 'rejected',
            'condition_verification_status' => $conditionVerified ? 'confirmed' : 'rejected',
            'updated_at' => now(),
        ];

        if (
            $verified
            && $condition >= 5
            && Schema::hasColumn('inventory_count', 'disposal_verification_status')
        ) {
            $payload['disposal_verification_status'] = 'inspector_reviewed';
        }
        elseif ($verified && Schema::hasColumn('inventory_count', 'disposal_verification_status')) {
            $payload['disposal_verification_status'] = 'pending';
        }

        if (Schema::hasColumn('inventory_count', 'discrepancy_verified_by_user_id')) {
            $payload['discrepancy_verified_by_user_id'] = $userId > 0 ? $userId : null;
        }
        if (Schema::hasColumn('inventory_count', 'condition_verified_by_user_id')) {
            $payload['condition_verified_by_user_id'] = $userId > 0 ? $userId : null;
        }
        if (Schema::hasColumn('inventory_count', 'discrepancy_remarks')) {
            $payload['discrepancy_remarks'] = $verificationNote;
        }
        if (Schema::hasColumn('inventory_count', 'condition_verification_remarks')) {
            $payload['condition_verification_remarks'] = $verificationNote;
        }
        if (
            isset($payload['disposal_verification_status'])
            && Schema::hasColumn('inventory_count', 'disposal_verification_remarks')
        ) {
            $payload['disposal_verification_remarks'] = $verificationNote;
        }

        DB::table('inventory_count')
            ->where('inventory_count_id', $inventoryCountId)
            ->update($payload);
    }

    private function normalizePriority(string $value): string
    {
        $normalized = ucfirst(strtolower(trim($value)));
        return in_array($normalized, ['Low', 'Normal', 'High', 'Urgent'], true) ? $normalized : 'Normal';
    }

    private function statusKey(string $status): string
    {
        return match (strtolower(trim($status))) {
            'pending', 'assigned', 'returned for clarification', 'awaiting tag scan' => 'pending',
            'in progress' => 'in_progress',
            'completed' => 'completed',
            'cancelled' => 'cancelled',
            default => 'pending',
        };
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

    private function notifyManagers(string $title, string $message): void
    {
        $this->notify($this->managerUserIds(), $title, $message);
    }

    private function managerUserIds(): array
    {
        return DB::table('user as u')
            ->leftJoin('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')
            ->whereRaw("LOWER(COALESCE(ut.role, '')) = 'property custodian'")
            ->pluck('u.user_id')
            ->map(fn ($id) => (int) $id)
            ->all();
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

        $rows = array_map(fn ($userId) => [
            'user_id' => $userId,
            'title' => $title,
            'message' => $message,
            'is_read' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ], $userIds);

        DB::table('notification')->insert($rows);
    }

    private function flushCaches(): void
    {
        foreach (['inspections', 'users', 'dashboard', 'alerts', 'assets', 'issuance', 'reports'] as $prefix) {
            $versionKey = 'cache_version:'.$prefix;
            Cache::add($versionKey, 1, now()->addDay());
            Cache::increment($versionKey);
        }
    }

    private function ensureInspectionTables(): void
    {
        app(\App\Services\InspectionSchemaPrerequisites::class)->assertCore();
        app(\App\Services\HistoricalReferencePrerequisites::class)->assertConditions();
        app(\App\Services\HistoricalReferencePrerequisites::class)->assertInspector();
    }

}
