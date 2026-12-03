<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (!in_array(DB::connection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            throw new RuntimeException('Apply the lifecycle assessment simplification on the reviewed MySQL/MariaDB schema.');
        }
        $database = DB::connection()->getDatabaseName();
        $tables = array_map(fn ($row) => $row->TABLE_NAME, DB::select("SELECT TABLE_NAME FROM information_schema.TABLES
            WHERE TABLE_SCHEMA=? AND TABLE_NAME IN ('replacement_rule_latest','asset_lifecycle_assessment','asset_lifecycle_snapshot')", [$database]));
        if (in_array('asset_lifecycle_snapshot', $tables, true)) {
            throw new RuntimeException('An alternate lifecycle assessment table exists. Reconcile it before simplifying.');
        }
        if (in_array('asset_lifecycle_assessment', $tables, true)) {
            if (in_array('replacement_rule_latest', $tables, true)) {
                throw new RuntimeException('Both lifecycle assessment tables exist. Reconcile them before retrying.');
            }
            $columns = array_map(fn ($row) => $row->COLUMN_NAME, DB::select("SELECT COLUMN_NAME FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA=? AND TABLE_NAME='asset_lifecycle_assessment' ORDER BY ORDINAL_POSITION", [$database]));
            $contract = json_decode(file_get_contents(database_path('schema/asset-lifecycle-assessment-v2.json')), true, 512, JSON_THROW_ON_ERROR);
            if ($columns !== array_column($contract['columns'], 'COLUMN_NAME')) {
                throw new RuntimeException('Unexpected or partially applied lifecycle assessment schema. Review it before retrying.');
            }
            return;
        }
        if (!in_array('replacement_rule_latest', $tables, true)) {
            throw new RuntimeException('The reviewed latest lifecycle assessment table is missing.');
        }
        $columns = DB::select("SELECT COLUMN_NAME,COLUMN_TYPE FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA=? AND TABLE_NAME='replacement_rule_latest' AND COLUMN_NAME IN ('property_number','asset_name') ORDER BY ORDINAL_POSITION", [$database]);
        if (array_map(fn ($row) => [$row->COLUMN_NAME, $row->COLUMN_TYPE], $columns)
            !== [['property_number', 'varchar(100)'], ['asset_name', 'varchar(255)']]) {
            throw new RuntimeException('The copied lifecycle identity columns differ from the reviewed schema.');
        }
        // Identity is read from asset/article. All assessment scores, evidence,
        // rule parameters, maintenance periods and recorded history stay intact.
        DB::statement('ALTER TABLE `replacement_rule_latest`
            DROP COLUMN `property_number`, DROP COLUMN `asset_name`,
            RENAME TO `asset_lifecycle_assessment`');
    }

    public function down(): void
    {
        throw new RuntimeException('Restore the verified pre-deployment backup and matching application code to recover copied lifecycle identity values.');
    }
};
