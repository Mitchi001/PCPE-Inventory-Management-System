<?php
namespace Tests\Feature;
use App\Services\YearInventory;
use App\Services\HelperInvitation;
use App\Http\Controllers\Api\InventoryCountsController;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;
class YearInventoryTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-09-07 12:00:00'));
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        foreach ([
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_year INTEGER, session_name TEXT, scope_type TEXT, department_id INTEGER, created_by_user_id INTEGER, assigned_clerk_user_id INTEGER, status_id INTEGER, started_at TEXT, ended_at TEXT, created_at TEXT, updated_at TEXT',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER',
            'inventory_session_helper' => 'inventory_session_helper_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_count_session_id INTEGER, helper_name TEXT, device_id TEXT, token_hash TEXT, last_seen_at TEXT, created_at TEXT, updated_at TEXT',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        (require database_path('migrations-history/pre-baseline/2026_09_07_020000_create_inventory_year_count.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_07_010000_create_helper_invitations.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_07_030000_create_helper_scope_members.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_08_010000_add_helper_session_schedule.php'))->up();
        DB::table('office')->insert([['office_id' => 1, 'office_name' => 'Library'], ['office_id' => 2, 'office_name' => 'Registrar']]);
    }
    public function test_start_creates_all_asset_count_and_reuses_the_year(): void
    {
        $service = app(YearInventory::class);
        $first = $service->start(2026, 7);
        $second = $service->start(2026, 7);
        $this->assertSame($first->inventory_count_session_id, $second->inventory_count_session_id);
        $this->assertSame('all', $first->scope_type);
        $this->assertSame(1, DB::table('inventory_count_session')->count());
        $this->assertSame(7, $second->assigned_clerk_user_id);
        $method = new \ReflectionMethod(InventoryCountsController::class, 'assetWithinSessionScope');
        $this->assertTrue($method->invoke(app(InventoryCountsController::class), $first, (object) ['asset_id' => 1, 'office_id' => 999]));
    }
    public function test_closed_year_cannot_be_reopened_or_duplicated(): void
    {
        app(YearInventory::class)->start(2026, 7);
        DB::table('inventory_count_session')->update(['status_id' => 14]);
        try { app(YearInventory::class)->start(2026, 7); $this->fail('Closed count must remain closed.'); }
        catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $this->assertSame(1, DB::table('inventory_count_session')->count());
        $this->assertSame(14, DB::table('inventory_count_session')->value('status_id'));
    }
    public function test_new_year_preserves_old_count_and_scan_period(): void
    {
        $this->travelTo(\Illuminate\Support\Carbon::parse('2025-09-07 12:00:00'));
        $old = app(YearInventory::class)->start(2025, 7);
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-09-07 12:00:00'));
        $new = app(YearInventory::class)->start(2026, 7);
        $this->assertNotSame($old->inventory_count_session_id, $new->inventory_count_session_id);
        $this->assertSame(16, DB::table('inventory_count_session')->where('inventory_year', 2025)->value('status_id'));
        $this->assertNull(DB::table('inventory_count_session')->where('inventory_year', 2025)->value('ended_at'));
    }
    public function test_cannot_pause_another_clerks_count_as_a_side_effect(): void
    {
        $this->travelTo(\Illuminate\Support\Carbon::parse('2025-09-07 12:00:00'));
        app(YearInventory::class)->start(2025, 8);
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-09-07 12:00:00'));
        try { app(YearInventory::class)->start(2026, 7); $this->fail('Other clerk must control their count.'); }
        catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $this->assertSame(1, DB::table('inventory_year_count')->count());
        $this->assertSame(13, DB::table('inventory_count_session')->value('status_id'));
    }
    public function test_helper_scope_remains_one_office_within_all_asset_count_and_stops_on_close(): void
    {
        $session = app(YearInventory::class)->start(2026, 7);
        $service = app(HelperInvitation::class);
        $invite = $service->create($session, 2, 'Ana', 24, 7);
        $joined = $service->join($invite['qr_code'], 'phone');
        $this->assertSame($session->inventory_count_session_id, $joined['joined_session_id']);
        $this->assertSame(2, $service->context($joined['helper_token'])->helper_office_id);
        DB::table('inventory_count_session')->update(['status_id' => 14]);
        $this->assertNull($service->context($joined['helper_token']));
    }
    public function test_previous_and_future_years_cannot_be_submitted(): void
    {
        foreach ([2025, 2027] as $year) {
            try { app(YearInventory::class)->start($year, 7); $this->fail('Only current year may start.'); }
            catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        }
        $this->assertSame(0, DB::table('inventory_count_session')->count());
        $this->assertSame(0, DB::table('inventory_year_count')->count());
    }
    public function test_helper_sessions_start_together_and_resume_preserves_actual_start(): void
    {
        $parent = app(YearInventory::class)->start(2026, 7);
        $service = app(\App\Services\HelperSessionLifecycle::class);
        $scopes = [];
        foreach ([1, 2] as $office) {
            $id = DB::table('inventory_count_session')->insertGetId(['inventory_year' => 2026, 'session_name' => 'Helper '.$office, 'scope_type' => 'office', 'assigned_clerk_user_id' => 7, 'status_id' => 12, 'scheduled_start_date' => '2026-09-10']);
            app(\App\Services\InventorySessionScope::class)->saveOffices($id, [$office]);
            $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->first();
            $this->assertSame($parent->inventory_count_session_id, $service->start($scope)->inventory_count_session_id);
            $scopes[] = $id;
        }
        app(YearInventory::class)->start(2026, 7); // Opening the main scanner must preserve helpers.
        $this->assertSame(3, DB::table('inventory_count_session')->where('status_id', 13)->count());
        $first = DB::table('inventory_count_session')->where('inventory_count_session_id', $scopes[0])->first();
        $this->assertSame('2026-09-10', $first->scheduled_start_date);
        $this->assertSame('2026-09-07 12:00:00', $first->started_at);
        DB::table('inventory_count_session')->where('inventory_count_session_id', $first->inventory_count_session_id)->update(['status_id' => 16]);
        $this->travel(1)->hours();
        $service->start($first);
        $this->assertSame($first->started_at, DB::table('inventory_count_session')->where('inventory_count_session_id', $first->inventory_count_session_id)->value('started_at'));
    }
    public function test_helper_start_requires_an_ongoing_main_inventory(): void
    {
        $id = DB::table('inventory_count_session')->insertGetId(['inventory_year' => 2026, 'scope_type' => 'office', 'assigned_clerk_user_id' => 7, 'status_id' => 12]);
        app(\App\Services\InventorySessionScope::class)->saveOffices($id, [1]);
        $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->first();
        $service = app(\App\Services\HelperSessionLifecycle::class);
        try { $service->start($scope); $this->fail('Missing main count accepted.'); }
        catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $parent = app(YearInventory::class)->start(2026, 7);
        foreach ([16, 14] as $status) {
            DB::table('inventory_count_session')->where('inventory_count_session_id', $parent->inventory_count_session_id)->update(['status_id' => $status]);
            try { $service->start($scope); $this->fail('Inactive main count accepted.'); }
            catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        }
        $this->assertSame(12, DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->value('status_id'));
    }
    public function test_helper_progress_uses_distinct_main_scans_and_preserves_legacy_history(): void
    {
        DB::statement('CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, office_id INTEGER)');
        DB::statement('CREATE TABLE inventory_count (inventory_count_session_id INTEGER, asset_id INTEGER)');
        DB::table('asset')->insert([['asset_id' => 1, 'office_id' => 1], ['asset_id' => 2, 'office_id' => 1], ['asset_id' => 3, 'office_id' => 2]]);
        $parent = app(YearInventory::class)->start(2026, 7);
        $id = DB::table('inventory_count_session')->insertGetId(['inventory_year' => 2026, 'scope_type' => 'office', 'assigned_clerk_user_id' => 7, 'status_id' => 12]);
        app(\App\Services\InventorySessionScope::class)->saveOffices($id, [1]);
        $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->first();
        DB::table('inventory_count')->insert([
            ['inventory_count_session_id' => $id, 'asset_id' => 2],
            ['inventory_count_session_id' => $parent->inventory_count_session_id, 'asset_id' => 1],
            ['inventory_count_session_id' => $parent->inventory_count_session_id, 'asset_id' => 1],
            ['inventory_count_session_id' => $parent->inventory_count_session_id, 'asset_id' => 3],
        ]);
        $service = app(\App\Services\HelperSessionLifecycle::class);
        $coverage = app(\App\Services\InventoryCoverage::class);
        $this->assertSame(['target' => 2, 'scanned' => 1, 'remaining' => 1], $coverage->summary($service->coverageSession($scope)));
        try { $coverage->assertComplete($service->coverageSession($scope)); $this->fail('Incomplete scope accepted.'); }
        catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        DB::table('inventory_count')->insert(['inventory_count_session_id' => $parent->inventory_count_session_id, 'asset_id' => 2]);
        (require database_path('migrations-history/pre-baseline/2026_09_14_000001_create_inventory_physical_verifications.php'))->up();
        foreach ([1, 2] as $assetId) DB::table('inventory_physical_verification')->insert([
            'inventory_count_session_id' => $parent->inventory_count_session_id, 'asset_id' => $assetId,
            'result' => 'found', 'remarks' => 'Committee checked', 'recorded_by_user_id' => 7, 'recorded_at' => now(),
        ]);
        $coverage->assertComplete($service->coverageSession($scope));
        $this->assertSame(2, $coverage->summary($service->coverageSession($scope))['scanned']);
        $scope->status_id = 14;
        $this->assertSame(1, $coverage->summary($service->coverageSession($scope))['scanned']); // Closed legacy count.
        $scope->parent_inventory_session_id = $parent->inventory_count_session_id;
        $this->assertSame(2, $coverage->summary($service->coverageSession($scope))['scanned']); // Closed linked helper count.
    }
}
