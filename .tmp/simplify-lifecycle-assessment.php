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
$marker = '2026_10_18_000003_simplify_asset_lifecycle_assessment';
$migrationPath = $root.'/backend-laravel/database/migrations/'.$marker.'.php';
$sourcePath = $root.'/docs/schema-after-inspection-observed-location.json';
$prefix = $root.'/docs/lifecycle-assessment-simplification-';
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
$oldTable = 'replacement_rule_latest';
$newTable = 'asset_lifecycle_assessment';
$removed = ['property_number', 'asset_name'];
$afterMeta = $beforeMeta;
foreach ($afterMeta as $section => &$rows) {
    $rows = array_values(array_filter($rows, fn ($row) => $section !== 'columns' || $row['TABLE_NAME'] !== $oldTable || !in_array($row['COLUMN_NAME'], $removed, true)));
    foreach ($rows as &$row) {
        if ($row['TABLE_NAME'] === $oldTable) $row['TABLE_NAME'] = $newTable;
        if (($row['REFERENCED_TABLE_NAME'] ?? null) === $oldTable) $row['REFERENCED_TABLE_NAME'] = $newTable;
        if ($section === 'columns' && $row['TABLE_NAME'] === $newTable && $row['ORDINAL_POSITION'] > 3) $row['ORDINAL_POSITION'] -= 2;
    }
    unset($row);
}
unset($rows);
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
$expectedDdl = [];
foreach ($source['create_table_sql'] as $table => $ddl) {
    $ddl = str_replace('`'.$oldTable.'`', '`'.$newTable.'`', $ddl);
    if ($table === $oldTable) $ddl = implode("\n", array_filter(explode("\n", $ddl), fn ($line) => !str_starts_with($line, '  `property_number` ') && !str_starts_with($line, '  `asset_name` ')));
    $expectedDdl[$table === $oldTable ? $newTable : $table] = $ddl;
}
ksort($expectedDdl);
$sourceTables = array_column($beforeMeta['tables'], 'TABLE_NAME');
$projectedColumns = [];
foreach ($beforeMeta['columns'] as $column) {
    if ($column['TABLE_NAME'] === 'migrations' || ($column['TABLE_NAME'] === $oldTable && in_array($column['COLUMN_NAME'], $removed, true))) continue;
    $projectedColumns[$column['TABLE_NAME'] === $oldTable ? $newTable : $column['TABLE_NAME']][] = $column['COLUMN_NAME'];
}
ksort($projectedColumns);
$fingerprint = static function (PDO $connection, bool $after = false) use ($projectedColumns, $oldTable, $newTable): array {
    $result = [];
    foreach ($projectedColumns as $table => $columns) {
        $selected = !$after && $table === $newTable ? $oldTable : $table;
        $rows = array_map(fn ($row) => json_encode($row, JSON_THROW_ON_ERROR), $connection->query('SELECT '.implode(',', array_map(fn ($column) => '`'.$column.'`', $columns)).' FROM `'.$selected.'`')->fetchAll());
        sort($rows, SORT_STRING);
        $result[$table] = ['rows' => count($rows), 'sha256' => hash('sha256', implode("\n", $rows))];
    }
    return $result;
};
$sequences = static function (PDO $connection, bool $after = false) use ($oldTable, $newTable): array {
    $result = [];
    foreach ($connection->query("SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'migrations' ORDER BY TABLE_NAME")->fetchAll() as $row) {
        $result[$row['TABLE_NAME'] === $oldTable ? $newTable : $row['TABLE_NAME']] = $row['AUTO_INCREMENT'];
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
$operator = 'lifecycle_simplification_operator';
$select = static function (string $name) use ($admin, $operator): void {
    config(['database.connections.'.$operator => array_replace($admin, ['database' => $name])]);
    DB::purge($operator);
    DB::setDefaultConnection($operator);
};
$smoke = static function () use ($afterMeta): array {
    $businessTables = array_values(array_filter(array_column($afterMeta['tables'], 'TABLE_NAME'), fn ($name) => $name !== 'migrations'));
    app(InventorySchemaPrerequisites::class)->assertTables($businessTables);
    $alerts = app(App\Http\Controllers\Api\AlertsController::class);
    $frequency = (new ReflectionMethod($alerts, 'getPhysicalCountFrequency'))->invoke($alerts);
    $rows = (new ReflectionMethod($alerts, 'getRiskAssets'))->invoke($alerts, $frequency);
    $summary = (new ReflectionMethod($alerts, 'getRuleSummary'))->invoke($alerts);
    $expected = DB::table('asset_lifecycle_assessment as assessment')->join('asset as asset', 'asset.asset_id', '=', 'assessment.asset_id')
        ->leftJoin('article as article', 'article.article_id', '=', 'asset.article_id')->get(['assessment.*', 'asset.property_number', 'article.article_name'])->keyBy('asset_id');
    if (count($rows) !== min(100, $expected->count()) || array_sum($summary) !== $expected->count()) throw new RuntimeException('Lifecycle monitoring rows or risk counts changed.');
    foreach ($rows as $row) {
        $original = $expected->get($row['asset_id']);
        if (!$original || ($row['property_number'] ?? null) !== $original->property_number || $row['asset_name'] !== (trim($original->article_name ?? '') ?: 'Unknown asset')) throw new RuntimeException('Lifecycle labels were not read from master records.');
        foreach (['risk_score', 'maintenance_count_12m', 'repair_cost_12m', 'repair_count_window', 'repair_cost_window', 'repair_window_months', 'lifecycle_rule_version'] as $field) {
            if ((string) $row[$field] !== (string) $original->$field) throw new RuntimeException('Lifecycle assessment field changed in presentation: '.$field);
        }
        if ($row['raw_risk_level'] !== $original->risk_level || !isset($row['rule_evidence'], $row['narrative_context_version'], $row['action_items'])) throw new RuntimeException('Lifecycle risk evidence is unavailable.');
    }
    $actor = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->where('u.status_id', 16)->whereRaw('LOWER(t.role)=?', ['property custodian'])->orderBy('u.user_id')->first(['u.user_id', 'u.user_type_id', 't.role']);
    if (!$actor) throw new RuntimeException('Missing active custodian for issuance read checks.');
    $owners = DB::table('issuance as i')->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')->whereIn('i.status_id', [2,3])->distinct()->pluck('ad.issued_to_user_id');
    $issuedRows = 0;
    foreach ($owners as $owner) {
        $request = Request::create('/api/issuance', 'GET', ['end_user_id' => (int) $owner]);
        $session = new Store('lifecycle-simplification-smoke', new ArraySessionHandler(120));
        $session->put(['user_id' => (int) $actor->user_id, 'user_type_id' => (int) $actor->user_type_id, 'user_type' => $actor->role]);
        $request->setLaravelSession($session);
        $response = app(App\Http\Controllers\Api\IssuanceController::class)->index($request);
        if ($response->getStatusCode() !== 200) throw new RuntimeException('An issuance lifecycle read did not return HTTP 200.');
        $issued = json_decode($response->getContent(), true, 512, JSON_THROW_ON_ERROR);
        foreach ($issued as $row) {
            foreach (['property_number', 'asset_name', 'risk_level', 'maintenance_count_12m', 'recommendation'] as $key) if (!array_key_exists($key, $row)) throw new RuntimeException('Issuance assessment response field is missing.');
            $assessment = $expected->get($row['asset_id']);
            if ($assessment && ($row['risk_level'] !== $assessment->risk_level || (string) $row['maintenance_count_12m'] !== (string) $assessment->maintenance_count_12m)) throw new RuntimeException('Issuance lost assessment indicators.');
            ++$issuedRows;
        }
    }
    if ($issuedRows === 0) throw new RuntimeException('No issuance was available for the lifecycle check.');
    return ['all_business_schema_contracts' => count($businessTables), 'assessment_rows_verified' => count($rows), 'risk_counts' => $summary, 'master_identity_labels_verified' => true, 'risk_and_rule_evidence' => 'passed', 'issuance_owners_verified' => count($owners), 'issuance_rows_verified' => $issuedRows];
};
$now = static fn () => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM);
$stamp = (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format('Ymd-His');
$dir = $root.'/.tmp/lifecycle-assessment-simplification-'.$stamp;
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
        $clone = 'pcpe_phase1b2_lifecycle_simplification_'.str_replace('-', '_', $stamp);
        if (!preg_match('/^pcpe_phase1b2_lifecycle_simplification_\d{8}_\d{6}$/D', $clone) || $clone === $target) throw new RuntimeException('Unsafe rehearsal database.');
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
            throw new RuntimeException('Lifecycle simplification or retry changed unexpected schema, records, IDs or counters.');
        }
        $assertDdl($copy, $expectedDdl);
        // Exercise refresh persistence and notification synchronization only on
        // the disposable clone, under a transaction rolled back before comparison.
        DB::beginTransaction();
        try {
            $refreshed = app(App\Services\LifecycleAssessment::class)->refresh(true);
            if ($refreshed['evaluated'] === 0 || DB::getSchemaBuilder()->hasColumn('asset_lifecycle_assessment', 'property_number') || DB::getSchemaBuilder()->hasColumn('asset_lifecycle_assessment', 'asset_name')) throw new RuntimeException('Simplified assessment refresh is unavailable.');
        } finally { DB::rollBack(); }
        if ($fingerprint($copy, true) !== $before) throw new RuntimeException('Refresh rehearsal changed retained records.');
        // InnoDB does not roll back consumed AUTO_INCREMENT values. The actual
        // migration's counters were verified above, before this clone-only write
        // test. Record counters consumed by rolled-back notification inserts;
        // the entire rehearsal database is discarded after validation.
        $refreshCounterChanges = array_keys(array_diff_assoc($sequences($copy, true), $beforeSequences));
        DB::statement('START TRANSACTION READ ONLY');
        try { $reads = $smoke(); } finally { DB::connection()->getPdo()->rollBack(); }
        if ($fingerprint($copy, true) !== $before) throw new RuntimeException('Controller read checks changed records.');
        $result = ['status' => 'passed', 'source_database' => $target, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__), 'source_business_sha256' => $sourceHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'assessments_preserved' => $before['asset_lifecycle_assessment']['rows'], 'reviews_preserved' => $before['asset_lifecycle_review']['rows'], 'notifications_preserved' => $before['lifecycle_notification']['rows'], 'checks' => ['exact_schema_and_ddl_delta', 'every_retained_business_value_preserved', 'migration_preserves_all_ids_and_auto_increment', 'migration_retry', 'refresh_and_notifications_on_clone_rolled_back', 'read_only_lifecycle_monitoring_and_issuance_access'], 'refresh_rehearsal' => $refreshed, 'clone_only_rolled_back_refresh_counter_changes' => $refreshCounterChanges, 'runtime' => $reads, 'verified_at' => $now()];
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
        $write($root.'/docs/schema-after-lifecycle-assessment-simplification.json', $snapshot);
        DB::setDefaultConnection('mysql');
        DB::purge('mysql');
        DB::statement('START TRANSACTION READ ONLY');
        try { $reads = $smoke(); } finally { DB::connection()->getPdo()->rollBack(); }
        $result = ['status' => 'passed', 'database' => $target, 'migration' => $marker, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__), 'source_business_sha256' => $sourceHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'assessments_preserved' => $before['asset_lifecycle_assessment']['rows'], 'reviews_preserved' => $before['asset_lifecycle_review']['rows'], 'notifications_preserved' => $before['lifecycle_notification']['rows'], 'retained_business_values_preserved' => true, 'business_auto_increment_preserved' => true, 'runtime' => $reads, 'migration_registry' => $pdo->query('SELECT id,migration,batch FROM migrations ORDER BY id')->fetchAll(), 'verified_at' => $snapshot['verified_at']];
        $write($prefix.'applied.json', $result);
    }
    $write($dir.'/result.json', $result);
    $completed = true;
    echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
} finally {
    if ($cloneCreated) { DB::purge($operator); $copy = null; $pdo->exec('DROP DATABASE `'.$clone.'`'); }
    if ($paused && (!$ddlStarted || $completed) && Artisan::call('up') !== 0) throw new RuntimeException('Application maintenance recovery failed.');
}
