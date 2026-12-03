<?php
namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ReportCutoffTest extends TestCase
{
    public function test_report_uses_selected_year_for_scans_acquisitions_and_disposals(): void
    {
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::connection()->getPdo()->sqliteCreateFunction('CONCAT', fn (...$parts) => implode('', $parts));
        DB::connection()->getPdo()->sqliteCreateFunction('NOW', fn () => '2026-09-06');
        foreach ([
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER, issued_to_user_id INTEGER)',
            'CREATE TABLE issuance (issuance_id INTEGER, accountability_document_id INTEGER, asset_id INTEGER, date_issued TEXT, date_returned TEXT)',
            'CREATE TABLE asset (asset_id INTEGER, article_id INTEGER, description TEXT, property_number TEXT, unit_of_measure_id INTEGER DEFAULT 1, asset_value INTEGER, classification_id INTEGER, fund_source TEXT, condition_rate_id INTEGER, office_id INTEGER, date_acquired TEXT)',
            'CREATE TABLE article (article_id INTEGER, article_name TEXT)',
            'CREATE TABLE classification (classification_id INTEGER, classification_name TEXT)',
            'CREATE TABLE condition_rate (condition_rate_id INTEGER, condition_label TEXT)',
            'CREATE TABLE office (office_id INTEGER, office_name TEXT, department_id INTEGER)',
            'CREATE TABLE department (department_id INTEGER, department_name TEXT)',
            'CREATE TABLE inventory_count (inventory_count_id INTEGER, asset_id INTEGER, observed_condition_rate_id INTEGER, scanned_at TEXT)',
            'CREATE TABLE disposal (asset_id INTEGER, date_disposed TEXT)',
        ] as $sql) DB::statement($sql);
        DB::statement('CREATE TABLE unit_of_measure (unit_of_measure_id INTEGER PRIMARY KEY, unit_name TEXT UNIQUE)');
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 1, 'unit_name' => 'unit']);
        DB::table('user')->insert(['user_id' => 1]);
        DB::table('asset')->insert([
            ['asset_id' => 1, 'date_acquired' => '2024-01-01', 'property_number' => 'OLD', 'asset_value' => 100000],
            ['asset_id' => 2, 'date_acquired' => '2026-01-01', 'property_number' => 'NEW', 'asset_value' => 200000],
            ['asset_id' => 3, 'date_acquired' => '2024-01-01', 'property_number' => 'DISPOSED', 'asset_value' => 300000],
        ]);
        DB::table('inventory_count')->insert([
            ['inventory_count_id' => 1, 'asset_id' => 1, 'scanned_at' => '2025-06-01'],
            ['inventory_count_id' => 2, 'asset_id' => 2, 'scanned_at' => '2026-06-01'],
        ]);
        DB::table('disposal')->insert(['asset_id' => 3, 'date_disposed' => '2026-03-01']);
        $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->getJson('/api/reports?mode=physical_count_ppe&year=2025')->assertOk()
            ->assertJsonCount(2, 'rows')->assertJsonPath('meta.total_physical_count_quantity', 0)->assertJsonPath('meta.total_value', 400000);
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026')->assertOk()
            ->assertJsonCount(2, 'rows')->assertJsonPath('meta.total_physical_count_quantity', 0)->assertJsonPath('meta.total_value', 300000);
        DB::table('asset')->insert([
            ['asset_id' => 4, 'date_acquired' => '2024-01-01', 'property_number' => 'ICS-LIMIT', 'asset_value' => 49999],
            ['asset_id' => 5, 'date_acquired' => '2024-01-01', 'property_number' => 'PPE-LIMIT', 'asset_value' => 50000],
        ]);
        $rpcsp = $this->getJson('/api/reports?mode=physical_count_rpcsp&year=2025')->assertOk()
            ->assertJsonCount(1, 'rows')->assertJsonPath('meta.total_physical_count_quantity', 0);
        $this->assertEquals(['ICS-LIMIT'], array_column($rpcsp->json('rows'), 'property_number'));
        $ppe = $this->getJson('/api/reports?mode=physical_count_ppe&year=2025')->assertOk()
            ->assertJsonCount(3, 'rows')->assertJsonPath('meta.total_value', 450000);
        $this->assertEqualsCanonicalizing(['OLD', 'DISPOSED', 'PPE-LIMIT'], array_column($ppe->json('rows'), 'property_number'));
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026&search=PPE-LIMIT')->assertOk()
            ->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.unit_value', 50000);
        $this->getJson('/api/reports?mode=physical_count_ppe&year=2026&search=ICS-LIMIT')->assertOk()
            ->assertJsonCount(0, 'rows')->assertJsonPath('meta.total_value', 0);
        $this->getJson('/api/reports?mode=physical_count_rpcsp&year=2026&search=ICS-LIMIT')->assertOk()
            ->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.unit_value', 49999)
            ->assertJsonPath('rows.0.quantity_physical_count', null)->assertJsonPath('rows.0.shortage_value', null);
    }
}
