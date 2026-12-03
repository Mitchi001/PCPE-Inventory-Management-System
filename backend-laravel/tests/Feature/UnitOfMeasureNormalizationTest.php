<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class UnitOfMeasureNormalizationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');
        DB::statement('CREATE TABLE unit_of_measure (unit_of_measure_id INTEGER PRIMARY KEY AUTOINCREMENT, unit_name TEXT UNIQUE)');
        DB::statement('CREATE TABLE asset (asset_id INTEGER PRIMARY KEY, property_number TEXT, unit_of_measure TEXT, unit_of_measure_id INTEGER)');
        DB::statement('CREATE TABLE asset_batch (asset_batch_id INTEGER PRIMARY KEY, quantity_received INTEGER, unit_of_measure TEXT, unit_of_measure_id INTEGER)');
        DB::table('unit_of_measure')->insert([
            ['unit_of_measure_id' => 1, 'unit_name' => 'unit'],
            ['unit_of_measure_id' => 2, 'unit_name' => 'piece'],
        ]);
    }

    private function migration(): object
    {
        return require database_path('migrations/2026_10_14_000001_normalize_asset_units_of_measure.php');
    }

    public function test_backfills_both_tables_and_preserves_units_and_other_values(): void
    {
        DB::table('asset')->insert([
            ['asset_id' => 1, 'property_number' => 'P1', 'unit_of_measure' => 'piece', 'unit_of_measure_id' => 2],
            ['asset_id' => 2, 'property_number' => 'P2', 'unit_of_measure' => ' PIECE ', 'unit_of_measure_id' => null],
            ['asset_id' => 3, 'property_number' => 'P3', 'unit_of_measure' => 'bundle', 'unit_of_measure_id' => null],
            ['asset_id' => 4, 'property_number' => 'P4', 'unit_of_measure' => '', 'unit_of_measure_id' => null],
        ]);
        DB::table('asset_batch')->insert(['asset_batch_id' => 1, 'quantity_received' => 4, 'unit_of_measure' => 'bundle', 'unit_of_measure_id' => null]);
        DB::statement('CREATE TABLE saved_forms (payload TEXT)');
        $saved = '{"items":[{"unit":"original label"}]}';
        DB::table('saved_forms')->insert(['payload' => $saved]);
        $this->migration()->up();
        $this->assertFalse(Schema::hasColumn('asset', 'unit_of_measure'));
        $this->assertFalse(Schema::hasColumn('asset_batch', 'unit_of_measure'));
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'property_number' => 'P1', 'unit_of_measure_id' => 2]);
        $this->assertDatabaseHas('asset', ['asset_id' => 2, 'property_number' => 'P2', 'unit_of_measure_id' => 2]);
        $bundleId = DB::table('unit_of_measure')->where('unit_name', 'bundle')->value('unit_of_measure_id');
        $this->assertNotNull($bundleId);
        $this->assertDatabaseHas('asset', ['asset_id' => 3, 'property_number' => 'P3', 'unit_of_measure_id' => $bundleId]);
        $this->assertDatabaseHas('asset_batch', ['asset_batch_id' => 1, 'quantity_received' => 4, 'unit_of_measure_id' => $bundleId]);
        $this->assertDatabaseHas('asset', ['asset_id' => 4, 'property_number' => 'P4', 'unit_of_measure_id' => 1]);
        $this->assertSame($saved, DB::table('saved_forms')->value('payload'));
        $before = DB::table('asset')->get();
        $this->migration()->up();
        $this->assertEquals($before, DB::table('asset')->get());
        $this->assertDatabaseCount('unit_of_measure', 3);
    }

    public function test_conflicting_reference_in_either_table_stops_before_any_writes(): void
    {
        DB::table('asset')->insert(['asset_id' => 1, 'unit_of_measure' => 'new custom unit', 'unit_of_measure_id' => null]);
        DB::table('asset_batch')->insert(['asset_batch_id' => 1, 'unit_of_measure' => 'piece', 'unit_of_measure_id' => 1]);
        try {
            $this->migration()->up();
            $this->fail('Conflicting unit assignments must stop normalization.');
        } catch (\RuntimeException $exception) {
            $this->assertStringContainsString('Conflicting unit name and ID on asset_batch', $exception->getMessage());
        }
        $this->assertTrue(Schema::hasColumn('asset', 'unit_of_measure'));
        $this->assertTrue(Schema::hasColumn('asset_batch', 'unit_of_measure'));
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'unit_of_measure_id' => null]);
        $this->assertDatabaseCount('unit_of_measure', 2);
    }

    public function test_partial_column_removal_can_be_completed_without_changing_assignments(): void
    {
        DB::table('asset')->insert(['asset_id' => 1, 'unit_of_measure_id' => 2]);
        DB::table('asset_batch')->insert(['asset_batch_id' => 1, 'unit_of_measure' => 'piece', 'unit_of_measure_id' => 2]);
        Schema::table('asset', fn ($table) => $table->dropColumn('unit_of_measure'));
        $this->migration()->up();
        $this->assertFalse(Schema::hasColumn('asset_batch', 'unit_of_measure'));
        $this->assertDatabaseHas('asset', ['asset_id' => 1, 'unit_of_measure_id' => 2]);
        $this->assertDatabaseHas('asset_batch', ['asset_batch_id' => 1, 'unit_of_measure_id' => 2]);
    }
}
