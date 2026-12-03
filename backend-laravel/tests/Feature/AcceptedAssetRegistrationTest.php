<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class AcceptedAssetRegistrationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-09-13 12:00:00'));
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        // These miniature SQLite fixtures test business behavior. The real MariaDB
        // deployment contract is exercised by the isolated HTTP acceptance suite.
        $this->instance(\App\Services\InspectionSchemaPrerequisites::class,
            new class extends \App\Services\InspectionSchemaPrerequisites {
                public function assertCore(): void {}
            });
        DB::connection()->getPdo()->sqliteCreateFunction('SUBSTRING_INDEX', fn ($value, $delimiter, $count) => substr($value, strrpos($value, $delimiter) + 1), 3);
        DB::connection()->getPdo()->sqliteCreateFunction('regexp', fn ($pattern, $value) => preg_match('~'.$pattern.'~', $value), 2);
        foreach ([
            'user_type' => 'user_type_id INTEGER PRIMARY KEY, role TEXT',
            'user' => 'user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, user_type_id INTEGER, status_id INTEGER',
            'supplier' => 'supplier_id INTEGER PRIMARY KEY, supplier_name TEXT',
            'office' => 'office_id INTEGER PRIMARY KEY, office_name TEXT',
            'location' => 'location_id INTEGER PRIMARY KEY, location_name TEXT, office_id INTEGER',
            'article' => 'article_id INTEGER PRIMARY KEY, article_name TEXT, classification_id INTEGER, is_active INTEGER',
            'classification' => 'classification_id INTEGER PRIMARY KEY, standard_useful_life_years INTEGER',
            'unit_of_measure' => 'unit_of_measure_id INTEGER PRIMARY KEY, unit_name TEXT',
            'condition_rate' => 'condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT',
            'delivery' => 'delivery_id INTEGER PRIMARY KEY AUTOINCREMENT, delivery_code TEXT UNIQUE, supplier_id INTEGER, po_number TEXT, invoice_number TEXT, date_received TEXT',
            'asset_batch' => 'asset_batch_id INTEGER PRIMARY KEY AUTOINCREMENT, delivery_id INTEGER, batch_code TEXT UNIQUE, description TEXT, classification_id INTEGER, article_id INTEGER, fund_source TEXT, has_serial_number INTEGER, quantity_received INTEGER, asset_value REAL, unit_of_measure_id INTEGER',
            'asset' => 'asset_id INTEGER PRIMARY KEY AUTOINCREMENT, property_number TEXT UNIQUE, qr_code_string TEXT, description TEXT, date_acquired TEXT, asset_value REAL, unit_of_measure_id INTEGER, actual_useful_life INTEGER, po_number TEXT, invoice_number TEXT, serial_number TEXT UNIQUE, office_id INTEGER, location_id INTEGER, classification_id INTEGER, article_id INTEGER, fund_source TEXT, supplier_id INTEGER, asset_batch_id INTEGER, condition_rate_id INTEGER, status_id INTEGER, registration_status TEXT, registration_requested_by_user_id INTEGER, registration_submitted_at TEXT, registration_reviewed_at TEXT, registration_remarks TEXT',
        ] as $table => $columns) DB::statement("CREATE TABLE $table ($columns)");
        DB::table('user_type')->insert([['user_type_id' => 2, 'role' => 'Property Custodian'], ['user_type_id' => 5, 'role' => 'Inspector'], ['user_type_id' => 4, 'role' => 'Clerk Inventory']]);
        DB::table('user')->insert([['user_id' => 2, 'first_name' => 'Pat', 'last_name' => 'Custodian', 'user_type_id' => 2, 'status_id' => 16],
            ['user_id' => 5, 'first_name' => 'Ina', 'last_name' => 'Inspector', 'user_type_id' => 5, 'status_id' => 16],
            ['user_id' => 6, 'first_name' => 'Other', 'last_name' => 'Inspector', 'user_type_id' => 5, 'status_id' => 16],
            ['user_id' => 4, 'first_name' => 'Clerk', 'last_name' => 'Inventory', 'user_type_id' => 4, 'status_id' => 16]]);
        DB::table('supplier')->insert(['supplier_id' => 1, 'supplier_name' => 'Supplier']);
        DB::table('office')->insert(['office_id' => 1, 'office_name' => 'Library']);
        DB::table('location')->insert(['location_id' => 1, 'office_id' => 1, 'location_name' => 'Reading room']);
        DB::table('article')->insert(['article_id' => 1, 'article_name' => 'Chair', 'classification_id' => 1, 'is_active' => 1]);
        DB::table('classification')->insert(['classification_id' => 1, 'standard_useful_life_years' => 7]);
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 1, 'unit_name' => 'unit']);
        DB::table('condition_rate')->insert(['condition_rate_id' => 1, 'condition_label' => 'Good']);
        // Required references are supplied by the fixture, never by the HTTP request.
        foreach ([2 => 'Good', 3 => 'Fair', 4 => 'Poor', 5 => 'Unserviceable'] as $id => $label) {
            DB::table('condition_rate')->insert(['condition_rate_id' => $id, 'condition_label' => $label]);
        }
    }

    public function test_custodian_registers_without_inspector_or_acceptance_workflow(): void
    {
        (require database_path('migrations-history/pre-baseline/2026_09_28_000001_add_asset_custody_verification.php'))->up();
        DB::statement('CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, status TEXT)');
        DB::table('user')->whereIn('user_id', [5, 6])->delete();
        $this->withSession(['user_id' => 2, 'user_type_id' => 2, 'user_type' => 'Property Custodian'])
            ->postJson('/api/assets', ['action' => 'save', 'property_number' => 'ACCEPTED-1', 'description' => 'Accepted chair',
                'article_id' => 1, 'classification_id' => 1, 'fund_source' => 'GF', 'date_acquired' => '2026-09-01', 'asset_value' => 5000,
                'office_id' => 1, 'location_id' => 1, 'location_assignment_type' => 'mobile', 'unit_of_measure_id' => 1])->assertOk();
        $this->assertSame('mobile', DB::table('asset')->value('location_assignment_type'));
        $this->assertSame('Registered', DB::table('asset')->value('registration_status'));
        $this->assertSame(0, DB::table('inspection_assignment')->count());
        $this->assertFalse(Schema::hasTable('purchase_order'));
        $this->assertFalse(Schema::hasTable('iar_report'));
    }
    public function test_batch_registration_creates_registered_units_without_assignments(): void
    {
        (require database_path('migrations-history/pre-baseline/2026_09_28_000001_add_asset_custody_verification.php'))->up();
        DB::statement('CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, status TEXT)');
        DB::table('user')->whereIn('user_id', [5, 6])->delete();
        $this->withSession(['user_id' => 2, 'user_type_id' => 2, 'user_type' => 'Property Custodian'])
            ->postJson('/api/assets', ['action' => 'receive_batch', 'description' => 'Accepted chairs', 'quantity' => 2,
                'article_id' => 1, 'classification_id' => 1, 'fund_source' => 'GF', 'date_acquired' => '2026-09-01', 'asset_value' => 5000,
                'supplier_id' => 1, 'po_number' => 'REFERENCE-PO', 'invoice_number' => 'REFERENCE-INV',
                'office_id' => 1, 'location_id' => 1, 'location_assignment_type' => 'fixed', 'unit_of_measure_id' => 1])->assertOk();
        $this->assertSame(2, DB::table('asset')->where('location_assignment_type', 'fixed')->count());
        $this->assertSame(2, DB::table('asset')->where('registration_status', 'Registered')->count());
        $this->assertSame(0, DB::table('inspection_assignment')->count());
        $this->assertSame('REFERENCE-PO', DB::table('delivery')->value('po_number'));
        $this->assertSame('REFERENCE-INV', DB::table('delivery')->value('invoice_number'));
    }
    public function test_asset_registration_uses_the_selected_id_and_rejects_unknown_ids(): void
    {
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 2, 'unit_name' => 'piece']);
        $payload = ['action' => 'save', 'property_number' => 'UNIT-1', 'description' => 'Chair',
            'article_id' => 1, 'classification_id' => 1, 'fund_source' => 'GF', 'date_acquired' => '2026-09-01',
            'asset_value' => 5000, 'office_id' => 1, 'location_id' => 1, 'unit_of_measure_id' => 2,
            'unit_of_measure' => 'incorrect submitted label'];
        $this->withSession(['user_id' => 2, 'user_type_id' => 2, 'user_type' => 'Property Custodian'])
            ->postJson('/api/assets', $payload)->assertOk();
        $this->assertDatabaseHas('asset', ['property_number' => 'UNIT-1', 'unit_of_measure_id' => 2]);
        $this->postJson('/api/assets', array_replace($payload, ['property_number' => 'UNIT-2', 'unit_of_measure_id' => 999]))
            ->assertUnprocessable()->assertJsonValidationErrors('unit_of_measure_id');
        $this->assertDatabaseCount('asset', 1);
        $this->assertFalse(Schema::hasColumn('asset', 'unit_of_measure'));
    }

    public function test_procurement_and_acceptance_routes_are_unavailable(): void
    {
        $routes = collect(app('router')->getRoutes())->map(fn ($route) => $route->uri());
        $this->assertFalse($routes->contains('api/purchase-orders'));
        $this->assertFalse($routes->contains('api/iar-reports'));
    }

    public function test_asset_list_keeps_direct_inspection_summaries_without_a_registration_assignment_column(): void
    {
        $pdo = DB::connection()->getPdo();
        $pdo->sqliteCreateFunction('CONCAT', fn (...$items) => implode('', $items));
        $pdo->sqliteCreateFunction('CONCAT_WS', fn ($separator, ...$items) => implode($separator, array_filter($items, fn ($item) => $item !== null)));
        $pdo->sqliteCreateFunction('NOW', fn () => '2026-09-13 12:00:00');
        foreach ([
            'ALTER TABLE classification ADD COLUMN classification_name TEXT',
            'ALTER TABLE office ADD COLUMN department_id INTEGER',
            'ALTER TABLE location ADD COLUMN room_name TEXT',
            'ALTER TABLE location ADD COLUMN building TEXT',
            'CREATE TABLE department (department_id INTEGER PRIMARY KEY, department_name TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, status_id INTEGER, date_issued TEXT, accountability_document_id INTEGER)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER, accountability_reference_number TEXT)',
            'CREATE TABLE inspection_assignment (inspection_assignment_id INTEGER PRIMARY KEY, asset_id INTEGER, status TEXT, assigned_date TEXT)',
            'CREATE TABLE inspection_record (inspection_id INTEGER PRIMARY KEY, asset_id INTEGER, inspection_assignment_id INTEGER, inspection_date TEXT, observed_condition_rate_id INTEGER, findings TEXT)',
        ] as $sql) DB::statement($sql);
        DB::table('asset')->insert([
            ['asset_id' => 1, 'property_number' => 'LINK-1', 'registration_status' => 'Registered', 'status_id' => 1],
            ['asset_id' => 2, 'property_number' => 'LINK-2', 'registration_status' => 'Registered', 'status_id' => 1],
            ['asset_id' => 3, 'property_number' => 'LINK-3', 'registration_status' => 'Registered', 'status_id' => 1],
        ]);
        DB::table('inspection_assignment')->insert([
            ['inspection_assignment_id' => 10, 'asset_id' => 1, 'status' => 'Completed', 'assigned_date' => '2026-09-01'],
            ['inspection_assignment_id' => 11, 'asset_id' => 1, 'status' => 'Assigned', 'assigned_date' => '2026-09-10'],
            ['inspection_assignment_id' => 20, 'asset_id' => 2, 'status' => 'In Progress', 'assigned_date' => '2026-09-12'],
        ]);
        DB::table('inspection_record')->insert([
            ['inspection_id' => 1, 'asset_id' => 1, 'inspection_assignment_id' => 10, 'inspection_date' => '2026-09-01', 'observed_condition_rate_id' => 3, 'findings' => 'Earlier assessment'],
            ['inspection_id' => 2, 'asset_id' => 1, 'inspection_assignment_id' => 10, 'inspection_date' => '2026-09-02', 'observed_condition_rate_id' => 2, 'findings' => 'Latest direct assessment'],
            ['inspection_id' => 3, 'asset_id' => 2, 'inspection_assignment_id' => 20, 'inspection_date' => '2026-09-12', 'observed_condition_rate_id' => 4, 'findings' => 'Different asset assessment'],
        ]);

        $response = $this->withSession(['user_id' => 2, 'user_type_id' => 2, 'user_type' => 'Property Custodian'])
            ->getJson('/api/assets')->assertOk();
        $assets = collect($response->json('assets'))->keyBy('asset_id');
        $this->assertCount(3, $assets);
        $this->assertSame(11, $assets[1]['active_inspection_assignment_id']);
        $this->assertSame('Assigned', $assets[1]['active_inspection_status']);
        $this->assertSame('2026-09-02', $assets[1]['latest_inspection_date']);
        $this->assertSame('Good', $assets[1]['latest_inspection_condition']);
        $this->assertSame('Latest direct assessment', $assets[1]['latest_inspection_findings']);
        $this->assertSame(20, $assets[2]['active_inspection_assignment_id']);
        $this->assertSame('Different asset assessment', $assets[2]['latest_inspection_findings']);
        $this->assertNull($assets[3]['active_inspection_assignment_id']);
        $this->assertNull($assets[3]['latest_inspection_findings']);
        $this->assertFalse(Schema::hasColumn('asset', 'registration_inspection_assignment_id'));
    }
}
