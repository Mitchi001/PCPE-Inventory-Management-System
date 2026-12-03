<?php
namespace Tests\Feature;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthLifecycleTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, username TEXT, password TEXT, status_id INTEGER, user_type_id INTEGER, first_name TEXT, middle_name TEXT, last_name TEXT, position TEXT, contact_number TEXT, email TEXT, profile_image TEXT)',
            'CREATE TABLE user_type (user_type_id INTEGER, role TEXT)',
            'CREATE TABLE user_feature_permission (user_id INTEGER, page TEXT, enabled INTEGER)',
            'CREATE TABLE user_type_feature_permission (user_type_id INTEGER, page TEXT, enabled INTEGER)',
            'CREATE TABLE scanner_api_token (token_hash TEXT PRIMARY KEY, user_id INTEGER, expires_at TEXT, created_at TEXT, updated_at TEXT)',
        ] as $sql) DB::statement($sql);
        DB::table('user_type')->insert(['user_type_id' => 2, 'role' => 'Property Custodian']);
        DB::table('user')->insert(['user_id' => 1, 'username' => 'custodian-test', 'password' => Hash::make('test-pass'), 'status_id' => 16, 'user_type_id' => 2]);
    }
    public function test_active_login_returns_effective_permissions_and_logout_revokes_token(): void
    {
        DB::table('user_type_feature_permission')->insert(['user_type_id' => 2, 'page' => 'issuance', 'enabled' => 0]);
        $response = $this->postJson('/api/auth', ['username' => 'custodian-test', 'password' => 'test-pass'])->assertOk()->assertJsonPath('user.disabled_pages.0', 'issuance');
        $token = $response->json('token');
        $this->assertNotEmpty($token);
        $this->assertSame(1, DB::table('scanner_api_token')->count());
        $this->withHeader('Authorization', 'Bearer '.$token)->postJson('/api/auth', ['action' => 'logout'])->assertOk();
        $this->assertSame(0, DB::table('scanner_api_token')->count());
    }
    public function test_inactive_account_cannot_login_or_receive_token(): void
    {
        DB::table('user')->update(['status_id' => 17]);
        $this->postJson('/api/auth', ['username' => 'custodian-test', 'password' => 'test-pass'])->assertForbidden();
        $this->assertSame(0, DB::table('scanner_api_token')->count());
    }
}
