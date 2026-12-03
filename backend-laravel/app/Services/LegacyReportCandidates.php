<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Previously inspected returns and older inventory decisions use the same report lifecycle. */
class LegacyReportCandidates
{
    public function rows(string $stage = 'candidate'): array
    {
        abort_unless(in_array($stage, ['candidate', 'disposed'], true), 422, 'Invalid disposal stage.');
        $rows = [];
        foreach (['inventory_count' => ['inventory_count_id', 'disposal_verification_status'], 'disposal_case' => ['disposal_case_id', 'status']] as $table => [$key, $status]) {
            if (!Schema::hasTable($table)) continue;
            $latest = DB::table($table)->selectRaw("MAX($key)")->whereNotNull('asset_id')->groupBy('asset_id');
            foreach (DB::table($table)->whereIn($key, $latest)->whereIn($status, $stage === 'disposed' ? ['disposed'] : ['inspector_reviewed', 'candidate'])->get() as $source) {
                if ($table === 'disposal_case' && !in_array($source->source ?? '', ['return_inspection', 'maintenance_inspection', 'unserviceable_inspection'], true)) continue;
                // Committee findings remain under their inventory clerk's preparation workflow.
                if ($table === 'inventory_count' && Schema::hasTable(PhysicalVerification::TABLE)
                    && DB::table(PhysicalVerification::TABLE)->where('asset_id', $source->asset_id)->exists()) continue;
                $asset = DB::table('asset as a')->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')
                    ->where('a.asset_id', $source->asset_id)->whereIn('a.status_id', $stage === 'disposed' ? [7] : [4, 5])
                    ->first(['a.asset_id', 'a.property_number', 'a.description', 'a.date_acquired', 'a.asset_value', 'a.fund_source', 'a.condition_rate_id', 'ar.article_name']);
                if (!$asset || (int) $asset->condition_rate_id < 5) continue;
                $row = [...(array) $asset, 'source_type' => $table, 'source_id' => (int) $source->$key,
                    'source_context' => 'legacy_inspection', 'source_label' => $table === 'inventory_count' ? 'Earlier inventory inspection' : match ($source->source) { 'maintenance_inspection' => 'Maintenance inspection', 'unserviceable_inspection' => 'Unserviceable asset inspection', default => 'Return inspection' },
                    'inventory_count_session_id' => $table === 'inventory_count' ? ($source->inventory_count_session_id ?? null) : null,
                    'inventory_session_name' => $table === 'inventory_count' ? 'Earlier inventory inspection' : null,
                    'quantity' => 1, 'form_type' => $asset->asset_value === null ? 'unknown' : ($asset->asset_value >= 50000 ? 'ppe' : 'semi'),
                    'remarks' => $source->validation_remarks ?? $source->disposal_verification_remarks ?? '',
                    'clerk_condition_id' => $source->observed_condition_rate_id ?? $asset->condition_rate_id];
                $assessment = $this->assessment($row);
                if (!$assessment) continue;
                $row = [...$row, 'evidence_inspection_assignment_id' => (int) $assessment->inspection_assignment_id,
                    'evidence_inspection_record_id' => (int) $assessment->inspection_id, 'evidence_fingerprint' => $this->fingerprint($assessment),
                    'existing_inspector_id' => (int) $assessment->inspector_user_id];
                if ($stage === 'disposed') {
                    $disposal = $this->disposal((int) $asset->asset_id);
                    if (!$disposal) continue;
                    $row = [...$row, ...(array) $disposal];
                }
                $rows[$asset->asset_id] = $row;
            }
        }
        return array_values($rows);
    }

