<?php
// Local operator tool. Apache denies this directory; backup contents are private.
use App\Services\DatabaseBaselineValidator;
use Illuminate\Support\Facades\DB;

require dirname(__DIR__).'/backend-laravel/vendor/autoload.php';
$root = dirname(__DIR__);
$mode = $argv[1] ?? '';
if (!in_array($mode, ['--rehearse', '--apply'], true)) {
    throw new RuntimeException('Choose --rehearse or --apply.');
}
$target = 'pcpe_phase1b2_clean_production_20261007';
$marker = '2026_10_14_000001_normalize_asset_units_of_measure';
$env = Dotenv\Dotenv::parse(file_get_contents($root.'/backend-laravel/.env'));
if ($env['DB_HOST'] !== '127.0.0.1' || $env['DB_PORT'] !== '33318' || $env['DB_DATABASE'] !== $target || !empty($env['DB_URL'])) {
    throw new RuntimeException('Unexpected configured deployment target.');
}
$secret = json_decode(file_get_contents('C:/Users/datah/PCPE-MariaDB/production-clean-20261007/connection-private.json'), true, 512, JSON_THROW_ON_ERROR);
$connect = static fn (string $database) => new PDO('mysql:host=127.0.0.1;port=33318;dbname='.$database.';charset=utf8mb4', 'root', $secret['admin_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$pdo = $connect($target);
$identity = $pdo->query('SELECT DATABASE() db, @@port port, @@datadir datadir')->fetch();
if ($identity['db'] !== $target || (int) $identity['port'] !== 33318 || strtolower(str_replace('\\', '/', rtrim($identity['datadir'], '/\\'))) !== 'c:/users/datah/pcpe-mariadb/production-clean-20261007/data') {
    throw new RuntimeException('Server identity mismatch.');
}
$package = $root.'/backend-laravel/database/baseline/pcpe-phase1a-v1';
$validator = new DatabaseBaselineValidator($pdo, $target, $package);
$metadata = $validator->metadata();
$expected = json_decode(file_get_contents($root.'/docs/schema-after-lifecycle-downtime-cleanup.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($metadata as $section => $values) {
    $business = array_values(array_filter($values, fn ($r) => $r['TABLE_NAME'] !== 'migrations'));
    if ($business !== $expected[$section]) throw new RuntimeException('Unexpected pre-cleanup schema drift: '.$section);
}
$tables = array_column($metadata['tables'], 'TABLE_NAME');
$fingerprint = static function (PDO $connection, array $tableNames, bool $omitNames): array {
    $out = [];
    foreach ($tableNames as $table) {
        if ($table === 'migrations') continue;
        $rows = $connection->query('SELECT * FROM `'.$table.'`')->fetchAll();
        if ($omitNames && in_array($table, ['asset', 'asset_batch'], true)) {
            foreach ($rows as &$row) unset($row['unit_of_measure']);
            unset($row);
        }
        $encoded = array_map(fn ($r) => json_encode($r, JSON_THROW_ON_ERROR), $rows);
        sort($encoded, SORT_STRING);
        $out[$table] = ['rows' => count($rows), 'sha256' => hash('sha256', implode("\n", $encoded))];
    }
    return $out;
};
$timestamp = (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format('Ymd-His');
$dir = $root.'/.tmp/unit-of-measure-cleanup-'.$timestamp;
if (!mkdir($dir, 0700)) throw new RuntimeException('Cannot create private backup directory.');
$write = static function (string $path, array $data): string {
    $encoded = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
    if (file_put_contents($path, $encoded, LOCK_EX) !== strlen($encoded) || hash_file('sha256', $path) !== hash('sha256', $encoded)) {
        throw new RuntimeException('Backup/artifact write verification failed.');
    }
    return hash('sha256', $encoded);
};
$pdo->exec('SET SESSION lock_wait_timeout=15');
$pdo->exec('LOCK TABLES '.implode(', ', array_map(fn ($t) => '`'.$t.'` '.($mode === '--apply' && in_array($t, ['asset', 'asset_batch', 'migrations'], true) ? 'WRITE' : 'READ'), $tables)));
try {
    $backup = ['database' => $target, 'captured_at' => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM), 'metadata' => $metadata, 'tables' => []];
    foreach ($tables as $table) {
        $backup['tables'][$table] = ['ddl' => $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table'], 'rows' => $pdo->query('SELECT * FROM `'.$table.'`')->fetchAll()];
    }
    $backupHash = $write($dir.'/database-before.json', $backup);
    $catalog = array_column($backup['tables']['unit_of_measure']['rows'], 'unit_name', 'unit_of_measure_id');
    foreach (['asset', 'asset_batch'] as $table) {
        foreach ($backup['tables'][$table]['rows'] as $row) {
            if (!isset($catalog[$row['unit_of_measure_id']]) || mb_strtolower(trim($row['unit_of_measure'])) !== mb_strtolower(trim($catalog[$row['unit_of_measure_id']]))) {
                throw new RuntimeException('Assignment requires reviewed backfill; direct cleanup stopped: '.$table);
            }
        }
    }
    $before = $fingerprint($pdo, $tables, true);
    $write($dir.'/preservation-before.json', $before);
    if ($mode === '--apply') {
        $rehearsal = json_decode(file_get_contents($root.'/docs/unit-of-measure-rehearsal.json'), true, 512, JSON_THROW_ON_ERROR);
        if (($rehearsal['status'] ?? null) !== 'passed' || $rehearsal['migration_sha256'] !== hash_file('sha256', $root.'/backend-laravel/database/migrations/'.$marker.'.php')) {
            throw new RuntimeException('Passing rehearsal for this exact migration is required.');
        }
        $pdo->exec('ALTER TABLE asset DROP COLUMN unit_of_measure');
        $pdo->exec('ALTER TABLE asset_batch DROP COLUMN unit_of_measure');
        $after = $fingerprint($pdo, $tables, true);
        if ($before !== $after) throw new RuntimeException('Retained business data differs; preserve backup and stop.');
        $registry = $backup['tables']['migrations']['rows'];
        if (in_array($marker, array_column($registry, 'migration'), true)) throw new RuntimeException('Migration already recorded.');
        $statement = $pdo->prepare('INSERT INTO migrations (migration,batch) VALUES (?,?)');
        $statement->execute([$marker, 1 + max(array_column($registry, 'batch'))]);
    }
} finally {
    $pdo->exec('UNLOCK TABLES');
}

$app = require $root.'/backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$adminConfig = config('database.connections.mysql');
$adminConfig['username'] = 'root';
$adminConfig['password'] = $secret['admin_password'];
$adminConfig['url'] = null;
$selectTarget = static function (string $database) use ($adminConfig): void {
    config(['database.connections.unit_cleanup' => array_replace($adminConfig, ['database' => $database])]);
    DB::purge('unit_cleanup');
    DB::setDefaultConnection('unit_cleanup');
    Illuminate\Support\Facades\Schema::clearResolvedInstance('db.schema');
};

$smoke = static function (): array {
    $request = Illuminate\Http\Request::create('/', 'GET', ['year' => 2026, 'date_from' => '2026-01-01', 'date_to' => '2026-12-31']);
    $session = app('session.store');
    $actor = DB::table('user as u')->join('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')->where('ut.role', 'Property Custodian')->where('u.status_id', 16)->first(['u.user_id', 'u.user_type_id']);
    if (!$actor) throw new RuntimeException('Read-only smoke requires an active custodian.');
    $session->put(['user_id' => $actor->user_id, 'user_type_id' => $actor->user_type_id, 'user_type' => 'Property Custodian']);
    $request->setLaravelSession($session);
    $invoke = static fn (string $class, string $method, array $args = []) => (new ReflectionMethod($class, $method))->invoke(app($class), ...$args);
    $assetRows = $invoke(App\Http\Controllers\Api\AssetsController::class, 'assetIndexRows', [null, 'NULL', 'NULL', 'NULL', 'NULL', 'NULL']);
    foreach ($assetRows as $row) {
        $name = DB::table('unit_of_measure')->where('unit_of_measure_id', $row->unit_of_measure_id)->value('unit_name');
        if ($row->unit_of_measure !== $name) throw new RuntimeException('Asset display unit mismatch.');
    }
    $available = $invoke(App\Http\Controllers\Api\IssuanceController::class, 'availableAssets');
    $document = DB::table('accountability_document')->orderBy('accountability_document_id')->first();
    $asset = DB::table('asset')->orderBy('asset_id')->first();
    $reports = App\Http\Controllers\Api\ReportsController::class;
    $cases = ['propertyCardList' => [$request], 'propertyCardDetail' => [$asset->asset_id], 'disposalListReport' => [$request], 'physicalCountPpeReport' => [$request], 'semiExpendableIssued' => [$request]];
    if ($document) $cases['detail'] = [$document->accountability_document_id];
    $verified = [];
    foreach ($cases as $method => $args) {
        $response = $invoke($reports, $method, $args);
        if ($response->getStatusCode() !== 200) throw new RuntimeException('Report smoke failed: '.$method);
        $verified[] = $method;
    }
    if ($document) {
        $endUser = $invoke(App\Http\Controllers\Api\IssuanceController::class, 'endUserAssets', [$request, (int) $document->issued_to_user_id]);
        $verified[] = 'endUserAssets';
    }
    return ['asset_rows' => count($assetRows), 'available_assets' => count($available), 'read_methods' => $verified];
};

if ($mode === '--rehearse') {
    $clone = 'pcpe_phase1b2_uom_rehearsal_'.str_replace('-', '_', $timestamp);
    if ($clone === $target || !preg_match('/^pcpe_phase1b2_uom_rehearsal_\d{8}_\d{6}$/D', $clone)) throw new RuntimeException('Invalid rehearsal target.');
    $check = $pdo->prepare('SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');
    $check->execute([$clone]);
    if ((int) $check->fetchColumn() !== 0) throw new RuntimeException('Rehearsal database already exists.');
    $pdo->exec('CREATE DATABASE `'.$clone.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci');
    try {
        $copy = $connect($clone);
        $copy->exec('SET FOREIGN_KEY_CHECKS=0');
        foreach ($backup['tables'] as $table => $data) $copy->exec($data['ddl']);
        foreach ($backup['tables'] as $table => $data) {
            $generated = array_column(array_filter($metadata['columns'], fn ($c) => $c['TABLE_NAME'] === $table && $c['GENERATION_EXPRESSION'] !== '' && $c['GENERATION_EXPRESSION'] !== null), 'COLUMN_NAME');
            foreach ($data['rows'] as $row) {
                foreach ($generated as $column) unset($row[$column]);
                $columns = implode(',', array_map(fn ($c) => '`'.$c.'`', array_keys($row)));
                $insert = $copy->prepare('INSERT INTO `'.$table.'` ('.$columns.') VALUES ('.implode(',', array_fill(0, count($row), '?')).')');
                $insert->execute(array_values($row));
            }
        }
        $copy->exec('SET FOREIGN_KEY_CHECKS=1');
        if ($before !== $fingerprint($copy, $tables, true)) throw new RuntimeException('Restore does not match source.');
        $selectTarget($clone);
        (require $root.'/backend-laravel/database/migrations/'.$marker.'.php')->up();
        if ($before !== $fingerprint($copy, $tables, true)) throw new RuntimeException('Migration changed retained data.');
        DB::beginTransaction();
        try {
            $checks = $smoke();
        } finally {
            DB::rollBack();
        }
        if ($before !== $fingerprint($copy, $tables, true)) throw new RuntimeException('Read-only smoke changed retained data.');
        $result = ['status' => 'passed', 'source_database' => $target, 'rehearsal_database' => $clone, 'migration_sha256' => hash_file('sha256', $root.'/backend-laravel/database/migrations/'.$marker.'.php'), 'backup_sha256' => $backupHash, 'backup_path' => $dir, 'business_tables_preserved' => count($before), 'smoke' => $checks, 'verified_at' => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM)];
        $write($root.'/docs/unit-of-measure-rehearsal.json', $result);
        $write($dir.'/result.json', $result);
        echo json_encode($result, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
    } finally {
        DB::purge('unit_cleanup');
        $pdo->exec('DROP DATABASE `'.$clone.'`');
    }
} else {
    $afterMeta = $validator->metadata();
    $expectedMeta = $metadata;
    $expectedMeta['columns'] = array_values(array_filter($expectedMeta['columns'], fn ($c) => !in_array($c['TABLE_NAME'], ['asset', 'asset_batch'], true) || $c['COLUMN_NAME'] !== 'unit_of_measure'));
    $ordinals = [];
    foreach ($expectedMeta['columns'] as &$column) {
        $column['ORDINAL_POSITION'] = ($ordinals[$column['TABLE_NAME']] ?? 0) + 1;
        $ordinals[$column['TABLE_NAME']] = $column['ORDINAL_POSITION'];
    }
    unset($column);
    if ($expectedMeta !== $afterMeta) throw new RuntimeException('Unexpected post-cleanup schema delta.');
    foreach ($afterMeta as $section => $values) $expected[$section] = array_values(array_filter($values, fn ($r) => $r['TABLE_NAME'] !== 'migrations'));
    foreach (['asset', 'asset_batch'] as $table) $expected['create_table_sql'][$table] = preg_replace('/ AUTO_INCREMENT=\d+/', '', $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table']);
    $expected['applied_migrations'][] = $marker;
    $expected['verified_at'] = (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM);
    $write($root.'/docs/schema-after-unit-of-measure-cleanup.json', $expected);
    $selectTarget($target);
    DB::beginTransaction();
    try {
        $checks = $smoke();
    } finally {
        DB::rollBack();
    }
    if ($before !== $fingerprint($pdo, $tables, true)) throw new RuntimeException('Post-cleanup read check changed retained data.');
    $result = ['database' => $target, 'removed_columns' => ['asset.unit_of_measure', 'asset_batch.unit_of_measure'], 'asset_rows_preserved' => count($backup['tables']['asset']['rows']), 'batch_rows_preserved' => count($backup['tables']['asset_batch']['rows']), 'business_table_fingerprints_preserved' => count($before), 'business_columns' => count($expected['columns']), 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'migration' => $marker, 'smoke' => $checks, 'verified_at' => $expected['verified_at']];
    $write($root.'/docs/unit-of-measure-cleanup-applied.json', $result);
    $write($dir.'/result.json', $result);
    echo json_encode($result, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
}
