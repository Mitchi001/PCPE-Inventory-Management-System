<?php
// Local operator tool. Apache denies this directory and its private backups.
use App\Services\DatabaseBaselineValidator;
use App\Services\InventorySchemaPrerequisites;
use Illuminate\Http\Request;
use Illuminate\Session\ArraySessionHandler;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

$root = dirname(__DIR__);
require $root.'/backend-laravel/vendor/autoload.php';
$mode = $argv[1] ?? '';
if (!in_array($mode, ['--rehearse', '--apply'], true)) throw new RuntimeException('Choose --rehearse or --apply.');
$target = 'pcpe_phase1b2_clean_production_20261007';
$marker = '2026_10_18_000001_unify_unserviceable_report_workflow';
$migrationPath = $root.'/backend-laravel/database/migrations/'.$marker.'.php';
$sourcePath = $root.'/docs/schema-after-registration-inspection-link-removal.json';
$prefix = $root.'/docs/unserviceable-report-unification-';
$renames = ['shared_unserviceable_reports' => 'unserviceable_reports', 'shared_unserviceable_report_versions' => 'unserviceable_report_versions'];
$indexRenames = ['shared_unserviceable_reports_report_number_unique' => 'unserviceable_reports_report_number_unique', 'shared_unserviceable_report_versions_report_id_version_unique' => 'unserviceable_report_versions_report_id_version_unique'];
$env = Dotenv\Dotenv::parse(file_get_contents($root.'/backend-laravel/.env'));
if (($env['DB_HOST'] ?? '') !== '127.0.0.1' || ($env['DB_PORT'] ?? '') !== '33318' || ($env['DB_DATABASE'] ?? '') !== $target || !empty($env['DB_URL'])) throw new RuntimeException('Unexpected configured deployment target.');
$secret = json_decode(file_get_contents('C:/Users/datah/PCPE-MariaDB/production-clean-20261007/connection-private.json'), true, 512, JSON_THROW_ON_ERROR);
$connect = static fn (string $name) => new PDO('mysql:host=127.0.0.1;port=33318;dbname='.$name.';charset=utf8mb4', 'root', $secret['admin_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$pdo = $connect($target);
$identity = $pdo->query('SELECT DATABASE() db,@@port port,@@datadir datadir')->fetch();
if ($identity['db'] !== $target || (int) $identity['port'] !== 33318 || strtolower(str_replace('\\', '/', rtrim($identity['datadir'], '/\\'))) !== 'c:/users/datah/pcpe-mariadb/production-clean-20261007/data') throw new RuntimeException('Unexpected server identity.');
$package = $root.'/backend-laravel/database/baseline/pcpe-phase1a-v1';
$metadata = static fn (PDO $connection, string $name) => (new DatabaseBaselineValidator($connection, $name, $package))->metadata();
$source = json_decode(file_get_contents($sourcePath), true, 512, JSON_THROW_ON_ERROR);
$beforeMeta = $metadata($pdo, $target);
foreach ($beforeMeta as $section => $rows) {
    if (array_values(array_filter($rows, fn ($row) => $row['TABLE_NAME'] !== 'migrations')) !== $source[$section]) throw new RuntimeException('Unexpected pre-migration metadata: '.$section);
}
$sortKeys = ['tables' => ['TABLE_NAME'], 'columns' => ['TABLE_NAME', 'ORDINAL_POSITION'], 'indexes' => ['TABLE_NAME', 'INDEX_NAME', 'SEQ_IN_INDEX'], 'fks' => ['TABLE_NAME', 'CONSTRAINT_NAME', 'ORDINAL_POSITION'], 'checks' => ['TABLE_NAME', 'CONSTRAINT_NAME']];
$afterMeta = [];
foreach ($beforeMeta as $section => $rows) {
    $afterMeta[$section] = [];
    foreach ($rows as $row) {
        if ($row['TABLE_NAME'] === 'unserviceable_reports') continue;
        $row['TABLE_NAME'] = $renames[$row['TABLE_NAME']] ?? $row['TABLE_NAME'];
        if (isset($row['REFERENCED_TABLE_NAME'])) $row['REFERENCED_TABLE_NAME'] = $renames[$row['REFERENCED_TABLE_NAME']] ?? $row['REFERENCED_TABLE_NAME'];
        if (isset($row['INDEX_NAME'])) $row['INDEX_NAME'] = $indexRenames[$row['INDEX_NAME']] ?? $row['INDEX_NAME'];
        $afterMeta[$section][] = $row;
    }
    usort($afterMeta[$section], static function ($a, $b) use ($sortKeys, $section): int {
        foreach ($sortKeys[$section] as $key) {
            $left = is_string($a[$key]) ? strtoupper($a[$key]) : $a[$key];
            $right = is_string($b[$key]) ? strtoupper($b[$key]) : $b[$key];
            $difference = $left <=> $right;
            if ($difference !== 0) return $difference;
        }
        return 0;
    });
}
$expectedDdl = [];
foreach ($source['create_table_sql'] as $table => $ddl) {
    if ($table === 'unserviceable_reports') continue;
    foreach ($renames + $indexRenames as $old => $new) $ddl = str_replace('`'.$old.'`', '`'.$new.'`', $ddl);
    $expectedDdl[$renames[$table] ?? $table] = $ddl;
}
ksort($expectedDdl);
$sourceTables = array_column($beforeMeta['tables'], 'TABLE_NAME');
$tableMap = [];
foreach ($sourceTables as $old) if (!in_array($old, ['unserviceable_reports', 'migrations'], true)) $tableMap[$renames[$old] ?? $old] = $old;
ksort($tableMap);
$fingerprint = static function (PDO $connection, bool $after = false) use ($tableMap): array {
    $result = [];
    foreach ($tableMap as $final => $old) {
        $rows = array_map(fn ($row) => json_encode($row, JSON_THROW_ON_ERROR), $connection->query('SELECT * FROM `'.($after ? $final : $old).'`')->fetchAll());
        sort($rows, SORT_STRING);
        $result[$final] = ['rows' => count($rows), 'sha256' => hash('sha256', implode("\n", $rows))];
    }
    return $result;
};
$sequences = static function (PDO $connection, bool $after = false) use ($renames): array {
    $result = [];
    foreach ($connection->query("SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'migrations' ORDER BY TABLE_NAME")->fetchAll() as $row) {
        if (!$after && $row['TABLE_NAME'] === 'unserviceable_reports') continue;
        $result[$after ? $row['TABLE_NAME'] : ($renames[$row['TABLE_NAME']] ?? $row['TABLE_NAME'])] = $row['AUTO_INCREMENT'];
    }
    ksort($result);
    return $result;
};
$assertDdl = static function (PDO $connection, array $expected): void {
    foreach ($expected as $table => $ddl) {
        $actual = preg_replace('/ AUTO_INCREMENT=\d+/', '', $connection->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table']);
        if ($actual !== $ddl) throw new RuntimeException('Unexpected CREATE definition: '.$table);
    }
};
$write = static function (string $path, array $value): string {
    $json = json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
    if (file_put_contents($path, $json, LOCK_EX) !== strlen($json) || hash_file('sha256', $path) !== hash('sha256', $json)) throw new RuntimeException('Artifact verification failed.');
    return hash('sha256', $json);
};
$app = require $root.'/backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
config(['cache.default' => 'array', 'session.driver' => 'array']);
$admin = array_replace(config('database.connections.mysql'), ['username' => 'root', 'password' => $secret['admin_password'], 'url' => null]);
$operator = 'report_unification_operator';
$select = static function (string $name) use ($admin, $operator): void {
    config(['database.connections.'.$operator => array_replace($admin, ['database' => $name])]);
    DB::purge($operator);
    DB::setDefaultConnection($operator);
};
$smoke = static function () use ($afterMeta): array {
    $businessTables = array_values(array_filter(array_column($afterMeta['tables'], 'TABLE_NAME'), fn ($name) => $name !== 'migrations'));
    app(InventorySchemaPrerequisites::class)->assertTables($businessTables);
    $requests = [];
    foreach (['clerk inventory', 'property custodian', 'inspector'] as $role) {
        $actor = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->where('u.status_id', 16)->whereRaw('LOWER(t.role)=?', [$role])->orderBy('u.user_id')->first(['u.user_id', 'u.user_type_id', 't.role']);
        if (!$actor) throw new RuntimeException('Missing active report role: '.$role);
        $request = static function (array $query = []) use ($actor): Request {
            $request = Request::create('/api/unserviceable-reports', 'GET', $query);
            $session = new Store('unified-report-smoke', new ArraySessionHandler(120));
            $session->put(['user_id' => (int) $actor->user_id, 'user_type_id' => (int) $actor->user_type_id, 'user_type' => $actor->role]);
            $request->setLaravelSession($session);
            return $request;
        };
        $decode = static function ($response): array {
            if ($response->getStatusCode() !== 200) throw new RuntimeException('A report read did not return HTTP 200.');
            return json_decode($response->getContent(), true, 512, JSON_THROW_ON_ERROR);
        };
        $controller = app(App\Http\Controllers\Api\UnserviceableReportsController::class);
        $list = $decode($controller->index($request()));
        if (!isset($list['reports'])) throw new RuntimeException('The unified report list is missing.');
        $details = 0;
        foreach ($list['reports'] as $report) {
            $detail = $decode($controller->index($request(['id' => $report['id']])));
            if (!isset($detail['report_number'], $detail['history'])) throw new RuntimeException('Report detail/version history is missing.');
            foreach ($detail['history'] as $version) {
                $old = $decode($controller->index($request(['id' => $report['id'], 'version' => $version['version']])));
                if ((int) ($old['version'] ?? 0) !== (int) $version['version']) throw new RuntimeException('Historical report version changed.');
            }
            ++$details;
        }
        $requests[$role] = ['visible_reports' => count($list['reports']), 'details_verified' => $details];
        if ($role !== 'inspector') {
            foreach ($role === 'property custodian' ? ['candidate', 'disposed'] : ['candidate'] as $stage) {
                $eligible = $decode($controller->index($request(['mode' => 'eligible', 'stage' => $stage])));
                if (!isset($eligible['rows'], $eligible['automatic_groups'])) throw new RuntimeException('Unified report preparation is unavailable.');
                $requests[$role]['eligible_'.$stage] = count($eligible['rows']);
            }
        }
    }
    app(App\Services\DisposalSummary::class)->rows();
    return ['all_business_schema_contracts' => count($businessTables), 'role_reads' => $requests, 'disposal_summary' => 'passed'];
};
$now = static fn () => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM);
$stamp = (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format('Ymd-His');
$dir = $root.'/.tmp/unserviceable-report-unification-'.$stamp;
if (!mkdir($dir, 0700)) throw new RuntimeException('Cannot create private backup directory.');
$paused = false;
$ddlStarted = false;
$completed = false;
$clone = null;
$cloneCreated = false;
try {
    if ($mode === '--apply') {
        $rehearsal = json_decode(file_get_contents($prefix.'rehearsal.json'), true, 512, JSON_THROW_ON_ERROR);
        if ($rehearsal['status'] !== 'passed' || $rehearsal['migration_sha256'] !== hash_file('sha256', $migrationPath) || $rehearsal['operator_sha256'] !== hash_file('sha256', __FILE__)) throw new RuntimeException('Passing rehearsal for these exact artifacts is required.');
        if ($app->isDownForMaintenance()) throw new RuntimeException('Preserve the pre-existing application maintenance state.');
        if (Artisan::call('down', ['--retry' => 15]) !== 0) throw new RuntimeException('Cannot pause application requests.');
        $paused = true;
    }
    $pdo->exec('SET SESSION lock_wait_timeout=15');
    $pdo->exec('LOCK TABLES '.implode(', ', array_map(fn ($name) => '`'.$name.'` READ', $sourceTables)));
    try {
        if ($metadata($pdo, $target) !== $beforeMeta) throw new RuntimeException('Schema changed before the backup lock.');
        $assertDdl($pdo, $source['create_table_sql']);
        if ((int) $pdo->query('SELECT COUNT(*) FROM unserviceable_reports')->fetchColumn() !== 0) throw new RuntimeException('Standalone reports contain saved records; explicit import is required before consolidation.');
        $backup = ['database' => $target, 'captured_at' => $now(), 'metadata' => $beforeMeta, 'tables' => []];
        foreach ($sourceTables as $table) $backup['tables'][$table] = ['ddl' => $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table'], 'rows' => $pdo->query('SELECT * FROM `'.$table.'`')->fetchAll()];
        $backupHash = $write($dir.'/database-before.json', $backup);
        $before = $fingerprint($pdo);
        $beforeSequences = $sequences($pdo);
    } finally { $pdo->exec('UNLOCK TABLES'); }
    $sourceHash = hash('sha256', json_encode($before, JSON_THROW_ON_ERROR));
    if ($mode === '--apply' && $rehearsal['source_business_sha256'] !== $sourceHash) throw new RuntimeException('Business data changed since rehearsal; rehearse the current records first.');
    if ($mode === '--rehearse') {
        $clone = 'pcpe_phase1b2_report_unification_rehearsal_'.str_replace('-', '_', $stamp);
        if (!preg_match('/^pcpe_phase1b2_report_unification_rehearsal_\d{8}_\d{6}$/D', $clone) || $clone === $target) throw new RuntimeException('Unsafe rehearsal database.');
        $pdo->exec('CREATE DATABASE `'.$clone.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci');
        $cloneCreated = true;
        $copy = $connect($clone);
        $copy->exec('SET FOREIGN_KEY_CHECKS=0');
        foreach ($backup['tables'] as $data) $copy->exec($data['ddl']);
        foreach ($backup['tables'] as $table => $data) {
            $generated = array_column(array_filter($beforeMeta['columns'], fn ($column) => $column['TABLE_NAME'] === $table && !empty($column['GENERATION_EXPRESSION'])), 'COLUMN_NAME');
            foreach ($data['rows'] as $row) {
                foreach ($generated as $column) unset($row[$column]);
                $copy->prepare('INSERT INTO `'.$table.'` ('.implode(',', array_map(fn ($name) => '`'.$name.'`', array_keys($row))).') VALUES ('.implode(',', array_fill(0, count($row), '?')).')')->execute(array_values($row));
            }
        }
        $copy->exec('SET FOREIGN_KEY_CHECKS=1');
        if ($metadata($copy, $clone) !== $beforeMeta || $fingerprint($copy) !== $before || $sequences($copy) !== $beforeSequences) throw new RuntimeException('Clone restore differs from source.');
        $select($clone);
        $migration = require $migrationPath;
        $oldMode = DB::selectOne('SELECT @@sql_mode AS mode')->mode;
        DB::statement("SET SESSION sql_mode=CONCAT(@@sql_mode,',NO_AUTO_VALUE_ON_ZERO')");
        DB::beginTransaction();
        try {
            DB::table('unserviceable_reports')->insert(['id' => 0, 'report_number' => 'CONSOLIDATION-GUARD', 'form_type' => 'ppe', 'as_at' => '2026-10-18', 'created_by' => DB::table('user')->value('user_id'), 'snapshot' => '{}']);
            $rejected = false;
            try { $migration->up(); }
            catch (RuntimeException $e) { if (!str_starts_with($e->getMessage(), 'Standalone reports contain saved data.')) throw $e; $rejected = true; }
            if (!$rejected || $metadata($copy, $clone) !== $beforeMeta) throw new RuntimeException('Saved standalone data was not protected before DDL.');
        } finally { DB::rollBack(); DB::statement('SET SESSION sql_mode=?', [$oldMode]); }
        $migration->up();
        $migration->up();
        $actualMeta = $metadata($copy, $clone);
        foreach ($afterMeta as $section => $expectedRows) {
            if ($actualMeta[$section] !== $expectedRows) $write($dir.'/unexpected-'.$section.'.json', ['expected' => $expectedRows, 'actual' => $actualMeta[$section]]);
        }
        if ($actualMeta !== $afterMeta || $fingerprint($copy, true) !== $before || $sequences($copy, true) !== $beforeSequences) {
            echo json_encode(['metadata_match' => $actualMeta === $afterMeta, 'rows_match' => $fingerprint($copy, true) === $before, 'counters_match' => $sequences($copy, true) === $beforeSequences, 'evidence' => $dir]).PHP_EOL;
            throw new RuntimeException('Consolidation or retry changed unexpected schema, records, IDs or counters.');
        }
        $assertDdl($copy, $expectedDdl);
        DB::statement('START TRANSACTION READ ONLY');
        try { $reads = $smoke(); } finally { DB::connection()->getPdo()->rollBack(); }
        if ($fingerprint($copy, true) !== $before) throw new RuntimeException('Controller read checks changed records.');
        $result = ['status' => 'passed', 'source_database' => $target, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__), 'source_business_sha256' => $sourceHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'reports_preserved' => $before['unserviceable_reports']['rows'], 'versions_preserved' => $before['unserviceable_report_versions']['rows'], 'report_inspection_links_preserved' => $before['report_inspection_assignment']['rows'], 'checks' => ['saved_standalone_data_rejected', 'exact_schema_and_ddl_delta', 'every_business_row_preserved', 'all_ids_and_auto_increment_preserved', 'migration_retry', 'read_only_report_and_version_access'], 'runtime' => $reads, 'verified_at' => $now()];
        $write($prefix.'rehearsal.json', $result);
    } else {
        $select($target);
        $ddlStarted = true;
        if (Artisan::call('migrate', ['--path' => 'database/migrations/'.$marker.'.php', '--force' => true]) !== 0) throw new RuntimeException('Migration command failed.');
        if ($metadata($pdo, $target) !== $afterMeta || $fingerprint($pdo, true) !== $before || $sequences($pdo, true) !== $beforeSequences) throw new RuntimeException('Unexpected deployed schema or record changes.');
        $assertDdl($pdo, $expectedDdl);
        $snapshot = $source;
        foreach ($afterMeta as $section => $rows) $snapshot[$section] = array_values(array_filter($rows, fn ($row) => $row['TABLE_NAME'] !== 'migrations'));
        $snapshot['create_table_sql'] = $expectedDdl;
        $snapshot['applied_migrations'][] = $marker;
        $snapshot['verified_at'] = $now();
        $write($root.'/docs/schema-after-unified-unserviceable-reports.json', $snapshot);
        DB::setDefaultConnection('mysql');
        DB::purge('mysql');
        DB::statement('START TRANSACTION READ ONLY');
        try { $reads = $smoke(); } finally { DB::connection()->getPdo()->rollBack(); }
        $result = ['status' => 'passed', 'database' => $target, 'migration' => $marker, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__), 'source_business_sha256' => $sourceHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'reports_preserved' => $before['unserviceable_reports']['rows'], 'versions_preserved' => $before['unserviceable_report_versions']['rows'], 'report_inspection_links_preserved' => $before['report_inspection_assignment']['rows'], 'retained_business_values_preserved' => true, 'business_auto_increment_preserved' => true, 'runtime' => $reads, 'migration_registry' => $pdo->query('SELECT id,migration,batch FROM migrations ORDER BY id')->fetchAll(), 'verified_at' => $snapshot['verified_at']];
        $write($prefix.'applied.json', $result);
    }
    $write($dir.'/result.json', $result);
    $completed = true;
    echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
} finally {
    if ($cloneCreated) { DB::purge($operator); $copy = null; $pdo->exec('DROP DATABASE `'.$clone.'`'); }
    if ($paused && (!$ddlStarted || $completed) && Artisan::call('up') !== 0) throw new RuntimeException('Application maintenance recovery failed.');
}
