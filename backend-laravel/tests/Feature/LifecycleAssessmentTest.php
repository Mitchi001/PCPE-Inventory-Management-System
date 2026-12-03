<?php

namespace Tests\Feature;

use App\Services\LifecycleAssessment;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;
use Tests\TestCase;

class LifecycleAssessmentTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:', 'cache.default' => 'array']);
        DB::purge('sqlite');
        $this->travelTo(now()->setDate(2026, 9, 17)->startOfDay());
        foreach ([
            'asset' => 'asset_id INTEGER PRIMARY KEY, property_number TEXT, date_acquired TEXT, actual_useful_life INTEGER, classification_id INTEGER, condition_rate_id INTEGER, status_id INTEGER, location_id INTEGER',
            'classification' => 'classification_id INTEGER PRIMARY KEY, standard_useful_life_years INTEGER',
            'asset_maintenance_log' => 'maintenance_log_id INTEGER PRIMARY KEY, asset_id INTEGER, maintenance_date TEXT, maintenance_type TEXT, maintenance_status TEXT, repair_cost REAL, fault_type TEXT',
            'issuance' => 'issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER',
            'inventory_physical_verification' => 'verification_id INTEGER PRIMARY KEY, asset_id INTEGER, result TEXT, recorded_at TEXT, observed_condition_rate_id INTEGER, observed_location TEXT',
        ] as $name => $columns) DB::statement("CREATE TABLE $name ($columns)");
        (require database_path('migrations-history/pre-baseline/2026_09_17_000002_create_lifecycle_snapshot_if_missing.php'))->up();
        Schema::rename('asset_lifecycle_snapshot', 'asset_lifecycle_assessment');
        Schema::table('asset_lifecycle_assessment', function (Blueprint $table) {
            $table->dropColumn(['property_number', 'asset_name']);
            foreach (['lifecycle_rule_version' => 0, 'warning_threshold_percent' => 80, 'frequent_repair_threshold' => 3, 'repair_window_months' => 12, 'repair_count_window' => 0, 'repeated_fault_count_window' => 0] as $column => $default) {
                $table->integer($column)->default($default);
            }
            $table->decimal('repair_cost_window', 12, 2)->default(0);
            $table->text('custody_json')->nullable();
        });
        DB::table('classification')->insert(['classification_id' => 1, 'standard_useful_life_years' => 5]);
        DB::table('asset')->insert(['asset_id' => 1, 'property_number' => 'TEST-1', 'date_acquired' => '2026-02-10', 'classification_id' => 1, 'condition_rate_id' => 3, 'status_id' => 1]);
    }

    private function snapshot(): object
    {
        app(LifecycleAssessment::class)->refresh();
        return DB::table('asset_lifecycle_assessment')->first();
    }

    public function test_mobile_movement_and_custody_findings_do_not_increase_physical_risk(): void
    {
        DB::statement('ALTER TABLE asset ADD COLUMN office_id INTEGER');
        DB::statement('CREATE TABLE location (location_id INTEGER PRIMARY KEY, location_name TEXT)');
        DB::table('location')->insert(['location_id' => 1, 'location_name' => 'Room A']);
        (require database_path('migrations-history/pre-baseline/2026_09_28_000001_add_asset_custody_verification.php'))->up();
        DB::table('asset')->update(['location_assignment_type' => 'mobile', 'office_id' => 1, 'location_id' => 1, 'condition_rate_id' => 2]);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'found', 'recorded_at' => '2026-09-17', 'observed_location' => 'Room B', 'observed_condition_rate_id' => 4, 'custody_json' => json_encode(['observed_office_id' => 2])]);
        $mobile = $this->snapshot();
        $this->assertSame('normal', $mobile->risk_level);
        $this->assertSame(0, $mobile->location_mismatch_flag);
        $this->assertSame(1, $mobile->condition_mismatch_flag);
        $this->assertTrue(json_decode($mobile->custody_json, true)['office_mismatch']);
        $this->assertStringContainsString('office custody', $mobile->recommendation);
        DB::table('asset')->update(['location_assignment_type' => 'fixed']);
        $fixed = $this->snapshot();
        $this->assertSame(1, $fixed->location_mismatch_flag);
        $this->assertSame('normal', $fixed->risk_level);
        $this->assertSame($mobile->risk_score, $fixed->risk_score);
        DB::statement('ALTER TABLE asset ADD COLUMN article_id INTEGER');
        DB::statement('ALTER TABLE asset ADD COLUMN asset_value REAL');
        DB::statement('ALTER TABLE classification ADD COLUMN classification_name TEXT');
        DB::statement('CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)');
        DB::statement('CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT)');
        $row = (new \ReflectionMethod(\App\Http\Controllers\Api\AlertsController::class, 'getRiskAssets'))->invoke(app(\App\Http\Controllers\Api\AlertsController::class))[0];
        $this->assertSame('normal', $row['risk_level']);
        $this->assertTrue($row['accountability_review_required']);
        $this->assertSame('Room B', $row['custody']['last_observed_location']);
        DB::table('asset')->update(['location_assignment_type' => null]);
        $this->assertSame(0, $this->snapshot()->location_mismatch_flag);
    }

    public function test_documented_movement_applies_only_to_verified_custody_and_current_assignment(): void
    {
        DB::statement('ALTER TABLE asset ADD COLUMN office_id INTEGER');
        DB::statement('CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)');
        DB::statement('ALTER TABLE issuance ADD COLUMN accountability_document_id INTEGER');
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 10]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2, 'accountability_document_id' => 1]);
        (require database_path('migrations-history/pre-baseline/2026_09_28_000001_add_asset_custody_verification.php'))->up();
        DB::table('asset')->update(['office_id' => 1, 'status_id' => 2, 'condition_rate_id' => 2]);
        $custody = ['observed_office_id' => 2, 'observed_holder_user_id' => 20, 'expected_office_id' => 1, 'expected_holder_ids' => [10], 'authorization_status' => 'documented', 'authorization_reference' => 'BORROW-1'];
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'found', 'recorded_at' => '2026-09-17', 'observed_location' => 'Room B', 'custody_json' => json_encode($custody)]);
        $facts = app(LifecycleAssessment::class)->assess(DB::table('asset')->first());
        $this->assertFalse($facts['accountability_review_required']);
        $this->assertSame('authorized_movement', $facts['custody']['custody_status']);
        $this->assertSame(1, DB::table('asset')->value('office_id'));
        DB::table('accountability_document')->update(['issued_to_user_id' => 30]);
        $facts = app(LifecycleAssessment::class)->assess(DB::table('asset')->first());
        $this->assertTrue($facts['accountability_review_required']);
        $this->assertTrue($facts['custody']['holder_mismatch']);
        $this->assertSame('normal', $facts['risk_level']);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 2, 'asset_id' => 1, 'result' => 'recheck', 'recorded_at' => '2026-09-17']);
        $facts = app(LifecycleAssessment::class)->assess(DB::table('asset')->first());
        $this->assertFalse($facts['custody']['holder_mismatch']);
        $this->assertSame('not_recorded', $facts['custody']['custody_status']);
    }

    public function test_missing_and_overdue_verification_are_distinct_and_do_not_escalate_risk(): void
    {
        DB::table('asset')->update(['date_acquired' => '2022-09-17', 'condition_rate_id' => 2]);
        $facts = app(LifecycleAssessment::class)->assess(DB::table('asset')->first());
        $this->assertTrue($facts['physical_count_overdue']);
        $this->assertFalse($facts['confirmed_missing']);
        $this->assertSame(0, $facts['missing_in_physical_count']);
        $this->assertSame('near_eol', $facts['risk_level']);
        $this->assertTrue($facts['accountability_review_required']);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'not_found', 'recorded_at' => '2026-09-17']);
        $facts = app(LifecycleAssessment::class)->assess(DB::table('asset')->first());
        $this->assertTrue($facts['confirmed_missing']);
        $this->assertFalse($facts['physical_count_overdue']);
        $this->assertSame('near_eol', $facts['risk_level']);
        $this->assertStringContainsString('committee-confirmed absence', $facts['recommendation']);
    }

    public function test_invalid_records_are_provisional_and_become_assessed_after_correction(): void
    {
        DB::table('asset')->update(['date_acquired' => '2026-02-30', 'condition_rate_id' => null]);
        $asset = DB::table('asset')->first();
        $facts = app(LifecycleAssessment::class)->assess($asset);
        $this->assertSame('needs_validation', $facts['assessment_status']);
        $this->assertFalse($facts['age_known']);
        $this->assertFalse($facts['condition_known']);
        $this->assertStringContainsString('Validate incomplete', $facts['recommendation']);
        $this->assertStringContainsString('Recorded condition requires validation', $this->snapshot()->triggered_rules_json);
        DB::table('asset')->update(['date_acquired' => '2026-02-10', 'condition_rate_id' => 2]);
        $facts = app(LifecycleAssessment::class)->assess(DB::table('asset')->first());
        $this->assertSame('assessed', $facts['assessment_status']);
        $this->assertSame('Good', $facts['recorded_condition']);
    }

    public function test_alerts_api_projects_unknown_age_and_separate_verification_facts(): void
    {
        foreach (['article_id INTEGER', 'office_id INTEGER', 'asset_value REAL'] as $column) DB::statement('ALTER TABLE asset ADD COLUMN '.$column);
        DB::statement('ALTER TABLE classification ADD COLUMN classification_name TEXT');
        DB::statement('CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)');
        DB::statement('CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT)');
        DB::table('asset')->update(['date_acquired' => null, 'condition_rate_id' => null]);
        $this->snapshot();
        $controller = app(\App\Http\Controllers\Api\AlertsController::class);
        $method = new \ReflectionMethod($controller, 'getRiskAssets');
        $row = $method->invoke($controller)[0];
        $this->assertNull($row['life_percent']);
        $this->assertNull($row['age_years']);
        $this->assertSame('needs_validation', $row['assessment_status']);
        $this->assertSame('Unknown', $row['recorded_condition']);
        DB::table('asset')->update(['date_acquired' => '2020-01-01', 'condition_rate_id' => 2]);
        $this->snapshot();
        $row = $method->invoke($controller)[0];
        $this->assertFalse($row['confirmed_missing']);
        $this->assertTrue($row['physical_count_overdue']);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'recorded_at' => '2026-09-17', 'result' => 'not_found']);
        $this->snapshot();
        $row = $method->invoke($controller)[0];
        $this->assertTrue($row['confirmed_missing']);
        $this->assertFalse($row['physical_count_overdue']);
    }

    private function repair(int $id, string $date = '2026-09-01', string $status = 'resolved', string $type = 'Repair'): void
    {
        DB::table('asset_maintenance_log')->insert(['maintenance_log_id' => $id, 'asset_id' => 1, 'maintenance_date' => $date, 'maintenance_status' => $status, 'maintenance_type' => $type, 'repair_cost' => 100, 'fault_type' => 'power']);
    }

    public function test_new_assets_get_elapsed_life_and_unchanged_refresh_preserves_timestamp_and_cache(): void
    {
        $row = $this->snapshot();
        $this->assertSame(12, $row->life_percent);
        $this->assertSame('normal', $row->risk_level);
        $this->assertSame(0, $row->maintenance_overdue_flag);
        $version = Cache::get('cache_version:alerts');
        $this->travel(1)->minutes();
        $result = app(LifecycleAssessment::class)->refresh();
        $this->assertSame(0, $result['changed']);
        $this->assertSame($version, Cache::get('cache_version:alerts'));
        $this->assertSame($row->updated_at, DB::table('asset_lifecycle_assessment')->value('updated_at'));
    }

    public function test_three_completed_repairs_escalate_and_other_requests_do_not_count(): void
    {
        $this->repair(1); $this->repair(2);
        $this->repair(3, status: 'requested');
        $this->repair(4, type: 'Return Request');
        $this->repair(5, date: '2024-09-01');
        $this->repair(6, date: '2027-09-01');
        $this->assertSame('normal', $this->snapshot()->risk_level);
        DB::table('asset_maintenance_log')->where('maintenance_log_id', 3)->update(['maintenance_status' => 'resolved']);
        $row = $this->snapshot();
        $this->assertSame(3, $row->maintenance_count_12m);
        $this->assertSame('near_eol', $row->risk_level);
        $this->assertEquals(300, $row->repair_cost_12m);
        $this->assertStringContainsString('Frequent repairs', $row->triggered_rules_json);
        DB::table('asset_maintenance_log')->delete();
        $this->assertSame('normal', $this->snapshot()->risk_level);
    }

    public function test_dates_useful_life_condition_and_issuance_changes_are_recomputed(): void
    {
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'found', 'recorded_at' => '2026-09-17']);
        DB::table('asset')->update(['date_acquired' => '2022-09-17', 'condition_rate_id' => 2]);
        $this->assertSame('near_eol', $this->snapshot()->risk_level);
        DB::table('asset')->update(['date_acquired' => '2021-09-17']);
        $this->assertSame('critical_condition', $this->snapshot()->risk_level);
        DB::table('asset')->update(['date_acquired' => '2020-09-17']);
        $this->assertSame('replacement_due', $this->snapshot()->risk_level);
        DB::table('asset')->update(['date_acquired' => '2026-02-10', 'actual_useful_life' => 10, 'condition_rate_id' => 4]);
        $this->assertSame(6, $this->snapshot()->life_percent);
        $this->assertSame('near_eol', $this->snapshot()->risk_level);
        DB::table('asset')->update(['condition_rate_id' => 2, 'status_id' => 2]);
        $this->assertSame(1, $this->snapshot()->status_inconsistent_flag);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        $this->assertSame('normal', $this->snapshot()->risk_level);
    }

    public function test_maintenance_hold_allows_accountability_but_duplicate_issuances_remain_invalid(): void
    {
        DB::table('asset')->update(['status_id' => 4, 'condition_rate_id' => 5]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2]);
        $this->assertSame(0, $this->snapshot()->status_inconsistent_flag);
        DB::table('issuance')->insert(['issuance_id' => 2, 'asset_id' => 1, 'status_id' => 2]);
        $this->assertSame(1, $this->snapshot()->status_inconsistent_flag);
        DB::table('issuance')->where('issuance_id', 2)->delete();
        DB::table('asset')->update(['status_id' => 1]);
        $this->assertSame(1, $this->snapshot()->status_inconsistent_flag);
    }

    public function test_verification_changes_replace_old_flags_and_retired_assets_leave_monitoring(): void
    {
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'not_found', 'recorded_at' => '2026-09-16']);
        $this->assertSame(1, $this->snapshot()->missing_in_physical_count);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 2, 'asset_id' => 1, 'result' => 'found', 'recorded_at' => '2026-09-17', 'observed_condition_rate_id' => 3]);
        $this->assertSame(0, $this->snapshot()->missing_in_physical_count);
        DB::table('asset')->update(['status_id' => 5]);
        app(LifecycleAssessment::class)->refresh();
        $this->assertSame(0, DB::table('asset_lifecycle_assessment')->count());
    }

    public function test_command_refreshes_canonical_table_and_day_rollover(): void
    {
        $this->artisan('lifecycle:refresh')->assertSuccessful();
        $this->assertSame(12, DB::table('asset_lifecycle_assessment')->value('life_percent'));
        $this->travel(1)->years();
        $this->artisan('lifecycle:refresh')->assertSuccessful();
        $this->assertGreaterThan(12, DB::table('asset_lifecycle_assessment')->value('life_percent'));
    }

    public function test_downtime_cleanup_preserves_assessments_and_refresh(): void
    {
        DB::statement('ALTER TABLE asset_lifecycle_assessment ADD COLUMN downtime_score INTEGER');
        DB::statement('ALTER TABLE asset_lifecycle_assessment ADD COLUMN downtime_hours_12m DECIMAL(10,2)');
        app(LifecycleAssessment::class)->refresh();
        DB::table('asset_lifecycle_assessment')->update(['downtime_score' => 25, 'downtime_hours_12m' => 4.5]);
        // Exercise the immutable historical cleanup under its original table name.
        Schema::rename('asset_lifecycle_assessment', 'replacement_rule_latest');
        $before = (array) DB::table('replacement_rule_latest')->first();
        $this->assertArrayHasKey('downtime_score', $before);
        $this->assertArrayHasKey('downtime_hours_12m', $before);

        (require database_path('migrations/2026_10_09_000001_remove_unused_lifecycle_downtime_columns.php'))->up();

        unset($before['downtime_score'], $before['downtime_hours_12m']);
        $this->assertSame($before, (array) DB::table('replacement_rule_latest')->first());
        Schema::rename('replacement_rule_latest', 'asset_lifecycle_assessment');
        $this->artisan('lifecycle:refresh')->assertSuccessful();
        $this->assertSame(12, DB::table('asset_lifecycle_assessment')->value('life_percent'));
        $this->travel(1)->years();
        $this->artisan('lifecycle:refresh')->assertSuccessful();
        $this->assertGreaterThan(12, DB::table('asset_lifecycle_assessment')->value('life_percent'));
    }

    public function test_successful_mutations_refresh_but_rejected_requests_do_not(): void
    {
        $middleware = app(\App\Http\Middleware\RefreshLifecycleAssessment::class);
        $request = \Illuminate\Http\Request::create('/api/assets', 'POST');
        $middleware->handle($request, fn () => response()->json([], 403));
        $this->assertSame(0, DB::table('asset_lifecycle_assessment')->count());
        $middleware->handle($request, fn () => response()->json([], 201));
        $this->assertSame(1, DB::table('asset_lifecycle_assessment')->count());
    }
    private function notifications(): void
    {
        DB::statement('CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER)');
        DB::statement('CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)');
        DB::statement('CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)');
        DB::statement('ALTER TABLE issuance ADD COLUMN accountability_document_id INTEGER');
        DB::table('user_type')->insert([
            ['user_type_id' => 1, 'role' => 'Admin'], ['user_type_id' => 2, 'role' => 'Property Custodian'], ['user_type_id' => 3, 'role' => 'End User'],
        ]);
        DB::table('user')->insert([
            ['user_id' => 1, 'user_type_id' => 2, 'status_id' => 16],
            ['user_id' => 2, 'user_type_id' => 3, 'status_id' => 16],
            ['user_id' => 3, 'user_type_id' => 3, 'status_id' => 16],
            ['user_id' => 4, 'user_type_id' => 1, 'status_id' => 16],
        ]);
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 2]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'status_id' => 2, 'accountability_document_id' => 1]);
        DB::table('asset')->update(['status_id' => 2, 'condition_rate_id' => 4]);
        (require database_path('migrations-history/pre-baseline/2026_09_17_000003_create_lifecycle_notifications.php'))->up();
    }

    public function test_notices_reach_custodian_and_current_owner_without_duplicates_or_daily_counter_noise(): void
    {
        $this->notifications();
        $this->snapshot();
        $this->assertSame([1, 2], DB::table('lifecycle_notification')->orderBy('user_id')->pluck('user_id')->all());
        $this->assertDatabaseHas('lifecycle_notification', ['user_id' => 2, 'revision' => 1, 'active' => true]);
        $this->assertStringContainsString('Poor condition', DB::table('lifecycle_notification')->value('message'));
        $original = DB::table('lifecycle_notification')->orderBy('user_id')->get()->toJson();
        $this->travel(7)->days();
        $this->snapshot();
        $this->assertSame($original, DB::table('lifecycle_notification')->orderBy('user_id')->get()->toJson());
    }

    public function test_changed_findings_resolution_and_recurrence_update_notice_identity(): void
    {
        $this->notifications();
        $this->snapshot();
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'not_found', 'recorded_at' => '2026-09-17']);
        $this->snapshot();
        $this->assertDatabaseHas('lifecycle_notification', ['user_id' => 2, 'revision' => 2]);
        DB::table('asset')->update(['condition_rate_id' => 2]);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 2, 'asset_id' => 1, 'result' => 'found', 'recorded_at' => '2026-09-17']);
        $this->snapshot();
        $this->assertSame(0, DB::table('lifecycle_notification')->where('active', true)->count());
        DB::table('asset')->update(['condition_rate_id' => 4]);
        $this->snapshot();
        $this->assertDatabaseHas('lifecycle_notification', ['user_id' => 2, 'revision' => 3, 'active' => true]);
        $this->assertDatabaseCount('lifecycle_notification', 2);
    }

    public function test_transfers_account_disabling_and_retirement_remove_old_recipient_access(): void
    {
        $this->notifications();
        $this->snapshot();
        DB::table('accountability_document')->update(['issued_to_user_id' => 3]);
        $result = app(LifecycleAssessment::class)->refresh();
        $this->assertSame(1, $result['changed']);
        $this->assertDatabaseHas('lifecycle_notification', ['user_id' => 2, 'active' => false]);
        $this->assertDatabaseHas('lifecycle_notification', ['user_id' => 3, 'active' => true]);
        DB::table('user')->where('user_id', 3)->update(['status_id' => 17]);
        $this->snapshot();
        $this->assertDatabaseHas('lifecycle_notification', ['user_id' => 3, 'active' => false]);
        DB::table('asset')->update(['status_id' => 7]);
        app(LifecycleAssessment::class)->refresh();
        $this->assertSame(0, DB::table('lifecycle_notification')->where('active', true)->count());
    }

    public function test_notification_endpoint_is_private_and_rejects_unrelated_roles(): void
    {
        $this->notifications();
        $this->getJson('/api/lifecycle-notifications')->assertUnauthorized();
        $this->withSession(['user_id' => 4, 'user_type_id' => 1])->getJson('/api/lifecycle-notifications')->assertForbidden();
        $this->assertDatabaseCount('lifecycle_notification', 0);
        $this->withSession(['user_id' => 2, 'user_type_id' => 3])->getJson('/api/lifecycle-notifications?user_id=1')->assertOk()
            ->assertJsonCount(1, 'notifications')->assertJsonPath('notifications.0.target.type', 'endUserAssets');
        $this->withSession(['user_id' => 3, 'user_type_id' => 3])->getJson('/api/lifecycle-notifications?user_id=2')->assertOk()->assertJsonCount(0, 'notifications');
        $this->withSession(['user_id' => 1, 'user_type_id' => 2])->getJson('/api/lifecycle-notifications')->assertOk()->assertJsonPath('notifications.0.target.page', 'alerts');
        DB::table('accountability_document')->update(['issued_to_user_id' => 3]);
        $this->withSession(['user_id' => 2, 'user_type_id' => 3])->getJson('/api/lifecycle-notifications')->assertJsonCount(0, 'notifications');
    }

    public function test_daily_refresh_emits_threshold_notice_and_reference_data_edits_refresh(): void
    {
        $this->notifications();
        DB::table('asset')->update(['condition_rate_id' => 2, 'date_acquired' => '2022-09-20']);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'found', 'recorded_at' => '2026-09-17']);
        // Safely below the rounded 80 percent boundary, then cross it without editing records.
        $this->travel(-15)->days();
        $this->snapshot();
        $this->assertDatabaseCount('lifecycle_notification', 0);
        $this->travel(30)->days();
        $this->artisan('lifecycle:refresh')->assertSuccessful();
        $this->assertDatabaseHas('lifecycle_notification', ['user_id' => 2, 'risk_level' => 'near_eol']);
        DB::table('classification')->update(['standard_useful_life_years' => 10]);
        $middleware = app(\App\Http\Middleware\RefreshLifecycleAssessment::class);
        $middleware->handle(\Illuminate\Http\Request::create('/api/data-management', 'POST'), fn () => response()->json([], 200));
        $this->assertSame('normal', DB::table('asset_lifecycle_assessment')->value('risk_level'));
        $this->assertSame(0, DB::table('lifecycle_notification')->where('active', true)->count());
    }

    public function test_findings_that_do_not_escalate_risk_still_notify_and_normal_assets_do_not(): void
    {
        $this->notifications();
        DB::table('asset')->update(['condition_rate_id' => 2]);
        $this->snapshot();
        $this->assertDatabaseCount('lifecycle_notification', 0);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'not_found', 'recorded_at' => '2026-09-17']);
        $this->assertSame('normal', $this->snapshot()->risk_level);
        $this->assertDatabaseCount('lifecycle_notification', 2);
        $this->assertStringContainsString('Not found during committee physical verification', DB::table('lifecycle_notification')->value('message'));
    }

    public function test_notification_failure_rolls_back_its_asset_assessment_and_retries_cleanly(): void
    {
        $this->notifications();
        DB::statement("CREATE TRIGGER reject_notice BEFORE INSERT ON lifecycle_notification WHEN NEW.user_id = 2 BEGIN SELECT RAISE(ABORT, 'test delivery failure'); END");
        try {
            app(LifecycleAssessment::class)->refresh();
            $this->fail('Expected notification persistence to fail.');
        } catch (\Illuminate\Database\QueryException $error) {
            $this->assertStringContainsString('test delivery failure', $error->getMessage());
        }
        $this->assertDatabaseCount('asset_lifecycle_assessment', 0);
        $this->assertDatabaseCount('lifecycle_notification', 0);
        DB::statement('DROP TRIGGER reject_notice');
        $this->snapshot();
        $this->assertDatabaseCount('asset_lifecycle_assessment', 1);
        $this->assertDatabaseCount('lifecycle_notification', 2);
    }

    public function test_disabled_custodian_feature_and_deleted_assets_do_not_expose_notices(): void
    {
        $this->notifications();
        $this->snapshot();
        DB::statement('CREATE TABLE user_feature_permission (user_id INTEGER, page TEXT, enabled INTEGER)');
        DB::table('user_feature_permission')->insert(['user_id' => 1, 'page' => 'alerts', 'enabled' => 0]);
        $this->withSession(['user_id' => 1, 'user_type_id' => 2])->getJson('/api/lifecycle-notifications')->assertForbidden();
        DB::table('asset')->delete();
        $this->withSession(['user_id' => 2, 'user_type_id' => 3])->getJson('/api/lifecycle-notifications')->assertOk()->assertJsonCount(0, 'notifications');
        $this->assertSame(0, DB::table('lifecycle_notification')->where('active', true)->count());
    }

    public function test_smaller_assessment_keeps_results_and_reads_current_asset_names_without_refreshing(): void
    {
        foreach (['article_id INTEGER', 'office_id INTEGER', 'asset_value REAL'] as $column) DB::statement('ALTER TABLE asset ADD COLUMN '.$column);
        DB::statement('ALTER TABLE classification ADD COLUMN classification_name TEXT');
        DB::statement('CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)');
        DB::statement('CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT)');
        DB::table('article')->insert(['article_id' => 1, 'article_name' => 'Laptop']);
        DB::table('asset')->update(['article_id' => 1]);
        $expected = app(LifecycleAssessment::class)->assess(DB::table('asset')->first());
        $stored = (array) $this->snapshot();
        $this->assertArrayNotHasKey('property_number', $stored);
        $this->assertArrayNotHasKey('asset_name', $stored);
        foreach ($stored as $key => $value) if ($key !== 'updated_at') $this->assertEquals($expected[$key], $value, $key);
        $controller = app(\App\Http\Controllers\Api\AlertsController::class);
        $method = new \ReflectionMethod($controller, 'getRiskAssets');
        $before = $method->invoke($controller)[0];
        $this->assertSame('TEST-1', $before['property_number']);
        $this->assertSame('Laptop', $before['asset_name']);
        DB::table('asset')->update(['property_number' => 'UPDATED-PROPERTY']);
        DB::table('article')->update(['article_name' => 'Portable computer']);
        $after = $method->invoke($controller)[0];
        $this->assertSame('UPDATED-PROPERTY', $after['property_number']);
        $this->assertSame('Portable computer', $after['asset_name']);
        $this->assertSame($before['risk_level'], $after['risk_level']);
        $this->assertSame($before['life_percent'], $after['life_percent']);
        $this->assertSame($before['triggered_rules_json'], $after['triggered_rules_json']);
        $this->assertSame($stored, (array) DB::table('asset_lifecycle_assessment')->first());
        DB::table('article')->delete();
        $this->assertSame('Unknown asset', $method->invoke($controller)[0]['asset_name']);
    }

    public function test_notification_message_still_receives_current_property_identity_without_storing_a_copy(): void
    {
        $this->notifications();
        DB::table('asset')->update(['property_number' => 'CURRENT-PROPERTY']);
        $this->snapshot();
        $this->assertStringStartsWith('CURRENT-PROPERTY:', DB::table('lifecycle_notification')->value('message'));
        $this->assertFalse(Schema::hasColumn('asset_lifecycle_assessment', 'property_number'));
        $this->assertFalse(Schema::hasColumn('asset_lifecycle_assessment', 'asset_name'));
        $this->assertSame('near_eol', DB::table('asset_lifecycle_assessment')->value('risk_level'));
    }

}
