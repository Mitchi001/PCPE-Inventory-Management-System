<?php
namespace Tests\Feature;

use App\Services\AssetDisposalPlan;
use App\Services\DisposalWorkflow;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class UnserviceableReportTest extends TestCase
{
    private const URL = '/api/unserviceable-reports';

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
            'CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, asset_id INTEGER, scanned_by_user_id INTEGER, observed_condition_rate_id INTEGER, remarks TEXT, disposal_verification_status TEXT)',
            'CREATE TABLE disposal_case (disposal_case_id INTEGER PRIMARY KEY, asset_id INTEGER, source TEXT, source_reference_id INTEGER, status TEXT, inspector_findings TEXT, validation_remarks TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, inventory_count_id INTEGER, assigned_to_user_id INTEGER, status TEXT, updated_at TEXT)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY, asset_id INTEGER, inspection_assignment_id INTEGER, inspector_user_id INTEGER, inspection_date TEXT, observed_condition_rate_id INTEGER, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER, findings TEXT, unserviceable_reason TEXT, appraised_value REAL)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER)',
            'CREATE TABLE disposal_type (disposal_type_id INTEGER PRIMARY KEY, mode_of_disposal TEXT)',
            'CREATE TABLE disposal (disposal_id INTEGER PRIMARY KEY, disposal_type_id INTEGER, asset_id INTEGER, date_disposed TEXT, reference_number TEXT, method_details TEXT, or_number TEXT, sale_amount REAL)',
            'CREATE TABLE fund_source (fund_code TEXT, fund_name TEXT)',
            'CREATE TABLE system_settings (setting_key TEXT, setting_value TEXT)',
        ] as $sql) DB::statement($sql);
        (require database_path('migrations-history/pre-baseline/2026_09_20_000001_create_shared_unserviceable_reports.php'))->up();
        Schema::rename('shared_unserviceable_reports', 'unserviceable_reports');
        Schema::rename('shared_unserviceable_report_versions', 'unserviceable_report_versions');
        (require database_path('migrations-history/pre-baseline/2026_09_20_000003_create_report_inspection_assignment.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_20_000002_create_asset_disposal_plan.php'))->up();
        DB::table('fund_source')->insert(['fund_code' => '01', 'fund_name' => 'General Fund']);
        DB::table('system_settings')->insert(['setting_key' => 'campus_name', 'setting_value' => 'Campus']);
        foreach ([2 => 'Property Custodian', 3 => 'End User', 4 => 'Clerk Inventory', 5 => 'Inspector'] as $id => $role) {
            DB::table('user_type')->insert(['user_type_id' => $id, 'role' => $role]);
            DB::table('user')->insert(['user_id' => $id, 'user_type_id' => $id, 'status_id' => 16, 'first_name' => $role, 'last_name' => 'Fixture']);
        }
        DB::table('user')->insert(['user_id' => 6, 'user_type_id' => 2, 'status_id' => 16, 'first_name' => 'Other', 'last_name' => 'Custodian']);
        foreach ([1, 2, 3] as $id) {
            DB::table('asset')->insert(['asset_id' => $id, 'property_number' => 'P'.$id, 'description' => 'Original '.$id, 'date_acquired' => '2024-01-01', 'asset_value' => 60000, 'fund_source' => '01', 'status_id' => $id === 3 ? 7 : 4, 'condition_rate_id' => 5]);
            DB::table('inspection_assignment')->insert(['inspection_assignment_id' => $id, 'asset_id' => $id, 'inventory_count_id' => $id === 2 ? 10 : null, 'assigned_to_user_id' => 5, 'status' => 'Completed']);
            DB::table('inspection_record')->insert(['inspection_id' => $id, 'asset_id' => $id, 'inspection_assignment_id' => $id, 'inspector_user_id' => 5, 'inspection_date' => '2025-01-01', 'observed_condition_rate_id' => 5, 'identity_verified' => 1, 'location_verified' => 1, 'condition_verified' => 1, 'findings' => 'Verified damage', 'unserviceable_reason' => 'Beyond repair', 'appraised_value' => 100]);
        }
        DB::table('inventory_count')->insert(['inventory_count_id' => 10, 'asset_id' => 2, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5, 'disposal_verification_status' => 'inspector_reviewed']);
        DB::table('disposal_case')->insert([['disposal_case_id' => 1, 'asset_id' => 1, 'source' => 'return_inspection', 'source_reference_id' => 1, 'status' => 'inspector_reviewed'], ['disposal_case_id' => 3, 'asset_id' => 3, 'source' => 'return_inspection', 'source_reference_id' => 3, 'status' => 'disposed']]);
        DB::table('disposal_type')->insert(['disposal_type_id' => 1, 'mode_of_disposal' => 'Sale']);
        DB::table('disposal')->insert(['disposal_id' => 1, 'asset_id' => 3, 'disposal_type_id' => 1, 'date_disposed' => '2025-02-01', 'reference_number' => 'DIS-1', 'or_number' => 'OR-1', 'sale_amount' => 500]);
    }

    private function actor(int $id): self
    {
        $user = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->where('user_id', $id)->first();
        return $this->withSession(['user_id' => $id, 'user_type' => $user->role, 'user_type_id' => $user->user_type_id]);
    }

    private function payload(int $asset = 1, string $action = 'submit'): array
    {
        return ['action' => $action, 'form_type' => 'ppe', 'as_at' => now()->toDateString(), 'fields' => ['entity' => 'Campus', 'fund_cluster' => '01', 'accountable_officer' => 'Officer', 'designation' => 'Director', 'station' => 'Campus'], 'batch' => ['name' => 'Return review', 'confirmed' => true], 'items' => [['asset_id' => $asset, 'source_type' => $asset === 2 ? 'inventory_count' : 'disposal_case', 'source_id' => $asset === 2 ? 10 : $asset]]];
    }

    public function test_return_report_uses_normal_review_and_finalization_with_original_verified_inspection(): void
    {
        $report = $this->actor(2)->postJson(self::URL, $this->payload())->assertCreated()->assertJsonPath('status', 'submitted')->json();
        $this->assertSame([], app(AssetDisposalPlan::class)->reports(1, 'disposal_case', 1));
        $this->getJson(self::URL.'?mode=eligible')->assertOk()->assertJsonCount(1, 'automatic_groups');
        $accepted = $this->postJson(self::URL, ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'reuse_existing' => true, 'instructions' => 'Review original assessment'])->assertOk()->assertJsonPath('status', 'inspected')->assertJsonPath('rows.0.inspected_by', 5)->json();
        $this->assertDatabaseCount('inspection_assignment', 3);
        $this->assertDatabaseHas('report_inspection_assignment', ['report_id' => $report['id'], 'inspection_assignment_id' => 1]);
        $this->actor(5)->getJson(self::URL.'?id='.$report['id'])->assertOk();
        $final = $this->actor(2)->postJson(self::URL, ['id' => $report['id'], 'version' => $accepted['version'], 'action' => 'finalize', 'signatories' => [], 'batch' => $this->payload()['batch']])->assertOk()->assertJsonPath('status', 'finalized')->json();
        $this->assertCount(1, app(AssetDisposalPlan::class)->reports(1, 'disposal_case', 1));
        $this->assertDatabaseCount('unserviceable_report_versions', 3);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 4]);
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => $final['version'], 'action' => 'complete'])->assertUnprocessable();
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 7]);
        DB::table('disposal')->insert(['disposal_id' => 2, 'asset_id' => 1, 'disposal_type_id' => 1, 'date_disposed' => '2025-02-02', 'reference_number' => 'DIS-2', 'or_number' => 'ACTUAL', 'sale_amount' => 25]);
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => $final['version'], 'action' => 'complete'])->assertOk()->assertJsonPath('status', 'completed')->assertJsonPath('rows.0.or_number', 'ACTUAL');
    }

    public function test_older_inventory_inspection_can_use_same_workflow_without_reassigning_completed_inspection(): void
    {
        $report = $this->actor(2)->postJson(self::URL, $this->payload(2))->assertCreated()->assertJsonPath('rows.0.source_id', 10)->json();
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'reuse_existing' => true, 'instructions' => 'Use completed assessment'])->assertOk()->assertJsonPath('status', 'inspected')->assertJsonPath('rows.0.inspection_assignment_id', 2);
    }

    public function test_return_assessment_cannot_be_reused_without_consent_or_after_source_changes(): void
    {
        $report = $this->actor(2)->postJson(self::URL, $this->payload())->assertCreated()->json();
        $accept = ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'instructions' => 'Use completed assessment'];
        $this->postJson(self::URL, $accept)->assertConflict();
        DB::table('inspection_record')->where('inspection_id', 1)->update(['identity_verified' => 0]);
        $this->postJson(self::URL, [...$accept, 'reuse_existing' => true])->assertConflict();
        DB::table('inspection_record')->where('inspection_id', 1)->update(['identity_verified' => 1, 'findings' => 'Changed assessment']);
        $this->postJson(self::URL, [...$accept, 'reuse_existing' => true])->assertConflict();
        $this->assertDatabaseCount('report_inspection_assignment', 0);
        $this->assertDatabaseHas('unserviceable_reports', ['id' => $report['id'], 'version' => 1, 'status' => 'submitted']);
    }

    public function test_completed_disposal_capture_uses_actual_evidence_without_inventing_approval_history(): void
    {
        $this->actor(2)->getJson(self::URL.'?mode=eligible&stage=disposed')->assertOk()->assertJsonCount(1, 'automatic_groups')->assertJsonPath('rows.0.asset_id', 3);
        $data = $this->payload(3, 'archive_completed');
        $data['items'][0] += ['depreciation' => 10000, 'impairment' => 0, 'or_number' => 'FAKE', 'sale_amount' => 999999];
        $report = $this->postJson(self::URL, $data)->assertCreated()->assertJsonPath('status', 'completed')->assertJsonPath('stage', 'disposed')->assertJsonPath('rows.0.or_number', 'OR-1')->assertJsonPath('rows.0.sale_amount', 500)->assertJsonPath('rows.0.carrying_amount', 50000)->assertJsonPath('rows.0.inspected_by', 5)->json();
        $this->assertArrayNotHasKey('acceptance', $report);
        $this->assertArrayNotHasKey('custodian_review', $report);
        $this->assertDatabaseHas('unserviceable_report_versions', ['report_id' => $report['id'], 'action' => 'archive_completed']);
        $this->assertSame([], app(AssetDisposalPlan::class)->reports(3, 'disposal_case', 3));
        $this->getJson(self::URL.'?mode=disposal-summary')->assertOk()->assertJsonCount(1, 'rows')->assertJsonCount(1, 'rows.0.reports')->assertJsonPath('rows.0.reports.0.kind', 'workflow');
        $this->postJson(self::URL, $data)->assertConflict();
        $this->assertDatabaseCount('unserviceable_reports', 1);
    }

    public function test_completed_capture_checks_disposal_date_and_cannot_convert_pending_assets_to_disposed(): void
    {
        $data = $this->payload(3, 'archive_completed');
        $data['as_at'] = '2025-01-31';
        $this->actor(2)->postJson(self::URL, $data)->assertUnprocessable();
        $this->postJson(self::URL, $this->payload(1, 'archive_completed'))->assertConflict();
        DB::table('disposal')->where('asset_id', 3)->delete();
        $this->postJson(self::URL, $this->payload(3, 'archive_completed'))->assertConflict();
        $this->assertDatabaseCount('unserviceable_reports', 0);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 4]);
    }

    public function test_preparation_requires_source_identity_and_rejects_forged_or_stale_evidence(): void
    {
        $data = $this->payload();
        $data['items'][0]['source_id'] = 3;
        $this->actor(2)->postJson(self::URL, $data)->assertConflict();
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 9, 'asset_id' => 1, 'assigned_to_user_id' => 5, 'status' => 'Assigned']);
        $this->postJson(self::URL, $this->payload())->assertConflict();
        $this->assertDatabaseCount('unserviceable_reports', 0);
    }

    public function test_custodian_cannot_take_over_another_preparers_draft_and_permissions_are_enforced(): void
    {
        $report = $this->actor(2)->postJson(self::URL, $this->payload(1, 'save'))->assertCreated()->assertJsonPath('workflow.can_edit_draft', true)->json();
        $this->actor(6)->getJson(self::URL.'?id='.$report['id'])->assertOk()->assertJsonPath('workflow.can_edit_draft', false);
        $this->getJson(self::URL)->assertOk()->assertJsonPath('reports.0.can_edit_draft', false);
        $this->postJson(self::URL, [...$this->payload(), 'id' => $report['id'], 'version' => 1])->assertForbidden();
        DB::statement('CREATE TABLE user_feature_permission (user_id INTEGER, page TEXT, enabled INTEGER)');
        DB::table('user_feature_permission')->insert(['user_id' => 6, 'page' => 'issuance', 'enabled' => 0]);
        $this->getJson(self::URL.'?mode=eligible')->assertForbidden();
        $this->postJson(self::URL, $this->payload(3, 'archive_completed'))->assertForbidden();
    }

    public function test_legacy_preparation_does_not_bypass_committee_findings_and_wrong_roles_cannot_archive(): void
    {
        DB::statement('CREATE TABLE inventory_physical_verification (verification_id INTEGER PRIMARY KEY, asset_id INTEGER)');
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 2]);
        DB::table('disposal_case')->where('disposal_case_id', 1)->update(['source' => 'inventory_verification']);
        $this->actor(2)->getJson(self::URL.'?mode=eligible')->assertOk()->assertJsonCount(0, 'rows');
        $this->actor(4)->postJson(self::URL, $this->payload(3, 'archive_completed'))->assertForbidden();
        $this->actor(3)->getJson(self::URL)->assertForbidden();
    }

    public function test_old_shared_url_is_an_alias_and_old_standalone_payload_cannot_skip_workflow(): void
    {
        $data = $this->payload();
        unset($data['action']);
        $this->actor(2)->postJson(self::URL, $data)->assertUnprocessable();
        $report = $this->postJson('/api/shared-unserviceable-reports', $this->payload())->assertCreated()->json();
        DB::table('asset')->where('asset_id', 1)->update(['description' => 'Changed master record']);
        $this->getJson(self::URL.'?id='.$report['id'])->assertOk()->assertJsonPath('rows.0.description', 'Original 1');
        $this->getJson(self::URL)->assertOk()->assertJsonCount(1, 'reports');
        $this->assertFalse(Schema::hasTable('shared_unserviceable_reports'));
    }

    public function test_return_disposal_completion_rechecks_assessment_after_linking_the_finalized_report(): void
    {
        $report = $this->actor(2)->postJson(self::URL, $this->payload())->assertCreated()->json();
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'reuse_existing' => true, 'instructions' => 'Review original assessment'])->assertOk();
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 2, 'action' => 'finalize', 'signatories' => [], 'batch' => $this->payload()['batch']])->assertOk();
        $plans = app(AssetDisposalPlan::class);
        $plans->save(Request::create('/', 'POST', ['approved_method' => 'Sale', 'report_key' => 'unserviceable_reports:'.$report['id']]), 1, 'disposal_case', 1, 2);
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 5]);
        DB::table('disposal_case')->where('disposal_case_id', 1)->update(['status' => 'candidate']);
        $this->assertTrue(app(DisposalWorkflow::class)->completionReadiness('disposal_case', 1)['can_complete']);
        DB::transaction(fn () => $plans->validateCompletion('disposal_case', 1, 'Sale'));
        DB::table('inspection_record')->where('inspection_id', 1)->update(['findings' => 'Revised assessment after plan approval']);
        $this->assertContains('stale_evidence', array_column(app(DisposalWorkflow::class)->completionReadiness('disposal_case', 1)['blockers'], 'code'));
        try {
            DB::transaction(fn () => $plans->validateCompletion('disposal_case', 1, 'Sale'));
            $this->fail('A changed assessment must stop actual disposal.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            $this->assertSame(409, $e->getStatusCode());
        }
        DB::table('inspection_record')->where('inspection_id', 1)->update(['findings' => 'Verified damage']);
        DB::table('disposal_case')->insert(['disposal_case_id' => 9, 'asset_id' => 1, 'source' => 'return_inspection', 'source_reference_id' => 1, 'status' => 'inspector_reviewed']);
        $this->assertContains('stale_evidence', array_column(app(DisposalWorkflow::class)->completionReadiness('disposal_case', 1)['blockers'], 'code'));
        try {
            DB::transaction(fn () => $plans->validateCompletion('disposal_case', 1, 'Sale'));
            $this->fail('A superseded source must stop actual disposal.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            $this->assertSame(409, $e->getStatusCode());
        }
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 5]);
        $this->assertDatabaseMissing('disposal', ['asset_id' => 1]);
    }

    public function test_old_return_plan_without_matching_canonical_finalized_report_cannot_complete_disposal(): void
    {
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 5]);
        DB::table('disposal_case')->where('disposal_case_id', 1)->update(['status' => 'candidate']);
        DB::table('asset_disposal_plan')->insert(['asset_id' => 1, 'source_type' => 'disposal_case', 'source_id' => 1, 'method' => 'Sale', 'report_reference' => 'OLD-STANDALONE-1', 'report_snapshot' => '{"stage":"candidate"}', 'recorded_by' => 2, 'created_at' => now(), 'updated_at' => now()]);
        $original = DB::table('asset_disposal_plan')->first();
        $this->assertSame(['report_not_finalized'], array_column(app(DisposalWorkflow::class)->completionReadiness('disposal_case', 1)['blockers'], 'code'));
        try {
            DB::transaction(fn () => app(AssetDisposalPlan::class)->validateCompletion('disposal_case', 1, 'Sale'));
            $this->fail('An old standalone reference must be relinked to a reviewed workflow report.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            $this->assertSame(422, $e->getStatusCode());
        }
        $this->assertEquals($original, DB::table('asset_disposal_plan')->first());
        $this->assertDatabaseMissing('disposal', ['asset_id' => 1]);
    }

    public function test_stale_finalized_return_report_can_be_corrected_and_requires_relinking_the_latest_version(): void
    {
        $report = $this->actor(2)->postJson(self::URL, $this->payload())->assertCreated()->json();
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'reuse_existing' => true, 'instructions' => 'Use completed assessment'])->assertOk();
        $original = $this->postJson(self::URL, ['id' => $report['id'], 'version' => 2, 'action' => 'finalize', 'signatories' => [], 'batch' => $this->payload()['batch']])->assertOk()->json();
        $plans = app(AssetDisposalPlan::class);
        $approval = Request::create('/', 'POST', ['approved_method' => 'Sale', 'report_key' => 'unserviceable_reports:'.$report['id']]);
        $plans->save($approval, 1, 'disposal_case', 1, 2);
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 5]);
        DB::table('disposal_case')->where('disposal_case_id', 1)->update(['status' => 'candidate']);
        DB::table('inspection_record')->where('inspection_id', 1)->update(['findings' => 'Corrected completed assessment']);
        $this->getJson(self::URL.'?id='.$report['id'])->assertOk()->assertJsonPath('workflow.can_return_for_correction', true);
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 3, 'action' => 'return', 'reason' => 'Refresh the corrected assessment'])->assertOk()->assertJsonPath('status', 'returned');
        $this->assertSame(['report_not_finalized'], array_column(app(DisposalWorkflow::class)->completionReadiness('disposal_case', 1)['blockers'], 'code'));
        $this->postJson(self::URL, [...$this->payload(1, 'save'), 'id' => $report['id'], 'version' => 4])->assertOk()->assertJsonPath('status', 'draft');
        $this->postJson(self::URL, [...$this->payload(), 'id' => $report['id'], 'version' => 5])->assertOk()->assertJsonPath('status', 'submitted');
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 6, 'action' => 'accept', 'inspector_id' => 5, 'reuse_existing' => true, 'instructions' => 'Review the corrected assessment'])->assertOk()->assertJsonPath('rows.0.inspection_findings', 'Corrected completed assessment');
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 7, 'action' => 'finalize', 'signatories' => [], 'batch' => $this->payload()['batch']])->assertOk()->assertJsonPath('version', 8);
        $this->assertSame(['report_plan_changed'], array_column(app(DisposalWorkflow::class)->completionReadiness('disposal_case', 1)['blockers'], 'code'));
        try {
            DB::transaction(fn () => $plans->validateCompletion('disposal_case', 1, 'Sale'));
            $this->fail('The method approval must be relinked to the corrected finalized version.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            $this->assertSame(409, $e->getStatusCode());
        }
        $plans->save($approval, 1, 'disposal_case', 1, 2);
        $this->assertTrue(app(DisposalWorkflow::class)->completionReadiness('disposal_case', 1)['can_complete']);
        DB::transaction(fn () => $plans->validateCompletion('disposal_case', 1, 'Sale'));
        $this->getJson(self::URL.'?id='.$report['id'].'&version=3')->assertOk()->assertJsonPath('rows.0.inspection_findings', $original['rows'][0]['inspection_findings'])->assertJsonPath('workflow.is_historical', true);
        $this->assertDatabaseCount('report_inspection_assignment', 1);
        $this->assertDatabaseMissing('disposal', ['asset_id' => 1]);
    }

    public function test_finalized_report_with_any_actual_disposal_cannot_be_returned_for_correction(): void
    {
        $report = $this->actor(2)->postJson(self::URL, $this->payload())->assertCreated()->json();
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'reuse_existing' => true, 'instructions' => 'Use completed assessment'])->assertOk();
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 2, 'action' => 'finalize', 'signatories' => [], 'batch' => $this->payload()['batch']])->assertOk();
        DB::table('disposal')->insert(['disposal_id' => 2, 'asset_id' => 1, 'disposal_type_id' => 1, 'date_disposed' => '2025-02-02', 'reference_number' => 'ACTUAL']);
        $this->getJson(self::URL.'?id='.$report['id'])->assertOk()->assertJsonPath('workflow.can_return_for_correction', false);
        $this->postJson(self::URL, ['id' => $report['id'], 'version' => 3, 'action' => 'return', 'reason' => 'Cannot rewrite actual history'])->assertConflict();
        $this->assertDatabaseHas('unserviceable_reports', ['id' => $report['id'], 'status' => 'finalized', 'version' => 3]);
        $this->assertDatabaseHas('disposal', ['asset_id' => 1, 'reference_number' => 'ACTUAL']);
    }

    public function test_inactive_original_inspector_can_be_retained_only_for_the_current_verified_completed_assessment(): void
    {
        DB::table('user')->where('user_id', 5)->update(['status_id' => 17]);
        DB::table('user')->insert(['user_id' => 7, 'user_type_id' => 5, 'status_id' => 17, 'first_name' => 'Unrelated', 'last_name' => 'Inactive']);
        $report = $this->actor(2)->postJson(self::URL, $this->payload())->assertCreated()->json();
        $this->getJson(self::URL.'?mode=inspectors')->assertOk()->assertJsonCount(0, 'inspectors');
        $this->getJson(self::URL.'?mode=inspectors&report_id='.$report['id'])->assertOk()->assertJsonCount(1, 'inspectors')->assertJsonPath('inspectors.0.user_id', 5)->assertJsonPath('inspectors.0.is_active', false)->assertJsonPath('inspectors.0.reuse_only', true);
        $accept = ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'instructions' => 'Retain original completed assessment'];
        $this->postJson(self::URL, $accept)->assertUnprocessable();
        $this->postJson(self::URL, [...$accept, 'inspector_id' => 7, 'reuse_existing' => true])->assertUnprocessable();
        $this->postJson(self::URL, [...$accept, 'reuse_existing' => true])->assertOk()->assertJsonPath('status', 'inspected')->assertJsonPath('rows.0.inspected_by', 5);
        $this->assertDatabaseCount('inspection_assignment', 3);
        $this->assertDatabaseHas('user', ['user_id' => 5, 'status_id' => 17]);
        $newWork = $this->actor(4)->postJson(self::URL, $this->payload(2))->assertCreated()->json();
        $this->actor(2)->postJson(self::URL, ['id' => $newWork['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'reuse_existing' => true, 'instructions' => 'Cannot assign new work to a disabled inspector'])->assertUnprocessable();
        $this->assertDatabaseCount('inspection_assignment', 3);
    }

    public function test_legacy_batches_split_by_original_inspector_and_manual_mixed_submission_is_rejected(): void
    {
        DB::table('user')->insert(['user_id' => 7, 'user_type_id' => 5, 'status_id' => 16, 'first_name' => 'Other', 'last_name' => 'Inspector']);
        DB::table('asset')->insert(['asset_id' => 4, 'property_number' => 'P4', 'description' => 'Another returned asset', 'date_acquired' => '2024-01-01', 'asset_value' => 60000, 'fund_source' => '01', 'status_id' => 4, 'condition_rate_id' => 5]);
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 4, 'asset_id' => 4, 'assigned_to_user_id' => 7, 'status' => 'Completed']);
        DB::table('inspection_record')->insert(['inspection_id' => 4, 'asset_id' => 4, 'inspection_assignment_id' => 4, 'inspector_user_id' => 7, 'inspection_date' => '2025-01-01', 'observed_condition_rate_id' => 5, 'identity_verified' => 1, 'location_verified' => 1, 'condition_verified' => 1, 'findings' => 'Verified by other inspector']);
        DB::table('disposal_case')->insert(['disposal_case_id' => 4, 'asset_id' => 4, 'source' => 'return_inspection', 'source_reference_id' => 4, 'status' => 'inspector_reviewed']);
        $groups = $this->actor(2)->getJson(self::URL.'?mode=eligible')->assertOk()->json('automatic_groups');
        $returnGroups = collect($groups)->where('source_type', 'disposal_case')->values();
        $this->assertCount(2, $returnGroups);
        $this->assertSame([5, 7], $returnGroups->pluck('existing_inspector_id')->sort()->values()->all());
        $payload = $this->payload();
        $payload['items'][] = ['asset_id' => 4, 'source_type' => 'disposal_case', 'source_id' => 4];
        $this->postJson(self::URL, $payload)->assertUnprocessable();
        $this->assertDatabaseCount('unserviceable_reports', 0);
    }
}
