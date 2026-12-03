<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class SharedUnserviceableWorkflow
{
    /** Display metadata only: never persist live readiness inside report snapshots. */
    public function readiness(array $snapshot, int $reportId, string $role, bool $historical = false): array
    {
        $rows = collect($snapshot['rows'] ?? []);
        $inspected = $rows->filter(fn ($row) => isset($row['inspected_by']))->count();
        $unserviceable = $rows->filter(fn ($row) => isset($row['inspected_by']) && (int) ($row['inspector_condition_id'] ?? 0) >= 5)->count();
        $repairable = $rows->filter(fn ($row) => isset($row['inspected_by']) && (int) ($row['inspector_condition_id'] ?? 0) === 4)->count();
        $serviceable = $rows->filter(fn ($row) => isset($row['inspected_by']) && in_array((int) ($row['inspector_condition_id'] ?? 0), [1, 2, 3], true))->count();
        $finalize = [];
        $complete = [];
        $current = true;
        $status = $snapshot['status'] ?? 'draft';
        if ($historical) {
            $finalize[] = $complete[] = 'This historical version is read-only. Open the latest version to continue.';
        }
        if ($role !== 'property custodian') {
            $finalize[] = $complete[] = 'The Property Custodian completes this step.';
        }
        if ($status !== 'inspected') $finalize[] = 'Complete the assigned inspections before locking the report.';
        if ($status !== 'finalized') $complete[] = 'Lock the inspection report before completing the disposal report.';
        if ($rows->isEmpty()) {
            $finalize[] = 'No confirmed unserviceable items remain in this report.';
            $complete[] = 'No disposal items remain in this report.';
        }
        if ($inspected !== $rows->count()) $finalize[] = 'Inspection findings are required for every retained item.';
        if ($repairable + $serviceable > 0) $finalize[] = 'Separate repairable and serviceable outcomes before locking the disposal report.';
        if ($unserviceable + $repairable + $serviceable !== $inspected) $finalize[] = 'A confirmed condition is required for every inspected item.';
        $inspectionWorkflow = app(ReportInspectionWorkflow::class);
        $disposed = 0;
        $hasActualDisposal = false;
        foreach ($rows as $row) {
            $label = $row['property_number'] ?? ('Asset #'.$row['asset_id']);
            if ($status === 'inspected' && !$inspectionWorkflow->inspectionIsCurrent($row, $reportId)) {
                $current = false;
                $finalize[] = $label.': the observation or inspection changed. Return the report for correction.';
            }
            $asset = DB::table('asset')->where('asset_id', $row['asset_id'])->first();
            if ($status === 'inspected' && (int) ($row['inspector_condition_id'] ?? 0) >= 5 && (int) ($asset->condition_rate_id ?? 0) < 5) {
                $finalize[] = $label.': the current asset condition is no longer unserviceable.';
            }
            $disposal = DB::table('disposal')->where('asset_id', $row['asset_id'])->orderByDesc('disposal_id')->first();
            if ($disposal || (int) ($asset->status_id ?? 0) === 7) $hasActualDisposal = true;
            if ($disposal && $disposal->date_disposed && substr($disposal->date_disposed, 0, 10) <= now()->toDateString() && (int) ($asset->status_id ?? 0) === 7) {
                $disposed++;
            } else {
                $complete[] = $label.': actual disposal has not been recorded.';
            }
        }
        return [
            'total' => $rows->count(), 'inspected' => $inspected, 'unserviceable' => $unserviceable,
            'can_return_for_correction' => !$historical && $role === 'property custodian' && !$hasActualDisposal
                && in_array($status, ['submitted', 'inspection', 'inspected', 'finalized'], true),
            'return_for_correction_blockers' => $hasActualDisposal ? ['Actual disposal has already been recorded. Preserve this report and review remaining records separately.'] : [],
            'repairable' => $repairable, 'serviceable' => $serviceable,
            'excluded' => count($snapshot['excluded_rows'] ?? []), 'is_historical' => $historical,
            'can_separate' => !$historical && $role === 'property custodian' && $status === 'inspected'
                && $current && $inspected === $rows->count() && $unserviceable + $repairable + $serviceable === $inspected
                && $repairable + $serviceable > 0,
            'can_finalize' => $finalize === [], 'finalize_blockers' => array_values(array_unique($finalize)),
            'disposed' => $disposed, 'can_complete' => $complete === [],
            'complete_blockers' => array_values(array_unique($complete)),
        ];
    }

    /** The caller holds the report lock; separation changes documentation, never custody. */
    public function separateOutcomes(object $report, array $snapshot, int $actor, string $reason): array
    {
        $rows = $snapshot['rows'];
        DB::table('asset')->whereIn('asset_id', array_column($rows, 'asset_id'))->orderBy('asset_id')->lockForUpdate()->get();
        $inspectionWorkflow = app(ReportInspectionWorkflow::class);
        $retained = [];
        $excluded = $snapshot['excluded_rows'] ?? [];
        foreach ($rows as $row) {
            DB::table('inspection_assignment')->where('inspection_assignment_id', $row['inspection_assignment_id'] ?? 0)->lockForUpdate()->first();
            abort_unless($inspectionWorkflow->inspectionIsCurrent($row, (int) $report->id), 409,
                'An observation or inspection changed. Return the report for correction before separating outcomes.');
            $condition = (int) ($row['inspector_condition_id'] ?? 0);
            abort_unless(in_array($condition, [1, 2, 3, 4, 5], true), 422, 'A confirmed inspection outcome is required for every item.');
            if ($condition >= 5) {
                $retained[] = $row;
            } else {
                $excluded[] = [...$row, 'outcome' => $condition === 4 ? 'repair_assessment' : 'serviceable'];
            }
        }
        abort_unless(count($excluded) > count($snapshot['excluded_rows'] ?? []), 409, 'There are no repairable or serviceable outcomes to separate.');
        $snapshot['rows'] = $retained;
        $snapshot['excluded_rows'] = $excluded;
        $snapshot['outcome_separation'] = ['separated_by' => $actor, 'separated_at' => now()->toIso8601String(), 'reason' => $reason];
        // Keep the original automatic grouping as evidence; subsequent corrections
        // retain this explicit subset instead of reintroducing excluded observations.
        if ($retained === []) {
            $snapshot['closed_by'] = $actor;
            $snapshot['closed_at'] = now()->toIso8601String();
            $snapshot['closure_reason'] = $reason;
        }
        return $snapshot;
    }
}
