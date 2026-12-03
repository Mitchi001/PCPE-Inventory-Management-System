<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class UnserviceableReportsController extends Controller
{
    private function access(Request $request): string
    {
        abort_unless($this->authenticatedUserId($request), 401);
        $role = $this->normalizedUserType($request);
        $capability = match ($role) {
            'clerk inventory' => 'inventory_reports.generate',
            'inspector' => 'inspection.history.view',
            'property custodian' => 'inventory_reports.generate',
            default => '',
        };
        abort_unless($capability && $this->roleCan($request, $capability), 403);
        abort_unless(Schema::hasTable('unserviceable_reports'), 503, 'Install the shared unserviceable reports migration.');
        return $role;
    }

    private function visible(object $report, string $role, int $user): bool
    {
        if ($role === 'property custodian') return true;
        if ($role === 'clerk inventory') return (int) $report->created_by === $user;
        $snapshot = json_decode($report->snapshot, true);
        if (!in_array($report->status, ['inspection', 'inspected', 'finalized', 'completed', 'closed'], true)) return false;
        $rows = [...($snapshot['rows'] ?? []), ...($snapshot['excluded_rows'] ?? [])];
        if (Schema::hasTable('report_inspection_assignment')) {
            return DB::table('inspection_assignment as assignment')->join('report_inspection_assignment as link', 'link.inspection_assignment_id', '=', 'assignment.inspection_assignment_id')
                ->where('link.report_id', $report->id)->where('assignment.assigned_to_user_id', $user)->exists();
        }
        return DB::table('inspection_assignment')->whereIn('inventory_count_id', collect($rows)->where('source_type', 'inventory_count')->pluck('source_id'))
            ->where('assigned_to_user_id', $user)->exists();
    }

    public function index(Request $request)
    {
        $role = $this->access($request);
        $user = $this->authenticatedUserId($request);
        if ($request->query('mode') === 'inspectors') {
            abort_unless($role === 'property custodian' && $this->roleCan($request, 'inspection.assign'), 403);
            $retained = [];
            if ($request->filled('report_id')) {
                $report = DB::table('unserviceable_reports')->find((int) $request->query('report_id'));
                abort_unless($report && $this->visible($report, $role, $user), 404);
                foreach (json_decode($report->snapshot, true)['rows'] ?? [] as $row) {
                    if (($row['source_context'] ?? '') !== 'legacy_inspection') continue;
                    $assessment = app(\App\Services\LegacyReportCandidates::class)->assessment($row);
                    if ($assessment) $retained[] = (int) $assessment->inspector_user_id;
                }
            }
            $inspectors = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')
                ->where(fn ($query) => $query->where('u.status_id', 16)->orWhereIn('u.user_id', $retained))
                ->whereRaw('LOWER(t.role) = ?', ['inspector'])->get(['u.user_id', 'u.first_name', 'u.last_name', 'u.status_id'])
                ->map(fn ($inspector) => [...(array) $inspector, 'is_active' => (int) $inspector->status_id === 16, 'reuse_only' => (int) $inspector->status_id !== 16]);
            return response()->json(['inspectors' => $inspectors]);
        }
        if ($request->query('mode') === 'eligible') {
            abort_unless($role === 'clerk inventory' || ($role === 'property custodian' && $this->roleCan($request, 'accountability.manage')), 403);
            $stage = $request->query('stage', 'candidate');
            abort_unless(in_array($stage, ['candidate', 'disposed'], true) && ($stage === 'candidate' || $role === 'property custodian'), 403);
            $except = (int) $request->query('report_id', 0);
            if ($except) {
                $editing = DB::table('unserviceable_reports')->find($except);
                abort_unless($editing && (int) $editing->created_by === $user && in_array($editing->status, ['draft', 'returned'], true), 404);
            }
            $rows = $this->eligible($user, $role, $stage);
            return response()->json(['rows' => $rows, 'automatic_groups' => app(\App\Services\AutomaticDisposalBatches::class)->groups($rows, $except)]);
        }
        if (in_array($request->query('mode'), ['disposal-summary', 'disposal-links'], true)) {
            abort_unless($role === 'property custodian' && $this->roleCan($request, 'accountability.manage'), 403);
            if ($request->query('mode') === 'disposal-summary') return response()->json(['rows' => app(\App\Services\DisposalSummary::class)->rows()]);
            $data = $request->validate(['asset_id' => 'required|integer', 'source_type' => 'required|in:inventory_count,disposal_case', 'source_id' => 'required|integer']);
            return response()->json(['reports' => app(\App\Services\AssetDisposalPlan::class)->reports($data['asset_id'], $data['source_type'], $data['source_id'])]);
        }
        if ($request->query('id')) {
            $report = DB::table('unserviceable_reports')->find((int) $request->query('id'));
            abort_unless($report && $this->visible($report, $role, $user), 404);
            $versions = DB::table('unserviceable_report_versions')->where('report_id', $report->id)->orderByDesc('version')->get();
            $snapshot = json_decode($report->snapshot, true);
            if ($request->filled('version')) {
                $version = $versions->firstWhere('version', (int) $request->query('version'));
                abort_unless($version, 404);
                $snapshot = json_decode($version->snapshot, true);
            }
            // Display metadata is resolved only after access checks, without
            // rewriting the preserved report or any historical snapshot.
            $actorIds = $versions->pluck('actor_id')->push($snapshot['acceptance']['accepted_by'] ?? null, $snapshot['acceptance']['inspector_id'] ?? null,
                $snapshot['custodian_review']['reviewed_by'] ?? null)->filter()->unique();
            $people = DB::table('user')->whereIn('user_id', $actorIds)->get(['user_id', 'first_name', 'last_name'])
                ->mapWithKeys(fn ($person) => [$person->user_id => trim(($person->first_name ?? '').' '.($person->last_name ?? ''))]);
            $historical = $request->filled('version') && (int) $request->query('version') !== (int) $report->version;
            $workflow = app(\App\Services\SharedUnserviceableWorkflow::class)->readiness($snapshot, (int) $report->id, $role, $historical);
            $workflow['can_edit_draft'] = !$historical && (int) $report->created_by === $user && in_array($report->status, ['draft', 'returned'], true)
                && ($role === 'clerk inventory' || ($role === 'property custodian' && $this->roleCan($request, 'accountability.manage')));
            return response()->json([...$snapshot, 'workflow' => $workflow, 'prepared_by' => $snapshot['prepared_by'] ?? app(\App\Services\UnserviceableReportIndex::class)->preparer((int) $report->created_by), 'id' => $report->id, 'people' => $people,
                'history' => $versions->map(fn ($v) => ['version' => $v->version, 'action' => $v->action, 'actor_id' => $v->actor_id, 'actor_name' => $people->get($v->actor_id) ?: null, 'created_at' => $v->created_at])]);
        }
        $visible = DB::table('unserviceable_reports')->orderByDesc('id')->get()->filter(fn ($r) => $this->visible($r, $role, $user));
        $reports = app(\App\Services\UnserviceableReportIndex::class)->summaries($visible);
        $authors = $visible->keyBy('id');
        foreach ($reports as &$summary) {
            $summary['can_edit_draft'] = in_array($summary['status'], ['draft', 'returned'], true) && (int) $authors->get($summary['id'])->created_by === $user
                && ($role === 'clerk inventory' || ($role === 'property custodian' && $this->roleCan($request, 'accountability.manage')));
        }
        unset($summary);
        $index = app(\App\Services\UnserviceableReportIndex::class);
        return response()->json(['reports' => $reports, 'defaults' => $index->defaults(), 'prepared_by' => $index->preparer($user), 'funds' => $index->funds(), 'officers' => in_array($role, ['clerk inventory', 'property custodian'], true) ? $index->officers() : []]);
    }

    private function eligible(int $user, string $role, string $stage = 'candidate'): array
    {
        return $role === 'clerk inventory' ? app(\App\Services\SharedReportCandidates::class)->forClerk($user)
            : app(\App\Services\LegacyReportCandidates::class)->rows($stage);
    }

    public function store(Request $request)
    {
        $role = $this->access($request);
        $user = $this->authenticatedUserId($request);
        $action = $request->validate(['action' => 'required|in:save,submit,archive_completed,review,accept,inspect,return,finalize,complete,close,separate_outcomes'])['action'];
        return DB::transaction(function () use ($request, $role, $user, $action) {
            $report = $request->input('id') ? DB::table('unserviceable_reports')->where('id', $request->input('id'))->lockForUpdate()->first() : null;
            if ($request->input('id')) {
                abort_unless($report && $this->visible($report, $role, $user), 404);
                abort_unless((int) $request->input('version') === (int) $report->version, 409, 'Report changed. Reload before saving.');
            }
            $snapshot = $report ? json_decode($report->snapshot, true) : null;
            $status = $report->status ?? 'draft';
            if (in_array($action, ['save', 'submit', 'archive_completed'], true)) {
                $archiving = $action === 'archive_completed';
                abort_unless(($role === 'clerk inventory' || ($role === 'property custodian' && $this->roleCan($request, 'accountability.manage')))
                    && in_array($status, ['draft', 'returned'], true) && (!$report || (int) $report->created_by === $user), 403);
                abort_if($archiving && ($role !== 'property custodian' || $report), 403);
                $data = $request->validate([
                    'form_type' => 'required|in:ppe,semi', 'as_at' => 'required|date_format:Y-m-d|before_or_equal:today',
                    'fields' => 'required|array:entity,fund_cluster,accountable_officer,designation,station',
                    'fields.*' => 'nullable|string|max:255',
                    'items' => 'required|array|min:1|max:200', 'items.*.asset_id' => 'required|integer|distinct',
                    'items.*.depreciation' => 'nullable|numeric|min:0', 'items.*.impairment' => 'nullable|numeric|min:0',
                    'items.*.source_type' => 'sometimes|required|in:inventory_count,inventory_physical_verification,disposal_case',
                    'items.*.source_id' => 'sometimes|required|integer|min:1',
                    'automatic_group' => 'sometimes|nullable|string|max:100',
                ]);
                // Custodian header values are preserved across clerk corrections.
                $defaults = app(\App\Services\UnserviceableReportIndex::class)->defaults();
                foreach (['entity', 'designation', 'station'] as $key) {
                    $data['fields'][$key] = $snapshot['fields'][$key] ?? ($role === 'property custodian' ? ($data['fields'][$key] ?? $defaults[$key] ?? '') : ($defaults[$key] ?? ''));
                }
                foreach (['approved_by', 'approver_designation', 'inspector', 'witness'] as $key) {
                    if (isset($snapshot['fields'][$key])) $data['fields'][$key] = $snapshot['fields'][$key];
                }
                if (trim($data['fields']['station']) === '') $data['fields']['station'] = $defaults['station'];
                if (!empty($snapshot['custodian_review']['accountable_officer_confirmed'])) {
                    $confirmedOfficer = $snapshot['fields']['accountable_officer'] ?? '';
                    abort_if(trim($data['fields']['accountable_officer'] ?? '') !== '' && trim($data['fields']['accountable_officer']) !== trim($confirmedOfficer),
                        422, 'The Property Custodian confirmed this accountable officer. Ask the custodian to change it during review.');
                    $data['fields']['accountable_officer'] = $confirmedOfficer;
                }
                app(\App\Services\UnserviceableReportIndex::class)->validateFund($data['fields']['fund_cluster'] ?? '');
                DB::table('asset')->whereIn('asset_id', array_column($data['items'], 'asset_id'))->orderBy('asset_id')->lockForUpdate()->get();
                $eligibleRows = $this->eligible($user, $role, $archiving ? 'disposed' : 'candidate');
                $separated = isset($snapshot['outcome_separation']);
                $automaticKey = $separated ? null : ($snapshot['automatic_group']['key'] ?? $data['automatic_group'] ?? null);
                $automaticGroup = null;
                $groups = app(\App\Services\AutomaticDisposalBatches::class)->groups($eligibleRows, (int) ($report->id ?? 0), true);
                $unclaimed = collect($groups)->flatMap(fn ($group) => $group['rows'])->keyBy('asset_id');
                foreach ($data['items'] as $item) abort_unless($unclaimed->has($item['asset_id']), 409, 'An asset is already in another report or is no longer eligible. Refresh the report list.');
                if ($separated) {
                    $retainedIds = collect($snapshot['rows'])->pluck('asset_id')->map(fn ($id) => (int) $id)->sort()->values()->all();
                    $selectedIds = collect($data['items'])->pluck('asset_id')->map(fn ($id) => (int) $id)->sort()->values()->all();
                    abort_unless($selectedIds === $retainedIds, 409, 'A separated report must retain its disposal items. Return changed inspection outcomes for custodian review.');
                }
                if ($automaticKey) {
                    $automaticGroup = collect($groups)->firstWhere('key', $automaticKey);
                    $ids = collect($data['items'])->pluck('asset_id')->map(fn ($id) => (int) $id)->sort()->values()->all();
                    $expected = collect($automaticGroup['rows'] ?? [])->pluck('asset_id')->map(fn ($id) => (int) $id)->sort()->values()->all();
                    abort_unless($automaticGroup && $ids === $expected && $automaticGroup['form_type'] === $data['form_type'] && $automaticGroup['fund_source'] === $data['fields']['fund_cluster'], 409, 'The automatic report list changed. Refresh it and review the complete list before saving or submitting.');
                }
                $eligible = collect($eligibleRows)->keyBy('asset_id');
                $previousRows = collect($snapshot['rows'] ?? [])->keyBy('asset_id');
                $rows = [];
                foreach ($data['items'] as $item) {
                    $row = $eligible->get($item['asset_id']);
                    abort_unless($row && $row['form_type'] === $data['form_type'], 422, 'An asset is no longer eligible. Refresh your selection.');
                    abort_if((isset($item['source_type']) && $item['source_type'] !== $row['source_type'])
                        || (isset($item['source_id']) && (int) $item['source_id'] !== (int) $row['source_id']), 409, 'The selected inspection source changed. Refresh the report list.');
                    abort_unless(app(\App\Services\ReportInspectionWorkflow::class)->observationIsCurrent($row, true), 409, 'The committee finding changed. Refresh and review the current report list.');
                    abort_if($row['date_acquired'] && substr($row['date_acquired'], 0, 10) > $data['as_at'], 422, 'Asset acquired after the report date.');
                    $previous = $previousRows->get($row['asset_id']);
                    $row = app(\App\Services\SharedReportReview::class)->clerkFinancials($row, $previous, $archiving ? [] : $item, $data['form_type']);
                    if ($archiving) {
                        abort_unless($row['date_disposed'] && substr($row['date_disposed'], 0, 10) <= $data['as_at'], 422, 'Actual disposal must be on or before the report date.');
                        $assessment = app(\App\Services\LegacyReportCandidates::class)->assessment($row, true);
                        abort_unless($assessment, 409, 'The original inspection changed. Refresh the completed disposal list.');
                        $row = app(\App\Services\LegacyReportCandidates::class)->assessedRow($row, $assessment);
                        $row = app(\App\Services\SharedReportReview::class)->recordedFinancials($row, $item, $data['form_type']);
                    }
                    $physicalKeys = ['source_type', 'source_id', 'physical_verification_id', 'inventory_count_session_id', 'property_number', 'article_name', 'description', 'date_acquired', 'asset_value', 'clerk_condition_id', 'remarks'];
                    $unchanged = $previous && collect($physicalKeys)->every(fn ($key) => ($previous[$key] ?? null) == ($row[$key] ?? null));
                    if ($unchanged && app(\App\Services\ReportInspectionWorkflow::class)->inspectionIsCurrent($previous, (int) $report->id)) {
                        foreach (['inspection_assignment_id', 'inspected_by', 'inspector_condition_id', 'inspection_findings', 'unserviceable_reason', 'inspection_date', 'appraised_value', 'recommended_action', 'disposal_case_id'] as $key) $row[$key] = $previous[$key] ?? null;
                    }
                    $rows[] = $row;
                }
                if (trim($data['fields']['accountable_officer'] ?? '') === '') {
                    $review = app(\App\Services\SharedReportReview::class);
                    $suggestion = $review->suggestion($rows, $review->holders(array_column($rows, 'asset_id'), true));
                    if ($suggestion['state'] === 'single') $data['fields']['accountable_officer'] = $suggestion['name'];
                }
                if ($action === 'submit' || $archiving) foreach (['fund_cluster', 'accountable_officer'] as $key) abort_if(trim($data['fields'][$key] ?? '') === '', 422, 'Complete the fund cluster and accountable officer before submission.');
                $separationMetadata = array_intersect_key($snapshot ?? [], array_flip(['automatic_group', 'excluded_rows', 'outcome_separation']));
                $reviewMetadata = array_intersect_key($snapshot ?? [], array_flip(['custodian_review']));
                $preparedBy = $snapshot['prepared_by'] ?? app(\App\Services\UnserviceableReportIndex::class)->preparer((int) ($report->created_by ?? $user));
                $snapshot = ['report_number' => $report->report_number ?? 'UPR-'.now()->format('Ymd').'-'.Str::upper(Str::random(8)), 'form_type' => $data['form_type'], 'as_at' => $data['as_at'], 'fields' => $data['fields'], 'rows' => $rows, 'stage' => 'candidate', 'prepared_by' => $preparedBy];
                $snapshot = [...$snapshot, ...$reviewMetadata];
                if ($separated) $snapshot = [...$snapshot, ...$separationMetadata];
                if ($automaticGroup) $snapshot['automatic_group'] = array_diff_key($automaticGroup, ['rows' => true]);
                if ($archiving) {
                    $snapshot['stage'] = 'disposed';
                    $snapshot['historical_disposal'] = ['recorded_by' => $user, 'recorded_at' => now()->toIso8601String(), 'actual_disposal' => true];
                }
                $snapshot['batch'] = app(\App\Services\DisposalReportBatch::class)->capture($request, $snapshot['rows'], $data['fields'], $data['form_type'], $action === 'submit' || $archiving, $user);
                $snapshot['inventory_sessions'] = app(\App\Services\UnserviceableReportIndex::class)->captureSessions($snapshot);
                $status = $archiving ? 'completed' : ($action === 'submit' ? 'submitted' : 'draft');
            } elseif ($action === 'review') {
                abort_unless($report && $role === 'property custodian' && in_array($status, ['submitted', 'inspected'], true), 403);
                $snapshot = app(\App\Services\SharedReportReview::class)->apply($request, $snapshot, $user, $action);
            } elseif ($action === 'accept') {
                abort_unless($report && $role === 'property custodian' && $this->roleCan($request, 'inspection.assign') && $status === 'submitted', 403);
                $data = $request->validate(['inspector_id' => 'required|integer', 'scheduled_date' => 'nullable|date_format:Y-m-d|after_or_equal:today', 'instructions' => 'required|string|max:2000', 'reuse_existing' => 'sometimes|boolean']);
                $snapshot = app(\App\Services\SharedReportReview::class)->apply($request, $snapshot, $user, $action);
                $snapshot = app(\App\Services\ReportInspectionWorkflow::class)->accept($report->id, $snapshot, $data, $user);
                $status = collect($snapshot['rows'])->every(fn ($row) => isset($row['inspected_by'])) ? 'inspected' : 'inspection';
                if ($status === 'inspected') $snapshot['fields']['inspector'] = app(\App\Services\ReportInspectionWorkflow::class)->inspectorNames($snapshot['rows']);
            } elseif ($action === 'inspect') {
                abort(409, 'Complete the assigned physical inspection. Findings are now added to the report automatically.');
            } elseif ($action === 'return') {
                abort_unless($report && ($role === 'property custodian' && in_array($status, ['submitted', 'inspection', 'inspected', 'finalized'], true)), 403);
                $assetIds = array_column($snapshot['rows'], 'asset_id');
                DB::table('asset')->whereIn('asset_id', $assetIds)->orderBy('asset_id')->lockForUpdate()->get();
                abort_if(DB::table('disposal')->whereIn('asset_id', $assetIds)->exists()
                    || DB::table('asset')->whereIn('asset_id', $assetIds)->where('status_id', 7)->exists(), 409,
                    'Actual disposal has already been recorded for a report item. Preserve this report and review the remaining records separately.');
                $snapshot['return_reason'] = $request->validate(['reason' => 'required|string|max:2000'])['reason'];
                foreach ($snapshot['rows'] as $row) {
                    if (!isset($row['inspection_assignment_id'])) continue;
                    DB::table('inspection_assignment')->where('inspection_assignment_id', $row['inspection_assignment_id'])->whereIn('status', \App\Services\ReportInspectionWorkflow::ACTIVE)->update(['status' => 'Cancelled', 'updated_at' => now()]);
                }
                $status = 'returned';
            } elseif ($action === 'separate_outcomes') {
                abort_unless($report && $role === 'property custodian' && $status === 'inspected', 403);
                $data = $request->validate(['reason' => 'nullable|string|max:2000']);
                $reason = trim($data['reason'] ?? '') ?: 'Separated confirmed inspection outcomes.';
                $snapshot = app(\App\Services\SharedUnserviceableWorkflow::class)->separateOutcomes($report, $snapshot, $user, $reason);
                $status = $snapshot['rows'] === [] ? 'closed' : 'inspected';
            } elseif ($action === 'close') {
                abort_unless($report && $role === 'property custodian' && $status === 'inspected', 403);
                $snapshot['closure_reason'] = $request->validate(['reason' => 'required|string|max:2000'])['reason'];
                foreach ($snapshot['rows'] as $row) {
                    DB::table('asset')->where('asset_id', $row['asset_id'])->lockForUpdate()->first();
                    abort_unless(app(\App\Services\ReportInspectionWorkflow::class)->inspectionIsCurrent($row, $report->id), 409, 'An inspection changed. Return the report for correction.');
                    abort_unless(in_array((int) $row['inspector_condition_id'], [1, 2, 3, 4], true), 422, 'Unserviceable items still require disposal review.');
                }
                $snapshot['closed_by'] = $user;
                $snapshot['closed_at'] = now()->toIso8601String();
                $status = 'closed';
            } elseif ($action === 'finalize') {
                abort_unless($report && $role === 'property custodian' && $status === 'inspected', 403);
                $snapshot = app(\App\Services\SharedReportReview::class)->apply($request, $snapshot, $user, $action);
                foreach ($snapshot['rows'] as $row) {
                    DB::table('asset')->where('asset_id', $row['asset_id'])->lockForUpdate()->first();
                    abort_unless(app(\App\Services\ReportInspectionWorkflow::class)->observationIsCurrent($row, true), 409, 'Physical verification changed. Return this report for correction.');
                    DB::table('inspection_assignment')->where('inspection_assignment_id', $row['inspection_assignment_id'] ?? 0)->lockForUpdate()->first();
                    abort_unless(app(\App\Services\ReportInspectionWorkflow::class)->inspectionIsCurrent($row, (int) $report->id, true), 409, 'An inspection changed. Return this report for correction.');
                    abort_unless(($row['inspector_condition_id'] ?? 0) >= 5, 422, 'Return this report for correction: only confirmed unserviceable assets belong in the final report.');
                    abort_unless((int) DB::table('asset')->where('asset_id', $row['asset_id'])->value('condition_rate_id') >= 5, 409, 'An asset condition changed. Return for correction.');
                }
                $fields = $request->validate([
                    'signatories' => 'present|array:approved_by,approver_designation,inspector,witness', 'signatories.*' => 'nullable|string|max:255',
                    'final_header' => 'sometimes|array:entity,station,designation',
                    'final_header.entity' => 'required_with:final_header|string|max:255',
                    'final_header.station' => 'required_with:final_header|string|max:255',
                    'final_header.designation' => 'required_with:final_header|string|max:255',
                ]);
                unset($fields['final_header']['station']);
                $snapshot['fields'] = [...$snapshot['fields'], ...$fields['signatories'], ...($fields['final_header'] ?? [])];
                if (isset($snapshot['batch'])) {
                    $snapshot['batch'] = app(\App\Services\DisposalReportBatch::class)->capture($request, $snapshot['rows'], $snapshot['fields'], $snapshot['form_type'], true, $user);
                }
                foreach (['entity', 'station', 'designation'] as $key) {
                    abort_if(trim($snapshot['fields'][$key] ?? '') === '', 422, 'Complete the final report entity, station, and accountable officer designation before finalizing.');
                }
                $status = 'finalized';
            } else {
                abort_unless($report && $role === 'property custodian' && $status === 'finalized', 403);
                foreach ($snapshot['rows'] as &$row) {
                    DB::table('asset')->where('asset_id', $row['asset_id'])->lockForUpdate()->first();
                    $disposal = DB::table('disposal as d')->leftJoin('disposal_type as dt', 'dt.disposal_type_id', '=', 'd.disposal_type_id')->where('d.asset_id', $row['asset_id'])->orderByDesc('d.disposal_id')->first();
                    abort_unless($disposal && $disposal->date_disposed && substr($disposal->date_disposed, 0, 10) <= now()->toDateString() && (int) DB::table('asset')->where('asset_id', $row['asset_id'])->value('status_id') === 7, 422, 'Record actual disposal for every item before completing this report.');
                    $row = [...$row, 'other_disposal_details' => $disposal->method_details ?? null, 'date_disposed' => $disposal->date_disposed, 'mode_of_disposal' => $disposal->mode_of_disposal, 'reference_number' => $disposal->reference_number, 'disposal_id' => $disposal->disposal_id, 'or_number' => $disposal->or_number ?? null, 'sale_amount' => $disposal->sale_amount ?? null];
                }
                unset($row);
                $snapshot['stage'] = 'disposed';
                $snapshot['as_at'] = now()->toDateString();
                $status = 'completed';
            }
            $version = ($report->version ?? 0) + 1;
            $snapshot['status'] = $status;
            $snapshot['version'] = $version;
            $json = json_encode($snapshot, JSON_THROW_ON_ERROR);
            $payload = ['status' => $status, 'version' => $version, 'snapshot' => $json, 'updated_at' => now()];
            if ($report) { $id = $report->id; DB::table('unserviceable_reports')->where('id', $id)->update($payload); }
            else $id = DB::table('unserviceable_reports')->insertGetId([...$payload, 'report_number' => $snapshot['report_number'], 'created_by' => $user, 'created_at' => now()]);
            DB::table('unserviceable_report_versions')->insert(['report_id' => $id, 'version' => $version, 'actor_id' => $user, 'action' => $action, 'snapshot' => $json, 'created_at' => now()]);
            $workflow = app(\App\Services\SharedUnserviceableWorkflow::class)->readiness($snapshot, (int) $id, $role);
            $workflow['can_edit_draft'] = in_array($status, ['draft', 'returned'], true) && (int) ($report->created_by ?? $user) === $user
                && ($role === 'clerk inventory' || ($role === 'property custodian' && $this->roleCan($request, 'accountability.manage')));
            return response()->json(['id' => $id, ...$snapshot, 'workflow' => $workflow], $report ? 200 : 201);
        });
    }
}
