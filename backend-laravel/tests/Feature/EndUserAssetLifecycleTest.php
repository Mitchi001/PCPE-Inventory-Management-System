<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class EndUserAssetLifecycleTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        // Match the production MySQL function on SQLite versions predating CONCAT_WS.
        DB::connection()->getPdo()->sqliteCreateFunction('CONCAT_WS', fn ($separator, ...$values) => implode($separator, array_filter($values, fn ($value) => $value !== null)));
        foreach ([
            'CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, article_id INTEGER, property_number TEXT, description TEXT, fund_source TEXT, asset_value DECIMAL, unit_of_measure_id INTEGER DEFAULT 1, serial_number TEXT, asset_image TEXT, date_acquired TEXT, classification_id INTEGER, qr_code_string TEXT, office_id INTEGER, location_id INTEGER, supplier_id INTEGER, condition_rate_id INTEGER, status_id INTEGER, actual_useful_life INTEGER)',
            'CREATE TABLE issuance (issuance_id INTEGER PRIMARY KEY, asset_id INTEGER, accountability_document_id INTEGER, date_issued TEXT, date_returned TEXT, status_id INTEGER, issued_condition_rate_id INTEGER, returned_condition_rate_id INTEGER, remarks TEXT)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER PRIMARY KEY, issued_to_user_id INTEGER, issued_by_user_id INTEGER, reference_type TEXT, accountability_reference_number TEXT)',
            'CREATE TABLE article (article_id INTEGER PRIMARY KEY, article_name TEXT)',
            'CREATE TABLE classification (classification_id INTEGER PRIMARY KEY, classification_name TEXT, standard_useful_life_years INTEGER)',
            'CREATE TABLE condition_rate (condition_rate_id INTEGER PRIMARY KEY, condition_label TEXT)',
            'CREATE TABLE status (status_id INTEGER PRIMARY KEY, status_label TEXT)',
            'CREATE TABLE office (office_id INTEGER PRIMARY KEY, office_name TEXT, department_id INTEGER)',
            'CREATE TABLE department (department_id INTEGER PRIMARY KEY, department_name TEXT)',
            'CREATE TABLE location (location_id INTEGER PRIMARY KEY, building TEXT, location_name TEXT, room_name TEXT)',
            'CREATE TABLE supplier (supplier_id INTEGER PRIMARY KEY, supplier_name TEXT)',
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT)',
        ] as $sql) DB::statement($sql);
        DB::statement('CREATE TABLE unit_of_measure (unit_of_measure_id INTEGER PRIMARY KEY, unit_name TEXT UNIQUE)');
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 1, 'unit_name' => 'unit']);
        DB::table('asset')->insert(['asset_id' => 1, 'article_id' => 1, 'classification_id' => 1, 'condition_rate_id' => 1, 'status_id' => 2, 'actual_useful_life' => 0, 'date_acquired' => '2026-02-24']);
        DB::table('article')->insert(['article_id' => 1, 'article_name' => 'Laptop']);
        DB::table('classification')->insert(['classification_id' => 1, 'classification_name' => 'ICT Equipment', 'standard_useful_life_years' => 6]);
        DB::table('accountability_document')->insert(['accountability_document_id' => 1, 'issued_to_user_id' => 2]);
        DB::table('issuance')->insert(['issuance_id' => 1, 'asset_id' => 1, 'accountability_document_id' => 1, 'status_id' => 2]);
    }

    public function test_unit_name_comes_from_the_reference_and_reflects_a_rename(): void
    {
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 2, 'unit_name' => 'set']);
        DB::table('asset')->update(['unit_of_measure_id' => 2]);
        $this->withSession(['user_id' => 2, 'user_type' => 'End User', 'user_type_id' => 3])
            ->getJson('/api/issuance?end_user_id=2')->assertOk()->assertJsonPath('0.unit_of_measure', 'set');
        DB::table('unit_of_measure')->where('unit_of_measure_id', 2)->update(['unit_name' => 'pair']);
        $this->getJson('/api/issuance?end_user_id=2')->assertOk()->assertJsonPath('0.unit_of_measure', 'pair');
    }

    public function test_end_user_receives_recorded_assessment_and_its_useful_life_basis(): void
    {
        DB::statement('CREATE TABLE asset_lifecycle_assessment (asset_id INTEGER PRIMARY KEY, useful_life_years INTEGER, risk_level TEXT, triggered_rules_json TEXT, recommendation TEXT, maintenance_count_12m INTEGER, last_physical_count_date TEXT)');
        DB::table('asset_lifecycle_assessment')->insert([
            'asset_id' => 1, 'useful_life_years' => 8, 'risk_level' => 'critical_condition',
            'triggered_rules_json' => '["Poor condition"]', 'recommendation' => 'Prioritize technical inspection.',
            'maintenance_count_12m' => 2, 'last_physical_count_date' => '2026-08-01',
        ]);
        $this->withSession(['user_id' => 2, 'user_type' => 'End User', 'user_type_id' => 3])
            ->getJson('/api/issuance?end_user_id=2')->assertOk()
            ->assertJsonPath('0.useful_life_years', 8)
            ->assertJsonPath('0.risk_level', 'critical_condition')
            ->assertJsonPath('0.triggered_rules_json', '["Poor condition"]')
            ->assertJsonPath('0.recommendation', 'Prioritize technical inspection.')
            ->assertJsonPath('0.last_physical_count_date', '2026-08-01');
        $this->getJson('/api/issuance?end_user_id=3')->assertForbidden();
    }

    public function test_missing_snapshot_keeps_unknown_history_and_uses_classification_life(): void
    {
        $this->withSession(['user_id' => 2, 'user_type' => 'End User', 'user_type_id' => 3])
            ->getJson('/api/issuance?end_user_id=2')->assertOk()
            ->assertJsonPath('0.useful_life_years', 6)
            ->assertJsonPath('0.risk_level', '')
            ->assertJsonPath('0.triggered_rules_json', null)
            ->assertJsonPath('0.recommendation', null)
            ->assertJsonPath('0.maintenance_count_12m', null)
            ->assertJsonPath('0.last_physical_count_date', null);
    }
}
