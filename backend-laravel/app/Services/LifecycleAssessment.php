<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class LifecycleAssessment
{
    private array $tables = [];

    private function hasTable(string $table): bool
    {
        return $this->tables[$table] ??= Schema::hasTable($table);
    }

    public function table(): ?string
    {
        return Schema::hasTable('asset_lifecycle_assessment') ? 'asset_lifecycle_assessment' : null;
    }

    // Shared by persistence and presentation: one definition of escalation.
    public static function riskLevel(array $facts): string
    {
        $percent = (int) ($facts['life_percent'] ?? 0);
        $base = $percent < (int) ($facts['warning_threshold_percent'] ?? 80) ? 0 : ($percent < 100 ? 1 : ($percent === 100 ? 2 : 3));
        $condition = (int) ($facts['condition_score'] ?? 0);
        $strong = (int) ($condition >= 70) + (int) (($facts['repair_count_window'] ?? $facts['maintenance_count_12m'] ?? 0) >= (int) ($facts['frequent_repair_threshold'] ?? 3));
        // Accountability and verification findings request review; they do not establish deterioration.
        $moderate = (int) ($condition >= 40 && $condition < 70 && $base >= 1);
        $total = $strong + $moderate;
        $index = $base === 0 && $strong === 0 && $total < 2 ? 0 : min(3, $base + $total);
        return ['normal', 'near_eol', 'critical_condition', 'replacement_due'][$index];
    }

    public function refresh(bool $lockHeld = false): array
    {
        $table = $this->table();
        if (!$table || !$this->hasTable('asset')) return ['evaluated' => 0, 'changed' => 0];
        // Serialize refreshes so an older request cannot overwrite newer results.
        $work = function () use ($table) {
            $ruleConfig = LifecycleRules::current();
            $settings = $this->hasTable('system_settings')
                ? DB::table('system_settings')->pluck('setting_value', 'setting_key')->all() : [];
            $columns = array_flip(Schema::getColumnListing($table));
            $result = ['evaluated' => 0, 'changed' => 0];
            DB::table('asset')->orderBy('asset_id')->chunkById(100, function ($assets) use ($table, $settings, $columns, $ruleConfig, &$result) {
                foreach ($assets as $asset) {
                    DB::transaction(function () use ($asset, $table, $settings, $columns, $ruleConfig, &$result) {
                        $asset = DB::table('asset')->where('asset_id', $asset->asset_id)->lockForUpdate()->first();
                        if (!$asset) return;
                        if (in_array((int) ($asset->status_id ?? 0), [5, 6, 7], true)) {
                            $result['changed'] += DB::table($table)->where('asset_id', $asset->asset_id)->delete();
                            app(LifecycleNotifications::class)->retire((int) $asset->asset_id);
                            return;
                        }
                        $assessment = $this->assess($asset, $settings, $ruleConfig['parameters'], $ruleConfig['version']);
                        $facts = array_diff_key(array_intersect_key($assessment, $columns), ['property_number' => true, 'asset_name' => true]);
                        $old = DB::table($table)->where('asset_id', $asset->asset_id)->first();
                        $result['evaluated']++;
                        foreach ($facts as $key => $value) {
                            if ($old && in_array($key, ['repair_cost_12m', 'repair_cost_window'], true) && (float) ($old->$key ?? 0) === (float) $value) continue;
                            if (!$old || (string) ($old->$key ?? '') !== (string) $value) {
                                DB::table($table)->updateOrInsert(['asset_id' => $asset->asset_id], $facts + ['updated_at' => now()]);
                                $result['changed']++;
                                break;
                            }
                        }
                        app(LifecycleNotifications::class)->sync($assessment);
                    });
                }
            }, 'asset_id');
            if ($this->hasTable('lifecycle_notification')) {
                DB::table('lifecycle_notification')->where('active', true)->whereNotIn('asset_id', DB::table('asset')->select('asset_id'))->update(['active' => false, 'updated_at' => now()]);
            }
            if ($result['changed']) {
                Cache::forever('cache_version:alerts', (int) Cache::get('cache_version:alerts', 1) + 1);
            }
            return $result;
        };
        return $lockHeld ? $work() : Cache::lock('lifecycle-assessment-refresh', 120)->block(10, $work);
    }

    private function date(mixed $value): ?CarbonImmutable
    {
        if (!$value || str_starts_with((string) $value, '0000-00-00')) return null;
        try {
            $date = CarbonImmutable::parse($value)->startOfDay();
            return $date->toDateString() === substr((string) $value, 0, 10) ? $date : null;
        } catch (\Throwable) { return null; }
    }

    public function assess(object $asset, array $settings = [], ?array $parameters = null, ?int $version = null): array
    {
        $config = $parameters === null ? LifecycleRules::current() : null;
        $parameters ??= $config['parameters'];
        $version ??= $config['version'] ?? 0;
        $warning = (int) $parameters['warning_threshold_percent'];
        $repairThreshold = (int) $parameters['frequent_repair_threshold'];
        $window = (int) $parameters['repair_window_months'];
        $today = CarbonImmutable::today();
        $acquired = $this->date($asset->date_acquired ?? null);
        $classificationLife = $this->hasTable('classification') && Schema::hasColumn('classification', 'standard_useful_life_years')
            ? DB::table('classification')->where('classification_id', $asset->classification_id ?? 0)->value('standard_useful_life_years') : null;
        $life = max(1, (int) (($asset->actual_useful_life ?? 0) > 0 ? $asset->actual_useful_life : ($classificationLife ?: ($settings['default_useful_life_years'] ?? 5))));
        $age = $acquired && $acquired <= $today ? $acquired->diffInYears($today) : 0;
        $percent = min(999, max(0, (int) round($age / $life * 100)));
        $condition = [1 => 10, 2 => 20, 3 => 45, 4 => 75, 5 => 95][(int) ($asset->condition_rate_id ?? 0)] ?? 25;
        $rules = [];
        $tags = [];
        $repairs = collect();
        if ($this->hasTable('asset_maintenance_log')) {
            // Requests, returns, disposal evaluations and preventive visits are not repairs.
            $repairs = DB::table('asset_maintenance_log')->where('asset_id', $asset->asset_id)->get()->filter(function ($row) use ($today) {
                $date = $this->date($row->maintenance_date ?? null);
                return in_array(strtolower($row->maintenance_status ?? ''), ['resolved', 'completed', 'beyond_repair'], true)
                    && in_array(strtolower(trim($row->maintenance_type ?? '')), ['repair', 'corrective', 'corrective maintenance'], true)
                    && $date && $date <= $today;
            });
        }
        $recent = $repairs->filter(fn ($row) => $this->date($row->maintenance_date) >= $today->subMonthsNoOverflow(12));
        $windowRepairs = $repairs->filter(fn ($row) => $this->date($row->maintenance_date) >= $today->subMonthsNoOverflow($window));
        $windowCount = $windowRepairs->count();
        $count = $recent->count();
        $cost = round((float) $recent->sum('repair_cost'), 2);
        $faults = $recent->filter(fn ($row) => trim($row->fault_type ?? '') !== '')
            ->groupBy(fn ($row) => strtolower(trim($row->fault_type)))->filter(fn ($rows) => $rows->count() >= 2)->count();
        $lastCount = null;
        $missing = $locationMismatch = $conditionMismatch = false;
        $verification = $this->hasTable('inventory_physical_verification')
            ? DB::table('inventory_physical_verification')->where('asset_id', $asset->asset_id)->orderByDesc('recorded_at')->orderByDesc('verification_id')->first() : null;
        if ($verification && in_array($verification->result, ['found', 'not_found'], true)) {
            $lastCount = $this->date($verification->recorded_at);
            $missing = $verification->result === 'not_found';
            if (!$missing) {
                $conditionMismatch = (int) ($verification->observed_condition_rate_id ?? 0) > 0
                    && (int) ($asset->condition_rate_id ?? 0) > 0
                    && (int) $verification->observed_condition_rate_id !== (int) $asset->condition_rate_id;
                $location = $this->hasTable('location') ? DB::table('location')->where('location_id', $asset->location_id ?? 0)->value('location_name') : null;
                $locationMismatch = ($asset->location_assignment_type ?? 'unclassified') === 'fixed' && $location && trim($verification->observed_location ?? '') !== ''
                    && strcasecmp(trim($location), trim($verification->observed_location)) !== 0;
            }
        } elseif (!$verification && $this->hasTable('inventory_count')) {
            $scan = DB::table('inventory_count')->where('asset_id', $asset->asset_id)->orderByDesc('inventory_count_id')->first();
            if ($scan) {
                $lastCount = $this->date($scan->scan_datetime ?? $scan->scanned_at ?? $scan->created_at ?? null);
                // Scans can flag observations but never establish committee-confirmed absence.
                if (!in_array(strtolower($scan->discrepancy_status ?? ''), ['verified', 'resolved', 'rejected'], true)) {
                    $locationMismatch = ($asset->location_assignment_type ?? 'unclassified') === 'fixed' && !empty($scan->scanned_location_id) && !empty($asset->location_id) && $scan->scanned_location_id != $asset->location_id;
                    $conditionMismatch = !empty($scan->observed_condition_rate_id) && !empty($asset->condition_rate_id) && $scan->observed_condition_rate_id != $asset->condition_rate_id;
                }
            }
        }
        $custody = AssetCustody::evidence($asset, $verification);
        if ($custody['office_mismatch']) { $rules[] = 'Verified office custody differs from assigned office'; $tags[] = 'office_custody_mismatch'; }
        if ($custody['holder_mismatch']) { $rules[] = 'Verified custodian differs from accountable person'; $tags[] = 'holder_custody_mismatch'; }
        $baseline = $lastCount ?? $this->date($asset->last_verified_date ?? null) ?? $acquired;
        $months = ($settings['physical_count_frequency'] ?? 'Annual') === 'Semi-Annual' ? 6 : 12;
        $countDue = $baseline && $today >= $baseline->addMonthsNoOverflow($months);
        if ($missing) { $rules[] = 'Not found during committee physical verification'; $tags[] = 'missing_in_physical_count'; }
        elseif ($countDue) { $rules[] = 'Physical count verification overdue'; $tags[] = 'physical_count_overdue'; }
        $inconsistent = false;
        if ($this->hasTable('issuance')) {
            $active = DB::table('issuance')->where('asset_id', $asset->asset_id)->where('status_id', 2)->count();
            $status = (int) ($asset->status_id ?? 0);
            // Maintenance holds preserve accountability until physical return.
            $inconsistent = $active > 1 || ($status === 2 && $active === 0) || ($active > 0 && !in_array($status, [2, 4, 5], true));
        }
        if ($condition >= 70) $rules[] = 'Poor condition';
        elseif ($condition >= 40 && $percent >= $warning) $rules[] = 'Fair condition on aging asset';
        if ($windowCount >= $repairThreshold) $rules[] = "Frequent repairs ({$repairThreshold}+ in {$window} months)";
        if ($locationMismatch) { $rules[] = 'Location mismatch from physical count'; $tags[] = 'location_mismatch'; }
        if ($conditionMismatch) { $rules[] = 'Condition mismatch from physical count'; $tags[] = 'condition_mismatch'; }
        if ($inconsistent) { $rules[] = 'Inconsistent asset status vs issuance records'; $tags[] = 'inconsistent_asset_status'; }
        if ($percent >= $warning) $rules[] = 'Lifecycle threshold reached';
        if (!$acquired || $acquired > $today) { $rules[] = 'Acquisition date requires validation'; $tags[] = 'invalid_acquisition_date'; }
        if (!in_array((int) ($asset->condition_rate_id ?? 0), [1, 2, 3, 4, 5], true)) {
            $rules[] = 'Recorded condition requires validation'; $tags[] = 'unknown_condition';
        }
        $facts = [
            'lifecycle_rule_version' => $version, 'warning_threshold_percent' => $warning,
            'frequent_repair_threshold' => $repairThreshold, 'repair_window_months' => $window,
            'repair_count_window' => $windowCount, 'repair_cost_window' => round((float) $windowRepairs->sum('repair_cost'), 2),
            'repeated_fault_count_window' => $windowRepairs->filter(fn ($row) => trim($row->fault_type ?? '') !== '')->groupBy(fn ($row) => strtolower(trim($row->fault_type)))->filter(fn ($rows) => $rows->count() >= 2)->count(),
            'asset_id' => $asset->asset_id, 'property_number' => $asset->property_number ?? '',
            'asset_name' => $this->hasTable('article') ? (DB::table('article')->where('article_id', $asset->article_id ?? 0)->value('article_name') ?? 'Unknown asset') : ($asset->asset_name ?? 'Unknown asset'),
            'useful_life_years' => $life, 'age_years' => (int) floor($age), 'life_percent' => $percent,
            'age_score' => min(100, $percent), 'condition_score' => $condition,
            'maintenance_score' => $count >= 8 || $cost >= 100000 ? 95 : ($count >= 5 || $cost >= 50000 ? 80 : ($count >= 3 || $cost >= 20000 ? 60 : ($count ? 35 : 10))),
            'maintenance_count_12m' => $count, 'repeated_fault_count_12m' => $faults, 'repair_cost_12m' => $cost,
            'last_physical_count_date' => $lastCount?->toDateString(),
            'missing_in_physical_count' => (int) $missing,
            'custody_json' => json_encode($custody, JSON_THROW_ON_ERROR),
            'location_mismatch_flag' => (int) $locationMismatch, 'condition_mismatch_flag' => (int) $conditionMismatch,
            'status_inconsistent_flag' => (int) $inconsistent,
            // No documented maintenance interval: absence of repair history is not an overdue schedule.
            'maintenance_overdue_flag' => 0,
            'condition_rate_id' => $asset->condition_rate_id ?? null, 'status_id' => $asset->status_id ?? null,
            'predicted_replacement_year' => $acquired && $acquired <= $today ? $acquired->year + $life : null,
        ];
        $facts['risk_level'] = self::riskLevel($facts);
        $physicalFactors = (int) ($condition >= 70) + (int) ($condition >= 40 && $condition < 70 && $percent >= $warning) + (int) ($windowCount >= $repairThreshold);
        $facts['risk_score'] = min(100, min(100, $percent) + $physicalFactors * 10);
        $facts['recommendation'] = match ($facts['risk_level']) {
            'near_eol' => 'Schedule inspection and monitor the supported risk factors before deciding on further action.',
            'critical_condition' => 'Prioritize technical inspection and review repair or replacement options with authorized personnel.',
            'replacement_due' => 'Prioritize assessment for replacement or disposal review; authorized approval is required.',
            default => 'Continue routine monitoring and preventive maintenance.',
        };
        $actions = [];
        if ($missing) $actions[] = 'Follow up committee-confirmed absence with the accountable person and review transfer and return records.';
        elseif ($countDue) $actions[] = 'Schedule physical verification; an overdue verification does not establish absence.';
        if ($inconsistent || $custody['office_mismatch'] || $custody['holder_mismatch']) $actions[] = 'Reconcile office custody and accountable-person records using authorized transfer or borrowing evidence.';
        if ($locationMismatch) $actions[] = 'Verify unexpected movement from the assigned location and reconcile the asset location record.';
        if ($conditionMismatch) $actions[] = 'Reconcile the observed and recorded condition through inspection.';
        if ($actions) $facts['recommendation'] .= ' '.implode(' ', $actions);
        if ($facts['risk_level'] !== 'normal') $tags[] = 'due_for_inspection';
        $facts['triggered_rules_json'] = json_encode($rules, JSON_THROW_ON_ERROR);
        $facts['alert_tags_json'] = json_encode($tags, JSON_THROW_ON_ERROR);
        $facts = array_replace($facts, LifecycleEvidence::describe($facts, $asset->date_acquired ?? null, $asset->condition_rate_id ?? null, $asset->last_verified_date ?? null, $settings['physical_count_frequency'] ?? 'Annual'));
        if ($facts['assessment_status'] === 'needs_validation') $facts['recommendation'] = 'Validate incomplete asset records before relying on the lifecycle assessment. '.implode('; ', $facts['validation_issues']).'.';
        return $facts;
    }
}
