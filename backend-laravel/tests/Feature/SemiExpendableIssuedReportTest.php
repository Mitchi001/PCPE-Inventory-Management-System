<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class SemiExpendableIssuedReportTest extends TestCase
{
    public function test_report_filters_issuance_events_by_cost_period_and_fund(): void
    {
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        foreach ([
            'CREATE TABLE user (user_id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT)',
            'CREATE TABLE accountability_document (accountability_document_id INTEGER, reference_type TEXT, accountability_reference_number TEXT)',
            'CREATE TABLE issuance (issuance_id INTEGER, accountability_document_id INTEGER, asset_id INTEGER, date_issued TEXT, date_returned TEXT)',
            'CREATE TABLE asset (asset_id INTEGER, article_id INTEGER, description TEXT, property_number TEXT, unit_of_measure_id INTEGER DEFAULT 1, asset_value NUMERIC, fund_source TEXT)',
            'CREATE TABLE article (article_id INTEGER, article_name TEXT)',
        ] as $sql) DB::statement($sql);
        DB::statement('CREATE TABLE unit_of_measure (unit_of_measure_id INTEGER PRIMARY KEY, unit_name TEXT UNIQUE)');
        DB::table('unit_of_measure')->insert(['unit_of_measure_id' => 1, 'unit_name' => 'unit']);
        DB::table('user')->insert(['user_id' => 1]);
        DB::table('accountability_document')->insert([
            ['accountability_document_id' => 1, 'reference_type' => 'ICS', 'accountability_reference_number' => 'ICS-01'],
            ['accountability_document_id' => 2, 'reference_type' => 'PAR', 'accountability_reference_number' => 'PAR-01'],
        ]);
        foreach ([49999.99, 50000, null, 100, 200] as $index => $cost) {
            DB::table('asset')->insert(['asset_id' => $index + 1, 'asset_value' => $cost, 'property_number' => 'P-'.($index + 1), 'fund_source' => $index === 4 ? 'STF' : 'GF']);
        }
        foreach ([
            [1, 1, '2026-09-01 00:00:00', '2026-09-05'],
            [2, 1, '2026-09-10 12:00:00', null],
            [3, 1, '2026-09-10 12:00:00', null],
            [4, 2, '2026-09-10 12:00:00', null],
            [5, 1, '2026-09-30 23:59:59', null],
            [1, 1, '2026-10-01 00:00:00', null],
            [1, 1, '2026-08-31 23:59:59', null],
        ] as $index => [$asset, $document, $date, $returned]) {
            DB::table('issuance')->insert(['issuance_id' => $index + 1, 'asset_id' => $asset, 'accountability_document_id' => $document, 'date_issued' => $date, 'date_returned' => $returned]);
        }
        $url = '/api/reports?mode=semi_expendable_issued&date_from=2026-09-01&date_to=2026-09-30';
        $this->withSession(['user_id' => 1, 'user_type' => 'Property Custodian', 'user_type_id' => 2])
            ->getJson($url)->assertOk()->assertJsonCount(2, 'rows')
            ->assertJsonPath('rows.0.property_number', 'P-1')->assertJsonPath('rows.0.quantity', 1)
            ->assertJsonPath('meta.total_amount', 50199.99);
        $this->getJson($url.'&fund_source=GF')->assertOk()->assertJsonCount(1, 'rows')
            ->assertJsonPath('rows.0.ics_number', 'ICS-01');
        $this->getJson('/api/reports?mode=semi_expendable_issued&date_from=2026-10-01&date_to=2026-09-01')->assertUnprocessable();
        $this->getJson('/api/reports?mode=semi_expendable_issued')->assertUnprocessable();
        $this->withSession(['user_id' => 1, 'user_type' => 'End User', 'user_type_id' => 3])->getJson($url)->assertForbidden();
    }
}
