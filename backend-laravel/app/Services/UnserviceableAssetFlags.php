<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class UnserviceableAssetFlags
{
    public const TABLE = 'unserviceable_asset_flag';

    public function ready(): void
    {
        abort_unless(Schema::hasTable(self::TABLE), 503, 'Install the unserviceable asset list migration before recording or reviewing flags.');
    }

    public function session(int $sessionId, int $clerk, bool $editing = false): object
    {
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $sessionId)->first();
        abort_unless($session && (int) ($session->assigned_clerk_user_id ?? 0) === $clerk && empty($session->parent_inventory_session_id), 403, 'Select an inventory assigned to you.');
        if ($editing) abort_unless(in_array((int) $session->status_id, [13, 16], true), 409, 'Flags can be recorded while the inventory is ongoing or paused.');
        return $session;
    }

    /** Current observations appear immediately, even before a report exists. */
    public function observations(?int $clerk = null): array
    {
        $clerks = $clerk ? [$clerk] : DB::table('inventory_count_session')->whereNotNull('assigned_clerk_user_id')->distinct()->pluck('assigned_clerk_user_id')->all();
        $rows = [];
        foreach ($clerks as $id) {
            foreach (app(SharedReportCandidates::class)->forClerk((int) $id) as $row) {
                if ((int) ($row['clerk_condition_id'] ?? 0) !== 5) continue;
                $sessionId = (int) ($row['inventory_count_session_id'] ?? 0);
                if (!$sessionId && $row['source_type'] === 'inventory_count') $sessionId = (int) DB::table('inventory_count')->where('inventory_count_id', $row['source_id'])->value('inventory_count_session_id');
                if (!$sessionId) continue;
                $source = $row['source_type'] === PhysicalVerification::TABLE
                    ? DB::table(PhysicalVerification::TABLE)->where('verification_id', $row['source_id'])->first()
                    : DB::table('inventory_count')->where('inventory_count_id', $row['source_id'])->first();
                $rows[$row['asset_id']] = [...$row, 'inventory_count_session_id' => $sessionId, 'flagged_by_user_id' => (int) ($source->recorded_by_user_id ?? $id),
                    'reason' => $row['remarks'] ?: 'Inventory observation: reported unserviceable.',
                    'status' => 'reported', 'flag_id' => null, 'observed_location' => $source->observed_location ?? '',
                    'created_at' => $row['verification_recorded_at'] ?? $source->scanned_at ?? $source->scan_datetime ?? $source->created_at ?? null];
            }
        }
        return array_values($rows);
    }

    public function create(int $assetId, object $session, int $actor, string $location, string $reason, string $source = 'clerk_flag', ?int $sourceId = null): object
    {
        $this->ready();
        $asset = app(PhysicalVerification::class)->assets($session)->where('a.asset_id', $assetId)->lockForUpdate()->first(['a.*']);
        abort_unless($asset && !in_array((int) $asset->status_id, [6, 7], true), 422, 'This asset is outside the selected inventory or is no longer eligible.');
        abort_if(isset($asset->registration_status) && $asset->registration_status !== 'Registered', 422, 'Only registered assets can be flagged.');
        if ($source === 'clerk_flag' && Schema::hasTable(PhysicalVerification::TABLE)) $sourceId = (int) DB::table(PhysicalVerification::TABLE)->where('asset_id', $assetId)->max('verification_id') ?: null;
        $existing = DB::table(self::TABLE)->where('active_asset_id', $assetId)->lockForUpdate()->first();
        if ($existing) {
            $caseStatus = $existing->disposal_case_id ? DB::table('disposal_case')->where('disposal_case_id', $existing->disposal_case_id)->value('status') : null;
            if ($caseStatus === 'not_candidate') DB::table(self::TABLE)->where('flag_id', $existing->flag_id)->update(['status' => 'closed', 'active_asset_id' => null, 'outcome' => 'Disposal declined; referred for repair assessment.', 'updated_at' => now()]);
            else {
                if ($existing->reason !== $reason || $existing->observed_location !== $location || (int) $existing->flagged_by_user_id !== $actor || $existing->source_type !== $source || (int) $existing->source_id !== (int) $sourceId) {
                    $duplicate = DB::table(self::TABLE)->where('parent_flag_id', $existing->flag_id)->where('source_type', $source)->where('reason', $reason)->where('observed_location', $location)->where('flagged_by_user_id', $actor)->exists();
                    if (!$duplicate) DB::table(self::TABLE)->insert([
                        'parent_flag_id' => $existing->flag_id, 'asset_id' => $assetId, 'active_asset_id' => null, 'inventory_count_session_id' => $session->inventory_count_session_id,
                        'flagged_by_user_id' => $actor, 'source_type' => $source, 'source_id' => $sourceId,
                        'observed_location' => $location, 'reason' => $reason, 'status' => 'closed',
                        'outcome' => 'Additional observation attached to active flag #'.$existing->flag_id.'.', 'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
                return $existing;
            }
        }
        $id = DB::table(self::TABLE)->insertGetId([
            'asset_id' => $assetId, 'active_asset_id' => $assetId, 'inventory_count_session_id' => $session->inventory_count_session_id,
            'flagged_by_user_id' => $actor, 'observed_location' => $location, 'reason' => $reason,
            'source_type' => $source, 'source_id' => $sourceId, 'status' => 'reported', 'created_at' => now(), 'updated_at' => now(),
        ], 'flag_id');
        WorkflowAudit::record('Flagged asset as reported unserviceable', $actor, ['flag_id' => $id, 'asset_id' => $assetId, 'session_id' => $session->inventory_count_session_id]);
        $property = $asset->property_number ?? 'Asset #'.$assetId;
        $this->notifyRole('inspector', 'Unserviceable Asset Flagged', $property.' is awaiting inspection. Open Unserviceable Property to start its assessment.');
        $this->notifyCustodians('Unserviceable Asset Reported', $property.' was flagged and is available to inspectors in Unserviceable Property.');
        return DB::table(self::TABLE)->where('flag_id', $id)->first();
    }

    public function assertCurrent(object $flag): void
    {
        if ($flag->source_type === PhysicalVerification::TABLE) {
            $latest = DB::table(PhysicalVerification::TABLE)->where('asset_id', $flag->asset_id)->orderByDesc('verification_id')->first();
            abort_unless($latest && (int) $latest->verification_id === (int) $flag->source_id && $latest->result === 'found' && (int) $latest->observed_condition_rate_id === 5, 409, 'The inventory finding changed. Close this flag and review the latest finding.');
        } elseif ($flag->source_type === 'inventory_count') {
            abort_unless((int) DB::table('inventory_count')->where('asset_id', $flag->asset_id)->max('inventory_count_id') === (int) $flag->source_id, 409, 'A newer inventory observation exists. Review the latest finding.');
        }
        if (Schema::hasTable(PhysicalVerification::TABLE)) {
            $query = DB::table(PhysicalVerification::TABLE)->where('asset_id', $flag->asset_id);
            if ($flag->source_type === 'clerk_flag') $query->where('verification_id', '>', (int) $flag->source_id);
            else $query->where('recorded_at', '>', $flag->created_at);
            $newer = $query->orderByDesc('verification_id')->first();
            abort_if($newer && ($newer->result !== 'found' || (int) $newer->observed_condition_rate_id !== 5), 409, 'A newer committee finding contradicts this flag. Close it and review the current finding.');
        }
    }

    public function reportForAsset(int $assetId): ?object
    {
        if (!Schema::hasTable('unserviceable_reports')) return null;
        foreach (DB::table('unserviceable_reports')->whereNotIn('status', ['closed', 'completed'])->orderByDesc('id')->get() as $report) {
            if (collect(json_decode($report->snapshot, true)['rows'] ?? [])->contains(fn ($row) => (int) ($row['asset_id'] ?? 0) === $assetId && !$this->reportRowIsHistorical($row))) return $report;
        }
        return null;
    }

    public function reportRowIsHistorical(array $row): bool
    {
        if (($row['source_type'] ?? '') !== 'disposal_case' || !Schema::hasTable('disposal_case')) return false;
        return DB::table('disposal_case')->where('disposal_case_id', $row['source_id'] ?? 0)->where('asset_id', $row['asset_id'] ?? 0)
            ->where('source', 'unserviceable_inspection')->whereIn('status', ['not_candidate', 'disposed'])->exists();
    }

    /** The caller locks the asset and flag, serializing competing claims. */
    public function claim(object $flag, int $inspectorId): int
    {
        $this->assertCurrent($flag);
        abort_if($flag->parent_flag_id || (int) $flag->active_asset_id !== (int) $flag->asset_id, 409, 'This flag is no longer active. Refresh the list.');
        $inspector = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->where('u.user_id', $inspectorId)->where('u.status_id', 16)->whereRaw('LOWER(t.role) = ?', ['inspector'])->first();
        abort_unless($inspector, 403, 'Only an active inspector can start this assessment.');
        if ($flag->status === 'inspection' && $flag->inspection_assignment_id) {
            $assignment = DB::table('inspection_assignment')->where('inspection_assignment_id', $flag->inspection_assignment_id)->lockForUpdate()->first();
            if ($assignment && in_array($assignment->status, ReportInspectionWorkflow::ACTIVE, true)) {
                abort_unless((int) $assignment->assigned_to_user_id === $inspectorId, 409, 'Another inspector has already claimed this asset. Refresh the list to see its progress.');
                if ($assignment->status === 'Assigned' || $assignment->status === 'Pending') DB::table('inspection_assignment')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->update([
                    'status' => 'In Progress', 'started_at' => $assignment->started_at ?: now(), 'updated_at' => now(),
                ]);
                return (int) $assignment->inspection_assignment_id;
            }
        }
        $cancelled = $flag->status === 'inspection' && $flag->inspection_assignment_id
            && DB::table('inspection_assignment')->where('inspection_assignment_id', $flag->inspection_assignment_id)->value('status') === 'Cancelled';
        abort_unless($flag->status === 'reported' || $cancelled, 409, 'This flag has already been assessed. Refresh the list.');
        abort_if($this->reportForAsset((int) $flag->asset_id), 409, 'This asset already belongs to an assessment report. Continue its existing assessment from Reports.');
        abort_if(DB::table('inspection_assignment')->where('asset_id', $flag->asset_id)->whereIn('status', ReportInspectionWorkflow::ACTIVE)->exists(), 409, 'This asset already has an active inspection. Continue that inspection instead.');
        abort_if(DB::table('disposal_case')->where('asset_id', $flag->asset_id)->whereIn('status', ['inspector_reviewed', 'candidate'])->exists(), 409, 'This asset already has an open disposal case. Continue its review instead.');
        app(TransferRequestWorkflow::class)->ensureNoOpenRequest((int) $flag->asset_id);
        $id = DB::table('inspection_assignment')->insertGetId([
            'asset_id' => $flag->asset_id, 'assigned_to_user_id' => $inspectorId, 'assigned_by_user_id' => $inspectorId,
            'assigned_date' => now(), 'reason_for_inspection' => mb_substr('Unserviceable asset flag #'.$flag->flag_id.': '.$flag->reason, 0, 255),
            'priority' => 'High', 'status' => 'In Progress', 'inspection_scope' => 'Unserviceable', 'started_at' => now(), 'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table(self::TABLE)->where('flag_id', $flag->flag_id)->update(['status' => 'inspection', 'inspection_assignment_id' => $id, 'reviewed_by_user_id' => $inspectorId, 'updated_at' => now()]);
        WorkflowAudit::record('Claimed and started unserviceable asset inspection', $inspectorId, ['flag_id' => $flag->flag_id, 'inspection_assignment_id' => $id]);
        return $id;
    }

    public function completeInspection(object $assignment, array $data, int $actor): void
    {
        if (strtolower($assignment->inspection_scope ?? '') !== 'unserviceable') return;
        $this->ready();
        $flag = DB::table(self::TABLE)->where('inspection_assignment_id', $assignment->inspection_assignment_id)->lockForUpdate()->first();
        abort_unless($flag && $flag->status === 'inspection' && (int) $flag->asset_id === (int) $assignment->asset_id, 409, 'This unserviceable flag is no longer awaiting inspection.');
        $this->assertCurrent($flag);
        abort_unless($data['identity_verified'] && $data['location_verified'] && $data['condition_verified'], 422, 'Verify asset identity, location, and condition before completing this assessment.');
        app(TransferRequestWorkflow::class)->ensureNoOpenRequest((int) $flag->asset_id);
        $asset = DB::table('asset')->where('asset_id', $flag->asset_id)->lockForUpdate()->first();
        abort_unless($asset && !in_array((int) $asset->status_id, [5, 6, 7], true), 409, 'This asset has changed and requires custodian review.');
        $condition = (int) $data['observed_condition_rate_id'];
        $issued = DB::table('issuance')->where('asset_id', $flag->asset_id)->where('status_id', 2)->exists();
        DB::table('asset')->where('asset_id', $flag->asset_id)->update(['condition_rate_id' => $condition, 'status_id' => $condition >= 4 ? 4 : ($issued ? 2 : 1)]);
        $values = ['status' => 'closed', 'active_asset_id' => null, 'outcome' => $condition === 4 ? 'Repairable; referred for repair assessment.' : 'Serviceable; unserviceable flag closed.', 'updated_at' => now()];
        if ($condition >= 5) {
            abort_if(DB::table('disposal_case')->where('asset_id', $flag->asset_id)->whereIn('status', ['inspector_reviewed', 'candidate'])->exists(), 409, 'An open disposal case already exists. Review that case first.');
            $caseId = DB::table('disposal_case')->insertGetId([
                'asset_id' => $flag->asset_id, 'source' => 'unserviceable_inspection', 'source_reference_id' => $assignment->inspection_assignment_id,
                'recommended_by_user_id' => $actor, 'reason' => $data['unserviceable_reason'], 'inspector_findings' => $data['findings'],
                'status' => 'inspector_reviewed', 'created_at' => now(), 'updated_at' => now(),
            ], 'disposal_case_id');
            $values = ['status' => 'decision', 'disposal_case_id' => $caseId, 'outcome' => 'Inspector confirmed unserviceable. Custodian disposal decision required.', 'updated_at' => now()];
        } elseif ($condition === 4) {
            app(RepairAssessment::class)->request((int) $flag->asset_id, $actor, 'Unserviceable assessment #'.$assignment->inspection_assignment_id.': '.$data['findings']);
        }
        DB::table(self::TABLE)->where('flag_id', $flag->flag_id)->update($values);
        $this->notifyCustodians('Unserviceable Assessment Completed', 'Flag #'.$flag->flag_id.' has inspection findings. Review Unserviceable Property.');
    }

    public function close(object $flag, int $actor, string $reason): void
    {
        abort_unless(in_array($flag->status, ['reported', 'inspection'], true), 409, 'Record the decision through the linked disposal or assessment record.');
        if ($flag->inspection_assignment_id) {
            $assignment = DB::table('inspection_assignment')->where('inspection_assignment_id', $flag->inspection_assignment_id)->lockForUpdate()->first();
            abort_unless($assignment && in_array($assignment->status, ReportInspectionWorkflow::ACTIVE, true), 409, 'This inspection has already changed. Refresh the list.');
            DB::table('inspection_assignment')->where('inspection_assignment_id', $flag->inspection_assignment_id)->update(['status' => 'Cancelled', 'updated_at' => now()]);
        }
        DB::table(self::TABLE)->where('flag_id', $flag->flag_id)->update(['status' => 'closed', 'active_asset_id' => null, 'reviewed_by_user_id' => $actor, 'outcome' => $reason, 'updated_at' => now()]);
        WorkflowAudit::record('Closed unserviceable asset flag', $actor, ['flag_id' => $flag->flag_id, 'reason' => $reason]);
    }

    public function notifyCustodians(string $title, string $message): void
    {
        $this->notifyRole('property custodian', $title, $message);
    }

    private function notifyRole(string $role, string $title, string $message): void
    {
        $this->notify(DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->whereRaw('LOWER(t.role) = ?', [$role])->where('u.status_id', 16)->pluck('u.user_id')->all(), $title, $message);
    }

    private function notify(array $users, string $title, string $message): void
    {
        if (!Schema::hasTable('notification')) return;
        foreach ($users as $id) DB::table('notification')->insert(['user_id' => $id, 'title' => $title, 'message' => $message, 'is_read' => 0, 'created_at' => now(), 'updated_at' => now()]);
    }
}
