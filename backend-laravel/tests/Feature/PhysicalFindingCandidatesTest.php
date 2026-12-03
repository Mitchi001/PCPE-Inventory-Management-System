<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PhysicalFindingCandidatesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        foreach ([
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'user' => 'user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT',
            'article' => 'article_id INTEGER PRIMARY KEY, article_name TEXT',
            'asset' => 'asset_id INTEGER PRIMARY KEY, article_id INTEGER, property_number TEXT, description TEXT, date_acquired TEXT, asset_value REAL, fund_source TEXT, status_id INTEGER, condition_rate_id INTEGER, registration_status TEXT, office_id INTEGER',
            'inventory_count' => 'inventory_count_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER, asset_id INTEGER, scanned_by_user_id INTEGER, observed_condition_rate_id INTEGER, inventory_session_helper_id INTEGER, scanned_at TEXT, remarks TEXT',
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY, session_name TEXT, inventory_year INTEGER, assigned_clerk_user_id INTEGER, parent_inventory_session_id INTEGER, scope_type TEXT, department_id INTEGER',
            'issuance' => 'issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER',
            'disposal' => 'disposal_id INTEGER PRIMARY KEY, asset_id INTEGER, date_disposed TEXT',
            'fund_source' => 'fund_code TEXT, fund_name TEXT',
            'system_settings' => 'setting_key TEXT, setting_value TEXT',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        (require database_path('migrations-history/pre-baseline/2026_09_14_000001_create_inventory_physical_verifications.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_20_000001_create_shared_unserviceable_reports.php'))->up();
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_reports', 'unserviceable_reports');
        \Illuminate\Support\Facades\Schema::rename('shared_unserviceable_report_versions', 'unserviceable_report_versions');
        DB::table('user_type')->insert(['user_type_id' => 4, 'role' => 'Clerk Inventory']);
        foreach ([4, 9, 10] as $id) DB::table('user')->insert(['user_id' => $id, 'user_type_id' => 4, 'status_id' => 16, 'first_name' => 'Clerk', 'last_name' => (string) $id]);
        DB::table('fund_source')->insert(['fund_code' => '01', 'fund_name' => 'General Fund']);
        foreach ([7 => 4, 8 => 9] as $session => $clerk) DB::table('inventory_count_session')->insert([
            'inventory_count_session_id' => $session, 'session_name' => 'Inventory '.$session,
            'inventory_year' => now()->year, 'assigned_clerk_user_id' => $clerk, 'scope_type' => 'all',
        ]);
        $this->asset(1);
    }

    private function asset(int $id, array $overrides = []): void
    {
        DB::table('asset')->insert([...['asset_id' => $id, 'property_number' => 'P'.$id, 'description' => 'Laptop',
            'date_acquired' => '2024-01-01', 'asset_value' => 60000, 'fund_source' => '01',
            'status_id' => 1, 'condition_rate_id' => 1, 'registration_status' => 'Registered'], ...$overrides]);
    }

    private function finding(int $asset = 1, string $result = 'found', ?int $condition = 5, int $session = 7): int
    {
        return DB::table('inventory_physical_verification')->insertGetId([
            'asset_id' => $asset, 'inventory_count_session_id' => $session, 'result' => $result,
            'observed_condition_rate_id' => $condition, 'remarks' => 'Committee confirmed damage',
            'recorded_by_user_id' => $session === 7 ? 4 : 9, 'recorded_at' => now()->subMinutes(5),
        ], 'verification_id');
    }

    private function eligible(int $clerk = 4)
    {
        return $this->withSession(['user_id' => $clerk, 'user_type_id' => 4, 'user_type' => 'Clerk Inventory'])
            ->getJson('/api/shared-unserviceable-reports?mode=eligible');
    }

    public function test_found_poor_and_unserviceable_findings_qualify_without_creating_scans(): void
    {
        $finding = $this->finding();
        $this->asset(2, ['asset_value' => 18500]);
        $this->finding(2, 'found', 4);
        $this->eligible()->assertOk()->assertJsonCount(2, 'rows')->assertJsonCount(2, 'automatic_groups')
            ->assertJsonPath('rows.0.source_type', 'inventory_physical_verification')->assertJsonPath('rows.0.source_id', $finding)
            ->assertJsonPath('rows.0.scan_source_id', null)->assertJsonPath('rows.0.inventory_count_session_id', 7)
            ->assertJsonPath('rows.0.inventory_year', now()->year)->assertJsonPath('rows.1.form_type', 'semi');
        $this->assertDatabaseCount('inventory_count', 0);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'condition_rate_id' => 1, 'status_id' => 1]);
    }

    public function test_only_the_assigned_clerk_can_use_findings(): void
    {
        $this->finding();
        $this->eligible(9)->assertOk()->assertJsonCount(0, 'rows');
        $this->eligible(10)->assertOk()->assertJsonCount(0, 'rows');
        DB::table('inventory_count_session')->where('inventory_count_session_id', 7)->update(['assigned_clerk_user_id' => 10]);
        $this->eligible(10)->assertOk()->assertJsonCount(1, 'rows');
        DB::table('inventory_count_session')->where('inventory_count_session_id', 7)->update(['assigned_clerk_user_id' => 4]);
        $this->eligible(10)->assertOk()->assertJsonCount(0, 'rows');
    }

    public function test_helper_scan_is_evidence_without_becoming_the_report_owner(): void
    {
        DB::table('inventory_count')->insert(['inventory_count_id' => 41, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'inventory_session_helper_id' => 12, 'scanned_by_user_id' => null, 'observed_condition_rate_id' => 1]);
        $this->finding();
        $this->eligible()->assertOk()->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.scan_source_id', 41)
            ->assertJsonPath('rows.0.scan_condition_id', 1)->assertJsonPath('rows.0.clerk_condition_id', 5);
        $this->assertDatabaseHas('inventory_count', ['inventory_count_id' => 41, 'scanned_by_user_id' => null, 'observed_condition_rate_id' => 1]);
        $this->assertDatabaseCount('inventory_count', 1);
    }

    public function test_latest_good_missing_or_recheck_does_not_fall_back_to_a_poor_scan(): void
    {
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 5]);
        $this->finding();
        $this->eligible()->assertOk()->assertJsonCount(1, 'rows');
        foreach ([['found', 2], ['recheck', null], ['not_found', null]] as [$result, $condition]) {
            $this->finding(1, $result, $condition);
            $this->eligible()->assertOk()->assertJsonCount(0, 'rows');
        }
    }

    public function test_newer_other_clerks_inventory_finding_supersedes_older_candidates(): void
    {
        $this->finding();
        $this->finding(1, 'found', 5, 8);
        $this->eligible(4)->assertOk()->assertJsonCount(0, 'rows');
        $this->eligible(9)->assertOk()->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.inventory_count_session_id', 8);
    }

    public function test_optional_qr_evidence_comes_from_the_findings_inventory_even_when_another_inventory_has_a_later_scan_id(): void
    {
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'scanned_by_user_id' => null, 'inventory_session_helper_id' => 12, 'observed_condition_rate_id' => 1, 'scanned_at' => now()->subHours(2)]);
        DB::table('inventory_count')->insert(['inventory_count_id' => 2, 'asset_id' => 1, 'inventory_count_session_id' => 8,
            'scanned_by_user_id' => 9, 'observed_condition_rate_id' => 5, 'scanned_at' => now()->subHour()]);
        $this->finding();
        $this->eligible()->assertOk()->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.scan_source_id', 1)
            ->assertJsonPath('rows.0.scan_condition_id', 1)->assertJsonPath('rows.0.clerk_condition_id', 5);
    }

    public function test_newer_same_inventory_scan_supplements_finding_but_newer_other_inventory_scan_supersedes_it(): void
    {
        $this->finding();
        DB::table('inventory_count')->insert(['inventory_count_id' => 1, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 2, 'scanned_at' => now()]);
        $this->eligible()->assertOk()->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.clerk_condition_id', 5);
        DB::table('inventory_count')->insert(['inventory_count_id' => 2, 'asset_id' => 1, 'inventory_count_session_id' => 8,
            'scanned_by_user_id' => 9, 'observed_condition_rate_id' => 2, 'scanned_at' => now()]);
        // Even a later-ID same-inventory scan must not hide newer different-inventory evidence.
        DB::table('inventory_count')->insert(['inventory_count_id' => 3, 'asset_id' => 1, 'inventory_count_session_id' => 7,
            'scanned_by_user_id' => 4, 'observed_condition_rate_id' => 2, 'scanned_at' => now()]);
        $this->eligible()->assertOk()->assertJsonCount(0, 'rows');
    }

    public function test_pending_registration_lost_disposed_and_out_of_period_assets_are_excluded(): void
    {
        $this->finding();
        foreach ([['registration_status' => 'Pending Inspection'], ['status_id' => 6], ['status_id' => 7], ['date_acquired' => (now()->year + 1).'-01-01']] as $update) {
            DB::table('asset')->where('asset_id', 1)->update([...['registration_status' => 'Registered', 'status_id' => 1, 'date_acquired' => '2024-01-01'], ...$update]);
            $this->eligible()->assertOk()->assertJsonCount(0, 'rows');
        }
    }

    public function test_current_inventory_scope_and_parent_count_are_enforced(): void
    {
        $this->finding();
        DB::table('inventory_count_session')->where('inventory_count_session_id', 7)->update(['scope_type' => 'office']);
        app(\App\Services\InventorySessionScope::class)->saveOffices(7, [12]);
        $this->eligible()->assertOk()->assertJsonCount(0, 'rows');
        DB::table('asset')->where('asset_id', 1)->update(['office_id' => 12]);
        $this->eligible()->assertOk()->assertJsonCount(1, 'rows');
        DB::table('inventory_count_session')->where('inventory_count_session_id', 7)->update(['parent_inventory_session_id' => 8]);
        $this->eligible()->assertOk()->assertJsonCount(0, 'rows');
    }

    public function test_saved_reports_claim_findings_across_assigned_clerks_and_finished_overlays_do_not_reappear(): void
    {
        $finding = $this->finding();
        $row = $this->eligible()->assertOk()->json('rows.0');
        DB::table('unserviceable_reports')->insert(['report_number' => 'R1', 'created_by' => 10, 'status' => 'draft',
            'version' => 1, 'snapshot' => json_encode(['rows' => [$row]])]);
        $this->eligible()->assertOk()->assertJsonCount(0, 'automatic_groups');
        DB::table('unserviceable_reports')->update(['status' => 'closed', 'snapshot' => json_encode([
            'rows' => [], 'excluded_rows' => [[...$row, 'source_type' => 'inventory_count', 'source_id' => 123]],
        ])]);
        $this->eligible()->assertOk()->assertJsonCount(0, 'automatic_groups');
        $this->assertSame($finding, $row['physical_verification_id']);
        $this->finding();
        $this->eligible()->assertOk()->assertJsonCount(1, 'automatic_groups');
    }
}
