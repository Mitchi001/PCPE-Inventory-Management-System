<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SharedUnserviceableReportTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE fund_source (fund_code TEXT, fund_name TEXT)');
        DB::table('fund_source')->insert([['fund_code' => '01', 'fund_name' => 'General Fund'], ['fund_code' => '02', 'fund_name' => 'Trust Fund']]);
        DB::statement('CREATE TABLE system_settings (setting_key TEXT, setting_value TEXT)');
        DB::table('system_settings')->insert(['setting_key' => 'campus_name', 'setting_value' => 'Campus']);
        foreach ([
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT)',
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, property_number TEXT, description TEXT, date_acquired TEXT, asset_value REAL, fund_source TEXT, status_id INTEGER, condition_rate_id INTEGER)',
            'CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, asset_id INTEGER, scanned_by_user_id INTEGER, observed_condition_rate_id INTEGER, remarks TEXT, disposal_verification_status TEXT, discrepancy_status TEXT, condition_verification_status TEXT, updated_at TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, inventory_count_id INTEGER, assigned_to_user_id INTEGER, status TEXT, assigned_by_user_id INTEGER, assigned_date TEXT, reason_for_inspection TEXT, priority TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY, inspection_assignment_id INTEGER, observed_condition_rate_id INTEGER, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER, findings TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER)',
            'CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY, asset_id INTEGER, maintenance_date TEXT, maintenance_type TEXT, maintenance_status TEXT, fault_type TEXT, remarks TEXT, requested_by_user_id INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE disposal (disposal_id INTEGER PRIMARY KEY, asset_id INTEGER, disposal_type_id INTEGER, date_disposed TEXT, reference_number TEXT, or_number TEXT, sale_amount REAL)',
            'CREATE TABLE disposal_type (disposal_type_id INTEGER PRIMARY KEY, mode_of_disposal TEXT)',
        ] as $sql) DB::statement($sql);
        (require database_path('migrations-history/pre-baseline/2026_09_20_000001_create_shared_unserviceable_reports.php'))->up();
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_reports', 'unserviceable_reports');
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_report_versions', 'unserviceable_report_versions');
        (require database_path('migrations-history/pre-baseline/2026_09_20_000003_create_report_inspection_assignment.php'))->up();
        foreach ([2 => 'Property Custodian', 3 => 'End User', 4 => 'Clerk Inventory', 5 => 'Inspector'] as $id => $role) {
            DB::table('user_type')->insert(['user_type_id' => $id, 'role' => $role]);
            DB::table('user')->insert(['user_id' => $id, 'user_type_id' => $id, 'status_id' => 16, 'first_name' => $role, 'last_name' => 'Test']);
        }
        DB::table('asset')->insert(['asset_id' => 1, 'asset_value' => 60000, 'fund_source' => '01', 'date_acquired' => '2024-01-01', 'property_number' => 'P1', 'status_id' => 2, 'condition_rate_id' => 2]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 4, 'remarks' => 'Broken', 'disposal_verification_status' => 'pending']);
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 1, 'asset_id' => 1, 'inventory_count_id' => 1, 'assigned_to_user_id' => 5, 'status' => 'Assigned']);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
    }

    private function role(string $role, int $id): self
    {
        $type = DB::table('user_type')->where('role', $role)->value('user_type_id');
        DB::table('user')->updateOrInsert(['user_id' => $id], ['user_type_id' => $type, 'status_id' => 16]);
        return $this->withSession(['user_id' => $id, 'user_type' => $role, 'user_type_id' => $type]);
    }

    private function draft(): array
    {
        return ['batch' => ['name' => 'September equipment batch', 'confirmed' => true], 'action' => 'submit', 'form_type' => 'ppe', 'as_at' => now()->toDateString(), 'fields' => ['entity' => 'Campus', 'fund_cluster' => '01', 'accountable_officer' => 'Officer', 'designation' => 'Director', 'station' => 'Campus'], 'items' => [['asset_id' => 1]]];
    }

    public function test_automatic_list_requires_all_assets_and_excludes_existing_reports(): void
    {
        DB::table('asset')->insert(['asset_id' => 2, 'property_number' => 'P2', 'asset_value' => 60000, 'fund_source' => '01', 'status_id' => 2, 'condition_rate_id' => 5]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 2, 'asset_id' => 2, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5]);
        $url = '/api/shared-unserviceable-reports';
        $group = $this->role('Clerk Inventory', 4)->getJson($url.'?mode=eligible')->assertOk()->assertJsonCount(1, 'automatic_groups')->json('automatic_groups.0');
        $this->assertCount(2, $group['rows']);
        $payload = [...$this->draft(), 'automatic_group' => $group['key']];
        $this->postJson($url, $payload)->assertConflict();
        $payload['items'][] = ['asset_id' => 2];
        $payload['action'] = 'save';
        $saved = $this->postJson($url, $payload)->assertCreated()->assertJsonCount(2, 'rows')->assertJsonPath('status', 'draft')->json();
        $this->getJson($url.'?mode=eligible')->assertOk()->assertJsonCount(0, 'automatic_groups');
        $this->getJson($url.'?mode=eligible&report_id='.$saved['id'])->assertOk()->assertJsonCount(1, 'automatic_groups');
        $this->postJson($url, $this->draft())->assertConflict();
        $this->postJson($url, [...$payload, 'id' => $saved['id'], 'version' => 1, 'action' => 'submit'])->assertOk()->assertJsonPath('status', 'submitted');
        $this->getJson($url.'?mode=eligible')->assertOk()->assertJsonCount(0, 'automatic_groups');
        $this->role('Property Custodian', 2)->getJson($url)->assertOk()->assertJsonPath('reports.0.status', 'submitted');
    }

    public function test_automatic_list_requires_review_after_eligible_assets_change(): void
    {
        $url = '/api/shared-unserviceable-reports';
        $group = $this->role('Clerk Inventory', 4)->getJson($url.'?mode=eligible')->json('automatic_groups.0');
        DB::table('asset')->insert(['asset_id' => 2, 'asset_value' => 60000, 'fund_source' => '01', 'status_id' => 2]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 2, 'asset_id' => 2, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5]);
        $this->postJson($url, [...$this->draft(), 'automatic_group' => $group['key']])->assertConflict();
        $this->assertDatabaseCount('unserviceable_reports', 0);
    }

    public function test_automatic_groups_separate_activity_fund_type_holder_and_large_batches(): void
    {
        DB::statement('ALTER TABLE issuance ADD COLUMN accountability_document_id INTEGER');
        DB::statement('CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)');
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 3]);
        DB::table('issuance')->where('asset_id', 1)->update(['accountability_document_id' => 1]);
        $row = ['asset_id' => 1, 'source_id' => 1, 'inventory_count_session_id' => 7, 'inventory_session_name' => 'Annual', 'fund_source' => '01', 'form_type' => 'ppe'];
        $rows = [$row, [...$row, 'asset_id' => 2], [...$row, 'asset_id' => 3, 'fund_source' => '02'], [...$row, 'asset_id' => 4, 'form_type' => 'semi'], [...$row, 'asset_id' => 5, 'inventory_count_session_id' => 8]];
        $service = app(\App\Services\AutomaticDisposalBatches::class);
        $groups = $service->groups($rows);
        $this->assertCount(5, $groups);
        $this->assertSame('End User Test', $groups[0]['recorded_holder']);
        $large = array_map(fn ($id) => [...$row, 'asset_id' => $id], range(10, 210));
        $groups = $service->groups($large);
        $this->assertSame([200, 1], array_map(fn ($group) => count($group['rows']), $groups));
    }

    public function test_preparation_lists_active_people_with_offices_and_asset_inventory_sessions(): void
    {
        DB::statement('ALTER TABLE user ADD COLUMN office_id INTEGER');
        DB::statement('CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT)');
        DB::table('office')->insert(['office_id' => 1, 'office_name' => 'Library']);
        DB::table('user')->where('user_id', 3)->update(['office_id' => 1]);
        DB::table('user')->where('user_id', 5)->update(['status_id' => 17]);
        $response = $this->role('Clerk Inventory', 4)->getJson('/api/shared-unserviceable-reports')->assertOk();
        $officers = collect($response->json('officers'))->keyBy('user_id');
        $this->assertSame('Library', $officers[3]['office_name']);
        $this->assertFalse($officers->has(5));
        DB::statement('ALTER TABLE inventory_count ADD COLUMN inventory_count_session_id INTEGER');
        DB::statement('CREATE TABLE inventory_count_session (inventory_count_session_id INTEGER PRIMARY KEY, session_name TEXT)');
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 7, 'session_name' => 'Annual Inventory']);
        DB::table('inventory_count')->update(['inventory_count_session_id' => 7]);
        $this->getJson('/api/shared-unserviceable-reports?mode=eligible')->assertOk()->assertJsonPath('rows.0.inventory_session_name', 'Annual Inventory');
    }

    public function test_preparer_station_and_registered_funds_are_supplied_by_the_server(): void
    {
        $url = '/api/shared-unserviceable-reports';
        $this->role('Clerk Inventory', 4)->getJson($url)->assertOk()
            ->assertJsonPath('prepared_by.name', 'Clerk Inventory Test')
            ->assertJsonPath('defaults.station', 'Campus')->assertJsonCount(2, 'funds');
        $payload = $this->draft();
        $payload['prepared_by'] = ['user_id' => 2, 'name' => 'Forged'];
        $payload['fields']['station'] = 'Forged campus';
        $report = $this->postJson($url, $payload)->assertCreated()
            ->assertJsonPath('prepared_by.user_id', 4)->assertJsonPath('prepared_by.name', 'Clerk Inventory Test')
            ->assertJsonPath('fields.accountable_officer', 'Officer')->assertJsonPath('fields.station', 'Campus')->json();
        DB::table('system_settings')->update(['setting_value' => 'Renamed campus']);
        DB::table('user')->where('user_id', 4)->update(['first_name' => 'Renamed']);
        $this->getJson($url.'?id='.$report['id'])->assertOk()->assertJsonPath('fields.station', 'Campus')->assertJsonPath('prepared_by.name', 'Clerk Inventory Test');
        DB::table('asset')->where('asset_id', 1)->update(['fund_source' => 'UNREGISTERED']);
        $payload['fields']['fund_cluster'] = 'UNREGISTERED';
        $this->postJson($url, $payload)->assertUnprocessable()->assertJsonPath('message', 'Select a registered fund source.');
    }

    public function test_batch_submission_requires_matching_fund_station_and_confirmation(): void
    {
        $url = '/api/shared-unserviceable-reports';
        $draft = $this->draft();
        $draft['batch']['confirmed'] = false;
        $this->role('Clerk Inventory', 4)->postJson($url, $draft)->assertUnprocessable();
        $draft['action'] = 'save';
        $saved = $this->postJson($url, $draft)->assertCreated()->assertJsonPath('batch.confirmed_at', null)->json();
        $submit = [...$this->draft(), 'id' => $saved['id'], 'version' => 1];
        $submit['fields']['station'] = ''; // Station is supplied by the server.
        $submit['fields']['fund_cluster'] = 'Wrong fund';
        $this->postJson($url, $submit)->assertUnprocessable();
        $submit['fields']['fund_cluster'] = '01';
        $this->postJson($url, $submit)->assertOk()->assertJsonPath('status', 'submitted')->assertJsonPath('batch.confirmed_by', 4);
    }

    public function test_mixed_fund_batch_is_rejected_using_server_asset_values(): void
    {
        DB::table('asset')->insert(['asset_id' => 2, 'property_number' => 'P2', 'asset_value' => 60000, 'fund_source' => '02', 'status_id' => 5, 'condition_rate_id' => 5]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 2, 'asset_id' => 2, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5]);
        $payload = $this->draft();
        $payload['items'][] = ['asset_id' => 2, 'fund_source' => '01'];
        $this->role('Clerk Inventory', 4)->postJson('/api/shared-unserviceable-reports', $payload)->assertUnprocessable();
        DB::table('asset')->where('asset_id', 2)->update(['fund_source' => '01']);
        $this->postJson('/api/shared-unserviceable-reports', $payload)->assertCreated()->assertJsonCount(2, 'rows');
    }

    private function enablePhysicalVerifications(): void
    {
        DB::statement('ALTER TABLE inventory_count ADD COLUMN inventory_count_session_id INTEGER');
        DB::table('inventory_count')->update(['inventory_count_session_id' => 7]);
        (require database_path('migrations-history/pre-baseline/2026_09_14_000001_create_inventory_physical_verifications.php'))->up();
    }

    private function physicalFinding(string $result = 'found', ?int $condition = 5, int $session = 7): int
    {
        return DB::table('inventory_physical_verification')->insertGetId([
            'inventory_count_session_id' => $session, 'asset_id' => 1, 'result' => $result,
            'observed_condition_rate_id' => $condition, 'remarks' => 'Verified damage',
            'recorded_by_user_id' => 4, 'recorded_at' => now(),
        ], 'verification_id');
    }

    public function test_physical_verification_flags_a_ppe_asset_without_rewriting_its_scan(): void
    {
        $this->enablePhysicalVerifications();
        DB::table('asset')->where('asset_id', 1)->update(['asset_value' => 55000, 'description' => 'Andrew E']);
        DB::table('inventory_count')->where('inventory_count_id', 1)->update(['observed_condition_rate_id' => 1]);
        $verification = $this->physicalFinding();
        $url = '/api/shared-unserviceable-reports';
        $this->role('Clerk Inventory', 4)->getJson($url.'?mode=eligible')->assertOk()
            ->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.form_type', 'ppe')
            ->assertJsonPath('rows.0.description', 'Andrew E')->assertJsonPath('rows.0.clerk_condition_id', 5)
            ->assertJsonPath('rows.0.scan_condition_id', 1)->assertJsonPath('rows.0.physical_verification_id', $verification);
        $report = $this->inspectedReport();
        $this->assertSame($verification, $report['rows'][0]['physical_verification_id']);
        $this->assertSame('Verified damage', $report['rows'][0]['remarks']);
        $this->assertSame(5, $report['rows'][0]['inspector_condition_id']);
        $this->assertDatabaseHas('inventory_count', ['inventory_count_id' => 1, 'observed_condition_rate_id' => 1]);
        $this->postJson($url, ['id' => $report['id'], 'version' => 3, 'action' => 'finalize', 'batch' => ['name' => 'September equipment batch', 'confirmed' => true], 'signatories' => [], 'final_header' => ['entity' => 'Campus', 'station' => 'Candijay', 'designation' => 'Director']])->assertOk();
    }

    public function test_latest_verification_controls_eligibility_only_in_the_matching_session_and_clerk_scope(): void
    {
        $this->enablePhysicalVerifications();
        $url = '/api/shared-unserviceable-reports?mode=eligible';
        $this->physicalFinding('found', 2, 8);
        $this->role('Clerk Inventory', 4)->getJson($url)->assertOk()->assertJsonCount(1, 'rows');
        foreach ([['found', 5, 1], ['recheck', null, 0], ['found', 2, 0], ['not_found', null, 0], ['found', 4, 1]] as [$result, $condition, $count]) {
            $this->physicalFinding($result, $condition);
            $this->getJson($url)->assertOk()->assertJsonCount($count, 'rows');
        }
        $this->role('Clerk Inventory', 9)->getJson($url)->assertOk()->assertJsonCount(0, 'rows');
    }

    public function test_changed_physical_verification_blocks_acceptance_of_a_stale_report(): void
    {
        $this->enablePhysicalVerifications();
        $this->physicalFinding();
        $url = '/api/shared-unserviceable-reports';
        $id = $this->role('Clerk Inventory', 4)->postJson($url, $this->draft())->assertCreated()->json('id');
        $this->physicalFinding('recheck', null);
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $id, 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Verify', 'reuse_existing' => true])->assertConflict();
        $this->assertDatabaseHas('unserviceable_reports', ['id' => $id, 'status' => 'submitted', 'version' => 1]);
        $this->assertDatabaseCount('report_inspection_assignment', 0);
    }

    public function test_changed_physical_verification_blocks_finalization_and_invalidates_reused_inspections(): void
    {
        $this->enablePhysicalVerifications();
        $this->physicalFinding();
        $report = $this->inspectedReport();
        $this->physicalFinding('recheck', null);
        $this->physicalFinding();
        $url = '/api/shared-unserviceable-reports';
        $this->postJson($url, ['id' => $report['id'], 'version' => 3, 'action' => 'finalize', 'batch' => ['name' => 'September equipment batch', 'confirmed' => true], 'signatories' => [], 'final_header' => ['entity' => 'Campus', 'station' => 'Candijay', 'designation' => 'Director']])->assertConflict();
        $this->postJson($url, ['id' => $report['id'], 'version' => 3, 'action' => 'return', 'reason' => 'Verification changed'])->assertOk();
        $this->role('Clerk Inventory', 4)->postJson($url, [...$this->draft(), 'id' => $report['id'], 'version' => 4])->assertOk()->assertJsonMissingPath('rows.0.inspected_by');
    }

    public function test_unserviceable_printer_scan_is_available_in_the_semi_expendable_form(): void
    {
        DB::table('asset')->where('asset_id', 1)->update(['asset_value' => 18500, 'condition_rate_id' => 2]);
        DB::table('inventory_count')->where('inventory_count_id', 1)->update(['observed_condition_rate_id' => 5]);
        $url = '/api/shared-unserviceable-reports';

        $this->role('Clerk Inventory', 4)->getJson($url.'?mode=eligible')->assertOk()
            ->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.asset_id', 1)
            ->assertJsonPath('rows.0.form_type', 'semi')->assertJsonPath('rows.0.clerk_condition_id', 5);
        $this->postJson($url, $this->draft())->assertUnprocessable();
        $this->postJson($url, [...$this->draft(), 'form_type' => 'semi'])->assertCreated()
            ->assertJsonPath('rows.0.asset_id', 1)->assertJsonPath('rows.0.depreciation', null);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2]);
    }

    public function test_shared_workflow_preserves_versions_and_requires_real_inspection_and_disposal(): void
    {
        $url = '/api/shared-unserviceable-reports';
        $this->role('Clerk Inventory', 4)->getJson($url.'?mode=eligible')->assertOk()->assertJsonCount(1, 'rows');
        $saved = $this->postJson($url, $this->draft())->assertCreated()->assertJsonPath('status', 'submitted')->json();
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2, 'status_id' => 2]);
        $this->role('Inspector', 5)->postJson($url, ['id' => $saved['id'], 'version' => 1, 'action' => 'inspect', 'items' => []])->assertNotFound();
        $accept = ['id' => $saved['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Verify condition'];
        $this->role('Property Custodian', 2)->postJson($url, $accept)->assertConflict();
        $this->postJson($url, [...$accept, 'reuse_existing' => true])->assertOk()->assertJsonPath('status', 'inspection');
        $this->assertDatabaseCount('inspection_assignment', 1);
        $this->postJson($url, [...$accept, 'reuse_existing' => true])->assertConflict();
        DB::table('inspection_assignment')->update(['status' => 'Completed']);
        DB::table('inspection_record')->insert(['inspection_id' => 1, 'inspection_assignment_id' => 1, 'observed_condition_rate_id' => 5, 'identity_verified' => 1, 'location_verified' => 1, 'condition_verified' => 1, 'findings' => 'Beyond repair']);
        DB::table('asset')->update(['condition_rate_id' => 5]);
        DB::transaction(function () {
            $workflow = app(\App\Services\ReportInspectionWorkflow::class);
            $report = $workflow->lockReport(1);
            $workflow->sync($report, (object) ['inspection_assignment_id' => 1], ['identity_verified' => true, 'location_verified' => true, 'condition_verified' => true, 'observed_condition_rate_id' => 5, 'inspection_date' => now()->toDateString(), 'findings' => 'Beyond repair', 'unserviceable_reason' => 'Damaged mainboard', 'appraised_value' => 1200], 5);
        });
        $this->getJson($url.'?id='.$saved['id'])->assertOk()->assertJsonPath('status', 'inspected')->assertJsonPath('rows.0.clerk_condition_id', 4)->assertJsonPath('rows.0.inspector_condition_id', 5)->assertJsonPath('rows.0.appraised_value', 1200)->assertJsonPath('rows.0.unserviceable_reason', 'Damaged mainboard');
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $saved['id'], 'version' => 1, 'action' => 'finalize', 'batch' => ['name' => 'September equipment batch', 'confirmed' => true], 'signatories' => []])->assertConflict();
        $this->postJson($url, ['id' => $saved['id'], 'version' => 3, 'action' => 'finalize', 'batch' => ['name' => 'September equipment batch', 'confirmed' => true], 'signatories' => [], 'final_header' => ['entity' => 'Campus', 'station' => 'Candijay', 'designation' => 'Director']])->assertOk()->assertJsonPath('status', 'finalized');
        $this->postJson($url, ['id' => $saved['id'], 'version' => 4, 'action' => 'complete', 'items' => []])->assertUnprocessable();
        DB::table('asset')->update(['status_id' => 7]);
        DB::table('disposal_type')->insert(['disposal_type_id' => 1, 'mode_of_disposal' => 'Sale']);
        DB::table('disposal')->insert(['disposal_id' => 1, 'asset_id' => 1, 'disposal_type_id' => 1, 'date_disposed' => now()->toDateString(), 'reference_number' => 'D1', 'or_number' => 'OR1', 'sale_amount' => 500]);
        $this->postJson($url, ['id' => $saved['id'], 'version' => 4, 'action' => 'complete', 'items' => [['asset_id' => 1, 'or_number' => 'TAMPERED', 'sale_amount' => 99999]]])->assertOk()->assertJsonPath('status', 'completed')->assertJsonPath('rows.0.or_number', 'OR1');
        $this->getJson($url.'?id='.$saved['id'].'&version=1')->assertOk()->assertJsonPath('status', 'submitted')->assertJsonPath('rows.0.carrying_amount', null);
        $this->assertDatabaseCount('unserviceable_report_versions', 5);
    }

    public function test_custodian_final_header_is_preserved_in_its_own_version(): void
    {
        $url = '/api/shared-unserviceable-reports';
        $report = $this->inspectedReport();
        $this->assertSame('', $report['fields']['designation']);
        $this->assertSame('Campus', $report['fields']['entity']);
        $payload = ['id' => $report['id'], 'version' => 3, 'action' => 'finalize', 'batch' => ['name' => 'September equipment batch', 'confirmed' => true], 'signatories' => []];
        $this->postJson($url, $payload)->assertUnprocessable();
        $header = ['entity' => 'University', 'station' => 'Candijay Campus', 'designation' => 'Office Head'];
        $this->role('Clerk Inventory', 4)->postJson($url, [...$payload, 'final_header' => $header])->assertForbidden();
        $this->role('Property Custodian', 2)->postJson($url, [...$payload, 'final_header' => [...$header, 'accountable_officer' => 'Tampered']])->assertUnprocessable();
        $this->postJson($url, [...$payload, 'final_header' => [...$header, 'designation' => '   ']])->assertUnprocessable();
        $this->postJson($url, [...$payload, 'final_header' => $header])->assertOk()
            ->assertJsonPath('fields.entity', 'University')->assertJsonPath('fields.station', 'Campus')
            ->assertJsonPath('fields.designation', 'Office Head')->assertJsonPath('fields.accountable_officer', 'Officer');
        $this->getJson($url.'?id='.$report['id'].'&version=1')->assertOk()->assertJsonPath('fields.designation', '');
        $this->postJson($url, [...$payload, 'version' => 4, 'final_header' => $header])->assertForbidden();
        $this->assertDatabaseCount('unserviceable_report_versions', 4);
    }

    public function test_clerk_can_submit_without_custodian_header_fields(): void
    {
        $draft = $this->draft();
        unset($draft['fields']['entity'], $draft['fields']['designation']);
        $this->role('Clerk Inventory', 4)->postJson('/api/shared-unserviceable-reports', $draft)->assertCreated()
            ->assertJsonPath('status', 'submitted')->assertJsonPath('fields.designation', '');
    }

    public function test_access_scope_and_corrections(): void
    {
        $url = '/api/shared-unserviceable-reports';
        $id = $this->role('Clerk Inventory', 4)->postJson($url, $this->draft())->assertCreated()->json('id');
        $this->role('Clerk Inventory', 8)->getJson($url.'?id='.$id)->assertNotFound();
        $this->getJson($url.'?mode=eligible')->assertJsonCount(0, 'rows');
        $this->role('Inspector', 8)->getJson($url.'?id='.$id)->assertNotFound();
        $this->role('End User', 3)->getJson($url)->assertForbidden();
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $id, 'version' => 1, 'action' => 'return', 'reason' => 'Correct the fund'])->assertOk()->assertJsonPath('status', 'returned');
        $this->role('Clerk Inventory', 4)->postJson($url, [...$this->draft(), 'id' => $id, 'version' => 2])->assertOk()->assertJsonPath('status', 'submitted');
    }

    public static function unscheduledInputs(): array
    {
        return ['omitted' => [[]], 'null' => [['scheduled_date' => null]], 'empty' => [['scheduled_date' => '']]];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('unscheduledInputs')]
    public function test_acceptance_without_schedule_keeps_assignment_and_actual_inspection_dates_separate(array $schedule): void
    {
        DB::table('inspection_assignment')->delete();
        $url = '/api/shared-unserviceable-reports';
        $id = $this->role('Clerk Inventory', 4)->postJson($url, $this->draft())->assertCreated()->json('id');
        $accepted = $this->role('Property Custodian', 2)->postJson($url, [
            'id' => $id, 'version' => 1, 'action' => 'accept', 'inspector_id' => 5,
            'instructions' => 'Verify the asset', ...$schedule,
        ])->assertOk()->assertJsonPath('acceptance.scheduled_date', null)->assertJsonPath('status', 'inspection')->json();
        $assignment = DB::table('inspection_assignment')->first();
        $this->assertNotEmpty($assignment->assigned_date);
        $this->assertNotEmpty($accepted['acceptance']['accepted_at']);
        $this->assertStringContainsString('not scheduled', $assignment->reason_for_inspection);
        $this->assertArrayNotHasKey('inspection_date', $accepted['rows'][0]);
        DB::transaction(function () use ($assignment) {
            $workflow = app(\App\Services\ReportInspectionWorkflow::class);
            $workflow->sync($workflow->lockReport($assignment->inspection_assignment_id), $assignment, [
                'identity_verified' => true, 'location_verified' => true, 'condition_verified' => true,
                'findings' => 'Confirmed damage', 'observed_condition_rate_id' => 5,
                'unserviceable_reason' => 'Broken', 'inspection_date' => now()->toDateString(),
            ], 5);
        });
        $this->getJson($url.'?id='.$id)->assertOk()->assertJsonPath('acceptance.scheduled_date', null)
            ->assertJsonPath('rows.0.inspection_date', now()->toDateString())->assertJsonPath('status', 'inspected');
    }

    public function test_optional_schedule_rejects_invalid_dates_and_preserves_a_provided_schedule(): void
    {
        DB::table('inspection_assignment')->delete();
        $url = '/api/shared-unserviceable-reports';
        $id = $this->role('Clerk Inventory', 4)->postJson($url, $this->draft())->assertCreated()->json('id');
        $payload = ['id' => $id, 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'instructions' => 'Verify'];
        foreach (['invalid', now()->subDay()->toDateString()] as $date) {
            $this->role('Property Custodian', 2)->postJson($url, [...$payload, 'scheduled_date' => $date])->assertUnprocessable();
        }
        $this->assertDatabaseCount('inspection_assignment', 0);
        DB::table('user')->where('user_id', 5)->update(['status_id' => 17]);
        $this->postJson($url, $payload)->assertUnprocessable();
        DB::table('user')->where('user_id', 5)->update(['status_id' => 16]);
        $date = now()->addDay()->toDateString();
        $this->postJson($url, [...$payload, 'scheduled_date' => $date])->assertOk()->assertJsonPath('acceptance.scheduled_date', $date);
    }

    public function test_acceptance_creates_assignment_only_after_custodian_review_and_return_cancels_it(): void
    {
        DB::table('inspection_assignment')->delete();
        $url = '/api/shared-unserviceable-reports';
        $id = $this->role('Clerk Inventory', 4)->postJson($url, $this->draft())->assertCreated()->json('id');
        $this->assertDatabaseCount('inspection_assignment', 0);
        $this->role('Inspector', 5)->getJson($url)->assertOk()->assertJsonCount(0, 'reports');
        $this->getJson($url.'?id='.$id)->assertNotFound();
        $payload = ['id' => $id, 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Check physical identity and condition'];
        $this->role('Clerk Inventory', 4)->postJson($url, $payload)->assertForbidden();
        $this->role('Property Custodian', 2)->postJson($url, [...$payload, 'inspector_id' => 4])->assertUnprocessable();
        $this->postJson($url, $payload)->assertOk()->assertJsonPath('status', 'inspection')->assertJsonPath('acceptance.accepted_by', 2);
        $this->assertDatabaseCount('inspection_assignment', 1);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2, 'status_id' => 2]);
        $this->role('Inspector', 5)->getJson($url)->assertOk()->assertJsonCount(1, 'reports')->assertJsonPath('reports.0.id', $id);
        $this->getJson($url.'?id='.$id)->assertOk()->assertJsonPath('status', 'inspection');
        $this->role('Inspector', 8)->getJson($url)->assertOk()->assertJsonCount(0, 'reports');
        $this->getJson($url.'?id='.$id)->assertNotFound();
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $id, 'version' => 2, 'action' => 'return', 'reason' => 'Correct inventory details'])->assertOk();
        $this->assertDatabaseHas('inspection_assignment', ['status' => 'Cancelled']);
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        DB::transaction(fn () => app(\App\Services\ReportInspectionWorkflow::class)->lockReport(1));
    }

    public function test_inspection_sync_rejects_unverified_results_without_advancing_report(): void
    {
        $url = '/api/shared-unserviceable-reports';
        $id = $this->role('Clerk Inventory', 4)->postJson($url, $this->draft())->assertCreated()->json('id');
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $id, 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Verify', 'reuse_existing' => true])->assertOk();
        try {
            DB::transaction(function () {
                $service = app(\App\Services\ReportInspectionWorkflow::class);
                $service->sync($service->lockReport(1), (object) ['inspection_assignment_id' => 1], ['identity_verified' => false, 'location_verified' => true, 'condition_verified' => true], 5);
            });
            $this->fail('Unverified results must not advance the report.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            $this->assertSame(422, $e->getStatusCode());
        }
        $this->assertDatabaseHas('unserviceable_reports', ['id' => $id, 'version' => 2, 'status' => 'inspection']);
        $this->assertDatabaseCount('unserviceable_report_versions', 2);
    }

    private function inspectedReport(int $condition = 5): array
    {
        $url = '/api/shared-unserviceable-reports';
        $report = $this->role('Clerk Inventory', 4)->postJson($url, $this->draft())->assertCreated()->json();
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Verify', 'reuse_existing' => true])->assertOk();
        DB::table('inspection_assignment')->update(['status' => 'Completed']);
        $this->applyCondition($condition);
        DB::transaction(function () use ($condition) {
            $service = app(\App\Services\ReportInspectionWorkflow::class);
            $service->sync($service->lockReport(1), (object) ['inspection_assignment_id' => 1], ['identity_verified' => true, 'location_verified' => true, 'condition_verified' => true, 'observed_condition_rate_id' => $condition, 'inspection_date' => now()->toDateString(), 'findings' => 'Verified result', 'appraised_value' => 1200], 5);
        });
        return $this->role('Property Custodian', 2)->getJson($url.'?id='.$report['id'])->assertOk()->json();
    }

    public function test_report_display_names_preserve_current_and_historical_snapshots(): void
    {
        $report = $this->inspectedReport();
        $before = DB::table('unserviceable_reports')->find($report['id'])->snapshot;
        $versions = DB::table('unserviceable_report_versions')->where('report_id', $report['id'])->pluck('snapshot', 'version')->all();
        $url = '/api/shared-unserviceable-reports?id='.$report['id'];
        $this->getJson($url)->assertOk()->assertJsonPath('people.2', 'Property Custodian Test')
            ->assertJsonPath('history.0.actor_name', 'Inspector Test');
        $this->getJson($url.'&version=2')->assertOk()->assertJsonPath('version', 2)
            ->assertJsonPath('people.2', 'Property Custodian Test');
        $this->assertSame($before, DB::table('unserviceable_reports')->find($report['id'])->snapshot);
        $this->assertSame($versions, DB::table('unserviceable_report_versions')->where('report_id', $report['id'])->pluck('snapshot', 'version')->all());
        $this->role('Clerk Inventory', 9)->getJson($url)->assertNotFound();
    }

    public function test_close_without_disposal_preserves_history_and_accountability(): void
    {
        $report = $this->inspectedReport(4);
        $payload = ['id' => $report['id'], 'version' => 3, 'action' => 'close', 'reason' => 'All items routed to repair'];
        $this->role('Clerk Inventory', 4)->postJson('/api/shared-unserviceable-reports', $payload)->assertForbidden();
        $this->role('Property Custodian', 2)->postJson('/api/shared-unserviceable-reports', $payload)->assertOk()->assertJsonPath('status', 'closed')->assertJsonPath('rows.0.inspection_findings', 'Verified result');
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 4]);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseCount('disposal', 0);
        $this->assertDatabaseCount('unserviceable_report_versions', 4);
    }

    public function test_unserviceable_report_cannot_be_closed_without_disposal(): void
    {
        $report = $this->inspectedReport();
        $this->postJson('/api/shared-unserviceable-reports', ['id' => $report['id'], 'version' => 3, 'action' => 'close', 'reason' => 'Skip disposal'])->assertUnprocessable();
    }

    public function test_header_correction_retains_inspection_and_does_not_assign_it_again(): void
    {
        $report = $this->inspectedReport();
        $url = '/api/shared-unserviceable-reports';
        $this->postJson($url, ['id' => $report['id'], 'version' => 3, 'action' => 'return', 'reason' => 'Correct fund'])->assertOk();
        $payload = [...$this->draft(), 'id' => $report['id'], 'version' => 4];
        $payload['fields']['fund_cluster'] = '02';
        DB::table('asset')->where('asset_id', 1)->update(['fund_source' => '02']);
        $this->role('Clerk Inventory', 4)->postJson($url, $payload)->assertOk()->assertJsonPath('rows.0.inspection_findings', 'Verified result');
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $report['id'], 'version' => 5, 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Review corrected report'])->assertOk()->assertJsonPath('status', 'inspected');
        $this->assertDatabaseCount('inspection_assignment', 1);
        $this->postJson($url, ['id' => $report['id'], 'version' => 6, 'action' => 'finalize', 'batch' => ['name' => 'September equipment batch', 'confirmed' => true], 'signatories' => [], 'final_header' => ['entity' => 'Campus', 'station' => 'Candijay', 'designation' => 'Director']])->assertOk();
    }

    public function test_changed_inventory_observation_requires_fresh_inspection(): void
    {
        $report = $this->inspectedReport();
        $url = '/api/shared-unserviceable-reports';
        $this->postJson($url, ['id' => $report['id'], 'version' => 3, 'action' => 'return', 'reason' => 'New observation'])->assertOk();
        DB::table('inventory_count')->insert(['inventory_count_id' => 2, 'asset_id' => 1, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5, 'remarks' => 'New damage']);
        $this->role('Clerk Inventory', 4)->postJson($url, [...$this->draft(), 'id' => $report['id'], 'version' => 4])->assertOk()->assertJsonMissingPath('rows.0.inspected_by');
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $report['id'], 'version' => 5, 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Inspect new observation'])->assertOk()->assertJsonPath('status', 'inspection');
        $this->assertDatabaseCount('inspection_assignment', 2);
    }

    private function applyCondition(int $condition, bool $verified = true): void
    {
        $request = \Illuminate\Http\Request::create('/');
        $session = app('session')->driver();
        $session->put(['user_id' => 5, 'user_type' => 'Inspector', 'user_type_id' => 5]);
        $request->setLaravelSession($session);
        $method = new \ReflectionMethod(\App\Http\Controllers\Api\InspectionsController::class, 'applyInspectionResultToInventoryCount');
        DB::transaction(fn () => $method->invoke(app(\App\Http\Controllers\Api\InspectionsController::class), (object) ['asset_id' => 1, 'inventory_count_id' => 1, 'inspection_assignment_id' => 1], ['observed_condition_rate_id' => $condition, 'identity_verified' => $verified, 'location_verified' => true, 'condition_verified' => true, 'findings' => 'Examined'], $request));
    }

    public function test_confirmed_poor_condition_requests_repair_without_disposal_or_losing_accountability(): void
    {
        $this->applyCondition(4);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 4, 'status_id' => 4]);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseHas('inventory_count', ['observed_condition_rate_id' => 4, 'disposal_verification_status' => 'pending']);
        $this->assertDatabaseHas('asset_maintenance_log', ['asset_id' => 1, 'maintenance_type' => 'Repair Assessment']);
    }

    public function test_inspector_can_confirm_serviceable_or_unserviceable_without_rewriting_clerk_observation(): void
    {
        $this->applyCondition(2);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2, 'status_id' => 2]);
        $this->assertDatabaseHas('inventory_count', ['observed_condition_rate_id' => 4, 'disposal_verification_status' => 'pending']);
        $this->applyCondition(5);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 5, 'status_id' => 4]);
        $this->assertDatabaseHas('inventory_count', ['disposal_verification_status' => 'inspector_reviewed']);
        $this->assertDatabaseCount('asset_maintenance_log', 0);
    }

    public function test_unverified_identity_does_not_change_condition_or_recommend_disposal(): void
    {
        $this->applyCondition(5, false);
        $this->assertDatabaseHas('asset', ['condition_rate_id' => 2, 'status_id' => 2]);
        $this->assertDatabaseHas('inventory_count', ['disposal_verification_status' => 'pending']);
    }

    private function mixedInspectedReport(): array
    {
        DB::table('inspection_assignment')->delete();
        foreach ([2, 3] as $id) {
            DB::table('asset')->insert(['asset_id' => $id, 'property_number' => 'P'.$id, 'asset_value' => 60000, 'fund_source' => '01', 'status_id' => 2, 'condition_rate_id' => 2]);
            DB::table('inventory_count')->insert(['inventory_count_id' => $id, 'asset_id' => $id, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 4, 'disposal_verification_status' => 'pending']);
            DB::table('issuance')->insert(['issuance_id' => $id, 'asset_id' => $id, 'status_id' => 2]);
        }
        $url = '/api/shared-unserviceable-reports';
        $group = $this->role('Clerk Inventory', 4)->getJson($url.'?mode=eligible')->json('automatic_groups.0');
        $payload = [...$this->draft(), 'automatic_group' => $group['key'], 'items' => [['asset_id' => 1], ['asset_id' => 2], ['asset_id' => 3]]];
        $report = $this->postJson($url, $payload)->assertCreated()->json();
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $report['id'], 'version' => 1, 'action' => 'accept', 'inspector_id' => 5, 'instructions' => 'Verify all items'])->assertOk();
        foreach (DB::table('inspection_assignment')->orderBy('asset_id')->get() as $assignment) {
            $condition = [1 => 5, 2 => 4, 3 => 2][$assignment->asset_id];
            $request = \Illuminate\Http\Request::create('/');
            $session = app('session')->driver();
            $session->put(['user_id' => 5, 'user_type' => 'Inspector', 'user_type_id' => 5]);
            $request->setLaravelSession($session);
            $data = ['identity_verified' => true, 'location_verified' => true, 'condition_verified' => true,
                'observed_condition_rate_id' => $condition, 'findings' => 'Verified '.$condition, 'inspection_date' => now()->toDateString()];
            DB::transaction(function () use ($assignment, $data, $request) {
                $service = app(\App\Services\ReportInspectionWorkflow::class);
                $linked = $service->lockReport($assignment->inspection_assignment_id);
                $method = new \ReflectionMethod(\App\Http\Controllers\Api\InspectionsController::class, 'applyInspectionResultToInventoryCount');
                $method->invoke(app(\App\Http\Controllers\Api\InspectionsController::class), $assignment, $data, $request);
                DB::table('inspection_assignment')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->update(['status' => 'Completed']);
                $service->sync($linked, $assignment, $data, 5);
            });
        }
        return $this->role('Property Custodian', 2)->getJson($url.'?id='.$report['id'])->assertOk()->json();
    }

    public function test_separating_mixed_automatic_outcomes_preserves_history_and_custody(): void
    {
        $report = $this->mixedInspectedReport();
        $this->assertFalse($report['workflow']['can_finalize']);
        $this->assertTrue($report['workflow']['can_separate']);
        $history = DB::table('unserviceable_report_versions')->where('report_id', $report['id'])->pluck('snapshot', 'version')->all();
        $url = '/api/shared-unserviceable-reports';
        $split = $this->postJson($url, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'separate_outcomes'])
            ->assertOk()->assertJsonCount(1, 'rows')->assertJsonCount(2, 'excluded_rows')
            ->assertJsonPath('excluded_rows.0.outcome', 'repair_assessment')->assertJsonPath('excluded_rows.1.outcome', 'serviceable')
            ->assertJsonPath('workflow.can_finalize', true)->assertJsonPath('workflow.total', 1)->assertJsonPath('workflow.excluded', 2)->json();
        foreach ($history as $version => $snapshot) {
            $this->assertSame($snapshot, DB::table('unserviceable_report_versions')->where('report_id', $report['id'])->where('version', $version)->value('snapshot'));
        }
        $this->assertDatabaseHas('asset', ['asset_id' => 2, 'status_id' => 4]);
        $this->assertDatabaseHas('asset_maintenance_log', ['asset_id' => 2, 'maintenance_type' => 'Repair Assessment']);
        $this->assertDatabaseHas('asset', ['asset_id' => 3, 'status_id' => 2]);
        $this->assertSame(3, DB::table('issuance')->where('status_id', 2)->count());
        $this->assertDatabaseCount('disposal', 0);
        $this->role('Clerk Inventory', 4)->getJson($url.'?mode=eligible')->assertOk()->assertJsonCount(0, 'automatic_groups');
        DB::table('inventory_count')->insert(['inventory_count_id' => 4, 'asset_id' => 2, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5]);
        $this->getJson($url.'?mode=eligible')->assertOk()->assertJsonCount(1, 'automatic_groups')->assertJsonPath('automatic_groups.0.rows.0.asset_id', 2);
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $split['id'], 'version' => $split['version'], 'action' => 'finalize', 'batch' => ['name' => 'Disposal subset', 'confirmed' => true], 'signatories' => [], 'final_header' => ['entity' => 'Campus', 'station' => 'Campus', 'designation' => 'Director']])->assertOk();
    }

    public function test_separated_report_correction_retains_subset_and_excluded_evidence(): void
    {
        $report = $this->mixedInspectedReport();
        $url = '/api/shared-unserviceable-reports';
        $split = $this->postJson($url, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'separate_outcomes'])->assertOk()->json();
        $returned = $this->postJson($url, ['id' => $split['id'], 'version' => $split['version'], 'action' => 'return', 'reason' => 'Correct header'])->assertOk()->json();
        DB::table('asset')->insert(['asset_id' => 4, 'property_number' => 'P4', 'asset_value' => 60000, 'fund_source' => '01', 'status_id' => 4, 'condition_rate_id' => 5]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 4, 'asset_id' => 4, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5]);
        $corrected = $this->role('Clerk Inventory', 4)->postJson($url, [...$this->draft(), 'id' => $split['id'], 'version' => $returned['version']])
            ->assertOk()->assertJsonCount(1, 'rows')->assertJsonCount(2, 'excluded_rows')->assertJsonPath('rows.0.inspector_condition_id', 5)
            ->assertJsonPath('outcome_separation.separated_by', 2)->json();
        $this->role('Property Custodian', 2)->postJson($url, ['id' => $split['id'], 'version' => $corrected['version'], 'action' => 'accept', 'inspector_id' => 5, 'instructions' => 'Review correction'])->assertOk()->assertJsonPath('status', 'inspected');
        $this->assertDatabaseCount('inspection_assignment', 3);
    }

    public function test_separation_requires_custodian_latest_version_and_current_inspection(): void
    {
        $report = $this->mixedInspectedReport();
        $url = '/api/shared-unserviceable-reports';
        $payload = ['id' => $report['id'], 'version' => $report['version'], 'action' => 'separate_outcomes'];
        $this->role('Clerk Inventory', 4)->postJson($url, $payload)->assertForbidden();
        $this->role('Inspector', 5)->postJson($url, $payload)->assertForbidden();
        $this->role('Property Custodian', 2)->postJson($url, [...$payload, 'version' => 1])->assertConflict();
        DB::table('asset')->where('asset_id', 2)->update(['condition_rate_id' => 2]);
        $this->postJson($url, $payload)->assertConflict();
        $this->assertDatabaseHas('unserviceable_reports', ['id' => $report['id'], 'version' => $report['version'], 'status' => 'inspected']);
    }

    public function test_separating_all_non_disposal_outcomes_closes_without_changing_accountability(): void
    {
        $report = $this->inspectedReport(4);
        $this->postJson('/api/shared-unserviceable-reports', ['id' => $report['id'], 'version' => $report['version'], 'action' => 'separate_outcomes'])
            ->assertOk()->assertJsonPath('status', 'closed')->assertJsonCount(0, 'rows')->assertJsonCount(1, 'excluded_rows');
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseCount('disposal', 0);
        $this->role('Clerk Inventory', 4)->getJson('/api/shared-unserviceable-reports?mode=eligible')->assertOk()->assertJsonCount(0, 'automatic_groups');
        $this->role('Inspector', 5)->getJson('/api/shared-unserviceable-reports?id='.$report['id'])->assertOk();
    }

    public function test_workflow_readiness_is_live_read_only_and_historical_actions_are_disabled(): void
    {
        $report = $this->inspectedReport();
        $url = '/api/shared-unserviceable-reports?id='.$report['id'];
        $before = DB::table('unserviceable_reports')->where('id', $report['id'])->value('snapshot');
        $this->getJson($url)->assertOk()->assertJsonPath('workflow.can_finalize', true);
        DB::table('asset')->where('asset_id', 1)->update(['condition_rate_id' => 2]);
        $this->getJson($url)->assertOk()->assertJsonPath('workflow.can_finalize', false)->assertJsonPath('rows.0.inspector_condition_id', 5);
        $this->getJson($url.'&version=2')->assertOk()->assertJsonPath('workflow.is_historical', true)
            ->assertJsonPath('workflow.can_separate', false)->assertJsonPath('workflow.can_finalize', false)->assertJsonPath('workflow.can_complete', false);
        $this->assertSame($before, DB::table('unserviceable_reports')->where('id', $report['id'])->value('snapshot'));
        $this->assertArrayNotHasKey('workflow', json_decode($before, true));
    }

    public function test_separation_rejects_a_new_observation_and_completion_readiness_requires_actual_disposal(): void
    {
        $report = $this->inspectedReport(4);
        $url = '/api/shared-unserviceable-reports';
        DB::table('inventory_count')->insert(['inventory_count_id' => 2, 'asset_id' => 1, 'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5]);
        $this->postJson($url, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'separate_outcomes'])->assertConflict();
        $this->assertDatabaseHas('unserviceable_reports', ['id' => $report['id'], 'version' => $report['version']]);
        DB::table('inventory_count')->where('inventory_count_id', 2)->delete();
        $record = DB::table('unserviceable_reports')->where('id', $report['id'])->first();
        $snapshot = json_decode($record->snapshot, true);
        $snapshot['status'] = 'finalized';
        DB::table('unserviceable_reports')->where('id', $report['id'])->update(['status' => 'finalized', 'snapshot' => json_encode($snapshot)]);
        $this->getJson($url.'?id='.$report['id'])->assertOk()->assertJsonPath('workflow.can_complete', false)->assertJsonPath('workflow.disposed', 0);
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 7]);
        DB::table('disposal')->insert(['asset_id' => 1, 'date_disposed' => now()->addDay()->toDateString()]);
        $this->getJson($url.'?id='.$report['id'])->assertOk()->assertJsonPath('workflow.can_complete', false)->assertJsonPath('workflow.disposed', 0);
        DB::table('disposal')->update(['date_disposed' => now()->toDateString()]);
        $this->getJson($url.'?id='.$report['id'])->assertOk()->assertJsonPath('workflow.can_complete', true)->assertJsonPath('workflow.disposed', 1);
        $this->assertSame(json_encode($snapshot), DB::table('unserviceable_reports')->where('id', $report['id'])->value('snapshot'));
    }
}
