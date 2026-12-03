<?php

namespace Tests\Feature;

use App\Services\HelperSessionLifecycle;
use App\Services\InventorySessionScope;
use App\Services\PhysicalVerification;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class InventorySessionScopeTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE department (department_id INTEGER PRIMARY KEY, department_name TEXT)');
        DB::statement('CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER)');
        DB::statement('CREATE TABLE inventory_count_session (inventory_count_session_id INTEGER PRIMARY KEY, inventory_year INTEGER, scope_type TEXT, scope_id INTEGER, scope_value TEXT, scope_meta TEXT, parent_inventory_session_id INTEGER, status_id INTEGER, start_date TEXT, end_date TEXT, started_at TEXT, ended_at TEXT, updated_at TEXT)');
        DB::statement('CREATE TABLE inventory_year_count (inventory_year INTEGER PRIMARY KEY, inventory_count_session_id INTEGER)');
        DB::statement('CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, office_id INTEGER)');
        DB::table('department')->insert(['department_id' => 1, 'department_name' => 'Administration']);
        DB::table('office')->insert([
            ['office_id' => 5, 'office_name' => 'Library', 'department_id' => 1],
            ['office_id' => 8, 'office_name' => 'Registrar', 'department_id' => 1],
            ['office_id' => 9, 'office_name' => 'Laboratory', 'department_id' => null],
        ]);
        DB::table('asset')->insert([
            ['asset_id' => 1, 'office_id' => 5], ['asset_id' => 2, 'office_id' => 8],
            ['asset_id' => 3, 'office_id' => 9], ['asset_id' => 4, 'office_id' => null],
        ]);
    }

    private function migration(): object
    {
        return require database_path('migrations/2026_10_15_000003_normalize_inventory_session_scope.php');
    }

    private function seedSession(int $id, string $type, ?int $scopeId = null, array $meta = [], array $extra = []): void
    {
        DB::table('inventory_count_session')->insert($extra + [
            'inventory_count_session_id' => $id, 'inventory_year' => 2026,
            'scope_type' => $type, 'scope_id' => $scopeId,
            'scope_value' => 'Historical display name', 'scope_meta' => json_encode($meta),
            'status_id' => 13, 'updated_at' => '2026-01-02 03:04:05',
        ]);
    }

    public function test_migration_preserves_multiple_offices_department_dates_and_audit_time(): void
    {
        $this->seedSession(1, 'all');
        $this->seedSession(2, 'office', null, ['office_ids' => [8, 5, 8]], ['start_date' => '2026-02-01 08:00:00', 'end_date' => '2026-02-02 09:00:00', 'parent_inventory_session_id' => 1]);
        $this->seedSession(3, 'department', 1, ['department_id' => 1, 'department_name' => 'Old name']);
        $this->seedSession(4, 'office', 9);
        $this->migration()->up();
        foreach (['scope_id', 'scope_meta', 'scope_value', 'start_date', 'end_date'] as $column) $this->assertFalse(Schema::hasColumn('inventory_count_session', $column));
        $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => 2, 'started_at' => '2026-02-01 08:00:00', 'ended_at' => '2026-02-02 09:00:00', 'updated_at' => '2026-01-02 03:04:05', 'parent_inventory_session_id' => 1]);
        $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => 3, 'department_id' => 1]);
        $this->assertSame([5, 8], app(InventorySessionScope::class)->officeIds(DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->first()));
        $this->assertDatabaseHas('inventory_session_office', ['inventory_count_session_id' => 4, 'office_id' => 9]);
        $before = DB::table('inventory_count_session')->get();
        $this->migration()->up();
        $this->assertEquals($before, DB::table('inventory_count_session')->get());
        $this->assertDatabaseCount('inventory_session_office', 3);
    }

    public function test_invalid_office_or_department_stops_before_schema_or_data_changes(): void
    {
        foreach ([['office', 99], ['department', 99]] as [$type, $scopeId]) {
            DB::table('inventory_count_session')->delete();
            $this->seedSession(1, $type, $scopeId);
            try { $this->migration()->up(); $this->fail('Invalid reference accepted.'); }
            catch (\RuntimeException $error) { $this->assertStringContainsString('session 1', $error->getMessage()); }
            $this->assertFalse(Schema::hasTable('inventory_session_office'));
            $this->assertFalse(Schema::hasColumn('inventory_count_session', 'department_id'));
            $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => 1, 'scope_id' => 99]);
        }
    }

    public function test_conflicting_dates_or_scope_metadata_are_not_discarded(): void
    {
        $this->seedSession(1, 'office', 5, ['office_ids' => [8]]);
        try { $this->migration()->up(); $this->fail('Conflicting scope accepted.'); }
        catch (\RuntimeException $error) { $this->assertStringContainsString('Conflicting office', $error->getMessage()); }
        DB::table('inventory_count_session')->update(['scope_meta' => '{}', 'start_date' => '2026-01-01', 'started_at' => '2026-02-01']);
        try { $this->migration()->up(); $this->fail('Conflicting dates accepted.'); }
        catch (\RuntimeException $error) { $this->assertStringContainsString('Conflicting start_date', $error->getMessage()); }
        $this->assertFalse(Schema::hasTable('inventory_session_office'));
    }

    public function test_helper_coverage_keeps_its_office_selection_when_using_parent_scan_history(): void
    {
        $this->seedSession(1, 'all');
        $this->seedSession(2, 'office', 5, [], ['parent_inventory_session_id' => 1]);
        $this->migration()->up();
        $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->first();
        $coverage = app(HelperSessionLifecycle::class)->coverageSession($scope);
        $this->assertSame(1, $coverage->inventory_count_session_id);
        $this->assertSame([1], app(PhysicalVerification::class)->assets($coverage)->pluck('a.asset_id')->all());
        $main = DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->first();
        $this->assertSame(4, app(PhysicalVerification::class)->assets($main)->count());
    }

    public function test_labels_are_derived_from_current_names_and_empty_office_scope_never_expands(): void
    {
        $this->seedSession(1, 'office', null, ['office_ids' => [5, 8]]);
        $this->seedSession(2, 'department', 1);
        $this->migration()->up();
        DB::table('office')->where('office_id', 5)->update(['office_name' => 'New Library']);
        DB::table('department')->where('department_id', 1)->update(['department_name' => 'New Administration']);
        $service = app(InventorySessionScope::class);
        $office = $service->describe(DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->first());
        $this->assertSame('New Library, Registrar', $office->scope_value);
        $this->assertNull($office->scope_id);
        $this->assertSame([5, 8], json_decode($office->scope_meta, true)['office_ids']);
        $department = $service->describe(DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->first());
        $this->assertSame('Department: New Administration', $department->scope_label);
        $service->saveOffices(1, []);
        $this->assertSame(0, app(PhysicalVerification::class)->assets($office)->count());
    }

    public function test_foreign_keys_and_composite_key_reject_invalid_or_duplicate_office_links(): void
    {
        $this->seedSession(1, 'office', 5);
        $this->migration()->up();
        foreach ([['inventory_count_session_id' => 1, 'office_id' => 5], ['inventory_count_session_id' => 1, 'office_id' => 99], ['inventory_count_session_id' => 99, 'office_id' => 8]] as $row) {
            try { DB::table('inventory_session_office')->insert($row); $this->fail('Invalid link accepted.'); }
            catch (QueryException) { $this->assertDatabaseCount('inventory_session_office', 1); }
        }
    }
}
