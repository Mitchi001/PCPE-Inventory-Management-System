<?php
namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AssetDisposalPlan
{
    public function inventorySourceKeys(): array
    {
        if (!Schema::hasTable('unserviceable_reports')) return [];
        $keys = [];
        foreach (DB::table('unserviceable_reports')->select('snapshot')->get() as $report) {
            foreach (json_decode($report->snapshot, true)['rows'] ?? [] as $row) {
                if (($row['source_type'] ?? '') === 'inventory_count') $keys[$row['asset_id'].':'.$row['source_id']] = true;
            }
        }
        return $keys;
    }

    public function inventoryReports(int $assetId, int $sourceId): array
    {
        return $this->sharedReports($assetId, 'inventory_count', $sourceId);
    }

    /** Map a report evidence row to the existing disposal decision queue. */
    public function rowMatchesSource(array $row, int $assetId, string $source, int $sourceId): bool
    {
        if ((int) ($row['asset_id'] ?? 0) !== $assetId) return false;
        if ($source === 'disposal_case' && ($row['source_type'] ?? '') === 'inventory_physical_verification') {
            return $sourceId > 0 && (int) ($row['disposal_case_id'] ?? 0) === $sourceId;
        }
        return ($row['source_type'] ?? '') === $source && (int) ($row['source_id'] ?? 0) === $sourceId;
    }

    public function sharedReports(int $assetId, string $source, int $sourceId): array
    {
        if (!Schema::hasTable('unserviceable_reports')) return [];
        return DB::table('unserviceable_reports')->get()->filter(function ($report) use ($assetId, $source, $sourceId) {
            foreach (json_decode($report->snapshot, true)['rows'] ?? [] as $row) {
                if ($this->rowMatchesSource($row, $assetId, $source, $sourceId)) return true;
            }
            return false;
        })->all();
    }

    public function reports(int $assetId, string $source, int $sourceId): array
    {
        $results = [];
        $verificationCase = $this->verificationCase($source, $sourceId);
        if (Schema::hasTable('unserviceable_reports')) {
            foreach (DB::table('unserviceable_reports')->where('status', 'finalized')->orderByDesc('id')->get() as $report) {
                $snapshot = json_decode($report->snapshot, true);
                if (($snapshot['stage'] ?? '') === 'disposed') continue;
                foreach ($snapshot['rows'] ?? [] as $row) {
                    if (!$this->rowMatchesSource($row, $assetId, $source, $sourceId)) continue;
                    if ($verificationCase && !$this->verificationEvidenceIsCurrent($row, $verificationCase, (int) $report->id)) continue;
                    if (($row['source_context'] ?? '') === 'legacy_inspection' && !app(ReportInspectionWorkflow::class)->inspectionIsCurrent($row, (int) $report->id)) continue;
                    $results[] = ['key' => 'unserviceable_reports:'.$report->id, 'report_number' => $report->report_number, 'version' => $snapshot['version'] ?? 1, 'snapshot' => $snapshot];
                    break;
                }
            }
        }
        return $results;
    }

    public function save(Request $request, int $assetId, string $source, int $sourceId, int $userId): void
    {
        abort_unless(Schema::hasTable('asset_disposal_plan'), 503, 'Install the disposal plan migration.');
        $data = $request->validate(['approved_method' => 'required|in:Sale,Transfer,Destruction,Others', 'method_details' => 'nullable|string|max:2000', 'report_key' => 'required|string|max:100']);
        if (in_array($data['approved_method'], ['Transfer', 'Others'], true)) abort_if(trim($data['method_details'] ?? '') === '', 422, 'Specify the receiving external entity or other disposal method.');
        $report = collect($this->reports($assetId, $source, $sourceId))->firstWhere('key', $data['report_key']);
        abort_unless($report, 422, 'Select a finalized report containing this asset and inspection source.');
        DB::table('asset_disposal_plan')->updateOrInsert(['source_type' => $source, 'source_id' => $sourceId], [
            'asset_id' => $assetId, 'method' => $data['approved_method'], 'details' => $data['method_details'] ?? '',
            'report_reference' => $report['report_number'], 'report_snapshot' => json_encode($report['snapshot'], JSON_THROW_ON_ERROR),
            'recorded_by' => $userId, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function validateCompletion(string $source, int $sourceId, string $method): object
    {
        $plan = Schema::hasTable('asset_disposal_plan') ? DB::table('asset_disposal_plan')->where('source_type', $source)->where('source_id', $sourceId)->first() : null;
        abort_unless($plan, 422, 'Record the approved method and linked report before completing disposal.');
        $supporting = Schema::hasTable('unserviceable_reports') ? DB::table('unserviceable_reports')->where('status', 'finalized')
            ->where('report_number', $plan->report_reference)->lockForUpdate()->first() : null;
        $snapshot = $supporting ? json_decode($supporting->snapshot, true) : [];
        $row = collect($snapshot['rows'] ?? [])->first(fn ($row) => $this->rowMatchesSource($row, (int) $plan->asset_id, $source, $sourceId));
        abort_unless($supporting && $row && ($snapshot['stage'] ?? '') !== 'disposed', 422, 'Link a finalized unserviceable report containing this asset and inspection source before completing disposal.');
        $approvedSnapshot = json_decode($plan->report_snapshot ?? '{}', true);
        abort_unless((int) ($approvedSnapshot['version'] ?? 0) === (int) ($supporting->version ?? $snapshot['version'] ?? 1), 409,
            'The finalized report changed after method approval. Review the current report and save the linked method again before completing disposal.');
        $verificationCase = $this->verificationCase($source, $sourceId);
        if ($verificationCase) abort_unless($this->verificationEvidenceIsCurrent($row, $verificationCase, (int) $supporting->id, true), 409, 'The physical finding or inspection changed. Review the current finding before completing disposal.');
        if (($row['source_context'] ?? '') === 'legacy_inspection') abort_unless(app(ReportInspectionWorkflow::class)->inspectionIsCurrent($row, (int) $supporting->id, true), 409, 'The original inspection changed. Review the current source before completing disposal.');
        abort_unless($method === $plan->method, 422, 'Actual disposal method must match the recorded approval.');
        return $plan;
    }

    public function verificationCase(string $source, int $sourceId): ?object
    {
        if ($source !== 'disposal_case' || !Schema::hasTable('disposal_case')) return null;
        $case = DB::table('disposal_case')->where('disposal_case_id', $sourceId)->first();
        return ($case->source ?? '') === 'inventory_verification' ? $case : null;
    }

    public function verificationEvidenceIsCurrent(array $row, object $case, int $reportId, bool $lock = false): bool
    {
        if (($case->source ?? '') !== 'inventory_verification'
            || ($row['source_type'] ?? '') !== 'inventory_physical_verification'
            || (int) ($row['disposal_case_id'] ?? 0) !== (int) $case->disposal_case_id
            || (int) ($row['asset_id'] ?? 0) !== (int) $case->asset_id
            || (int) ($row['source_id'] ?? 0) !== (int) ($case->source_reference_id ?? 0)
            || (int) ($row['inspector_condition_id'] ?? 0) < 5) return false;
        return app(ReportInspectionWorkflow::class)->inspectionIsCurrent($row, $reportId, $lock);
    }
}
