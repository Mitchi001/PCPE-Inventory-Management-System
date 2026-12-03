<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (!in_array(DB::connection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            throw new RuntimeException('Apply the observed inspection location migration on the reviewed MySQL/MariaDB schema.');
        }

        $database = DB::connection()->getDatabaseName();
        $column = DB::selectOne("SELECT COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA=? AND TABLE_NAME='inspection_record' AND COLUMN_NAME='observed_location_id'", [$database]);
        $index = DB::select("SELECT COLUMN_NAME,NON_UNIQUE,SEQ_IN_INDEX,SUB_PART FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA=? AND TABLE_NAME='inspection_record' AND INDEX_NAME='idx_inspection_record_observed_location' ORDER BY SEQ_IN_INDEX", [$database]);
        $foreign = DB::select("SELECT k.TABLE_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.UPDATE_RULE,r.DELETE_RULE
            FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
            ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
            WHERE k.TABLE_SCHEMA=? AND k.CONSTRAINT_NAME='fk_inspection_record_observed_location'", [$database]);

        if ($column || $index || $foreign) {
            if (!$column || $column->COLUMN_TYPE !== 'int(11)' || $column->IS_NULLABLE !== 'YES'
                || !in_array($column->COLUMN_DEFAULT, [null, 'NULL'], true)
                || count($index) !== 1 || $index[0]->COLUMN_NAME !== 'observed_location_id'
                || (int) $index[0]->NON_UNIQUE !== 1 || $index[0]->SUB_PART !== null
                || count($foreign) !== 1 || $foreign[0]->TABLE_NAME !== 'inspection_record'
                || $foreign[0]->COLUMN_NAME !== 'observed_location_id' || $foreign[0]->REFERENCED_TABLE_NAME !== 'location'
                || $foreign[0]->REFERENCED_COLUMN_NAME !== 'location_id'
                || $foreign[0]->UPDATE_RULE !== 'CASCADE' || $foreign[0]->DELETE_RULE !== 'SET NULL') {
                throw new RuntimeException('Unexpected or partially applied observed inspection location schema. Review it before retrying.');
            }
            return;
        }

        // Existing text is a historical observation. Do not infer a location ID
        // from an old description or from the asset's current assigned location.
        DB::statement('ALTER TABLE `inspection_record`
            ADD COLUMN `observed_location_id` int(11) DEFAULT NULL,
            ADD INDEX `idx_inspection_record_observed_location` (`observed_location_id`),
            ADD CONSTRAINT `fk_inspection_record_observed_location` FOREIGN KEY (`observed_location_id`)
                REFERENCES `location` (`location_id`) ON UPDATE CASCADE ON DELETE SET NULL');
    }

    public function down(): void
    {
        throw new RuntimeException('Restore the verified pre-deployment backup and matching application code to remove observed location selections.');
    }
};
