<?php
// Local operator tool; this directory and its backups are denied by Apache.
use App\Services\DatabaseBaselineValidator;
use App\Services\InventorySchemaPrerequisites;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

$root = dirname(__DIR__);
require $root.'/backend-laravel/vendor/autoload.php';
$mode = $argv[1] ?? '';
if (!in_array($mode, ['--rehearse', '--apply'], true)) throw new RuntimeException('Choose --rehearse or --apply.');
$target = 'pcpe_phase1b2_clean_production_20261007';
$marker = '2026_10_16_000001_correct_user_status_default_and_inventory_count_index';
$migrationPath = $root.'/backend-laravel/database/migrations/'.$marker.'.php';
$env = Dotenv\Dotenv::parse(file_get_contents($root.'/backend-laravel/.env'));
if ($env['DB_HOST'] !== '127.0.0.1' || $env['DB_PORT'] !== '33318' || $env['DB_DATABASE'] !== $target || !empty($env['DB_URL'])) throw new RuntimeException('Unexpected deployment configuration.');
$secret = json_decode(file_get_contents('C:/Users/datah/PCPE-MariaDB/production-clean-20261007/connection-private.json'), true, 512, JSON_THROW_ON_ERROR);
$connect = static fn (string $name) => new PDO('mysql:host=127.0.0.1;port=33318;dbname='.$name.';charset=utf8mb4', 'root', $secret['admin_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$pdo = $connect($target);
$identity = $pdo->query('SELECT DATABASE() db, @@port port, @@datadir datadir')->fetch();
if ($identity['db'] !== $target || (int) $identity['port'] !== 33318 || strtolower(str_replace('\\', '/', rtrim($identity['datadir'], '/\\'))) !== 'c:/users/datah/pcpe-mariadb/production-clean-20261007/data') throw new RuntimeException('Unexpected server identity.');
$package = $root.'/backend-laravel/database/baseline/pcpe-phase1a-v1';
$source = json_decode(file_get_contents($root.'/docs/schema-after-single-inventory-clerk.json'), true, 512, JSON_THROW_ON_ERROR);
$metadata = static fn (PDO $connection, string $name) => (new DatabaseBaselineValidator($connection, $name, $package))->metadata();
$beforeMeta = $metadata($pdo, $target);
foreach ($beforeMeta as $section => $rows) {
    if (array_values(array_filter($rows, fn ($r) => $r['TABLE_NAME'] !== 'migrations')) !== $source[$section]) throw new RuntimeException('Unexpected pre-migration metadata: '.$section);
}
$afterMeta = $beforeMeta;
foreach ($afterMeta['columns'] as &$column) {
    if ($column['TABLE_NAME'] === 'user' && $column['COLUMN_NAME'] === 'status_id') $column['COLUMN_DEFAULT'] = '16';
}
unset($column);
$afterMeta['indexes'] = array_values(array_filter($afterMeta['indexes'], fn ($r) => $r['TABLE_NAME'] !== 'inventory_count' || $r['INDEX_NAME'] !== 'uq_session_asset'));
$tables = array_column($beforeMeta['tables'], 'TABLE_NAME');
$fingerprint = static function (PDO $connection) use ($tables): array {
    $result = [];
    foreach ($tables as $table) {
        if ($table === 'migrations') continue;
        $rows = array_map(fn ($row) => json_encode($row, JSON_THROW_ON_ERROR), $connection->query('SELECT * FROM `'.$table.'`')->fetchAll());
        sort($rows, SORT_STRING);
        $result[$table] = ['rows' => count($rows), 'sha256' => hash('sha256', implode("\n", $rows))];
    }
    return $result;
};
$write = static function (string $path, array $value): string {
    $json = json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
    if (file_put_contents($path, $json, LOCK_EX) !== strlen($json) || hash_file('sha256', $path) !== hash('sha256', $json)) throw new RuntimeException('Artifact write verification failed.');
    return hash('sha256', $json);
};
$app = require $root.'/backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$admin = array_replace(config('database.connections.mysql'), ['username' => 'root', 'password' => $secret['admin_password'], 'url' => null]);
$select = static function (string $name) use ($admin): void {
    config(['database.connections.status_index_operator' => array_replace($admin, ['database' => $name])]);
    DB::purge('status_index_operator');
    DB::setDefaultConnection('status_index_operator');
};
$now = static fn () => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM);
$stamp = (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format('Ymd-His');
$dir = $root.'/.tmp/status-index-cleanup-'.$stamp;
if (!mkdir($dir, 0700)) throw new RuntimeException('Cannot create private backup directory.');
$maintenanceStarted = false;
$clone = null;
$cloneCreated = false;
try {
    if ($mode === '--apply') {
        $rehearsal = json_decode(file_get_contents($root.'/docs/status-index-cleanup-rehearsal.json'), true, 512, JSON_THROW_ON_ERROR);
        if ($rehearsal['status'] !== 'passed' || $rehearsal['migration_sha256'] !== hash_file('sha256', $migrationPath)) throw new RuntimeException('A passing rehearsal for this migration is required.');
        if ($app->isDownForMaintenance()) throw new RuntimeException('Application already under maintenance; preserve that state.');
        if (Artisan::call('down', ['--retry' => 15]) !== 0) throw new RuntimeException('Cannot pause application writers.');
        $maintenanceStarted = true;
    }
    $pdo->exec('SET SESSION lock_wait_timeout=15');
    $pdo->exec('LOCK TABLES '.implode(', ', array_map(fn ($table) => '`'.$table.'` READ', $tables)));
    try {
        $backup = ['database' => $target, 'captured_at' => $now(), 'metadata' => $beforeMeta, 'tables' => []];
        foreach ($tables as $table) {
            $ddl = $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table'];
            if ($table !== 'migrations' && preg_replace('/ AUTO_INCREMENT=\d+/', '', $ddl) !== $source['create_table_sql'][$table]) throw new RuntimeException('Unexpected pre-migration DDL: '.$table);
            $backup['tables'][$table] = ['ddl' => $ddl, 'rows' => $pdo->query('SELECT * FROM `'.$table.'`')->fetchAll()];
        }
        $before = $fingerprint($pdo);
        $backupHash = $write($dir.'/database-before.json', $backup);
        $sequences = $pdo->query("SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'migrations' ORDER BY TABLE_NAME")->fetchAll();
    } finally { $pdo->exec('UNLOCK TABLES'); }
    if ($mode === '--rehearse') {
        $clone = 'pcpe_phase1b2_status_index_rehearsal_'.str_replace('-', '_', $stamp);
        if (!preg_match('/^pcpe_phase1b2_status_index_rehearsal_\d{8}_\d{6}$/D', $clone) || $clone === $target) throw new RuntimeException('Unsafe rehearsal target.');
        $pdo->exec('CREATE DATABASE `'.$clone.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci');
        $cloneCreated = true;
        $copy = $connect($clone);
        $copy->exec('SET FOREIGN_KEY_CHECKS=0');
        foreach ($backup['tables'] as $data) $copy->exec($data['ddl']);
        foreach ($backup['tables'] as $table => $data) {
            $generated = array_column(array_filter($beforeMeta['columns'], fn ($c) => $c['TABLE_NAME'] === $table && !empty($c['GENERATION_EXPRESSION'])), 'COLUMN_NAME');
            foreach ($data['rows'] as $row) {
                foreach ($generated as $column) unset($row[$column]);
                $columns = implode(',', array_map(fn ($c) => '`'.$c.'`', array_keys($row)));
                $copy->prepare('INSERT INTO `'.$table.'` ('.$columns.') VALUES ('.implode(',', array_fill(0, count($row), '?')).')')->execute(array_values($row));
            }
        }
        $copy->exec('SET FOREIGN_KEY_CHECKS=1');
        if ($before !== $fingerprint($copy)) throw new RuntimeException('Clone restore differs from source.');
        $select($clone);
        $migration = require $migrationPath;
        $migration->up();
        $migration->up();
        if ($afterMeta !== $metadata($copy, $clone) || $before !== $fingerprint($copy)) throw new RuntimeException('Migration/retry changed unexpected schema or records.');
        $migration->down();
        if ($beforeMeta !== $metadata($copy, $clone) || $before !== $fingerprint($copy)) throw new RuntimeException('Rollback did not restore the original schema and rows.');
        $migration->up();
        app(InventorySchemaPrerequisites::class)->assertTables(['user', 'inventory_count']);
        app(InventorySchemaPrerequisites::class)->assertCore();
        DB::beginTransaction();
        try {
            DB::table('user')->insert(['user_id' => -2000000001, 'username' => 'status-index-default-fixture', 'password' => 'unusable-test-value']);
            if ((int) DB::table('user')->where('user_id', -2000000001)->value('status_id') !== 16) throw new RuntimeException('Omitted status did not default to Active.');
            DB::table('user')->insert(['user_id' => -2000000002, 'username' => 'status-index-disabled-fixture', 'password' => 'unusable-test-value', 'status_id' => 17]);
            if ((int) DB::table('user')->where('user_id', -2000000002)->value('status_id') !== 17) throw new RuntimeException('Explicit Disabled status changed.');
            DB::table('user')->insert(['user_id' => -2000000003, 'username' => 'status-index-null-fixture', 'password' => 'unusable-test-value', 'status_id' => null]);
            if (DB::table('user')->where('user_id', -2000000003)->value('status_id') !== null) throw new RuntimeException('Nullable account status changed.');
            foreach ([-2000000001, -2000000002] as $id) DB::table('inventory_count_session')->insert(['inventory_count_session_id' => $id, 'session_name' => 'Index rehearsal', 'created_by_user_id' => -2000000001]);
            $assetId = DB::table('asset')->value('asset_id');
            if (!$assetId) throw new RuntimeException('An existing asset is required for uniqueness checks.');
            $row = ['inventory_count_session_id' => -2000000001, 'asset_id' => $assetId];
            DB::table('inventory_count')->insert(['inventory_count_id' => -2000000001] + $row);
            $rejected = false;
            try { DB::table('inventory_count')->insert(['inventory_count_id' => -2000000002] + $row); }
            catch (Illuminate\Database\QueryException $e) { if ((int) ($e->errorInfo[1] ?? 0) !== 1062) throw $e; $rejected = true; }
            if (!$rejected) throw new RuntimeException('Duplicate session/asset pair was accepted.');
            DB::table('inventory_count')->insert(['inventory_count_id' => -2000000003, 'inventory_count_session_id' => -2000000002, 'asset_id' => $assetId]);
            foreach ([-2000000004, -2000000005] as $id) DB::table('inventory_count')->insert(['inventory_count_id' => $id, 'inventory_count_session_id' => -2000000001, 'asset_id' => null]);
        } finally { DB::rollBack(); }
        if ($before !== $fingerprint($copy)) throw new RuntimeException('Rehearsal fixtures were not fully rolled back.');
        $result = ['status' => 'passed', 'source_database' => $target, 'migration_sha256' => hash_file('sha256', $migrationPath), 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'checks' => ['exact_metadata_delta', 'all_existing_rows_preserved', 'repeat_up', 'down_and_up', 'omitted_status_defaults_active', 'explicit_disabled_and_null_preserved', 'duplicate_pair_rejected', 'same_asset_in_another_session_allowed', 'multiple_null_assets_allowed', 'runtime_user_and_inventory_contracts'], 'verified_at' => $now()];
        $write($root.'/docs/status-index-cleanup-rehearsal.json', $result);
    } else {
        $select($target);
        if (Artisan::call('migrate', ['--path' => 'database/migrations/'.$marker.'.php', '--force' => true]) !== 0) throw new RuntimeException('Migration command failed.');
        if ($afterMeta !== $metadata($pdo, $target)) throw new RuntimeException('Unexpected deployed metadata delta.');
        if ($before !== $fingerprint($pdo)) throw new RuntimeException('Existing business rows changed.');
        if ($sequences !== $pdo->query("SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'migrations' ORDER BY TABLE_NAME")->fetchAll()) throw new RuntimeException('Business AUTO_INCREMENT values changed.');
        $snapshot = $source;
        foreach ($afterMeta as $section => $rows) $snapshot[$section] = array_values(array_filter($rows, fn ($r) => $r['TABLE_NAME'] !== 'migrations'));
        foreach ($source['create_table_sql'] as $table => $ddl) {
            $expectedDdl = $ddl;
            if ($table === 'user') $expectedDdl = str_replace('  `status_id` int(11) DEFAULT 11,', '  `status_id` int(11) DEFAULT 16,', $ddl);
            if ($table === 'inventory_count') $expectedDdl = str_replace("  UNIQUE KEY `uq_session_asset` (`inventory_count_session_id`,`asset_id`),\n", '', $ddl);
            $actualDdl = preg_replace('/ AUTO_INCREMENT=\d+/', '', $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table']);
            if ($expectedDdl !== $actualDdl) throw new RuntimeException('Unexpected deployed DDL: '.$table);
            $snapshot['create_table_sql'][$table] = $actualDdl;
        }
        $snapshot['applied_migrations'][] = $marker;
        $snapshot['verified_at'] = $now();
        $write($root.'/docs/schema-after-status-index-cleanup.json', $snapshot);
        // Verify the normal least-privilege connection; do not elevate its grants.
        DB::setDefaultConnection('mysql');
        DB::purge('mysql');
        DB::statement('START TRANSACTION READ ONLY');
        try {
            app(InventorySchemaPrerequisites::class)->assertTables(['user', 'inventory_count']);
            app(InventorySchemaPrerequisites::class)->assertCore();
            app(App\Services\FundTechnicianPrerequisites::class)->assertTechnicianSchema();
            app(App\Services\SettingsAuthSchemaPrerequisites::class)->assertAuthentication();
        } finally { DB::connection()->getPdo()->rollBack(); }
        $result = ['status' => 'passed', 'database' => $target, 'migration' => $marker, 'migration_sha256' => hash_file('sha256', $migrationPath), 'backup_path' => $dir, 'backup_sha256' => $backupHash, 'business_tables_preserved' => count($before), 'user_rows_preserved' => $before['user']['rows'], 'inventory_count_rows_preserved' => $before['inventory_count']['rows'], 'existing_statuses_unchanged' => true, 'business_auto_increment_preserved' => true, 'runtime_schema_contracts' => 'passed', 'user_status_default' => 16, 'retained_unique_index' => 'unique_session_asset', 'removed_duplicate_index' => 'uq_session_asset', 'migration_registry' => $pdo->query('SELECT id,migration,batch FROM migrations ORDER BY id')->fetchAll(), 'verified_at' => $snapshot['verified_at']];
        $write($root.'/docs/status-index-cleanup-applied.json', $result);
    }
    $write($dir.'/result.json', $result);
    echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
} finally {
    if ($cloneCreated) {
        DB::purge('status_index_operator');
        $pdo->exec('DROP DATABASE `'.$clone.'`');
    }
    if ($maintenanceStarted) Artisan::call('up');
}
