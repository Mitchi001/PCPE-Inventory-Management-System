<?php

namespace Tests\Feature;

use App\Services\InventoryCoverage;
use App\Services\PhysicalVerification;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class PhysicalVerificationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE inventory_session_office (inventory_count_session_id INTEGER, office_id INTEGER, PRIMARY KEY (inventory_count_session_id, office_id))');
        DB::connection()->getPdo()->sqliteCreateFunction('CONCAT', fn (...$parts) => implode('', $parts));
        DB::connection()->getPdo()->sqliteCreateFunction('NOW', fn () => '2026-09-14');
        foreach ([
            'user' => 'user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT',
            'accountability_document' => 'accountability_document_id INTEGER, issued_to_user_id INTEGER',
            'issuance' => 'issuance_id INTEGER, accountability_document_id INTEGER, asset_id INTEGER, date_issued TEXT, date_returned TEXT',
            'asset' => 'asset_id INTEGER PRIMARY KEY, article_id INTEGER, description TEXT, property_number TEXT, unit_of_measure_id INTEGER DEFAULT 1, asset_value INTEGER, classification_id INTEGER, fund_source TEXT, condition_rate_id INTEGER, office_id INTEGER, date_acquired TEXT',
            'article' => 'article_id INTEGER, article_name TEXT',
            'classification' => 'classification_id INTEGER, classification_name TEXT',
            'condition_rate' => 'condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER',
            'department' => 'department_id INTEGER, department_name TEXT',
            'inventory_count' => 'inventory_count_id INTEGER PRIMARY KEY AUTOINCREMENT, inventory_count_session_id INTEGER, asset_id INTEGER, observed_condition_rate_id INTEGER, scanned_at TEXT',
            'inventory_count_session' => 'inventory_count_session_id INTEGER PRIMARY KEY, inventory_year INTEGER, scope_type TEXT, department_id INTEGER, assigned_clerk_user_id INTEGER, session_name TEXT, status_id INTEGER DEFAULT 13, ended_at TEXT, updated_at TEXT, parent_inventory_session_id INTEGER',
            'inventory_user_session_join' => 'user_id INTEGER PRIMARY KEY, inventory_count_session_id INTEGER',
            'inventory_year_count' => 'inventory_year INTEGER PRIMARY KEY, inventory_count_session_id INTEGER',
            'disposal' => 'asset_id INTEGER, date_disposed TEXT',
            'audit_trail' => 'audit_trail_id INTEGER PRIMARY KEY, action TEXT, user_id INTEGER, timestamp TEXT',
            'asset_maintenance_log' => 'maintenance_log_id INTEGER PRIMARY KEY',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        DB::statement('CREATE TABLE unit_of_measure (unit_of_measure_id INTEGER PRIMARY KEY, unit_name TEXT UNIQUE)');
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 1, 'unit_name' => 'unit']);
        (require database_path('migrations-history/pre-baseline/2026_09_14_000001_create_inventory_physical_verifications.php'))->up();
        (require database_path('migrations-history/pre-baseline/2026_09_15_000001_add_final_workflow_controls.php'))->up();
        DB::table('user')->insert(['user_id' => 7, 'first_name' => 'Clerk']);
        DB::table('condition_rate')->insert(['condition_rate_id' => 1, 'condition_label' => 'Good']);
        DB::table('office')->insert([['office_id' => 1, 'office_name' => 'Library'], ['office_id' => 2, 'office_name' => 'Laboratory']]);
        DB::table('inventory_count_session')->insert([
            ['inventory_count_session_id' => 1, 'inventory_year' => 2026, 'scope_type' => 'all', 'session_name' => 'Annual 2026', 'assigned_clerk_user_id' => 7],
            ['inventory_count_session_id' => 2, 'inventory_year' => 2025, 'scope_type' => 'all', 'session_name' => 'Annual 2025', 'assigned_clerk_user_id' => 7],
            ['inventory_count_session_id' => 3, 'inventory_year' => 2026, 'scope_type' => 'office', 'session_name' => 'Laboratory', 'assigned_clerk_user_id' => 8],
        ]);
        app(\App\Services\InventorySessionScope::class)->saveOffices(3, [2]);
        DB::table('inventory_year_count')->insert(['inventory_year' => 2026, 'inventory_count_session_id' => 1]);
        DB::table('asset')->insert([
            ['asset_id' => 1, 'property_number' => 'PPE-1', 'asset_value' => 100000, 'office_id' => 1, 'date_acquired' => '2024-01-01'],
            ['asset_id' => 2, 'property_number' => 'ICS-2', 'asset_value' => 5000, 'office_id' => 2, 'date_acquired' => '2024-01-01'],
        ]);
        $this->withSession(['user_id' => 7, 'user_type' => 'Clerk Inventory', 'user_type_id' => 4]);
    }

    private function closeCount(): void
    {
        $request = \Illuminate\Http\Request::create('/', 'POST', ['session_id' => 1]);
        $request->setLaravelSession(app('session.store'));
        $request->session()->put(['user_id' => 7, 'user_type' => 'Clerk Inventory', 'user_type_id' => 4]);
        (new \ReflectionMethod(\App\Http\Controllers\Api\InventorySessionsController::class, 'close'))->invoke(app(\App\Http\Controllers\Api\InventorySessionsController::class), $request);
    }

    private function reopenCount(int $actor = 7, string $reason = 'Committee correction'): void
    {
        $request = \Illuminate\Http\Request::create('/', 'POST', ['session_id' => 1, 'reason' => $reason]);
        $request->setLaravelSession(app('session.store'));
        $request->session()->put(['user_id' => $actor, 'user_type' => 'Clerk Inventory', 'user_type_id' => 4]);
        (new \ReflectionMethod(\App\Http\Controllers\Api\InventorySessionsController::class, 'reopen'))->invoke(app(\App\Http\Controllers\Api\InventorySessionsController::class), $request);
    }

    public function test_completed_count_requires_authorized_audited_reopening_and_preserves_snapshot(): void
    {
        $first = $this->postJson('/api/physical-verifications', $this->payload())->assertOk()->json('verification.verification_id');
        $this->postJson('/api/physical-verifications', $this->payload(2, 'not_found'))->assertOk();
        $this->closeCount();
        $old = $this->postJson('/api/reports', ['mode' => 'physical_count_ppe', 'year' => 2026, 'presentation' => ['certifiedBy' => 'Committee']])->assertOk();
        $id = $old->json('meta.snapshot_id');
        $this->postJson('/api/physical-verifications', $this->payload(1, 'recheck', $first))->assertStatus(409);
        try { $this->reopenCount(8); $this->fail('Unassigned clerk reopened a count.'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { $this->assertSame(403, $error->getStatusCode()); }
        try { $this->reopenCount(7, '   '); $this->fail('Reason cannot be blank.'); }
        catch (\Illuminate\Validation\ValidationException $error) { $this->assertArrayHasKey('reason', $error->errors()); }
        $this->reopenCount();
        $this->assertDatabaseHas('inventory_count_session', ['inventory_count_session_id' => 1, 'status_id' => 16, 'revision_number' => 2]);
        $audit = DB::table('audit_trail')->first();
        $this->assertSame(7, $audit->user_id);
        $this->assertSame('Committee correction', json_decode($audit->details, true)['reason']);
        $this->assertNotNull($audit->timestamp);
        $this->postJson('/api/reports', ['mode' => 'physical_count_ppe', 'year' => 2026])->assertStatus(422);
        $recheck = $this->postJson('/api/physical-verifications', $this->payload(1, 'recheck', $first))->assertOk()->json('verification.verification_id');
        try { $this->closeCount(); $this->fail('Recheck blocks completion.'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) { $this->assertSame(422, $error->getStatusCode()); }
        $this->postJson('/api/physical-verifications', $this->payload(1, 'not_found', $recheck))->assertOk();
        $this->closeCount();
        $new = $this->postJson('/api/reports', ['mode' => 'physical_count_ppe', 'year' => 2026])->assertOk()->assertJsonPath('meta.revision_number', 2)->assertJsonPath('rows.0.quantity_physical_count', 0);
        $this->assertNotSame($id, $new->json('meta.snapshot_id'));
        $this->getJson('/api/reports?mode=versions&snapshot_id='.$id)->assertOk()->assertJsonPath('rows.0.quantity_physical_count', 1)->assertJsonPath('presentation.certifiedBy', 'Committee');
        $this->assertDatabaseCount('inventory_report_snapshots', 2);
        $this->assertDatabaseCount('inventory_physical_verification', 4);
    }

    public function test_asset_list_keeps_scans_and_committee_findings_independent(): void
    {
        DB::table('inventory_count')->insert([
            ['inventory_count_session_id' => 1, 'asset_id' => 1, 'scanned_at' => '2026-09-14 09:00:00'],
            ['inventory_count_session_id' => 1, 'asset_id' => 1, 'scanned_at' => '2026-09-14 10:00:00'],
            ['inventory_count_session_id' => 2, 'asset_id' => 2, 'scanned_at' => '2025-09-14 09:00:00'],
        ]);
        $first = $this->getJson('/api/physical-verifications?session_id=1')->assertOk()->json('records');
        $rows = collect($first)->keyBy('asset_id');
        $this->assertCount(2, $rows);
        $this->assertSame(2, (int) $rows[1]['scan_count']);
        $this->assertSame('2026-09-14 10:00:00', $rows[1]['last_scanned_at']);
        $this->assertNull($rows[1]['verification']);
        $this->assertSame(0, (int) $rows[2]['scan_count']);

        // An unreadable label does not prevent a committee finding of Found.
        $this->postJson('/api/physical-verifications', $this->payload(2))->assertOk();
        $rows = collect($this->getJson('/api/physical-verifications?session_id=1')->assertOk()->json('records'))->keyBy('asset_id');
        $this->assertSame(0, (int) $rows[2]['scan_count']);
        $this->assertSame('found', $rows[2]['verification']['result']);
        $this->assertSame('Clerk', $rows[2]['history'][0]['recorded_by_name']);
        $this->assertSame('Laboratory', $rows[2]['office_name']);
    }

    public function test_structured_custody_requires_valid_reference_and_preserves_assignment(): void
    {
        (require database_path('migrations-history/pre-baseline/2026_09_28_000001_add_asset_custody_verification.php'))->up();
        $payload = array_replace($this->payload(), ['observed_office_id' => 2, 'observed_holder_user_id' => 7, 'authorization_status' => 'documented']);
        $this->postJson('/api/physical-verifications', $payload)->assertUnprocessable()->assertJsonValidationErrors('authorization_reference');
        $this->postJson('/api/physical-verifications', array_replace($payload, ['authorization_reference' => 'BORROW-1', 'observed_office_id' => 999]))->assertUnprocessable();
        $response = $this->postJson('/api/physical-verifications', $payload + ['authorization_reference' => 'BORROW-1'])->assertOk();
        $custody = json_decode($response->json('verification.custody_json'), true);
        $this->assertSame(1, $custody['expected_office_id']);
        $this->assertSame(2, $custody['observed_office_id']);
        $this->assertSame('BORROW-1', $custody['authorization_reference']);
        $this->assertSame(1, DB::table('asset')->where('asset_id', 1)->value('office_id'));
        $this->getJson('/api/physical-verifications?session_id=1')->assertOk()->assertJsonPath('custody_ready', true);
    }

    public function test_dashboard_coverage_and_committee_progress_share_eligible_assets(): void
    {
        DB::table('asset')->insert([
            ['asset_id' => 3, 'office_id' => 1, 'date_acquired' => '2027-01-01'],
            ['asset_id' => 4, 'office_id' => 1, 'date_acquired' => '2024-01-01'],
        ]);
        DB::table('disposal')->insert(['asset_id' => 4, 'date_disposed' => '2026-01-01']);
        foreach ([1, 1, 3, 4] as $assetId) {
            DB::table('inventory_count')->insert(['inventory_count_session_id' => 1, 'asset_id' => $assetId]);
        }
        DB::table('inventory_count')->insert(['inventory_count_session_id' => 2, 'asset_id' => 2]);
        $annual = DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->first();
        $coverage = app(InventoryCoverage::class);
        $verification = app(PhysicalVerification::class);
        $this->assertSame(['target' => 2, 'scanned' => 1, 'remaining' => 1], $coverage->summary($annual));
        $this->assertSame(2, $verification->summary($annual)['pending']);
        $found = $this->postJson('/api/physical-verifications', $this->payload())->assertOk()->json('verification.verification_id');
        $this->postJson('/api/physical-verifications', $this->payload(2, 'not_found'))->assertOk();
        $this->assertSame(['total' => 2, 'found' => 1, 'not_found' => 1, 'pending' => 0, 'recheck' => 0, 'completed' => 2, 'remaining' => 0], $verification->summary($annual));
        $this->postJson('/api/physical-verifications', $this->payload(1, 'recheck', $found))->assertOk();
        $this->assertSame(1, $verification->summary($annual)['completed']);
        $this->assertSame(1, $verification->summary($annual)['recheck']);
        $this->assertSame(1, $verification->summary($annual)['remaining']);
        $previous = DB::table('inventory_count_session')->where('inventory_count_session_id', 2)->first();
        $this->assertSame(['target' => 3, 'scanned' => 1, 'remaining' => 2], $coverage->summary($previous));
        $this->assertSame(3, $verification->summary($previous)['pending']);
        $office = DB::table('inventory_count_session')->where('inventory_count_session_id', 3)->first();
        $this->assertSame(['target' => 1, 'scanned' => 0, 'remaining' => 1], $coverage->summary($office));
    }

    public function test_monitor_rejects_unassigned_inventory_and_unknown_inventory(): void
    {
        foreach ([3 => 403, 999 => 404] as $sessionId => $expectedStatus) {
            $request = \Illuminate\Http\Request::create('/', 'GET', ['session_id' => $sessionId]);
            $request->setLaravelSession(app('session.store'));
            $request->session()->put(['user_id' => 7, 'user_type' => 'Clerk Inventory', 'user_type_id' => 4]);
            try {
                (new \ReflectionMethod(\App\Http\Controllers\Api\InventorySessionsController::class, 'monitorPayload'))->invoke(app(\App\Http\Controllers\Api\InventorySessionsController::class), $request);
                $this->fail('Monitor must reject unavailable inventories.');
            } catch (\Symfony\Component\HttpKernel\Exception\HttpException $error) {
                $this->assertSame($expectedStatus, $error->getStatusCode());
            }
        }
    }

    public function test_asset_list_excludes_ineligible_assets_even_when_they_have_scans(): void
    {
        DB::table('asset')->insert([
            ['asset_id' => 3, 'property_number' => 'FUTURE', 'office_id' => 1, 'date_acquired' => '2027-01-01'],
            ['asset_id' => 4, 'property_number' => 'DISPOSED', 'office_id' => 1, 'date_acquired' => '2024-01-01'],
        ]);
        DB::table('disposal')->insert(['asset_id' => 4, 'date_disposed' => '2026-02-01']);
        DB::table('inventory_count')->insert(['inventory_count_session_id' => 1, 'asset_id' => 4, 'scanned_at' => '2026-01-01']);
        $rows = $this->getJson('/api/physical-verifications?session_id=1')->assertOk()->json('records');
        $this->assertEqualsCanonicalizing([1, 2], array_column($rows, 'asset_id'));
    }

    private function payload(int $asset = 1, string $result = 'found', int $previous = 0): array
    {
        return ['session_id' => 1, 'asset_id' => $asset, 'result' => $result, 'previous_verification_id' => $previous,
            'observed_condition_rate_id' => 1, 'observed_location' => 'Different office, room 2',
            'accountability_findings' => 'Accountable person confirmed; location differs.',
            'remarks' => 'Committee physically inspected the asset.', 'committee_confirmed' => true];
    }

    public function test_scans_stay_pending_and_search_cannot_bypass_final_report_gate(): void
    {
        for ($i = 0; $i < 2; $i++) DB::table('inventory_count')->insert(['inventory_count_session_id' => 1, 'asset_id' => 1, 'scanned_at' => '2026-09-14']);
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026')->assertOk()
            ->assertJsonPath('rows.0.quantity_physical_count', null)->assertJsonPath('rows.0.shortage_value', null)
            ->assertJsonPath('meta.can_finalize', false)->assertJsonPath('meta.unresolved_count', 2);
        $this->postJson('/api/physical-verifications', $this->payload())->assertOk();
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026&final=1&search=PPE-1')->assertStatus(422);
    }

    public function test_manual_found_and_not_found_drive_both_reports_and_completion(): void
    {
        // No scan exists. Found in another location still counts once.
        $this->postJson('/api/physical-verifications', $this->payload())->assertOk();
        $this->postJson('/api/physical-verifications', $this->payload(2, 'not_found'))->assertOk();
        $report = $this->getJson('/api/reports?mode=physical_count_ppe&year=2026&final=1')->assertOk()
            ->assertJsonPath('rows.0.quantity_physical_count', 1)->assertJsonPath('rows.0.shortage_quantity', null)
            ->assertJsonPath('meta.can_finalize', true)->assertJsonPath('meta.report_state', 'final');
        $this->assertStringContainsString('Different office', $report->json('rows.0.remarks'));
        $this->getJson('/api/reports?mode=physical_count_rpcsp&year=2026&final=1')->assertOk()
            ->assertJsonPath('rows.0.quantity_physical_count', 0)->assertJsonPath('rows.0.shortage_quantity', 1)
            ->assertJsonPath('rows.0.shortage_value', 5000);
        app(InventoryCoverage::class)->assertComplete(DB::table('inventory_count_session')->where('inventory_count_session_id', 1)->first());
        $this->assertSame(0, DB::table('inventory_count')->count());
    }

    public function test_reopening_is_explicit_audited_and_invalidates_final_export(): void
    {
        $first = $this->postJson('/api/physical-verifications', $this->payload())->assertOk()->json('verification.verification_id');
        $this->postJson('/api/physical-verifications', $this->payload(2, 'not_found'))->assertOk();
        $this->postJson('/api/physical-verifications', $this->payload(1, 'not_found', $first))->assertStatus(409);
        $recheck = $this->postJson('/api/physical-verifications', $this->payload(1, 'recheck', $first))->assertOk()->json('verification.verification_id');
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026&final=1')->assertStatus(422);
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026')->assertOk()->assertJsonPath('rows.0.quantity_physical_count', null)->assertJsonPath('rows.0.shortage_value', null);
        $this->postJson('/api/physical-verifications', $this->payload(1, 'found', $first))->assertStatus(409);
        $this->postJson('/api/physical-verifications', $this->payload(1, 'found', $recheck))->assertOk();
        $this->assertSame(4, DB::table(PhysicalVerification::TABLE)->count());
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026&final=1')->assertOk();
    }

    public function test_new_scans_do_not_overwrite_verification_and_years_do_not_mix(): void
    {
        $this->postJson('/api/physical-verifications', $this->payload())->assertOk();
        DB::table('inventory_count')->insert(['inventory_count_session_id' => 1, 'asset_id' => 1, 'scanned_at' => '2026-09-15']);
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026')->assertOk()->assertJsonPath('rows.0.quantity_physical_count', 1);
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2025')->assertOk()->assertJsonPath('rows.0.quantity_physical_count', null);
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2025&session_id=1')->assertStatus(422);
    }

    public function test_only_assigned_clerk_can_record_and_evidence_is_required(): void
    {
        $payload = $this->payload();
        $payload['observed_location'] = '';
        $this->postJson('/api/physical-verifications', $payload)->assertStatus(422);
        $this->postJson('/api/physical-verifications', array_replace($this->payload(), ['committee_confirmed' => false]))->assertStatus(422);
        $this->postJson('/api/physical-verifications', array_replace($this->payload(), ['session_id' => 3]))->assertStatus(403);
        $this->postJson('/api/physical-verifications', array_replace($this->payload(), ['helper_token' => 'helper']))->assertStatus(403);
        $this->withSession(['user_id' => 7, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->postJson('/api/physical-verifications', $this->payload())->assertStatus(403);
        $this->assertSame(0, DB::table(PhysicalVerification::TABLE)->count());
    }

    public function test_scope_excludes_other_offices_future_acquisitions_and_disposed_assets(): void
    {
        $this->getJson('/api/physical-verifications?session_id=3')->assertForbidden();
        DB::table('inventory_count_session')->where('inventory_count_session_id', 3)->update(['assigned_clerk_user_id' => 7]);
        $this->getJson('/api/physical-verifications?session_id=3')->assertOk()->assertJsonCount(1, 'records')->assertJsonPath('records.0.asset_id', 2);
        $this->postJson('/api/physical-verifications', array_replace($this->payload(), ['session_id' => 3]))->assertStatus(422);
        DB::table('asset')->insert(['asset_id' => 3, 'date_acquired' => '2027-01-01']);
        DB::table('disposal')->insert(['asset_id' => 2, 'date_disposed' => '2026-01-01']);
        $this->getJson('/api/physical-verifications?session_id=1')->assertOk()->assertJsonCount(1, 'records');
    }
}
