<?php
namespace Tests\Feature;

use App\Http\Controllers\Api\InventorySessionsController;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ClerkDashboardSummaryTest extends TestCase
{
    public function test_summary_counts_full_session_and_separates_decisions_from_rechecks(): void
    {
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_count (inventory_count_session_id INTEGER, asset_id INTEGER, is_duplicate INTEGER, is_location_match INTEGER, is_condition_match INTEGER, discrepancy_status TEXT)');
        foreach (array_merge(array_fill(0, 12, 'pending'), ['confirmed', 'verified', 'rejected', 'valid', 'invalid', 'recheck', 'recount', 'reinspection', 'unexpected']) as $status) {
            DB::table('inventory_count')->insert(['inventory_count_session_id' => 1, 'asset_id' => 1, 'is_duplicate' => 0, 'is_location_match' => 1, 'is_condition_match' => 0, 'discrepancy_status' => $status]);
        }
        DB::table('inventory_count')->insert([
            ['inventory_count_session_id' => 2, 'asset_id' => 1, 'is_duplicate' => 0, 'is_location_match' => 1, 'is_condition_match' => 0, 'discrepancy_status' => 'pending'],
            ['inventory_count_session_id' => 1, 'asset_id' => 1, 'is_duplicate' => 0, 'is_location_match' => 1, 'is_condition_match' => 1, 'discrepancy_status' => 'pending'],
        ]);
        $method = new \ReflectionMethod(InventorySessionsController::class, 'reviewSummary');
        $this->assertSame(['pending' => 12, 'recheck' => 3, 'reviewed' => 5, 'unknown' => 1], $method->invoke(app(InventorySessionsController::class), 1));
    }
}
