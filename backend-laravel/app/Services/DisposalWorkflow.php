<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DisposalWorkflow
{
    /** Advisory display data; completion still uses the transactional guards below. */
    public function completionReadiness(string $table, int $id): array
    {
        $isCase = $table === 'disposal_case';
        $key = $isCase ? 'disposal_case_id' : 'inventory_count_id';
        $record = DB::table($table)->where($key, $id)->first();
        return $this->readinessForRecord($table, $id, $record, $this->readinessContext([(int) ($record->asset_id ?? 0)]));
    }

    /** Batch reads keep the disposal queue from issuing queries for every displayed row. */
    public function completionReadinessForRecords(array $rows): array
    {
        $context = $this->readinessContext(array_unique(array_map(fn ($row) => (int) $row->asset_id, $rows)));
        $result = [];
        foreach ($rows as $row) {
            $isCase = $row->source_type === 'disposal_case';
            $id = (int) ($isCase ? $row->disposal_case_id : $row->inventory_count_id);
            $record = $isCase ? $context['cases']->get($id) : (object) ['asset_id' => $row->asset_id, 'disposal_verification_status' => $row->disposal_verification_status];
            $result[$row->record_key] = $this->readinessForRecord($row->source_type, $id, $record, $context);
        }
        return $result;
    }

    private function readinessContext(array $assetIds): array
    {
        $assets = DB::table('asset')->whereIn('asset_id', $assetIds)->get()->keyBy('asset_id');
        $disposed = Schema::hasTable('disposal') ? DB::table('disposal')->whereIn('asset_id', $assetIds)->pluck('asset_id')->flip()->all() : [];
        $issued = Schema::hasTable('issuance') ? DB::table('issuance')->whereIn('asset_id', $assetIds)->where('status_id', 2)->pluck('asset_id')->flip()->all() : [];
        $inspection = Schema::hasTable('inspection_assignment') ? DB::table('inspection_assignment')->whereIn('asset_id', $assetIds)->whereIn('status', ReportInspectionWorkflow::ACTIVE)->pluck('asset_id')->flip()->all() : [];
        $transfer = Schema::hasTable('asset_transfer_request') ? DB::table('asset_transfer_request')->whereIn('open_asset_id', $assetIds)->pluck('open_asset_id')->flip()->all() : [];
        $plans = Schema::hasTable('asset_disposal_plan') ? DB::table('asset_disposal_plan')->whereIn('asset_id', $assetIds)->get()->keyBy(fn ($plan) => $plan->source_type.':'.$plan->source_id) : collect();
        $cases = Schema::hasTable('disposal_case') ? DB::table('disposal_case')->whereIn('asset_id', $assetIds)->get()->keyBy('disposal_case_id') : collect();
        $sharedReports = [];
        if (Schema::hasTable('unserviceable_reports')) {
            foreach (DB::table('unserviceable_reports')->get() as $report) {
                foreach (json_decode($report->snapshot, true)['rows'] ?? [] as $row) {
                    if (!in_array((int) ($row['asset_id'] ?? 0), $assetIds, true)) continue;
                    $source = $row['source_type'] ?? '';
                    $sourceId = (int) ($row['source_id'] ?? 0);
                    if ($source === 'inventory_physical_verification') {
                        $source = 'disposal_case';
                        $sourceId = (int) ($row['disposal_case_id'] ?? 0);
                    }
                    if ($sourceId > 0) $sharedReports[$row['asset_id'].':'.$source.':'.$sourceId][] = $report;
                }
            }
        }
        return compact('assets', 'disposed', 'issued', 'inspection', 'transfer', 'plans', 'cases', 'sharedReports');
    }

    private function readinessForRecord(string $table, int $id, ?object $record, array $context): array
    {
        $isCase = $table === 'disposal_case';
        $statusColumn = $isCase ? 'status' : 'disposal_verification_status';
        $blockers = [];
        $add = function (string $code, string $message) use (&$blockers): void {
            $blockers[] = compact('code', 'message');
        };
        if (!$record || ($record->$statusColumn ?? '') !== 'candidate') $add('stage_not_approved', 'Approve the disposal candidate before recording actual disposal.');
        $assetId = (int) ($record->asset_id ?? 0);
        $asset = $context['assets']->get($assetId);
        if (!$asset) {
            $add('missing_asset', 'A registered asset is required.');
        } else {
            if ((int) $asset->status_id === 7 || isset($context['disposed'][$assetId])) {
                $add('already_disposed', 'This asset has already been disposed.');
            } elseif ((int) $asset->status_id !== 5) {
                $add('asset_not_approved', 'The asset must still be approved for disposal.');
            }
            if (isset($context['transfer'][$assetId])) {
                $add('open_transfer', 'Close the open transfer request before recording disposal.');
            }
            if (isset($context['issued'][$assetId])) {
                $add('active_issuance', 'Receive the asset and complete its return inspection before actual disposal.');
            }
            if (isset($context['inspection'][$assetId])) {
                $add('active_inspection', 'Complete the active inspection before actual disposal.');
            }
        }
        $plan = $context['plans']->get($table.':'.$id);
        if (!$plan) {
            $add('missing_plan', 'Record the approved method and linked inspection report first.');
        } else {
            $reports = $context['sharedReports'][$assetId.':'.$table.':'.$id] ?? [];
            $supporting = collect($reports)->first(fn ($report) => $report->status === 'finalized' && $report->report_number === $plan->report_reference
                && (json_decode($report->snapshot, true)['stage'] ?? '') !== 'disposed');
            if (!$supporting) {
                $add('report_not_finalized', 'Link a finalized unserviceable report containing this asset and inspection source before recording actual disposal.');
            } elseif ((int) (json_decode($plan->report_snapshot ?? '{}', true)['version'] ?? 0)
                !== (int) ($supporting->version ?? json_decode($supporting->snapshot, true)['version'] ?? 1)) {
                $add('report_plan_changed', 'The finalized report changed after method approval. Review it and save the linked method again.');
            } elseif (($record->source ?? '') === 'inventory_verification' && $supporting) {
                $plansService = app(AssetDisposalPlan::class);
                $row = collect(json_decode($supporting->snapshot, true)['rows'] ?? [])->first(fn ($row) => $plansService->rowMatchesSource($row, $assetId, $table, $id));
                if (!$row || !$plansService->verificationEvidenceIsCurrent($row, $record, (int) $supporting->id)) {
                    $add('stale_evidence', 'The physical finding or inspection changed. Review the current finding before recording disposal.');
                }
            } elseif ($supporting) {
                $row = collect(json_decode($supporting->snapshot, true)['rows'] ?? [])->first(fn ($row) => app(AssetDisposalPlan::class)->rowMatchesSource($row, $assetId, $table, $id));
                if (($row['source_context'] ?? '') === 'legacy_inspection' && !app(ReportInspectionWorkflow::class)->inspectionIsCurrent($row, (int) $supporting->id)) {
                    $add('stale_evidence', 'The original inspection changed. Review the current inspection before recording disposal.');
                }
            }
        }
        return ['can_complete' => $blockers === [], 'blockers' => $blockers];
    }

    /** Call inside the transaction that writes the decision. */
    public function lockForDecision(string $table, int $id, bool $finalizing = false): object
    {
        $isCase = $table === 'disposal_case';
        $key = $isCase ? 'disposal_case_id' : 'inventory_count_id';
        $statusColumn = $isCase ? 'status' : 'disposal_verification_status';
        $record = DB::table($table)->where($key, $id)->lockForUpdate()->first();
        abort_unless($record, 404, 'Disposal record not found.');
        $allowed = $finalizing ? ['candidate'] : ['inspector_reviewed', 'candidate'];
        abort_unless(in_array($record->$statusColumn, $allowed, true), 409, $finalizing
            ? 'Only approved disposal candidates can be finalized.'
            : 'Only inspector-reviewed or approved candidates can be reviewed. Closed decisions require a new inspection.');
        $asset = DB::table('asset')->where('asset_id', $record->asset_id)->lockForUpdate()->first();
        abort_unless($asset, 422, 'A registered asset is required.');
        if ($isCase && ($record->source ?? '') === 'inventory_verification') {
            $plans = app(AssetDisposalPlan::class);
            $currentEvidence = collect($plans->sharedReports((int) $record->asset_id, 'disposal_case', $id))->contains(function ($report) use ($plans, $record, $id) {
                foreach (json_decode($report->snapshot, true)['rows'] ?? [] as $row) {
                    if ($plans->rowMatchesSource($row, (int) $record->asset_id, 'disposal_case', $id)
                        && $plans->verificationEvidenceIsCurrent($row, $record, (int) $report->id, true)) return true;
                }
                return false;
            });
            abort_unless($currentEvidence, 409, 'The physical finding or inspection changed. Review the current finding before deciding disposal.');
        }
        TransferRequestWorkflow::ensureNoOpenRequest((int) $record->asset_id);
        abort_if((int) $asset->status_id === 7 || (Schema::hasTable('disposal') && DB::table('disposal')->where('asset_id', $record->asset_id)->exists()), 409, 'This asset has already been disposed.');
        if ($finalizing) {
            abort_unless((int) $asset->status_id === 5, 409, 'Asset must still be approved for disposal.');
            abort_if(Schema::hasTable('issuance') && DB::table('issuance')->where('asset_id', $record->asset_id)->where('status_id', 2)->exists(), 409, 'Receive the asset and complete its return inspection before final disposal.');
            abort_if(Schema::hasTable('inspection_assignment') && DB::table('inspection_assignment')->where('asset_id', $record->asset_id)->whereIn('status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'])->exists(), 409, 'Complete the active inspection before final disposal.');
        }
        return $record;
    }
}
