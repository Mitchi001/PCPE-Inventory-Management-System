<?php

namespace Tests\Feature;

use App\Services\SharedReportReview;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SharedReportReviewTest extends TestCase
{
    private const URL = '/api/shared-unserviceable-reports';

    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, property_number TEXT, description TEXT, date_acquired TEXT, asset_value REAL, fund_source TEXT, status_id INTEGER, condition_rate_id INTEGER)',
            'CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, asset_id INTEGER, scanned_by_user_id INTEGER, observed_condition_rate_id INTEGER, remarks TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, inventory_count_id INTEGER, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, assigned_date TEXT, reason_for_inspection TEXT, priority TEXT, status TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY, inspection_assignment_id INTEGER)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, accountability_document_id INTEGER, status_id INTEGER)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)',
            'CREATE TABLE fund_source (fund_code TEXT, fund_name TEXT)',
            'CREATE TABLE system_settings (setting_key TEXT, setting_value TEXT)',
            'CREATE TABLE disposal (disposal_id INTEGER PRIMARY KEY, asset_id INTEGER, date_disposed TEXT)',
        ] as $sql) DB::statement($sql);
        (require database_path('migrations-history/pre-baseline/2026_09_20_000001_create_shared_unserviceable_reports.php'))->up();
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_reports', 'unserviceable_reports');
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_report_versions', 'unserviceable_report_versions');
        (require database_path('migrations-history/pre-baseline/2026_09_20_000003_create_report_inspection_assignment.php'))->up();
        foreach ([2 => 'Property Custodian', 3 => 'End User', 4 => 'Clerk Inventory', 5 => 'Inspector'] as $id => $role) {
            DB::table('user_type')->insert(['user_type_id' => $id, 'role' => $role]);
            DB::table('user')->insert(['user_id' => $id, 'user_type_id' => $id, 'status_id' => 16, 'first_name' => $role, 'last_name' => 'Fixture']);
        }
        DB::table('fund_source')->insert(['fund_code' => '01', 'fund_name' => 'General']);
        DB::table('system_settings')->insert(['setting_key' => 'campus_name', 'setting_value' => 'Campus']);
        DB::table('asset')->insert(['asset_id' => 1, 'property_number' => 'P1', 'asset_value' => 60000, 'date_acquired' => '2024-01-01', 'fund_source' => '01', 'status_id' => 1, 'condition_rate_id' => 2]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5, 'remarks' => 'Damaged']);
    }

    private function asRole(int $id): self
    {
        return $this->withSession(['user_id' => $id, 'user_type_id' => $id, 'user_type' => DB::table('user_type')->where('user_type_id', $id)->value('role')]);
    }

    private function draft(): array
    {
        return ['action' => 'submit', 'form_type' => 'ppe', 'as_at' => now()->toDateString(),
            'fields' => ['entity' => 'Campus', 'fund_cluster' => '01', 'accountable_officer' => 'Manual Officer', 'designation' => '', 'station' => 'Campus'],
            'items' => [['asset_id' => 1]], 'batch' => ['name' => 'Test batch', 'confirmed' => true]];
    }

    private function submitted(): array
    {
        return $this->asRole(4)->postJson(self::URL, $this->draft())->assertCreated()->json();
    }

    private function review(array $report, array $changes = []): array
    {
        return ['id' => $report['id'], 'version' => $report['version'], 'action' => 'review',
            'review_header' => ['accountable_officer' => 'Reviewed Officer', 'entity' => 'Reviewed Campus', 'designation' => 'Director'],
            'review_items' => [['asset_id' => 1, 'depreciation' => 1000, 'impairment' => 0]], ...$changes];
    }

    private function issued(int $document = 1, ?int $recipient = 3, int $asset = 1, int $issuance = 1): void
    {
        DB::table('accountability_document')->updateOrInsert(['accountability_document_id' => $document], ['issued_to_user_id' => $recipient]);
        DB::table('issuance')->insert(['issuance_id' => $issuance, 'asset_id' => $asset, 'accountability_document_id' => $document, 'status_id' => 2]);
    }

    public function test_group_and_server_prefill_use_unique_resolved_custody_and_preserve_manual_officer(): void
    {
        $this->issued();
        $this->issued(1, 3, 1, 2); // Two active records for the same person are one identity.
        $group = $this->asRole(4)->getJson(self::URL.'?mode=eligible')->assertOk()->json('automatic_groups.0');
        $this->assertSame(['state' => 'single', 'user_id' => 3, 'name' => 'End User Fixture'], $group['accountable_officer_suggestion']);
        $draft = $this->draft();
        $draft['fields']['accountable_officer'] = '';
        $saved = $this->postJson(self::URL, $draft)->assertCreated()->assertJsonPath('fields.accountable_officer', 'End User Fixture')->json();
        $this->assertSame(4, $saved['prepared_by']['user_id']);
        $this->asRole(2)->getJson(self::URL)->assertOk()->assertJsonCount(4, 'officers');
        DB::table('unserviceable_reports')->delete();
        $this->asRole(4)->postJson(self::URL, $this->draft())->assertCreated()->assertJsonPath('fields.accountable_officer', 'Manual Officer');
    }

    public function test_missing_dangling_incomplete_and_conflicting_custody_never_autofill(): void
    {
        $rows = [['asset_id' => 1], ['asset_id' => 2]];
        $review = app(SharedReportReview::class);
        $this->assertSame('missing', $review->suggestion($rows)['state']);
        $this->issued(1, 3);
        $this->assertSame('conflict', $review->suggestion($rows)['state']);
        $this->issued(2, 999, 1, 2);
        $this->assertSame('conflict', $review->suggestion([['asset_id' => 1]])['state']);
        DB::table('issuance')->where('issuance_id', 2)->update(['status_id' => 3]);
        DB::table('user')->where('user_id', 3)->update(['last_name' => '']);
        $this->assertSame('missing', $review->suggestion([['asset_id' => 1]])['state']);
        $draft = $this->draft();
        $draft['fields']['accountable_officer'] = '';
        $this->asRole(4)->postJson(self::URL, $draft)->assertUnprocessable();
        $this->assertDatabaseCount('unserviceable_reports', 0);
        DB::table('user')->where('user_id', 3)->update(['last_name' => 'Fixture']);
        $this->issued(3, 2, 1, 3);
        $this->assertSame('conflict', $review->suggestion([['asset_id' => 1]])['state']);
        $this->assertSame('conflict', $this->getJson(self::URL.'?mode=eligible')->json('automatic_groups.0.accountable_officer_suggestion.state'));
    }

    public function test_clerk_cannot_enter_finance_and_custodian_review_preserves_snapshot_and_history(): void
    {
        $draft = $this->draft();
        $draft['items'][0]['impairment'] = 0;
        $this->asRole(4)->postJson(self::URL, $draft)->assertUnprocessable();
        $report = $this->submitted();
        $this->postJson(self::URL, $this->review($report))->assertForbidden();
        $reviewed = $this->asRole(2)->postJson(self::URL, $this->review($report))->assertOk()
            ->assertJsonPath('status', 'submitted')->assertJsonPath('version', 2)->assertJsonPath('rows.0.carrying_amount', 59000)
            ->assertJsonPath('rows.0.impairment', 0)->assertJsonPath('custodian_review.reviewed_by', 2)
            ->assertJsonPath('custodian_review.accountable_officer_confirmed', true)->assertJsonPath('batch.accountable_officer', 'Reviewed Officer')->json();
        foreach (['asset_id', 'source_type', 'source_id', 'remarks', 'asset_value'] as $field) $this->assertSame($report['rows'][0][$field], $reviewed['rows'][0][$field]);
        $this->getJson(self::URL.'?id='.$report['id'].'&version=1')->assertOk()->assertJsonPath('fields.accountable_officer', 'Manual Officer')->assertJsonPath('rows.0.impairment', null);
        $this->assertDatabaseHas('unserviceable_report_versions', ['report_id' => $report['id'], 'version' => 2, 'action' => 'review', 'actor_id' => 2]);
    }

    public function test_review_requires_exact_membership_safe_values_version_and_allowed_stage(): void
    {
        $report = $this->submitted();
        $this->asRole(2);
        foreach ([
            ['review_items' => [['asset_id' => 999, 'impairment' => 0]]],
            ['review_items' => [['asset_id' => 1], ['asset_id' => 1]]],
            ['review_items' => [['asset_id' => 1, 'source_id' => 99]]],
            ['review_items' => [['asset_id' => 1, 'depreciation' => 60000, 'impairment' => 1]]],
            ['review_items' => [['asset_id' => 1, 'impairment' => -1]]],
            ['review_header' => ['accountable_officer' => '   ']],
            ['review_header' => ['accountable_officer' => 'Officer', 'station' => 'Tampered']],
        ] as $change) $this->postJson(self::URL, $this->review($report, $change))->assertUnprocessable();
        $this->postJson(self::URL, $this->review($report, ['version' => 0]))->assertConflict();
        $this->assertDatabaseHas('unserviceable_reports', ['version' => 1, 'status' => 'submitted']);
        $this->assertDatabaseCount('unserviceable_report_versions', 1);
        foreach (['draft', 'returned', 'inspection', 'finalized', 'completed', 'closed'] as $status) {
            DB::table('unserviceable_reports')->update(['status' => $status]);
            $this->postJson(self::URL, $this->review($report))->assertForbidden();
        }
    }

    public function test_financial_null_zero_omission_and_semi_depreciation_are_distinct(): void
    {
        $report = $this->submitted();
        $reviewed = $this->asRole(2)->postJson(self::URL, $this->review($report))->assertOk()->json();
        $preserved = $this->postJson(self::URL, $this->review($reviewed, ['review_items' => [['asset_id' => 1]], 'review_header' => ['accountable_officer' => 'Reviewed Officer', 'designation' => '']]))
            ->assertOk()->assertJsonPath('rows.0.depreciation', 1000)->assertJsonPath('rows.0.impairment', 0)->json();
        $cleared = $this->postJson(self::URL, $this->review($preserved, ['review_items' => [['asset_id' => 1, 'depreciation' => null, 'impairment' => null]]]))
            ->assertOk()->assertJsonPath('rows.0.carrying_amount', null)->assertJsonPath('rows.0.impairment', null)->json();
        $this->postJson(self::URL, $this->review($cleared, ['review_items' => [['asset_id' => 1, 'depreciation' => 0, 'impairment' => 0]]]))
            ->assertOk()->assertJsonPath('rows.0.carrying_amount', 60000);
        DB::table('unserviceable_reports')->delete();
        DB::table('asset')->update(['asset_value' => 18000]);
        $draft = [...$this->draft(), 'form_type' => 'semi'];
        $semi = $this->asRole(4)->postJson(self::URL, $draft)->assertCreated()->json();
        $this->asRole(2)->postJson(self::URL, $this->review($semi, ['review_items' => [['asset_id' => 1, 'depreciation' => 900, 'impairment' => 0]]]))
            ->assertOk()->assertJsonPath('rows.0.depreciation', null)->assertJsonPath('rows.0.carrying_amount', 18000);
    }

    public function test_review_with_accept_is_atomic_on_inspector_failure_and_with_finalize_on_evidence_failure(): void
    {
        $report = $this->submitted();
        $payload = $this->review($report, ['action' => 'accept', 'inspector_id' => 999, 'instructions' => 'Verify']);
        $this->asRole(2)->postJson(self::URL, $payload)->assertUnprocessable();
        $this->assertSame($report['rows'], json_decode(DB::table('unserviceable_reports')->value('snapshot'), true)['rows']);
        $this->assertDatabaseCount('unserviceable_report_versions', 1);
        $accepted = $this->postJson(self::URL, [...$payload, 'inspector_id' => 5])->assertOk()
            ->assertJsonPath('rows.0.carrying_amount', 59000)->assertJsonPath('custodian_review.action', 'accept')->json();
        $snapshot = $accepted;
        $snapshot['status'] = 'inspected';
        $snapshot['rows'][0]['inspected_by'] = 5;
        $snapshot['rows'][0]['inspector_condition_id'] = 5;
        DB::table('inspection_assignment')->update(['status' => 'Completed']);
        DB::table('unserviceable_reports')->update(['status' => 'inspected', 'snapshot' => json_encode($snapshot)]);
        $this->postJson(self::URL, $this->review($accepted, ['action' => 'finalize', 'signatories' => [], 'batch' => ['name' => 'Test batch', 'confirmed' => true],
            'review_items' => [['asset_id' => 1, 'depreciation' => 2000, 'impairment' => 0]]]))->assertConflict();
        $this->assertSame(1000, json_decode(DB::table('unserviceable_reports')->value('snapshot'), true)['rows'][0]['depreciation']);
        $this->assertDatabaseCount('unserviceable_report_versions', 2);
        DB::table('asset')->update(['condition_rate_id' => 5, 'status_id' => 4]);
        $this->postJson(self::URL, $this->review($accepted, ['action' => 'finalize', 'signatories' => [], 'batch' => ['name' => 'Test batch', 'confirmed' => true],
            'review_items' => [['asset_id' => 1, 'depreciation' => 2000, 'impairment' => 0]]]))->assertOk()->assertJsonPath('rows.0.carrying_amount', 58000)->assertJsonPath('custodian_review.action', 'finalize');
    }

    public function test_returned_clerk_correction_preserves_reviewed_header_values_and_signatories_but_new_basis_clears_finance(): void
    {
        $report = $this->submitted();
        $reviewed = $this->asRole(2)->postJson(self::URL, $this->review($report))->assertOk()->json();
        $returned = $this->postJson(self::URL, ['id' => $report['id'], 'version' => $reviewed['version'], 'action' => 'return', 'reason' => 'Correct observations'])->assertOk()->json();
        $snapshot = json_decode(DB::table('unserviceable_reports')->value('snapshot'), true);
        $snapshot['fields']['approved_by'] = 'Existing Approver';
        DB::table('unserviceable_reports')->update(['snapshot' => json_encode($snapshot)]);
        $payload = [...$this->draft(), 'id' => $report['id'], 'version' => $returned['version']];
        $payload['fields']['accountable_officer'] = 'Reviewed Officer';
        $saved = $this->asRole(4)->postJson(self::URL, $payload)->assertOk()->assertJsonPath('rows.0.depreciation', 1000)
            ->assertJsonPath('rows.0.impairment', 0)->assertJsonPath('fields.designation', 'Director')->assertJsonPath('fields.approved_by', 'Existing Approver')
            ->assertJsonPath('custodian_review.reviewed_by', 2)->json();
        $returned = $this->asRole(2)->postJson(self::URL, ['id' => $report['id'], 'version' => $saved['version'], 'action' => 'return', 'reason' => 'New cost'])->assertOk()->json();
        $payload['version'] = $returned['version'];
        $payload['items'][0] = ['asset_id' => 1, 'depreciation' => 2000];
        $this->asRole(4)->postJson(self::URL, $payload)->assertUnprocessable();
        $payload['items'][0] = ['asset_id' => 1, 'depreciation' => 1000, 'impairment' => 0];
        DB::table('asset')->update(['asset_value' => 55000]);
        $this->postJson(self::URL, $payload)->assertOk()->assertJsonPath('rows.0.depreciation', null)->assertJsonPath('rows.0.impairment', null)->assertJsonMissingPath('rows.0.financial_review');
    }

    public function test_currency_rounding_accepts_exact_cost_and_rejects_one_cent_excess(): void
    {
        DB::table('asset')->update(['asset_value' => 50000.02]);
        $report = $this->submitted();
        $reviewed = $this->asRole(2)->postJson(self::URL, $this->review($report,
            ['review_items' => [['asset_id' => 1, 'depreciation' => 50000.01, 'impairment' => 0.01]]]))
            ->assertOk()->assertJsonPath('rows.0.carrying_amount', 0)->json();
        $this->postJson(self::URL, $this->review($reviewed, ['review_items' => [['asset_id' => 1, 'depreciation' => 50000.01, 'impairment' => 0.02]]]))->assertUnprocessable();
        $this->assertDatabaseHas('unserviceable_reports', ['version' => 2]);
        $this->postJson(self::URL, $this->review($reviewed, ['review_items' => [['asset_id' => 1, 'depreciation' => 1.235, 'impairment' => 0]]]))
            ->assertOk()->assertJsonPath('rows.0.depreciation', 1.24)->assertJsonPath('rows.0.carrying_amount', 49998.78);
    }

    public function test_changed_acquisition_basis_rejects_review_atomically_and_inspected_review_keeps_evidence(): void
    {
        $report = $this->submitted();
        DB::table('asset')->update(['asset_value' => 55000]);
        $this->asRole(2)->postJson(self::URL, $this->review($report))->assertConflict();
        $this->assertDatabaseHas('unserviceable_reports', ['version' => 1]);
        $this->assertDatabaseCount('unserviceable_report_versions', 1);
        $this->assertSame('Manual Officer', json_decode(DB::table('unserviceable_reports')->value('snapshot'), true)['fields']['accountable_officer']);
        $report['status'] = 'inspected';
        $report['rows'][0]['inspection_assignment_id'] = 88;
        $report['rows'][0]['inspector_condition_id'] = 5;
        $report['rows'][0]['inspected_by'] = 5;
        $report['rows'][0]['appraised_value'] = 500;
        $report['rows'][0]['disposal_case_id'] = 99;
        $report['excluded_rows'] = [['asset_id' => 2, 'outcome' => 'serviceable']];
        $report['outcome_separation'] = ['separated_by' => 2, 'reason' => 'Serviceable removed'];
        DB::table('unserviceable_reports')->update(['status' => 'inspected', 'snapshot' => json_encode($report)]);
        $reviewed = $this->postJson(self::URL, $this->review($report, ['review_items' => [['asset_id' => 1, 'depreciation' => null, 'impairment' => null]]]))
            ->assertOk()->assertJsonPath('status', 'inspected')->assertJsonPath('rows.0.appraised_value', 500)->assertJsonPath('rows.0.disposal_case_id', 99)->json();
        $this->assertSame($report['excluded_rows'], $reviewed['excluded_rows']);
        $this->assertSame($report['outcome_separation'], $reviewed['outcome_separation']);
        $this->assertSame(88, $reviewed['rows'][0]['inspection_assignment_id']);
        $this->assertSame($report['rows'][0]['source_id'], $reviewed['rows'][0]['source_id']);
    }
}
