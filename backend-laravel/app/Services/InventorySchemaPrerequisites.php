<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/** Checks the deployed inventory contract. Never creates, repairs, seeds or backfills. */
final class InventorySchemaPrerequisites
{
    public function assertCore(): void
    {
        $this->assertTables([
            'inventory_count', 'inventory_count_session', 'inventory_session_office',
            'inventory_session_helper', 'inventory_user_session_join',
        ]);
    }

    public function assertTables(array $tables): void
    {
        $package = database_path('baseline/pcpe-phase1a-v1');
        $message = 'Inventory deployment/schema mismatch. Ask the administrator to verify the pcpe-phase1a-v1 baseline; no automatic repair was attempted.';
        abort_unless(is_file($package.'/manifest.json') && is_file($package.'/schema.json'), 503, $message);
        abort_unless(hash_file('sha256', $package.'/manifest.json') === DatabaseBaselineValidator::MANIFEST_SHA256, 503, $message);
        $manifest = json_decode(file_get_contents($package.'/manifest.json'), true);
        abort_unless(hash_file('sha256', $package.'/schema.json') === ($manifest['files']['schema.json']['sha256'] ?? null), 503, $message);
        $schema = json_decode(file_get_contents($package.'/schema.json'), true);
        $scopeContract = database_path('schema/inventory-session-scope-v2.json');
        abort_unless(is_file($scopeContract), 503, $message.' Install the inventory session scope migration and contract.');
        $contract = json_decode(file_get_contents($scopeContract), true, 512, JSON_THROW_ON_ERROR);
        foreach (['tables', 'columns', 'indexes', 'fks', 'checks'] as $section) {
            $schema[$section] = array_merge(array_values(array_filter($schema[$section],
                fn ($row) => !in_array($row['TABLE_NAME'], ['inventory_count_session', 'inventory_session_office', 'inventory_session_clerk'], true))), $contract[$section]);
        }
        // October 16 metadata corrections; the frozen installation baseline stays unchanged.
        foreach ($schema['columns'] as &$column) {
            if ($column['TABLE_NAME'] === 'user' && $column['COLUMN_NAME'] === 'status_id') $column['COLUMN_DEFAULT'] = '16';
        }
        unset($column);
        $schema['indexes'] = array_values(array_filter($schema['indexes'],
            fn ($row) => $row['TABLE_NAME'] !== 'inventory_count' || $row['INDEX_NAME'] !== 'uq_session_asset'));
        // Reviewed asset changes: normalized units and the retired registration inspection link.
        $removedColumns = ['asset' => ['unit_of_measure', 'registration_inspection_assignment_id'], 'asset_batch' => ['unit_of_measure'], 'replacement_rule_latest' => ['downtime_score', 'downtime_hours_12m']];
        $schema['columns'] = array_values(array_filter($schema['columns'],
            fn ($row) => !in_array($row['COLUMN_NAME'], $removedColumns[$row['TABLE_NAME']] ?? [], true)));
        $ordinals = [];
        foreach ($schema['columns'] as &$column) {
            $column['ORDINAL_POSITION'] = ($ordinals[$column['TABLE_NAME']] ?? 0) + 1;
            $ordinals[$column['TABLE_NAME']] = $column['ORDINAL_POSITION'];
        }
        unset($column);
        // These earlier reviewed increments are also used by report/disposal requests.
        foreach ([['asset_transfer_logs', 'created_at', 8, 'timestamp'], ['asset_transfer_logs', 'updated_at', 9, 'timestamp'], ['disposal_type', 'description', 3, 'text']] as [$table, $name, $ordinal, $type]) {
            $schema['columns'][] = [
                'TABLE_NAME' => $table, 'COLUMN_NAME' => $name, 'ORDINAL_POSITION' => $ordinal,
                'COLUMN_TYPE' => $type, 'IS_NULLABLE' => 'YES', 'COLUMN_DEFAULT' => 'NULL', 'EXTRA' => '',
                'CHARACTER_SET_NAME' => $type === 'text' ? 'utf8mb4' : null,
                'COLLATION_NAME' => $type === 'text' ? 'utf8mb4_general_ci' : null,
                'COLUMN_COMMENT' => '', 'GENERATION_EXPRESSION' => null,
            ];
        }
        $schema['indexes'] = array_values(array_filter($schema['indexes'],
            fn ($row) => $row['TABLE_NAME'] !== 'asset' || $row['INDEX_NAME'] !== 'fk_final_964c209a193b4eda800b'));
        $schema['fks'] = array_values(array_filter($schema['fks'],
            fn ($row) => $row['TABLE_NAME'] !== 'asset' || $row['CONSTRAINT_NAME'] !== 'fk_final_964c209a193b4eda800b'));
        $reportContractPath = database_path('schema/unserviceable-report-workflow-v2.json');
        abort_unless(is_file($reportContractPath), 503, $message.' Install the unified unserviceable report contract.');
        $reportContract = json_decode(file_get_contents($reportContractPath), true, 512, JSON_THROW_ON_ERROR);
        $reportTables = ['shared_unserviceable_reports', 'shared_unserviceable_report_versions', 'unserviceable_reports', 'unserviceable_report_versions', 'report_inspection_assignment'];
        foreach (['tables', 'columns', 'indexes', 'fks', 'checks'] as $section) {
            $schema[$section] = array_merge(array_values(array_filter($schema[$section],
                fn ($row) => !in_array($row['TABLE_NAME'], $reportTables, true))), $reportContract[$section]);
        }
        $inspectionContractPath = database_path('schema/inspection-observed-location-v2.json');
        abort_unless(is_file($inspectionContractPath), 503, $message.' Install the observed inspection location contract.');
        $inspectionContract = json_decode(file_get_contents($inspectionContractPath), true, 512, JSON_THROW_ON_ERROR);
        foreach (['tables', 'columns', 'indexes', 'fks', 'checks'] as $section) {
            $schema[$section] = array_merge(array_values(array_filter($schema[$section],
                fn ($row) => $row['TABLE_NAME'] !== 'inspection_record')), $inspectionContract[$section]);
        }
        $lifecycleContractPath = database_path('schema/asset-lifecycle-assessment-v2.json');
        abort_unless(is_file($lifecycleContractPath), 503, $message.' Install the simplified lifecycle assessment contract.');
        $lifecycleContract = json_decode(file_get_contents($lifecycleContractPath), true, 512, JSON_THROW_ON_ERROR);
        foreach (['tables', 'columns', 'indexes', 'fks', 'checks'] as $section) {
            $schema[$section] = array_merge(array_values(array_filter($schema[$section],
                fn ($row) => !in_array($row['TABLE_NAME'], ['replacement_rule_latest', 'asset_lifecycle_assessment'], true))), $lifecycleContract[$section]);
        }
        $db = DB::connection();
        abort_unless(in_array($db->getDriverName(), ['mysql', 'mariadb'], true), 503, $message);
        $queries = [
            'tables' => "SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
            'columns' => 'SELECT TABLE_NAME,COLUMN_NAME,ORDINAL_POSITION,COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT,EXTRA,CHARACTER_SET_NAME,COLLATION_NAME,COLUMN_COMMENT,GENERATION_EXPRESSION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,ORDINAL_POSITION',
            'indexes' => 'SELECT TABLE_NAME,INDEX_NAME,NON_UNIQUE,SEQ_IN_INDEX,COLUMN_NAME,COLLATION,SUB_PART,NULLABLE,INDEX_TYPE,INDEX_COMMENT FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,INDEX_NAME,SEQ_IN_INDEX',
            'fks' => 'SELECT k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=? AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION',
            'checks' => 'SELECT TABLE_NAME,CONSTRAINT_NAME,CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? ORDER BY TABLE_NAME,CONSTRAINT_NAME',
        ];
        foreach ($tables as $table) {
            abort_unless(in_array($table, array_column($schema['tables'], 'TABLE_NAME'), true), 503, $message);
        }
        foreach ($queries as $section => $sql) {
            $actual = array_map(static fn (object $row): array => (array) $row, $db->select($sql, [$db->getDatabaseName()]));
            foreach ($tables as $table) {
                $select = static fn (array $rows): array => array_values(array_filter($rows, static fn (array $row): bool => $row['TABLE_NAME'] === $table));
                abort_unless($select($actual) === $select($schema[$section]), 503, $message.' Mismatched '.$section.': '.$table.'.');
            }
        }
    }
}
