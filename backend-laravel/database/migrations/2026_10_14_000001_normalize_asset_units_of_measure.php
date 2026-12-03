<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('unit_of_measure')) {
            throw new RuntimeException('The unit of measure reference table must exist before normalization.');
        }

        $tables = ['asset' => 'asset_id', 'asset_batch' => 'asset_batch_id'];
        $units = DB::table('unit_of_measure')->get()->keyBy('unit_of_measure_id');
        $names = [];
        foreach ($units as $unit) {
            $key = mb_strtolower(trim($unit->unit_name));
            if ($key === '' || isset($names[$key])) {
                throw new RuntimeException('Unit names must be nonempty and unambiguous before normalization.');
            }
            $names[$key] = (int) $unit->unit_of_measure_id;
        }

        // Preflight both tables before writing or dropping either column.
        $plans = [];
        $columnsToDrop = [];
        foreach ($tables as $table => $primaryKey) {
            if (!Schema::hasTable($table) || !Schema::hasColumn($table, 'unit_of_measure_id')) {
                throw new RuntimeException("Missing required reference column: {$table}.unit_of_measure_id.");
            }
            $hasName = Schema::hasColumn($table, 'unit_of_measure');
            if ($hasName) {
                $columnsToDrop[] = $table;
            }
            $columns = [$primaryKey, 'unit_of_measure_id'];
            if ($hasName) {
                $columns[] = 'unit_of_measure';
            }
            foreach (DB::table($table)->get($columns) as $row) {
                $name = $hasName ? trim((string) $row->unit_of_measure) : '';
                $unit = $units->get($row->unit_of_measure_id);
                if ($unit) {
                    if ($name !== '' && mb_strtolower($name) !== mb_strtolower(trim($unit->unit_name))) {
                        throw new RuntimeException("Conflicting unit name and ID on {$table} row {$row->$primaryKey}; resolve before dropping the name.");
                    }
                    continue;
                }
                if (!$hasName) {
                    throw new RuntimeException("Unresolved unit reference on {$table} row {$row->$primaryKey}.");
                }
                $name = $name !== '' ? $name : 'unit';
                if (mb_strlen($name) > 50) {
                    throw new RuntimeException("Unit name is too long on {$table} row {$row->$primaryKey}.");
                }
                $plans[] = [$table, $primaryKey, $row->$primaryKey, $name];
            }
        }

        DB::transaction(function () use ($plans, $names, $tables): void {
            foreach ($plans as [$table, $primaryKey, $rowId, $name]) {
                $key = mb_strtolower($name);
                if (!isset($names[$key])) {
                    $names[$key] = DB::table('unit_of_measure')->insertGetId(['unit_name' => $name], 'unit_of_measure_id');
                }
                DB::table($table)->where($primaryKey, $rowId)->update(['unit_of_measure_id' => $names[$key]]);
            }
            foreach ($tables as $table => $primaryKey) {
                $unresolved = DB::table("{$table} as a")
                    ->leftJoin('unit_of_measure as um', 'a.unit_of_measure_id', '=', 'um.unit_of_measure_id')
                    ->whereNull('um.unit_of_measure_id')->exists();
                if ($unresolved) {
                    throw new RuntimeException("Unresolved unit references remain in {$table}; no columns were dropped.");
                }
            }
        });

        // MariaDB DDL commits implicitly. Back up first; a partial DDL run can be retried.
        foreach ($columnsToDrop as $table) {
            Schema::table($table, function (Blueprint $blueprint): void {
                $blueprint->dropColumn('unit_of_measure');
            });
        }
    }

    public function down(): void
    {
        throw new RuntimeException('Forward-only unit normalization: recover original unit text from the pre-cleanup backup using a reviewed recovery procedure.');
    }
};
