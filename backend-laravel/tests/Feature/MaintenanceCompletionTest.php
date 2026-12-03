<?php
namespace Tests\Feature;

use App\Services\MaintenanceCompletion;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class MaintenanceCompletionTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'asset' => 'asset_id INTEGER PRIMARY KEY, status_id INTEGER, condition_rate_id INTEGER',
            'issuance' => 'issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER, accountability_document_id INTEGER, date_returned TEXT',
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY',
            'audit_trail' => 'audit_trail_id INTEGER PRIMARY KEY, action TEXT, user_id INTEGER, timestamp TEXT',
            'asset_maintenance_log' => 'maintenance_log_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, maintenance_status TEXT, maintenance_type TEXT, fault_type TEXT, technician_user_id INTEGER, downtime_started_at TEXT, downtime_hours REAL, maintenance_date TEXT, work_done TEXT, requested_by_user_id INTEGER, remarks TEXT, created_at TEXT, updated_at TEXT',
            'asset_return' => 'asset_return_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, maintenance_log_id INTEGER, issuance_id INTEGER, accountability_document_id INTEGER, status TEXT, approved_by_user_id INTEGER, approved_at TEXT, inspection_assignment_id INTEGER, created_at TEXT, updated_at TEXT',
            'disposal_case' => 'disposal_case_id INTEGER PRIMARY KEY, asset_id INTEGER, status TEXT',
            'inspection_assignment' => 'inspection_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, assigned_date TEXT, inspection_scope TEXT, reason_for_inspection TEXT, priority TEXT, status TEXT, created_at TEXT, updated_at TEXT',
            'user' => 'user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER',
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'condition_rate' => 'condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        (require database_path('migrations-history/pre-baseline/2026_09_15_000001_add_final_workflow_controls.php'))->up();
        DB::table('condition_rate')->insert(['condition_rate_id' => 2, 'condition_label' => 'Good']);
        DB::table('asset')->insert(['asset_id' => 1, 'status_id' => 4, 'condition_rate_id' => 4]);
        DB::table('asset_maintenance_log')->insert(['maintenance_log_id' => 1, 'asset_id' => 1, 'maintenance_status' => 'ongoing', 'maintenance_type' => 'Repair']);
    }

    private function complete(int $condition = 2, string $outcome = 'resolved'): void
    {
        DB::transaction(fn () => app(MaintenanceCompletion::class)->apply(DB::table('asset_maintenance_log')->where('maintenance_log_id', 1)->first(), ['maintenance_status' => $outcome, 'work_done' => 'Replaced damaged component'], $condition, 9));
    }

    public function test_migration_can_be_replayed_after_registry_repair_without_losing_history(): void
    {
        $this->complete();
        (require database_path('migrations-history/pre-baseline/2026_09_15_000001_add_final_workflow_controls.php'))->up();
        $this->assertDatabaseHas('asset_maintenance_log', ['resulting_condition_rate_id' => 2]);
        $this->assertTrue(\Illuminate\Support\Facades\Schema::hasColumn('inventory_report_snapshots', 'revision_number'));
    }

    public function test_status_shortcut_requires_completion_evidence_and_rejects_unassigned_technician(): void
    {
        DB::table('asset_maintenance_log')->update(['technician_user_id' => 9]);
        $request = \Illuminate\Http\Request::create('/', 'POST', ['maintenance_log_id' => 1, 'maintenance_status' => 'resolved']);
        $controller = app(\App\Http\Controllers\Api\AlertsController::class);
        $method = new \ReflectionMethod($controller, 'updateMaintenanceStatus');
        $denied = $method->invoke($controller, $request, false, ['user_id' => 10, 'user_type' => 'Technician']);
        $this->assertSame(403, $denied->getStatusCode());
        try {
            $method->invoke($controller, $request, false, ['user_id' => 9, 'user_type' => 'Technician']);
            $this->fail('Completion without resulting condition must fail.');
        } catch (\Illuminate\Validation\ValidationException $error) {
            $this->assertArrayHasKey('resulting_condition_rate_id', $error->errors());
        }
        $this->assertDatabaseHas('asset_maintenance_log', ['maintenance_status' => 'ongoing', 'completed_at' => null]);
    }

    public function test_invalid_beyond_repair_condition_and_repeat_completion_are_rejected(): void
    {
        try { $this->complete(2, 'beyond_repair'); $this->fail('Beyond Repair must be Unserviceable.'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        $this->complete();
        try { $this->complete(); $this->fail('Completed maintenance is immutable.'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $this->assertDatabaseCount('audit_trail', 1);
    }

    private function inspector(): void
    {
        DB::table('user_type')->insert(['user_type_id' => 7, 'role' => 'Inspector']);
        DB::table('user')->insert(['user_id' => 10, 'user_type_id' => 7, 'status_id' => 16]);
    }

    public function test_repaired_issued_asset_keeps_accountability_and_condition_history(): void
    {
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        $this->complete();
        $this->assertDatabaseHas('asset', ['status_id' => 2, 'condition_rate_id' => 2]);
        $this->assertDatabaseHas('issuance', ['status_id' => 2, 'date_returned' => null]);
        $this->assertDatabaseHas('asset_maintenance_log', ['resulting_condition_rate_id' => 2, 'completed_by_user_id' => 9]);
        $this->assertNotNull(DB::table('asset_maintenance_log')->value('completed_at'));
        DB::table('asset')->update(['condition_rate_id' => 3]);
        $this->assertSame(2, DB::table('asset_maintenance_log')->value('resulting_condition_rate_id'));
        $this->assertDatabaseCount('audit_trail', 1);
    }

    public function test_unissued_serviceable_asset_is_available_unless_held(): void
    {
        $this->complete();
        $this->assertDatabaseHas('asset', ['status_id' => 1]);
        DB::table('asset_maintenance_log')->update(['maintenance_status' => 'ongoing']);
        DB::table('inspection_assignment')->insert(['asset_id' => 1, 'status' => 'Assigned']);
        $this->complete();
        $this->assertDatabaseHas('asset', ['status_id' => 4]);
    }

    public function test_beyond_repair_unissued_asset_enters_inspection_without_disposal_approval(): void
    {
        $this->inspector(); $this->complete(5, 'beyond_repair');
        $this->assertDatabaseHas('asset', ['status_id' => 4, 'condition_rate_id' => 5]);
        $this->assertDatabaseHas('inspection_assignment', ['inspection_scope' => 'Maintenance', 'assigned_to_user_id' => 10]);
        $this->assertDatabaseCount('disposal_case', 0);
    }

    public function test_beyond_repair_issued_asset_enters_return_inspection_and_stays_issued(): void
    {
        $this->inspector();
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        $this->complete(5, 'beyond_repair');
        $this->assertDatabaseHas('asset', ['status_id' => 2]);
        $this->assertDatabaseHas('issuance', ['status_id' => 2, 'date_returned' => null]);
        $this->assertDatabaseHas('asset_return', ['status' => 'inspection']);
        $this->assertDatabaseHas('asset_maintenance_log', ['maintenance_log_id' => 1, 'maintenance_status' => 'beyond_repair', 'resulting_condition_rate_id' => 5]);
        $this->assertDatabaseCount('disposal_case', 0);
    }

    public function test_missing_inspector_rolls_back_completion_and_asset_condition(): void
    {
        try { $this->complete(5, 'beyond_repair'); $this->fail('Missing inspector must block completion.'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $this->assertDatabaseHas('asset', ['condition_rate_id' => 4]);
        $this->assertDatabaseHas('asset_maintenance_log', ['maintenance_status' => 'ongoing', 'completed_at' => null]);
        $this->assertDatabaseCount('audit_trail', 0);
    }
}
