<?php

namespace Tests\Feature;

use App\Services\LifecycleActionItems;
use App\Services\LifecycleEvidence;
use App\Http\Controllers\Api\AlertsController;
use Tests\TestCase;

class LifecycleActionItemsTest extends TestCase
{
    private function asset(): array
    {
        $this->travelTo(now()->setDate(2026, 9, 28)->startOfDay());
        $asset = ['life_percent' => 135, 'useful_life_years' => 5, 'risk_level' => 'replacement_due', 'date_added' => '2020-01-01',
            'condition_score' => 10, 'custody_json' => '{"location_assignment_type":"unclassified"}',
            'recommendation' => 'Prioritize lifecycle review.', 'triggered_rules' => ['Lifecycle threshold reached']];
        $asset = array_replace($asset, LifecycleEvidence::describe($asset, '2020-01-01', 1));
        $asset['narrative_context'] = ['latest_review' => ['outcome' => 'continue_monitoring', 'next_review_date' => '2026-10-30'],
            'latest_completed_inspection' => ['inspection_assignment_id' => 12, 'inspection_date' => '2026-09-27', 'findings' => 'Operates normally.']];
        return $asset;
    }

    public function test_monitoring_does_not_hide_verification_classification_or_condition_actions(): void
    {
        $asset = $this->asset();
        $this->assertSame('acquisition_date', $asset['verification_baseline_source']);
        $this->assertTrue($asset['condition_review_recommended']);
        $this->assertSame(['verification', 'location_type', 'condition'], array_column(LifecycleActionItems::forAsset($asset), 'id'));
        $response = (new \ReflectionMethod(AlertsController::class, 'normalizeAiNarrativeResponse'))->invoke(app(AlertsController::class), [
            'risk_escalation' => 'Age alone does not establish failure.', 'risk_basis' => 'Use the latest inspection evidence.', 'recommendation' => 'Only wait for the next review.',
        ], $asset);
        $this->assertStringContainsString('Arrange committee physical verification', $response['recommendation']);
        $this->assertStringContainsString("Set the asset's location use", $response['recommendation']);
        $this->assertStringContainsString('continue monitoring', $response['recommendation']);
        $this->assertStringContainsString('2026-10-30', $response['recommendation']);
    }

    public function test_condition_prompt_does_not_invent_a_rating_or_apply_to_young_assets(): void
    {
        $asset = $this->asset();
        $young = LifecycleEvidence::describe(array_replace($asset, ['life_percent' => 20]), '2025-09-28', 1);
        $this->assertFalse($young['condition_review_recommended']);
        $good = LifecycleEvidence::describe($asset, '2020-01-01', 2);
        $this->assertFalse($good['condition_review_recommended']);
        $this->assertSame('New', $asset['recorded_condition']);
        $this->assertSame('assessed', $asset['assessment_status']);
    }

    public function test_ai_cannot_clear_required_verification_and_fallback_explains_actions(): void
    {
        $asset = $this->asset();
        foreach (['Physical verification is complete.', 'Committee verification is no longer required.', 'Skip the committee verification.', 'No further actions are required.'] as $text) {
            $this->assertFalse(\App\Services\LifecycleNarrativeGuard::supported($text, $asset));
        }
        $this->assertTrue(\App\Services\LifecycleNarrativeGuard::supported('A completed technical inspection does not complete committee verification.', $asset));
        $response = (new \ReflectionMethod(AlertsController::class, 'normalizeAiNarrativeResponse'))->invoke(app(AlertsController::class), [
            'risk_escalation' => 'Age alone does not establish failure.', 'risk_basis' => 'Physical verification is complete.', 'recommendation' => 'No further actions are required.',
        ], $asset);
        $this->assertContains('risk_basis', $response['guarded_fields']);
        $this->assertStringContainsString('verification is overdue', $response['risk_basis']);
        $this->assertStringContainsString('Single location or Multiple locations', $response['risk_basis']);
        $this->assertStringContainsString('2026-10-30', $response['recommendation']);
        $prompt = (new \ReflectionMethod(AlertsController::class, 'getAiNarrativeSystemPrompt'))->invoke(app(AlertsController::class), $asset);
        $this->assertStringContainsString('outstanding_actions', $prompt);
        $this->assertStringContainsString('do not add, remove, waive or reassign', $prompt);
    }

    public function test_confirmed_absence_takes_priority_over_overdue_schedule(): void
    {
        $asset = $this->asset();
        $asset['confirmed_missing'] = true;
        $ids = array_column(LifecycleActionItems::forAsset($asset), 'id');
        $this->assertContains('missing', $ids);
        $this->assertNotContains('verification', $ids);
        $facts = LifecycleEvidence::describe($asset + ['last_physical_count_date' => '2026-09-27'], '2020-01-01', 1);
        $this->assertSame('physical_count', $facts['verification_baseline_source']);
    }
}
