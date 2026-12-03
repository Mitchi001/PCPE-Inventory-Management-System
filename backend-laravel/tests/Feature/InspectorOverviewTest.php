<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\InspectionsController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InspectorOverviewTest extends TestCase
{
    public function test_return_context_is_linked_to_the_exact_assignment_and_asset(): void
    {
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE asset_return (asset_return_id INTEGER PRIMARY KEY, inspection_assignment_id INTEGER, asset_id INTEGER, maintenance_log_id INTEGER, status TEXT, approved_at TEXT, received_at TEXT)');
        DB::statement('CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY, asset_id INTEGER, fault_type TEXT, work_done TEXT, created_at TEXT)');
        DB::table('asset_return')->insert([
            ['asset_return_id' => 1, 'inspection_assignment_id' => 10, 'asset_id' => 1, 'maintenance_log_id' => 14, 'status' => 'approved'],
            ['asset_return_id' => 2, 'inspection_assignment_id' => 20, 'asset_id' => 1, 'maintenance_log_id' => 24, 'status' => 'completed'],
        ]);
        DB::table('asset_maintenance_log')->insert([
            ['maintenance_log_id' => 14, 'asset_id' => 1, 'fault_type' => 'Original return', 'created_at' => '2026-09-10'],
            ['maintenance_log_id' => 24, 'asset_id' => 1, 'fault_type' => 'Newer return', 'created_at' => '2026-09-26'],
        ]);
        $method = new \ReflectionMethod(InspectionsController::class, 'linkedReturn');
        $controller = new InspectionsController;
        $linked = $method->invoke($controller, 10, 1);
        $this->assertEquals(14, $linked->maintenance_log_id);
        $this->assertSame('Original return', $linked->request_reason);
        $this->assertSame('approved', $linked->status);
        $this->assertNull($linked->received_at);
        $this->assertNull($method->invoke($controller, 10, 2));
        $this->assertNull($method->invoke($controller, 99, 1));
    }

    public function test_cancelled_assignments_are_not_pending_work(): void
    {
        $method = new \ReflectionMethod(InspectionsController::class, 'statusKey');
        $controller = new InspectionsController;
        $this->assertSame('cancelled', $method->invoke($controller, 'Cancelled'));
        foreach (['Assigned', 'Pending', 'Awaiting Tag Scan', 'Returned for Clarification'] as $status) {
            $this->assertSame('pending', $method->invoke($controller, $status));
        }
    }

    public function test_history_returns_inspection_source_without_exposing_other_inspectors_records(): void
    {
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, status TEXT, reason_for_inspection TEXT, inspection_scope TEXT, inventory_count_id INTEGER)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY, inspection_assignment_id INTEGER, asset_id INTEGER, inspector_user_id INTEGER, observed_condition_rate_id INTEGER, inspection_date TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, property_number TEXT)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT)',
        ] as $sql) DB::statement($sql);
        DB::connection()->getPdo()->sqliteCreateFunction('CONCAT', fn (...$parts) => implode('', $parts));
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 1, 'status' => 'Completed', 'reason_for_inspection' => 'Report PPE-26', 'inspection_scope' => 'Asset', 'inventory_count_id' => 42]);
        DB::table('inspection_record')->insert([
            ['inspection_id' => 1, 'inspection_assignment_id' => 1, 'asset_id' => 1, 'inspector_user_id' => 5, 'inspection_date' => '2026-09-26'],
            ['inspection_id' => 2, 'inspection_assignment_id' => 1, 'asset_id' => 1, 'inspector_user_id' => 6, 'inspection_date' => '2026-09-26'],
        ]);
        $request = Request::create('/api/inspections');
        $session = app('session')->driver();
        $session->put(['user_id' => 5, 'user_type' => 'Inspector', 'user_type_id' => 5]);
        $request->setLaravelSession($session);
        $rows = (new \ReflectionMethod(InspectionsController::class, 'historyRows'))->invoke(new InspectionsController, $request, 200);
        $this->assertCount(1, $rows);
        $this->assertEquals(1, $rows[0]->inspection_id);
        $this->assertSame('Asset', $rows[0]->inspection_scope);
        $this->assertSame('Report PPE-26', $rows[0]->reason_for_inspection);
        $this->assertEquals(42, $rows[0]->inventory_count_id);
    }
}
