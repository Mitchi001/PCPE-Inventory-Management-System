<?php
namespace Tests\Feature;

use App\Services\HelperInvitation;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class HelperInvitationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        DB::statement('CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER)');
        DB::statement('CREATE TABLE inventory_count_session (inventory_count_session_id INTEGER PRIMARY KEY, session_name TEXT, scope_type TEXT, department_id INTEGER, status_id INTEGER, assigned_clerk_user_id INTEGER)');
        DB::statement('CREATE TABLE inventory_session_helper (inventory_session_helper_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_count_session_id INTEGER, helper_name TEXT, device_id TEXT, token_hash TEXT, last_seen_at TEXT, created_at TEXT, updated_at TEXT)');
        (require database_path('migrations-history/pre-baseline/2026_09_07_010000_create_helper_invitations.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_07_030000_create_helper_scope_members.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_07_040000_create_helper_session_scope.php'))->up();
        DB::table('office')->insert([['office_id' => 1, 'office_name' => 'Library', 'department_id' => 1], ['office_id' => 2, 'office_name' => 'Registrar', 'department_id' => 2]]);
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 1, 'session_name' => 'Library inventory', 'scope_type' => 'office', 'status_id' => 12]);
        app(\App\Services\InventorySessionScope::class)->saveOffices(1, [1]);
    }

    private function createInvitation(): array
    {
        return app(HelperInvitation::class)->create(DB::table('inventory_count_session')->first(), 1, 'Assigned Helper', 24, 7);
    }

    public function test_scanner_location_choices_include_registered_rooms_and_offices_without_duplicates(): void
    {
        DB::statement('CREATE TABLE location (location_id INTEGER PRIMARY KEY, building TEXT, location_name TEXT, room_name TEXT)');
        DB::table('location')->insert([
            ['building' => 'Main Building', 'location_name' => 'Room 1', 'room_name' => null],
            ['building' => null, 'location_name' => 'Library', 'room_name' => null],
            ['building' => null, 'location_name' => null, 'room_name' => 'Storage'],
            ['building' => null, 'location_name' => null, 'room_name' => null],
        ]);
        $controller = app(\App\Http\Controllers\Api\InventoryCountsController::class);
        $options = (new \ReflectionMethod($controller, 'scanLocationOptions'))->invoke($controller);
        $this->assertSame(['Library', 'Main Building - Room 1', 'Registrar', 'Storage'], $options);
    }

    public function test_scoped_helper_distinguishes_mistyped_property_numbers_from_outside_office_assets(): void
    {
        $pdo = DB::connection()->getPdo();
        $pdo->sqliteCreateFunction('CONCAT', fn (...$args) => implode('', $args));
        $pdo->sqliteCreateFunction('CONCAT_WS', fn ($separator, ...$args) => implode($separator, array_filter($args, fn ($value) => $value !== null)));
        foreach ([
            'asset' => 'asset_id INTEGER PRIMARY KEY, property_number TEXT, qr_code_string TEXT, article_id INTEGER, location_id INTEGER, office_id INTEGER, condition_rate_id INTEGER',
            'article' => 'article_id INTEGER PRIMARY KEY, article_name TEXT',
            'location' => 'location_id INTEGER PRIMARY KEY, building TEXT, location_name TEXT, room_name TEXT',
            'condition_rate' => 'condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT',
            'inventory_count' => 'inventory_count_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER, asset_id INTEGER, scanned_by_user_id INTEGER, inventory_session_helper_id INTEGER, scanned_at TEXT',
            'user' => 'user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT',
        ] as $table => $columns) {
            DB::statement("CREATE TABLE $table ($columns)");
        }
        DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->update(['scope_type' => 'all', 'status_id' => 13]);
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 2, 'session_name' => 'Helpers', 'scope_type' => 'office', 'status_id' => 13]);
        app(\App\Services\InventorySessionScope::class)->saveOffices(2, [1]);
        DB::table('asset')->insert([
            ['asset_id' => 1, 'property_number' => 'SMP-ASSET-O02-4', 'office_id' => 1],
            ['asset_id' => 2, 'property_number' => 'OUTSIDE', 'office_id' => 2],
        ]);
        $service = app(HelperInvitation::class);
        $invite = $service->createSessionScope(DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->first(), DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->first(), 24, 7);
        $joined = $service->join($invite['qr_code'], 'phone', 'Ana');
        $controller = app(\App\Http\Controllers\Api\InventoryCountsController::class);
        $requestFor = function (string $number) use ($joined) {
            $request = \Illuminate\Http\Request::create('/', 'POST', ['session_id' => 1, 'helper_token' => $joined['helper_token'], 'qr_code_string' => $number]);
            $request->setLaravelSession(app('session.store'));
            return $request;
        };
        $preview = new \ReflectionMethod($controller, 'preview');
        $valid = $preview->invoke($controller, $requestFor('SMP-ASSET-O02-4'));
        $this->assertSame(200, $valid->getStatusCode());
        $this->assertTrue($valid->getData(true)['asset_found']);
        foreach (['preview', 'scan'] as $action) {
            foreach ([['SMP-ASSET-002-4', 404, 'Asset not found.'], ['OUTSIDE', 422, 'outside the scope']] as [$number, $status, $message]) {
                try {
                    $method = new \ReflectionMethod($controller, $action);
                    $action === 'preview'
                        ? $method->invoke($controller, $requestFor($number))
                        : $method->invoke($controller, $requestFor($number), 0, $service->context($joined['helper_token']));
                    $this->fail('Invalid helper lookup must fail.');
                } catch (HttpException $error) {
                    $this->assertSame($status, $error->getStatusCode());
                    $this->assertStringContainsString($message, $error->getMessage());
                }
            }
        }
        $this->assertSame(0, DB::table('inventory_count')->count());
    }

    public function test_planned_session_invitation_previews_scope_and_joins_with_assigned_identity(): void
    {
        $service = app(HelperInvitation::class);
        $invite = $this->createInvitation();
        $preview = $service->preview($invite['qr_code']);
        $this->assertSame('Library', $preview['office_name']);
        $this->assertSame(12, $preview['status_id']);
        $joined = $service->join($invite['qr_code'], 'device-A');
        $this->assertSame('Assigned Helper', $joined['helper']['helper_name']);
        $context = $service->context($joined['helper_token']);
        $this->assertSame(1, $context->helper_office_id);
        $this->assertNotSame(substr($invite['qr_code'], 12), DB::table('inventory_helper_invitation')->value('token_hash'));
    }

    public function test_invitation_cannot_be_claimed_by_a_second_device(): void
    {
        $invite = $this->createInvitation();
        $service = app(HelperInvitation::class);
        $service->join($invite['qr_code'], 'device-A');
        try { $service->join($invite['qr_code'], 'device-B'); $this->fail('Second device should not join.'); }
        catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $this->assertSame(1, DB::table('inventory_session_helper')->count());
    }

    public function test_revocation_immediately_invalidates_existing_helper_token(): void
    {
        $invite = $this->createInvitation();
        $service = app(HelperInvitation::class);
        $joined = $service->join($invite['qr_code'], 'device-A');
        DB::table('inventory_helper_invitation')->update(['revoked_at' => now()]);
        $this->assertNull($service->context($joined['helper_token']));
        try { $service->preview($invite['qr_code']); $this->fail('Revoked invitation must not preview.'); }
        catch (HttpException $error) { $this->assertSame(403, $error->getStatusCode()); }
    }

    public function test_device_reassignment_preserves_previous_scan_identity(): void
    {
        $service = app(HelperInvitation::class);
        $first = $this->createInvitation();
        $joined = $service->join($first['qr_code'], 'device-A');
        $second = $service->create(DB::table('inventory_count_session')->first(), 1, 'Different Helper', 24, 7);
        try { $service->join($second['qr_code'], 'device-A'); $this->fail('Existing helper identity must be preserved.'); }
        catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $this->assertSame('Assigned Helper', $service->context($joined['helper_token'])->helper_name);
        $this->assertNull(DB::table('inventory_helper_invitation')->where('id', $second['invitation_id'])->value('inventory_session_helper_id'));
    }

    public function test_expiry_and_closed_sessions_remove_helper_access(): void
    {
        $invite = $this->createInvitation();
        $service = app(HelperInvitation::class);
        $joined = $service->join($invite['qr_code'], 'device-A');
        DB::table('inventory_count_session')->update(['status_id' => 14]);
        $this->assertNull($service->context($joined['helper_token']));
        DB::table('inventory_count_session')->update(['status_id' => 13]);
        DB::table('inventory_helper_invitation')->update(['expires_at' => now()->subMinute()]);
        $this->assertNull($service->context($joined['helper_token']));
    }

    public function test_invitation_office_must_be_inside_session_scope(): void
    {
        try { app(HelperInvitation::class)->create(DB::table('inventory_count_session')->first(), 2, 'Helper', 24, 7); $this->fail('Outside office should fail.'); }
        catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        $this->assertSame(0, DB::table('inventory_helper_invitation')->count());
    }

    public function test_scope_removal_and_old_session_qr_cannot_bypass_invitation(): void
    {
        $invite = $this->createInvitation();
        $service = app(HelperInvitation::class);
        $joined = $service->join($invite['qr_code'], 'device-A');
        app(\App\Services\InventorySessionScope::class)->saveOffices(1, [2]);
        $this->assertNull($service->context($joined['helper_token']));
        try { $service->join('PCPE_SESSION:1', 'device-B'); $this->fail('Session id is not an invitation.'); }
        catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
    }
    public function test_shared_scope_registers_two_helpers_with_separate_tokens_and_names(): void
    {
        $service = app(HelperInvitation::class);
        $invite = $service->createScope(DB::table('inventory_count_session')->first(), 1, 24, 7);
        $this->assertTrue($service->preview($invite['qr_code'])['requires_helper_name']);
        $ana = $service->join($invite['qr_code'], 'phone-A', 'Ana');
        $ben = $service->join($invite['qr_code'], 'phone-B', 'Ben');
        $this->assertNotSame($ana['helper']['inventory_session_helper_id'], $ben['helper']['inventory_session_helper_id']);
        $this->assertSame('Ana', $service->context($ana['helper_token'])->helper_name);
        $this->assertSame('Ben', $service->context($ben['helper_token'])->helper_name);
        $this->assertSame(1, $service->context($ben['helper_token'])->helper_office_id);
        $again = $service->join($invite['qr_code'], 'phone-A', 'Ana');
        $this->assertSame($ana['helper']['inventory_session_helper_id'], $again['helper']['inventory_session_helper_id']);
        $this->assertNull($service->context($ana['helper_token']));
        $this->assertNotNull($service->context($ben['helper_token']));
        $this->assertSame(2, DB::table('inventory_helper_scope_member')->count());
    }

    public function test_shared_scope_requires_name_and_preserves_existing_identity(): void
    {
        $service = app(HelperInvitation::class);
        $invite = $service->createScope(DB::table('inventory_count_session')->first(), 1, 24, 7);
        foreach (['', '   ', str_repeat('a', 121)] as $name) {
            try { $service->join($invite['qr_code'], 'phone-A', $name); $this->fail('Invalid name must fail.'); }
            catch (HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        }
        $ana = $service->join($invite['qr_code'], 'phone-A', 'Ana');
        try { $service->join($invite['qr_code'], 'phone-A', 'Ben'); $this->fail('Renaming must not rewrite historical scans.'); }
        catch (HttpException $error) { $this->assertSame(409, $error->getStatusCode()); }
        $this->assertSame('Ana', $service->context($ana['helper_token'])->helper_name);
    }

    public function test_revoking_scope_stops_every_member_and_future_joins(): void
    {
        $service = app(HelperInvitation::class);
        $invite = $service->createScope(DB::table('inventory_count_session')->first(), 1, 24, 7);
        $ana = $service->join($invite['qr_code'], 'phone-A', 'Ana');
        $ben = $service->join($invite['qr_code'], 'phone-B', 'Ben');
        DB::table('inventory_helper_invitation')->where('id', $invite['invitation_id'])->update(['revoked_at' => now()]);
        $this->assertNull($service->context($ana['helper_token']));
        $this->assertNull($service->context($ben['helper_token']));
        try { $service->join($invite['qr_code'], 'phone-C', 'Carla'); $this->fail('Revoked QR must deny new joins.'); }
        catch (HttpException $error) { $this->assertSame(403, $error->getStatusCode()); }
    }
    public function test_session_qr_grants_full_scope_and_keeps_scans_in_parent_inventory(): void
    {
        DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->update(['scope_type' => 'all', 'status_id' => 13]);
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 2, 'session_name' => 'Library and Registrar helpers', 'scope_type' => 'office', 'status_id' => 12]);
        app(\App\Services\InventorySessionScope::class)->saveOffices(2, [1, 2]);
        $service = app(HelperInvitation::class);
        $parent = DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->first();
        $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->first();
        $invite = $service->createSessionScope($parent, $scope, 24, 7);
        $preview = $service->preview($invite['qr_code']);
        $this->assertSame('Library, Registrar', $preview['office_name']);
        $this->assertSame('Library and Registrar helpers', $preview['scope_session_name']);
        $ana = $service->join($invite['qr_code'], 'device-A', 'Ana');
        $ben = $service->join($invite['qr_code'], 'device-B', 'Ben');
        $this->assertSame(1, $ana['joined_session_id']);
        $this->assertSame([1, 2], $service->context($ana['helper_token'])->helper_scope_office_ids);
        $this->assertSame([1, 2], $service->context($ben['helper_token'])->helper_scope_office_ids);
        app(\App\Services\InventorySessionScope::class)->saveOffices(2, [2]);
        $this->assertSame([2], $service->context($ana['helper_token'])->helper_scope_office_ids);
        DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->update(['status_id' => 14]);
        $this->assertNull($service->context($ana['helper_token']));
        $this->assertNull($service->context($ben['helper_token']));
    }
    public function test_scan_and_preview_require_both_sessions_ongoing_but_join_is_allowed(): void
    {
        DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->update(['scope_type' => 'all', 'status_id' => 13]);
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 2, 'session_name' => 'Helpers', 'scope_type' => 'office', 'status_id' => 12]);
        app(\App\Services\InventorySessionScope::class)->saveOffices(2, [1]);
        $service = app(HelperInvitation::class);
        $invite = $service->createSessionScope(DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->first(), DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->first(), 24, 7);
        $joined = $service->join($invite['qr_code'], 'phone', 'Ana');
        $controller = app(\App\Http\Controllers\Api\InventoryCountsController::class);
        foreach ([[13, 12, 423], [13, 16, 423], [16, 13, 423], [13, 13, 400]] as [$parentStatus, $scopeStatus, $expected]) {
            DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->update(['status_id' => $parentStatus]);
            DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->update(['status_id' => $scopeStatus]);
            $context = $service->context($joined['helper_token']);
            $this->assertNotNull($context); // Pausing keeps the joined identity and queued scans.
            foreach (['preview', 'scan'] as $action) {
                $request = \Illuminate\Http\Request::create('/', 'POST', ['session_id' => 1, 'helper_token' => $joined['helper_token'], 'qr_code_string' => '']);
                $request->setLaravelSession(app('session.store'));
                $method = new \ReflectionMethod($controller, $action);
                $response = $action === 'scan' ? $method->invoke($controller, $request, 0, $context) : $method->invoke($controller, $request);
                // Only both ongoing reaches ordinary QR validation (400), all others are temporarily locked (423).
                $this->assertSame($expected, $response->getStatusCode());
            }
        }
    }
}
