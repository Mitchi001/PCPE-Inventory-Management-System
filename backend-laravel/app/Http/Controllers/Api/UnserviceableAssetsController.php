<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PhysicalVerification;
use App\Services\UnserviceableAssetFlags;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class UnserviceableAssetsController extends Controller
{
    private function assetImageUrl(Request $request, mixed $fileName): ?string
    {
        $fileName = trim((string) ($fileName ?? ''));
        return $fileName === '' ? null : sprintf('%s://%s/PCPE-Inventory-Management-System/uploads/asset_images/%s', $request->getScheme(), $request->getHost(), rawurlencode($fileName));
    }

    private function access(Request $request): string
    {
        abort_unless($this->authenticatedUserId($request) > 0, 401, 'Unauthenticated');
        $role = $this->normalizedUserType($request);
        abort_unless(in_array($role, ['clerk inventory', 'property custodian', 'inspector'], true), 403, 'Only inventory clerks, inspectors and property custodians can access this list.');
        return $role;
    }

    public function index(Request $request, UnserviceableAssetFlags $flags)
    {
        $role = $this->access($request);
        $request->validate(['fund_source' => 'sometimes|nullable|string|max:60']);
        $actor = $this->authenticatedUserId($request);
        $clerk = $role === 'clerk inventory' ? $this->authenticatedUserId($request) : null;
        $observations = collect($flags->observations($clerk))->keyBy('asset_id');
        $sessions = DB::table('inventory_count_session')->get()->keyBy('inventory_count_session_id');
        $entries = [];
        $ledger = Schema::hasTable(UnserviceableAssetFlags::TABLE) ? DB::table(UnserviceableAssetFlags::TABLE)->orderBy('flag_id')->get() : collect();
        foreach ($ledger as $flag) {
            if ($flag->parent_flag_id) continue;
            if ($clerk && (int) ($sessions->get($flag->inventory_count_session_id)->assigned_clerk_user_id ?? 0) !== $clerk && !$observations->has($flag->asset_id)) continue;
            if (isset($entries[$flag->asset_id]) && !empty($entries[$flag->asset_id]['active_asset_id']) && !$flag->active_asset_id) continue;
            $entries[$flag->asset_id] = (array) $flag;
        }
        foreach ($observations as $assetId => $observation) {
            $current = $entries[$assetId] ?? null;
            if ($current && $current['status'] !== 'closed') continue;
            $observedAt = $observation['created_at'] ?? null;
            if ($current && (!$observedAt || strtotime($observedAt) <= strtotime($current['updated_at'] ?? $current['created_at']))) continue;
            $entries[$assetId] = $observation;
        }
        $cases = Schema::hasTable('disposal_case') ? DB::table('disposal_case')->orderBy('disposal_case_id')->get()->keyBy('asset_id') : collect();
        if (!$clerk) {
            foreach ($cases as $assetId => $case) {
                if (isset($entries[$assetId])) continue;
                $entries[$assetId] = ['asset_id' => $assetId, 'flag_id' => null, 'source_type' => 'disposal_case', 'source_id' => $case->disposal_case_id,
                    'disposal_case_id' => $case->disposal_case_id, 'reason' => $case->reason, 'created_at' => $case->created_at,
                    'flagged_by_user_id' => $case->recommended_by_user_id, 'status' => 'decision'];
            }
            if (Schema::hasTable('asset_maintenance_log')) foreach (DB::table('asset_maintenance_log')->where('maintenance_type', 'like', '%disposal%')->whereIn('maintenance_status', ['requested', 'scheduled', 'ongoing'])->orderBy('maintenance_log_id')->get() as $log) {
                if (isset($entries[$log->asset_id])) continue;
                $entries[$log->asset_id] = ['asset_id' => $log->asset_id, 'flag_id' => null, 'source_type' => 'end_user_request', 'source_id' => $log->maintenance_log_id,
                    'reason' => $log->fault_type, 'created_at' => $log->created_at, 'flagged_by_user_id' => $log->requested_by_user_id, 'status' => 'reported'];
            }
        }
        $users = DB::table('user')->get()->keyBy('user_id');
        $assets = DB::table('asset as a')->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')->get(['a.*', 'ar.article_name as asset_name'])->keyBy('asset_id');
        $offices = Schema::hasTable('office') ? DB::table('office')->pluck('office_name', 'office_id') : collect();
        $funds = collect(app(\App\Services\UnserviceableReportIndex::class)->funds())->keyBy(fn ($fund) => strtoupper(trim($fund['fund_code'])));
        $assignments = Schema::hasTable('inspection_assignment') ? DB::table('inspection_assignment')->orderBy('inspection_assignment_id')->get()->keyBy('inspection_assignment_id') : collect();
        $activeAssignments = $assignments->filter(fn ($assignment) => in_array($assignment->status, \App\Services\ReportInspectionWorkflow::ACTIVE, true))->keyBy('asset_id');
        $reportAssignments = Schema::hasTable('report_inspection_assignment') ? DB::table('report_inspection_assignment')->get()->groupBy('report_id') : collect();
        $reports = [];
        if (Schema::hasTable('unserviceable_reports')) foreach (DB::table('unserviceable_reports')->whereNotIn('status', ['closed', 'completed'])->orderBy('id')->get() as $report) {
            foreach (json_decode($report->snapshot, true)['rows'] ?? [] as $row) {
                if (!$flags->reportRowIsHistorical($row)) $reports[$row['asset_id']] = $report;
            }
        }
        $rows = [];
        foreach ($entries as $assetId => $entry) {
            $asset = $assets->get($assetId);
            if (!$asset) continue;
            $case = $cases->get($assetId);
            if ($entry['status'] === 'closed' && empty($entry['disposal_case_id'])) $case = null;
            if ($case && in_array($case->status, ['not_candidate', 'disposed'], true) && !empty($entry['flag_id']) && empty($entry['disposal_case_id'])) $case = null;
            if ($case && in_array($case->status, ['not_candidate', 'disposed'], true) && !empty($entry['created_at']) && strtotime($entry['created_at']) > strtotime($case->updated_at ?? $case->created_at)) $case = null;
            $report = $reports[$assetId] ?? null;
            $assignment = !empty($entry['inspection_assignment_id']) ? $assignments->get($entry['inspection_assignment_id']) : null;
            if (!$assignment && $case && in_array($case->source, ['unserviceable_inspection', 'return_inspection', 'maintenance_inspection'], true)) $assignment = $assignments->get($case->source_reference_id);
            if (!$assignment && $entry['source_type'] === 'inventory_count') $assignment = $assignments->last(fn ($item) => (int) $item->asset_id === (int) $assetId && (int) $item->inventory_count_id === (int) $entry['source_id']);
            if (!$assignment && $report) {
                $linkedIds = $reportAssignments->get($report->id, collect())->pluck('inspection_assignment_id');
                $assignment = $assignments->last(fn ($item) => (int) $item->asset_id === (int) $assetId && $linkedIds->contains($item->inspection_assignment_id));
            }
            $blocking = $activeAssignments->get($assetId);
            $status = $entry['status'];
            if ($case) $status = ['inspector_reviewed' => 'decision', 'candidate' => 'approved', 'not_candidate' => 'closed', 'disposed' => 'disposed'][$case->status] ?? $status;
            elseif ($status !== 'closed' && $assignment && in_array($assignment->status, \App\Services\ReportInspectionWorkflow::ACTIVE, true)) $status = 'inspection';
            elseif ($assignment && $assignment->status === 'Cancelled' && $status === 'inspection') $status = 'reported';
            $person = $users->get($entry['flagged_by_user_id'] ?? 0);
            $session = $sessions->get($entry['inventory_count_session_id'] ?? 0);
            $source = $entry['source_type'];
            $fundCode = strtoupper(trim((string) ($asset->fund_source ?? '')));
            $rows[] = [...$entry, 'key' => !empty($entry['flag_id']) ? 'flag:'.$entry['flag_id'] : $source.':'.($entry['source_id'] ?? $assetId),
                'status' => $status, 'asset_name' => $asset->asset_name, 'property_number' => $asset->property_number, 'description' => $asset->description ?? '',
                'asset_image' => $asset->asset_image ?? null, 'asset_image_url' => $this->assetImageUrl($request, $asset->asset_image ?? null),
                'fund_source' => $fundCode !== '' ? $fundCode : null, 'fund_name' => $funds->get($fundCode)['fund_name'] ?? null,
                'office_id' => $asset->office_id ?? null, 'office_name' => $offices->get($asset->office_id ?? 0), 'observed_location' => $entry['observed_location'] ?? '',
                'inventory_session_name' => $session->session_name ?? null, 'reported_by' => trim(($person->first_name ?? '').' '.($person->last_name ?? '')),
                'inspection_assignment_id' => $entry['inspection_assignment_id'] ?? $assignment->inspection_assignment_id ?? null,
                'inspection_status' => $assignment->status ?? null, 'inspector_name' => $assignment ? trim(($users->get($assignment->assigned_to_user_id)->first_name ?? '').' '.($users->get($assignment->assigned_to_user_id)->last_name ?? '')) : null,
                'disposal_case_id' => $entry['disposal_case_id'] ?? $case->disposal_case_id ?? null,
                'report_id' => $report && (!$clerk || (int) $report->created_by === $clerk) ? $report->id : null,
                'report_number' => $report->report_number ?? null, 'report_status' => $report->status ?? null,
                'can_start' => $role === 'inspector' && $status === 'reported' && !$report && !$blocking && !in_array($source, ['end_user_request', 'disposal_case'], true),
                'can_continue' => $role === 'inspector' && $assignment && (int) $assignment->assigned_to_user_id === $actor && in_array($assignment->status, \App\Services\ReportInspectionWorkflow::ACTIVE, true),
                'can_view_assessment' => $role === 'inspector' && $assignment && (int) $assignment->assigned_to_user_id === $actor,
                'can_close' => $role === 'property custodian' && !empty($entry['flag_id']) && in_array($entry['status'], ['reported', 'inspection'], true) && !$case,
                'blocking_inspection' => $blocking && !$assignment ? 'Another active inspection must be completed before starting this assessment.' : null,
                'outcome' => $entry['outcome'] ?? ($case && $case->status === 'not_candidate' ? 'Disposal declined; repair assessment required.' : null),
            ];
        }
        if ($request->filled('asset_id')) {
            $assetId = (int) $request->query('asset_id');
            $row = collect($rows)->firstWhere('asset_id', $assetId);
            abort_unless($row, 404, 'This asset is not available in your unserviceable list.');
            $history = $ledger->where('asset_id', $assetId)->sortByDesc('flag_id')->values();
            $inspectionRecords = Schema::hasTable('inspection_record') ? DB::table('inspection_record as ir')->leftJoin('inspection_assignment as ia', 'ia.inspection_assignment_id', '=', 'ir.inspection_assignment_id')
                ->leftJoin('condition_rate as cr', 'cr.condition_rate_id', '=', 'ir.observed_condition_rate_id')
                ->where('ir.asset_id', $assetId)->orderByDesc('ir.inspection_id')->get(['ir.*', 'ia.inspection_scope', 'cr.condition_label as observed_condition_label']) : collect();
            $current = $inspectionRecords->where('inspection_assignment_id', $row['inspection_assignment_id'])->filter(fn ($record) => !empty($row['inspection_assignment_id']))->values();
            $findings = Schema::hasTable(PhysicalVerification::TABLE) ? DB::table(PhysicalVerification::TABLE)->where('asset_id', $assetId)->orderByDesc('verification_id')->get() : [];
            return response()->json(['record' => $row, 'history' => $history, 'inspection_records' => $inspectionRecords,
                'current_assessment' => $row['inspection_assignment_id'] ? ['assignment_id' => $row['inspection_assignment_id'], 'status' => $row['inspection_status'], 'inspector_name' => $row['inspector_name'], 'records' => $current] : null,
                'previous_inspections' => $inspectionRecords->reject(fn ($record) => $current->contains('inspection_id', $record->inspection_id))->values(), 'inventory_findings' => $findings]);
        }
        $counts = collect($rows)->countBy('status');
        $query = mb_strtolower(trim((string) $request->query('search', '')));
        $status = (string) $request->query('status', 'active');
        $view = $request->query('view');
        $office = $request->query('office_id');
        $fund = strtoupper(trim((string) $request->query('fund_source', '')));
        $filtered = collect($rows)->filter(fn ($row) => (!$view || ($view === 'history' ? in_array($row['status'], ['closed', 'disposed'], true) : !in_array($row['status'], ['closed', 'disposed'], true)))
            && ($office === null || $office === '' || (int) $row['office_id'] === (int) $office)
            && ($fund === '' || ($fund === '__MISSING__' ? $row['fund_source'] === null : $row['fund_source'] === $fund))
            && ($status === 'all' || ($status === 'active' ? !in_array($row['status'], ['closed', 'disposed'], true) : $row['status'] === $status))
            && ($query === '' || str_contains(mb_strtolower(implode(' ', [$row['asset_name'], $row['property_number'], $row['fund_source'], $row['fund_name'], $row['office_name'], $row['observed_location'], $row['reported_by'], $row['reason'], $row['inventory_session_name']])), $query)))
            ->sort(function ($a, $b) {
                $priority = ['reported' => 0, 'decision' => 1, 'approved' => 2, 'inspection' => 3, 'closed' => 4, 'disposed' => 5];
                return (($priority[$a['status']] ?? 6) <=> ($priority[$b['status']] ?? 6)) ?: strcmp($b['created_at'] ?? '', $a['created_at'] ?? '');
            })->values();
        $pageSize = max(1, min(50, (int) $request->query('per_page', 10)));
        $page = max(1, min(max(1, (int) ceil($filtered->count() / $pageSize)), (int) $request->query('page', 1)));
        return response()->json(['records' => $filtered->slice(($page - 1) * $pageSize, $pageSize)->values(), 'total' => $filtered->count(), 'page' => $page, 'per_page' => $pageSize,
            'counts' => $counts, 'tabs' => ['active' => collect($rows)->whereNotIn('status', ['closed', 'disposed'])->count(), 'history' => collect($rows)->whereIn('status', ['closed', 'disposed'])->count()],
            'offices' => collect($rows)->whereNotNull('office_id')->unique('office_id')->sortBy('office_name')->map(fn ($row) => ['office_id' => $row['office_id'], 'office_name' => $row['office_name']])->values(),
            'funds' => collect($rows)->whereNotNull('fund_source')->unique('fund_source')->sortBy('fund_source')->map(fn ($row) => ['fund_code' => $row['fund_source'], 'fund_name' => $row['fund_name']])->values(),
            'has_missing_fund' => collect($rows)->contains(fn ($row) => $row['fund_source'] === null),
            'schema_ready' => Schema::hasTable(UnserviceableAssetFlags::TABLE)]);
    }

    public function store(Request $request, UnserviceableAssetFlags $flags)
    {
        $role = $this->access($request);
        $flags->ready();
        $actor = $this->authenticatedUserId($request);
        $action = $request->validate(['action' => 'required|in:flag,start,close,assign'])['action'];
        abort_if($action === 'assign', 403, 'Inspectors now start flagged assessments directly from Unserviceable Property. Custodian assignment is no longer required.');
        if ($action === 'flag') {
            abort_unless($role === 'clerk inventory', 403, 'Only the assigned clerk can flag an inventory asset.');
            $data = $request->validate(['asset_id' => 'required|integer|min:1', 'session_id' => 'required|integer|min:1', 'observed_location' => 'required|string|max:255', 'reason' => 'required|string|max:4000', 'asset_found' => 'accepted']);
            abort_unless(trim($data['reason']) !== '' && trim($data['observed_location']) !== '', 422, 'Enter the observed location and the asset problem.');
            $session = $flags->session($data['session_id'], $actor, true);
            $flag = DB::transaction(fn () => $flags->create($data['asset_id'], $session, $actor, trim($data['observed_location']), trim($data['reason'])));
            return response()->json(['message' => 'Asset flagged. It is now available to inspectors in Unserviceable Property.', 'flag_id' => $flag->flag_id]);
        }
        abort_unless($action === 'start' ? $role === 'inspector' : $role === 'property custodian' && $this->roleCan($request, 'inspection.assign'), 403, $action === 'start' ? 'Only inspectors can start a flagged assessment.' : 'Only the Property Custodian can close a flag.');
        $data = $request->validate(['flag_id' => 'nullable|integer|min:1', 'asset_id' => 'required|integer|min:1', 'source_type' => 'nullable|in:inventory_count,inventory_physical_verification', 'source_id' => 'nullable|integer|min:1',
            'reason' => 'required_if:action,close|string|max:4000']);
        return DB::transaction(function () use ($request, $flags, $data, $action, $actor) {
            $asset = DB::table('asset')->where('asset_id', $data['asset_id'])->lockForUpdate()->first();
            abort_unless($asset && !in_array((int) $asset->status_id, [6, 7], true), 409, 'The asset is no longer available for this action.');
            if (!empty($data['flag_id'])) {
                $flag = DB::table(UnserviceableAssetFlags::TABLE)->where('flag_id', $data['flag_id'])->where('asset_id', $asset->asset_id)->lockForUpdate()->first();
            } else {
                abort_unless($action === 'start', 422, 'Select a saved flag.');
                $observation = collect($flags->observations())->first(fn ($row) => (int) $row['asset_id'] === (int) $asset->asset_id && $row['source_type'] === ($data['source_type'] ?? '') && (int) $row['source_id'] === (int) ($data['source_id'] ?? 0));
                abort_unless($observation, 409, 'The inventory observation changed. Refresh the list.');
                $session = $flags->session($observation['inventory_count_session_id'], $observation['flagged_by_user_id']);
                $flag = $flags->create($asset->asset_id, $session, $observation['flagged_by_user_id'], $observation['observed_location'] ?: 'See inventory finding', $observation['reason'], $observation['source_type'], $observation['source_id']);
            }
            abort_unless($flag, 404, 'Flag not found.');
            if ($action === 'close') {
                abort_unless(trim($data['reason']) !== '', 422, 'Enter the reason for closing this flag.');
                $flags->close($flag, $actor, trim($data['reason']));
                return response()->json(['message' => 'Flag closed. Its observations and review history are preserved.']);
            }
            $id = $flags->claim($flag, $actor);
            return response()->json(['message' => 'Inspection started. Continue the physical assessment in My Inspections.', 'inspection_assignment_id' => $id]);
        });
    }
}
