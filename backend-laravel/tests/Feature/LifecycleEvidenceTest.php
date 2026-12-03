<?php

namespace Tests\Feature;

use App\Services\LifecycleEvidence;
use App\Services\LifecycleNarrativeGuard;
use App\Http\Controllers\Api\AlertsController;
use Tests\TestCase;

class LifecycleEvidenceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->setDate(2026, 9, 27)->startOfDay());
    }

    private function facts(array $extra = []): array
    {
        return $extra + ['life_percent' => 135, 'useful_life_years' => 5, 'warning_threshold_percent' => 80,
            'repair_count_window' => 3, 'repair_window_months' => 6, 'frequent_repair_threshold' => 3];
    }

    public function test_overdue_schedule_does_not_establish_absence_and_thresholds_are_explicit(): void
    {
        $result = LifecycleEvidence::describe($this->facts(['alert_tags' => ['physical_count_overdue']]), '2020-01-01', 2);
        $this->assertFalse($result['confirmed_missing']);
        $this->assertTrue($result['physical_count_overdue']);
        $this->assertSame('overdue', $result['verification_status']);
        $this->assertSame('2021-01-01', $result['verification_due_date']);
        $this->assertSame('Good', $result['recorded_condition']);
        $this->assertStringContainsString('135% of 5 years; warning starts at 80%', $result['rule_evidence'][0]['detail']);
        $this->assertStringContainsString('3 recorded in 6 months', $result['rule_evidence'][3]['detail']);
    }

    public function test_recent_confirmed_absence_is_separate_from_overdue_schedule(): void
    {
        $result = LifecycleEvidence::describe($this->facts(['last_physical_count_date' => '2026-09-27', 'alert_tags' => ['missing_in_physical_count']]), '2020-01-01', 2);
        $this->assertTrue($result['confirmed_missing']);
        $this->assertFalse($result['physical_count_overdue']);
        $this->assertSame('not_found', $result['verification_status']);
        $this->assertSame('2027-09-27', $result['verification_due_date']);
    }

    public function test_unknown_and_invalid_records_require_validation_instead_of_good_or_zero_age(): void
    {
        foreach ([null, 'invalid', '2026-02-30', '2027-01-01', '0000-00-00'] as $date) {
            $result = LifecycleEvidence::describe($this->facts(), $date, null);
            $this->assertFalse($result['age_known']);
            $this->assertFalse($result['condition_known']);
            $this->assertSame('Unknown', $result['recorded_condition']);
            $this->assertSame('needs_validation', $result['assessment_status']);
            $this->assertSame('unknown', $result['verification_status']);
        }
        $result = LifecycleEvidence::describe($this->facts(), '2020-01-01', 5, '2026-06-01', 'Semi-Annual');
        $this->assertSame('Unserviceable', $result['recorded_condition']);
        $this->assertSame('2026-12-01', $result['verification_due_date']);
    }

    public function test_record_discrepancies_are_identified_separately(): void
    {
        $result = LifecycleEvidence::describe($this->facts(['status_inconsistent_flag' => 1, 'location_mismatch_flag' => 1]), '2020-01-01', 2);
        $this->assertSame('Record discrepancy', $result['rule_evidence'][4]['category']);
        $this->assertStringContainsString('does not establish physical failure', $result['rule_evidence'][5]['detail']);
    }

    public function test_guard_rejects_wrong_inspection_dates_risk_condition_and_approval_claims(): void
    {
        $asset = ['risk_level' => 'replacement_due', 'recorded_condition' => 'Good', 'confirmed_missing' => false,
            'narrative_context' => ['linked_inspection' => ['inspection_assignment_id' => 12, 'status' => 'Completed'],
                'latest_review' => ['outcome' => 'continue_monitoring', 'next_review_date' => '2026-10-30']]];
        foreach (['Inspection #99 is completed.', 'Review on 2026-11-01.', 'Current risk is Normal.', 'Recorded condition is Poor.',
            'The asset is missing.', 'Replacement is approved.', 'The asset must be replaced.', 'Review on 10/30/2026.',
            'Next review is 2026-09-27.', 'Inspection #12 on 2026-10-30.', 'Latest decision is to recommend replacement.'] as $claim) {
            $this->assertFalse(LifecycleNarrativeGuard::supported($claim, $asset), $claim);
        }
        $this->assertTrue(LifecycleNarrativeGuard::supported('Current risk is Overdue. Inspection #12 is completed; next review 2026-10-30.', $asset));
        $asset['narrative_context']['linked_inspection']['status'] = 'Assigned';
        $this->assertFalse(LifecycleNarrativeGuard::supported('Inspection #12 is completed.', $asset));
    }

    public function test_normalizer_uses_recorded_decision_and_replaces_unsupported_claims(): void
    {
        $controller = app(AlertsController::class);
        $method = new \ReflectionMethod($controller, 'normalizeAiNarrativeResponse');
        $asset = ['life_percent' => 135, 'risk_level' => 'replacement_due', 'recommendation' => 'Inspect asset',
            'narrative_context' => ['latest_review' => ['outcome' => 'continue_monitoring', 'next_review_date' => '2026-10-30']]];
        $result = $method->invoke($controller, ['risk_escalation' => 'Current risk is Normal.', 'risk_basis' => 'Inspection #99 is completed.', 'recommendation' => 'Replacement is approved.'], $asset);
        $this->assertCount(3, $result['guarded_fields']);
        $this->assertStringNotContainsString('#99', $result['risk_basis']);
        $this->assertStringContainsString('continue monitoring', $result['recommendation']);
        $this->assertStringContainsString('2026-10-30', $result['recommendation']);
        $asset += ['assessment_status' => 'needs_validation', 'age_known' => false, 'condition_known' => false, 'validation_issues' => ['Acquisition date requires validation']];
        $result = $method->invoke($controller, ['risk_escalation' => 'Normal range.', 'risk_basis' => 'Good condition.'], $asset);
        $this->assertStringContainsString('Needs validation', $result['risk_escalation']);
        $this->assertStringNotContainsString('Good condition', $result['risk_basis']);
        $this->assertStringContainsString('Validate', $result['recommendation']);
    }
}
