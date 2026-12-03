<?php
namespace Tests\Feature;
use App\Http\Controllers\Api\InventorySessionsController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class SessionHelperCreationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        foreach ([
            'department' => 'department_id INTEGER PRIMARY KEY, department_name TEXT',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER',
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_year INTEGER, session_name TEXT, scope_type TEXT, department_id INTEGER, created_by_user_id INTEGER, assigned_clerk_user_id INTEGER, remarks TEXT, status_id INTEGER, created_at TEXT, updated_at TEXT',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        (require database_path('migrations-history/pre-baseline/2026_09_07_010000_create_helper_invitations.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_07_030000_create_helper_scope_members.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_08_010000_add_helper_session_schedule.php'))->up();
        DB::table('office')->insert([['office_id' => 1, 'office_name' => 'Library'], ['office_id' => 2, 'office_name' => 'Registrar']]);
    }
    private function create(array $helpers, array $schedule = []): array
    {
        $request = Request::create('/', 'POST', ['session_name' => 'Test count', 'scope_type' => 'office', 'scope_office_ids' => [1], 'helpers' => $helpers] + $schedule);
        $request->setLaravelSession(app('session.store'));
        $request->session()->put(['user_type' => 'Clerk Inventory', 'user_type_id' => 4, 'user_id' => 7]);
        return (new \ReflectionMethod(InventorySessionsController::class, 'create'))->invoke(app(InventorySessionsController::class), $request, 7)->getData(true);
    }
    public function test_create_saves_session_helpers_and_returns_join_codes(): void
    {
        $result = $this->create([['helper_name' => 'Ana', 'office_id' => 1, 'expires_hours' => 24]]);
        $this->assertCount(1, $result['helper_invitations']);
        $this->assertStringStartsWith('PCPE_HELPER:', $result['helper_invitations'][0]['qr_code']);
        $this->assertSame(1, DB::table('inventory_count_session')->count());
        $this->assertSame(7, DB::table('inventory_count_session')->value('assigned_clerk_user_id'));
    }
    public function test_invalid_second_helper_rolls_back_session_and_first_invitation(): void
    {
        try {
            $this->create([['helper_name' => 'Ana', 'office_id' => 1, 'expires_hours' => 24], ['helper_name' => 'Ben', 'office_id' => 2, 'expires_hours' => 24]]);
            $this->fail('Outside scope should be rejected.');
        } catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        $this->assertSame(0, DB::table('inventory_count_session')->count());
        $this->assertSame(0, DB::table('inventory_session_office')->count());
        $this->assertSame(0, DB::table('inventory_helper_invitation')->count());
    }
    public function test_helpers_are_optional(): void
    {
        $this->assertSame([], $this->create([])['helper_invitations']);
        $this->assertSame(1, DB::table('inventory_count_session')->count());
    }
    public function test_schedule_is_saved_separately_from_actual_activity(): void
    {
        $this->create([], ['scheduled_start_date' => '2026-09-10', 'scheduled_end_date' => '2026-09-12']);
        $row = DB::table('inventory_count_session')->first();
        $this->assertSame('2026-09-10', $row->scheduled_start_date);
        $this->assertSame('2026-09-12', $row->scheduled_end_date);
        $this->assertSame(12, $row->status_id);
    }
    public function test_reversed_schedule_dates_are_rejected(): void
    {
        try { $this->create([], ['scheduled_start_date' => '2026-09-12', 'scheduled_end_date' => '2026-09-10']); $this->fail('Invalid dates accepted.'); }
        catch (\Illuminate\Validation\ValidationException $error) { $this->assertArrayHasKey('scheduled_end_date', $error->errors()); }
        $this->assertSame(0, DB::table('inventory_count_session')->count());
    }
    public function test_existing_session_can_be_scheduled_only_by_assigned_clerk(): void
    {
        $created = $this->create([]);
        $request = Request::create('/', 'POST', ['session_id' => $created['inventory_count_session_id'], 'scheduled_start_date' => '2026-09-10', 'scheduled_end_date' => '2026-09-12']);
        $request->setLaravelSession(app('session.store'));
        $request->session()->put(['user_type' => 'Clerk Inventory', 'user_type_id' => 4, 'user_id' => 8]);
        $method = new \ReflectionMethod(InventorySessionsController::class, 'schedule');
        try { $method->invoke(app(InventorySessionsController::class), $request); $this->fail('Unassigned clerk changed schedule.'); }
        catch (HttpException $error) { $this->assertSame(403, $error->getStatusCode()); }
        $request->session()->put('user_id', 7);
        $this->assertSame(200, $method->invoke(app(InventorySessionsController::class), $request)->getStatusCode());
        $this->assertSame('2026-09-10', DB::table('inventory_count_session')->value('scheduled_start_date'));
        $this->assertSame(12, DB::table('inventory_count_session')->value('status_id'));
        DB::table('inventory_count_session')->update(['status_id' => 14]);
        try { $method->invoke(app(InventorySessionsController::class), $request); $this->fail('Closed session rescheduled.'); }
        catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
    }
    public function test_creator_is_responsible_without_assignment_fields(): void
    {
        $this->create([]);
        $session = DB::table('inventory_count_session')->first();
        $this->assertSame(7, $session->created_by_user_id);
        $this->assertSame(7, $session->assigned_clerk_user_id);
        $this->assertFalse(\Illuminate\Support\Facades\Schema::hasTable('inventory_session_clerk'));
    }
    public function test_submitted_assignment_cannot_replace_the_authenticated_creator(): void
    {
        $this->create([], ['assigned_clerk_user_id' => 8, 'assigned_clerk_user_ids' => [8, 9], 'created_by_user_id' => 9]);
        $session = DB::table('inventory_count_session')->first();
        $this->assertSame(7, $session->created_by_user_id);
        $this->assertSame(7, $session->assigned_clerk_user_id);
        $this->assertFalse(\Illuminate\Support\Facades\Schema::hasTable('inventory_session_clerk'));
    }
}
