<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\InspectionsController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class InspectionReasonTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT)',
            'CREATE TABLE user_type (user_type_id INTEGER PRIMARY KEY, role TEXT)',
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, status_id INTEGER, location_id INTEGER)',
            'CREATE TABLE location (location_id INTEGER PRIMARY KEY, location_name TEXT, room_name TEXT, building TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, assigned_to_user_id INTEGER, status TEXT, inspection_scope TEXT, reason_for_inspection TEXT, completed_at TEXT, updated_at TEXT)',
            'CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, inspector_user_id INTEGER, inspection_assignment_id INTEGER, inspection_date TEXT, observed_location TEXT, observed_condition_rate_id INTEGER, identity_verified INTEGER, location_verified INTEGER, condition_verified INTEGER, findings TEXT, remarks TEXT, inspection_status TEXT, created_at TEXT, updated_at TEXT, observed_location_id INTEGER)',
            'CREATE TABLE disposal_case (disposal_case_id INTEGER PRIMARY KEY AUTOINCREMENT, asset_id INTEGER, source TEXT, source_reference_id INTEGER, recommended_by_user_id INTEGER, reason TEXT, inspector_findings TEXT, status TEXT, created_at TEXT, updated_at TEXT)',
        ] as $sql) DB::statement($sql);
        (require database_path('migrations-history/pre-baseline/2026_09_26_000001_add_inspection_unserviceable_reason.php'))->up();
        DB::table('user_type')->insert(['user_type_id' => 5, 'role' => 'Inspector']);
        DB::table('user')->insert(['user_id' => 1, 'user_type_id' => 5, 'status_id' => 16]);
        DB::table('asset')->insert(['asset_id' => 1, 'status_id' => 2, 'location_id' => 1]);
        DB::table('location')->insert([['location_id' => 1, 'location_name' => 'Assigned office', 'building' => 'Main'], ['location_id' => 2, 'location_name' => 'Workshop', 'building' => 'Annex']]);
        DB::table('condition_rate')->insert([['condition_rate_id' => 2, 'condition_label' => 'Good'], ['condition_rate_id' => 5, 'condition_label' => 'Unserviceable']]);
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 10, 'asset_id' => 1, 'assigned_to_user_id' => 1, 'status' => 'In Progress', 'inspection_scope' => 'Asset']);
    }

    private function submit(array $changes = [])
    {
        $request = Request::create('/api/inspections', 'POST', array_replace([
            'inspection_assignment_id' => 10, 'inspection_date' => '2026-09-10', 'observed_condition_rate_id' => 5,
            'observed_location_id' => 1,
            'identity_verified' => true, 'location_verified' => true, 'condition_verified' => true,
            'findings' => 'Test print failed', 'remarks' => '',
        ], $changes));
        $session = new \Illuminate\Session\Store('test', new \Illuminate\Session\ArraySessionHandler(120));
        $session->put(['user_id' => 1, 'user_type_id' => 5, 'user_type' => 'Inspector']);
        $request->setLaravelSession($session);
        return (new \ReflectionMethod(InspectionsController::class, 'submit'))->invoke(new InspectionsController, $request);
    }

    public function test_missing_whitespace_and_overlong_reason_are_rejected_without_saving(): void
    {
        foreach ([null, '', " \n\t ", str_repeat('x', 2001)] as $reason) {
            try {
                $this->submit(['unserviceable_reason' => $reason]);
                $this->fail('An invalid reason must be rejected');
            } catch (ValidationException $exception) {
                $this->assertArrayHasKey('unserviceable_reason', $exception->errors());
            }
            $this->assertDatabaseCount('inspection_record', 0);
            $this->assertDatabaseHas('inspection_assignment', ['status' => 'In Progress']);
        }
    }

    public function test_reason_is_saved_separately_and_follows_disposal_referral(): void
    {
        $this->assertSame(200, $this->submit(['unserviceable_reason' => '  Broken paper feed  '])->getStatusCode());
        $saved = DB::table('inspection_record')->first();
        $this->assertSame('Broken paper feed', $saved->unserviceable_reason);
        $this->assertSame('Test print failed', $saved->findings);
        $this->assertSame('', $saved->remarks);
        $assignment = DB::table('inspection_assignment')->first();
        (new \ReflectionMethod(InspectionsController::class, 'createReturnedAssetDisposalCase'))->invoke(new InspectionsController, $assignment, 1, 5, (array) $saved);
        $this->assertDatabaseHas('disposal_case', ['reason' => 'Broken paper feed', 'inspector_findings' => 'Test print failed']);
        DB::connection()->getPdo()->sqliteCreateFunction('CONCAT', fn (...$parts) => implode('', $parts));
        $rows = (new \ReflectionMethod(InspectionsController::class, 'assignmentInspectionRecords'))->invoke(new InspectionsController, 10);
        $this->assertSame('Broken paper feed', $rows[0]->unserviceable_reason);
    }

    public function test_serviceable_inspection_does_not_require_or_retain_an_old_reason(): void
    {
        $this->assertSame(200, $this->submit(['observed_condition_rate_id' => 2, 'unserviceable_reason' => 'Stale reason'])->getStatusCode());
        $this->assertNull(DB::table('inspection_record')->value('unserviceable_reason'));
    }

    public function test_retired_acquisition_inspections_remain_blocked_without_an_asset_registration_link(): void
    {
        foreach ([
            ['inspection_scope' => 'Delivery', 'reason_for_inspection' => 'Delivery acceptance'],
            ['inspection_scope' => 'Asset', 'reason_for_inspection' => 'Verify new asset registration'],
            ['inspection_scope' => 'Asset', 'reason_for_inspection' => 'Verify new asset delivery for PO REF-1'],
        ] as $acquisition) {
            DB::table('inspection_assignment')->where('inspection_assignment_id', 10)->update($acquisition);
            try {
                $this->submit(['observed_condition_rate_id' => 2]);
                $this->fail('Acquisition inspection must remain outside system scope.');
            } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
                $this->assertSame(409, $exception->getStatusCode());
                $this->assertStringContainsString('Acquisition inspection is outside system scope', $exception->getMessage());
            }
            $this->assertDatabaseCount('inspection_record', 0);
            $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => 10, 'status' => 'In Progress']);
        }
    }

    public function test_migration_can_be_replayed_without_inventing_legacy_reasons(): void
    {
        DB::table('inspection_record')->insert(['inspection_id' => 99, 'findings' => 'Legacy findings']);
        (require database_path('migrations-history/pre-baseline/2026_09_26_000001_add_inspection_unserviceable_reason.php'))->up();
        $this->assertNull(DB::table('inspection_record')->where('inspection_id', 99)->value('unserviceable_reason'));
    }

    public function test_registered_observed_location_is_required_and_invalid_values_do_not_save(): void
    {
        foreach ([null, '', 'not-an-id', 999] as $location) {
            try {
                $this->submit(['observed_location_id' => $location, 'observed_condition_rate_id' => 2]);
                $this->fail('A registered observed location must be selected.');
            } catch (ValidationException $exception) {
                $this->assertArrayHasKey('observed_location_id', $exception->errors());
            }
            $this->assertDatabaseCount('inspection_record', 0);
            $this->assertDatabaseHas('inspection_assignment', ['inspection_assignment_id' => 10, 'status' => 'In Progress']);
        }
    }

    public function test_selected_location_is_saved_with_server_snapshot_without_changing_official_asset_assignment(): void
    {
        $this->assertSame(200, $this->submit(['observed_location_id' => 2, 'observed_location' => 'FORGED CLIENT LOCATION', 'observed_condition_rate_id' => 2])->getStatusCode());
        $this->assertDatabaseHas('inspection_record', ['observed_location_id' => 2, 'observed_location' => 'Annex - Workshop']);
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'location_id' => 1]);
        DB::table('location')->where('location_id', 2)->update(['location_name' => 'Renamed workshop', 'building' => 'New building']);
        DB::table('inspection_record')->insert(['inspection_id' => 99, 'inspection_assignment_id' => 10, 'asset_id' => 1, 'observed_location' => 'Historical room label', 'findings' => 'Old record']);
        DB::connection()->getPdo()->sqliteCreateFunction('CONCAT', fn (...$parts) => implode('', $parts));
        $records = collect((new \ReflectionMethod(InspectionsController::class, 'assignmentInspectionRecords'))->invoke(new InspectionsController, 10))->keyBy('inspection_id');
        $this->assertSame('Annex - Workshop', $records->get(1)->observed_location);
        $this->assertSame(2, $records->get(1)->observed_location_id);
        $this->assertNull($records->get(99)->observed_location_id);
        $this->assertSame('Historical room label', $records->get(99)->observed_location);
    }
}
