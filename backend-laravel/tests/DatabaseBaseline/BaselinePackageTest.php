<?php

namespace Tests\DatabaseBaseline;

use PHPUnit\Framework\TestCase;

/** Package-only tests: no Laravel bootstrap, connection, installer or migration execution. */
final class BaselinePackageTest extends TestCase
{
    private const COUNTS = [
        'tables' => 58, 'columns' => 542, 'primary_keys' => 58,
        'unique_indexes' => 30, 'ordinary_indexes' => 144,
        'foreign_keys' => 148, 'check_constraints' => 4,
    ];

    private const TIMESTAMPS = [
        'inventory_helper_invitation' => 'expires_at',
        'asset_lifecycle_review' => 'created_at',
        'inventory_physical_verification' => 'recorded_at',
        'inventory_report_snapshots' => 'created_at',
        'issuance_form_snapshots' => 'created_at',
        'lifecycle_rule_version' => 'created_at',
        'return_receipts' => 'created_at',
        'shared_unserviceable_report_versions' => 'created_at',
        'unserviceable_reports' => 'created_at',
    ];

    private function path(string $file): string
    {
        return dirname(__DIR__, 2).'/database/baseline/pcpe-phase1a-v1/'.$file;
    }

    private function json(string $file): array
    {
        return json_decode(file_get_contents($this->path($file)), true, 512, JSON_THROW_ON_ERROR);
    }

    /** @return array<string, string> */
    private function sqlTables(): array
    {
        preg_match_all('/^CREATE TABLE `([^`]+)` \(\n.*?^\) ENGINE=[^\n;]+;/ms',
            file_get_contents($this->path('schema.sql')), $matches, PREG_SET_ORDER);
        $tables = [];
        foreach ($matches as $match) {
            self::assertArrayNotHasKey($match[1], $tables, 'Duplicate CREATE TABLE');
            $tables[$match[1]] = substr($match[0], 0, -1);
        }
        return $tables;
    }

