<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class InventoryFindingReview
{
    public function review(int $id, string $kind, string $status, string $remarks, int $userId): void
    {
        abort_unless(in_array($kind, ['condition', 'discrepancy'], true), 422, 'Invalid finding type.');
        abort_unless(in_array($status, ['confirmed', 'rejected', 'recheck'], true), 422, 'Invalid review decision.');
        abort_if(trim($remarks) === '', 422, 'Review remarks are required.');

        DB::transaction(function () use ($id, $kind, $status, $remarks, $userId) {
            $record = DB::table('inventory_count')->where('inventory_count_id', $id)->lockForUpdate()->first();
            abort_unless($record, 404, 'Inventory count record not found.');
            $hasCondition = $record->asset_id !== null && (int) $record->is_condition_match === 0;
            $hasOther = $record->asset_id === null || (int) $record->is_duplicate === 1 || (int) $record->is_location_match === 0;
            abort_unless($kind === 'condition' ? $hasCondition : $hasOther, 422, 'This record does not have the selected finding.');

            $current = $kind === 'condition' ? $record->condition_verification_status : $record->discrepancy_status;
            // Old condition-only discrepancies may already have a saved final decision.
            if ($kind === 'condition' && !$hasOther && in_array($current, [null, '', 'pending'], true)) {
                $current = $record->discrepancy_status;
            }
            abort_if(in_array(strtolower(trim((string) $current)), ['confirmed', 'verified', 'rejected', 'invalid', 'valid'], true), 409, 'This finding has already been reviewed. Refresh to see the saved decision.');

            $payload = ['updated_at' => now()];
            if ($kind === 'condition') {
                $payload += [
                    'condition_verification_status' => $status === 'recheck' ? 'reinspection' : $status,
                    'condition_verified_by_user_id' => $userId,
                    'condition_verification_remarks' => trim($remarks),
                ];
            }
            if ($kind === 'discrepancy' || !$hasOther) {
                $payload += [
                    'discrepancy_status' => $status,
                    'discrepancy_verified_by_user_id' => $userId,
                    'discrepancy_remarks' => trim($remarks),
                ];
            }
            DB::table('inventory_count')->where('inventory_count_id', $id)->update($payload);
        });
    }
}
