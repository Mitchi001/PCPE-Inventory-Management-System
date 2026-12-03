<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class IssuanceForm
{
    /** Viewing never captures or repairs a document. Existing payloads are returned unchanged. */
    public function readForView(int $documentId): array
    {
        $document = DB::table('accountability_document')->where('accountability_document_id', $documentId)->first();
        abort_unless($document, 404, 'Accountability document not found.');
        $saved = DB::table('issuance_form_snapshots')->where('accountability_document_id', $documentId)->first();
        if ($saved) return json_decode($saved->payload, true, 512, JSON_THROW_ON_ERROR);
        abort_unless(HistoricalIssuancePolicy::allowsTransientView($documentId), 409,
            'Issuance snapshot is missing. This accountability record requires review; no snapshot was generated.');

        $payload = $this->project($document, true);
        $payload['provenance'] = [
            'kind' => 'legacy_current_data_reconstruction',
            'persisted' => false,
            'recorded_issuance_date' => $payload['date_issued'],
            'generated_at' => now()->toIso8601String(),
            'notice' => HistoricalIssuancePolicy::NOTICE,
        ];
        return $payload;
    }

    /** Called only after creating a new document and all its items in the issuance transaction. */
    public function captureNewDocument(int $documentId): array
    {
        if (DB::transactionLevel() < 1) {
            throw new \LogicException('New issuance snapshots require the enclosing business transaction.');
        }
        $document = DB::table('accountability_document')->where('accountability_document_id', $documentId)->lockForUpdate()->first();
        abort_unless($document, 404, 'Accountability document not found.');
        $saved = DB::table('issuance_form_snapshots')->where('accountability_document_id', $documentId)->first();
        if ($saved) return json_decode($saved->payload, true, 512, JSON_THROW_ON_ERROR);
        $payload = $this->project($document, false);
        DB::table('issuance_form_snapshots')->insert([
            'accountability_document_id' => $documentId,
            'payload' => json_encode($payload, JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);
        return $payload;
    }

    /** Must run before transfer business DML. Never reconstructs or saves the old document. */
    public function assertTransferSnapshot(int $documentId): void
    {
        $saved = DB::table('issuance_form_snapshots')->where('accountability_document_id', $documentId)->first();
        if ($saved) {
            json_decode($saved->payload, true, 512, JSON_THROW_ON_ERROR);
            return;
        }
        abort(409, HistoricalIssuancePolicy::allowsTransientView($documentId)
            ? 'Historical accountability record requires review before transfer.'
            : 'Issuance snapshot is missing. This accountability record requires review before transfer.');
    }

    /** SELECT-only projection. Its output is not evidence of original historical form contents. */
    private function project(object $document, bool $legacy): array
    {
        $items = DB::table('issuance as i')->join('asset as a', 'a.asset_id', '=', 'i.asset_id')
            ->leftJoin('unit_of_measure as um', 'a.unit_of_measure_id', '=', 'um.unit_of_measure_id')
            ->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')
            ->where('i.accountability_document_id', $document->accountability_document_id)
            ->orderBy('i.issuance_id')->get(['a.*', 'ar.article_name', DB::raw("COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure")]);
        abort_if($items->isEmpty(), 404, 'No assets are linked to this document.');
        $payload = [
            'document_id' => (int) $document->accountability_document_id,
            'reference_type' => $document->reference_type,
            'reference_number' => $document->accountability_reference_number,
            'entity_name' => 'Bohol Island State University',
            'date_issued' => substr((string) $document->date_issued, 0, 10),
            'legacy' => $legacy,
            'issued_to' => $this->person($document->issued_to_user_id),
            'issued_by' => $this->person($document->issued_by_user_id),
            'items' => $items->map(function ($asset) {
                $unit = $asset->unit_of_measure ?? '';
                $life = $asset->actual_useful_life ?? null;
                if (!$life && !empty($asset->classification_id) && Schema::hasColumn('classification', 'standard_useful_life_years')) {
                    $life = DB::table('classification')->where('classification_id', $asset->classification_id)->value('standard_useful_life_years');
                }
                return [
                    'asset_id' => $asset->asset_id, 'quantity' => 1, 'unit' => $unit ?: '',
                    'description' => trim(implode(' ? ', array_filter([$asset->article_name, $asset->description ?? '', !empty($asset->serial_number) ? 'Serial: '.$asset->serial_number : '']))),
                    'property_number' => $asset->property_number ?? '',
                    'date_acquired' => $asset->date_acquired ?? '',
                    'amount' => $asset->asset_value ?? 0,
                    'useful_life' => $life ? $life.' years' : '',
                    'fund_cluster' => $asset->fund_source ?? '',
                    'fund_source' => $asset->fund_source ?? '',
                ];
            })->all(),
        ];
        return $payload;
    }

    private function person(?int $userId): array
    {
        // Older documents may not identify a signatory. Leave that field blank
        // rather than substituting the current custodian or blocking a reprint.
        if ($userId === null || $userId <= 0) return ['name' => '', 'position' => ''];
        $user = DB::table('user')->where('user_id', $userId)->first();
        return ['name' => trim(implode(' ', array_filter([$user->first_name ?? '', $user->middle_name ?? '', $user->last_name ?? '']))), 'position' => $user->position ?? ''];
    }
}
