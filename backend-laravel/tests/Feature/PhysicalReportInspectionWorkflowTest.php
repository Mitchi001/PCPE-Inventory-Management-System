<?php

namespace Tests\Feature;

use App\Services\ReportInspectionWorkflow;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class PhysicalReportInspectionWorkflowTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, status_id INTEGER, condition_rate_id INTEGER)',
            'CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, asset_id INTEGER, inventory_count_session_id INTEGER, scanned_by_user_id INTEGER, inventory_session_helper_id INTEGER, scanned_at TEXT, scan_datetime TEXT, created_at TEXT)',
            'CREATE TABLE inventory_physical_verification (verification_id INTEGER PRIMARY KEY, asset_id INTEGER, inventory_count_session_id INTEGER, result TEXT, observed_condition_rate_id INTEGER, recorded_at TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, inventory_count_id INTEGER, inspection_scope TEXT, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, assigned_date TEXT, reason_for_inspection TEXT, priority TEXT, status TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE report_inspection_assignment (id INTEGER PRIMARY KEY, report_id INTEGER, inspection_assignment_id INTEGER)',
            'CREATE TABLE unserviceable_reports (id INTEGER PRIMARY KEY, status TEXT, version INTEGER, snapshot TEXT, updated_at TEXT)',
            'CREATE TABLE unserviceable_report_versions (id INTEGER PRIMARY KEY, report_id INTEGER, version INTEGER, actor_id INTEGER, action TEXT, snapshot TEXT, created_at TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER)',
            'CREATE TABLE disposal_case (disposal_case_id INTEGER PRIMARY KEY, asset_id INTEGER, source TEXT, source_reference_id INTEGER, recommended_by_user_id INTEGER, reason TEXT, inspector_findings TEXT, validation_remarks TEXT, status TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY, asset_id INTEGER, maintenance_date TEXT, maintenance_type TEXT, maintenance_status TEXT, fault_type TEXT, remarks TEXT, requested_by_user_id INTEGER, created_at TEXT, updated_at TEXT)',
        ] as $sql) DB::statement($sql);
        DB::table('user_type')->insert(['user_type_id' => 5, 'role' => 'Inspector']);
        DB::table('user')->insert(['user_id' => 5, 'user_type_id' => 5, 'status_id' => 16, 'first_name' => 'Test', 'last_name' => 'Inspector']);
        DB::table('asset')->insert(['asset_id' => 1, 'status_id' => 1, 'condition_rate_id' => 2]);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 10, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'result' => 'found', 'observed_condition_rate_id' => 5, 'recorded_at' => '2026-10-09 09:00:00']);
        DB::table('unserviceable_reports')->insert(['id' => 1, 'status' => 'submitted', 'version' => 1, 'snapshot' => json_encode($this->snapshot())]);
    }

    private function row(): array
    {
        return ['asset_id' => 1, 'source_type' => 'inventory_physical_verification', 'source_id' => 10,
            'physical_verification_id' => 10, 'inventory_count_session_id' => 7, 'scan_source_id' => null, 'clerk_condition_id' => 5];
    }

    private function snapshot(): array
    {
        return ['report_number' => 'TEST-PHYSICAL', 'rows' => [$this->row()], 'fields' => []];
    }

    private function accept(?array $snapshot = null): array
    {
        $accepted = DB::transaction(fn () => app(ReportInspectionWorkflow::class)->accept(1, $snapshot ?? $this->snapshot(),
            ['inspector_id' => 5, 'instructions' => 'Verify committee finding', 'reuse_existing' => true], 2));
        DB::table('unserviceable_reports')->where('id', 1)->update(['status' => 'inspection', 'snapshot' => json_encode($accepted)]);
        return $accepted;
    }

    private function complete(int $condition = 5): array
    {
        $assignment = DB::table('inspection_assignment')->first();
        $data = ['identity_verified' => true, 'location_verified' => true, 'condition_verified' => true,
            'observed_condition_rate_id' => $condition, 'findings' => 'Physical inspection evidence',
            'unserviceable_reason' => 'Beyond economical repair', 'inspection_date' => '2026-10-09', 'appraised_value' => 500];
        DB::transaction(function () use ($assignment, $data) {
            $workflow = app(ReportInspectionWorkflow::class);
            $report = $workflow->lockReport((int) $assignment->inspection_assignment_id);
            DB::table('inspection_assignment')->where('inspection_assignment_id', $assignment->inspection_assignment_id)->update(['status' => 'Completed']);
            $workflow->sync($report, $assignment, $data, 5);
        });
        return json_decode(DB::table('unserviceable_reports')->where('id', 1)->value('snapshot'), true);
    }

    private function reject(callable $operation): void
    {
        try {
            $operation();
            $this->fail('Expected a guarded conflict.');
        } catch (HttpException $error) {
            $this->assertSame(409, $error->getStatusCode());
        }
    }

    public function test_unscanned_committee_finding_creates_nullable_scan_assignment_and_linked_case(): void
    {
        $accepted = $this->accept();
        $this->assertDatabaseCount('inventory_count', 0);
        $this->assertDatabaseHas('inspection_assignment', ['asset_id' => 1, 'inventory_count_id' => null]);
        $this->assertDatabaseHas('report_inspection_assignment', ['report_id' => 1, 'inspection_assignment_id' => $accepted['rows'][0]['inspection_assignment_id']]);
        $result = $this->complete();
        $this->assertSame('inspected', $result['status']);
        $this->assertDatabaseHas('disposal_case', ['disposal_case_id' => $result['rows'][0]['disposal_case_id'], 'asset_id' => 1,
            'source' => 'inventory_verification', 'source_reference_id' => 10, 'status' => 'inspector_reviewed']);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 5, 'status_id' => 4]);
        $this->assertTrue(app(ReportInspectionWorkflow::class)->inspectionIsCurrent($result['rows'][0], 1));
        $this->assertDatabaseCount('inventory_count', 0);
    }

    public function test_helper_scan_is_optional_supporting_evidence_and_same_inventory_rescan_is_not_stale(): void
    {
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'inventory_session_helper_id' => 22, 'scanned_by_user_id' => null, 'scanned_at' => '2026-10-09 10:00:00']);
        $snapshot = $this->snapshot();
        $snapshot['rows'][0]['scan_source_id'] = 1;
        $this->accept($snapshot);
        $result = $this->complete();
        $this->assertTrue(app(ReportInspectionWorkflow::class)->inspectionIsCurrent($result['rows'][0], 1));
        $this->assertDatabaseHas('inventory_count', ['inventory_count_id' => 1, 'scanned_by_user_id' => null, 'inventory_session_helper_id' => 22]);
        $this->assertDatabaseHas('inspection_assignment', ['inventory_count_id' => null]);
    }

    public function test_only_newer_different_inventory_scan_supersedes_finding_and_identity_is_enforced(): void
    {
        $workflow = app(ReportInspectionWorkflow::class);
        DB::table('inventory_count')->insert(['inventory_count_id' => 100, 'asset_id' => 1, 'inventory_count_session_id' => 8, 'scanned_at' => '2026-10-09 08:59:59']);
        $this->assertTrue($workflow->observationIsCurrent($this->row()));
        DB::table('inventory_count')->update(['scanned_at' => '2026-10-09 09:00:01']);
        $this->assertFalse($workflow->observationIsCurrent($this->row()));
        $this->reject(fn () => $this->accept());
        DB::table('inventory_count')->delete();
        foreach ([['asset_id' => 2], ['inventory_count_session_id' => 8], ['source_id' => 11], ['physical_verification_id' => 11], ['clerk_condition_id' => 4]] as $change) {
            $this->assertFalse($workflow->observationIsCurrent([...$this->row(), ...$change]));
        }
        DB::table('inventory_physical_verification')->insert(['verification_id' => 11, 'asset_id' => 1, 'inventory_count_session_id' => 8,
            'result' => 'not_found', 'recorded_at' => '2026-10-09 09:01:00']);
        $this->assertFalse($workflow->observationIsCurrent($this->row()));
    }

    public function test_active_custody_is_preserved_and_inspection_remains_current_after_disposal_approval(): void
    {
        DB::table('asset')->update(['status_id' => 2]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        $this->accept();
        $result = $this->complete();
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 5, 'status_id' => 2]);
        DB::table('asset')->update(['status_id' => 5]);
        $this->assertTrue(app(ReportInspectionWorkflow::class)->inspectionIsCurrent($result['rows'][0], 1));
        DB::table('inspection_assignment')->update(['inventory_count_id' => 1]);
        $this->assertFalse(app(ReportInspectionWorkflow::class)->inspectionIsCurrent($result['rows'][0], 1));
    }

    public function test_poor_condition_routes_to_repair_and_serviceable_condition_returns_to_active_use(): void
    {
        $this->accept();
        $poor = $this->complete(4);
        $this->assertSame('Repair assessment', $poor['rows'][0]['recommended_action']);
        $this->assertDatabaseHas('asset', ['condition_rate_id' => 4, 'status_id' => 4]);
        $this->assertDatabaseHas('asset_maintenance_log', ['asset_id' => 1, 'maintenance_type' => 'Repair Assessment', 'maintenance_status' => 'requested']);
        $this->assertDatabaseCount('disposal_case', 0);
        DB::table('unserviceable_reports')->update(['status' => 'inspection']);
        $serviceable = $this->complete(2);
        $this->assertSame('Return to active use', $serviceable['rows'][0]['recommended_action']);
        $this->assertDatabaseHas('asset', ['condition_rate_id' => 2, 'status_id' => 1]);
        $this->assertDatabaseCount('disposal_case', 0);
    }

    public function test_arbitrary_null_scan_assignment_cannot_be_reused_for_physical_report(): void
    {
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 1, 'asset_id' => 1,
            'inventory_count_id' => null, 'assigned_to_user_id' => 5, 'status' => 'Assigned']);
        $this->reject(fn () => $this->accept());
        $this->assertDatabaseCount('report_inspection_assignment', 0);
        $this->assertDatabaseCount('inspection_assignment', 1);
    }

    public function test_unrelated_open_case_and_transfer_block_without_mutating_evidence(): void
    {
        $this->accept();
        DB::table('disposal_case')->insert(['disposal_case_id' => 1, 'asset_id' => 1, 'source' => 'return_inspection', 'source_reference_id' => 10, 'status' => 'inspector_reviewed']);
        $this->reject(fn () => $this->complete());
        $this->assertDatabaseHas('asset', ['condition_rate_id' => 2, 'status_id' => 1]);
        $this->assertDatabaseHas('inspection_assignment', ['status' => 'Assigned']);
        $this->assertDatabaseCount('unserviceable_report_versions', 0);
        DB::table('disposal_case')->delete();
        DB::statement('CREATE TABLE asset_transfer_request (id INTEGER PRIMARY KEY, open_asset_id INTEGER)');
        DB::table('asset_transfer_request')->insert(['id' => 1, 'open_asset_id' => 1]);
        $this->reject(fn () => $this->complete());
        $this->assertDatabaseCount('disposal_case', 0);
        $this->assertDatabaseHas('asset', ['condition_rate_id' => 2, 'status_id' => 1]);
    }

    public function test_changed_finding_or_new_assignment_prevents_reuse_of_completed_inspection(): void
    {
        $accepted = $this->accept();
        $result = $this->complete();
        $reused = $this->accept($result);
        $this->assertSame($accepted['rows'][0]['inspection_assignment_id'], $reused['rows'][0]['inspection_assignment_id']);
        $this->assertDatabaseCount('inspection_assignment', 1);
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 2, 'asset_id' => 1, 'inventory_count_id' => null, 'assigned_to_user_id' => 5, 'status' => 'Completed']);
        $this->assertFalse(app(ReportInspectionWorkflow::class)->inspectionIsCurrent($result['rows'][0], 1));
        DB::table('inventory_physical_verification')->update(['result' => 'recheck']);
        $this->assertFalse(app(ReportInspectionWorkflow::class)->observationIsCurrent($this->row()));
    }

    public function test_reassessment_refreshes_its_own_case_and_cancels_obsolete_disposal_recommendation(): void
    {
        DB::table('disposal_case')->insert(['disposal_case_id' => 9, 'asset_id' => 1, 'source' => 'inventory_verification',
            'source_reference_id' => 10, 'recommended_by_user_id' => 77, 'reason' => 'Old reason', 'inspector_findings' => 'Old assessment', 'status' => 'inspector_reviewed']);
        $this->accept();
        $result = $this->complete();
        $this->assertSame(9, $result['rows'][0]['disposal_case_id']);
        $this->assertDatabaseCount('disposal_case', 1);
        $this->assertDatabaseHas('disposal_case', ['disposal_case_id' => 9, 'recommended_by_user_id' => 5,
            'reason' => 'Beyond economical repair', 'inspector_findings' => 'Physical inspection evidence']);
        DB::table('unserviceable_reports')->update(['status' => 'inspection']);
        $corrected = $this->complete(4);
        $this->assertArrayNotHasKey('disposal_case_id', $corrected['rows'][0]);
        $this->assertDatabaseHas('disposal_case', ['disposal_case_id' => 9, 'status' => 'not_candidate']);
        $this->assertDatabaseHas('asset_maintenance_log', ['asset_id' => 1, 'maintenance_type' => 'Repair Assessment']);
        $history = json_decode(DB::table('unserviceable_report_versions')->orderBy('id')->value('snapshot'), true);
        $this->assertSame(9, $history['rows'][0]['disposal_case_id']);
    }

    public function test_received_return_with_verified_same_condition_preserves_physical_report_proof(): void
    {
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        $this->accept();
        $result = $this->complete();
        $workflow = app(ReportInspectionWorkflow::class);
        $row = $result['rows'][0];
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 2, 'asset_id' => 1,
            'inventory_count_id' => null, 'inspection_scope' => 'Return', 'assigned_to_user_id' => 5, 'status' => 'Assigned']);
        $this->assertFalse($workflow->inspectionIsCurrent($row, 1));
        DB::table('inspection_assignment')->where('inspection_assignment_id', 2)->update(['status' => 'Completed']);
        // A scope label alone is not proof that custody was released.
        $this->assertFalse($workflow->inspectionIsCurrent($row, 1));
        DB::statement('CREATE TABLE asset_return (asset_return_id INTEGER PRIMARY KEY, asset_id INTEGER, inspection_assignment_id INTEGER, status TEXT, received_at TEXT)');
        DB::statement('CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY, asset_id INTEGER, inspection_assignment_id INTEGER, inspector_user_id INTEGER, observed_condition_rate_id INTEGER, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER)');
        DB::table('asset_return')->insert(['asset_return_id' => 1, 'asset_id' => 1, 'inspection_assignment_id' => 2, 'status' => 'completed', 'received_at' => null]);
        DB::table('inspection_record')->insert(['inspection_id' => 2, 'asset_id' => 1, 'inspection_assignment_id' => 2,
            'inspector_user_id' => 5, 'observed_condition_rate_id' => 5, 'identity_verified' => 1, 'location_verified' => 1, 'condition_verified' => 1]);
        $this->assertFalse($workflow->inspectionIsCurrent($row, 1));
        DB::table('asset_return')->update(['received_at' => '2026-10-09 11:00:00']);
        DB::table('issuance')->update(['status_id' => 3]);
        DB::table('asset')->update(['status_id' => 4]);
        $this->assertTrue($workflow->inspectionIsCurrent($row, 1));
        $this->assertTrue(DB::transaction(fn () => $workflow->inspectionIsCurrent($row, 1, true)));
        DB::table('inspection_record')->update(['observed_condition_rate_id' => 4]);
        $this->assertFalse($workflow->inspectionIsCurrent($row, 1));
        DB::table('inspection_record')->update(['observed_condition_rate_id' => 5, 'identity_verified' => 0]);
        $this->assertFalse($workflow->inspectionIsCurrent($row, 1));
        DB::table('inspection_record')->update(['identity_verified' => 1]);
        DB::table('inspection_assignment')->where('inspection_assignment_id', 2)->update(['inspection_scope' => 'Maintenance']);
        $this->assertFalse($workflow->inspectionIsCurrent($row, 1));
        DB::table('inspection_assignment')->where('inspection_assignment_id', 2)->update(['inspection_scope' => 'Return']);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 11, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'result' => 'found', 'observed_condition_rate_id' => 5, 'recorded_at' => '2026-10-09 11:01:00']);
        $this->assertFalse($workflow->inspectionIsCurrent($row, 1));
        $unchanged = json_decode(DB::table('unserviceable_reports')->value('snapshot'), true);
        $this->assertSame($row, $unchanged['rows'][0]);
    }
}
