<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class TransferRequestWorkflow
{
    public static function ensureNoOpenRequest(int $assetId): void
    {
        if (Schema::hasTable('asset_transfer_request')) {
            abort_if(DB::table('asset_transfer_request')->where('open_asset_id', $assetId)->exists(), 409, 'Close the open transfer request before starting a different workflow.');
        }
    }

    public static function eligible(int $assetId, int $recipientId, int $ownerId): object
    {
        $asset = DB::table('asset')->where('asset_id', $assetId)->lockForUpdate()->first();
        abort_unless($asset && (int) $asset->status_id === 2, 409, 'Asset must still be issued.');
        abort_if($recipientId === $ownerId, 422, 'Choose a different recipient.');
        $recipient = DB::table('user')->where('user_id', $recipientId)->first();
        abort_unless($recipient && (int) $recipient->status_id === 16 && (int) $recipient->user_type_id === 3, 422, 'Recipient must be an active End User.');
        if (Schema::hasTable('asset_return')) {
            abort_if(DB::table('asset_return')->where('asset_id', $assetId)->whereIn('status', ['approved', 'awaiting_assignment', 'inspection', 'for_approval'])->exists(), 409, 'Complete the open return first.');
        }
        if (Schema::hasTable('disposal_case')) {
            abort_if(DB::table('disposal_case')->where('asset_id', $assetId)->whereIn('status', ['inspector_reviewed', 'candidate'])->exists(), 409, 'Resolve the disposal review first.');
        }
        if (Schema::hasTable('asset_maintenance_log')) {
            abort_if(DB::table('asset_maintenance_log')->where('asset_id', $assetId)
                ->whereIn('maintenance_status', ['requested', 'scheduled', 'ongoing'])
                ->where(fn ($q) => $q->where('maintenance_type', 'like', '%return%')->orWhere('maintenance_type', 'like', '%disposal%'))->exists(), 409, 'Resolve the pending return or disposal request first.');
        }
        return $asset;
    }

    public static function record(object $record, int $actor, string $status): void
    {
        WorkflowAudit::record('Transfer request '.$status, $actor, ['transfer_request_id' => $record->transfer_request_id, 'asset_id' => $record->asset_id]);
        if (!Schema::hasTable('notification')) return;
        $recipients = [(int) $record->requested_by];
        if ($status === 'completed') $recipients[] = (int) $record->proposed_recipient_id;
        $recipients = array_unique(array_merge($recipients, DB::table('user')->where('user_type_id', 2)->where('status_id', 16)->pluck('user_id')->all()));
        foreach ($recipients as $userId) {
            DB::table('notification')->insert([
                'user_id' => $userId, 'title' => 'Transfer request '.ucfirst($status),
                'message' => "Transfer request TR-{$record->transfer_request_id} for asset #{$record->asset_id}: {$status}.",
                'is_read' => 0, 'created_at' => now(), 'updated_at' => now(),
            ]);
        }
    }
}
