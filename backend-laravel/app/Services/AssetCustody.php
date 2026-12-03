<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AssetCustody
{
    public static function holderIds(int $assetId): array
    {
        if (!Schema::hasTable('issuance') || !Schema::hasTable('accountability_document') || !Schema::hasColumn('issuance', 'status_id')) return [];
        return DB::table('issuance as i')->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')
            ->where('i.asset_id', $assetId)->where('i.status_id', 2)->whereNotNull('ad.issued_to_user_id')
            ->distinct()->orderBy('ad.issued_to_user_id')->pluck('ad.issued_to_user_id')->map(fn ($id) => (int) $id)->all();
    }

    public static function evidence(object $asset, ?object $verification): array
    {
        $custody = $verification && $verification->result === 'found' ? json_decode($verification->custody_json ?? '{}', true) : [];
        $office = (int) ($asset->office_id ?? 0);
        $holders = self::holderIds((int) $asset->asset_id);
        $observedOffice = (int) ($custody['observed_office_id'] ?? 0);
        $observedHolder = (int) ($custody['observed_holder_user_id'] ?? 0);
        $officeMismatch = $office && $observedOffice && $office !== $observedOffice;
        $holderMismatch = $observedHolder && count($holders) > 0 && !in_array($observedHolder, $holders, true);
        // A committee-checked reference explains this observation only for the recorded assignment.
        $authorized = ($custody['authorization_status'] ?? '') === 'documented'
            && trim($custody['authorization_reference'] ?? '') !== ''
            && (int) ($custody['expected_office_id'] ?? 0) === $office
            && ($custody['expected_holder_ids'] ?? []) === $holders;
        return [
            'location_assignment_type' => $asset->location_assignment_type ?? 'unclassified',
            'assigned_office_id' => $office ?: null, 'accountable_user_ids' => $holders,
            'observed_office_id' => $observedOffice ?: null, 'observed_holder_user_id' => $observedHolder ?: null,
            'last_observed_location' => $verification && $verification->result === 'found' ? $verification->observed_location : null,
            'last_observed_at' => $verification && $verification->result === 'found' ? $verification->recorded_at : null,
            'authorization_reference' => $authorized ? $custody['authorization_reference'] : null,
            'office_mismatch' => (bool) ($officeMismatch && !$authorized),
            'holder_mismatch' => (bool) ($holderMismatch && !$authorized),
            'custody_status' => ($officeMismatch || $holderMismatch) ? ($authorized ? 'authorized_movement' : 'discrepancy') : ($observedOffice || $observedHolder ? 'verified' : 'not_recorded'),
        ];
    }
}
