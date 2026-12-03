<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReturnReceipt
{
    // Called inside physical receipt's transaction. No endpoint creates/backdates receipts.
    public function capture(int $requestId): ?int
    {
        return DB::transaction(function () use ($requestId) {
            $record = DB::table('asset_return')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            abort_unless($record && $record->received_at && $record->received_by_user_id, 409, 'Confirm physical receipt before creating an RRSP.');
            if (Schema::hasTable('return_receipts')) {
                $saved = DB::table('return_receipts')->where('asset_return_id', $record->asset_return_id)->first();
                if ($saved) return (int) $saved->id;
            }
            $source = $this->source($record);
            if (!$source) return null; // PAR and unlinked legacy returns do not create an ICS receipt.
            abort_unless(Schema::hasTable('return_receipts') && Schema::hasTable('return_receipt_sequences'), 503, 'Install the RRSP database migration before receiving ICS property.');
            $receiver = $this->person((int) $record->received_by_user_id);
            abort_if(!$source['ics_number'] || !$source['returned_by']['name'] || !$receiver['name'], 422, 'The original ICS number, accountable end-user, and receiving officer must be recorded before physical receipt.');
            $date = substr((string) $record->received_at, 0, 10);
            $year = (int) substr($date, 0, 4);
            DB::table('return_receipt_sequences')->insertOrIgnore(['year' => $year, 'last_number' => 0]);
            $sequence = DB::table('return_receipt_sequences')->where('year', $year)->lockForUpdate()->first();
            $next = $sequence->last_number + 1;
            DB::table('return_receipt_sequences')->where('year', $year)->update(['last_number' => $next]);
            $number = sprintf('RRSP-%d-%06d', $year, $next);
            $reason = DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->value('fault_type');
            $payload = array_merge($source, [
                'schema_version' => 1, 'receipt_number' => $number, 'receipt_date' => $date,
                'request_id' => $requestId, 'issuance_id' => (int) $record->issuance_id,
                'accountability_document_id' => (int) $record->accountability_document_id,
                'received_by' => $receiver, 'received_at' => (string) $record->received_at,
                'returned_date' => $date, 'received_date' => $date,
                'receiving_location' => $record->received_location,
                'return_reason' => $reason ?? '', 'receipt_notes' => $record->receipt_notes,
            ]);
            $payload['items'][0]['remarks'] = implode("\n", array_filter([
                $reason ? 'Return reason: '.$reason : '',
                'Receipt: '.$record->receipt_notes,
                'Receiving location: '.$record->received_location,
            ]));
            return (int) DB::table('return_receipts')->insertGetId([
                'asset_return_id' => $record->asset_return_id, 'maintenance_log_id' => $requestId,
                'receipt_number' => $number, 'receipt_date' => $date, 'ics_number' => $source['ics_number'],
                'end_user' => $source['returned_by']['name'], 'property_number' => $source['items'][0]['property_number'],
                'payload' => json_encode($payload, JSON_THROW_ON_ERROR), 'created_at' => now(),
            ]);
        });
    }

    public function source(object $record): ?array
    {
        if (!$record->accountability_document_id) return null;
        $document = DB::table('accountability_document')->where('accountability_document_id', $record->accountability_document_id)->first();
        abort_unless($document, 409, 'The original accountability document is missing. Review this return before receipt.');
        $snapshot = Schema::hasTable('issuance_form_snapshots')
            ? DB::table('issuance_form_snapshots')->where('accountability_document_id', $record->accountability_document_id)->value('payload') : null;
        $snapshot = $snapshot ? json_decode($snapshot, true, 512, JSON_THROW_ON_ERROR) : [];
        if (strtoupper(trim($snapshot['reference_type'] ?? $document->reference_type)) !== 'ICS') return null;
        $item = collect($snapshot['items'] ?? [])->first(fn ($item) => (int) $item['asset_id'] === (int) $record->asset_id);
        if (!$item) {
            $asset = DB::table('asset')->where('asset_id', $record->asset_id)->first();
            abort_unless($asset, 409, 'The returned asset is missing.');
            $article = !empty($asset->article_id) ? DB::table('article')->where('article_id', $asset->article_id)->value('article_name') : '';
            $item = ['asset_id' => (int) $record->asset_id, 'property_number' => $asset->property_number ?? '',
                'description' => implode(' - ', array_filter([$article, $asset->description ?? '', !empty($asset->serial_number) ? 'Serial: '.$asset->serial_number : '']))];
        }
        return [
            'entity_name' => $snapshot['entity_name'] ?? 'Bohol Island State University - Candijay Campus',
            'ics_number' => trim($snapshot['reference_number'] ?? $document->accountability_reference_number ?? ''),
            'returned_by' => $snapshot['issued_to'] ?? $this->person((int) $document->issued_to_user_id),
            'items' => [['asset_id' => (int) $record->asset_id, 'description' => $item['description'] ?? '',
                'property_number' => $item['property_number'] ?? '', 'quantity' => 1]],
        ];
    }

    private function person(int $userId): array
    {
        $user = DB::table('user')->where('user_id', $userId)->first();
        return ['user_id' => $userId, 'name' => trim(implode(' ', array_filter([$user->first_name ?? '', $user->middle_name ?? '', $user->last_name ?? '']))), 'position' => $user->position ?? ''];
    }
}
