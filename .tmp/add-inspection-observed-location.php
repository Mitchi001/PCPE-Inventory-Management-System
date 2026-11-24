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
$marker = '2026_10_18_000002_add_inspection_observed_location';
$migrationPath = $root.'/backend-laravel/database/migrations/'.$marker.'.php';
$sourcePath = $root.'/docs/schema-after-unified-unserviceable-reports.json';
$prefix = $root.'/docs/inspection-observed-location-';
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
$afterMeta = $beforeMeta;
$afterMeta['columns'][] = ['TABLE_NAME' => 'inspection_record', 'COLUMN_NAME' => 'observed_location_id', 'ORDINAL_POSITION' => 18, 'COLUMN_TYPE' => 'int(11)', 'IS_NULLABLE' => 'YES', 'COLUMN_DEFAULT' => 'NULL', 'EXTRA' => '', 'CHARACTER_SET_NAME' => null, 'COLLATION_NAME' => null, 'COLUMN_COMMENT' => '', 'GENERATION_EXPRESSION' => null];
$afterMeta['indexes'][] = ['TABLE_NAME' => 'inspection_record', 'INDEX_NAME' => 'idx_inspection_record_observed_location', 'NON_UNIQUE' => 1, 'SEQ_IN_INDEX' => 1, 'COLUMN_NAME' => 'observed_location_id', 'COLLATION' => 'A', 'SUB_PART' => null, 'NULLABLE' => 'YES', 'INDEX_TYPE' => 'BTREE', 'INDEX_COMMENT' => ''];
$afterMeta['fks'][] = ['TABLE_NAME' => 'inspection_record', 'CONSTRAINT_NAME' => 'fk_inspection_record_observed_location', 'ORDINAL_POSITION' => 1, 'COLUMN_NAME' => 'observed_location_id', 'REFERENCED_TABLE_NAME' => 'location', 'REFERENCED_COLUMN_NAME' => 'location_id', 'UPDATE_RULE' => 'CASCADE', 'DELETE_RULE' => 'SET NULL'];
$sortKeys = ['tables' => ['TABLE_NAME'], 'columns' => ['TABLE_NAME', 'ORDINAL_POSITION'], 'indexes' => ['TABLE_NAME', 'INDEX_NAME', 'SEQ_IN_INDEX'], 'fks' => ['TABLE_NAME', 'CONSTRAINT_NAME', 'ORDINAL_POSITION'], 'checks' => ['TABLE_NAME', 'CONSTRAINT_NAME']];
foreach ($afterMeta as $section => &$rows) {
    usort($rows, static function ($a, $b) use ($sortKeys, $section): int {
        foreach ($sortKeys[$section] as $key) {
            $left = is_string($a[$key]) ? strtoupper($a[$key]) : $a[$key];
            $right = is_string($b[$key]) ? strtoupper($b[$key]) : $b[$key];
            if (($difference = $left <=> $right) !== 0) return $difference;
        }
        return 0;
    });
}
unset($rows);
$expectedDdl = $source['create_table_sql'];
$ddl = $expectedDdl['inspection_record'];
$ddl = str_replace('  PRIMARY KEY (`inspection_id`),', "  `observed_location_id` int(11) DEFAULT NULL,\n  PRIMARY KEY (`inspection_id`),", $ddl);
$ddl = str_replace('  CONSTRAINT `fk_final_14ffc56e245a806adddf`', "  KEY `idx_inspection_record_observed_location` (`observed_location_id`),\n  CONSTRAINT `fk_final_14ffc56e245a806adddf`", $ddl);
$ddl = str_replace(" ON UPDATE CASCADE\n) ENGINE", " ON UPDATE CASCADE,\n  CONSTRAINT `fk_inspection_record_observed_location` FOREIGN KEY (`observed_location_id`) REFERENCES `location` (`location_id`) ON DELETE SET NULL ON UPDATE CASCADE\n) ENGINE", $ddl);
$expectedDdl['inspection_record'] = $ddl;
$sourceTables = array_column($beforeMeta['tables'], 'TABLE_NAME');
$projectedColumns = [];
foreach ($beforeMeta['columns'] as $column) {
    if ($column['TABLE_NAME'] !== 'migrations') $projectedColumns[$column['TABLE_NAME']][] = $column['COLUMN_NAME'];
}
$fingerprint = static function (PDO $connection, bool $after = false) use ($projectedColumns): array {
    $result = [];
    foreach ($projectedColumns as $table => $columns) {
        $rows = array_map(fn ($row) => json_encode($row, JSON_THROW_ON_ERROR), $connection->query('SELECT '.implode(',', array_map(fn ($column) => '`'.$column.'`', $columns)).' FROM `'.$table.'`')->fetchAll());
        sort($rows, SORT_STRING);
        $result[$table] = ['rows' => count($rows), 'sha256' => hash('sha256', implode("\n", $rows))];
    }
    return $result;
};
$sequences = static fn (PDO $connection, bool $after = false): array => $connection->query("SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'migrations' ORDER BY TABLE_NAME")->fetchAll();
$assertHistoricalNull = static function (PDO $connection): void {
    if ((int) $connection->query('SELECT COUNT(*) FROM inspection_record WHERE observed_location_id IS NOT NULL')->fetchColumn() !== 0) throw new RuntimeException('Historical locations were inferred unexpectedly.');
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
$operator = 'observed_location_operator';
$select = static function (string $name) use ($admin, $operator): void {
    config(['database.connections.'.$operator => array_replace($admin, ['database' => $name])]);
    DB::purge($operator);
    DB::setDefaultConnection($operator);
};
$smoke = static function () use ($afterMeta): array {
    $businessTables = array_values(array_filter(array_column($afterMeta['tables'], 'TABLE_NAME'), fn ($name) => $name !== 'migrations'));
    app(InventorySchemaPrerequisites::class)->assertTables($businessTables);
    $reads = [];
    foreach (['property custodian', 'inspector'] as $role) {
        $actor = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->where('u.status_id', 16)->whereRaw('LOWER(t.role)=?', [$role])->orderBy('u.user_id')->first(['u.user_id', 'u.user_type_id', 't.role']);
        if (!$actor) throw new RuntimeException('Missing active inspection role.');
        $request = static function (array $query) use ($actor): Request {
            $request = Request::create('/api/inspections', 'GET', $query);
            $session = new Store('observed-location-smoke', new ArraySessionHandler(120));
            $session->put(['user_id' => (int) $actor->user_id, 'user_type_id' => (int) $actor->user_type_id, 'user_type' => $actor->role]);
            $request->setLaravelSession($session);
            return $request;
        };
        $decode = static function ($response): array {
            if ($response->getStatusCode() !== 200) throw new RuntimeException('An inspection read did not return HTTP 200.');
            return json_decode($response->getContent(), true, 512, JSON_THROW_ON_ERROR);
        };
        $controller = app(App\Http\Controllers\Api\InspectionsController::class);
        $list = $decode($controller->index($request(['action' => 'assignments'])));
        $history = $decode($controller->index($request(['action' => 'history'])));
        $details = 0;
        $locations = (int) DB::table('location')->count();
        foreach ($list['assignments'] as $assignment) {
            $detail = $decode($controller->index($request(['action' => 'detail', 'inspection_assignment_id' => $assignment['inspection_assignment_id']])));
            if (!array_key_exists('locations', $detail) || count($detail['locations']) !== $locations) throw new RuntimeException('Registered location options are missing.');
            foreach ($detail['locations'] as $location) if (!isset($location['location_id'], $location['label']) || trim($location['label']) === '') throw new RuntimeException('A location option is invalid.');
            foreach ([...$detail['current_inspections'], ...$detail['previous_inspections']] as $record) {
                if (!array_key_exists('observed_location_id', $record) || !array_key_exists('observed_location', $record)) throw new RuntimeException('Inspection location history is unavailable.');
            }
            ++$details;
        }
        if ($details === 0) throw new RuntimeException('No inspection detail was available for the role check.');
        $reads[$role] = ['assignments' => count($list['assignments']), 'details_verified' => $details, 'history_records' => count($history['records']), 'registered_locations' => $locations];
    }
    app(App\Services\DisposalSummary::class)->rows();
    return ['all_business_schema_contracts' => count($businessTables), 'inspection_reads' => $reads, 'disposal_summary' => 'passed'];
};
$now = static fn () => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM);
$stamp = (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format('Ymd-His');
$dir = $root.'/.tmp/inspection-observed-location-'.$stamp;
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
        $backup = ['database' => $target, 'captured_at' => $now(), 'metadata' => $beforeMeta, 'tables' => []];
        foreach ($sourceTables as $table) $backup['tables'][$table] = ['ddl' => $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table'], 'rows' => $pdo->query('SELECT * FROM `'.$table.'`')->fetchAll()];
        $backupHash = $write($dir.'/database-before.json', $backup);
        $before = $fingerprint($pdo);
        $beforeSequences = $sequences($pdo);
    } finally { $pdo->exec('UNLOCK TABLES'); }
    $sourceHash = hash('sha256', json_encode($before, JSON_THROW_ON_ERROR));
    if ($mode === '--apply' && $rehearsal['source_business_sha256'] !== $sourceHash) throw new RuntimeException('Business data changed since rehearsal; rehearse the current records first.');
    if ($mode === '--rehearse') {
        $clone = 'pcpe_phase1b2_observed_location_rehearsal_'.str_replace('-', '_', $stamp);
        if (!preg_match('/^pcpe_phase1b2_observed_location_rehearsal_\d{8}_\d{6}$/D', $clone) || $clone === $target) throw new RuntimeException('Unsafe rehearsal database.');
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
        $migration->up();
        $migration->up();
        $actualMeta = $metadata($copy, $clone);
        foreach ($afterMeta as $section => $expectedRows) {
            if ($actualMeta[$section] !== $expectedRows) $write($dir.'/unexpected-'.$section.'.json', ['expected' => $expectedRows, 'actual' => $actualMeta[$section]]);
        }
        if ($actualMeta !== $afterMeta || $fingerprint($copy, true) !== $before || $sequences($copy, true) !== $beforeSequences) {
            echo json_encode(['metadata_match' => $actualMeta === $afterMeta, 'rows_match' => $fingerprint($copy, true) === $before, 'counters_match' => $sequences($copy, true) === $beforeSequences, 'evidence' => $dir]).PHP_EOL;
            throw new RuntimeException('Observed location migration or retry changed unexpected schema, records, IDs or counters.');
        }
        $assertDdl($copy, $expectedDdl);
        $assertHistoricalNull($copy);
        // Test real MariaDB referential actions only on the disposable clone.
        $inspection = $copy->query('SELECT inspection_id,observed_location FROM inspection_record ORDER BY inspection_id LIMIT 1')->fetch();
        if (!$inspection || $copy->query('SELECT location_id FROM location WHERE location_id IN (0,-1,2147483647)')->fetch()) throw new RuntimeException('Cannot isolate foreign key fixtures.');
        $oldMode = $copy->query('SELECT @@sql_mode')->fetchColumn();
        $copy->exec("SET SESSION sql_mode=CONCAT(@@sql_mode,',NO_AUTO_VALUE_ON_ZERO')");
        $copy->beginTransaction();
        try {
            $rejected = false;
            try { $copy->prepare('UPDATE inspection_record SET observed_location_id=2147483647 WHERE inspection_id=?')->execute([$inspection['inspection_id']]); }
            catch (PDOException $e) { if ($e->getCode() !== '23000') throw $e; $rejected = true; }
            if (!$rejected) throw new RuntimeException('An unregistered inspection location was accepted.');
            $copy->exec("INSERT INTO location (location_id,location_name) VALUES (0,'Observed location FK fixture')");
            $copy->prepare('UPDATE inspection_record SET observed_location_id=0 WHERE inspection_id=?')->execute([$inspection['inspection_id']]);
            $copy->exec("UPDATE location SET location_id=-1,location_name='Renamed fixture' WHERE location_id=0");
            $record = $copy->query('SELECT observed_location_id,observed_location FROM inspection_record WHERE inspection_id='.(int) $inspection['inspection_id'])->fetch();
            if ((int) $record['observed_location_id'] !== -1 || $record['observed_location'] !== $inspection['observed_location']) throw new RuntimeException('Location update changed the inspection snapshot or failed to cascade.');
            $copy->exec('DELETE FROM location WHERE location_id=-1');
            $record = $copy->query('SELECT observed_location_id,observed_location FROM inspection_record WHERE inspection_id='.(int) $inspection['inspection_id'])->fetch();
            if ($record['observed_location_id'] !== null || $record['observed_location'] !== $inspection['observed_location']) throw new RuntimeException('Location deletion removed historical inspection evidence.');
        } finally { $copy->rollBack(); $copy->exec('SET SESSION sql_mode='.$copy->quote($oldMode)); }
        if ($fingerprint($copy) !== $before || $sequences($copy) !== $beforeSequences) throw new RuntimeException('Foreign key tests changed retained records or counters.');
        $assertHistoricalNull($copy);
        DB::statement('START TRANSACTION READ ONLY');
        try { $reads = $smoke(); } finally { DB::connection()->getPdo()->rollBack(); }
        if ($fingerprint($copy) !== $before) throw new RuntimeException('Controller read checks changed records.');
        $result = ['status' => 'passed', 'source_database' => $target, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__), 'source_business_sha256' => $sourceHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'inspection_records_preserved' => $before['inspection_record']['rows'], 'registered_locations' => $before['location']['rows'], 'checks' => ['exact_schema_and_ddl_delta', 'every_existing_business_value_preserved', 'all_ids_and_auto_increment_preserved', 'historical_location_ids_left_null', 'migration_retry', 'invalid_location_fk_rejected', 'location_update_cascade', 'location_delete_sets_null', 'historical_text_unchanged_by_location_rename_or_delete', 'read_only_inspection_access'], 'runtime' => $reads, 'verified_at' => $now()];
        $write($prefix.'rehearsal.json', $result);
    } else {
        $select($target);
        $ddlStarted = true;
        if (Artisan::call('migrate', ['--path' => 'database/migrations/'.$marker.'.php', '--force' => true]) !== 0) throw new RuntimeException('Migration command failed.');
        if ($metadata($pdo, $target) !== $afterMeta || $fingerprint($pdo, true) !== $before || $sequences($pdo, true) !== $beforeSequences) throw new RuntimeException('Unexpected deployed schema or record changes.');
        $assertDdl($pdo, $expectedDdl);
        $assertHistoricalNull($pdo);
        $snapshot = $source;
        foreach ($afterMeta as $section => $rows) $snapshot[$section] = array_values(array_filter($rows, fn ($row) => $row['TABLE_NAME'] !== 'migrations'));
        $snapshot['create_table_sql'] = $expectedDdl;
        $snapshot['applied_migrations'][] = $marker;
        $snapshot['verified_at'] = $now();
        $write($root.'/docs/schema-after-inspection-observed-location.json', $snapshot);
        DB::setDefaultConnection('mysql');
        DB::purge('mysql');
        DB::statement('START TRANSACTION READ ONLY');
        try { $reads = $smoke(); } finally { DB::connection()->getPdo()->rollBack(); }
        $result = ['status' => 'passed', 'database' => $target, 'migration' => $marker, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__), 'source_business_sha256' => $sourceHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'inspection_records_preserved' => $before['inspection_record']['rows'], 'registered_locations' => $before['location']['rows'], 'retained_business_values_preserved' => true, 'business_auto_increment_preserved' => true, 'historical_location_ids_left_null' => true, 'runtime' => $reads, 'migration_registry' => $pdo->query('SELECT id,migration,batch FROM migrations ORDER BY id')->fetchAll(), 'verified_at' => $snapshot['verified_at']];
        $write($prefix.'applied.json', $result);
    }
    $write($dir.'/result.json', $result);
    $completed = true;
    echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
} finally {
    if ($cloneCreated) { DB::purge($operator); $copy = null; $pdo->exec('DROP DATABASE `'.$clone.'`'); }
    if ($paused && (!$ddlStarted || $completed) && Artisan::call('up') !== 0) throw new RuntimeException('Application maintenance recovery failed.');
}
