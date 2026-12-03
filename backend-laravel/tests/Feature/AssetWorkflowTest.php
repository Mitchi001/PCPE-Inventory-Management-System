<?php

namespace Tests\Feature;

use App\Services\AssetReturnWorkflow;
use App\Services\DisposalWorkflow;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class AssetWorkflowTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // A private in-memory database, never the application's inventory database.
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, status_id INTEGER, property_number TEXT, qr_code_string TEXT, serial_number TEXT)',
            'CREATE TABLE location (location_id INTEGER PRIMARY KEY, location_name TEXT, room_name TEXT, building TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER, date_returned TEXT, accountability_document_id INTEGER)',
            'CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY, asset_id INTEGER, maintenance_type TEXT, maintenance_status TEXT, work_done TEXT, resolved_at TEXT, downtime_started_at TEXT, maintenance_date TEXT, fault_type TEXT, remarks TEXT, requested_by_user_id INTEGER, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, assigned_date TEXT, reason_for_inspection TEXT, priority TEXT, status TEXT, inspection_scope TEXT, created_at TEXT, updated_at TEXT)',
            'CREATE TABLE disposal_case (disposal_case_id INTEGER PRIMARY KEY, asset_id INTEGER, status TEXT)',
            'CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, asset_id INTEGER, disposal_verification_status TEXT)',
            'CREATE TABLE disposal (disposal_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER)',
        ] as $sql) DB::statement($sql);
        (require database_path('migrations-history/pre-baseline/2026_09_05_000000_create_asset_return_workflow.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_06_010000_allow_preapproval_return_inspection.php'))->up();
        DB::table('asset')->insert(['asset_id' => 1, 'status_id' => 2, 'property_number' => 'PCPE-001', 'qr_code_string' => 'QR-001']);
        DB::table('location')->insert(['location_id' => 1, 'location_name' => 'Property office']);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        DB::table('asset_maintenance_log')->insert(['maintenance_log_id' => 1, 'asset_id' => 1, 'maintenance_type' => 'Return Request', 'maintenance_status' => 'requested']);
    }

    private function legacyApprovedReturn(): void
    {
        DB::table('asset_return')->insert(['maintenance_log_id' => 1, 'asset_id' => 1, 'issuance_id' => 1, 'status' => 'approved', 'approved_by_user_id' => 2, 'approved_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
        DB::table('asset_maintenance_log')->where('maintenance_log_id', 1)->update(['maintenance_status' => 'scheduled']);
    }

    private function receipt(): array
    {
        return ['asset_identifier' => 'QR-001', 'received_location' => 'Property office', 'receipt_notes' => 'Laptop and charger received.'];
    }

    private function inspector(): void
    {
        DB::table('user_type')->insert(['user_type_id' => 1, 'role' => 'Inspector']);
        DB::table('user')->insert(['user_id' => 3, 'user_type_id' => 1, 'status_id' => 16]);
    }

    private function assertRejected(callable $action, int $status): void
    {
        try {
            $action();
            $this->fail('Expected workflow rejection.');
        } catch (HttpException $e) {
            $this->assertSame($status, $e->getStatusCode());
        }
    }

    public function test_disposal_readiness_explains_all_guards_without_changing_records(): void
    {
        DB::statement('CREATE TABLE asset_disposal_plan (id INTEGER PRIMARY KEY, asset_id INTEGER, source_type TEXT, source_id INTEGER, report_reference TEXT, report_snapshot TEXT)');
        DB::statement('CREATE TABLE asset_transfer_request (id INTEGER PRIMARY KEY, open_asset_id INTEGER)');
        DB::table('asset')->update(['status_id' => 5]);
        DB::table('disposal_case')->insert(['disposal_case_id' => 1, 'asset_id' => 1, 'status' => 'candidate']);
        DB::table('inspection_assignment')->insert(['asset_id' => 1, 'status' => 'Assigned']);
        DB::table('asset_transfer_request')->insert(['open_asset_id' => 1]);
        $workflow = app(DisposalWorkflow::class);
        $result = $workflow->completionReadiness('disposal_case', 1);
        $this->assertFalse($result['can_complete']);
        $this->assertSame(['open_transfer', 'active_issuance', 'active_inspection', 'missing_plan'], array_column($result['blockers'], 'code'));
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 5]);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseCount('disposal', 0);
        DB::table('asset_transfer_request')->update(['open_asset_id' => null]);
        DB::table('issuance')->update(['status_id' => 3]);
        DB::table('inspection_assignment')->update(['status' => 'Completed']);
        DB::table('asset_disposal_plan')->insert(['asset_id' => 1, 'source_type' => 'disposal_case', 'source_id' => 1, 'report_reference' => 'R1', 'report_snapshot' => json_encode(['version' => 1])]);
        $this->assertSame(['report_not_finalized'], array_column($workflow->completionReadiness('disposal_case', 1)['blockers'], 'code'));
        DB::statement('CREATE TABLE unserviceable_reports (id INTEGER PRIMARY KEY, report_number TEXT, status TEXT, snapshot TEXT)');
        DB::table('unserviceable_reports')->insert(['report_number' => 'R1', 'status' => 'finalized', 'snapshot' => json_encode(['stage' => 'candidate', 'rows' => [['asset_id' => 1, 'source_type' => 'disposal_case', 'source_id' => 1]]])]);
        $this->assertSame(['can_complete' => true, 'blockers' => []], $workflow->completionReadiness('disposal_case', 1));
        $rows = [(object) ['source_type' => 'disposal_case', 'record_key' => 'disposal_case:1', 'disposal_case_id' => 1, 'asset_id' => 1, 'disposal_verification_status' => 'candidate']];
        $this->assertSame($workflow->completionReadiness('disposal_case', 1), $workflow->completionReadinessForRecords($rows)['disposal_case:1']);
        DB::table('disposal')->insert(['asset_id' => 1]);
        $this->assertContains('already_disposed', array_column($workflow->completionReadiness('disposal_case', 1)['blockers'], 'code'));
        $this->assertRejected(fn () => DB::transaction(fn () => $workflow->lockForDecision('disposal_case', 1, true)), 409);
    }

    public function test_disposal_readiness_requires_approved_stage_asset_and_matching_finalized_report(): void
    {
        DB::statement('CREATE TABLE asset_disposal_plan (id INTEGER PRIMARY KEY, asset_id INTEGER, source_type TEXT, source_id INTEGER, report_reference TEXT, report_snapshot TEXT)');
        DB::statement('CREATE TABLE unserviceable_reports (id INTEGER PRIMARY KEY, report_number TEXT, status TEXT, snapshot TEXT)');
        DB::table('asset')->update(['status_id' => 5]);
        DB::table('issuance')->update(['status_id' => 3]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'disposal_verification_status' => 'candidate']);
        DB::table('asset_disposal_plan')->insert(['asset_id' => 1, 'source_type' => 'inventory_count', 'source_id' => 1, 'report_reference' => 'R1', 'report_snapshot' => json_encode(['version' => 1])]);
        DB::table('unserviceable_reports')->insert(['report_number' => 'R1', 'status' => 'inspected', 'snapshot' => json_encode(['rows' => [['asset_id' => 1, 'source_type' => 'inventory_count', 'source_id' => 1]]])]);
        $workflow = app(DisposalWorkflow::class);
        $this->assertSame(['report_not_finalized'], array_column($workflow->completionReadiness('inventory_count', 1)['blockers'], 'code'));
        DB::table('unserviceable_reports')->update(['status' => 'finalized']);
        $this->assertTrue($workflow->completionReadiness('inventory_count', 1)['can_complete']);
        DB::table('asset')->update(['status_id' => 4]);
        DB::table('inventory_count')->update(['disposal_verification_status' => 'inspector_reviewed']);
        $this->assertSame(['stage_not_approved', 'asset_not_approved'], array_column($workflow->completionReadiness('inventory_count', 1)['blockers'], 'code'));
    }

    public function test_approval_preserves_accountability_until_receipt(): void
    {
        $this->legacyApprovedReturn();
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2, 'date_returned' => null]);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseHas('asset_return', ['maintenance_log_id' => 1, 'status' => 'approved']);
    }

    public function test_wrong_asset_receipt_rolls_back_without_releasing_accountability(): void
    {
        $workflow = app(AssetReturnWorkflow::class);
        $this->legacyApprovedReturn();
        $this->assertRejected(fn () => $workflow->receive(1, 2, array_replace($this->receipt(), ['asset_identifier' => 'WRONG'])), 422);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseHas('asset_return', ['status' => 'approved', 'received_at' => null]);
    }

    public function test_receipt_requires_approval(): void
    {
        $this->assertRejected(fn () => app(AssetReturnWorkflow::class)->receive(1, 2, $this->receipt()), 409);
    }

    public function test_unassigned_receipt_is_persisted_and_retry_assigns_once(): void
    {
        $workflow = app(AssetReturnWorkflow::class);
        $this->legacyApprovedReturn();
        $this->assertNull($workflow->receive(1, 2, $this->receipt()));
        $this->assertDatabaseHas('asset_return', ['status' => 'awaiting_assignment', 'received_by_user_id' => 2]);
        $this->assertDatabaseHas('issuance', ['status_id' => 3]);
        $this->assertDatabaseHas('asset', ['status_id' => 4]);
        $this->inspector();
        $id = $workflow->assign(1, 2);
        $this->assertGreaterThan(0, $id);
        $this->assertSame($id, $workflow->assign(1, 2));
        $this->assertDatabaseCount('inspection_assignment', 1);
        $this->assertDatabaseHas('asset_return', ['status' => 'inspection', 'inspection_assignment_id' => $id]);
    }

    public function test_existing_inspection_does_not_get_reused_for_another_return(): void
    {
        $this->inspector();
        DB::table('inspection_assignment')->insert(['asset_id' => 1, 'status' => 'Assigned']);
        $workflow = app(AssetReturnWorkflow::class);
        $this->legacyApprovedReturn();
        $this->assertNull($workflow->receive(1, 2, $this->receipt()));
        $this->assertDatabaseHas('asset_return', ['status' => 'awaiting_assignment', 'inspection_assignment_id' => null]);
    }

    public function test_duplicate_receipt_is_rejected(): void
    {
        $workflow = app(AssetReturnWorkflow::class);
        $this->legacyApprovedReturn();
        $workflow->receive(1, 2, $this->receipt());
        $this->assertRejected(fn () => $workflow->receive(1, 2, $this->receipt()), 409);
    }

    public function test_approval_requires_an_active_issuance(): void
    {
        DB::table('issuance')->update(['status_id' => 3]);
        $this->assertRejected(fn () => app(AssetReturnWorkflow::class)->sendForInspection(1, 2), 409);
        $this->assertDatabaseCount('asset_return', 0);
    }

    public function test_disposal_evaluation_can_enter_the_return_workflow(): void
    {
        DB::table('asset_maintenance_log')->update(['maintenance_type' => 'Disposal Evaluation Request']);
        $this->inspector();
        app(AssetReturnWorkflow::class)->sendForInspection(1, 2);
        $this->assertDatabaseHas('asset_return', ['status' => 'inspection', 'approved_at' => null, 'received_at' => null]);
        $this->assertDatabaseHas('issuance', ['status_id' => 2, 'date_returned' => null]);
        $this->assertDatabaseHas('asset', ['status_id' => 2]);
        $this->assertDatabaseCount('disposal_case', 0);
        $this->assertDatabaseCount('disposal', 0);
    }

    public function test_unreviewed_inventory_count_cannot_be_approved(): void
    {
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'disposal_verification_status' => 'pending']);
        $this->assertRejected(fn () => DB::transaction(fn () => app(DisposalWorkflow::class)->lockForDecision('inventory_count', 1)), 409);
    }

    public function test_disposed_asset_cannot_be_reopened_from_another_source(): void
    {
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'disposal_verification_status' => 'inspector_reviewed']);
        DB::table('disposal')->insert(['asset_id' => 1]);
        $this->assertRejected(fn () => DB::transaction(fn () => app(DisposalWorkflow::class)->lockForDecision('inventory_count', 1)), 409);
    }

    public function test_finalization_requires_receipt_of_issued_asset(): void
    {
        DB::table('asset')->update(['status_id' => 5]);
        DB::table('disposal_case')->insert(['disposal_case_id' => 1, 'asset_id' => 1, 'status' => 'candidate']);
        $this->assertRejected(fn () => DB::transaction(fn () => app(DisposalWorkflow::class)->lockForDecision('disposal_case', 1, true)), 409);
    }

    public function test_second_finalization_is_rejected_even_from_another_source(): void
    {
        DB::table('asset')->update(['status_id' => 5]);
        DB::table('issuance')->update(['status_id' => 3]);
        DB::table('disposal_case')->insert(['disposal_case_id' => 1, 'asset_id' => 1, 'status' => 'candidate']);
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'disposal_verification_status' => 'candidate']);
        DB::transaction(function () {
            app(DisposalWorkflow::class)->lockForDecision('disposal_case', 1, true);
            DB::table('disposal')->insert(['asset_id' => 1]);
        });
        $this->assertRejected(fn () => DB::transaction(fn () => app(DisposalWorkflow::class)->lockForDecision('inventory_count', 1, true)), 409);
        $this->assertDatabaseCount('disposal', 1);
    }

    public function test_cancel_approval_preserves_active_issuance_and_blocks_receipt(): void
    {
        $workflow = app(AssetReturnWorkflow::class);
        $this->legacyApprovedReturn();
        $workflow->cancelApproval(1, 2);
        $this->assertDatabaseHas('asset_return', ['status' => 'cancelled']);
        $this->assertDatabaseHas('issuance', ['status_id' => 2]);
        $this->assertRejected(fn () => $workflow->receive(1, 2, $this->receipt()), 409);
    }

    public function test_received_return_cannot_have_approval_cancelled(): void
    {
        $workflow = app(AssetReturnWorkflow::class);
        $this->legacyApprovedReturn();
        $workflow->receive(1, 2, $this->receipt());
        $this->assertRejected(fn () => $workflow->cancelApproval(1, 2), 409);
    }

    public function test_changed_accountability_after_approval_blocks_receipt(): void
    {
        $workflow = app(AssetReturnWorkflow::class);
        $this->legacyApprovedReturn();
        DB::table('issuance')->update(['accountability_document_id' => 999]);
        $this->assertRejected(fn () => $workflow->receive(1, 2, $this->receipt()), 409);
        $this->assertDatabaseHas('issuance', ['status_id' => 2]);
    }

    public function test_repair_assessments_create_an_actionable_request_without_duplicates(): void
    {
        $service = app(\App\Services\RepairAssessment::class);
        DB::transaction(fn () => $service->request(1, 2, 'Disposal rejected: repair is feasible.'));
        DB::transaction(fn () => $service->request(1, 2, 'Additional review.'));
        $this->assertSame(1, DB::table('asset_maintenance_log')->where('maintenance_type', 'Repair Assessment')->count());
        $this->assertDatabaseHas('asset_maintenance_log', ['maintenance_type' => 'Repair Assessment', 'maintenance_status' => 'requested']);
    }

    public function test_direct_return_endpoint_cannot_make_asset_available(): void
    {
        $controller = app(\App\Http\Controllers\Api\IssuanceController::class);
        $method = new \ReflectionMethod($controller, 'returnAsset');
        $response = $method->invoke($controller, \Illuminate\Http\Request::create('/issuance', 'POST', ['asset_id' => 1]));
        $this->assertSame(409, $response->getStatusCode());
        $this->assertDatabaseHas('asset', ['status_id' => 2]);
        $this->assertDatabaseHas('issuance', ['status_id' => 2]);
    }

    public function test_archived_asset_cannot_be_edited_or_deleted(): void
    {
        DB::table('asset')->update(['status_id' => 7]);
        DB::table('user')->insert(['user_id' => 2, 'user_type_id' => 2, 'status_id' => 16]);
        $session = new \Illuminate\Session\Store('archive-test', new \Illuminate\Session\ArraySessionHandler(120));
        $session->put(['user_id' => 2, 'user_type_id' => 2, 'user_type' => 'Property Custodian']);
        foreach (['save', 'delete'] as $action) {
            $request = \Illuminate\Http\Request::create('/assets', 'POST', ['action' => $action, 'asset_id' => 1, 'property_number' => 'CHANGED']);
            $request->setLaravelSession($session);
            $response = app(\App\Http\Controllers\Api\AssetsController::class)->store($request);
            $this->assertSame(409, $response->getStatusCode());
            $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 7, 'property_number' => 'PCPE-001']);
        }
    }

    public function test_return_inspection_with_unverified_identity_cannot_change_asset(): void
    {
        DB::table('user')->insert(['user_id' => 3, 'user_type_id' => 5, 'status_id' => 16]);
        DB::table('user_type')->insert(['user_type_id' => 5, 'role' => 'Inspector']);
        DB::statement('CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY)');
        DB::table('condition_rate')->insert(['condition_rate_id' => 1]);
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 1, 'asset_id' => 1, 'assigned_to_user_id' => 3, 'status' => 'Assigned', 'inspection_scope' => 'Return']);
        $session = new \Illuminate\Session\Store('test', new \Illuminate\Session\ArraySessionHandler(120));
        $session->put(['user_id' => 3, 'user_type_id' => 5, 'user_type' => 'Inspector']);
        $request = \Illuminate\Http\Request::create('/inspections', 'POST', [
            'inspection_assignment_id' => 1, 'inspection_date' => '2026-09-05', 'observed_condition_rate_id' => 1,
            'observed_location_id' => 1,
            'identity_verified' => false, 'location_verified' => true, 'condition_verified' => true, 'findings' => 'Wrong label.',
        ]);
        $request->setLaravelSession($session);
        $controller = app(\App\Http\Controllers\Api\InspectionsController::class);
        $response = (new \ReflectionMethod($controller, 'submit'))->invoke($controller, $request);
        $this->assertSame(422, $response->getStatusCode());
        $this->assertDatabaseHas('asset', ['status_id' => 2]);
        $this->assertDatabaseHas('inspection_assignment', ['status' => 'Assigned']);
    }
    public function test_send_automatically_routes_to_inspector_without_releasing_accountability(): void
    {
        $this->inspector();
        app(AssetReturnWorkflow::class)->sendForInspection(1, 2);
        $this->assertDatabaseHas('asset_return', ['status' => 'inspection', 'approved_at' => null, 'received_at' => null]);
        $this->assertDatabaseHas('inspection_assignment', ['assigned_to_user_id' => 3, 'inspection_scope' => 'Return']);
        $this->assertDatabaseHas('issuance', ['status_id' => 2, 'date_returned' => null]);
        $this->assertDatabaseHas('asset', ['status_id' => 2]);
        $this->assertRejected(fn () => app(AssetReturnWorkflow::class)->approve(1, 2), 409);
        $this->assertRejected(fn () => app(AssetReturnWorkflow::class)->receive(1, 2, $this->receipt()), 409);
    }

    public function test_no_inspector_rolls_back_send(): void
    {
        $this->assertRejected(fn () => app(AssetReturnWorkflow::class)->sendForInspection(1, 2), 409);
        $this->assertDatabaseCount('asset_return', 0);
        $this->assertDatabaseHas('asset_maintenance_log', ['maintenance_status' => 'requested']);
    }

    public function test_inspected_request_requires_decision_and_receipt_to_complete(): void
    {
        $this->inspector();
        $workflow = app(AssetReturnWorkflow::class);
        $workflow->sendForInspection(1, 2);
        $id = DB::table('asset_return')->value('inspection_assignment_id');
        DB::statement('ALTER TABLE inspection_assignment ADD COLUMN completed_at TEXT');
        DB::statement('CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inspection_assignment_id INTEGER, observed_condition_rate_id INTEGER, inspector_user_id INTEGER, findings TEXT, inspection_date TEXT, observed_location TEXT, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER, remarks TEXT, inspection_status TEXT, created_at TEXT, updated_at TEXT, observed_location_id INTEGER)');
        DB::statement('CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY)');
        DB::table('condition_rate')->insert(['condition_rate_id' => 2]);
        DB::statement('ALTER TABLE issuance ADD COLUMN returned_condition_rate_id INTEGER');
        $session = new \Illuminate\Session\Store('test', new \Illuminate\Session\ArraySessionHandler(120));
        $session->put(['user_id' => 3, 'user_type_id' => 1, 'user_type' => 'Inspector']);
        $request = \Illuminate\Http\Request::create('/api/inspections', 'POST', ['inspection_assignment_id' => $id, 'inspection_date' => '2026-09-06', 'observed_location_id' => 1, 'observed_condition_rate_id' => 2, 'identity_verified' => true, 'location_verified' => true, 'condition_verified' => true, 'findings' => 'Serviceable']);
        $request->setLaravelSession($session);
        $controller = app(\App\Http\Controllers\Api\InspectionsController::class);
        $response = (new \ReflectionMethod($controller, 'submit'))->invoke($controller, $request);
        $this->assertSame(200, $response->getStatusCode());
        $this->assertDatabaseHas('asset_return', ['status' => 'for_approval', 'received_at' => null]);
        $this->assertDatabaseHas('asset', ['status_id' => 2]);
        $this->assertDatabaseHas('issuance', ['status_id' => 2, 'date_returned' => null]);
        $this->assertDatabaseCount('disposal_case', 0);
        $workflow->approve(1, 2);
        $this->assertDatabaseHas('issuance', ['status_id' => 2]);
        $workflow->receive(1, 2, $this->receipt());
        $this->assertDatabaseHas('asset_return', ['status' => 'completed']);
        $this->assertDatabaseHas('issuance', ['status_id' => 3, 'returned_condition_rate_id' => 2]);
        $this->assertDatabaseHas('asset', ['status_id' => 1]);
        $this->assertDatabaseCount('inspection_assignment', 1);
    }

    public function test_declining_inspected_return_preserves_accountability(): void
    {
        $this->inspector();
        $workflow = app(AssetReturnWorkflow::class);
        $workflow->sendForInspection(1, 2);
        DB::table('asset_return')->update(['status' => 'for_approval']);
        $workflow->decline(1);
        $this->assertDatabaseHas('asset_return', ['status' => 'declined']);
        $this->assertDatabaseHas('issuance', ['status_id' => 2]);
        $this->assertRejected(fn () => $workflow->approve(1, 2), 409);
    }

}
