<?php
// Local operator tool. Apache denies access to this directory and its private backups.
use App\Http\Controllers\Api\AssetsController;
use App\Http\Controllers\Api\InspectionsController;
use App\Services\DatabaseBaselineValidator;
use App\Services\InspectionSchemaPrerequisites;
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
$marker = '2026_10_16_000002_remove_asset_registration_inspection_link';
$migrationPath = $root.'/backend-laravel/database/migrations/'.$marker.'.php';
$sourcePath = $root.'/docs/schema-after-status-index-cleanup.json';
$evidencePrefix = $root.'/docs/registration-inspection-link-removal-';
$removedColumn = 'registration_inspection_assignment_id';
$removedConstraint = 'fk_final_964c209a193b4eda800b';
$env = Dotenv\Dotenv::parse(file_get_contents($root.'/backend-laravel/.env'));
if (($env['DB_CONNECTION'] ?? '') !== 'mysql' || ($env['DB_HOST'] ?? '') !== '127.0.0.1' || ($env['DB_PORT'] ?? '') !== '33318'
    || ($env['DB_DATABASE'] ?? '') !== $target || !empty($env['DB_URL'])) throw new RuntimeException('Unexpected deployment configuration.');
$secret = json_decode(file_get_contents('C:/Users/datah/PCPE-MariaDB/production-clean-20261007/connection-private.json'), true, 512, JSON_THROW_ON_ERROR);
$connect = static fn (string $name) => new PDO('mysql:host=127.0.0.1;port=33318;dbname='.$name.';charset=utf8mb4', 'root', $secret['admin_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$pdo = $connect($target);
$identity = $pdo->query('SELECT DATABASE() db, @@port port, @@datadir datadir')->fetch();
if ($identity['db'] !== $target || (int) $identity['port'] !== 33318
    || strtolower(str_replace('\\', '/', rtrim($identity['datadir'], '/\\'))) !== 'c:/users/datah/pcpe-mariadb/production-clean-20261007/data') throw new RuntimeException('Unexpected server identity.');
$package = $root.'/backend-laravel/database/baseline/pcpe-phase1a-v1';
$source = json_decode(file_get_contents($sourcePath), true, 512, JSON_THROW_ON_ERROR);
$metadata = static fn (PDO $connection, string $name) => (new DatabaseBaselineValidator($connection, $name, $package))->metadata();
$beforeMeta = $metadata($pdo, $target);
foreach ($beforeMeta as $section => $rows) {
    if (array_values(array_filter($rows, fn ($row) => $row['TABLE_NAME'] !== 'migrations')) !== $source[$section]) throw new RuntimeException('Unexpected pre-migration metadata: '.$section);
}
$removedMetadata = array_values(array_filter($beforeMeta['columns'], fn ($row) => $row['TABLE_NAME'] === 'asset' && $row['COLUMN_NAME'] === $removedColumn));
if (count($removedMetadata) !== 1) throw new RuntimeException('Expected exactly one registration inspection column.');
$removedOrdinal = (int) $removedMetadata[0]['ORDINAL_POSITION'];
$afterMeta = $beforeMeta;
$afterMeta['columns'] = array_values(array_filter($afterMeta['columns'], fn ($row) => $row['TABLE_NAME'] !== 'asset' || $row['COLUMN_NAME'] !== $removedColumn));
foreach ($afterMeta['columns'] as &$column) {
    if ($column['TABLE_NAME'] === 'asset' && (int) $column['ORDINAL_POSITION'] > $removedOrdinal) --$column['ORDINAL_POSITION'];
}
unset($column);
$afterMeta['indexes'] = array_values(array_filter($afterMeta['indexes'], fn ($row) => $row['TABLE_NAME'] !== 'asset' || $row['INDEX_NAME'] !== $removedConstraint));
$afterMeta['fks'] = array_values(array_filter($afterMeta['fks'], fn ($row) => $row['TABLE_NAME'] !== 'asset' || $row['CONSTRAINT_NAME'] !== $removedConstraint));
if (count($beforeMeta['indexes']) - count($afterMeta['indexes']) !== 1 || count($beforeMeta['fks']) - count($afterMeta['fks']) !== 1) throw new RuntimeException('Unexpected registration inspection index or foreign key.');
$expectedDdl = $source['create_table_sql'];
$assetDdlLines = explode("\n", $expectedDdl['asset']);
$assetDdlLines = array_values(array_filter($assetDdlLines, static fn ($line) => !str_starts_with($line, '  `registration_inspection_assignment_id` ')
    && !str_starts_with($line, '  KEY `fk_final_964c209a193b4eda800b` ')
    && !str_starts_with($line, '  CONSTRAINT `fk_final_964c209a193b4eda800b` ')));
if (count(explode("\n", $expectedDdl['asset'])) - count($assetDdlLines) !== 3) throw new RuntimeException('Unexpected source asset DDL.');
$expectedDdl['asset'] = str_replace(",\n) ENGINE", "\n) ENGINE", implode("\n", $assetDdlLines));
$tables = array_column($beforeMeta['tables'], 'TABLE_NAME');
$projectedColumns = [];
foreach ($afterMeta['columns'] as $column) {
    if ($column['TABLE_NAME'] !== 'migrations') $projectedColumns[$column['TABLE_NAME']][] = $column['COLUMN_NAME'];
}
$fingerprint = static function (PDO $connection) use ($projectedColumns): array {
    $result = [];
    foreach ($projectedColumns as $table => $columns) {
        $sql = 'SELECT '.implode(',', array_map(fn ($column) => '`'.$column.'`', $columns)).' FROM `'.$table.'`';
        $rows = array_map(fn ($row) => json_encode($row, JSON_THROW_ON_ERROR), $connection->query($sql)->fetchAll());
        sort($rows, SORT_STRING);
        $result[$table] = ['rows' => count($rows), 'sha256' => hash('sha256', implode("\n", $rows))];
    }
    return $result;
};
$hash = static fn (array $value) => hash('sha256', json_encode($value, JSON_THROW_ON_ERROR));
$sequenceRows = static fn (PDO $connection) => $connection->query("SELECT TABLE_NAME,AUTO_INCREMENT FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME<>'migrations' ORDER BY TABLE_NAME")->fetchAll();
$assertDdl = static function (PDO $connection) use ($expectedDdl): void {
    foreach ($expectedDdl as $table => $expected) {
        $actual = preg_replace('/ AUTO_INCREMENT=\d+/', '', $connection->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table']);
        if ($actual !== $expected) throw new RuntimeException('Unexpected post-migration DDL: '.$table);
    }
};
$write = static function (string $path, array $value): string {
    $json = json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
    if (file_put_contents($path, $json, LOCK_EX) !== strlen($json) || hash_file('sha256', $path) !== hash('sha256', $json)) throw new RuntimeException('Artifact write verification failed.');
    return hash('sha256', $json);
};
$app = require $root.'/backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
// Controller GET checks use only an in-memory cache and session, including on the normal runtime connection.
config(['cache.default' => 'array', 'session.driver' => 'array']);
$admin = array_replace(config('database.connections.mysql'), ['username' => 'root', 'password' => $secret['admin_password'], 'url' => null]);
$operatorConnection = 'registration_link_operator';
$select = static function (string $name) use ($admin, $operatorConnection): void {
    config(['database.connections.'.$operatorConnection => array_replace($admin, ['database' => $name])]);
    DB::purge($operatorConnection);
    DB::setDefaultConnection($operatorConnection);
};
$now = static fn () => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM);
$stamp = (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format('Ymd-His');
$dir = $root.'/.tmp/registration-inspection-link-removal-'.$stamp;
if (!mkdir($dir, 0700)) throw new RuntimeException('Cannot create private backup directory.');
$maintenanceStarted = false;
$clone = null;
$cloneCreated = false;
$copy = null;
try {
    if ($mode === '--apply') {
        $rehearsal = json_decode(file_get_contents($evidencePrefix.'rehearsal.json'), true, 512, JSON_THROW_ON_ERROR);
        if ($rehearsal['status'] !== 'passed' || $rehearsal['migration_sha256'] !== hash_file('sha256', $migrationPath)
            || $rehearsal['operator_sha256'] !== hash_file('sha256', __FILE__) || $rehearsal['source_snapshot_sha256'] !== hash_file('sha256', $sourcePath)) throw new RuntimeException('A passing rehearsal for these exact artifacts is required.');
        if ($app->isDownForMaintenance()) throw new RuntimeException('Application already under maintenance; preserve that state.');
        if (Artisan::call('down', ['--retry' => 15]) !== 0) throw new RuntimeException('Cannot pause application writers.');
        $maintenanceStarted = true;
    }
    $pdo->exec('SET SESSION lock_wait_timeout=15');
    $pdo->exec('LOCK TABLES '.implode(', ', array_map(fn ($table) => '`'.$table.'` READ', $tables)));
    try {
        if ($metadata($pdo, $target) !== $beforeMeta) throw new RuntimeException('Schema changed before the backup lock.');
        $backup = ['database' => $target, 'captured_at' => $now(), 'metadata' => $beforeMeta, 'tables' => []];
        foreach ($tables as $table) {
            $ddl = $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch()['Create Table'];
            if ($table !== 'migrations' && preg_replace('/ AUTO_INCREMENT=\d+/', '', $ddl) !== $source['create_table_sql'][$table]) throw new RuntimeException('Unexpected pre-migration DDL: '.$table);
            $backup['tables'][$table] = ['ddl' => $ddl, 'rows' => $pdo->query('SELECT * FROM `'.$table.'`')->fetchAll()];
        }
        $before = $fingerprint($pdo);
        $sequences = $sequenceRows($pdo);
        $linkedAssets = $pdo->query('SELECT asset_id,registration_inspection_assignment_id FROM asset WHERE registration_inspection_assignment_id IS NOT NULL ORDER BY asset_id')->fetchAll();
        if (!$linkedAssets) throw new RuntimeException('Historical registration links are required for this rehearsal.');
        $linkedAssignmentIds = array_values(array_unique(array_column($linkedAssets, $removedColumn)));
        $linkedAssetByAssignment = [];
        foreach ($linkedAssets as $row) {
            $id = (int) $row[$removedColumn];
            if (isset($linkedAssetByAssignment[$id]) && $linkedAssetByAssignment[$id] !== (int) $row['asset_id']) throw new RuntimeException('A registration inspection is shared across different assets.');
            $linkedAssetByAssignment[$id] = (int) $row['asset_id'];
        }
        $directHistory = static function (PDO $connection) use ($linkedAssetByAssignment, $hash): array {
            $assignments = [];
            $records = [];
            foreach ($linkedAssetByAssignment as $id => $assetId) {
                $statement = $connection->prepare('SELECT * FROM inspection_assignment WHERE inspection_assignment_id=? ORDER BY inspection_assignment_id');
                $statement->execute([$id]);
                $assignment = $statement->fetch();
                if (!$assignment || (int) ($assignment['asset_id'] ?? 0) !== $assetId || !in_array($assignment['status'], ['Completed', 'Cancelled'], true)) throw new RuntimeException('Historical registration assignment must be closed and directly linked to the same asset.');
                $assignments[] = $assignment;
                $statement = $connection->prepare('SELECT * FROM inspection_record WHERE inspection_assignment_id=? ORDER BY inspection_id');
                $statement->execute([$id]);
                foreach ($statement->fetchAll() as $record) {
                    if ((int) ($record['asset_id'] ?? 0) !== $assetId) throw new RuntimeException('Historical inspection result must directly reference the same asset.');
                    $records[] = $record;
                }
            }
            return ['assignments' => count($assignments), 'records' => count($records), 'assignments_sha256' => $hash($assignments), 'records_sha256' => $hash($records)];
        };
        $historyBefore = $directHistory($pdo);
        $linkedRecordIdsByAssignment = [];
        foreach ($backup['tables']['inspection_record']['rows'] as $record) {
            $assignmentId = (int) ($record['inspection_assignment_id'] ?? 0);
            if (isset($linkedAssetByAssignment[$assignmentId])) $linkedRecordIdsByAssignment[$assignmentId][] = (int) $record['inspection_id'];
        }
        foreach ($linkedRecordIdsByAssignment as &$recordIds) sort($recordIds, SORT_NUMERIC);
        unset($recordIds);
        $backupHash = $write($dir.'/database-before.json', $backup);
    } finally { $pdo->exec('UNLOCK TABLES'); }
    $sourceBusinessHash = $hash($before);
    if ($mode === '--apply' && $rehearsal['source_business_sha256'] !== $sourceBusinessHash) throw new RuntimeException('Business data changed since rehearsal; rehearse the current data before applying.');
    $runtimeChecks = static function () use ($linkedAssets, $historyBefore, $linkedRecordIdsByAssignment): array {
        app(InventorySchemaPrerequisites::class)->assertCore();
        app(InventorySchemaPrerequisites::class)->assertTables(['asset', 'asset_batch', 'user', 'inventory_count']);
        app(InspectionSchemaPrerequisites::class)->assertCore();
        $custodian = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')
            ->where('u.status_id', 16)->whereRaw("LOWER(t.role) = 'property custodian'")->orderBy('u.user_id')->first(['u.user_id', 'u.user_type_id']);
        if (!$custodian) throw new RuntimeException('An active Property Custodian is required for controller read checks.');
        $request = static function (string $path, array $query = []) use ($custodian): Request {
            $request = Request::create($path, 'GET', $query);
            $session = new Store('registration-link-check', new ArraySessionHandler(120));
            $session->put(['user_id' => (int) $custodian->user_id, 'user_type_id' => (int) $custodian->user_type_id, 'user_type' => 'Property Custodian']);
            $request->setLaravelSession($session);
            return $request;
        };
        $decode = static function ($response): array {
            if ($response->getStatusCode() !== 200) throw new RuntimeException('A controller GET check did not return HTTP 200.');
            return json_decode($response->getContent(), true, 512, JSON_THROW_ON_ERROR);
        };
        $assets = $decode(app(AssetsController::class)->index($request('/api/assets')));
        if (!isset($assets['assets'], $assets['archived_assets'], $assets['registration_assets'])) throw new RuntimeException('Asset listing response is incomplete.');
        $assignments = $decode(app(InspectionsController::class)->index($request('/api/inspections', ['action' => 'assignments'])));
        $history = $decode(app(InspectionsController::class)->index($request('/api/inspections', ['action' => 'history'])));
        if (!isset($assignments['assignments'], $history['records'])) throw new RuntimeException('Inspection listing response is incomplete.');
        $details = 0;
        $linkedRecords = 0;
        foreach ($linkedAssets as $row) {
            $detail = $decode(app(InspectionsController::class)->index($request('/api/inspections', ['action' => 'detail', 'inspection_assignment_id' => (int) $row['registration_inspection_assignment_id']])));
            if ((int) ($detail['assignment']['asset_id'] ?? 0) !== (int) $row['asset_id'] || (int) ($detail['asset']['asset_id'] ?? 0) !== (int) $row['asset_id']) throw new RuntimeException('Historical inspection detail lost its directly linked asset.');
            $recordIds = array_map(fn ($record) => (int) $record['inspection_id'], $detail['current_inspections'] ?? []);
            sort($recordIds, SORT_NUMERIC);
            if ($recordIds !== ($linkedRecordIdsByAssignment[(int) $row['registration_inspection_assignment_id']] ?? [])) throw new RuntimeException('Historical inspection detail returned different results.');
            $linkedRecords += count($recordIds);
            ++$details;
        }
        if ($details !== $historyBefore['assignments'] || $linkedRecords !== $historyBefore['records']) throw new RuntimeException('Historical inspection detail counts changed.');
        return ['schema_contracts' => 'passed', 'asset_listing' => 'passed', 'inspection_assignments' => 'passed', 'inspection_history' => 'passed', 'historical_details_checked' => $details, 'historical_records_visible' => $linkedRecords];
    };
    if ($mode === '--rehearse') {
        $clone = 'pcpe_phase1b2_registration_link_rehearsal_'.str_replace('-', '_', $stamp);
        if (!preg_match('/^pcpe_phase1b2_registration_link_rehearsal_\d{8}_\d{6}$/D', $clone) || $clone === $target) throw new RuntimeException('Unsafe rehearsal target.');
        $pdo->exec('CREATE DATABASE `'.$clone.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci');
        $cloneCreated = true;
        $copy = $connect($clone);
        $copy->exec('SET FOREIGN_KEY_CHECKS=0');
        foreach ($backup['tables'] as $data) $copy->exec($data['ddl']);
        foreach ($backup['tables'] as $table => $data) {
            $generated = array_column(array_filter($beforeMeta['columns'], fn ($column) => $column['TABLE_NAME'] === $table && !empty($column['GENERATION_EXPRESSION'])), 'COLUMN_NAME');
            foreach ($data['rows'] as $row) {
                foreach ($generated as $column) unset($row[$column]);
                $columns = implode(',', array_map(fn ($column) => '`'.$column.'`', array_keys($row)));
                $copy->prepare('INSERT INTO `'.$table.'` ('.$columns.') VALUES ('.implode(',', array_fill(0, count($row), '?')).')')->execute(array_values($row));
            }
        }
        $copy->exec('SET FOREIGN_KEY_CHECKS=1');
        if ($beforeMeta !== $metadata($copy, $clone) || $before !== $fingerprint($copy) || $sequences !== $sequenceRows($copy) || $historyBefore !== $directHistory($copy)) throw new RuntimeException('Clone restore differs from source.');
        $select($clone);
        $migration = require $migrationPath;
        $guard = static function (callable $makeUnsafe) use ($migration, $copy, $clone, $metadata, $beforeMeta, $fingerprint, $before): void {
            DB::beginTransaction();
            try {
                $makeUnsafe();
                $rejected = false;
                try { $migration->up(); }
                catch (RuntimeException $error) {
                    if (!str_starts_with($error->getMessage(), 'Registration inspection history needs review:')) throw $error;
                    $rejected = true;
                }
                if (!$rejected || $metadata($copy, $clone) !== $beforeMeta) throw new RuntimeException('An unsafe historical registration link was not rejected without DDL.');
            } finally { DB::rollBack(); }
            if ($fingerprint($copy) !== $before) throw new RuntimeException('Historical guard fixture was not fully rolled back.');
        };
        $firstAssignmentId = (int) $linkedAssignmentIds[0];
        $firstRecord = DB::table('inspection_record')->whereIn('inspection_assignment_id', $linkedAssignmentIds)->orderBy('inspection_id')->first(['inspection_id', 'asset_id']);
        if (!$firstRecord) throw new RuntimeException('A historical inspection record is required for guard checks.');
        $firstRecordId = (int) $firstRecord->inspection_id;
        $differentAssignmentAssetId = DB::table('asset')->where('asset_id', '<>', $linkedAssetByAssignment[$firstAssignmentId])->orderBy('asset_id')->value('asset_id');
        $differentRecordAssetId = DB::table('asset')->where('asset_id', '<>', (int) $firstRecord->asset_id)->orderBy('asset_id')->value('asset_id');
        if (!$differentAssignmentAssetId || !$differentRecordAssetId) throw new RuntimeException('Another existing asset is required for direct-link mismatch guard checks.');
        $guard(fn () => DB::table('inspection_assignment')->where('inspection_assignment_id', $firstAssignmentId)->update(['asset_id' => $differentAssignmentAssetId]));
        $guard(fn () => DB::table('inspection_assignment')->where('inspection_assignment_id', $firstAssignmentId)->update(['status' => 'Assigned']));
        $guard(fn () => DB::table('inspection_record')->where('inspection_id', $firstRecordId)->update(['asset_id' => $differentRecordAssetId]));
        $migration->up();
        $migration->up();
        if ($afterMeta !== $metadata($copy, $clone) || $before !== $fingerprint($copy) || $sequences !== $sequenceRows($copy) || $historyBefore !== $directHistory($copy)) throw new RuntimeException('Migration/retry changed unexpected schema, records, or sequences.');
        $assertDdl($copy);
        $downRejected = false;
        try { $migration->down(); }
        catch (RuntimeException $error) {
            if (!str_starts_with($error->getMessage(), 'Forward-only cleanup.')) throw $error;
            $downRejected = true;
        }
        if (!$downRejected || $afterMeta !== $metadata($copy, $clone) || $before !== $fingerprint($copy)) throw new RuntimeException('Forward-only rollback did not preserve the deployed state.');
        DB::statement('START TRANSACTION READ ONLY');
        try { $runtime = $runtimeChecks(); }
        finally { DB::connection()->getPdo()->rollBack(); }
        if ($before !== $fingerprint($copy) || $sequences !== $sequenceRows($copy)) throw new RuntimeException('Controller GET checks changed business data or sequences.');
        $result = ['status' => 'passed', 'source_database' => $target, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__),
            'source_snapshot_sha256' => hash_file('sha256', $sourcePath), 'source_business_sha256' => $sourceBusinessHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash,
            'business_tables_preserved' => count($before), 'asset_rows_preserved' => $before['asset']['rows'], 'inspection_assignment_rows_preserved' => $before['inspection_assignment']['rows'],
            'inspection_record_rows_preserved' => $before['inspection_record']['rows'], 'historical_registration_links_removed' => count($linkedAssets),
            'historical_direct_links_preserved' => $historyBefore, 'business_auto_increment_preserved' => true,
            'checks' => ['private_full_backup_verified', 'clone_exact_restore', 'assignment_mismatched_direct_asset_rejected', 'open_assignment_rejected', 'record_mismatched_direct_asset_rejected', 'exact_metadata_and_ddl_delta', 'all_retained_business_values_preserved', 'repeat_up', 'forward_only_down_rejected', 'historical_direct_links_preserved', 'read_only_controller_gets'],
            'runtime_checks' => $runtime, 'verified_at' => $now()];
        $write($evidencePrefix.'rehearsal.json', $result);
    } else {
        $select($target);
        if (Artisan::call('migrate', ['--path' => 'database/migrations/'.$marker.'.php', '--force' => true]) !== 0) throw new RuntimeException('Migration command failed.');
        if ($afterMeta !== $metadata($pdo, $target) || $before !== $fingerprint($pdo) || $sequences !== $sequenceRows($pdo) || $historyBefore !== $directHistory($pdo)) throw new RuntimeException('Unexpected deployed schema, record, sequence, or history changes.');
        $assertDdl($pdo);
        $snapshot = $source;
        foreach ($afterMeta as $section => $rows) $snapshot[$section] = array_values(array_filter($rows, fn ($row) => $row['TABLE_NAME'] !== 'migrations'));
        $snapshot['create_table_sql'] = $expectedDdl;
        $snapshot['applied_migrations'][] = $marker;
        $snapshot['verified_at'] = $now();
        $write($root.'/docs/schema-after-registration-inspection-link-removal.json', $snapshot);
        // Normal application credentials must pass every check without changing grants.
        DB::setDefaultConnection('mysql');
        DB::purge('mysql');
        if (DB::connection()->getDatabaseName() !== $target || (int) DB::selectOne('SELECT @@port port')->port !== 33318) throw new RuntimeException('Unexpected normal runtime connection.');
        DB::statement('START TRANSACTION READ ONLY');
        try {
            $runtime = $runtimeChecks();
            app(App\Services\FundTechnicianPrerequisites::class)->assertTechnicianSchema();
            app(App\Services\SettingsAuthSchemaPrerequisites::class)->assertAuthentication();
        } finally { DB::connection()->getPdo()->rollBack(); }
        if ($before !== $fingerprint($pdo) || $sequences !== $sequenceRows($pdo) || $historyBefore !== $directHistory($pdo)) throw new RuntimeException('Normal runtime GET checks changed business data or sequences.');
        $result = ['status' => 'passed', 'database' => $target, 'migration' => $marker, 'migration_sha256' => hash_file('sha256', $migrationPath), 'operator_sha256' => hash_file('sha256', __FILE__),
            'source_snapshot_sha256' => hash_file('sha256', $sourcePath), 'source_business_sha256' => $sourceBusinessHash, 'backup_path' => $dir, 'backup_sha256' => $backupHash,
            'business_tables_preserved' => count($before), 'asset_rows_preserved' => $before['asset']['rows'], 'inspection_assignment_rows_preserved' => $before['inspection_assignment']['rows'],
            'inspection_record_rows_preserved' => $before['inspection_record']['rows'], 'historical_registration_links_removed' => count($linkedAssets),
            'historical_direct_links_preserved' => $historyBefore, 'business_auto_increment_preserved' => true, 'retained_business_values_preserved' => true,
            'removed_column' => $removedColumn, 'removed_foreign_key' => $removedConstraint, 'removed_index' => $removedConstraint, 'runtime_checks' => $runtime,
            'migration_registry' => $pdo->query('SELECT id,migration,batch FROM migrations ORDER BY id')->fetchAll(), 'verified_at' => $snapshot['verified_at']];
        $write($evidencePrefix.'applied.json', $result);
    }
    $write($dir.'/result.json', $result);
    echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n";
} finally {
    if ($cloneCreated) {
        if (!is_string($clone) || !preg_match('/^pcpe_phase1b2_registration_link_rehearsal_\d{8}_\d{6}$/D', $clone) || $clone === $target) throw new RuntimeException('Refusing unsafe rehearsal database cleanup.');
        DB::setDefaultConnection('mysql');
        DB::purge($operatorConnection);
        $copy = null;
        $pdo->exec('DROP DATABASE `'.$clone.'`');
    }
    if ($maintenanceStarted && Artisan::call('up') !== 0) throw new RuntimeException('Application maintenance recovery failed.');
}
