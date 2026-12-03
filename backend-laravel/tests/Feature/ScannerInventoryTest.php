<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ScannerInventoryTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-09-27 12:00:00'));
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        foreach ([
            'user' => 'user_id INTEGER PRIMARY KEY, status_id INTEGER, user_type_id INTEGER',
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY, inventory_year INTEGER, session_name TEXT, scope_type TEXT, department_id INTEGER, parent_inventory_session_id INTEGER, assigned_clerk_user_id INTEGER, status_id INTEGER, created_at TEXT',
            'inventory_year_count' => 'inventory_year INTEGER PRIMARY KEY, inventory_count_session_id INTEGER',
            'inventory_user_session_join' => 'user_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER',
            'inventory_count' => 'inventory_count_session_id INTEGER, asset_id INTEGER',
            'asset' => 'asset_id INTEGER PRIMARY KEY, status_id INTEGER',
        ] as $table => $columns) {
            DB::statement("CREATE TABLE $table ($columns)");
        }
        DB::table('user_type')->insert([
            ['user_type_id' => 4, 'role' => 'Clerk Inventory'],
            ['user_type_id' => 3, 'role' => 'End User'],
        ]);
        DB::table('user')->insert(['user_id' => 7, 'user_type_id' => 4, 'status_id' => 16]);
        DB::table('asset')->insert(['asset_id' => 1, 'status_id' => 1]);
    }

    private function createCount(int $id, array $overrides = []): void
    {
        DB::table('inventory_count_session')->insert(array_merge([
            'inventory_count_session_id' => $id, 'inventory_year' => 2026,
            'session_name' => 'Inventory '.$id, 'scope_type' => 'all',
            'assigned_clerk_user_id' => 7, 'status_id' => 13,
            'created_at' => '2026-09-01 12:00:00',
        ], $overrides));
    }

    private function designate(int $id): void
    {
        DB::table('inventory_year_count')->insert(['inventory_year' => 2026, 'inventory_count_session_id' => $id]);
    }

    private function scanner(): \Illuminate\Testing\TestResponse
    {
        return $this->withSession(['user_id' => 7, 'user_type_id' => 4, 'user_type' => 'Clerk Inventory'])
            ->getJson('/api/inventory-sessions?mode=scanner');
    }

    public function test_uses_designated_main_inventory_without_changing_the_web_selection(): void
    {
        $this->createCount(1);
        $this->createCount(2, ['scope_type' => 'office', 'parent_inventory_session_id' => 1]);
        $this->createCount(3);
        $this->designate(1);
        DB::table('inventory_user_session_join')->insert(['user_id' => 7, 'inventory_count_session_id' => 2]);

        $this->scanner()->assertOk()->assertJsonPath('assignment_state', 'assigned')
            ->assertJsonPath('inventory.inventory_count_session_id', 1)
            ->assertJsonPath('inventory.scope_label', 'All assets')
            ->assertJsonPath('inventory.target_assets', 1);
        $this->assertSame(2, DB::table('inventory_user_session_join')->value('inventory_count_session_id'));
        $this->assertSame(3, DB::table('inventory_count_session')->count());
    }

    public function test_another_clerk_cannot_use_or_take_over_the_main_inventory(): void
    {
        $this->createCount(1, ['assigned_clerk_user_id' => 8]);
        $this->designate(1);
        $this->scanner()->assertOk()->assertJsonPath('assignment_state', 'none')->assertJsonPath('inventory', null);
        $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => 1, 'assigned_clerk_user_id' => 8]);
    }

    public function test_does_not_fall_back_to_another_count_when_the_designated_one_is_unassigned(): void
    {
        $this->createCount(1, ['assigned_clerk_user_id' => 8]);
        $this->createCount(2);
        $this->designate(1);
        $this->scanner()->assertOk()->assertJsonPath('assignment_state', 'none')->assertJsonPath('inventory', null);
    }

    public function test_ignores_old_years_helper_sessions_and_completed_legacy_counts(): void
    {
        $this->createCount(1, ['inventory_year' => 2025]);
        $this->createCount(2, ['scope_type' => 'department']);
        $this->createCount(3, ['status_id' => 14]);
        $this->scanner()->assertOk()->assertJsonPath('assignment_state', 'none')->assertJsonPath('inventory', null);
    }

    public function test_preserves_paused_planned_and_closed_status_without_starting_or_switching(): void
    {
        $this->createCount(1);
        $this->createCount(2);
        $this->designate(1);
        foreach ([12 => 'Planned', 16 => 'Paused', 14 => 'Completed', 15 => 'Cancelled'] as $id => $label) {
            DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->update(['status_id' => $id]);
            $this->scanner()->assertOk()->assertJsonPath('inventory.inventory_count_session_id', 1)
                ->assertJsonPath('inventory.status_id', $id)->assertJsonPath('inventory.status_label', $label);
            $this->assertSame($id, DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->value('status_id'));
        }
    }

    public function test_single_legacy_assignment_is_used_but_multiple_candidates_are_not_guessed(): void
    {
        $this->createCount(1, ['inventory_year' => null]);
        $this->scanner()->assertOk()->assertJsonPath('inventory.inventory_count_session_id', 1);
        $this->createCount(2);
        $this->scanner()->assertOk()->assertJsonPath('assignment_state', 'ambiguous')->assertJsonPath('inventory', null);
    }

    public function test_invalid_designation_cannot_select_an_office_session(): void
    {
        $this->createCount(1, ['scope_type' => 'office']);
        $this->createCount(2);
        $this->designate(1);
        $this->scanner()->assertOk()->assertJsonPath('assignment_state', 'none')->assertJsonPath('inventory', null);
    }

    public function test_requires_an_active_clerk_account(): void
    {
        $this->getJson('/api/inventory-sessions?mode=scanner')->assertUnauthorized();
        DB::table('user')->update(['user_type_id' => 3]);
        $this->scanner()->assertForbidden();
        DB::table('user')->update(['user_type_id' => 4, 'status_id' => 17]);
        $this->scanner()->assertUnauthorized();
    }
}