    /** Resolve the actual latest completed assessment; client-supplied inspection fields are never evidence. */
    public function assessment(array $row, bool $lock = false): ?object
    {
        if (!Schema::hasTable('inspection_record') || !Schema::hasTable('inspection_assignment')) return null;
        $sourceType = $row['source_type'] ?? '';
        if (!in_array($sourceType, ['inventory_count', 'disposal_case'], true)) return null;
        $key = $sourceType === 'inventory_count' ? 'inventory_count_id' : 'disposal_case_id';
        $sources = DB::table($sourceType)->where('asset_id', $row['asset_id'])->orderByDesc($key);
        if ($lock) $sources->lockForUpdate();
        $source = $sources->first();
        $stage = $sourceType === 'inventory_count' ? ($source->disposal_verification_status ?? '') : ($source->status ?? '');
        if (!$source || (int) $source->$key !== (int) ($row['source_id'] ?? 0) || !in_array($stage, ['inspector_reviewed', 'candidate', 'disposed'], true)) return null;
        if ($sourceType === 'disposal_case' && !in_array($source->source ?? '', ['return_inspection', 'maintenance_inspection', 'unserviceable_inspection'], true)) return null;
        if ($sourceType === 'inventory_count' && Schema::hasTable(PhysicalVerification::TABLE)
            && DB::table(PhysicalVerification::TABLE)->where('asset_id', $row['asset_id'])->exists()) return null;
        $assignments = DB::table('inspection_assignment')->where('asset_id', $row['asset_id'])->orderByDesc('inspection_assignment_id');
        $flagAssessment = $sourceType === 'disposal_case' && ($source->source ?? '') === 'unserviceable_inspection';
        if ($flagAssessment) $assignments->where('inspection_assignment_id', $source->source_reference_id);
        if ($lock) $assignments->lockForUpdate();
        $assignment = $assignments->first();
        if (!$assignment || $assignment->status !== 'Completed') return null;
        if ($sourceType === 'inventory_count' && (int) $assignment->inventory_count_id !== (int) $source->$key) return null;
        if ($sourceType === 'disposal_case' && (int) $assignment->inspection_assignment_id !== (int) ($source->source_reference_id ?? 0)) return null;
        if (!empty($row['evidence_inspection_assignment_id']) && (int) $row['evidence_inspection_assignment_id'] !== (int) $assignment->inspection_assignment_id) return null;
        $records = DB::table('inspection_record')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->orderByDesc('inspection_id');
        if ($lock) $records->lockForUpdate();
        $record = $records->first();
        if (!$record || (int) ($record->asset_id ?? 0) !== (int) $row['asset_id']
            || (int) ($record->inspector_user_id ?? 0) !== (int) $assignment->assigned_to_user_id
            || !$record->identity_verified || !$record->location_verified || !$record->condition_verified
            || (int) $record->observed_condition_rate_id < 5) return null;
        if ($flagAssessment) {
            if (!Schema::hasTable(UnserviceableAssetFlags::TABLE)) return null;
            $flag = DB::table(UnserviceableAssetFlags::TABLE)->where('inspection_assignment_id', $assignment->inspection_assignment_id)->where('disposal_case_id', $source->disposal_case_id)->first();
            if (!$flag) return null;
            try { app(UnserviceableAssetFlags::class)->assertCurrent($flag); }
            catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $error) { if ($error->getStatusCode() === 409) return null; throw $error; }
            $later = DB::table('inspection_assignment')->where('asset_id', $row['asset_id'])->where('inspection_assignment_id', '>', $assignment->inspection_assignment_id)->orderBy('inspection_assignment_id');
            if ($lock) $later->lockForUpdate();
            foreach ($later->get() as $next) {
                if (!app(ReportInspectionWorkflow::class)->custodyReturnPreservesAssessment($next, [...$row, 'inspector_condition_id' => (int) $record->observed_condition_rate_id], $lock)) return null;
            }
        }
        if (!empty($row['evidence_inspection_record_id']) && (int) $row['evidence_inspection_record_id'] !== (int) $record->inspection_id) return null;
        if (isset($row['evidence_fingerprint']) && !hash_equals($row['evidence_fingerprint'], $this->fingerprint($record))) return null;
        $asset = DB::table('asset')->where('asset_id', $row['asset_id']);
        if ($lock) $asset->lockForUpdate();
        if ((int) $asset->value('condition_rate_id') !== (int) $record->observed_condition_rate_id) return null;
        return $record;
    }

    private function fingerprint(object $record): string
    {
        $fields = ['inspection_id', 'asset_id', 'inspection_assignment_id', 'inspector_user_id', 'inspection_date',
            'observed_condition_rate_id', 'identity_verified', 'location_verified', 'condition_verified', 'findings', 'unserviceable_reason', 'appraised_value'];
        // NULL is deliberate for older evidence; retain its existing fingerprint.
        if (isset($record->observed_location_id)) $fields[] = 'observed_location_id';
        return hash('sha256', json_encode(array_map(fn ($field) => isset($record->$field) ? (string) $record->$field : null, $fields), JSON_THROW_ON_ERROR));
    }

    public function assessedRow(array $row, object $assessment): array
    {
        return [...$row, 'inspection_assignment_id' => (int) $assessment->inspection_assignment_id,
            'inspected_by' => (int) $assessment->inspector_user_id, 'inspector_condition_id' => (int) $assessment->observed_condition_rate_id,
            'inspection_findings' => $assessment->findings, 'unserviceable_reason' => $assessment->unserviceable_reason ?? null,
            'inspection_date' => $assessment->inspection_date, 'appraised_value' => $assessment->appraised_value ?? null,
            'recommended_action' => 'For disposal review'];
    }

    public function disposal(int $assetId): ?object
    {
        if (!Schema::hasTable('disposal')) return null;
        return DB::table('disposal as d')->leftJoin('disposal_type as dt', 'dt.disposal_type_id', '=', 'd.disposal_type_id')
            ->where('d.asset_id', $assetId)->whereNotNull('d.date_disposed')->whereDate('d.date_disposed', '<=', now()->toDateString())
            ->orderByDesc('d.disposal_id')->first(['d.disposal_id', 'd.date_disposed', 'dt.mode_of_disposal', 'd.reference_number',
                'd.method_details as other_disposal_details', 'd.or_number', 'd.sale_amount']);
    }
}