    public function test_package_files_and_manifest_integrity(): void
    {
        $names = array_map('basename', glob($this->path('*')));
        sort($names);
        self::assertSame(['README.md', 'manifest.json', 'reference-data.json', 'schema.json', 'schema.sql'], $names);
        $manifest = $this->json('manifest.json');
        self::assertSame('pcpe-phase1a-v1', $manifest['baseline_id']);
        self::assertSame(self::COUNTS, $manifest['expected_counts']);
        self::assertSame('10.4.32-MariaDB', $manifest['mariadb_version']);
        self::assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2}T/', $manifest['generated_at']);
        self::assertSame('3164baa2cec1f3caa04b541a431901581a132bf4a3cc0bb1b2f5376c7ac34621',
            $manifest['source_provenance']['original_schema_sha256']);
        self::assertTrue($manifest['source_provenance']['production_metadata_matches_approved_baseline']);
        $hashed = array_keys($manifest['files']);
        sort($hashed);
        self::assertSame(['README.md', 'reference-data.json', 'schema.json', 'schema.sql'], $hashed);
        foreach ($manifest['files'] as $file => $integrity) {
            self::assertSame($integrity['sha256'], hash_file('sha256', $this->path($file)), $file);
            self::assertSame($integrity['bytes'], filesize($this->path($file)), $file);
        }
    }

    public function test_exact_table_set_and_sql_json_definitions_match(): void
    {
        $expected = explode(' ', 'accountability_document article asset asset_batch asset_component asset_disposal_plan asset_lifecycle_review asset_maintenance_log asset_return asset_transfer_logs asset_transfer_request audit_trail classification condition_rate delivery department disposal disposal_case disposal_type fund_source inspection_assignment inspection_record inventory_count inventory_count_session inventory_helper_invitation inventory_helper_scope_member inventory_helper_session_scope inventory_physical_verification inventory_report_snapshots inventory_rescan inventory_session_clerk inventory_session_helper inventory_user_session_join inventory_year_count issuance issuance_form_snapshots lifecycle_notification lifecycle_rule_version location notification office replacement_rule_latest report_inspection_assignment return_receipts return_receipt_sequences scanner_api_token shared_unserviceable_reports shared_unserviceable_report_versions status supplier system_settings transaction_type unit_of_measure unserviceable_reports user user_feature_permission user_type user_type_feature_permission');
        $schema = $this->json('schema.json');
        $sql = $this->sqlTables();
        self::assertSame('pcpe-phase1a-v1', $schema['baseline_id']);
        self::assertSame($expected, array_column($schema['tables'], 'TABLE_NAME'));
        self::assertSame($expected, array_keys($sql));
        self::assertSame($schema['create_table_sql'], $sql);
        self::assertArrayHasKey('inventory_rescan', $sql);
        self::assertArrayHasKey('replacement_rule_latest', $sql);
        self::assertArrayNotHasKey('asset_lifecycle_snapshot', $sql);
        self::assertArrayNotHasKey('migrations', $sql);
        self::assertSame(['DEFAULT_CHARACTER_SET_NAME' => 'utf8mb4',
            'DEFAULT_COLLATION_NAME' => 'utf8mb4_general_ci'], $schema['database_defaults']);

        foreach ($schema['tables'] as $table) {
            self::assertSame('InnoDB', $table['ENGINE']);
            self::assertStringContainsString('COLLATE='.$table['TABLE_COLLATION'], $sql[$table['TABLE_NAME']]);
            $columns = array_values(array_filter($schema['columns'],
                fn (array $column) => $column['TABLE_NAME'] === $table['TABLE_NAME']));
            preg_match_all('/^  `([^`]+)` ([^\n]+)/m', $sql[$table['TABLE_NAME']], $matches);
            self::assertSame(array_column($columns, 'COLUMN_NAME'), $matches[1], $table['TABLE_NAME'].' column order');
            self::assertSame(range(1, count($columns)), array_column($columns, 'ORDINAL_POSITION'));
            foreach ($columns as $i => $column) {
                self::assertStringStartsWith($column['COLUMN_TYPE'].' ', $matches[2][$i]);
                self::assertSame($column['IS_NULLABLE'] === 'NO', str_contains($matches[2][$i], ' NOT NULL'));
                foreach (['COLUMN_DEFAULT', 'EXTRA', 'COLLATION_NAME', 'GENERATION_EXPRESSION'] as $field) {
                    self::assertArrayHasKey($field, $column);
                }
            }
        }
    }

    public function test_counts_in_sql_and_metadata_match_the_approved_contract(): void
    {
        $schema = $this->json('schema.json');
        $counts = ['tables' => count($schema['tables']), 'columns' => count($schema['columns']),
            'primary_keys' => 0, 'unique_indexes' => 0, 'ordinary_indexes' => 0,
            'foreign_keys' => 0, 'check_constraints' => count($schema['checks'])];
        $seen = [];
        foreach ($schema['indexes'] as $index) {
            $key = $index['TABLE_NAME'].'.'.$index['INDEX_NAME'];
            if (isset($seen[$key])) {
                continue;
            }
            $seen[$key] = true;
            $counts[$index['INDEX_NAME'] === 'PRIMARY' ? 'primary_keys'
                : ($index['NON_UNIQUE'] === 0 ? 'unique_indexes' : 'ordinary_indexes')]++;
        }
        $counts['foreign_keys'] = count(array_unique(array_map(
            fn (array $fk) => $fk['TABLE_NAME'].'.'.$fk['CONSTRAINT_NAME'], $schema['fks'])));
        self::assertSame(self::COUNTS, $counts);
        $sql = implode("\n", $this->sqlTables());
        foreach (['columns' => '/^  `[^`]+` /m', 'primary_keys' => '/^  PRIMARY KEY /m',
            'unique_indexes' => '/^  UNIQUE KEY /m', 'ordinary_indexes' => '/^  KEY /m',
            'foreign_keys' => '/^  CONSTRAINT `[^`]+` FOREIGN KEY /m',
            'check_constraints' => '/\bCHECK\s*\(/i'] as $kind => $pattern) {
            self::assertSame(self::COUNTS[$kind], preg_match_all($pattern, $sql), $kind);
        }
        $tables = $this->sqlTables();
        foreach ($schema['fks'] as $fk) {
            self::assertStringContainsString('CONSTRAINT `'.$fk['CONSTRAINT_NAME'].'` FOREIGN KEY', $tables[$fk['TABLE_NAME']]);
            self::assertArrayHasKey($fk['REFERENCED_TABLE_NAME'], $tables);
            self::assertContains($fk['UPDATE_RULE'], ['RESTRICT', 'CASCADE', 'SET NULL', 'NO ACTION']);
            self::assertContains($fk['DELETE_RULE'], ['RESTRICT', 'CASCADE', 'SET NULL', 'NO ACTION']);
        }
        foreach ($schema['checks'] as $check) {
            self::assertStringContainsString('CHECK ('.$check['CHECK_CLAUSE'].')', $tables[$check['TABLE_NAME']]);
        }
        self::assertSame([
            'inventory_rescan.corrected_observation', 'inventory_rescan.previous_observation',
            'issuance_form_snapshots.payload', 'unserviceable_reports.snapshot',
        ], array_map(fn (array $check) => $check['TABLE_NAME'].'.'.$check['CONSTRAINT_NAME'], $schema['checks']));
    }

    public function test_all_nine_phase1a_timestamp_fixes_are_explicit(): void
    {
        $schema = $this->json('schema.json');
        $tables = $this->sqlTables();
        foreach (self::TIMESTAMPS as $table => $field) {
            $columns = array_values(array_filter($schema['columns'],
                fn (array $column) => $column['TABLE_NAME'] === $table && $column['COLUMN_NAME'] === $field));
            self::assertCount(1, $columns);
            $column = $columns[0];
            self::assertSame('timestamp', $column['COLUMN_TYPE'], $table);
            self::assertSame('NO', $column['IS_NULLABLE'], $table);
            self::assertSame('current_timestamp()', $column['COLUMN_DEFAULT'], $table);
            self::assertSame('', $column['EXTRA'], $table);
            preg_match('/^  `'.preg_quote($field, '/').'` ([^\n]+)/m', $tables[$table], $match);
            self::assertSame('timestamp NOT NULL DEFAULT current_timestamp()', rtrim($match[1], ','), $table);
            self::assertStringNotContainsString('ON UPDATE', strtoupper($match[1]), $table);
        }
    }

    public function test_sql_is_only_schema_and_session_settings_without_registry_or_data(): void
    {
        $sql = file_get_contents($this->path('schema.sql'));
        // Remove only the verified CREATE blocks and the fixed allowed comments/settings.
        foreach ($this->sqlTables() as $definition) {
            $sql = str_replace($definition.';', '', $sql);
        }
        $sql = preg_replace('/^--[^\n]*\n/m', '', $sql);
        $statements = array_values(array_filter(array_map('trim', explode(';', $sql))));
        self::assertSame([
            'SET NAMES utf8mb4',
            'SET @PCPE_BASELINE_OLD_FK_CHECKS = @@SESSION.FOREIGN_KEY_CHECKS',
            'SET FOREIGN_KEY_CHECKS = 0',
            'SET FOREIGN_KEY_CHECKS = @PCPE_BASELINE_OLD_FK_CHECKS',
        ], $statements, 'Unexpected SQL: data writes, target switches and executable objects are forbidden');
        self::assertDoesNotMatchRegularExpression('/\bAUTO_INCREMENT=\d+/', implode("\n", $this->sqlTables()));
        $manifest = $this->json('manifest.json');
        foreach (['historical_migrations_part_of_execution', 'contains_production_business_rows',
            'contains_credentials_or_token_values', 'creates_migration_registry', 'executes_automatically'] as $flag) {
            self::assertFalse($manifest[$flag], $flag);
        }
        self::assertSame(['views' => [], 'triggers' => [], 'routines' => [], 'events' => []],
            $this->json('schema.json')['equivalence_contract']['additional_objects']);
        // The package is strictly five declarative files; no PHP/migration/seeder is included or required.
        self::assertEmpty(glob($this->path('*.php')));
        self::assertStringContainsString('This package alone does not modify an existing production database.',
            file_get_contents($this->path('README.md')));
    }

    public function test_reference_data_contains_only_reviewed_categories_and_preservation_policy(): void
    {
        $reference = $this->json('reference-data.json');
        self::assertSame('pcpe-phase1a-v1', $reference['baseline_id']);
        $allowed = [
            'status' => ['status_id', 'status_label', 'description'],
            'user_type' => ['user_type_id', 'role'],
            'condition_rate' => ['condition_rate_id', 'condition_label', 'description'],
            'transaction_type' => ['transaction_type_id', 'type_name', 'description'],
            'fund_source' => ['fund_source_id', 'fund_code', 'fund_name'],
            'disposal_type' => ['disposal_type_id', 'mode_of_disposal'],
        ];
        $counts = [];
        $seen = [];
        foreach ($reference['entries'] as $entry) {
            self::assertArrayHasKey($entry['table'], $allowed);
            $fields = $allowed[$entry['table']];
            self::assertSame([$fields[0]], array_keys($entry['identifier']));
            self::assertSame(array_slice($fields, 1), array_keys($entry['value']));
            $key = $entry['table'].':'.json_encode($entry['identifier']);
            self::assertArrayNotHasKey($key, $seen);
            $seen[$key] = true;
            self::assertTrue($entry['required']);
            self::assertContains($entry['mutability'], ['immutable', 'configurable']);
            self::assertSame('immutable', $entry['identifier_mutability']);
            self::assertTrue($entry['safe_to_seed']);
            self::assertSame('fresh-install-only', $entry['seed_scope']);
            self::assertTrue($entry['preserve_existing']);
            self::assertSame('abort-without-overwrite', $entry['on_conflict']);
            $counts[$entry['table']] = ($counts[$entry['table']] ?? 0) + 1;
        }
        self::assertSame(['status' => 20, 'user_type' => 8, 'condition_rate' => 5,
            'transaction_type' => 4, 'fund_source' => 2, 'disposal_type' => 5], $counts);
        foreach ($reference['deferred_decisions'] as $decision) {
            self::assertFalse($decision['included']);
            self::assertNotEmpty($decision['reason']);
        }
    }
}
