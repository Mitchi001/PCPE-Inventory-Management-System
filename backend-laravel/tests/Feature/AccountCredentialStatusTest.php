<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\DataManagementController;
use App\Http\Controllers\Api\EndUsersController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\UsersController;
use App\Services\AccountCredentialStatus;
use App\Services\WorkflowAudit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AccountCredentialStatusTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:', 'cache.default' => 'array']);
        DB::purge('sqlite');
        $prerequisites = \Mockery::mock(\App\Services\FundTechnicianPrerequisites::class);
        $prerequisites->shouldReceive('assertTechnicianSchema')->andReturnNull();
        $prerequisites->shouldReceive('requiredRoleId')->andReturnUsing(static fn (string $role): int => (int) DB::table('user_type')->where('role', $role)->value('user_type_id'));
        $this->app->instance(\App\Services\FundTechnicianPrerequisites::class, $prerequisites);
        foreach ([
            'user' => 'user_id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT, password TEXT, first_name TEXT, middle_name TEXT, last_name TEXT, position TEXT, contact_number TEXT, email TEXT, user_type_id INTEGER, status_id INTEGER, office_id INTEGER, department_id INTEGER, profile_image TEXT, technician_specialization TEXT',
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT',
            'status' => 'status_id INTEGER PRIMARY KEY, status_label TEXT',
            'audit_trail' => 'audit_trail_id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, user_id INTEGER, timestamp TEXT, details TEXT',
            'system_settings' => 'setting_key TEXT PRIMARY KEY, setting_value TEXT, updated_at TEXT',
            'user_feature_permission' => 'user_id INTEGER, page TEXT, enabled INTEGER',
            'user_type_feature_permission' => 'user_type_id INTEGER, page TEXT, enabled INTEGER',
        ] as $name => $columns) DB::statement("CREATE TABLE $name ($columns)");
        foreach ([1 => 'Admin', 2 => 'Property Custodian', 3 => 'End User', 6 => 'Technician', 7 => 'Inspector', 8 => 'Head Technician - IT', 9 => 'Head Technician - Non-IT'] as $id => $role) {
            DB::table('user_type')->insert(['user_type_id' => $id, 'role' => $role]);
        }
        DB::table('status')->insert(['status_id' => 16, 'status_label' => 'Active']);
        DB::table('user')->insert([
            ['user_id' => 1, 'username' => 'admin-test', 'user_type_id' => 1, 'status_id' => 16, 'password' => Hash::make('admin-secret')],
            ['user_id' => 2, 'username' => 'enduser-test', 'user_type_id' => 3, 'status_id' => 16, 'password' => Hash::make('old-secret')],
            ['user_id' => 3, 'username' => 'custodian-test', 'user_type_id' => 2, 'status_id' => 16, 'password' => Hash::make('custodian-secret')],
        ]);
    }

    private function request(array $data = [], int $actor = 1): Request
    {
        $request = Request::create('/', 'POST', $data);
        $session = app('session')->driver();
        $user = DB::table('user')->where('user_id', $actor)->first();
        $session->put(['user_id' => $actor, 'user_type_id' => $user->user_type_id, 'user_type' => DB::table('user_type')->where('user_type_id', $user->user_type_id)->value('role')]);
        $request->setLaravelSession($session);
        return $request;
    }

    public function test_temporary_changed_reset_sequence_uses_latest_event_id_without_logging_credentials(): void
    {
        $this->travelTo(now()->startOfSecond());
        $users = app(UsersController::class);
        $reset = $users->store($this->request(['action' => 'reset_password', 'user_id' => 2]))->getData(true);
        $this->assertSame('temporary', $reset['password_status']['state']);
        $this->assertNotNull($reset['password_status']['changed_at']);
        $this->assertStringEndsWith('+00:00', $reset['password_status']['changed_at']);
        $this->assertTrue(Hash::check($reset['temporary_password'], DB::table('user')->where('user_id', 2)->value('password')));
        app(SettingsController::class)->store($this->request(['action' => 'change_password', 'current_password' => $reset['temporary_password'], 'new_password' => 'user-chosen-secret'], 2));
        $status = app(AccountCredentialStatus::class)->forUser(2);
        $this->assertSame('user_set', $status['state']);
        // Same-second events must be ordered by their monotonic audit ID.
        $this->assertSame($reset['password_status']['changed_at'], $status['changed_at']);
        $resetAgain = $users->store($this->request(['action' => 'reset_password', 'user_id' => 2]))->getData(true);
        $this->assertSame('temporary', app(AccountCredentialStatus::class)->forUser(2)['state']);
        $this->assertNotSame($reset['temporary_password'], $resetAgain['temporary_password']);
        $events = DB::table('audit_trail')->orderBy('audit_trail_id')->get();
        $this->assertSame(['User password reset', 'Password changed', 'User password reset'], $events->pluck('action')->all());
        foreach ([$reset['temporary_password'], $resetAgain['temporary_password'], 'user-chosen-secret', '$2y$'] as $secret) $this->assertStringNotContainsString($secret, $events->toJson());
        $this->assertSame('settings.change_password', json_decode($events[1]->details, true)['credential']['source']);
    }

    public function test_same_password_and_wrong_current_password_preserve_hash_and_pending_status(): void
    {
        $reset = app(UsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => 2]))->getData(true);
        $before = DB::table('user')->where('user_id', 2)->value('password');
        try {
            app(SettingsController::class)->store($this->request(['action' => 'change_password', 'current_password' => $reset['temporary_password'], 'new_password' => $reset['temporary_password']], 2));
            $this->fail('Reusing the temporary password must be rejected.');
        } catch (\Illuminate\Validation\ValidationException $error) {
            $this->assertArrayHasKey('new_password', $error->errors());
        }
        $response = app(SettingsController::class)->store($this->request(['action' => 'change_password', 'current_password' => 'wrong-current', 'new_password' => 'different-secret'], 2));
        $this->assertSame(401, $response->getStatusCode());
        $this->assertSame($before, DB::table('user')->where('user_id', 2)->value('password'));
        $this->assertSame('temporary', app(AccountCredentialStatus::class)->forUser(2)['state']);
        $this->assertDatabaseCount('audit_trail', 1);
    }

    public function test_legacy_and_missing_history_are_unknown_and_newer_legacy_event_overrides_marker(): void
    {
        $service = app(AccountCredentialStatus::class);
        $this->assertSame(['state' => 'unknown', 'changed_at' => null], $service->forUser(2));
        WorkflowAudit::record('User account created', 1, ['target_user_id' => 2]);
        DB::table('audit_trail')->insert(['action' => 'User password reset', 'user_id' => 1, 'details' => '{invalid JSON']);
        $this->assertSame('unknown', $service->forUser(2)['state']);
        WorkflowAudit::record('User password reset', 1, ['target_user_id' => 2, ...AccountCredentialStatus::event('temporary', 'users.reset_password')]);
        WorkflowAudit::record('Profile updated', 2, ['target_user_id' => 2, 'changed_fields' => ['first_name']]);
        $this->assertSame('temporary', $service->forUser(2)['state']);
        WorkflowAudit::record('Password changed', 2, ['target_user_id' => 2, 'changed_fields' => ['password']]);
        $this->assertSame(['state' => 'unknown', 'changed_at' => null], $service->forUser(2));
        WorkflowAudit::record('Password changed', 2, ['target_user_id' => 2, 'changed_fields' => 'password', 'credential' => 'malformed']);
        $this->assertSame(['state' => 'unknown', 'changed_at' => null], $service->forUser(2));
        WorkflowAudit::record('User password reset', 1, ['target_user_id' => 2, ...AccountCredentialStatus::event('temporary', 'users.reset_password')]);
        WorkflowAudit::record('Account updated', 1, ['target_user_id' => 2, 'changed_fields' => 'password']);
        $this->assertSame(['state' => 'unknown', 'changed_at' => null], $service->forUser(2));
        DB::table('audit_trail')->insert(['action' => 'User password reset', 'user_id' => 1, 'details' => '"scalar historical value"']);
        $this->assertSame(['state' => 'unknown', 'changed_at' => null], $service->forUser(2));
        DB::statement('DROP TABLE audit_trail');
        $this->assertSame(['state' => 'unknown', 'changed_at' => null], $service->forUser(2));
    }

    public function test_all_three_web_creation_paths_record_temporary_status_atomically(): void
    {
        $created = app(UsersController::class)->store($this->request(['action' => 'create', 'first_name' => 'Admin', 'last_name' => 'Created', 'username' => 'admin-created', 'user_type_id' => 3]))->getData(true);
        $endUser = app(EndUsersController::class)->store($this->request(['action' => 'create', 'first_name' => 'End', 'last_name' => 'Created', 'username' => 'end-created', 'email' => 'test@example.invalid']))->getData(true);
        $technician = app(DataManagementController::class)->store($this->request(['action' => 'add', 'type' => 'technician', 'name' => 'Practice Technician', 'technician_specialization' => 'it']));
        $this->assertSame(200, $technician->getStatusCode());
        $technicianId = (int) DB::table('user')->where('position', 'Technician')->value('user_id');
        $states = app(AccountCredentialStatus::class)->forUsers([$created['user_id'], $endUser['user_id'], $technicianId]);
        $this->assertSame(['temporary', 'temporary', 'temporary'], array_column(array_values($states), 'state'));
        $events = DB::table('audit_trail')->orderBy('audit_trail_id')->get();
        $this->assertSame(['users.create', 'end_users.create', 'data_management.technician.create'], $events->map(fn ($row) => json_decode($row->details, true)['credential']['source'])->all());
        foreach ([$created['temporary_password'], $endUser['temporary_password'], 'technician123', '$2y$'] as $secret) $this->assertStringNotContainsString($secret, $events->toJson());
        $reset = app(EndUsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => $endUser['user_id']]))->getData(true);
        $this->assertSame('temporary', $reset['password_status']['state']);
        $this->assertTrue(Hash::check($reset['temporary_password'], DB::table('user')->where('user_id', $endUser['user_id'])->value('password')));
    }

    public function test_authorized_lists_get_fresh_status_and_public_directory_does_not_disclose_it(): void
    {
        $reset = app(UsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => 2]))->getData(true);
        $first = app(UsersController::class)->index($this->request())->getData(true);
        $this->assertSame('temporary', collect($first['users'])->firstWhere('user_id', 2)['password_status']['state']);
        app(SettingsController::class)->store($this->request(['action' => 'change_password', 'current_password' => $reset['temporary_password'], 'new_password' => 'chosen-password'], 2));
        $cachedRows = app(UsersController::class)->index($this->request())->getData(true);
        $this->assertSame('user_set', collect($cachedRows['users'])->firstWhere('user_id', 2)['password_status']['state']);
        $custodian = app(EndUsersController::class)->index($this->request([], 3))->getData(true);
        $this->assertSame('user_set', $custodian['end_users'][0]['password_status']['state']);
        $directory = app(EndUsersController::class)->index($this->request([], 2))->getData(true);
        $this->assertArrayNotHasKey('password_status', $directory['end_users'][0]);
        $this->assertArrayNotHasKey('password', $directory['end_users'][0]);
        $this->assertSame(403, app(UsersController::class)->index($this->request([], 2))->getStatusCode());
    }

    public function test_audit_failure_rolls_back_resets_self_change_and_every_creation_path(): void
    {
        $before = DB::table('user')->where('user_id', 2)->value('password');
        DB::statement('DROP TABLE audit_trail');
        foreach ([
            fn () => app(UsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => 2])),
            fn () => app(EndUsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => 2])),
            fn () => app(SettingsController::class)->store($this->request(['action' => 'change_password', 'current_password' => 'old-secret', 'new_password' => 'changed-secret'], 2)),
        ] as $operation) {
            try { $operation(); $this->fail('Missing audit storage must fail the credential change.'); }
            catch (\Illuminate\Database\QueryException) { $this->assertSame($before, DB::table('user')->where('user_id', 2)->value('password')); }
        }
        foreach ([
            fn () => app(UsersController::class)->store($this->request(['action' => 'create', 'first_name' => 'Fail', 'last_name' => 'Admin', 'username' => 'fail-admin', 'user_type_id' => 3])),
            fn () => app(EndUsersController::class)->store($this->request(['action' => 'create', 'first_name' => 'Fail', 'last_name' => 'End', 'username' => 'fail-end', 'email' => 'test@example.invalid'])),
        ] as $operation) {
            try { $operation(); $this->fail('Missing audit storage must fail account creation.'); }
            catch (\Illuminate\Database\QueryException) { $this->assertDatabaseCount('user', 3); }
        }
        $response = app(DataManagementController::class)->store($this->request(['action' => 'add', 'type' => 'technician', 'name' => 'Fail Technician', 'technician_specialization' => 'it']));
        $this->assertSame(400, $response->getStatusCode());
        $this->assertDatabaseCount('user', 3);
    }

    public function test_head_technician_reset_rechecks_changed_target_scope_under_the_account_lock(): void
    {
        DB::table('user')->insert([
            ['user_id' => 4, 'username' => 'technician-test', 'user_type_id' => 6, 'status_id' => 16, 'technician_specialization' => 'it', 'password' => Hash::make('technician-original')],
            ['user_id' => 8, 'username' => 'head-it-test', 'user_type_id' => 8, 'status_id' => 16, 'technician_specialization' => 'it', 'password' => Hash::make('head-original')],
        ]);
        $before = DB::table('user')->where('user_id', 4)->value('password');
        $moved = false;
        // Simulate another authorized transaction changing specialization after
        // the initial target read, before this reset obtains its account lock.
        DB::listen(function ($query) use (&$moved): void {
            if (!$moved && str_contains(strtolower($query->sql), 'from "user" as "u"') && in_array(4, $query->bindings, true)) {
                $moved = true;
                DB::table('user')->where('user_id', 4)->update(['technician_specialization' => 'non_it']);
            }
        });
        $response = app(UsersController::class)->store($this->request(['action' => 'reset_password', 'user_id' => 4], 8));
        $this->assertTrue($moved);
        $this->assertSame(403, $response->getStatusCode());
        $this->assertSame($before, DB::table('user')->where('user_id', 4)->value('password'));
        $this->assertDatabaseCount('audit_trail', 0);
    }
}
