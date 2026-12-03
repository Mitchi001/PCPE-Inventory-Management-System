<?php
namespace Tests\Feature;
use App\Services\LifecycleAssessment;
use App\Services\LifecycleRules;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;
class LifecycleRulesTest extends TestCase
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
        DB::table('classification')->insert(['classification_id' => 1, 'standard_useful_life_years' => 5]);
        DB::table('asset')->insert(['asset_id' => 1, 'property_number' => 'TEST-1', 'date_acquired' => '2026-02-10', 'classification_id' => 1, 'condition_rate_id' => 3, 'status_id' => 1]);
        DB::statement('CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER)');
        DB::statement('CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)');
        DB::statement('CREATE TABLE audit_trail (action TEXT, user_id INTEGER, timestamp TEXT, details TEXT)');
        DB::table('user_type')->insert([['user_type_id' => 1, 'role' => 'Admin'], ['user_type_id' => 3, 'role' => 'End User']]);
        DB::table('user')->insert([['user_id' => 1, 'user_type_id' => 1, 'status_id' => 16], ['user_id' => 2, 'user_type_id' => 3, 'status_id' => 16]]);
        (require database_path('migrations-history/pre-baseline/2026_09_17_000003_create_lifecycle_notifications.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_17_000004_create_lifecycle_rule_versions.php'))->up();
        \Illuminate\Support\Facades\Schema::rename('asset_lifecycle_snapshot', 'asset_lifecycle_assessment');
        \Illuminate\Support\Facades\Schema::table('asset_lifecycle_assessment', fn (\Illuminate\Database\Schema\Blueprint $table) => $table->dropColumn(['property_number', 'asset_name']));
        DB::table('asset')->update(['date_acquired' => '2023-03-17', 'condition_rate_id' => 2]);
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'asset_id' => 1, 'result' => 'found', 'recorded_at' => '2026-09-17']);
    }


    private function preview(array $overrides = [])
    {
        return $this->withSession(['user_id' => 1, 'user_type_id' => 1])->postJson('/api/lifecycle-rules', ['action' => 'preview'] + array_replace(LifecycleRules::DEFAULTS, ['warning_threshold_percent' => 60], $overrides));
    }
    private function apply(string $token, array $overrides = [])
    {
        return $this->postJson('/api/lifecycle-rules', array_replace(['action' => 'apply', 'preview_token' => $token, 'reason' => 'Approved university monitoring policy', 'confirmed' => true], $overrides));
    }
    public function test_preview_is_read_only_and_apply_versions_audits_and_recalculates(): void
    {
        app(LifecycleAssessment::class)->refresh();
        $old = DB::table('asset_lifecycle_assessment')->get()->toJson();
        $preview = $this->preview()->assertOk()->assertJsonPath('affected', 1)->assertJsonPath('changes.0.before', 'normal')->assertJsonPath('changes.0.after', 'near_eol');
        $this->assertSame($old, DB::table('asset_lifecycle_assessment')->get()->toJson());
        $this->assertDatabaseCount('audit_trail', 0);
        $this->assertDatabaseCount('lifecycle_notification', 0);
        $this->apply($preview->json('preview_token'))->assertOk()->assertJsonPath('version', 2);
        $this->assertDatabaseHas('asset_lifecycle_assessment', ['lifecycle_rule_version' => 2, 'warning_threshold_percent' => 60, 'risk_level' => 'near_eol']);
        $this->assertDatabaseHas('lifecycle_rule_version', ['version' => 2, 'created_by' => 1]);
        $this->assertDatabaseHas('audit_trail', ['action' => 'Lifecycle rules updated', 'user_id' => 1]);
        $this->apply($preview->json('preview_token'))->assertConflict();
    }
    public function test_access_validation_and_confirmation(): void
    {
        $this->getJson('/api/lifecycle-rules')->assertUnauthorized();
        $this->withSession(['user_id' => 2, 'user_type_id' => 3])->getJson('/api/lifecycle-rules')->assertForbidden();
        $this->postJson('/api/lifecycle-rules', ['action' => 'preview'] + LifecycleRules::DEFAULTS)->assertForbidden();
        foreach ([['warning_threshold_percent' => 100], ['frequent_repair_threshold' => 0], ['repair_window_months' => 61], ['warning_threshold_percent' => 60.5]] as $invalid) $this->preview($invalid)->assertUnprocessable();
        $token = $this->preview()->json('preview_token');
        $this->apply($token, ['reason' => '   '])->assertUnprocessable();
        $this->apply($token, ['confirmed' => false])->assertUnprocessable();
        $this->assertDatabaseCount('lifecycle_rule_version', 1);
    }
    public function test_stale_expired_and_other_admin_previews_cannot_apply(): void
    {
        $token = $this->preview()->json('preview_token');
        DB::table('asset')->update(['condition_rate_id' => 4]);
        $this->apply($token)->assertConflict();
        $token = $this->preview()->json('preview_token');
        $this->travel(11)->minutes();
        $this->apply($token)->assertConflict();
        $token = $this->preview()->json('preview_token');
        DB::table('user')->insert(['user_id' => 3, 'user_type_id' => 1, 'status_id' => 16]);
        $this->withSession(['user_id' => 3, 'user_type_id' => 1]);
        $this->apply($token)->assertConflict();
    }
    public function test_new_version_invalidates_other_previews_and_noop_is_rejected(): void
    {
        $a = $this->preview()->json('preview_token');
        $b = $this->preview(['warning_threshold_percent' => 50])->json('preview_token');
        $this->apply($a)->assertOk();
        $this->apply($b)->assertConflict();
        $token = $this->preview()->json('preview_token');
        $this->apply($token)->assertUnprocessable();
    }
    public function test_repair_window_and_threshold_change_assessment_without_relabeling_12_month_metrics(): void
    {
        DB::table('asset')->update(['date_acquired' => '2026-02-10']);
        DB::table('asset_maintenance_log')->insert([
            ['maintenance_log_id' => 1, 'asset_id' => 1, 'maintenance_date' => '2026-08-01', 'maintenance_type' => 'Repair', 'maintenance_status' => 'resolved', 'repair_cost' => 100, 'fault_type' => 'Power'],
            ['maintenance_log_id' => 2, 'asset_id' => 1, 'maintenance_date' => '2025-12-01', 'maintenance_type' => 'Repair', 'maintenance_status' => 'resolved', 'repair_cost' => 200, 'fault_type' => 'Power'],
        ]);
        $token = $this->preview(['frequent_repair_threshold' => 1, 'repair_window_months' => 6])->json('preview_token');
        $this->apply($token)->assertOk();
        $this->assertDatabaseHas('asset_lifecycle_assessment', ['risk_level' => 'near_eol', 'repair_count_window' => 1, 'maintenance_count_12m' => 2, 'repair_window_months' => 6]);
        $this->assertDatabaseHas('asset_lifecycle_assessment', ['repair_cost_window' => 100, 'repair_cost_12m' => 300, 'repeated_fault_count_window' => 0, 'repeated_fault_count_12m' => 1]);
        $this->assertStringContainsString('1+ in 6 months', DB::table('asset_lifecycle_assessment')->value('triggered_rules_json'));
    }
    public function test_recalculation_failure_rolls_back_rules_and_audit(): void
    {
        $token = $this->preview()->json('preview_token');
        DB::statement("CREATE TRIGGER reject_snapshot BEFORE INSERT ON asset_lifecycle_assessment BEGIN SELECT RAISE(ABORT, 'test snapshot failure'); END");
        $this->apply($token)->assertStatus(500);
        $this->assertDatabaseCount('lifecycle_rule_version', 1);
        $this->assertDatabaseCount('audit_trail', 0);
        $this->assertDatabaseCount('asset_lifecycle_assessment', 0);
    }
    public function test_rule_versions_do_not_repeat_notices_when_findings_are_unchanged(): void
    {
        DB::table('user')->insert(['user_id' => 3, 'user_type_id' => 2, 'status_id' => 16]);
        $token = $this->preview()->json('preview_token');
        $this->apply($token)->assertOk();
        $notices = DB::table('lifecycle_notification')->get()->toJson();
        $this->assertDatabaseCount('lifecycle_notification', 1);
        $token = $this->preview(['warning_threshold_percent' => 65])->json('preview_token');
        $this->apply($token)->assertOk();
        $this->assertSame($notices, DB::table('lifecycle_notification')->get()->toJson());
        $this->assertDatabaseHas('asset_lifecycle_assessment', ['lifecycle_rule_version' => 3]);
    }

}
