<?php
namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AccessHardeningTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE user (user_id INTEGER PRIMARY KEY, status_id INTEGER, user_type_id INTEGER)');
        DB::statement('CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)');
        DB::statement('CREATE TABLE user_feature_permission (user_id INTEGER, page TEXT, enabled INTEGER)');
        DB::table('user')->insert(['user_id' => 1, 'status_id' => 16, 'user_type_id' => 2]);
        DB::table('user_type')->insert([['user_type_id' => 2, 'role' => 'Property Custodian'], ['user_type_id' => 3, 'role' => 'End User']]);
    }
    private function signedIn(): static
    {
        return $this->withSession(['user_id' => 1, 'user_type_id' => 2, 'user_type' => 'Property Custodian']);
    }
    public function test_inactive_existing_session_is_rejected(): void
    {
        DB::table('user')->update(['status_id' => 17]);
        $this->signedIn()->getJson('/api/dashboard')->assertUnauthorized();
    }
    public function test_role_changes_override_old_session_role(): void
    {
        DB::table('user')->update(['user_type_id' => 3]);
        $this->signedIn()->getJson('/api/dashboard')->assertForbidden();
    }
    public function test_disabled_issuance_is_rejected_at_api(): void
    {
        DB::table('user_feature_permission')->insert(['user_id' => 1, 'page' => 'issuance', 'enabled' => 0]);
        $this->signedIn()->postJson('/api/issuance', ['action' => 'issue'])->assertForbidden();
    }
    public function test_chat_routes_are_removed(): void
    {
        $this->signedIn()->getJson('/api/messages')->assertNotFound();
        $this->postJson('/api/messages', ['action' => 'send'])->assertNotFound();
    }
    public function test_dashboard_condition_counts_exclude_archived_assets(): void
    {
        DB::statement('CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, status_id INTEGER, condition_rate_id INTEGER)');
        DB::table('asset')->insert([
            ['asset_id' => 1, 'status_id' => 1, 'condition_rate_id' => 1],
            ['asset_id' => 2, 'status_id' => 7, 'condition_rate_id' => 1],
            ['asset_id' => 3, 'status_id' => 7, 'condition_rate_id' => 5],
            ['asset_id' => 4, 'status_id' => 1, 'condition_rate_id' => 2],
        ]);
        $this->signedIn()->getJson('/api/dashboard')->assertOk()->assertJsonPath('total_assets', 2)
            ->assertJsonPath('condition_monitor.new', 1)->assertJsonPath('condition_monitor.good', 1)
            ->assertJsonPath('condition_monitor.poor', 0)->assertJsonPath('attention_summary.poor_condition_assets', 0);
    }

}
