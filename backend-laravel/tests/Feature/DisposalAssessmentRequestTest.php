<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DisposalAssessmentRequestTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        // Miniature SQLite fixtures cover business behavior; the actual deployment
        // prerequisite is covered on isolated MariaDB, including a missing-object test.
        $this->instance(\App\Services\MaintenanceDisposalSchemaPrerequisites::class,
            new class extends \App\Services\MaintenanceDisposalSchemaPrerequisites {
                public function assertMaintenance(): void {}
            });
        // Provision the fixture explicitly; requests no longer install tables.
        DB::statement('CREATE TABLE asset_maintenance_log (maintenance_log_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER NOT NULL, maintenance_date TEXT, downtime_started_at TEXT, resolved_at TEXT, maintenance_type TEXT, maintenance_status TEXT DEFAULT \'reported\', fault_type TEXT, technician_user_id INTEGER, technician_name TEXT, technician_contact TEXT, repair_cost REAL, downtime_hours REAL, remarks TEXT, requested_by_user_id INTEGER, work_done TEXT, follow_up_maintenance_date TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)');
        foreach ([
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER)',
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, status_id INTEGER)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER, date_returned TEXT, accountability_document_id INTEGER)',
        ] as $sql) DB::statement($sql);
        DB::table('user_type')->insert(['user_type_id' => 3, 'role' => 'End User']);
        DB::table('user')->insert(['user_id' => 1, 'user_type_id' => 3, 'status_id' => 16]);
        DB::table('asset')->insert(['asset_id' => 1, 'status_id' => 2]);
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 1]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2, 'accountability_document_id' => 1]);
    }

    private function submit(array $overrides = [])
    {
        return $this->withSession(['user_id' => 1, 'user_type_id' => 3, 'user_type' => 'End User'])
            ->postJson('/api/alerts', array_replace([
                'action' => 'add_maintenance_log', 'asset_id' => 1,
                'maintenance_type' => 'Disposal Evaluation Request',
                'maintenance_status' => 'requested', 'fault_type' => 'Severe damage; please assess for disposal.',
            ], $overrides));
    }

    public function test_assigned_asset_can_be_submitted_without_a_beyond_repair_finding(): void
    {
        $this->submit()->assertOk();
        $this->assertDatabaseHas('asset_maintenance_log', [
            'asset_id' => 1, 'requested_by_user_id' => 1,
            'maintenance_type' => 'Disposal Evaluation Request', 'maintenance_status' => 'requested',
        ]);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 2]);
        $this->assertDatabaseHas('issuance', ['issuance_id' => 1, 'status_id' => 2, 'date_returned' => null]);
    }

    public function test_submission_cannot_approve_itself(): void
    {
        $this->submit(['maintenance_status' => 'resolved'])->assertOk();
        $this->assertDatabaseHas('asset_maintenance_log', ['maintenance_status' => 'requested', 'resolved_at' => null]);
        $this->assertDatabaseHas('issuance', ['status_id' => 2, 'date_returned' => null]);
    }

    public function test_another_users_asset_is_rejected(): void
    {
        DB::table('accountability_document')->update(['issued_to_user_id' => 2]);
        $this->submit()->assertForbidden();
        $this->assertDatabaseCount('asset_maintenance_log', 0);
    }

    public function test_returned_asset_is_rejected(): void
    {
        DB::table('issuance')->update(['status_id' => 3]);
        $this->submit()->assertForbidden();
        $this->assertDatabaseCount('asset_maintenance_log', 0);
    }

    public function test_reason_is_required(): void
    {
        $this->submit(['fault_type' => '   '])->assertUnprocessable()->assertJsonStructure(['errors' => ['fault_type']]);
        $this->assertDatabaseCount('asset_maintenance_log', 0);
    }
}
