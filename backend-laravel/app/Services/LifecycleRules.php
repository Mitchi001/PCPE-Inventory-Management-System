<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class LifecycleRules
{
    public const DEFAULTS = ['warning_threshold_percent' => 80, 'frequent_repair_threshold' => 3, 'repair_window_months' => 12];

    public static function current(): array
    {
        $row = Schema::hasTable('lifecycle_rule_version') ? DB::table('lifecycle_rule_version')->orderByDesc('version')->first() : null;
        return ['version' => (int) ($row->version ?? 0), 'parameters' => $row ? json_decode($row->parameters_json, true, 512, JSON_THROW_ON_ERROR) : self::DEFAULTS];
    }

    public function impact(array $parameters): array
    {
        $current = self::current();
        $settings = Schema::hasTable('system_settings') ? DB::table('system_settings')->pluck('setting_value', 'setting_key')->all() : [];
        $service = app(LifecycleAssessment::class);
        $changes = []; $evaluated = 0;
        $hash = hash_init('sha256');
        hash_update($hash, json_encode([$current, $parameters, $settings, now()->toDateString()], JSON_THROW_ON_ERROR));
        DB::table('asset')->orderBy('asset_id')->chunkById(100, function ($assets) use ($service, $current, $parameters, $settings, &$changes, &$evaluated, $hash) {
            foreach ($assets as $asset) {
                if (in_array((int) $asset->status_id, [5, 6, 7], true)) continue;
                $before = $service->assess($asset, $settings, $current['parameters'], $current['version']);
                $after = $service->assess($asset, $settings, $parameters, $current['version']);
                hash_update($hash, json_encode([$before, $after], JSON_THROW_ON_ERROR));
                $evaluated++;
                if ($before['risk_level'] !== $after['risk_level'] || $before['triggered_rules_json'] !== $after['triggered_rules_json'] || $before['repair_count_window'] !== $after['repair_count_window']) {
                    $changes[] = ['asset_id' => $asset->asset_id, 'property_number' => $before['property_number'], 'before' => $before['risk_level'], 'after' => $after['risk_level'], 'before_rules' => json_decode($before['triggered_rules_json'], true), 'after_rules' => json_decode($after['triggered_rules_json'], true)];
                }
            }
        }, 'asset_id');
        return ['version' => $current['version'], 'evaluated' => $evaluated, 'affected' => count($changes), 'changes' => $changes, 'fingerprint' => hash_final($hash)];
    }

    public function preview(array $parameters, int $actor): array
    {
        return Cache::lock('lifecycle-assessment-refresh', 120)->block(10, function () use ($parameters, $actor) {
            $impact = $this->impact($parameters);
            $token = Str::random(64);
            Cache::put('lifecycle-preview:'.$token, ['actor' => $actor, 'parameters' => $parameters, 'fingerprint' => $impact['fingerprint'], 'version' => $impact['version']], now()->addMinutes(10));
            unset($impact['fingerprint']);
            return $impact + ['preview_token' => $token, 'expires_in_seconds' => 600];
        });
    }

    public function apply(string $token, int $actor, string $reason): array
    {
        return Cache::lock('lifecycle-assessment-refresh', 120)->block(10, function () use ($token, $actor, $reason) {
            $preview = Cache::get('lifecycle-preview:'.$token);
            abort_unless($preview && $preview['actor'] === $actor, 409, 'Preview expired or belongs to another user. Preview the rules again.');
            $result = DB::transaction(function () use ($preview, $actor, $reason) {
                // Stabilize source records against the application's asset-locked workflows.
                DB::table('asset')->orderBy('asset_id')->lockForUpdate()->get(['asset_id']);
                $current = self::current();
                $impact = $this->impact($preview['parameters']);
                abort_unless($current['version'] === $preview['version'] && hash_equals($preview['fingerprint'], $impact['fingerprint']), 409, 'Rules or asset findings changed since preview. Preview again before applying.');
                abort_if($current['parameters'] === $preview['parameters'], 422, 'The proposed parameters already match the current rules.');
                $version = DB::table('lifecycle_rule_version')->insertGetId(['parameters_json' => json_encode($preview['parameters'], JSON_THROW_ON_ERROR), 'created_by' => $actor, 'reason' => $reason, 'created_at' => now()]);
                WorkflowAudit::record('Lifecycle rules updated', $actor, ['previous_version' => $current['version'], 'version' => $version, 'before' => $current['parameters'], 'after' => $preview['parameters'], 'reason' => $reason]);
                $refresh = app(LifecycleAssessment::class)->refresh(true);
                return ['message' => 'Lifecycle rules applied and assessments recalculated.', 'version' => $version, 'refresh' => $refresh];
            });
            Cache::forget('lifecycle-preview:'.$token);
            return $result;
        });
    }
}
