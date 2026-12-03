<?php

namespace Tests\Feature;

use App\Services\HelperSessionLifecycle;
use App\Services\YearInventory;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class SingleInventoryClerkTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->setDate(2026, 10, 15)->startOfDay());
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)');
        DB::statement('CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER)');
        DB::statement('CREATE TABLE inventory_count_session (inventory_count_session_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_year INTEGER, session_name TEXT, scope_type TEXT, department_id INTEGER, assigned_clerk_user_id INTEGER, created_by_user_id INTEGER, status_id INTEGER, started_at TEXT, ended_at TEXT, created_at TEXT, updated_at TEXT, parent_inventory_session_id INTEGER, reopened_at TEXT)');
        DB::statement('CREATE TABLE inventory_session_clerk (inventory_count_session_id INTEGER, user_id INTEGER, created_at TEXT, updated_at TEXT)');
        DB::statement('CREATE TABLE inventory_year_count (inventory_year INTEGER PRIMARY KEY, inventory_count_session_id INTEGER)');
        DB::table('user_type')->insert([['user_type_id' => 4, 'role' => 'Clerk Inventory'], ['user_type_id' => 3, 'role' => 'End User']]);
        DB::table('user')->insert([['user_id' => 7, 'user_type_id' => 4], ['user_id' => 8, 'user_type_id' => 4], ['user_id' => 9, 'user_type_id' => 3]]);
    }

    private function migration(): object
    {
        return require database_path('migrations/2026_10_15_000004_use_single_clerk_per_inventory_session.php');
    }

    private function seedSession(?int $owner, int $id = 1): void
    {
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => $id, 'inventory_year' => 2026, 'scope_type' => 'all', 'assigned_clerk_user_id' => $owner, 'status_id' => 13, 'updated_at' => '2026-01-02 03:04:05']);
    }

    public function test_preserves_the_named_clerk_and_other_session_values_when_retiring_memberships(): void
    {
        $this->seedSession(7);
        DB::table('inventory_session_clerk')->insert([['inventory_count_session_id' => 1, 'user_id' => 7], ['inventory_count_session_id' => 1, 'user_id' => 8]]);
        $before = DB::table('inventory_count_session')->first();
        $this->migration()->up();
        $this->assertFalse(Schema::hasTable('inventory_session_clerk'));
        $this->assertEquals($before, DB::table('inventory_count_session')->first());
        $this->migration()->up();
        $this->assertEquals($before, DB::table('inventory_count_session')->first());
    }

    public function test_backfills_a_missing_assignment_from_exactly_one_clerk_without_changing_audit_time(): void
    {
        $this->seedSession(null);
        DB::table('inventory_session_clerk')->insert(['inventory_count_session_id' => 1, 'user_id' => 7]);
        $this->migration()->up();
        $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => 1, 'assigned_clerk_user_id' => 7, 'updated_at' => '2026-01-02 03:04:05']);
        $this->assertFalse(Schema::hasTable('inventory_session_clerk'));
    }

    public function test_ambiguous_missing_or_invalid_owners_stop_before_any_backfill_or_drop(): void
    {
        $this->seedSession(null);
        $this->seedSession(null, 2);
        DB::table('inventory_session_clerk')->insert(['inventory_count_session_id' => 1, 'user_id' => 7]);
        foreach ([[], [7, 8], [9]] as $candidates) {
            DB::table('inventory_session_clerk')->where('inventory_count_session_id', 2)->delete();
            foreach ($candidates as $id) DB::table('inventory_session_clerk')->insert(['inventory_count_session_id' => 2, 'user_id' => $id]);
            try { $this->migration()->up(); $this->fail('Unsafe assignment accepted.'); }
            catch (\RuntimeException) { $this->assertTrue(Schema::hasTable('inventory_session_clerk')); }
            $this->assertNull(DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->value('assigned_clerk_user_id'));
        }
    }

    public function test_another_clerk_cannot_resume_the_designated_inventory_or_take_ownership(): void
    {
        $service = app(YearInventory::class);
        $session = $service->start(2026, 7);
        foreach ([12, 13, 16] as $status) {
            DB::table('inventory_count_session')->update(['status_id' => $status]);
            try { $service->start(2026, 8); $this->fail('Another clerk took over the count.'); }
            catch (HttpException $error) { $this->assertSame(403, $error->getStatusCode()); }
            $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => $session->inventory_count_session_id, 'assigned_clerk_user_id' => 7, 'status_id' => $status]);
        }
    }

    public function test_helper_session_cannot_grant_a_different_clerk_access_to_the_main_count(): void
    {
        $parent = app(YearInventory::class)->start(2026, 7);
        $id = DB::table('inventory_count_session')->insertGetId(['inventory_year' => 2026, 'scope_type' => 'office', 'assigned_clerk_user_id' => 8, 'status_id' => 12]);
        $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->first();
        try { app(HelperSessionLifecycle::class)->start($scope); $this->fail('Helper session bypassed ownership.'); }
        catch (HttpException $error) { $this->assertSame(403, $error->getStatusCode()); }
        $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => $id, 'status_id' => 12, 'parent_inventory_session_id' => null]);
        $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => $parent->inventory_count_session_id, 'assigned_clerk_user_id' => 7]);
    }
}
