<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class RepairAssessment
{
    /** The caller holds the asset lock in its decision transaction. */
    public function request(int $assetId, int $actorId, string $reason): void
    {
        $existing = DB::table('asset_maintenance_log')->where('asset_id', $assetId)
            ->where('maintenance_type', 'Repair Assessment')
            ->whereIn('maintenance_status', ['requested', 'scheduled', 'ongoing'])->first();
        if ($existing) return;
        DB::table('asset_maintenance_log')->insert([
            'asset_id' => $assetId, 'maintenance_date' => now()->toDateString(),
            'maintenance_type' => 'Repair Assessment', 'maintenance_status' => 'requested',
            'fault_type' => 'Assess asset condition and repair options.', 'remarks' => $reason,
            'requested_by_user_id' => $actorId, 'created_at' => now(), 'updated_at' => now(),
        ]);
    }
}
