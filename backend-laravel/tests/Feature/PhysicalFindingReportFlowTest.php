<?php

namespace Tests\Feature;

use App\Services\AssetDisposalPlan;
use App\Services\DisposalWorkflow;
use App\Services\InventorySchemaPrerequisites;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class PhysicalFindingReportFlowTest extends TestCase
{
    private const REPORTS = '/api/shared-unserviceable-reports';

    protected function setUp(): void
    {
        parent::setUp();
        // Every request below runs in-process against this private fixture, never the inventory database.
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        $this->travelTo(now()->setDate(2026, 10, 9)->setTime(9, 0));

        foreach ([
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE location (location_id INTEGER PRIMARY KEY, location_name TEXT, room_name TEXT, building TEXT)',
            'CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, property_number TEXT, description TEXT, date_acquired TEXT, asset_value REAL, fund_source TEXT, status_id INTEGER, condition_rate_id INTEGER, registration_status TEXT, registration_requested_by_user_id INTEGER)',
            'CREATE TABLE inventory_count_session (inventory_count_session_id INTEGER PRIMARY KEY, session_name TEXT, inventory_year INTEGER, scope_type TEXT, department_id INTEGER, parent_inventory_session_id INTEGER, assigned_clerk_user_id INTEGER, status_id INTEGER, created_at TEXT)',
            'CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER, asset_id INTEGER, scanned_by_user_id INTEGER, observed_condition_rate_id INTEGER, remarks TEXT, disposal_verification_status TEXT, discrepancy_status TEXT, condition_verification_status TEXT, scanned_at TEXT, scan_datetime TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE inventory_session_helper (inventory_session_helper_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER, token_hash TEXT)',
            'CREATE TABLE inventory_user_session_join (user_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER)',
            'CREATE TABLE inventory_physical_verification (verification_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_count_session_id INTEGER, asset_id INTEGER, result TEXT, observed_condition_rate_id INTEGER, observed_location TEXT, accountability_findings TEXT, remarks TEXT, recorded_by_user_id INTEGER, recorded_at TEXT, custody_json TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inventory_count_id INTEGER, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, assigned_date TEXT, reason_for_inspection TEXT, priority TEXT, status TEXT, inspection_scope TEXT, started_at TEXT, completed_at TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inspector_user_id INTEGER, inspection_assignment_id INTEGER, inspection_date TEXT, observed_location TEXT, observed_condition_rate_id INTEGER, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER, findings TEXT, remarks TEXT, unserviceable_reason TEXT, inspection_status TEXT, appraised_value REAL, created_at TEXT, updated_at TEXT, observed_location_id INTEGER)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER, accountability_document_id INTEGER, returned_condition_rate_id INTEGER)',
            'CREATE TABLE asset_return (asset_return_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inspection_assignment_id INTEGER, issuance_id INTEGER, maintenance_log_id INTEGER, status TEXT, received_at TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE asset_transfer_request (transfer_request_id INTEGER PRIMARY KEY, open_asset_id INTEGER)',
            'CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, maintenance_date TEXT, maintenance_type TEXT, maintenance_status TEXT, fault_type TEXT, remarks TEXT, requested_by_user_id INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE disposal_case (disposal_case_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, source TEXT, source_reference_id INTEGER, recommended_by_user_id INTEGER, reviewed_by_user_id INTEGER, finalized_by_user_id INTEGER, reason TEXT, inspector_findings TEXT, validation_remarks TEXT, status TEXT, date_disposed TEXT, mode_of_disposal TEXT, reference_number TEXT, final_remarks TEXT, disposal_id INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE disposal_type (disposal_type_id INTEGER PRIMARY KEY AUTOINCREMENT, mode_of_disposal TEXT)',
            'CREATE TABLE disposal (disposal_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, disposal_type_id INTEGER, inventory_count_id INTEGER, date_disposed TEXT, reference_number TEXT, iirup_number TEXT, finalized_by_user_id INTEGER, remarks TEXT, method_details TEXT, or_number TEXT, sale_amount REAL, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE asset_disposal_plan (id INTEGER PRIMARY KEY AUTOINCREMENT, source_type TEXT, source_id INTEGER, asset_id INTEGER, method TEXT, details TEXT, report_reference TEXT, report_snapshot TEXT, recorded_by INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE fund_source (fund_code TEXT, fund_name TEXT)',
            'CREATE TABLE system_settings (setting_key TEXT, setting_value TEXT)',
            'CREATE TABLE notification (notification_id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, title TEXT, message TEXT, is_read INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE audit_trail (audit_trail_id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, user_id INTEGER, timestamp TEXT, details TEXT)',
        ] as $sql) DB::statement($sql);
        DB::table('location')->insert(['location_id' => 1, 'location_name' => 'Property office']);
        (require database_path('migrations-history/pre-baseline/2026_09_20_000001_create_shared_unserviceable_reports.php'))->up();
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_reports', 'unserviceable_reports');
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_report_versions', 'unserviceable_report_versions');
        (require database_path('migrations-history/pre-baseline/2026_09_20_000003_create_report_inspection_assignment.php'))->up();

        // Only replace MariaDB information_schema verification with fixture table checks.
        // Real inspection prerequisites, reference checks, permissions and all business guards remain active.
        $this->app->instance(InventorySchemaPrerequisites::class, new class {
            public function assertCore(): void
            {
                $this->assertTables(['inventory_count', 'inventory_count_session', 'inventory_session_helper', 'inventory_user_session_join']);
            }

            public function assertTables(array $tables): void
            {
                foreach ($tables as $table) abort_unless(Schema::hasTable($table), 503, 'Missing test fixture table: '.$table);
            }
        });

        foreach ([2 => 'Property Custodian', 3 => 'End User', 4 => 'Clerk Inventory', 5 => 'Inspector'] as $id => $role) {
            DB::table('user_type')->insert(['user_type_id' => $id, 'role' => $role]);
            DB::table('user')->insert(['user_id' => $id, 'user_type_id' => $id, 'status_id' => 16, 'first_name' => $role, 'last_name' => 'Fixture']);
        }
        DB::table('user')->insert(['user_id' => 6, 'user_type_id' => 5, 'status_id' => 16, 'first_name' => 'Other', 'last_name' => 'Inspector']);
        foreach ([1 => 'Very Good', 2 => 'Good', 3 => 'Fair', 4 => 'Poor', 5 => 'Unserviceable'] as $id => $label) {
            DB::table('condition_rate')->insert(['condition_rate_id' => $id, 'condition_label' => $label]);
        }
        foreach (['Auction', 'Destruction', 'Donation', 'Transfer', 'Other'] as $mode) DB::table('disposal_type')->insert(['mode_of_disposal' => $mode]);
        DB::table('fund_source')->insert(['fund_code' => '01', 'fund_name' => 'General Fund']);
        DB::table('system_settings')->insert(['setting_key' => 'campus_name', 'setting_value' => 'Fixture Campus']);
        DB::table('article')->insert(['article_id' => 1, 'article_name' => 'Laptop']);
        DB::table('asset')->insert(['asset_id' => 1, 'article_id' => 1, 'property_number' => 'NO-QR-001', 'description' => 'Committee-assessed laptop', 'date_acquired' => '2024-01-01', 'asset_value' => 60000, 'fund_source' => '01', 'status_id' => 1, 'condition_rate_id' => 2, 'registration_status' => 'Registered']);
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 7, 'session_name' => 'Annual 2026 Inventory', 'inventory_year' => 2026, 'scope_type' => 'all', 'assigned_clerk_user_id' => 4, 'status_id' => 13, 'created_at' => now()]);
        $this->finding();
    }

    private function actor(int $id): self
    {
        $user = DB::table('user')->where('user_id', $id)->first();
        return $this->withSession(['user_id' => $id, 'user_type_id' => $user->user_type_id, 'user_type' => DB::table('user_type')->where('user_type_id', $user->user_type_id)->value('role')]);
    }

    private function finding(string $result = 'found', ?int $condition = 4): int
    {
        return DB::table('inventory_physical_verification')->insertGetId(['inventory_count_session_id' => 7, 'asset_id' => 1, 'result' => $result, 'observed_condition_rate_id' => $condition, 'observed_location' => 'Property office', 'accountability_findings' => 'In property office custody', 'remarks' => 'Committee found physical damage', 'recorded_by_user_id' => 4, 'recorded_at' => now()], 'verification_id');
    }

    private function acceptedReport(): array
    {
        $eligible = $this->actor(4)->getJson(self::REPORTS.'?mode=eligible')->assertOk()->assertJsonCount(1, 'rows')->json();
        $this->assertSame('inventory_physical_verification', $eligible['rows'][0]['source_type']);
        $this->assertNull($eligible['rows'][0]['scan_source_id']);
        $report = $this->postJson(self::REPORTS, [
            'action' => 'submit', 'automatic_group' => $eligible['automatic_groups'][0]['key'],
            'form_type' => 'ppe', 'as_at' => now()->toDateString(),
            'batch' => ['name' => 'Committee finding disposal batch', 'confirmed' => true],
            'fields' => ['entity' => 'Fixture Campus', 'fund_cluster' => '01', 'accountable_officer' => 'Property Custodian Fixture', 'designation' => 'Custodian', 'station' => 'Fixture Campus'],
            'items' => [['asset_id' => 1]],
        ])->assertCreated()->assertJsonPath('status', 'submitted')->json();
        $this->assertNull($report['rows'][0]['depreciation']);
        $this->assertNull($report['rows'][0]['impairment']);
        return $this->actor(2)->postJson(self::REPORTS, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'accept', 'inspector_id' => 5, 'scheduled_date' => now()->toDateString(), 'instructions' => 'Physically inspect the committee finding.',
            'review_header' => ['accountable_officer' => 'Property Custodian Fixture', 'entity' => 'Fixture Campus', 'designation' => 'Property Custodian'],
            'review_items' => [['asset_id' => 1, 'depreciation' => 1000, 'impairment' => 0]],
        ])->assertOk()->assertJsonPath('status', 'inspection')
            ->assertJsonPath('rows.0.depreciation', 1000)->assertJsonPath('rows.0.impairment', 0)
            ->assertJsonPath('rows.0.carrying_amount', 59000)->assertJsonPath('rows.0.financial_review.reviewed_by', 2)->json();
    }

    private function inspection(array $report): array
    {
        return ['action' => 'submit', 'inspection_assignment_id' => $report['rows'][0]['inspection_assignment_id'],
            'inspection_date' => now()->toDateString(), 'observed_location_id' => 1, 'observed_condition_rate_id' => 5,
            'identity_verified' => true, 'location_verified' => true, 'condition_verified' => true,
            'findings' => 'Mainboard and screen damaged beyond economical repair', 'unserviceable_reason' => 'Repair cost exceeds replacement cost', 'appraised_value' => 2000, 'remarks' => 'Inspected without requiring a QR scan'];
    }

    private function inspectedReport(): array
    {
        $report = $this->acceptedReport();
        $this->actor(5)->postJson('/api/inspections', $this->inspection($report))->assertOk()->assertJsonPath('success', true);
        return $this->actor(2)->getJson(self::REPORTS.'?id='.$report['id'])->assertOk()->assertJsonPath('status', 'inspected')->json();
    }

    private function finalizedReport(): array
    {
        $report = $this->inspectedReport();
        return $this->actor(2)->postJson(self::REPORTS, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'finalize',
            'batch' => ['name' => 'Committee finding disposal batch', 'confirmed' => true], 'signatories' => [],
            'final_header' => ['entity' => 'Fixture Campus', 'station' => 'Fixture Campus', 'designation' => 'Property Custodian'],
        ])->assertOk()->assertJsonPath('status', 'finalized')->json();
    }

    private function approval(array $report): array
    {
        return ['action' => 'verify_disposal_case', 'disposal_case_id' => $report['rows'][0]['disposal_case_id'], 'status' => 'candidate',
            'validation_remarks' => 'Reviewed inspection; approved destruction', 'approved_method' => 'Destruction', 'report_key' => 'unserviceable_reports:'.$report['id']];
    }

    private function actualDisposal(array $report): array
    {
        return ['action' => 'finalize_disposal_case', 'disposal_case_id' => $report['rows'][0]['disposal_case_id'],
            'date_disposed' => now()->toDateString(), 'mode_of_disposal' => 'Destruction', 'reference_number' => 'DISP-2026-001', 'remarks' => 'Destroyed under committee supervision'];
    }

    public function test_no_qr_finding_completes_through_real_inspection_and_disposal_endpoints(): void
    {
        $report = $this->inspectedReport();
        $row = $report['rows'][0];
        $caseId = $row['disposal_case_id'];
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $row['inspection_assignment_id'], 'inventory_count_id' => null, 'status' => 'Completed']);
        $this->assertDatabaseHas('disposal_case', ['disposal_case_id' => $caseId, 'source' => 'inventory_verification', 'source_reference_id' => $row['source_id'], 'asset_id' => 1, 'status' => 'inspector_reviewed']);
        $this->assertSame([['id' => 7, 'name' => 'Annual 2026 Inventory', 'inventory_year' => 2026]], $report['inventory_sessions']);
        $this->assertDatabaseHas('inventory_physical_verification', ['verification_id' => $row['source_id'], 'observed_condition_rate_id' => 4]);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 5, 'status_id' => 4]);

        $links = '/api/unserviceable-reports?mode=disposal-links&asset_id=1&source_type=disposal_case&source_id='.$caseId;
        $this->getJson($links)->assertOk()->assertJsonCount(0, 'reports');
        $this->postJson('/api/inventory-counts', $this->approval($report))->assertUnprocessable();
        $this->assertDatabaseCount('asset_disposal_plan', 0);
        $this->assertDatabaseHas('disposal_case', ['disposal_case_id' => $caseId, 'status' => 'inspector_reviewed']);
        $this->getJson('/api/unserviceable-reports?mode=eligible&stage=candidate')->assertOk()->assertJsonCount(0, 'rows');

        $report = $this->postJson(self::REPORTS, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'finalize',
            'batch' => ['name' => 'Committee finding disposal batch', 'confirmed' => true], 'signatories' => [],
            'final_header' => ['entity' => 'Fixture Campus', 'station' => 'Fixture Campus', 'designation' => 'Property Custodian'],
        ])->assertOk()->assertJsonPath('status', 'finalized')->json();
        $finalizedJson = DB::table('unserviceable_report_versions')->where('report_id', $report['id'])->where('version', $report['version'])->value('snapshot');
        $this->getJson($links)->assertOk()->assertJsonCount(1, 'reports')->assertJsonPath('reports.0.key', 'unserviceable_reports:'.$report['id']);
        $this->postJson('/api/inventory-counts', $this->approval($report))->assertOk()->assertJsonPath('status', 'candidate');
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 5]);
        $this->assertSame($report['report_number'], DB::table('asset_disposal_plan')->value('report_reference'));
        $this->assertSame(['can_complete' => true, 'blockers' => []], app(DisposalWorkflow::class)->completionReadiness('disposal_case', $caseId));
        $queueRow = (object) ['source_type' => 'disposal_case', 'record_key' => 'disposal_case:'.$caseId, 'disposal_case_id' => $caseId, 'asset_id' => 1];
        $this->assertTrue(app(DisposalWorkflow::class)->completionReadinessForRecords([$queueRow])[$queueRow->record_key]['can_complete']);

        $this->postJson(self::REPORTS, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'complete'])->assertUnprocessable();
        $this->postJson('/api/inventory-counts', $this->actualDisposal($report))->assertOk();
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 7]);
        $this->assertDatabaseHas('disposal_case', ['disposal_case_id' => $caseId, 'status' => 'disposed', 'reference_number' => 'DISP-2026-001']);
        $completed = $this->postJson(self::REPORTS, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'complete'])->assertOk()
            ->assertJsonPath('status', 'completed')->assertJsonPath('stage', 'disposed')->assertJsonPath('rows.0.mode_of_disposal', 'Destruction')
            ->assertJsonPath('rows.0.date_disposed', now()->toDateString())->assertJsonPath('rows.0.reference_number', 'DISP-2026-001')->json();
        $this->assertSame($row['source_id'], $completed['rows'][0]['physical_verification_id']);
        $this->assertSame($finalizedJson, DB::table('unserviceable_report_versions')->where('report_id', $report['id'])->where('version', $report['version'])->value('snapshot'));
        $this->getJson(self::REPORTS.'?id='.$report['id'].'&version='.$report['version'])->assertOk()->assertJsonPath('status', 'finalized')->assertJsonMissingPath('rows.0.date_disposed');
        $this->assertDatabaseCount('inventory_count', 0);
        $this->assertDatabaseCount('inventory_physical_verification', 1);
        $this->assertDatabaseCount('disposal', 1);
    }

    public function test_recheck_after_approval_blocks_actual_disposal_and_stale_report_link(): void
    {
        $report = $this->finalizedReport();
        $this->postJson('/api/inventory-counts', $this->approval($report))->assertOk();
        $this->travel(1)->minutes();
        $this->finding('recheck', null);
        $caseId = $report['rows'][0]['disposal_case_id'];
        $readiness = app(DisposalWorkflow::class)->completionReadiness('disposal_case', $caseId);
        $this->assertFalse($readiness['can_complete']);
        $this->assertContains('stale_evidence', array_column($readiness['blockers'], 'code'));
        $this->assertSame([], app(AssetDisposalPlan::class)->reports(1, 'disposal_case', $caseId));
        $this->postJson('/api/inventory-counts', $this->actualDisposal($report))->assertConflict();
        $this->postJson(self::REPORTS, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'complete'])->assertUnprocessable();
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 5]);
        $this->assertDatabaseHas('disposal_case', ['disposal_case_id' => $caseId, 'status' => 'candidate']);
        $this->assertDatabaseCount('disposal', 0);
        $this->assertDatabaseCount('inventory_count', 0);
    }

    public function test_only_assigned_inspector_can_submit_and_incomplete_verification_rolls_back(): void
    {
        $report = $this->acceptedReport();
        $this->actor(6)->postJson('/api/inspections', $this->inspection($report))->assertNotFound();
        $this->actor(5)->postJson('/api/inspections', [...$this->inspection($report), 'identity_verified' => false])->assertUnprocessable();
        $this->assertDatabaseCount('inspection_record', 0);
        $this->assertDatabaseCount('disposal_case', 0);
        $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => $report['rows'][0]['inspection_assignment_id'], 'status' => 'Assigned']);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 2, 'status_id' => 1]);
        $this->assertDatabaseHas('unserviceable_reports', ['id' => $report['id'], 'status' => 'inspection', 'version' => $report['version']]);
    }

    public function test_clerk_cannot_approve_and_active_custody_blocks_disposal_without_releasing_accountability(): void
    {
        $report = $this->finalizedReport();
        $this->actor(4)->postJson('/api/inventory-counts', $this->approval($report))->assertForbidden();
        $this->actor(2)->postJson('/api/inventory-counts', $this->approval($report))->assertOk();
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 3]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2, 'accountability_document_id' => 1]);
        $this->assertContains('active_issuance', array_column(app(DisposalWorkflow::class)->completionReadiness('disposal_case', $report['rows'][0]['disposal_case_id'])['blockers'], 'code'));
        $this->postJson('/api/inventory-counts', $this->actualDisposal($report))->assertConflict();
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2, 'accountability_document_id' => 1]);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 5]);
        $this->assertDatabaseCount('disposal', 0);
        $this->assertDatabaseCount('inventory_count', 0);
    }

    public function test_verified_received_return_preserves_original_finalized_assessment_and_allows_disposal(): void
    {
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 3]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2, 'accountability_document_id' => 1]);
        DB::table('asset')->where('asset_id', 1)->update(['status_id' => 2]);
        $report = $this->finalizedReport();
        $this->postJson('/api/inventory-counts', $this->approval($report))->assertOk();
        $savedReport = DB::table('unserviceable_reports')->where('id', $report['id'])->value('snapshot');

        // Fixture the separate custodian receipt boundary, then run the real required Return inspection.
        // Receipt authentication and identifier matching belong to AssetWorkflowTest.
        DB::table('issuance')->where('issuance_id', 1)->update(['status_id' => 3]);
        $returnAssignment = DB::table('inspection_assignment')->insertGetId(['asset_id' => 1, 'inventory_count_id' => null,
            'assigned_to_user_id' => 5, 'assigned_by_user_id' => 2, 'assigned_date' => now(), 'inspection_scope' => 'Return',
            'reason_for_inspection' => 'Returned asset received for inspection', 'priority' => 'High', 'status' => 'Assigned', 'created_at' => now(), 'updated_at' => now()], 'inspection_assignment_id');
        DB::table('asset_return')->insert(['asset_id' => 1, 'issuance_id' => 1, 'inspection_assignment_id' => $returnAssignment,
            'status' => 'inspection', 'received_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        $caseId = $report['rows'][0]['disposal_case_id'];
        $this->assertContains('active_inspection', array_column(app(DisposalWorkflow::class)->completionReadiness('disposal_case', $caseId)['blockers'], 'code'));
        $this->postJson('/api/inventory-counts', $this->actualDisposal($report))->assertConflict();

        $returnInspection = [...$this->inspection($report), 'inspection_assignment_id' => $returnAssignment];
        $this->actor(5)->postJson('/api/inspections', $returnInspection)->assertOk();
        $this->assertDatabaseHas('asset_return', ['inspection_assignment_id' => $returnAssignment, 'status' => 'completed']);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 3, 'returned_condition_rate_id' => 5]);
        $this->assertDatabaseCount('disposal_case', 1);
        $this->assertCount(1, app(AssetDisposalPlan::class)->reports(1, 'disposal_case', $caseId));
        $this->actor(2)->postJson('/api/inventory-counts', $this->approval($report))->assertOk();
        $this->assertTrue(app(DisposalWorkflow::class)->completionReadiness('disposal_case', $caseId)['can_complete']);
        $this->postJson('/api/inventory-counts', $this->actualDisposal($report))->assertOk();
        $this->postJson(self::REPORTS, ['id' => $report['id'], 'version' => $report['version'], 'action' => 'complete'])->assertOk()->assertJsonPath('status', 'completed');
        $this->assertSame($savedReport, DB::table('unserviceable_report_versions')->where('report_id', $report['id'])->where('version', $report['version'])->value('snapshot'));
        $this->assertDatabaseCount('inventory_count', 0);
    }
}
