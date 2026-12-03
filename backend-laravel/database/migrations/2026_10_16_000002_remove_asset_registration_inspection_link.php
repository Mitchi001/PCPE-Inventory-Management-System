<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('asset', 'registration_inspection_assignment_id')) return;

        // Retain every historical assignment and result through its direct asset link.
        $unsafeAssignment = DB::table('asset as a')
            ->leftJoin('inspection_assignment as ia', 'ia.inspection_assignment_id', '=', 'a.registration_inspection_assignment_id')
            ->whereNotNull('a.registration_inspection_assignment_id')
            ->whereRaw("(ia.asset_id IS NULL OR ia.asset_id <> a.asset_id OR COALESCE(ia.status, '') NOT IN ('Completed', 'Cancelled'))")
            ->exists();
        $unsafeRecord = DB::table('asset as a')
            ->join('inspection_record as ir', 'ir.inspection_assignment_id', '=', 'a.registration_inspection_assignment_id')
            ->whereRaw('(ir.asset_id IS NULL OR ir.asset_id <> a.asset_id)')
            ->exists();
        if ($unsafeAssignment || $unsafeRecord) {
            throw new RuntimeException('Registration inspection history needs review: every linked inspection must be closed and directly reference the same asset. No changes were made.');
        }

        $db = DB::connection();
        if (!in_array($db->getDriverName(), ['mysql', 'mariadb'], true)) {
            throw new RuntimeException('This schema cleanup requires MySQL or MariaDB.');
        }
        $fks = $db->select("SELECT CONSTRAINT_NAME,REFERENCED_TABLE_NAME,REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=? AND TABLE_NAME='asset' AND COLUMN_NAME='registration_inspection_assignment_id' AND REFERENCED_TABLE_NAME IS NOT NULL", [$db->getDatabaseName()]);
        $indexes = $db->select("SELECT INDEX_NAME,NON_UNIQUE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? AND TABLE_NAME='asset' AND COLUMN_NAME='registration_inspection_assignment_id'", [$db->getDatabaseName()]);
        $constraint = 'fk_final_964c209a193b4eda800b';
        if (count($fks) !== 1 || $fks[0]->CONSTRAINT_NAME !== $constraint
            || $fks[0]->REFERENCED_TABLE_NAME !== 'inspection_assignment' || $fks[0]->REFERENCED_COLUMN_NAME !== 'inspection_assignment_id'
            || count($indexes) !== 1 || $indexes[0]->INDEX_NAME !== $constraint || (int) $indexes[0]->NON_UNIQUE !== 1) {
            throw new RuntimeException('Unexpected registration inspection constraints; review schema drift before removing the link.');
        }
        $indexColumns = $db->select("SELECT COLUMN_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? AND TABLE_NAME='asset' AND INDEX_NAME=? ORDER BY SEQ_IN_INDEX", [$db->getDatabaseName(), $constraint]);
        if (array_map(fn ($row) => $row->COLUMN_NAME, $indexColumns) !== ['registration_inspection_assignment_id']) {
            throw new RuntimeException('The registration inspection index also covers other columns; review it before removal.');
        }

        DB::statement('ALTER TABLE `asset` DROP FOREIGN KEY `fk_final_964c209a193b4eda800b`, DROP INDEX `fk_final_964c209a193b4eda800b`, DROP COLUMN `registration_inspection_assignment_id`');
    }

    public function down(): void
    {
        throw new RuntimeException('Forward-only cleanup. Restore the original registration inspection links from the verified pre-migration backup using a reviewed recovery procedure.');
    }
};
