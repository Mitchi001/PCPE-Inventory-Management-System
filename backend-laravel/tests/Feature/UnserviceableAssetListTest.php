<?php

namespace Tests\Feature;

use App\Services\InventorySchemaPrerequisites;
use App\Services\LegacyReportCandidates;
use App\Services\UnserviceableAssetFlags;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class UnserviceableAssetListTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        $this->travelTo(now()->setDate(2026, 11, 24)->setTime(10, 0));
        foreach ([
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT)',
            'CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT)',
            'CREATE TABLE location (location_id INTEGER PRIMARY KEY, location_name TEXT, room_name TEXT, building TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, office_id INTEGER, property_number TEXT, description TEXT, date_acquired TEXT, asset_value REAL, fund_source TEXT, status_id INTEGER, condition_rate_id INTEGER, registration_status TEXT, registration_requested_by_user_id INTEGER)',
            'CREATE TABLE inventory_count_session (inventory_count_session_id INTEGER PRIMARY KEY, session_name TEXT, inventory_year INTEGER, scope_type TEXT, department_id INTEGER, parent_inventory_session_id INTEGER, assigned_clerk_user_id INTEGER, status_id INTEGER, created_at TEXT)',
            'CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER)',
            'CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER, asset_id INTEGER, scanned_by_user_id INTEGER, observed_condition_rate_id INTEGER, remarks TEXT, scanned_at TEXT, scan_datetime TEXT, created_at TEXT, updated_at TEXT, disposal_verification_status TEXT)',
            'CREATE TABLE inventory_physical_verification (verification_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_count_session_id INTEGER, asset_id INTEGER, result TEXT, observed_condition_rate_id INTEGER, observed_location TEXT, accountability_findings TEXT, remarks TEXT, recorded_by_user_id INTEGER, recorded_at TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inventory_count_id INTEGER, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, assigned_date TEXT, reason_for_inspection TEXT, priority TEXT, status TEXT, inspection_scope TEXT, started_at TEXT, completed_at TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inspector_user_id INTEGER, inspection_assignment_id INTEGER, inspection_date TEXT, observed_location TEXT, observed_location_id INTEGER, observed_condition_rate_id INTEGER, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER, findings TEXT, remarks TEXT, unserviceable_reason TEXT, inspection_status TEXT, appraised_value REAL, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE disposal_case (disposal_case_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, source TEXT, source_reference_id INTEGER, recommended_by_user_id INTEGER, reviewed_by_user_id INTEGER, finalized_by_user_id INTEGER, reason TEXT, inspector_findings TEXT, validation_remarks TEXT, status TEXT, date_disposed TEXT, mode_of_disposal TEXT, reference_number TEXT, final_remarks TEXT, disposal_id INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER, accountability_document_id INTEGER, date_returned TEXT)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)',
            'CREATE TABLE asset_return (asset_return_id INTEGER PRIMARY KEY, asset_id INTEGER, inspection_assignment_id INTEGER, status TEXT, received_at TEXT)',
            'CREATE TABLE asset_transfer_request (transfer_request_id INTEGER PRIMARY KEY, open_asset_id INTEGER)',
            'CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, maintenance_date TEXT, maintenance_type TEXT, maintenance_status TEXT, fault_type TEXT, remarks TEXT, requested_by_user_id INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE disposal (disposal_id INTEGER PRIMARY KEY, asset_id INTEGER, date_disposed TEXT)',
            'CREATE TABLE notification (notification_id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title TEXT, message TEXT, is_read INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE audit_trail (audit_trail_id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, user_id INTEGER, timestamp TEXT, details TEXT)',
            'CREATE TABLE unserviceable_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, report_number TEXT, status TEXT, version INTEGER, snapshot TEXT, created_by INTEGER)',
            'CREATE TABLE report_inspection_assignment (report_id INTEGER, inspection_assignment_id INTEGER)',
        ] as $sql) DB::statement($sql);
        (require database_path('migrations/2026_11_24_000001_create_unserviceable_asset_flags.php'))->up();
        $this->app->instance(InventorySchemaPrerequisites::class, new class {
            public function assertCore(): void {}
            public function assertTables(array $tables): void { foreach ($tables as $table) abort_unless(Schema::hasTable($table), 503, 'Missing fixture: '.$table); }
        });
        foreach ([2 => 'Property Custodian', 3 => 'End User', 4 => 'Clerk Inventory', 5 => 'Inspector'] as $id => $role) {
            DB::table('user_type')->insert(['user_type_id' => $id, 'role' => $role]);
            DB::table('user')->insert(['user_id' => $id, 'user_type_id' => $id, 'status_id' => 16, 'first_name' => $role, 'last_name' => 'Fixture']);
        }
        DB::table('user')->insert(['user_id' => 6, 'user_type_id' => 4, 'status_id' => 16, 'first_name' => 'Other', 'last_name' => 'Clerk']);
        DB::table('user')->insert(['user_id' => 7, 'user_type_id' => 5, 'status_id' => 16, 'first_name' => 'Other', 'last_name' => 'Inspector']);
        DB::table('office')->insert([['office_id' => 1, 'office_name' => 'Office A'], ['office_id' => 2, 'office_name' => 'Office B']]);
        DB::table('article')->insert(['article_id' => 1, 'article_name' => 'Printer']);
        DB::table('location')->insert(['location_id' => 1, 'location_name' => 'Office A']);
        foreach ([1 => 'New', 2 => 'Good', 3 => 'Fair', 4 => 'Poor', 5 => 'Unserviceable'] as $id => $label) DB::table('condition_rate')->insert(['condition_rate_id' => $id, 'condition_label' => $label]);
        foreach ([1, 2] as $id) {
            DB::table('asset')->insert($this->asset($id));
            DB::table('inventory_count_session')->insert(['inventory_count_session_id' => $id * 10, 'session_name' => 'Inventory '.$id, 'inventory_year' => 2026, 'scope_type' => 'office', 'assigned_clerk_user_id' => $id === 1 ? 4 : 6, 'status_id' => 13, 'created_at' => '2026-11-24']);
            DB::table('inventory_session_office')->insert(['inventory_count_session_id' => $id * 10, 'office_id' => $id]);
        }
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 3]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2, 'accountability_document_id' => 1]);
    }

    private function asset(int $id): array
    {
        return ['asset_id' => $id, 'article_id' => 1, 'office_id' => $id === 2 ? 2 : 1, 'property_number' => 'TEST-'.$id, 'description' => 'Fixture printer', 'date_acquired' => '2020-01-01', 'asset_value' => 60000, 'fund_source' => 'GF', 'status_id' => 2, 'condition_rate_id' => 2, 'registration_status' => 'Registered'];
    }

    private function actor(int $id): static
    {
        $type = (int) DB::table('user')->where('user_id', $id)->value('user_type_id');
        return $this->withSession(['user_id' => $id, 'user_type_id' => $type, 'user_type' => DB::table('user_type')->where('user_type_id', $type)->value('role')]);
    }

    private function flag(array $extra = [])
    {
        return $this->actor(4)->postJson('/api/unserviceable-assets', [...['action' => 'flag', 'asset_id' => 1, 'session_id' => 10, 'observed_location' => 'Office A', 'reason' => 'Severe damage; does not power on.', 'asset_found' => true], ...$extra]);
    }

    private function assignment(): int
    {
        $id = $this->flag()->assertOk()->json('flag_id');
        return $this->actor(5)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id])->assertOk()->json('inspection_assignment_id');
    }

    private function inspect(int $assignment, int $condition = 5, array $extra = [])
    {
        return $this->actor(5)->postJson('/api/inspections', [...['action' => 'submit', 'inspection_assignment_id' => $assignment, 'inspection_date' => '2026-11-24', 'observed_location_id' => 1, 'observed_condition_rate_id' => $condition, 'identity_verified' => true, 'location_verified' => true, 'condition_verified' => true, 'findings' => 'Verified physical findings.', 'unserviceable_reason' => 'Damaged beyond economical repair.'], ...$extra]);
    }

    public function test_flag_is_visible_without_scanning_or_creating_a_report_and_preserves_custody(): void
    {
        $this->flag(['status' => 'approved'])->assertOk();
        $this->actor(2)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.status', 'reported');
        $this->actor(4)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.asset_id', 1);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2, 'status_id' => 2]);
        $this->assertDatabaseHas('issuance', ['asset_id' => 1, 'status_id' => 2, 'date_returned' => null]);
        $this->assertDatabaseCount('inventory_count', 0);
        $this->assertDatabaseCount('unserviceable_reports', 0);
    }

    public function test_scope_permissions_and_required_observation_are_enforced(): void
    {
        $this->flag(['session_id' => 20])->assertForbidden();
        $this->flag(['asset_id' => 2])->assertUnprocessable();
        $this->flag(['asset_found' => false])->assertUnprocessable();
        $this->flag(['reason' => '   '])->assertUnprocessable();
        $this->actor(3)->postJson('/api/unserviceable-assets', ['action' => 'flag'])->assertForbidden();
        DB::table('inventory_count_session')->where('inventory_count_session_id', 10)->update(['status_id' => 14]);
        $this->flag()->assertConflict();
        $this->assertDatabaseCount(UnserviceableAssetFlags::TABLE, 0);
    }

    public function test_asset_photos_come_from_the_authorized_asset_record_and_preserve_missing_values(): void
    {
        DB::statement('ALTER TABLE asset ADD COLUMN asset_image TEXT');
        DB::table('asset')->where('asset_id', 1)->update(['asset_image' => 'laptop photo.jpg']);
        $this->flag()->assertOk();
        $this->actor(4)->getJson('/api/unserviceable-assets?asset_id=1')->assertOk()->assertJsonPath('record.asset_image', 'laptop photo.jpg')->assertJsonPath('record.asset_image_url', 'http://localhost/PCPE-Inventory-Management-System/uploads/asset_images/laptop%20photo.jpg');
        $this->actor(6)->getJson('/api/unserviceable-assets?asset_id=1')->assertNotFound();
        DB::table('asset')->where('asset_id', 1)->update(['asset_image' => null]);
        $this->actor(4)->getJson('/api/unserviceable-assets?asset_id=1')->assertOk()->assertJsonPath('record.asset_image', null)->assertJsonPath('record.asset_image_url', null);
    }

    public function test_other_clerks_cannot_view_unassigned_assets_or_their_history(): void
    {
        $this->flag()->assertOk();
        $this->actor(6)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('total', 0);
        $this->actor(6)->getJson('/api/unserviceable-assets?asset_id=1')->assertNotFound();
        $this->actor(4)->postJson('/api/unserviceable-assets', ['action' => 'assign', 'asset_id' => 1])->assertForbidden();
    }

    public function test_flags_go_directly_to_inspectors_without_custodian_assignment(): void
    {
        $id = $this->flag()->assertOk()->json('flag_id');
        $this->actor(5)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.can_start', true);
        $this->assertDatabaseHas('notification', ['user_id' => 5, 'title' => 'Unserviceable Asset Flagged']);
        $this->assertDatabaseHas('notification', ['user_id' => 7, 'title' => 'Unserviceable Asset Flagged']);
        $payload = ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id];
        $this->actor(2)->postJson('/api/unserviceable-assets', $payload)->assertForbidden();
        $this->actor(4)->postJson('/api/unserviceable-assets', $payload)->assertForbidden();
        $this->actor(2)->postJson('/api/unserviceable-assets', ['action' => 'assign', 'asset_id' => 1, 'flag_id' => $id])->assertForbidden();
        $this->actor(5)->postJson('/api/unserviceable-assets', [...$payload, 'inspector_id' => 7, 'assigned_by_user_id' => 2])->assertOk();
        $this->assertDatabaseHas('inspection_assignment', ['asset_id' => 1, 'assigned_to_user_id' => 5, 'assigned_by_user_id' => 5, 'status' => 'In Progress']);
        $this->assertDatabaseCount('unserviceable_reports', 0);
        $this->assertDatabaseHas('issuance', ['asset_id' => 1, 'status_id' => 2]);
    }

    public function test_the_first_inspector_claims_the_flag_and_other_inspectors_cannot_take_it(): void
    {
        $assignment = $this->assignment();
        $id = DB::table(UnserviceableAssetFlags::TABLE)->value('flag_id');
        $this->actor(5)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.can_continue', true)->assertJsonPath('records.0.can_start', false);
        $this->actor(7)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.can_continue', false)->assertJsonPath('records.0.can_start', false);
        $this->actor(7)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id])->assertConflict();
        $this->actor(7)->postJson('/api/inspections', ['action' => 'submit', 'inspection_assignment_id' => $assignment])->assertNotFound();
        $this->assertDatabaseCount('inspection_assignment', 1);
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $assignment, 'assigned_to_user_id' => 5]);
    }

    public function test_existing_assigned_flag_inspections_can_be_continued_by_their_inspector(): void
    {
        $id = $this->flag()->assertOk()->json('flag_id');
        $assignment = DB::table('inspection_assignment')->insertGetId(['asset_id' => 1, 'assigned_to_user_id' => 5, 'assigned_by_user_id' => 2, 'status' => 'Assigned', 'inspection_scope' => 'Unserviceable']);
        DB::table(UnserviceableAssetFlags::TABLE)->where('flag_id', $id)->update(['status' => 'inspection', 'inspection_assignment_id' => $assignment]);
        $this->actor(5)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id])->assertOk()->assertJsonPath('inspection_assignment_id', $assignment);
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $assignment, 'status' => 'In Progress', 'assigned_by_user_id' => 2]);
        $this->assertDatabaseCount('inspection_assignment', 1);
    }

    public function test_historical_inspections_are_not_presented_as_the_current_flag_assessment(): void
    {
        $old = DB::table('inspection_assignment')->insertGetId(['asset_id' => 1, 'assigned_to_user_id' => 5, 'status' => 'Completed', 'inspection_scope' => 'Asset']);
        DB::table('inspection_record')->insert(['asset_id' => 1, 'inspection_assignment_id' => $old, 'inspection_date' => '2026-08-19', 'findings' => 'Earlier serviceable condition.']);
        $this->flag()->assertOk();
        $this->actor(4)->getJson('/api/unserviceable-assets?asset_id=1')->assertOk()->assertJsonPath('current_assessment', null)->assertJsonCount(1, 'previous_inspections')->assertJsonPath('record.inspection_assignment_id', null);
        $assignment = $this->assignment();
        $this->inspect($assignment)->assertOk();
        $this->actor(4)->getJson('/api/unserviceable-assets?asset_id=1')->assertOk()->assertJsonPath('current_assessment.assignment_id', $assignment)->assertJsonCount(1, 'current_assessment.records')->assertJsonCount(1, 'previous_inspections');
    }

    public function test_active_history_office_and_location_search_filters_can_be_combined(): void
    {
        $id = $this->flag()->assertOk()->json('flag_id');
        $this->actor(2)->postJson('/api/unserviceable-assets', ['action' => 'close', 'asset_id' => 1, 'flag_id' => $id, 'reason' => 'Mistaken flag.'])->assertOk();
        $this->actor(6)->postJson('/api/unserviceable-assets', ['action' => 'flag', 'asset_id' => 2, 'session_id' => 20, 'observed_location' => 'Warehouse B', 'reason' => 'Damaged cabinet.', 'asset_found' => true])->assertOk();
        $this->actor(5)->getJson('/api/unserviceable-assets?view=active&status=all&office_id=2&search=Warehouse')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.asset_id', 2)->assertJsonPath('tabs.active', 1)->assertJsonPath('tabs.history', 1);
        $this->actor(5)->getJson('/api/unserviceable-assets?view=history&status=all&office_id=1')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.status', 'closed');
        $this->actor(4)->getJson('/api/unserviceable-assets?view=active&status=all')->assertOk()->assertJsonPath('total', 0)->assertJsonCount(1, 'offices');
    }

    public function test_an_unrelated_active_inspection_does_not_become_the_flag_assessment(): void
    {
        $id = $this->flag()->assertOk()->json('flag_id');
        DB::table('inspection_assignment')->insert(['asset_id' => 1, 'assigned_to_user_id' => 5, 'status' => 'Assigned', 'inspection_scope' => 'Maintenance']);
        $this->actor(5)->getJson('/api/unserviceable-assets?asset_id=1')->assertOk()->assertJsonPath('current_assessment', null)->assertJsonPath('record.status', 'reported')->assertJsonPath('record.can_start', false);
        $this->actor(5)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id])->assertConflict();
        $this->assertDatabaseCount('inspection_assignment', 1);
    }

    public function test_fund_names_filtering_and_missing_values_respect_asset_scope(): void
    {
        DB::statement('CREATE TABLE fund_source (fund_code TEXT PRIMARY KEY, fund_name TEXT)');
        DB::table('fund_source')->insert([['fund_code' => 'GF', 'fund_name' => 'General Fund'], ['fund_code' => 'STF', 'fund_name' => 'Special Trust Fund'], ['fund_code' => 'LOCAL', 'fund_name' => 'Local Research Fund']]);
        DB::table('asset')->where('asset_id', 2)->update(['fund_source' => 'STF']);
        $this->flag()->assertOk();
        $this->actor(6)->postJson('/api/unserviceable-assets', ['action' => 'flag', 'asset_id' => 2, 'session_id' => 20, 'observed_location' => 'Office B', 'reason' => 'Damaged.', 'asset_found' => true])->assertOk();
        $this->actor(2)->getJson('/api/unserviceable-assets?fund_source=GF')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.asset_id', 1)->assertJsonPath('records.0.fund_source', 'GF')->assertJsonPath('records.0.fund_name', 'General Fund');
        $this->actor(5)->getJson('/api/unserviceable-assets?view=active&status=reported&office_id=2&fund_source=stf')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.asset_id', 2)->assertJsonPath('records.0.fund_name', 'Special Trust Fund');
        $this->actor(4)->getJson('/api/unserviceable-assets?fund_source=STF')->assertOk()->assertJsonPath('total', 0)->assertJsonCount(1, 'funds')->assertJsonPath('funds.0.fund_code', 'GF');
        DB::table('asset')->where('asset_id', 1)->update(['fund_source' => ' local ']);
        $this->actor(2)->getJson('/api/unserviceable-assets?fund_source=LOCAL&search=Research')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.fund_name', 'Local Research Fund');
        DB::table('asset')->where('asset_id', 1)->update(['fund_source' => null]);
        $this->actor(4)->getJson('/api/unserviceable-assets?fund_source=__missing__')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.fund_source', null)->assertJsonPath('records.0.fund_name', null)->assertJsonPath('has_missing_fund', true)->assertJsonCount(0, 'funds');
        DB::table('asset')->where('asset_id', 1)->update(['fund_source' => 'OTHER']);
        $this->actor(4)->getJson('/api/unserviceable-assets?fund_source=OTHER')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.fund_source', 'OTHER')->assertJsonPath('records.0.fund_name', null);
        $this->actor(4)->getJson('/api/unserviceable-assets?fund_source[]=GF')->assertUnprocessable();
    }

    public function test_duplicate_flags_share_one_active_entry_and_keep_additional_observations(): void
    {
        $first = $this->flag()->assertOk()->json('flag_id');
        $this->flag(['reason' => 'Additional damaged wiring found.'])->assertOk()->assertJsonPath('flag_id', $first);
        $this->assertSame(1, DB::table(UnserviceableAssetFlags::TABLE)->whereNotNull('active_asset_id')->count());
        $this->actor(2)->getJson('/api/unserviceable-assets?asset_id=1')->assertOk()->assertJsonCount(2, 'history');
        $this->actor(2)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.flag_id', $first);
    }

    public function test_existing_committee_findings_are_listed_without_reports_and_can_start_inspection(): void
    {
        DB::table('inventory_physical_verification')->insert(['verification_id' => 9, 'inventory_count_session_id' => 10, 'asset_id' => 1, 'result' => 'found', 'observed_condition_rate_id' => 5, 'observed_location' => 'Office A', 'remarks' => 'Committee confirms damage.', 'recorded_by_user_id' => 4, 'recorded_at' => now()->subHour()]);
        $this->actor(2)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.source_type', 'inventory_physical_verification');
        $this->actor(5)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.can_start', true);
        $this->actor(5)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'source_type' => 'inventory_physical_verification', 'source_id' => 9])->assertOk();
        $this->assertDatabaseHas(UnserviceableAssetFlags::TABLE, ['source_id' => 9, 'status' => 'inspection']);
        $this->assertDatabaseCount('unserviceable_reports', 0);
    }

    public function test_recording_an_unserviceable_committee_finding_also_creates_a_visible_flag_atomically(): void
    {
        $this->actor(4)->postJson('/api/physical-verifications', ['session_id' => 10, 'asset_id' => 1, 'previous_verification_id' => 0,
            'result' => 'found', 'observed_condition_rate_id' => 5, 'observed_location' => 'Office A',
            'accountability_findings' => 'End user identified.', 'remarks' => 'Committee observed severe damage.', 'committee_confirmed' => true,
        ])->assertOk();
        $this->assertDatabaseHas(UnserviceableAssetFlags::TABLE, ['asset_id' => 1, 'source_type' => 'inventory_physical_verification', 'status' => 'reported']);
        $this->actor(2)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('total', 1);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2]);
    }

    public function test_an_existing_report_or_inspection_cannot_be_duplicated_from_the_list(): void
    {
        $id = $this->flag()->assertOk()->json('flag_id');
        DB::table('unserviceable_reports')->insert(['report_number' => 'TEST-REPORT', 'status' => 'draft', 'version' => 1, 'created_by' => 4, 'snapshot' => json_encode(['rows' => [['asset_id' => 1]]])]);
        $this->actor(5)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.can_start', false)->assertJsonPath('records.0.report_number', 'TEST-REPORT');
        $this->actor(5)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id])->assertConflict();
        $this->assertDatabaseCount('inspection_assignment', 0);
        DB::table('unserviceable_reports')->delete();
        $payload = ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id];
        $first = $this->actor(5)->postJson('/api/unserviceable-assets', $payload)->assertOk()->json('inspection_assignment_id');
        $this->actor(5)->postJson('/api/unserviceable-assets', $payload)->assertOk()->assertJsonPath('inspection_assignment_id', $first);
        $this->assertDatabaseCount('inspection_assignment', 1);
    }

    public function test_verified_inspection_creates_a_decision_case_without_approving_disposal_or_clearing_custody(): void
    {
        $assignment = $this->assignment();
        $this->inspect($assignment)->assertOk();
        $this->assertDatabaseHas(UnserviceableAssetFlags::TABLE, ['status' => 'decision', 'inspection_assignment_id' => $assignment]);
        $this->assertDatabaseHas('disposal_case', ['source' => 'unserviceable_inspection', 'status' => 'inspector_reviewed']);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 5, 'status_id' => 4]);
        $this->assertDatabaseHas('issuance', ['asset_id' => 1, 'status_id' => 2]);
        $this->actor(2)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.status', 'decision');
        $this->assertCount(1, app(LegacyReportCandidates::class)->rows());
    }

    public function test_unverified_or_stale_inspections_roll_back_the_entire_completion(): void
    {
        $assignment = $this->assignment();
        $this->inspect($assignment, 5, ['identity_verified' => false])->assertUnprocessable();
        $this->assertDatabaseCount('inspection_record', 0);
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $assignment, 'status' => 'In Progress']);
        DB::table('inventory_physical_verification')->insert(['inventory_count_session_id' => 10, 'asset_id' => 1, 'result' => 'found', 'observed_condition_rate_id' => 2, 'recorded_by_user_id' => 4, 'recorded_at' => now()->addSecond()]);
        $this->inspect($assignment)->assertConflict();
        $this->assertDatabaseCount('inspection_record', 0);
        $this->assertDatabaseCount('disposal_case', 0);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2]);
    }

    public function test_repairable_and_serviceable_findings_close_the_flag_and_preserve_the_history(): void
    {
        $assignment = $this->assignment();
        $this->inspect($assignment, 4)->assertOk();
        $this->assertDatabaseHas(UnserviceableAssetFlags::TABLE, ['status' => 'closed', 'active_asset_id' => null]);
        $this->assertDatabaseHas('asset_maintenance_log', ['maintenance_type' => 'Repair Assessment', 'maintenance_status' => 'requested']);
        $this->assertDatabaseCount('disposal_case', 0);
        $this->flag(['reason' => 'New damage after further use.'])->assertOk();
        $id = DB::table(UnserviceableAssetFlags::TABLE)->whereNotNull('active_asset_id')->value('flag_id');
        $assignment = $this->actor(5)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id])->assertOk()->json('inspection_assignment_id');
        $this->inspect($assignment, 2)->assertOk();
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 2, 'condition_rate_id' => 2]);
        $this->actor(2)->getJson('/api/unserviceable-assets?status=all')->assertOk()->assertJsonPath('records.0.status', 'closed');
    }

    public function test_a_verified_matching_custody_return_preserves_the_original_supporting_assessment(): void
    {
        $original = $this->assignment();
        $this->inspect($original)->assertOk();
        $returnId = DB::table('inspection_assignment')->insertGetId(['asset_id' => 1, 'assigned_to_user_id' => 5, 'status' => 'Completed', 'inspection_scope' => 'Return']);
        DB::table('inspection_record')->insert(['asset_id' => 1, 'inspector_user_id' => 5, 'inspection_assignment_id' => $returnId, 'inspection_date' => '2026-11-24', 'observed_condition_rate_id' => 5, 'identity_verified' => 1, 'location_verified' => 1, 'condition_verified' => 1, 'findings' => 'Same condition confirmed at receipt.']);
        DB::table('asset_return')->insert(['asset_return_id' => 1, 'asset_id' => 1, 'inspection_assignment_id' => $returnId, 'status' => 'completed', 'received_at' => now()]);
        $rows = app(LegacyReportCandidates::class)->rows();
        $this->assertCount(1, $rows);
        $this->assertSame($original, $rows[0]['evidence_inspection_assignment_id']);
        DB::table('inspection_record')->where('inspection_assignment_id', $returnId)->update(['observed_condition_rate_id' => 4]);
        $this->assertSame([], app(LegacyReportCandidates::class)->rows());
    }

    public function test_closing_a_flag_cancels_its_assignment_without_deleting_observations(): void
    {
        $assignment = $this->assignment();
        $id = DB::table(UnserviceableAssetFlags::TABLE)->value('flag_id');
        $this->actor(2)->postJson('/api/unserviceable-assets', ['action' => 'close', 'asset_id' => 1, 'flag_id' => $id, 'reason' => 'Mistaken asset identification; investigate separately.'])->assertOk();
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $assignment, 'status' => 'Cancelled']);
        $this->assertDatabaseCount(UnserviceableAssetFlags::TABLE, 1);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 2]);
    }

    public function test_a_declined_case_and_its_report_do_not_block_a_new_damage_assessment(): void
    {
        $first = $this->assignment();
        $this->inspect($first)->assertOk();
        $oldCase = DB::table('disposal_case')->value('disposal_case_id');
        $oldRow = ['asset_id' => 1, 'source_type' => 'disposal_case', 'source_id' => $oldCase];
        DB::table('unserviceable_reports')->insert(['report_number' => 'OLD-REPORT', 'status' => 'finalized', 'snapshot' => json_encode(['rows' => [$oldRow]])]);
        DB::table('disposal_case')->where('disposal_case_id', $oldCase)->update(['status' => 'not_candidate']);
        $id = $this->flag(['reason' => 'New damage after repair.'])->assertOk()->json('flag_id');
        $this->actor(5)->getJson('/api/unserviceable-assets')->assertOk()->assertJsonPath('records.0.status', 'reported')->assertJsonPath('records.0.report_id', null)->assertJsonPath('records.0.can_start', true);
        $next = $this->actor(5)->postJson('/api/unserviceable-assets', ['action' => 'start', 'asset_id' => 1, 'flag_id' => $id])->assertOk()->json('inspection_assignment_id');
        $this->inspect($next)->assertOk();
        $rows = app(LegacyReportCandidates::class)->rows();
        $this->assertCount(1, $rows);
        $this->assertNotSame($oldCase, $rows[0]['source_id']);
        $this->assertCount(1, app(\App\Services\AutomaticDisposalBatches::class)->groups($rows));
        $this->assertDatabaseCount('unserviceable_reports', 1);
    }

    public function test_search_and_pagination_include_more_than_two_hundred_assets(): void
    {
        for ($id = 10; $id <= 260; $id++) {
            DB::table('asset')->insert($this->asset($id));
            DB::table(UnserviceableAssetFlags::TABLE)->insert(['asset_id' => $id, 'active_asset_id' => $id, 'inventory_count_session_id' => 10, 'flagged_by_user_id' => 4, 'observed_location' => 'Office A', 'reason' => 'Damaged', 'status' => 'reported', 'created_at' => now(), 'updated_at' => now()]);
        }
        $this->actor(2)->getJson('/api/unserviceable-assets?page=26&per_page=10')->assertOk()->assertJsonPath('total', 251)->assertJsonCount(1, 'records');
        $this->actor(2)->getJson('/api/unserviceable-assets?search=TEST-260')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('records.0.asset_id', 260);
    }
}
