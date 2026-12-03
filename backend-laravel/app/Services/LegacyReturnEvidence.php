<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class LegacyReturnEvidence
{
    /** Reconcile old resolved requests with one matching returned issuance, without changing records. */
    public function attach(array $rows): array
    {
        $candidates = array_filter($rows, static function (array $row): bool {
            $type = strtolower($row['maintenance_type'] ?? '');
            return (str_contains($type, 'return') || str_contains($type, 'disposal'))
                && ($row['maintenance_status'] ?? '') === 'resolved'
                && empty($row['return_workflow_id']) && empty($row['return_workflow_status']);
        });
        if (!$candidates || !Schema::hasTable('issuance') || !Schema::hasTable('accountability_document')) return $rows;

        $issuances = DB::table('issuance as i')
            ->join('accountability_document as ad', 'i.accountability_document_id', '=', 'ad.accountability_document_id')
            ->whereIn('i.asset_id', array_column($candidates, 'asset_id'))
            ->whereIn('ad.issued_to_user_id', array_column($candidates, 'requested_by_user_id'))
            ->where('i.status_id', 3)->whereNotNull('i.date_returned')
            ->get(['i.asset_id', 'i.issuance_id', 'i.date_issued', 'i.date_returned', 'ad.issued_to_user_id']);

        foreach ($candidates as $index => $row) {
            $requestedDate = substr((string) ($row['created_at'] ?? $row['maintenance_date'] ?? ''), 0, 10);
            if ($requestedDate === '') continue;
            $matches = $issuances->filter(static fn ($issuance) =>
                (int) $issuance->asset_id === (int) $row['asset_id']
                && (int) $issuance->issued_to_user_id === (int) $row['requested_by_user_id']
                && $issuance->date_issued
                && substr($issuance->date_issued, 0, 10) <= $requestedDate
                && substr($issuance->date_returned, 0, 10) >= $requestedDate
            );
            if ($matches->count() !== 1) continue;
            $rows[$index]['return_issuance_closed_at'] = $matches->first()->date_returned;
            $rows[$index]['return_issuance_id'] = $matches->first()->issuance_id;
        }
        return $rows;
    }
}
