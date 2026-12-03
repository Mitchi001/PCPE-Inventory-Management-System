<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\InspectionsController;
use Illuminate\Http\Request;
use Illuminate\Session\ArraySessionHandler;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ReportInspectionScopeTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        $pdo = DB::connection()->getPdo();
        $pdo->sqliteCreateFunction('FIELD', fn ($value, ...$items) => array_search($value, $items, true) + 1);
        $pdo->sqliteCreateFunction('CONCAT', fn (...$items) => implode('', $items));
        $pdo->sqliteCreateFunction('CONCAT_WS', fn ($separator, ...$items) => implode($separator, array_filter($items, fn ($item) => $item !== null)));
        foreach ([
            'user' => 'user_id INTEGER PRIMARY KEY, user_type_id INTEGER, status_id INTEGER, first_name TEXT, last_name TEXT',
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'asset' => 'asset_id INTEGER PRIMARY KEY, article_id INTEGER, classification_id INTEGER, office_id INTEGER, location_id INTEGER, condition_rate_id INTEGER, supplier_id INTEGER, property_number TEXT, qr_code_string TEXT, serial_number TEXT, po_number TEXT',
            'article' => 'article_id INTEGER PRIMARY KEY, article_name TEXT',
            'classification' => 'classification_id INTEGER PRIMARY KEY, classification_name TEXT',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT',
            'location' => 'location_id INTEGER PRIMARY KEY, location_name TEXT, room_name TEXT, building TEXT, office_id INTEGER',
            'condition_rate' => 'condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT',
            'supplier' => 'supplier_id INTEGER PRIMARY KEY, supplier_name TEXT',
            'delivery' => 'delivery_id INTEGER PRIMARY KEY, delivery_code TEXT',
            'inspection_assignment' => 'inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, assigned_to_user_id INTEGER, assigned_by_user_id INTEGER, supplier_id INTEGER, delivery_id INTEGER, status TEXT, assigned_date TEXT, inventory_count_id INTEGER, inspection_scope TEXT, reason_for_inspection TEXT',
            'inspection_record' => 'inspection_id INTEGER PRIMARY KEY, inspection_assignment_id INTEGER, asset_id INTEGER, inspector_user_id INTEGER, observed_condition_rate_id INTEGER, inspection_date TEXT, observed_location_id INTEGER',
            'report_inspection_assignment' => 'id INTEGER PRIMARY KEY, report_id INTEGER, inspection_assignment_id INTEGER',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        DB::table('user_type')->insert([['user_type_id' => 2, 'role' => 'Property Custodian'], ['user_type_id' => 5, 'role' => 'Inspector']]);
        DB::table('user')->insert([['user_id' => 1, 'user_type_id' => 5, 'status_id' => 16], ['user_id' => 2, 'user_type_id' => 5, 'status_id' => 16], ['user_id' => 3, 'user_type_id' => 2, 'status_id' => 16]]);
        DB::table('asset')->insert(['asset_id' => 1]);
        DB::table('inspection_assignment')->insert([
            ['inspection_assignment_id' => 11, 'asset_id' => 1, 'assigned_to_user_id' => 1, 'status' => 'Assigned'],
            ['inspection_assignment_id' => 12, 'asset_id' => 1, 'assigned_to_user_id' => 2, 'status' => 'Assigned'],
            ['inspection_assignment_id' => 13, 'asset_id' => 1, 'assigned_to_user_id' => 1, 'status' => 'Completed'],
        ]);
        DB::table('report_inspection_assignment')->insert([
            ['id' => 1, 'report_id' => 7, 'inspection_assignment_id' => 11],
            ['id' => 2, 'report_id' => 7, 'inspection_assignment_id' => 12],
            ['id' => 3, 'report_id' => 8, 'inspection_assignment_id' => 13],
        ]);
        DB::table('inspection_record')->insert([
            ['inspection_id' => 1, 'inspection_assignment_id' => 11, 'asset_id' => 1, 'inspector_user_id' => 1],
            ['inspection_id' => 2, 'inspection_assignment_id' => 12, 'asset_id' => 1, 'inspector_user_id' => 2],
            ['inspection_id' => 3, 'inspection_assignment_id' => 13, 'asset_id' => 1, 'inspector_user_id' => 1],
            ['inspection_id' => 4, 'inspection_assignment_id' => null, 'asset_id' => 1, 'inspector_user_id' => 1],
        ]);
    }

    private function assignments(int $user, ?int $report = null): array
    {
        $request = Request::create('/api/inspections', 'GET', $report ? ['report_id' => $report] : []);
        $session = new Store('test', new ArraySessionHandler(120));
        $session->put(['user_id' => $user, 'user_type_id' => $user === 3 ? 2 : 5]);
        $request->setLaravelSession($session);
        return (new \ReflectionMethod(InspectionsController::class, 'assignmentRows'))->invoke(new InspectionsController, $request);
    }

    private function history(int $user): array
    {
        $request = Request::create('/api/inspections');
        $session = new Store('test', new ArraySessionHandler(120));
        $session->put(['user_id' => $user, 'user_type_id' => $user === 3 ? 2 : 5]);
        $request->setLaravelSession($session);
        return (new \ReflectionMethod(InspectionsController::class, 'historyRows'))->invoke(new InspectionsController, $request, 200);
    }

    public function test_report_link_filters_assignments_without_expanding_inspector_access(): void
    {
        $this->assertSame([11], array_column($this->assignments(1, 7), 'inspection_assignment_id'));
        $this->assertSame([12], array_column($this->assignments(2, 7), 'inspection_assignment_id'));
        $this->assertSame([], $this->assignments(2, 8));
        $this->assertSame([], $this->assignments(1, 999));
        $this->assertEqualsCanonicalizing([11, 13], array_column($this->assignments(1), 'inspection_assignment_id'));
        $this->assertEqualsCanonicalizing([11, 12], array_column($this->assignments(3, 7), 'inspection_assignment_id'));
        $this->assertDatabaseCount('report_inspection_assignment', 3);
    }

    public function test_authorized_committee_assignments_include_report_identity_without_a_scan(): void
    {
        $rows = collect($this->assignments(1))->keyBy('inspection_assignment_id');
        $this->assertSame(7, $rows->get(11)->shared_report_id);
        $this->assertSame(0, $rows->get(11)->group_asset_count);
        $this->assertSame(8, $rows->get(13)->shared_report_id);
        $this->assertNull($rows->get(11)->inventory_count_id);
        $this->assertFalse($rows->has(12));
        $otherInspector = $this->assignments(2);
        $this->assertCount(1, $otherInspector);
        $this->assertSame(7, $otherInspector[0]->shared_report_id);
        DB::table('inspection_assignment')->insert(['inspection_assignment_id' => 14, 'asset_id' => 1, 'assigned_to_user_id' => 1, 'status' => 'Assigned']);
        $this->assertNull(collect($this->assignments(1))->firstWhere('inspection_assignment_id', 14)->shared_report_id);
    }

    public function test_authorized_history_includes_only_its_exact_assignment_report_links(): void
    {
        $rows = collect($this->history(1))->keyBy('inspection_id');
        $this->assertEqualsCanonicalizing([1, 3, 4], $rows->keys()->all());
        $this->assertSame(7, $rows->get(1)->shared_report_id);
        $this->assertSame(8, $rows->get(3)->shared_report_id);
        $this->assertNull($rows->get(4)->shared_report_id);
        $this->assertFalse($rows->has(2));
        $this->assertSame(7, $this->history(2)[0]->shared_report_id);
        $this->assertCount(4, $this->history(3));
    }

    public function test_missing_report_link_registry_preserves_assignment_and_history_access(): void
    {
        DB::statement('DROP TABLE report_inspection_assignment');
        $this->assertEqualsCanonicalizing([11, 13], array_column($this->assignments(1), 'inspection_assignment_id'));
        foreach ([...$this->assignments(1), ...$this->history(1)] as $row) $this->assertNull($row->shared_report_id);
    }

    public function test_assignment_detail_preserves_direct_asset_inspection_history_without_registration_groups(): void
    {
        DB::connection()->getPdo()->sqliteCreateFunction('NOW', fn () => '2026-10-16 12:00:00');
        foreach ([
            'ALTER TABLE asset ADD COLUMN status_id INTEGER',
            'ALTER TABLE asset ADD COLUMN description TEXT',
            'ALTER TABLE asset ADD COLUMN asset_value REAL',
            'ALTER TABLE office ADD COLUMN department_id INTEGER',
            'CREATE TABLE department (department_id INTEGER PRIMARY KEY, department_name TEXT)',
            'CREATE TABLE status (status_id INTEGER PRIMARY KEY, status_label TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER, date_issued TEXT, accountability_document_id INTEGER)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER)',
            'ALTER TABLE inspection_record ADD COLUMN observed_location TEXT',
            'ALTER TABLE inspection_record ADD COLUMN inspection_status TEXT',
            'ALTER TABLE inspection_record ADD COLUMN findings TEXT',
            'ALTER TABLE inspection_record ADD COLUMN remarks TEXT',
            'ALTER TABLE inspection_record ADD COLUMN identity_verified INTEGER',
            'ALTER TABLE inspection_record ADD COLUMN location_verified INTEGER',
            'ALTER TABLE inspection_record ADD COLUMN condition_verified INTEGER',
        ] as $sql) DB::statement($sql);
        DB::table('asset')->insert(['asset_id' => 2]);
        DB::table('office')->insert(['office_id' => 5, 'office_name' => 'Property office']);
        DB::table('location')->insert(['location_id' => 8, 'location_name' => 'Registered workshop', 'building' => 'Annex', 'office_id' => 5]);
        DB::table('asset')->where('asset_id', 1)->update(['location_id' => 8]);
        DB::table('inspection_record')->where('inspection_id', 1)->update(['findings' => 'Current direct inspection', 'observed_location_id' => 8, 'observed_location' => 'Original workshop snapshot']);
        DB::table('inspection_record')->where('inspection_id', 3)->update(['findings' => 'Historical direct inspection', 'observed_location' => 'Legacy free-text room']);
        DB::table('inspection_record')->insert(['inspection_id' => 99, 'asset_id' => 2, 'inspector_user_id' => 1, 'findings' => 'Unrelated asset']);
        $request = Request::create('/api/inspections', 'GET', ['inspection_assignment_id' => 11]);
        $session = new Store('test', new ArraySessionHandler(120));
        $session->put(['user_id' => 1, 'user_type_id' => 5]);
        $request->setLaravelSession($session);

        $response = (new \ReflectionMethod(InspectionsController::class, 'detail'))->invoke(new InspectionsController, $request);
        $this->assertSame(200, $response->getStatusCode());
        $detail = $response->getData(true);
        $this->assertSame(1, $detail['asset']['asset_id']);
        $this->assertSame(8, $detail['asset']['location_id']);
        $this->assertSame('Annex - Registered workshop', $detail['locations'][0]['label']);
        $this->assertSame('Property office', $detail['locations'][0]['office_name']);
        $this->assertSame([], $detail['group_assets']);
        $this->assertSame(0, $detail['assignment']['group_asset_count']);
        $this->assertSame([1], array_column($detail['current_inspections'], 'inspection_id'));
        $this->assertSame('Current direct inspection', $detail['current_inspections'][0]['findings']);
        $this->assertSame('Original workshop snapshot', $detail['current_inspections'][0]['observed_location']);
        $this->assertSame(8, $detail['current_inspections'][0]['observed_location_id']);
        $this->assertEqualsCanonicalizing([2, 3, 4], array_column($detail['previous_inspections'], 'inspection_id'));
        $this->assertSame('Historical direct inspection', collect($detail['previous_inspections'])->firstWhere('inspection_id', 3)['findings']);
        $this->assertSame('Legacy free-text room', collect($detail['previous_inspections'])->firstWhere('inspection_id', 3)['observed_location']);
        $this->assertNull(collect($detail['previous_inspections'])->firstWhere('inspection_id', 3)['observed_location_id']);
        $request->query->set('inspection_assignment_id', 12);
        $unauthorized = (new \ReflectionMethod(InspectionsController::class, 'detail'))->invoke(new InspectionsController, $request);
        $this->assertSame(404, $unauthorized->getStatusCode());
        $this->assertArrayNotHasKey('locations', $unauthorized->getData(true));
    }
}
