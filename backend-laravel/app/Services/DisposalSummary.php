<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DisposalSummary
{
    /** One row per actual disposal, regardless of how many report versions include it. */
    public function rows(): array
    {
        $reports = [];
        if (Schema::hasTable('unserviceable_reports')) {
            foreach (DB::table('unserviceable_reports')->orderByDesc('id')->get() as $report) {
                $snapshot = json_decode($report->snapshot, true);
                $status = $report->status ?? (($snapshot['stage'] ?? '') === 'disposed' ? 'completed' : 'finalized');
                if (!in_array($status, ['finalized', 'completed'], true)) continue;
                foreach ($snapshot['rows'] ?? [] as $row) {
                    $reports[(int) $row['asset_id']][] = [
                        'kind' => 'workflow', 'id' => $report->id, 'report_number' => $report->report_number,
                        'version' => $snapshot['version'] ?? 1, 'status' => $status,
                        'disposal_id' => $row['disposal_id'] ?? null,
                        'date_disposed' => $row['date_disposed'] ?? null,
                        'batch_name' => $snapshot['batch']['name'] ?? '',
                        'accountable_officer' => $snapshot['fields']['accountable_officer'] ?? '',
                        'station' => $snapshot['fields']['station'] ?? '',
                        'fund_cluster' => $snapshot['fields']['fund_cluster'] ?? '',
                        'form_type' => $snapshot['form_type'] ?? '',
                    ];
                }
            }
        }
        $plans = Schema::hasTable('asset_disposal_plan')
            ? DB::table('asset_disposal_plan')->orderByDesc('id')->get()->groupBy('asset_id') : collect();
        return DB::table('disposal as d')->leftJoin('asset as a', 'a.asset_id', '=', 'd.asset_id')
            ->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')
            ->leftJoin('disposal_type as dt', 'dt.disposal_type_id', '=', 'd.disposal_type_id')
            ->whereNotNull('d.date_disposed')->orderByDesc('d.date_disposed')->orderByDesc('d.disposal_id')
            ->get(['d.*', 'a.property_number', 'a.description', 'a.asset_value', 'a.fund_source', 'ar.article_name', 'dt.mode_of_disposal'])
            ->map(function ($row) use ($reports, $plans) {
                $references = collect($plans->get($row->asset_id, []))->pluck('report_reference')->all();
                $links = collect($reports[$row->asset_id] ?? [])->filter(fn ($report) =>
                    (isset($report['disposal_id']) && (int) $report['disposal_id'] === (int) $row->disposal_id)
                    || (!isset($report['disposal_id']) && $report['status'] === 'completed' && substr($report['date_disposed'] ?? '', 0, 10) === substr($row->date_disposed, 0, 10))
                    || ($report['status'] === 'finalized' && in_array($report['report_number'], $references, true))
                )->unique(fn ($report) => $report['kind'].':'.$report['id'])->values()->all();
                return [...(array) $row, 'form_type' => $row->asset_value === null ? 'unknown' : ($row->asset_value >= 50000 ? 'ppe' : 'semi'), 'reports' => $links];
            })->all();
    }
}
