<?php
namespace Tests\Feature;

use App\Services\AssetDisposalPlan;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AssetDisposalPlanTest extends TestCase
{
    protected function setUp(): void {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE unserviceable_reports (id INTEGER PRIMARY KEY, report_number TEXT, status TEXT, snapshot TEXT)');
        DB::statement('CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, status_id INTEGER)');
        DB::table('asset')->insert(['asset_id' => 1, 'status_id' => 4]);
        (require database_path('migrations-history/pre-baseline/2026_09_20_000002_create_asset_disposal_plan.php'))->up();
        DB::table('unserviceable_reports')->insert(['id' => 1, 'report_number' => 'R1', 'status' => 'finalized', 'snapshot' => json_encode(['stage' => 'candidate', 'version' => 3, 'rows' => [['asset_id' => 1, 'source_type' => 'inventory_count', 'source_id' => 8]]])]);
    }
    private function save(array $extra = []): void {
        app(AssetDisposalPlan::class)->save(Request::create('/', 'POST', array_replace(['approved_method' => 'Sale', 'report_key' => 'unserviceable_reports:1'], $extra)), 1, 'inventory_count', 8, 2);
    }
    public function test_approved_plan_preserves_linked_report_and_does_not_archive(): void {
        $this->save();
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 4]);
        $plan = app(AssetDisposalPlan::class)->validateCompletion('inventory_count', 8, 'Sale');
        $this->assertSame('R1', $plan->report_reference);
        DB::table('unserviceable_reports')->update(['snapshot' => '{}']);
        $this->assertSame(3, json_decode($plan->report_snapshot, true)['version']);
    }
    public function test_only_matching_finalized_report_items_are_selectable(): void {
        $service = app(AssetDisposalPlan::class);
        $this->assertCount(1, $service->reports(1, 'inventory_count', 8));
        $this->assertSame([], $service->reports(2, 'inventory_count', 8));
        $this->assertSame([], $service->reports(1, 'disposal_case', 8));
        DB::table('unserviceable_reports')->update(['status' => 'submitted']);
        $this->assertSame([], $service->reports(1, 'inventory_count', 8));
    }
    public function test_pending_report_cannot_bypass_finalization(): void {
        DB::table('unserviceable_reports')->update(['status' => 'inspected']);
        $this->assertSame([], app(AssetDisposalPlan::class)->reports(1, 'inventory_count', 8));
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        $this->save(['report_key' => 'unserviceable_reports:1']);
    }

    public function test_completion_rejects_unapproved_method(): void {
        $this->save();
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        app(AssetDisposalPlan::class)->validateCompletion('inventory_count', 8, 'Destruction');
    }
    public function test_transfer_requires_external_recipient(): void {
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        $this->save(['approved_method' => 'Transfer']);
    }
    public function test_completion_without_plan_is_blocked(): void {
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        app(AssetDisposalPlan::class)->validateCompletion('inventory_count', 8, 'Sale');
    }

    public function test_actual_completion_requires_report_to_retain_the_approved_asset_and_source(): void {
        $this->save();
        DB::table('unserviceable_reports')->update(['snapshot' => json_encode(['stage' => 'candidate', 'rows' => [['asset_id' => 1, 'source_type' => 'inventory_count', 'source_id' => 9]]])]);
        try {
            DB::transaction(fn () => app(AssetDisposalPlan::class)->validateCompletion('inventory_count', 8, 'Sale'));
            $this->fail('The report reference alone cannot authorize another inspection source.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) {
            $this->assertSame(422, $e->getStatusCode());
        }
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'status_id' => 4]);
    }
}
