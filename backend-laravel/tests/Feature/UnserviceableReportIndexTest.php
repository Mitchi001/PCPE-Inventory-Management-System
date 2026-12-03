<?php
namespace Tests\Feature;

use App\Services\UnserviceableReportIndex;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class UnserviceableReportIndexTest extends TestCase
{
    protected function setUp(): void {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_count (inventory_count_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER)');
        DB::statement('CREATE TABLE inventory_count_session (inventory_count_session_id INTEGER PRIMARY KEY, session_name TEXT)');
        DB::table('inventory_count_session')->insert([['inventory_count_session_id' => 1, 'session_name' => 'Annual Inventory'], ['inventory_count_session_id' => 2, 'session_name' => 'Lab Inventory']]);
        DB::table('inventory_count')->insert([['inventory_count_id' => 10, 'inventory_count_session_id' => 1], ['inventory_count_id' => 20, 'inventory_count_session_id' => 2]]);
    }
    private function snapshot(): array {
        return ['form_type' => 'ppe', 'as_at' => '2026-09-20', 'stage' => 'candidate', 'fields' => ['accountable_officer' => 'Officer'], 'rows' => [['source_type' => 'inventory_count', 'source_id' => 10], ['source_type' => 'inventory_count', 'source_id' => 20], ['source_type' => 'disposal_case', 'source_id' => 30]]];
    }
    public function test_index_lists_all_inventory_sessions_and_return_sources(): void {
        $r = (object) ['id' => 1, 'report_number' => 'R1', 'status' => 'inspected', 'version' => 3, 'snapshot' => json_encode($this->snapshot())];
        $result = app(UnserviceableReportIndex::class)->summaries([$r])[0];
        $this->assertSame(['Annual Inventory', 'Lab Inventory'], array_column($result['inventory_sessions'], 'name'));
        $this->assertSame('Officer', $result['accountable_officer']);
        $this->assertSame('ppe', $result['form_type']);
        $this->assertSame('inspected', $result['status']);
        $this->assertTrue($result['has_return_items']);
    }
    public function test_new_snapshots_keep_session_labels_when_live_session_is_renamed(): void {
        $snapshot = $this->snapshot();
        $snapshot['inventory_sessions'] = app(UnserviceableReportIndex::class)->captureSessions($snapshot);
        DB::table('inventory_count_session')->update(['session_name' => 'Changed']);
        $snapshot['form_type'] = 'semi';
        $snapshot['stage'] = 'disposed';
        $result = app(UnserviceableReportIndex::class)->summaries([(object) ['id' => 2, 'report_number' => 'R2', 'snapshot' => json_encode($snapshot)]])[0];
        $this->assertSame('Annual Inventory', $result['inventory_sessions'][0]['name']);
        $this->assertSame('semi', $result['form_type']);
        $this->assertSame('completed', $result['status']);
    }
}
