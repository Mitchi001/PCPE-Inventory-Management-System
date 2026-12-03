<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\UsersController;
use App\Services\AccountAudit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AccountAuditTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:', 'cache.default' => 'array']);
        DB::purge('sqlite');
        // This suite owns its SQLite reference fixtures; MariaDB contracts are verified separately.
        $prerequisites = \Mockery::mock(\App\Services\FundTechnicianPrerequisites::class);
        $prerequisites->shouldReceive('assertTechnicianSchema')->andReturnNull();
        $prerequisites->shouldReceive('requiredRoleId')->andReturnUsing(static function (string $role): int {
            $id = (int) DB::table('user_type')->where('role', $role)->value('user_type_id');
            if ($id <= 0) throw new \RuntimeException('Missing test role fixture: '.$role);
            return $id;
        });
        $this->app->instance(\App\Services\FundTechnicianPrerequisites::class, $prerequisites);
        foreach ([
            'user' => 'user_id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, first_name TEXT, middle_name TEXT, last_name TEXT, position TEXT, contact_number TEXT, email TEXT, user_type_id INTEGER, status_id INTEGER, profile_image TEXT, technician_specialization TEXT',
            'user_type' => 'user_type_id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT, description TEXT',
            'system_settings' => 'setting_key TEXT PRIMARY KEY, setting_value TEXT, updated_at TEXT',
            'audit_trail' => 'audit_trail_id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, user_id INTEGER, timestamp TEXT, details TEXT',
            'user_feature_permission' => 'user_id INTEGER, page TEXT, enabled INTEGER',
            'user_type_feature_permission' => 'user_type_id INTEGER, page TEXT, enabled INTEGER',
        ] as $name => $columns) DB::statement("CREATE TABLE $name ($columns)");
        DB::table('user_type')->insert([['user_type_id' => 1, 'role' => 'Admin'], ['user_type_id' => 3, 'role' => 'End User']]);
        DB::table('user_type')->insert([
            ['user_type_id' => 6, 'role' => 'Technician'],
            ['user_type_id' => 7, 'role' => 'Inspector'],
            ['user_type_id' => 8, 'role' => 'Head Technician - IT'],
            ['user_type_id' => 9, 'role' => 'Head Technician - Non-IT'],
        ]);
        DB::table('user')->insert([
            ['user_id' => 1, 'username' => 'admin', 'user_type_id' => 1, 'status_id' => 16, 'password' => password_hash('old-secret', PASSWORD_BCRYPT)],
            ['user_id' => 2, 'username' => 'enduser', 'user_type_id' => 3, 'status_id' => 16, 'password' => password_hash('old-secret', PASSWORD_BCRYPT)],
        ]);
    }

    private function request(array $data, int $actor = 1): Request
    {
        $request = Request::create('/', 'POST', $data);
        $session = app('session')->driver();
        $session->put(['user_id' => $actor, 'user_type_id' => $actor === 1 ? 1 : 3, 'user_type' => $actor === 1 ? 'Admin' : 'End User']);
        $request->setLaravelSession($session);
        return $request;
    }

    public function test_account_create_update_reset_delete_are_attributed_without_secrets(): void
    {
        $controller = app(UsersController::class);
        $created = $controller->store($this->request(['action' => 'create', 'username' => 'newuser', 'first_name' => 'Test', 'last_name' => 'Person', 'user_type_id' => 3]))->getData(true);
        $id = $created['user_id'];
        $controller->store($this->request(['action' => 'update', 'user_id' => $id, 'first_name' => 'Updated', 'last_name' => 'Person', 'user_type_id' => 3, 'status_id' => 17]));
        $reset = $controller->store($this->request(['action' => 'reset_password', 'user_id' => $id]))->getData(true);
        $controller->store($this->request(['action' => 'delete', 'user_id' => $id]));
        $logs = DB::table('audit_trail')->orderBy('audit_trail_id')->get();
        $this->assertSame(['User account created', 'User account updated', 'User password reset', 'User account deleted'], $logs->pluck('action')->all());
        foreach ($logs as $log) {
            $this->assertSame(1, $log->user_id);
            $this->assertSame($id, json_decode($log->details, true)['target_user_id']);
        }
        $text = $logs->toJson();
        $this->assertStringNotContainsString($created['temporary_password'], $text);
        $this->assertStringNotContainsString($reset['temporary_password'], $text);
        $this->assertStringNotContainsString('Updated', $logs[1]->details);
        $this->assertSame(17, json_decode($logs[1]->details, true)['access_changes']['status_id']['after']);
        $this->assertFalse(DB::table('user')->where('user_id', $id)->exists());
    }

    public function test_permission_logs_use_effective_filtered_pages(): void
    {
        $controller = app(UsersController::class);
        foreach ([['action' => 'update_role_permissions', 'user_type_id' => 3], ['action' => 'update_user_permissions', 'user_id' => 2]] as $data) {
            $controller->store($this->request($data + ['disabled_pages' => ['assets', 'invalid-page', 'assets']]));
        }
        foreach (DB::table('audit_trail')->get() as $log) {
            $this->assertSame(['assets'], json_decode($log->details, true)['disabled_pages_after']);
        }
        $this->assertSame(2, DB::table('audit_trail')->count());
    }

    public function test_settings_and_profile_and_password_changes_are_audited(): void
    {
        $controller = app(SettingsController::class);
        $data = ['action' => 'update_system_settings', 'settings' => ['physical_count_frequency' => 'Semi-Annual', 'api_key' => 'do-not-log']];
        $controller->store($this->request($data));
        $controller->store($this->request($data));
        $this->assertSame(1, DB::table('audit_trail')->count());
        $controller->store($this->request(['action' => 'update_profile', 'first_name' => 'Private', 'last_name' => 'Name', 'username' => 'changed'], 2));
        $controller->store($this->request(['action' => 'change_password', 'current_password' => 'old-secret', 'new_password' => 'new-secret'], 2));
        $logs = DB::table('audit_trail')->get();
        $this->assertSame(['System settings updated', 'Profile updated', 'Password changed'], $logs->pluck('action')->all());
        $this->assertSame(2, $logs[2]->user_id);
        foreach (['old-secret', 'new-secret', 'do-not-log', 'Private', '$2y$'] as $secret) $this->assertStringNotContainsString($secret, $logs->toJson());
    }

    public function test_denied_and_invalid_changes_do_not_write_success_logs(): void
    {
        $response = app(SettingsController::class)->store($this->request(['action' => 'update_system_settings'], 2));
        $this->assertSame(403, $response->getStatusCode());
        $response = app(SettingsController::class)->store($this->request(['action' => 'change_password', 'current_password' => 'wrong', 'new_password' => 'secret'], 2));
        $this->assertSame(401, $response->getStatusCode());
        $response = app(UsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => 1], 2));
        $this->assertSame(403, $response->getStatusCode());
        $this->assertSame(0, DB::table('audit_trail')->count());
    }

    public function test_audit_failure_rolls_back_account_change(): void
    {
        DB::statement('DROP TABLE audit_trail');
        try {
            AccountAudit::update(2, 1, 'User account updated', ['status_id' => 17]);
            $this->fail('Missing audit storage must fail the change.');
        } catch (\Illuminate\Database\QueryException) {
            $this->assertSame(16, DB::table('user')->where('user_id', 2)->value('status_id'));
        }
    }

    public function test_deactivation_and_reactivation_preserve_account_and_are_audited(): void
    {
        $controller = app(UsersController::class);
        $controller->store($this->request(['action' => 'set_status', 'user_id' => 2, 'status_id' => 17]));
        $this->assertDatabaseHas('user', ['user_id' => 2, 'status_id' => 17]);
        $controller->store($this->request(['action' => 'set_status', 'user_id' => 2, 'status_id' => 16]));
        $this->assertDatabaseHas('user', ['user_id' => 2, 'status_id' => 16]);
        $this->assertSame(['User account deactivated', 'User account reactivated'], DB::table('audit_trail')->pluck('action')->all());
    }

    public function test_own_account_last_admin_and_active_responsibilities_are_protected(): void
    {
        foreach ([[1, 1], [1, 99]] as [$target, $actor]) {
            try { AccountAudit::update($target, $actor, 'User account updated', ['status_id' => 17]); $this->fail('Should reject administrator removal'); }
            catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(409, $e->getStatusCode()); }
        }
        DB::statement('CREATE TABLE accountability_document (accountability_document_id INTEGER, issued_to_user_id INTEGER)');
        DB::statement('CREATE TABLE issuance (accountability_document_id INTEGER, status_id INTEGER)');
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 2]);
        DB::table('issuance')->insert(['accountability_document_id' => 1, 'status_id' => 2]);
        foreach ([['status_id' => 17], ['user_type_id' => 1]] as $change) {
            try { AccountAudit::update(2, 1, 'User account updated', $change); $this->fail('Should preserve active responsibilities'); }
            catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(409, $e->getStatusCode()); }
        }
        $this->assertDatabaseHas('user', ['user_id' => 2, 'status_id' => 16, 'user_type_id' => 3]);
        $this->assertDatabaseCount('audit_trail', 0);
    }

    public function test_configured_password_minimum_is_enforced_for_changes_and_resets(): void
    {
        $settings = app(SettingsController::class);
        $settings->store($this->request(['action' => 'update_system_settings', 'settings' => ['minimum_password_length' => 18]]));
        try { $settings->store($this->request(['action' => 'change_password', 'current_password' => 'old-secret', 'new_password' => 'too-short'], 2)); $this->fail('Short password should fail'); }
        catch (\Illuminate\Validation\ValidationException $e) { $this->assertArrayHasKey('new_password', $e->errors()); }
        $response = app(UsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => 2]))->getData(true);
        $this->assertGreaterThanOrEqual(18, strlen($response['temporary_password']));
        $this->assertNotSame('password123', $response['temporary_password']);
        $this->assertStringNotContainsString($response['temporary_password'], DB::table('audit_trail')->get()->toJson());
    }

    public function test_unimplemented_switch_cannot_be_enabled_through_api(): void
    {
        try { app(SettingsController::class)->store($this->request(['action' => 'update_system_settings', 'settings' => ['enable_2fa' => true]])); $this->fail('Unsupported toggle must be rejected'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(422, $e->getStatusCode()); }
        $this->assertDatabaseCount('audit_trail', 0);
    }

    public function test_audit_filters_and_pagination_query_all_matching_records(): void
    {
        for ($i = 1; $i <= 26; $i++) DB::table('audit_trail')->insert(['user_id' => 1, 'action' => 'Account changed', 'timestamp' => '2026-09-20 12:00:00', 'details' => null]);
        DB::table('audit_trail')->insert(['user_id' => 2, 'action' => 'Return completed', 'timestamp' => '2026-09-21 12:00:00']);
        $service = app(\App\Services\AuditTrailQuery::class);
        $page = $service->search(Request::create('/', 'GET', ['search' => 'admin', 'from' => '2026-09-20', 'to' => '2026-09-20', 'per_page' => 10, 'page' => 3]));
        $this->assertSame(26, $page->total()); $this->assertCount(6, $page->items());
        $this->assertSame(1, $service->search(Request::create('/', 'GET', ['action' => 'Return']))->total());
        $denied = $this->request([], 2); $denied->query->set('mode', 'audit');
        $this->assertSame(403, app(UsersController::class)->index($denied)->getStatusCode());
    }

    public function test_audit_date_filters_use_complete_philippine_days(): void
    {
        foreach (['2026-11-30 15:59:59', '2026-11-30 16:00:00', '2026-12-01 15:59:59', '2026-12-01 16:00:00'] as $timestamp) {
            DB::table('audit_trail')->insert(['user_id' => 1, 'action' => 'Boundary event', 'timestamp' => $timestamp]);
        }
        $page = app(\App\Services\AuditTrailQuery::class)->search(Request::create('/', 'GET', ['from' => '2026-12-01', 'to' => '2026-12-01']));
        $this->assertSame(2, $page->total());
        $this->assertSame(['2026-12-01 15:59:59', '2026-11-30 16:00:00'], array_column($page->items(), 'timestamp'));
    }

    public function test_audit_response_includes_current_role_names_for_readable_changes(): void
    {
        DB::table('audit_trail')->insert(['user_id' => 1, 'action' => 'User account updated', 'timestamp' => '2026-12-01 08:00:00', 'details' => json_encode(['access_changes' => ['user_type_id' => ['before' => 3, 'after' => 7]]])]);
        $request = $this->request([]);
        $request->query->set('mode', 'audit');
        $response = app(UsersController::class)->index($request)->getData(true);
        $this->assertSame('End User', $response['role_labels'][3]);
        $this->assertSame('Inspector', $response['role_labels'][7]);
        $this->assertSame(1, $response['total']);
        $this->assertSame(1, DB::table('audit_trail')->count());
    }
}
