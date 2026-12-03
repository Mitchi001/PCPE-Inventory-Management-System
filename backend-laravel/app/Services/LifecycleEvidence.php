<?php

namespace App\Services;

use Carbon\CarbonImmutable;

class LifecycleEvidence
{
    public static function describe(array $facts, mixed $acquired, mixed $conditionId, mixed $lastVerified = null, string $frequency = 'Annual'): array
    {
        $date = self::date($acquired);
        $validAge = $date && $date <= CarbonImmutable::today();
        $condition = [1 => 'New', 2 => 'Good', 3 => 'Fair', 4 => 'Poor', 5 => 'Unserviceable'][(int) $conditionId] ?? 'Unknown';
        $tags = $facts['alert_tags'] ?? json_decode($facts['alert_tags_json'] ?? '[]', true) ?? [];
        $missing = in_array('missing_in_physical_count', $tags, true);
        $countDate = self::date($facts['last_physical_count_date'] ?? null);
        $verifiedDate = self::date($lastVerified);
        $baseline = $countDate ?? $verifiedDate ?? ($validAge ? $date : null);
        $baselineSource = $countDate ? 'physical_count' : ($verifiedDate ? 'asset_verification_date' : ($validAge ? 'acquisition_date' : 'unknown'));
        $months = $frequency === 'Semi-Annual' ? 6 : 12;
        $due = $baseline?->addMonthsNoOverflow($months);
        $overdue = $due && CarbonImmutable::today() >= $due;
        $issues = [];
        if (!$validAge) $issues[] = 'Acquisition date requires validation';
        if ($condition === 'Unknown') $issues[] = 'Recorded condition requires validation';
        if (!$baseline) $issues[] = 'Physical-count schedule requires a valid baseline date';
        $percent = $validAge ? ($facts['life_percent'] ?? null) : null;
        $evidence = [
            ['category' => 'Age', 'rule' => 'Service-life benchmark', 'detail' => $validAge
                ? $percent.'% of '.$facts['useful_life_years'].' years; warning starts at '.($facts['warning_threshold_percent'] ?? 80).'%. Acquired '.$date->toDateString().'.'
                : 'Needs validation: acquisition date is missing, invalid, or in the future.'],
            ['category' => 'Condition', 'rule' => 'Recorded condition', 'detail' => $condition.'. Current asset record; age alone does not establish failure.'],
            ['category' => 'Verification', 'rule' => $missing ? 'Confirmed not found' : ($overdue ? 'Verification overdue' : ($baseline ? 'Verification scheduled' : 'Schedule unknown')),
                'detail' => ($missing ? 'Not found during committee physical verification. ' : 'No confirmed absence recorded. ')
                    .($due ? 'Verification baseline '.$baseline->toDateString().'; '.$months.'-month interval; next due '.$due->toDateString().'.' : 'A valid baseline is required.')],
        ];
        $repairs = (int) ($facts['repair_count_window'] ?? $facts['maintenance_count_12m'] ?? 0);
        $evidence[] = ['category' => 'Maintenance', 'rule' => 'Completed repairs', 'detail' => $repairs.' recorded in '.($facts['repair_window_months'] ?? 12).' months; frequent-repair threshold '.($facts['frequent_repair_threshold'] ?? 3).'. Zero recorded repairs does not prove reliability.'];
        $custody = json_decode($facts['custody_json'] ?? '{}', true) ?? [];
        $accountabilityAlerts = [];
        foreach (['office_custody_mismatch' => 'Verified office custody differs from assigned office', 'holder_custody_mismatch' => 'Verified custodian differs from accountable person', 'inconsistent_asset_status' => 'Status and issuance records need reconciliation', 'location_mismatch' => 'Unexpected movement from the assigned location', 'condition_mismatch' => 'Observed and recorded condition need reconciliation', 'missing_in_physical_count' => 'Committee-confirmed absence requires accountability follow-up', 'physical_count_overdue' => 'Physical verification is overdue'] as $tag => $label) {
            if (in_array($tag, $tags, true)) $accountabilityAlerts[] = $label;
        }
        foreach (['office_mismatch' => 'Office custody discrepancy', 'holder_mismatch' => 'Accountable-person discrepancy'] as $flag => $label) {
            if (!empty($custody[$flag])) $evidence[] = ['category' => 'Accountability', 'rule' => $label, 'detail' => 'Reconcile verified custody against the assigned office and issuance records. This does not increase physical lifecycle risk.'];
        }
        if ($custody) {
            $evidence[] = ['category' => 'Location', 'rule' => 'Location use', 'detail' => match ($custody['location_assignment_type'] ?? '') {
                'fixed' => 'Single location: unexpected differences from the assigned location require reconciliation.',
                'mobile' => 'Multiple locations: movement alone is not a discrepancy. Department and person accountability still apply.',
                default => 'Not specified: choose Single location or Multiple locations in the asset record.',
            }];
            if (!empty($custody['last_observed_location'])) $evidence[] = ['category' => 'Location', 'rule' => 'Last committee observation', 'detail' => $custody['last_observed_location'].' at '.$custody['last_observed_at'].'. This is an observation, not live tracking.'];
            if (!empty($custody['authorization_reference'])) $evidence[] = ['category' => 'Accountability', 'rule' => 'Documented movement', 'detail' => 'Committee recorded authorization reference: '.$custody['authorization_reference'].'. Recorded accountability is unchanged.'];
        }
        foreach (['location_mismatch_flag' => 'Location mismatch', 'condition_mismatch_flag' => 'Condition mismatch', 'status_inconsistent_flag' => 'Status and issuance inconsistency'] as $flag => $label) {
            if (!empty($facts[$flag])) $evidence[] = ['category' => 'Record discrepancy', 'rule' => $label, 'detail' => 'Reconcile the source records; this finding alone does not establish physical failure.'];
        }
        return [
            'age_known' => (bool) $validAge, 'condition_known' => $condition !== 'Unknown', 'recorded_condition' => $condition,
            'assessment_status' => $issues ? 'needs_validation' : 'assessed', 'validation_issues' => $issues,
            'confirmed_missing' => $missing, 'physical_count_overdue' => (bool) $overdue,
            'verification_status' => $missing ? 'not_found' : ($overdue ? 'overdue' : ($baseline ? 'scheduled' : 'unknown')),
            'verification_due_date' => $due?->toDateString(), 'effective_last_count_date' => $baseline?->toDateString(),
            'verification_baseline_source' => $baselineSource,
            'condition_review_recommended' => $condition === 'New' && $validAge && (float) $percent >= 100,
            'rule_evidence' => $evidence,
            'custody' => $custody, 'accountability_alerts' => $accountabilityAlerts,
            'accountability_review_required' => count($accountabilityAlerts) > 0,
        ];
    }

    private static function date(mixed $value): ?CarbonImmutable
    {
        if (!$value || !preg_match('/^\d{4}-\d{2}-\d{2}/', (string) $value)) return null;
        try {
            $raw = substr((string) $value, 0, 10);
            $parsed = CarbonImmutable::createFromFormat('!Y-m-d', $raw);
            return $parsed && $parsed->toDateString() === $raw && $parsed->year > 0 ? $parsed : null;
        } catch (\Throwable) { return null; }
    }
}
