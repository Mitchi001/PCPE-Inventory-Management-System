<?php
namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReportInspectionWorkflow
{
    public function notify(int $user, string $title, string $message): void
    {
        if (Schema::hasTable('notification')) DB::table('notification')->insert(['user_id' => $user, 'title' => $title, 'message' => $message, 'is_read' => 0, 'created_at' => now(), 'updated_at' => now()]);
    }

    public const ACTIVE = ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'];

    private function isPhysicalSource(array $row): bool
    {
        return ($row['source_type'] ?? 'inventory_count') === PhysicalVerification::TABLE;
    }

    private function isLegacySource(array $row): bool
    {
        return ($row['source_context'] ?? '') === 'legacy_inspection';
    }

    public function observationIsCurrent(array $row, bool $lock = false): bool
    {
        if ($this->isLegacySource($row)) return app(LegacyReportCandidates::class)->assessment($row, $lock) !== null;
        if ($this->isPhysicalSource($row)) {
            if (!Schema::hasTable(PhysicalVerification::TABLE)) return false;
            $query = DB::table(PhysicalVerification::TABLE)->where('asset_id', $row['asset_id'])->orderByDesc('verification_id');
            if ($lock) $query->lockForUpdate();
            $finding = $query->first();
            if (!$finding || (int) $finding->verification_id !== (int) $row['source_id']
                || (int) $finding->verification_id !== (int) ($row['physical_verification_id'] ?? 0)
                || (int) $finding->inventory_count_session_id !== (int) ($row['inventory_count_session_id'] ?? 0)
                || $finding->result !== 'found' || !in_array((int) $finding->observed_condition_rate_id, [4, 5], true)
                || (int) $finding->observed_condition_rate_id !== (int) ($row['clerk_condition_id'] ?? 0)) return false;
            if (!empty($row['scan_source_id']) && !DB::table('inventory_count')->where('inventory_count_id', $row['scan_source_id'])
                ->where('asset_id', $row['asset_id'])->where('inventory_count_session_id', $finding->inventory_count_session_id)->exists()) return false;
            // A QR scan supplements this committee finding. Only newer evidence
            // from a different inventory can supersede the confirmed decision.
            $timestamps = array_values(array_filter(['scanned_at', 'scan_datetime', 'created_at'], fn ($column) => Schema::hasColumn('inventory_count', $column)));
            if ($timestamps && Schema::hasColumn('inventory_count', 'inventory_count_session_id')) {
                $expression = count($timestamps) === 1 ? $timestamps[0] : 'COALESCE('.implode(', ', $timestamps).')';
                $scans = DB::table('inventory_count')->where('asset_id', $row['asset_id'])
                    ->where('inventory_count_session_id', '<>', $finding->inventory_count_session_id)
                    ->selectRaw($expression.' AS observed_at')->orderByRaw($expression.' DESC');
                if ($lock) $scans->lockForUpdate();
                $latestScan = $scans->first();
                if ($latestScan && $latestScan->observed_at && $finding->recorded_at
                    && CarbonImmutable::parse($latestScan->observed_at)->greaterThan(CarbonImmutable::parse($finding->recorded_at))) return false;
            }
            return true;
        }
        if (!Schema::hasTable(PhysicalVerification::TABLE) || !Schema::hasColumn('inventory_count', 'inventory_count_session_id')) return true;
        $sessionId = DB::table('inventory_count')->where('inventory_count_id', $row['source_id'])->value('inventory_count_session_id');
        $latest = DB::table(PhysicalVerification::TABLE)->where('inventory_count_session_id', $sessionId)
            ->where('asset_id', $row['asset_id'])->orderByDesc('verification_id')->value('verification_id');
        return (int) ($row['physical_verification_id'] ?? 0) === (int) $latest;
    }

    // A correction may retain only an inspection that still describes this asset/source.
    public function inspectionIsCurrent(array $row, int $reportId, bool $lock = false): bool
    {
        if (empty($row['inspected_by']) || empty($row['inspection_assignment_id'])) return false;
        if (!$this->observationIsCurrent($row, $lock)) return false;
        if (!DB::table('report_inspection_assignment')->where('report_id', $reportId)->where('inspection_assignment_id', $row['inspection_assignment_id'])->exists()) return false;
        if ($this->isLegacySource($row)) {
            $assessment = app(LegacyReportCandidates::class)->assessment($row, $lock);
            return $assessment && (int) $assessment->inspection_assignment_id === (int) $row['inspection_assignment_id']
                && (int) $assessment->inspector_user_id === (int) $row['inspected_by']
                && (int) $assessment->observed_condition_rate_id === (int) ($row['inspector_condition_id'] ?? 0);
        }
        if ($this->isPhysicalSource($row)) {
            $assignments = DB::table('inspection_assignment')->where('asset_id', $row['asset_id'])
                ->where('inspection_assignment_id', '>=', $row['inspection_assignment_id'])->orderBy('inspection_assignment_id');
            if ($lock) $assignments->lockForUpdate();
            $history = $assignments->get();
            $original = $history->firstWhere('inspection_assignment_id', $row['inspection_assignment_id']);
            if (!$original || $original->status !== 'Completed' || $original->inventory_count_id !== null
                || (int) $original->assigned_to_user_id !== (int) $row['inspected_by']) return false;
            foreach ($history as $assignment) {
                if ((int) $assignment->inspection_assignment_id === (int) $original->inspection_assignment_id) continue;
                if (!$this->custodyReturnPreservesAssessment($assignment, $row, $lock)) return false;
            }
        } else {
            $assignments = DB::table('inspection_assignment')->where('asset_id', $row['asset_id'])->orderByDesc('inspection_assignment_id');
            if ($lock) $assignments->lockForUpdate();
            $latest = $assignments->first();
            if (!$latest || $latest->status !== 'Completed' || (int) $latest->inspection_assignment_id !== (int) $row['inspection_assignment_id']) return false;
            if ((int) $latest->inventory_count_id !== (int) $row['source_id']) return false;
            if (DB::table('inventory_count')->where('asset_id', $row['asset_id'])->where('inventory_count_id', '>', $row['source_id'])->exists()) return false;
        }
        $asset = DB::table('asset')->where('asset_id', $row['asset_id']);
        if ($lock) $asset->lockForUpdate();
        return (int) $asset->value('condition_rate_id') === (int) ($row['inspector_condition_id'] ?? 0);
    }

    public function custodyReturnPreservesAssessment(object $assignment, array $row, bool $lock): bool
    {
        if ($assignment->status !== 'Completed' || strtolower(trim($assignment->inspection_scope ?? '')) !== 'return') return false;
        foreach (['asset_return' => ['asset_id', 'inspection_assignment_id', 'status', 'received_at'],
            'inspection_record' => ['inspection_id', 'asset_id', 'inspection_assignment_id', 'inspector_user_id', 'observed_condition_rate_id', 'identity_verified', 'location_verified', 'condition_verified']] as $table => $columns) {
            if (!Schema::hasTable($table)) return false;
            foreach ($columns as $column) if (!Schema::hasColumn($table, $column)) return false;
        }
        $returns = DB::table('asset_return')->where('inspection_assignment_id', $assignment->inspection_assignment_id)
            ->where('asset_id', $row['asset_id'])->where('status', 'completed')->whereNotNull('received_at')->where('received_at', '<>', '');
        $inspections = DB::table('inspection_record')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->orderByDesc('inspection_id');
        if ($lock) { $returns->lockForUpdate(); $inspections->lockForUpdate(); }
        $received = $returns->first();
        $inspection = $inspections->first();
        return $received && $inspection && (int) $inspection->asset_id === (int) $row['asset_id']
            && (int) $inspection->inspector_user_id === (int) $assignment->assigned_to_user_id
            && $inspection->identity_verified && $inspection->location_verified && $inspection->condition_verified
            && (int) $inspection->observed_condition_rate_id === (int) ($row['inspector_condition_id'] ?? 0);
    }

    public function inspectorNames(array $rows): string
    {
        return DB::table('user')->whereIn('user_id', array_unique(array_column($rows, 'inspected_by')))->get()->map(fn ($u) => trim(($u->first_name ?? '').' '.($u->last_name ?? '')))->filter()->implode(', ');
    }

    public function accept(int $reportId, array $snapshot, array $data, int $actor): array
    {
        $scheduledDate = $data['scheduled_date'] ?? null;
        abort_unless(Schema::hasTable('report_inspection_assignment'), 503, 'Install the report inspection migration.');
        $inspector = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->where('u.user_id', $data['inspector_id'])->whereRaw('LOWER(t.role) = ?', ['inspector'])->first();
        $legacyReuse = !empty($data['reuse_existing']) && collect($snapshot['rows'])->isNotEmpty()
            && collect($snapshot['rows'])->every(fn ($row) => $this->isLegacySource($row) && (int) ($row['existing_inspector_id'] ?? 0) === (int) $data['inspector_id']);
        abort_unless($inspector && ((int) $inspector->status_id === 16 || $legacyReuse), 422, 'Select an active inspector. An inactive original inspector can only be retained for a verified completed assessment.');
        $assets = DB::table('asset')->whereIn('asset_id', array_column($snapshot['rows'], 'asset_id'))->orderBy('asset_id')->lockForUpdate()->get()->keyBy('asset_id');
        foreach ($snapshot['rows'] as &$row) {
            abort_unless($this->observationIsCurrent($row, true), 409, 'Physical verification changed. Return the report for correction.');
            $asset = $assets->get($row['asset_id']);
            if ($this->isLegacySource($row)) {
                abort_unless($asset && in_array((int) $asset->status_id, [4, 5], true), 409, 'This asset is no longer awaiting disposal review.');
                $assessment = app(LegacyReportCandidates::class)->assessment($row, true);
                abort_unless($assessment && !empty($data['reuse_existing']) && (int) $assessment->inspector_user_id === (int) $data['inspector_id'],
                    409, 'Use the original inspector and allow reuse of the verified completed assessment. A changed assessment requires a new source inspection.');
                $link = DB::table('report_inspection_assignment')->where('inspection_assignment_id', $assessment->inspection_assignment_id)->first();
                abort_if($link && (int) $link->report_id !== $reportId, 409, 'This inspection is already linked to another report.');
                if (!$link) DB::table('report_inspection_assignment')->insert(['report_id' => $reportId, 'inspection_assignment_id' => $assessment->inspection_assignment_id]);
                $row = app(LegacyReportCandidates::class)->assessedRow($row, $assessment);
                continue;
            }
            abort_unless($asset && !in_array((int) $asset->status_id, [5, 6, 7], true), 409, 'An asset is no longer available for inspection. Return the report for correction.');
            $physical = $this->isPhysicalSource($row);
            if ($physical) {
                $this->assertNoUnrelatedDisposalCase($row);
            } else {
                $count = DB::table('inventory_count')->where('inventory_count_id', $row['source_id'])->first();
                abort_unless($count && (int) $count->asset_id === (int) $row['asset_id'], 409, 'The inventory item no longer matches this report.');
                abort_if(DB::table('inventory_count')->where('asset_id', $row['asset_id'])->where('inventory_count_id', '>', $row['source_id'])->exists(), 409, 'A newer inventory observation exists. Return the report for correction.');
            }
            if ($this->inspectionIsCurrent($row, $reportId, true)) continue;
            foreach (['inspected_by', 'inspector_condition_id', 'inspection_findings', 'unserviceable_reason', 'inspection_date', 'appraised_value', 'recommended_action', 'inspection_assignment_id'] as $key) unset($row[$key]);
            $existing = DB::table('inspection_assignment')->where('asset_id', $row['asset_id'])->whereIn('status', self::ACTIVE)->first();
            if ($existing) {
                abort_if($physical, 409, 'This asset already has an active inspection. Complete or resolve it before accepting this committee finding.');
                abort_unless(!empty($data['reuse_existing']) && (int) $existing->inventory_count_id === (int) $row['source_id'] && (int) $existing->assigned_to_user_id === (int) $data['inspector_id'], 409, 'Asset '.$row['asset_id'].' already has active inspection #'.$existing->inspection_assignment_id.'. Select the same inspector and allow reuse, or resolve that assignment first.');
                abort_if(DB::table('report_inspection_assignment')->where('inspection_assignment_id', $existing->inspection_assignment_id)->exists(), 409, 'This inspection is already linked to an accepted report.');
                $assignmentId = $existing->inspection_assignment_id;
            } else {
                $assignmentId = DB::table('inspection_assignment')->insertGetId([
                    'asset_id' => $row['asset_id'], 'inventory_count_id' => $physical ? null : $row['source_id'], 'assigned_to_user_id' => $data['inspector_id'],
                    'assigned_by_user_id' => $actor, 'assigned_date' => now(),
                    'reason_for_inspection' => substr($snapshot['report_number'].'; '.($scheduledDate ? 'scheduled '.$scheduledDate : 'not scheduled').': '.$data['instructions'], 0, 255),
                    'priority' => 'High', 'status' => 'Assigned', 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            DB::table('report_inspection_assignment')->insert(['report_id' => $reportId, 'inspection_assignment_id' => $assignmentId]);
            $row['inspection_assignment_id'] = $assignmentId;
        }
        unset($row);
        $snapshot['acceptance'] = ['accepted_by' => $actor, 'accepted_at' => now()->toIso8601String(), 'inspector_id' => (int) $data['inspector_id'], 'inspector_name' => trim(($inspector->first_name ?? '').' '.($inspector->last_name ?? '')), 'scheduled_date' => $scheduledDate, 'instructions' => $data['instructions']];
        if (collect($snapshot['rows'])->contains(fn ($row) => !isset($row['inspected_by']))) {
            $this->notify((int) $data['inspector_id'], 'Report Inspection Assigned', $snapshot['report_number'].' was accepted. Complete the assigned inspections.');
        }
        return $snapshot;
    }

    // Acquire before the inspection/asset locks, inside the submission transaction.
    public function lockReport(int $assignmentId): ?object
    {
        if (!Schema::hasTable('report_inspection_assignment')) return null;
        $id = DB::table('report_inspection_assignment')->where('inspection_assignment_id', $assignmentId)->value('report_id');
        if (!$id) return null;
        $report = DB::table('unserviceable_reports')->where('id', $id)->lockForUpdate()->first();
        abort_unless($report && $report->status === 'inspection', 409, 'This report is not awaiting inspection. Ask the custodian to review it.');
        return $report;
    }

    public function sync(object $report, object $assignment, array $data, int $actor): void
    {
        abort_unless($data['identity_verified'] && $data['location_verified'] && $data['condition_verified'], 422, 'Verify identity, location and condition before completing the report inspection.');
        $assignment = DB::table('inspection_assignment')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->lockForUpdate()->first();
        abort_unless($assignment && (int) $assignment->assigned_to_user_id === $actor
            && DB::table('report_inspection_assignment')->where('report_id', $report->id)->where('inspection_assignment_id', $assignment->inspection_assignment_id)->exists(),
            409, 'This completed inspection is no longer linked to the report or assigned inspector.');
        $snapshot = json_decode($report->snapshot, true);
        $matched = false;
        foreach ($snapshot['rows'] as &$row) {
            if ((int) ($row['inspection_assignment_id'] ?? 0) !== (int) $assignment->inspection_assignment_id) continue;
            abort_unless((int) $assignment->asset_id === (int) $row['asset_id'], 409, 'This assignment no longer matches the report asset.');
            abort_unless($this->observationIsCurrent($row, true), 409, 'Physical verification changed. Ask the custodian to return the report for correction.');
            if ($this->isPhysicalSource($row)) {
                abort_unless($assignment->status === 'Completed', 409, 'Complete the assigned inspection before recording this committee finding assessment.');
                abort_unless($assignment->inventory_count_id === null, 409, 'This assignment does not describe the committee finding.');
                $this->applyPhysicalInspection($row, $assignment, $data, $actor);
            }
            $row['inspection_findings'] = trim($data['findings']);
            $row['unserviceable_reason'] = (int) $data['observed_condition_rate_id'] >= 5 ? ($data['unserviceable_reason'] ?? null) : null;
            $row['inspector_condition_id'] = (int) $data['observed_condition_rate_id'];
            $row['inspected_by'] = $actor;
            $row['inspection_date'] = $data['inspection_date'];
            $row['appraised_value'] = $data['appraised_value'] ?? null;
            $row['recommended_action'] = $row['inspector_condition_id'] >= 5 ? 'For disposal review' : ($row['inspector_condition_id'] === 4 ? 'Repair assessment' : 'Return to active use');
            $matched = true;
        }
        unset($row);
        abort_unless($matched, 409, 'This assignment is no longer part of the report.');
        $snapshot['status'] = collect($snapshot['rows'])->every(fn ($r) => isset($r['inspected_by'])) ? 'inspected' : 'inspection';
        if ($snapshot['status'] === 'inspected') $snapshot['fields']['inspector'] = $this->inspectorNames($snapshot['rows']);
        $snapshot['version'] = $report->version + 1;
        if ($snapshot['status'] === 'inspected') $this->notify((int) $snapshot['acceptance']['accepted_by'], 'Report Ready for Review', $snapshot['report_number'].' inspections are complete.');
        $json = json_encode($snapshot, JSON_THROW_ON_ERROR);
        DB::table('unserviceable_reports')->where('id', $report->id)->update(['snapshot' => $json, 'version' => $snapshot['version'], 'status' => $snapshot['status'], 'updated_at' => now()]);
        DB::table('unserviceable_report_versions')->insert(['report_id' => $report->id, 'version' => $snapshot['version'], 'actor_id' => $actor, 'action' => 'inspection_completed', 'snapshot' => $json, 'created_at' => now()]);
    }

    private function assertNoUnrelatedDisposalCase(array $row): ?object
    {
        if (!Schema::hasTable('disposal_case')) return null;
        $cases = DB::table('disposal_case')->where('asset_id', $row['asset_id'])->whereIn('status', ['inspector_reviewed', 'candidate'])->lockForUpdate()->get();
        foreach ($cases as $case) {
            abort_unless($case->source === 'inventory_verification' && (int) $case->source_reference_id === (int) $row['source_id'],
                409, 'Resolve the existing disposal review before inspecting this committee finding.');
        }
        return $cases->first();
    }

    // The caller holds the report, assignment and asset locks in the inspection transaction.
    private function applyPhysicalInspection(array &$row, object $assignment, array $data, int $actor): void
    {
        $asset = DB::table('asset')->where('asset_id', $row['asset_id'])->lockForUpdate()->first();
        abort_unless($asset && !in_array((int) $asset->status_id, [5, 6, 7], true), 409, 'This asset requires custodian review before its condition can change.');
        TransferRequestWorkflow::ensureNoOpenRequest((int) $row['asset_id']);
        $case = $this->assertNoUnrelatedDisposalCase($row);
        $condition = (int) $data['observed_condition_rate_id'];
        if ($condition >= 5) abort_unless(Schema::hasTable('disposal_case'), 503, 'Disposal case storage is not ready.');
        $issued = DB::table('issuance')->where('asset_id', $row['asset_id'])->where('status_id', 2)->lockForUpdate()->first() !== null;
        DB::table('asset')->where('asset_id', $row['asset_id'])->update([
            'condition_rate_id' => $condition, 'status_id' => $issued ? 2 : ($condition >= 4 ? 4 : 1),
        ]);
        if ($condition === 4) app(RepairAssessment::class)->request((int) $row['asset_id'], $actor, 'Committee finding inspection #'.$assignment->inspection_assignment_id.': '.trim($data['findings']));
        if ($condition >= 5) {
            if ($case) DB::table('disposal_case')->where('disposal_case_id', $case->disposal_case_id)->update([
                'recommended_by_user_id' => $actor, 'reason' => trim($data['unserviceable_reason'] ?? '') ?: 'Committee finding inspected as Unserviceable.',
                'inspector_findings' => trim($data['findings']), 'updated_at' => now(),
            ]);
            $row['disposal_case_id'] = $case ? (int) $case->disposal_case_id : DB::table('disposal_case')->insertGetId([
                'asset_id' => $row['asset_id'], 'source' => 'inventory_verification', 'source_reference_id' => $row['source_id'],
                'recommended_by_user_id' => $actor, 'reason' => trim($data['unserviceable_reason'] ?? '') ?: 'Committee finding inspected as Unserviceable.',
                'inspector_findings' => trim($data['findings']), 'status' => 'inspector_reviewed', 'created_at' => now(), 'updated_at' => now(),
            ], 'disposal_case_id');
        } elseif ($case) {
            // A later assessment of the same finding cannot leave an open disposal recommendation.
            DB::table('disposal_case')->where('disposal_case_id', $case->disposal_case_id)->update([
                'status' => 'not_candidate', 'validation_remarks' => 'Inspection reassessed this finding: '.trim($data['findings']), 'updated_at' => now(),
            ]);
            unset($row['disposal_case_id']);
        }
    }
}
