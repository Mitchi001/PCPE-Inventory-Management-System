<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DashboardPoorConditionTest extends TestCase
{
    public function test_completed_disposals_are_excluded_but_unfinished_disposals_remain(): void
    {
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, status_id INTEGER, condition_rate_id INTEGER)');
        DB::table('asset')->insert([
            ['asset_id' => 1, 'status_id' => 1, 'condition_rate_id' => 4],
            ['asset_id' => 2, 'status_id' => 6, 'condition_rate_id' => 5],
            ['asset_id' => 3, 'status_id' => 7, 'condition_rate_id' => 5],
            ['asset_id' => 4, 'status_id' => 2, 'condition_rate_id' => 2],
        ]);
        $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->getJson('/api/dashboard')->assertOk()
            ->assertJsonPath('attention_summary.poor_condition_assets', 2)
            ->assertJsonPath('condition_monitor.poor', 2);
        DB::table('asset')->whereIn('asset_id', [1, 2])->update(['status_id' => 7]);
        $this->getJson('/api/dashboard')->assertOk()
            ->assertJsonPath('attention_summary.poor_condition_assets', 0)
            ->assertJsonPath('condition_monitor.poor', 0);
    }
}
