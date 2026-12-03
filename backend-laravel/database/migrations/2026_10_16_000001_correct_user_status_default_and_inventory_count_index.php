<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        [$default, $hasDuplicate] = $this->preflight();
        if (DB::table('status')->where('status_id', 16)->value('status_label') !== 'Active') {
            throw new RuntimeException('Status 16 must identify Active before changing the account default.');
        }

        // Change metadata only. Existing account statuses and nullable columns stay intact.
        if ($default !== '16') DB::statement('ALTER TABLE `user` ALTER COLUMN `status_id` SET DEFAULT 16');
        if ($hasDuplicate) DB::statement('ALTER TABLE `inventory_count` DROP INDEX `uq_session_asset`');
    }

    public function down(): void
    {
        [$default, $hasDuplicate] = $this->preflight();
        if (!DB::table('status')->where('status_id', 11)->exists()) {
            throw new RuntimeException('Status 11 is required to restore the previous account default.');
        }
        if (!$hasDuplicate) DB::statement('ALTER TABLE `inventory_count` ADD UNIQUE INDEX `uq_session_asset` (`inventory_count_session_id`, `asset_id`)');
        if ($default !== '11') DB::statement('ALTER TABLE `user` ALTER COLUMN `status_id` SET DEFAULT 11');
    }

    /** Validate both changes before DDL; accept the completed state for safe retries. */
    private function preflight(): array
    {
        $db = DB::connection();
        if (!in_array($db->getDriverName(), ['mysql', 'mariadb'], true)) {
            throw new RuntimeException('This metadata correction requires MySQL or MariaDB.');
        }
        $column = $db->selectOne("SELECT COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='user' AND COLUMN_NAME='status_id'", [$db->getDatabaseName()]);
        $default = (string) ($column->COLUMN_DEFAULT ?? '');
        if (!in_array($default, ['11', '16'], true)) {
            throw new RuntimeException('Unexpected user.status_id default; review schema drift before proceeding.');
        }
        $indexes = collect($db->select("SELECT INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME,SUB_PART,INDEX_TYPE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? AND TABLE_NAME='inventory_count' AND INDEX_NAME IN ('unique_session_asset','uq_session_asset') ORDER BY INDEX_NAME,SEQ_IN_INDEX", [$db->getDatabaseName()]))->groupBy('INDEX_NAME');
        foreach (['unique_session_asset', 'uq_session_asset'] as $name) {
            $rows = $indexes->get($name, collect());
            if ($name === 'uq_session_asset' && $rows->isEmpty()) continue;
            if ($rows->pluck('COLUMN_NAME')->all() !== ['inventory_count_session_id', 'asset_id']
                || $rows->contains(fn ($row) => (int) $row->NON_UNIQUE !== 0 || $row->SUB_PART !== null || $row->INDEX_TYPE !== 'BTREE')) {
                throw new RuntimeException('Unexpected inventory_count index definition: '.$name);
            }
        }

        return [$default, $indexes->has('uq_session_asset')];
    }
};
