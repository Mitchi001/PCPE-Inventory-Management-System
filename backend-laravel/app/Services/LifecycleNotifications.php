<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class LifecycleNotifications
{
    public function retire(int $assetId): void
    {
        if (!Schema::hasTable('lifecycle_notification')) return;
        DB::table('lifecycle_notification')->where('asset_id', $assetId)->where('active', true)
            ->update(['active' => false, 'updated_at' => now()]);
    }

    // Called inside the assessment's asset-locked transaction, even on unchanged snapshots:
    // recipients may have changed through a transfer or a newly activated Custodian account.
    public function sync(array $facts): void
    {
        if (!Schema::hasTable('lifecycle_notification') || !Schema::hasTable('user')) return;
        $assetId = (int) $facts['asset_id'];
        $rules = json_decode($facts['triggered_rules_json'] ?? '[]', true, 512, JSON_THROW_ON_ERROR);
        if ($facts['risk_level'] === 'normal' && !$rules) {
            $this->retire($assetId);
            return;
        }
        $recipients = DB::table('user')->where('user_type_id', 2)->where('status_id', 16)->pluck('user_id')->all();
        if (Schema::hasTable('issuance') && Schema::hasTable('accountability_document')) {
            $owners = DB::table('issuance as i')
                ->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')
                ->join('user as u', 'u.user_id', '=', 'ad.issued_to_user_id')
                ->where('i.asset_id', $assetId)->where('i.status_id', 2)
                ->where('u.user_type_id', 3)->where('u.status_id', 16)->pluck('u.user_id')->all();
            $recipients = array_values(array_unique([...$recipients, ...$owners]));
        }
        DB::table('lifecycle_notification')->where('asset_id', $assetId)->where('active', true)
            ->whereNotIn('user_id', $recipients)->update(['active' => false, 'updated_at' => now()]);
        sort($rules);
        // Age/cost counters changing within the same finding do not cause daily repeat alerts.
        $fingerprint = hash('sha256', json_encode([$facts['risk_level'], $rules, $facts['recommendation']], JSON_THROW_ON_ERROR));
        $label = ['normal' => 'Review needed', 'near_eol' => 'Warning', 'critical_condition' => 'Critical', 'replacement_due' => 'Overdue'][$facts['risk_level']] ?? 'Review needed';
        foreach ($recipients as $userId) {
            $old = DB::table('lifecycle_notification')->where('asset_id', $assetId)->where('user_id', $userId)->lockForUpdate()->first();
            if ($old && $old->active && hash_equals($old->fingerprint, $fingerprint)) continue;
            DB::table('lifecycle_notification')->updateOrInsert(['asset_id' => $assetId, 'user_id' => $userId], [
                'fingerprint' => $fingerprint, 'revision' => $old ? $old->revision + 1 : 1, 'active' => true,
                'risk_level' => $facts['risk_level'], 'title' => 'Asset lifecycle: '.$label,
                'message' => ($facts['property_number'] ?: 'Asset #'.$assetId).': '.implode('; ', $rules).'. '.$facts['recommendation'],
                'rules_json' => json_encode($rules, JSON_THROW_ON_ERROR),
                'created_at' => $old->created_at ?? now(), 'updated_at' => now(),
            ]);
        }
    }
}
