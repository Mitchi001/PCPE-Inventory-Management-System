<?php

namespace App\Services;

class LifecycleNarrativeGuard
{
    public static function supported(string $text, array $asset): bool
    {
        $context = $asset['narrative_context'] ?? [];
        $evidence = json_encode([$context, $asset['rule_evidence'] ?? [], $asset['last_physical_count_date'] ?? null,
            $asset['last_maintenance_date'] ?? null, $asset['date_added'] ?? null, today()->toDateString()]);
        preg_match_all('/\b\d{4}-\d{2}-\d{2}\b/', $evidence, $matches);
        $dates = $matches[0];
        preg_match_all('/\b\d{4}-\d{2}-\d{2}\b/', $text, $claims);
        if (array_diff($claims[0], $dates)) return false;
        // Require the provider's requested ISO format so ambiguous dates cannot bypass checks.
        if (preg_match('/\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b|\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d/i', $text)) return false;
        preg_match_all('/inspection\s*(?:assignment\s*)?(?:#|number\s*|no\.?\s*)?(\d+)/i', $text, $ids);
        $allowed = [];
        foreach (['linked_inspection', 'latest_completed_inspection', 'latest_assignment'] as $key) {
            if (!empty($context[$key]['inspection_assignment_id'])) $allowed[] = (string) $context[$key]['inspection_assignment_id'];
        }
        if (array_diff($ids[1], $allowed)) return false;
        $review = $context['latest_review'] ?? null;
        if (preg_match_all('/(?:next review|follow-up)[^.!?\n]*?(\d{4}-\d{2}-\d{2})/i', $text, $followups)) {
            foreach ($followups[1] as $date) if ($date !== ($review['next_review_date'] ?? null)) return false;
        }
        if (preg_match('/(?:latest|recorded)\s+(?:review\s+)?(?:decision|outcome)\s*(?:is|was|:)\s*(?:to\s+)?(continue monitoring|refer (?:for|to) inspection|recommend replacement)/i', $text, $decision)) {
            $outcome = str_starts_with(strtolower($decision[1]), 'continue') ? 'continue_monitoring'
                : (str_starts_with(strtolower($decision[1]), 'refer') ? 'refer_inspection' : 'recommend_replacement');
            if ($outcome !== ($review['outcome'] ?? null)) return false;
        }
        $records = $context['linked_inspection_findings'] ?? [];
        if (!empty($context['latest_completed_inspection'])) $records[] = $context['latest_completed_inspection'];
        if (preg_match_all('/inspection\s*#?(\d+)\s+(?:completed\s+)?on\s+(\d{4}-\d{2}-\d{2})/i', $text, $datedInspections, PREG_SET_ORDER)) {
            foreach ($datedInspections as $claim) {
                $supported = false;
                foreach ($records as $record) {
                    $record = (array) $record;
                    if ((string) $record['inspection_assignment_id'] === $claim[1] && substr($record['inspection_date'], 0, 10) === $claim[2]) $supported = true;
                }
                if (!$supported) return false;
            }
        }
        foreach (['linked_inspection', 'latest_assignment'] as $key) {
            $inspection = $context[$key] ?? null;
            if ($inspection && $inspection['status'] !== 'Completed'
                && preg_match('/inspection\s*#?'.(int) $inspection['inspection_assignment_id'].'\b[^.!?]*(?:completed|confirms|confirmed)/i', $text)) return false;
        }
        $risk = ['normal' => 'normal', 'near_eol' => 'warning', 'critical_condition' => 'critical', 'replacement_due' => 'overdue'][$asset['risk_level'] ?? 'normal'] ?? strtolower($asset['risk_level']);
        if (preg_match_all('/(?:current|final)\s+(?:risk(?:\s+level)?|rating)\s*(?:is|:|remains(?:\s+at)?)?\s*(normal|warning|critical|overdue)/i', $text, $labels)) {
            foreach ($labels[1] as $label) if (strtolower($label) !== $risk) return false;
        }
        if (preg_match_all('/\b(normal|warning|critical|overdue)\s+risk\b/i', $text, $labels)) {
            foreach ($labels[1] as $label) if (strtolower($label) !== $risk) return false;
        }
        if (!empty($asset['recorded_condition']) && preg_match_all('/recorded\s+condition\s*(?:is|:|as)?\s*(new|good|fair|poor|unserviceable)/i', $text, $conditions)) {
            foreach ($conditions[1] as $condition) if (strtolower($condition) !== strtolower($asset['recorded_condition'])) return false;
        }
        if (empty($asset['confirmed_missing']) && preg_match('/(?:asset|item|laptop|equipment)\s+(?:is|was|has been)\s+(?:confirmed\s+)?(?:missing|lost|not found)/i', $text)) return false;
        if (($asset['condition_known'] ?? true) === false && preg_match('/\b(?:good|new|fair|poor|serviceable|unserviceable|operates normally|functional)\b/i', $text)) return false;
        if (($asset['age_known'] ?? true) === false && preg_match('/\b(?:\d+(?:\.\d+)?\s*%|normal range|zero age|0 years old)\b/i', $text)) return false;
        if (preg_match('/(?:replacement|disposal|purchase|extension)\s+(?:is\s+|has been\s+)?approved|(?:must|automatically)\s+(?:be\s+)?(?:replaced|disposed)|replace immediately/i', $text)) return false;
        if (LifecycleActionItems::forAsset($asset) && preg_match('/\b(?:no (?:further |outstanding )?actions? (?:is|are) (?:required|needed)|all (?:actions|findings|issues) (?:are|have been) (?:resolved|cleared))\b/i', $text)) return false;
        if (!empty($asset['physical_count_overdue']) || !empty($asset['confirmed_missing'])) {
            if (preg_match('/\b(?:physical|committee) verification\s+(?:(?:is|was|has been)\s+(?:already\s+)?(?:complete|completed|cleared|satisfied)|(?:is\s+)?(?:not|no longer) (?:required|needed))\b/i', $text)) return false;
            if (preg_match('/\b(?:skip|waive|cancel)\s+(?:(?:the|a)\s+)?(?:(?:physical|committee)\s+)?verification\b/i', $text)) return false;
        }
        return true;
    }
}
