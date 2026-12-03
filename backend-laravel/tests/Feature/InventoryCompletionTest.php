<?php
namespace Tests\Feature;
use App\Services\InventoryCoverage;
use App\Http\Controllers\Api\InventorySessionsController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class InventoryCompletionTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        foreach ([
            'asset' => 'asset_id INTEGER PRIMARY KEY, office_id INTEGER',
            'office' => 'office_id INTEGER PRIMARY KEY, department_id INTEGER',
            'inventory_count' => 'inventory_count_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_count_session_id INTEGER, asset_id INTEGER',
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY, scope_type TEXT, department_id INTEGER, assigned_clerk_user_id INTEGER, status_id INTEGER, ended_at TEXT, updated_at TEXT',
            'inventory_user_session_join' => 'inventory_count_session_id INTEGER, user_id INTEGER',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        (require database_path('migrations-history/pre-baseline/2026_09_14_000001_create_inventory_physical_verifications.php'))->up();
        DB::table('asset')->insert([['asset_id' => 1, 'office_id' => 1], ['asset_id' => 2, 'office_id' => 2], ['asset_id' => 3, 'office_id' => null]]);
        DB::table('office')->insert([['office_id' => 1, 'department_id' => 1], ['office_id' => 2, 'department_id' => 2]]);
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 1, 'scope_type' => 'all', 'status_id' => 13, 'assigned_clerk_user_id' => 7]);
        DB::table('inventory_user_session_join')->insert(['inventory_count_session_id' => 1, 'user_id' => 7]);
    }
    private function scan(?int $asset, int $session = 1): void
    {
        DB::table('inventory_count')->insert(['inventory_count_session_id' => $session, 'asset_id' => $asset]);
    }
    private function verify(int $asset, string $result = 'found'): void
    {
        DB::table('inventory_physical_verification')->insert(['inventory_count_session_id' => 1, 'asset_id' => $asset, 'result' => $result, 'remarks' => 'Committee checked', 'recorded_by_user_id' => 7, 'recorded_at' => now()]);
    }
    private function close(): void
    {
        $request = Request::create('/', 'POST', ['session_id' => 1]);
        $request->setLaravelSession(app('session.store'));
        $request->session()->put(['user_type' => 'Clerk Inventory', 'user_type_id' => 4, 'user_id' => 7]);
        (new \ReflectionMethod(InventorySessionsController::class, 'close'))->invoke(app(InventorySessionsController::class), $request);
    }
    public function test_duplicate_unregistered_and_other_count_scans_cannot_complete_inventory(): void
    {
        $this->verify(1); $this->scan(1); $this->scan(1); $this->scan(null); $this->scan(2, 2); $this->scan(999);
        try { $this->close(); $this->fail('Two assets remain unscanned.'); }
        catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); $this->assertStringContainsString('2 assets', $error->getMessage()); }
        $this->assertSame(13, DB::table('inventory_count_session')->value('status_id'));
        $this->assertNull(DB::table('inventory_count_session')->value('ended_at'));
        $this->assertSame(1, DB::table('inventory_user_session_join')->count());
    }
    public function test_all_assets_including_unassigned_office_must_be_verified_to_complete(): void
    {
        foreach ([1, 2, 3] as $id) $this->verify($id);
        $this->close();
        $this->assertSame(14, DB::table('inventory_count_session')->value('status_id'));
        $this->assertNotNull(DB::table('inventory_count_session')->value('ended_at'));
        $this->assertSame(0, DB::table('inventory_user_session_join')->count());
    }
    public function test_outside_scope_scans_do_not_replace_an_unscanned_scoped_asset(): void
    {
        $session = (object) ['inventory_count_session_id' => 1, 'scope_type' => 'office', 'department_id' => 1, 'office_ids' => [1]];
        $this->scan(2);
        $this->assertSame(['target' => 1, 'scanned' => 0, 'remaining' => 1], app(InventoryCoverage::class)->summary($session));
        $this->scan(1);
        $session->scope_type = 'department';
        $this->assertSame(['target' => 1, 'scanned' => 1, 'remaining' => 0], app(InventoryCoverage::class)->summary($session));
    }
    public function test_new_asset_is_rechecked_when_completion_is_requested(): void
    {
        foreach ([1, 2, 3] as $id) $this->verify($id);
        DB::table('asset')->insert(['asset_id' => 4, 'office_id' => 1]);
        try { $this->close(); $this->fail('New asset requires verification.'); }
        catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        $this->assertSame(13, DB::table('inventory_count_session')->value('status_id'));
    }
    public function test_scanning_every_asset_does_not_complete_unverified_inventory(): void
    {
        foreach ([1, 2, 3] as $id) $this->scan($id);
        try { $this->close(); $this->fail('Raw scans are not committee verification.'); }
        catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        $this->assertSame(13, DB::table('inventory_count_session')->value('status_id'));
    }
}
