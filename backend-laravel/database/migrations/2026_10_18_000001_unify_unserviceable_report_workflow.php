<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const RETIRED = 'unserviceable_reports_retired_20261018';

    public function up(): void
    {
        if (!in_array(DB::connection()->getDriverName(), ['mysql', 'mariadb'], true)) {
            throw new RuntimeException('Report consolidation requires MySQL or MariaDB.');
        }
        if (Schema::hasTable('shared_unserviceable_reports')) {
            if (!Schema::hasTable('unserviceable_reports') || !Schema::hasTable('shared_unserviceable_report_versions')
                || Schema::hasTable('unserviceable_report_versions') || Schema::hasTable(self::RETIRED)
                || !Schema::hasColumns('unserviceable_reports', ['form_type', 'as_at'])
                || !Schema::hasColumns('shared_unserviceable_reports', ['status', 'version', 'snapshot'])) {
                throw new RuntimeException('Unexpected report schema; review it before consolidation.');
            }
            $this->assertEmptyAndUnreferenced('unserviceable_reports');
            // Move the empty standalone table aside and retain every workflow ID,
            // snapshot, version and inspection FK in one atomic rename operation.
            DB::statement('RENAME TABLE `unserviceable_reports` TO `'.self::RETIRED.'`, `shared_unserviceable_reports` TO `unserviceable_reports`, `shared_unserviceable_report_versions` TO `unserviceable_report_versions`');
        }
        if (Schema::hasTable('shared_unserviceable_report_versions')
            || !Schema::hasTable('unserviceable_reports') || !Schema::hasTable('unserviceable_report_versions')
            || !Schema::hasColumns('unserviceable_reports', ['status', 'version', 'snapshot'])) {
            throw new RuntimeException('The unified workflow tables are incomplete; preserve the backup and review the deployment.');
        }
        $this->renameIndex('unserviceable_reports', 'shared_unserviceable_reports_report_number_unique', 'unserviceable_reports_report_number_unique', ['report_number']);
        $this->renameIndex('unserviceable_report_versions', 'shared_unserviceable_report_versions_report_id_version_unique', 'unserviceable_report_versions_report_id_version_unique', ['report_id', 'version']);
        if (Schema::hasTable(self::RETIRED)) {
            // Recheck after RENAME as well: never discard a late standalone insert.
            $this->assertEmptyAndUnreferenced(self::RETIRED);
            Schema::drop(self::RETIRED);
        }
    }

    private function assertEmptyAndUnreferenced(string $table): void
    {
        if (DB::table($table)->exists()) {
            throw new RuntimeException('Standalone reports contain saved data. Preserve them and prepare an explicit report import before consolidation.');
        }
        $incoming = DB::selectOne('SELECT COUNT(*) AS total FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=? AND REFERENCED_TABLE_NAME=?', [DB::connection()->getDatabaseName(), $table]);
        if ((int) $incoming->total !== 0) {
            throw new RuntimeException('Standalone reports have referencing foreign keys; review those references before consolidation.');
        }
    }

    private function renameIndex(string $table, string $old, string $new, array $columns): void
    {
        $rows = DB::select('SELECT DISTINCT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND INDEX_NAME IN (?,?)', [DB::connection()->getDatabaseName(), $table, $old, $new]);
        $names = array_map(fn ($row) => $row->INDEX_NAME, $rows);
        if ($names !== [$new] && $names !== [$old]) throw new RuntimeException('Unexpected report index definitions: '.$table);
        $definition = collect(DB::select('SELECT COLUMN_NAME,NON_UNIQUE,SUB_PART FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? AND TABLE_NAME=? AND INDEX_NAME=? ORDER BY SEQ_IN_INDEX', [DB::connection()->getDatabaseName(), $table, $names[0]]));
        if ($definition->pluck('COLUMN_NAME')->all() !== $columns || $definition->contains(fn ($row) => (int) $row->NON_UNIQUE !== 0 || $row->SUB_PART !== null)) {
            throw new RuntimeException('Unexpected report uniqueness definition: '.$table);
        }
        if ($names === [$new]) return;
        // MariaDB 10.4 has no RENAME INDEX. Replace it within one ALTER so its
        // uniqueness and FK-supporting column coverage remain in place.
        DB::statement('ALTER TABLE `'.$table.'` DROP INDEX `'.$old.'`, ADD UNIQUE INDEX `'.$new.'` (`'.implode('`,`', $columns).'`)');
    }

    public function down(): void
    {
        throw new RuntimeException('Forward-only report consolidation. Restore the original table names and standalone schema using the verified pre-migration backup and a reviewed recovery procedure.');
    }
};
