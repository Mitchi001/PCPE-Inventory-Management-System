<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class AutomaticDisposalBatches
{
    public function groups(array $rows, int $exceptReport = 0, bool $lock = false): array
    {
        $reports = DB::table('unserviceable_reports');
        if ($lock) $reports->lockForUpdate();
        $claimed = [];
        $finished = [];
        foreach ($reports->get(['id', 'status', 'snapshot']) as $report) {
            $snapshot = json_decode($report->snapshot, true);
            foreach ($snapshot['excluded_rows'] ?? [] as $row) $finished[$this->observationKey($row)] = true;
            if ((int) $report->id === $exceptReport) continue;
            foreach ($snapshot['rows'] ?? [] as $row) {
                if (app(UnserviceableAssetFlags::class)->reportRowIsHistorical($row)) $finished[$this->observationKey($row)] = true;
                elseif (in_array($report->status, ['draft', 'returned', 'submitted', 'inspection', 'inspected', 'finalized'], true)) $claimed[(int) $row['asset_id']] = true;
                else $finished[$this->observationKey($row)] = true;
            }
        }
        // An active issuance records custody, not an automatic appointment as report signatory.
        $review = app(SharedReportReview::class);
        $holders = $review->holders(array_column($rows, 'asset_id'), $lock);
        $groups = [];
        foreach ($rows as $row) {
            if (isset($claimed[(int) $row['asset_id']]) || isset($finished[$this->observationKey($row)])) continue;
            $people = $holders->get($row['asset_id'], collect())->unique('recipient_id')->sortBy('recipient_id');
            $holderKey = $people->pluck('recipient_id')->implode(',');
            $identity = [(int) ($row['inventory_count_session_id'] ?? 0), $row['fund_source'] ?? '', $row['form_type'], $holderKey];
            if (($row['source_context'] ?? '') === 'legacy_inspection') {
                $identity = [...$identity, 'legacy_inspection', $row['source_type'], (int) ($row['existing_inspector_id'] ?? 0)];
            }
            $key = hash('sha256', json_encode($identity));
            $groups[$key] ??= ['key' => $key, 'inventory_session_name' => $row['inventory_session_name'] ?? 'Inventory activity not recorded',
                'source_type' => $row['source_type'] ?? 'inventory_count', 'source_label' => $row['source_label'] ?? $row['inventory_session_name'] ?? 'Inventory finding',
                'existing_inspector_id' => $row['existing_inspector_id'] ?? null,
                'fund_source' => $row['fund_source'] ?? '', 'form_type' => $row['form_type'],
                'recorded_holder' => $people->map(fn ($person) => trim(($person->first_name ?? '').' '.($person->last_name ?? '')))->implode(', '), 'rows' => []];
            $groups[$key]['rows'][] = $row;
        }
        $result = [];
        foreach ($groups as $group) {
            $sorted = collect($group['rows'])->sortBy('asset_id')->values();
            foreach ($sorted->chunk(200)->values() as $index => $chunk) {
                $chunkRows = $chunk->values()->all();
                $result[] = [...$group, 'key' => $group['key'].':'.($index + 1), 'part' => $index + 1, 'rows' => $chunkRows,
                    'accountable_officer_suggestion' => $review->suggestion($chunkRows, $holders)];
            }
        }
        return $result;
    }

    private function observationKey(array $row): string
    {
        // A finding is the same evidence whether an older report captured it as
        // a scan overlay or a new report captured it directly without a scan.
        if (!empty($row['physical_verification_id'])) return ($row['asset_id'] ?? 0).':finding:'.$row['physical_verification_id'];
        return ($row['asset_id'] ?? 0).':'.($row['source_type'] ?? 'inventory_count').':'.($row['source_id'] ?? 0);
    }
}
