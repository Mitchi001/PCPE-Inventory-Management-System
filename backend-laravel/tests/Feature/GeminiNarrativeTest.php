<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\AlertsController;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GeminiNarrativeTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config([
            'cache.default' => 'array',
            'services.ai_narratives.provider' => 'gemini',
            'services.gemini.enabled' => true,
            'services.gemini.api_key' => 'test-gemini-key',
            'services.gemini.model' => 'gemini-3.5-flash-lite',
        ]);
        Http::preventStrayRequests();
    }

    private function callController(string $method, mixed ...$args): mixed
    {
        $controller = app(AlertsController::class);
        return (new \ReflectionMethod($controller, $method))->invoke($controller, ...$args);
    }

    public function test_gemini_metadata_and_missing_key(): void
    {
        $meta = $this->callController('getAiAssistantMeta');
        $this->assertTrue($meta['enabled']);
        $this->assertSame('Google Gemini', $meta['provider']);
        $this->assertSame('gemini-3.5-flash-lite', $meta['model']);
        config(['services.gemini.api_key' => '']);
        $this->assertFalse($this->callController('isAiAssistantEnabled'));
        Http::assertNothingSent();
    }

    public function test_generation_uses_gemini_and_caches_its_narrative(): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response([
            'choices' => [['finish_reason' => 'stop', 'message' => ['content' => json_encode([
                'risk_escalation' => 'The asset remains at normal risk.',
                'risk_basis' => 'Useful life remains within the normal range.',
                'recommendation' => 'Continue routine monitoring.',
            ])]]],
        ])]);
        $asset = ['asset_id' => 1, 'life_percent' => 20, 'risk_level' => 'normal', 'recommendation' => 'Continue routine monitoring.'];
        $result = $this->callController('buildAiNarrative', $asset);
        $this->assertSame('gemini', $result['source']);
        $this->assertSame('gemini-3.5-flash-lite', $result['model']);
        $this->assertSame('Continue routine monitoring.', $result['recommendation']);
        $this->assertSame($result, $this->callController('buildAiNarrative', $asset));
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) =>
            $request->url() === 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
            && $request->hasHeader('Authorization', 'Bearer test-gemini-key')
            && !$request->hasHeader('X-GitHub-Api-Version')
            && $request['model'] === 'gemini-3.5-flash-lite'
            && $request['response_format']['type'] === 'json_schema'
            && $request['messages'][0]['role'] === 'system'
        );
    }

    public function test_narrative_receives_review_evidence_and_refreshes_when_evidence_changes(): void
    {
        Http::fake(['*' => Http::response(['choices' => [['finish_reason' => 'stop', 'message' => ['content' => json_encode([
            'risk_escalation' => 'The benchmark is exceeded but condition is recorded as Good.',
            'risk_basis' => 'Inspection #12 records normal operation.',
            'recommendation' => 'Continue monitoring until the scheduled review.',
        ])]]]])]);
        $asset = ['asset_id' => 1, 'life_percent' => 135, 'useful_life_years' => 5, 'condition_score' => 0,
            'risk_level' => 'replacement_due', 'last_physical_count_date' => null, 'effective_last_count_date' => '2020-01-01',
            'narrative_context' => [
                'latest_review' => ['review_id' => 2, 'outcome' => 'continue_monitoring', 'next_review_date' => '2026-10-30'],
                'linked_inspection' => ['inspection_assignment_id' => 12, 'status' => 'Completed'],
                'latest_completed_inspection' => ['inspection_id' => 1, 'inspection_assignment_id' => 12, 'inspection_date' => '2026-09-27', 'findings' => 'Operates normally'],
            ]];
        $this->callController('buildAiNarrative', $asset);
        Http::assertSent(function ($request) {
            $input = json_decode($request['messages'][1]['content'], true);
            return $input['lifecycle_evidence']['latest_review']['next_review_date'] === '2026-10-30'
                && $input['lifecycle_evidence']['latest_completed_inspection']['findings'] === 'Operates normally'
                && $input['risk_factors']['last_physical_count_date'] === null
                && $input['risk_factors']['verification_baseline_date'] === '2020-01-01';
        });
        $this->callController('buildAiNarrative', $asset);
        Http::assertSentCount(1);
        $asset['narrative_context']['latest_review']['next_review_date'] = '2026-11-15';
        $this->callController('buildAiNarrative', $asset);
        Http::assertSentCount(2);
        $asset['narrative_context']['latest_completed_inspection']['findings'] = 'Requires repair';
        $this->callController('buildAiNarrative', $asset);
        Http::assertSentCount(3);
        $asset['narrative_context']['linked_inspection']['status'] = 'Cancelled';
        $this->callController('buildAiNarrative', $asset);
        Http::assertSentCount(4);
    }

    public function test_empty_next_action_falls_back_to_the_latest_decision(): void
    {
        $result = $this->callController('normalizeAiNarrativeResponse', [], [
            'life_percent' => 135, 'risk_level' => 'replacement_due', 'recommendation' => 'Arrange inspection',
            'narrative_context' => ['latest_review' => ['outcome' => 'continue_monitoring', 'next_review_date' => '2099-10-30']],
        ]);
        $this->assertStringContainsString('continue monitoring', $result['recommendation']);
        $this->assertStringContainsString('2099-10-30', $result['recommendation']);
        $this->assertStringNotContainsString('Arrange inspection', $result['recommendation']);
    }

    public function test_truncated_response_is_rejected(): void
    {
        Http::fake(['*' => Http::response(['choices' => [[
            'finish_reason' => 'length', 'message' => ['content' => '{"risk_basis":"partial"}'],
        ]]])]);
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('empty or incomplete');
        $this->callController('requestAiNarrative', []);
    }

    public function test_malformed_response_is_rejected(): void
    {
        Http::fake(['*' => Http::response(['choices' => [[
            'finish_reason' => 'stop', 'message' => ['content' => 'not JSON'],
        ]]])]);
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('Invalid AI narrative JSON');
        $this->callController('requestAiNarrative', []);
    }

    public function test_provider_error_is_not_treated_as_a_narrative(): void
    {
        Http::fake(['*' => Http::response(['error' => ['message' => 'Quota exceeded']], 429)]);
        $this->expectException(\Illuminate\Http\Client\RequestException::class);
        $this->callController('requestAiNarrative', []);
    }
    public function test_custom_thresholds_are_in_prompt_and_rule_versions_invalidate_cached_narratives(): void
    {
        Http::fake(['generativelanguage.googleapis.com/*' => Http::response([
            'choices' => [['finish_reason' => 'stop', 'message' => ['content' => json_encode([
                'risk_escalation' => 'Review the asset based on the configured threshold.',
                'risk_basis' => 'Lifecycle threshold reached.', 'recommendation' => 'Arrange an inspection.',
            ])]]],
        ])]);
        $asset = ['asset_id' => 1, 'life_percent' => 70, 'risk_level' => 'near_eol', 'warning_threshold_percent' => 60, 'frequent_repair_threshold' => 2, 'repair_window_months' => 6, 'repair_count_window' => 2, 'lifecycle_rule_version' => 2, 'triggered_rules' => ['Lifecycle threshold reached']];
        $input = $this->callController('buildAiNarrativeInput', $asset);
        $this->assertSame('warning', $input['asset']['base_lifecycle_level_raw']);
        $this->assertSame(6, $input['rule_parameters']['repair_window_months']);
        $this->assertSame(2, $input['risk_factors']['repair_count_window']);
        $this->assertStringContainsString('threshold: 60 percent', $this->callController('getAiNarrativeSystemPrompt', $asset));
        $this->callController('buildAiNarrative', $asset);
        $this->callController('buildAiNarrative', $asset);
        Http::assertSentCount(1);
        $asset['lifecycle_rule_version'] = 3;
        $this->callController('buildAiNarrative', $asset);
        Http::assertSentCount(2);
    }

}
