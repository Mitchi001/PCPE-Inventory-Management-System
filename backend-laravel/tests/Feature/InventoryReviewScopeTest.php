<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\InventoryCountsController;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InventoryReviewScopeTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        $pdo = DB::connection()->getPdo();
        $pdo->sqliteCreateFunction('CONCAT', fn (...$args) => implode('', $args));
        $pdo->sqliteCreateFunction('CONCAT_WS', fn ($separator, ...$args) => implode($separator, array_filter($args, fn ($value) => $value !== null)));
        foreach ([
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY, session_name TEXT, status_id INTEGER',
            'inventory_count' => 'inventory_count_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER, asset_id INTEGER, qr_code_string TEXT, scanned_at TEXT, scan_datetime TEXT, is_duplicate INTEGER, is_location_match INTEGER, is_condition_match INTEGER, discrepancy_status TEXT, condition_verification_status TEXT, disposal_verification_status TEXT, discrepancy_remarks TEXT, condition_verification_remarks TEXT, disposal_verification_remarks TEXT, remarks TEXT, scanned_location_text TEXT, updated_at TEXT, observed_condition_rate_id INTEGER, scanned_by_user_id INTEGER, inventory_session_helper_id INTEGER, discrepancy_verified_by_user_id INTEGER, condition_verified_by_user_id INTEGER, disposal_verified_by_user_id INTEGER',
            'asset' => 'asset_id INTEGER PRIMARY KEY, property_number TEXT, article_id INTEGER, location_id INTEGER, office_id INTEGER, condition_rate_id INTEGER, status_id INTEGER',
            'article' => 'article_id INTEGER PRIMARY KEY, article_name TEXT',
            'location' => 'location_id INTEGER PRIMARY KEY, building TEXT, location_name TEXT, room_name TEXT',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT',
            'condition_rate' => 'condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT',
            'user' => 'user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT',
            'inventory_session_helper' => 'inventory_session_helper_id INTEGER PRIMARY KEY, helper_name TEXT',
        ] as $table => $columns) {
            DB::statement("CREATE TABLE $table ($columns)");
        }
        DB::table('inventory_count_session')->insert([
            ['inventory_count_session_id' => 1, 'session_name' => 'Completed count', 'status_id' => 14],
            ['inventory_count_session_id' => 2, 'session_name' => 'Paused count', 'status_id' => 15],
        ]);
        DB::table('office')->insert(['office_id' => 1, 'office_name' => 'Library']);
        DB::table('asset')->insert(['asset_id' => 1, 'office_id' => 1]);
        for ($id = 1; $id <= 205; $id++) {
            DB::table('inventory_count')->insert([
                'inventory_count_id' => $id, 'inventory_count_session_id' => $id <= 202 ? 1 : 2,
                'asset_id' => 1, 'is_condition_match' => 0, 'is_location_match' => 1, 'is_duplicate' => 0,
                'discrepancy_status' => $id === 1 ? 'confirmed' : 'pending', 'scanned_at' => '2026-09-01 10:00:00',
            ]);
        }
    }

    private function records(int $sessionId, string $view): array
    {
        return (new \ReflectionMethod(InventoryCountsController::class, 'records'))
            ->invoke(app(InventoryCountsController::class), $sessionId, $view);
    }

    public function test_all_sessions_includes_old_findings_and_session_context_without_the_scan_limit(): void
    {
        $records = $this->records(0, 'review');
        $this->assertCount(205, $records);
        $this->assertEqualsCanonicalizing([1, 2], array_values(array_unique(array_column($records, 'inventory_count_session_id'))));
        $this->assertSame('Paused count', $records[0]->session_name);
        $this->assertSame('Library', $records[0]->asset_office_name);
        $this->assertSame('confirmed', $records[204]->discrepancy_status);
    }

    public function test_selected_session_is_strictly_filtered_and_has_no_review_limit(): void
    {
        $this->assertCount(202, $this->records(1, 'review'));
        $records = $this->records(2, 'review');
        $this->assertCount(3, $records);
        $this->assertSame([2], array_values(array_unique(array_column($records, 'inventory_count_session_id'))));
    }

    public function test_existing_scan_queries_keep_their_scope_and_limit(): void
    {
        $this->assertCount(200, $this->records(1, 'discrepancies'));
        $this->assertCount(0, $this->records(0, 'discrepancies'));
    }

    public function test_session_scans_include_only_scoped_offices_in_the_selected_inventory_without_truncation(): void
    {
        DB::table('asset')->insert(['asset_id' => 2, 'office_id' => 2]);
        DB::table('inventory_count')->insert([
            'inventory_count_id' => 206, 'inventory_count_session_id' => 1,
            'asset_id' => 2, 'scanned_at' => '2026-09-02 10:00:00',
        ]);
        $method = new \ReflectionMethod(InventoryCountsController::class, 'records');
        $controller = app(InventoryCountsController::class);
        $records = $method->invoke($controller, 1, 'session-scans', null, [1]);
        $this->assertCount(202, $records);
        $this->assertSame([1], array_values(array_unique(array_column($records, 'asset_id'))));
        $this->assertSame([1], array_values(array_unique(array_column($records, 'inventory_count_session_id'))));
        $this->assertCount(203, $method->invoke($controller, 1, 'session-scans', null, [1, 2]));
        $this->assertSame([], $method->invoke($controller, 1, 'session-scans', null, []));
    }
}
