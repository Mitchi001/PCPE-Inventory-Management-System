<?php

namespace Tests\Feature;

use App\Http\Middleware\RefreshLifecycleAssessment;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InventoryRescanTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        $this->withoutMiddleware(RefreshLifecycleAssessment::class);
        foreach ([
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'user' => 'user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT',
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY, assigned_clerk_user_id INTEGER, status_id INTEGER, inventory_year INTEGER, scope_type TEXT, department_id INTEGER, session_name TEXT, reopened_at TEXT',
            'asset' => 'asset_id INTEGER PRIMARY KEY, property_number TEXT, qr_code_string TEXT, condition_rate_id INTEGER, location_id INTEGER, office_id INTEGER',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER',
            'location' => 'location_id INTEGER PRIMARY KEY, location_name TEXT, room_name TEXT, building TEXT',
            'condition_rate' => 'condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT',
            'inventory_count' => 'inventory_count_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER, asset_id INTEGER, qr_code_string TEXT, observed_condition_rate_id INTEGER, scanned_location_id INTEGER, scanned_location_text TEXT, remarks TEXT, scanned_by_user_id INTEGER, inventory_session_helper_id INTEGER, scanned_at TEXT, scan_datetime TEXT, is_duplicate INTEGER, is_location_match INTEGER, is_condition_match INTEGER, discrepancy_status TEXT, condition_verification_status TEXT, disposal_verification_status TEXT, discrepancy_verified_by_user_id INTEGER, condition_verified_by_user_id INTEGER, disposal_verified_by_user_id INTEGER, discrepancy_remarks TEXT, condition_verification_remarks TEXT, disposal_verification_remarks TEXT, created_at TEXT, updated_at TEXT, UNIQUE(inventory_count_session_id, asset_id)',
            'inventory_physical_verification' => 'verification_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_count_session_id INTEGER, asset_id INTEGER, result TEXT, remarks TEXT, recorded_by_user_id INTEGER, recorded_at TEXT',
            'audit_trail' => 'audit_trail_id INTEGER PRIMARY KEY, action TEXT, user_id INTEGER, timestamp TEXT, details TEXT',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        (require database_path('migrations-history/pre-baseline/2026_09_30_000001_create_inventory_rescans.php'))->up();
        DB::table('user_type')->insert([['user_type_id' => 4, 'role' => 'Clerk Inventory'], ['user_type_id' => 2, 'role' => 'Property Custodian'], ['user_type_id' => 3, 'role' => 'End User']]);
        DB::table('user')->insert([
            ['user_id' => 7, 'user_type_id' => 4, 'status_id' => 16, 'first_name' => 'Clerk', 'last_name' => 'One'],
            ['user_id' => 8, 'user_type_id' => 4, 'status_id' => 16, 'first_name' => 'Other', 'last_name' => 'Clerk'],
            ['user_id' => 9, 'user_type_id' => 2, 'status_id' => 16, 'first_name' => 'Reviewer', 'last_name' => 'One'],
            ['user_id' => 10, 'user_type_id' => 3, 'status_id' => 16, 'first_name' => 'End', 'last_name' => 'User'],
        ]);
        DB::table('inventory_count_session')->insert(['inventory_count_session_id' => 1, 'assigned_clerk_user_id' => 7, 'status_id' => 13, 'inventory_year' => 2026, 'scope_type' => 'all', 'session_name' => '2026 Inventory']);
        DB::table('asset')->insert(['asset_id' => 96, 'property_number' => 'PCPE-96', 'qr_code_string' => 'QR-96', 'condition_rate_id' => 2]);
        DB::table('condition_rate')->insert([['condition_rate_id' => 2, 'condition_label' => 'Good'], ['condition_rate_id' => 4, 'condition_label' => 'Poor']]);
        DB::table('inventory_count')->insert([
            'inventory_count_id' => 1, 'inventory_count_session_id' => 1, 'asset_id' => 96,
            'qr_code_string' => 'QR-96', 'observed_condition_rate_id' => 4, 'scanned_location_text' => 'Room A', 'remarks' => 'Initial scan',
            'scanned_by_user_id' => 7, 'is_duplicate' => 0, 'is_location_match' => 0, 'is_condition_match' => 0,
            'discrepancy_status' => 'pending', 'condition_verification_status' => 'pending', 'disposal_verification_status' => 'pending',
            'created_at' => '2026-09-29 10:00:00', 'scanned_at' => '2026-09-29 10:00:00', 'updated_at' => '2026-09-29 10:00:00',
        ]);
    }

    private function asUser(int $id = 7): static
    {
        return $this->withSession(['user_id' => $id, 'user_type_id' => (int) DB::table('user')->where('user_id', $id)->value('user_type_id')]);
    }

    private function context(): array
    {
        return $this->asUser()->getJson('/api/inventory-rescans?inventory_count_id=1')->assertOk()->json();
    }

    private function payload(array $overrides = []): array
    {
        return array_merge(['action' => 'rescan', 'inventory_count_id' => 1, 'version' => $this->context()['version'], 'qr_code_string' => 'QR-96',
            'observed_condition_rate_id' => 2, 'scanned_location' => 'Room B', 'remarks' => 'Rechecked', 'reason' => 'Condition and room were entered incorrectly.'], $overrides);
    }

    public function test_unreviewed_rescan_keeps_one_count_and_preserves_original_observation(): void
    {
        $this->asUser()->postJson('/api/inventory-rescans', $this->payload())->assertOk()->assertJsonPath('status', 'applied');
        $this->assertSame(1, DB::table('inventory_count')->count());
        $count = DB::table('inventory_count')->first();
        $this->assertSame(96, $count->asset_id);
        $this->assertSame(2, $count->observed_condition_rate_id);
        $this->assertSame('Room B', $count->scanned_location_text);
        $this->assertSame('2026-09-29 10:00:00', $count->created_at);
        $history = $this->context()['history'];
        $this->assertSame('Room A', $history[0]['previous_observation']['scanned_location_text']);
        $this->assertSame(4, $history[0]['previous_observation']['observed_condition_rate_id']);
        $this->assertSame(2, DB::table('asset')->value('condition_rate_id'));
        $this->assertNull(DB::table('asset')->value('office_id'));
        $this->assertSame(1, DB::table('audit_trail')->count());
        $this->asUser()->postJson('/api/inventory-rescans', $this->payload(['scanned_location' => 'Room C']))->assertOk();
        $this->assertCount(2, $this->context()['history']);
        $this->assertSame(1, DB::table('inventory_count')->count());
    }

    public function test_wrong_asset_missing_reason_invalid_condition_and_unchanged_observation_are_rejected(): void
    {
        $valid = $this->payload();
        foreach ([['qr_code_string' => 'QR-97'], ['reason' => '   '], ['observed_condition_rate_id' => 999],
            ['observed_condition_rate_id' => 4, 'scanned_location' => 'Room A', 'remarks' => 'Initial scan']] as $changes) {
            $this->asUser()->postJson('/api/inventory-rescans', array_merge($valid, $changes))->assertUnprocessable();
        }
        $this->assertSame(0, DB::table('inventory_rescan')->count());
        $this->assertSame('Room A', DB::table('inventory_count')->value('scanned_location_text'));
    }

    public function test_stale_submission_and_retry_cannot_overwrite_a_new_correction(): void
    {
        $payload = $this->payload();
        $this->asUser()->postJson('/api/inventory-rescans', $payload)->assertOk();
        $this->asUser()->postJson('/api/inventory-rescans', $payload)->assertConflict();
        $this->assertSame(1, DB::table('inventory_rescan')->count());
    }

    public function test_verified_observation_waits_for_review_and_approval_reopens_committee_finding(): void
    {
        DB::table('inventory_physical_verification')->insert(['verification_id' => 1, 'inventory_count_session_id' => 1, 'asset_id' => 96, 'result' => 'found', 'remarks' => 'Original decision']);
        $payload = $this->payload();
        $this->asUser()->postJson('/api/inventory-rescans', $payload)->assertOk()->assertJsonPath('status', 'pending');
        $this->assertSame('Room A', DB::table('inventory_count')->value('scanned_location_text'));
        $this->asUser()->postJson('/api/inventory-rescans', $payload)->assertConflict();
        $this->asUser(9)->getJson('/api/inventory-rescans?view=review')->assertOk()->assertJsonCount(1, 'records');
        $this->asUser(9)->getJson('/api/inventory-rescans?view=review&inventory_count_id=1')->assertOk()->assertJsonPath('can_review', true);
        $this->asUser(9)->postJson('/api/inventory-rescans', ['action' => 'review', 'rescan_id' => 1, 'decision' => 'approved', 'review_remarks' => 'Evidence checked.'])->assertOk();
        $this->assertSame('Room B', DB::table('inventory_count')->value('scanned_location_text'));
        $this->assertSame('recheck', DB::table('inventory_physical_verification')->orderByDesc('verification_id')->value('result'));
        $this->assertSame(2, DB::table('inventory_physical_verification')->count());
        $this->assertNull(DB::table('inventory_rescan')->value('open_inventory_count_id'));
    }

    public function test_rejection_preserves_original_and_stale_approval_is_blocked(): void
    {
        DB::table('inventory_count')->update(['condition_verification_status' => 'confirmed']);
        $this->asUser()->postJson('/api/inventory-rescans', $this->payload())->assertOk()->assertJsonPath('status', 'pending');
        DB::table('inventory_count')->update(['discrepancy_status' => 'confirmed']);
        $this->asUser(9)->postJson('/api/inventory-rescans', ['action' => 'review', 'rescan_id' => 1, 'decision' => 'approved', 'review_remarks' => 'Approve'])->assertConflict();
        $this->asUser(9)->postJson('/api/inventory-rescans', ['action' => 'review', 'rescan_id' => 1, 'decision' => 'rejected', 'review_remarks' => 'Please rescan against the latest review.'])->assertOk();
        $this->assertSame('Room A', DB::table('inventory_count')->value('scanned_location_text'));
        $this->assertSame('rejected', DB::table('inventory_rescan')->value('status'));
        $this->asUser(9)->postJson('/api/inventory-rescans', ['action' => 'review', 'rescan_id' => 1, 'decision' => 'rejected', 'review_remarks' => 'Retry'])->assertConflict();
    }

    public function test_closed_paused_cancelled_and_unstarted_sessions_block_corrections_but_reopened_count_allows_them(): void
    {
        $payload = $this->payload();
        foreach ([12, 14, 15, 16] as $status) {
            DB::table('inventory_count_session')->update(['status_id' => $status]);
            $this->assertFalse($this->context()['can_submit']);
            $this->asUser()->postJson('/api/inventory-rescans', $payload)->assertConflict();
        }
        DB::table('inventory_count_session')->update(['status_id' => 16, 'reopened_at' => now()]);
        $this->asUser()->postJson('/api/inventory-rescans', $payload)->assertOk();
    }

    public function test_assignment_role_and_helper_guards_are_enforced(): void
    {
        $this->getJson('/api/inventory-rescans?inventory_count_id=1')->assertUnauthorized();
        $payload = $this->payload();
        foreach ([8, 10] as $id) {
            $this->asUser($id)->getJson('/api/inventory-rescans?inventory_count_id=1')->assertForbidden();
            $this->asUser($id)->postJson('/api/inventory-rescans', $payload)->assertForbidden();
        }
        $this->asUser()->getJson('/api/inventory-rescans?inventory_count_id=1&helper_token=invalid')->assertForbidden();
        $this->asUser()->postJson('/api/inventory-rescans', ['action' => 'review', 'rescan_id' => 1, 'decision' => 'approved', 'review_remarks' => 'No'])->assertForbidden();
        DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->update(['assigned_clerk_user_id' => 8]);
        $this->asUser(8)->postJson('/api/inventory-rescans', $payload)->assertOk();
    }

    public function test_duplicate_or_unknown_records_and_out_of_scope_assets_cannot_be_corrected(): void
    {
        $payload = $this->payload();
        DB::table('inventory_count_session')->update(['scope_type' => 'office']);
        foreach (DB::table('inventory_count_session')->pluck('inventory_count_session_id') as $id) app(\App\Services\InventorySessionScope::class)->saveOffices($id, [20]);
        $this->asUser()->postJson('/api/inventory-rescans', $payload)->assertUnprocessable();
        DB::table('inventory_count')->update(['asset_id' => null, 'is_duplicate' => 1]);
        $this->asUser()->getJson('/api/inventory-rescans?inventory_count_id=1')->assertUnprocessable();
    }

    public function test_request_by_session_and_asset_and_missing_setup_are_safe(): void
    {
        $this->asUser()->getJson('/api/inventory-rescans?session_id=1&asset_id=96')->assertOk()->assertJsonPath('record.inventory_count_id', 1);
        \Illuminate\Support\Facades\Schema::drop('inventory_rescan');
        $this->asUser()->getJson('/api/inventory-rescans?inventory_count_id=1')->assertStatus(503);
    }
}
