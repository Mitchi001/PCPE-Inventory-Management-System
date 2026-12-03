<?php

namespace Tests\Feature;

use App\Http\Controllers\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PasswordRehashTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE user (user_id INTEGER PRIMARY KEY, password TEXT)');
        DB::statement('CREATE TABLE audit_trail (audit_trail_id INTEGER PRIMARY KEY, action TEXT, details TEXT)');
    }

    private function rehash(string $plain, string $previous): void
    {
        $method = new \ReflectionMethod(Controller::class, 'upgradeLegacyPassword');
        $method->invoke(new class extends Controller {}, 'user', 'user_id', 1, $plain, $previous);
    }

    public function test_compatibility_rehash_preserves_credential_status_events(): void
    {
        DB::table('user')->insert(['user_id' => 1, 'password' => 'old-legacy-password']);
        $details = json_encode(['target_user_id' => 1, 'credential' => ['state' => 'temporary']]);
        DB::table('audit_trail')->insert(['audit_trail_id' => 1, 'action' => 'User password reset', 'details' => $details]);

        $this->rehash('old-legacy-password', 'old-legacy-password');

        $stored = DB::table('user')->where('user_id', 1)->value('password');
        $this->assertNotSame('old-legacy-password', $stored);
        $this->assertTrue(Hash::check('old-legacy-password', $stored));
        $this->assertSame($details, DB::table('audit_trail')->where('audit_trail_id', 1)->value('details'));
        $this->assertDatabaseCount('audit_trail', 1);
    }

    public function test_stale_login_rehash_cannot_replace_a_new_reset_password(): void
    {
        $resetHash = Hash::make('fresh-reset-password');
        DB::table('user')->insert(['user_id' => 1, 'password' => $resetHash]);

        // Simulate a login that verified the legacy value before the reset won.
        $this->rehash('old-legacy-password', 'old-legacy-password');

        $this->assertSame($resetHash, DB::table('user')->where('user_id', 1)->value('password'));
        $this->assertDatabaseCount('audit_trail', 0);
    }

    public function test_wrong_legacy_password_does_not_rehash(): void
    {
        DB::table('user')->insert(['user_id' => 1, 'password' => 'old-legacy-password']);

        $this->rehash('wrong-password', 'old-legacy-password');

        $this->assertSame('old-legacy-password', DB::table('user')->where('user_id', 1)->value('password'));
        $this->assertDatabaseCount('audit_trail', 0);
    }
}
