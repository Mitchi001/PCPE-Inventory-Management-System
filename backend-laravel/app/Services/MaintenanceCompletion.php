<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class MaintenanceCompletion
{
    /** Called inside the completion transaction, after permission and evidence validation. */
    public function apply(object $log, array $payload, int $condition, int $actor): void
    {
        abort_unless(strtolower($log->maintenance_status) === 'ongoing', 409, 'Only ongoing maintenance can be completed.');
        $asset = DB::table('asset')->where('asset_id', $log->asset_id)->lockForUpdate()->first();
        abort_unless($asset && !in_array((int) $asset->status_id, [5, 6, 7], true), 409, 'This asset is no longer eligible for maintenance completion.');
        $issued = DB::table('issuance')->where('asset_id', $log->asset_id)->where('status_id', 2)->exists();
        $beyondRepair = $payload['maintenance_status'] === 'beyond_repair';
        abort_unless(!$beyondRepair || $condition === 5, 422, 'Beyond Repair requires an Unserviceable resulting condition.');
        $holds = DB::table('inspection_assignment')->where('asset_id', $log->asset_id)->whereIn('status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'])->exists()
            || DB::table('asset_return')->where('asset_id', $log->asset_id)->whereNotIn('status', ['completed', 'declined', 'cancelled'])->exists()
            || DB::table('disposal_case')->where('asset_id', $log->asset_id)->whereIn('status', ['inspector_reviewed', 'candidate'])->exists();
        $holds = $holds || DB::table('asset_maintenance_log')->where('asset_id', $log->asset_id)->where('maintenance_log_id', '<>', $log->maintenance_log_id)->where('maintenance_status', 'ongoing')->exists();
        $status = $issued ? 2 : ($condition <= 3 && !$holds && in_array((int) $asset->status_id, [1, 4], true) ? 1 : ((int) $asset->status_id === 3 ? 3 : 4));
        DB::table('asset')->where('asset_id', $log->asset_id)->update(['condition_rate_id' => $condition, 'status_id' => $status]);
        DB::table('asset_maintenance_log')->where('maintenance_log_id', $log->maintenance_log_id)->update($payload + [
            'resulting_condition_rate_id' => $condition, 'completed_by_user_id' => $actor, 'completed_at' => now(),
        ]);
        if ($beyondRepair) {
            // Each assessment enters review. Neither issuance nor disposal is finalized here.
            if ($issued) {
                $openReturn = DB::table('asset_return')->where('asset_id', $log->asset_id)->whereNotIn('status', ['completed', 'declined', 'cancelled'])->exists();
                if (!$openReturn) {
                    $requestId = DB::table('asset_maintenance_log')->insertGetId([
                        'asset_id' => $log->asset_id, 'maintenance_date' => now()->toDateString(),
                        'maintenance_type' => 'Disposal Evaluation Request', 'maintenance_status' => 'requested',
                        'requested_by_user_id' => $actor, 'remarks' => 'Beyond Repair assessment from maintenance #'.$log->maintenance_log_id,
                        'created_at' => now(), 'updated_at' => now(),
                    ], 'maintenance_log_id');
                    app(AssetReturnWorkflow::class)->sendForInspection($requestId, $actor);
                }
            } else {
                abort_if(DB::table('inspection_assignment')->where('asset_id', $log->asset_id)->whereIn('status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'])->exists(), 409, 'Complete the existing inspection before submitting this assessment.');
                $inspector = DB::table('user as u')->join('user_type as t', 'u.user_type_id', '=', 't.user_type_id')
                    ->whereRaw('LOWER(t.role) = ?', ['inspector'])->where('u.status_id', 16)->orderBy('u.user_id')->value('u.user_id');
                abort_unless($inspector, 409, 'An active Inspector is required for Beyond Repair review.');
                DB::table('inspection_assignment')->insert([
                    'asset_id' => $log->asset_id, 'inspection_scope' => 'Maintenance',
                    'assigned_to_user_id' => $inspector, 'assigned_by_user_id' => $actor, 'assigned_date' => now(),
                    'reason_for_inspection' => 'Beyond Repair review: maintenance #'.$log->maintenance_log_id,
                    'priority' => 'High', 'status' => 'Assigned', 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }
        WorkflowAudit::record('Maintenance completed', $actor, [
            'maintenance_log_id' => $log->maintenance_log_id, 'asset_id' => $log->asset_id,
            'previous_condition_rate_id' => $asset->condition_rate_id, 'resulting_condition_rate_id' => $condition,
            'outcome' => $payload['maintenance_status'], 'asset_status_id' => $status,
        ]);
    }
}
