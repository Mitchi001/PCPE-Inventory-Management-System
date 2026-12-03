<?php

/**
 * Explicit opt-in integration harness, not loaded by the normal PHPUnit suite.
 * Usage: php tests/DatabaseBaseline/AdoptionRehearsal.php <private-config.json>
 * Config contains server credentials, mysql_binary, a private current-production dump,
 * a NEW disposable workspace path, and an output JSON path. Never commit that config/dump.
 */
declare(strict_types=1);

require dirname(__DIR__, 2).'/vendor/autoload.php';

use App\Services\DatabaseBaseline;
use Symfony\Component\Process\Process;

function demand(bool $ok, string $message): void
{
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

function copyDirectory(string $source, string $destination): void
{
    demand(!file_exists($destination), 'Refuse to overwrite a rehearsal directory.');
    mkdir($destination, 0777, true);
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($source, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST) as $file) {
        $relative = substr($file->getPathname(), strlen($source) + 1);
        $target = $destination.'/'.$relative;
        if ($file->isDir()) {
            mkdir($target, 0777, true);
        } else {
            copy($file->getPathname(), $target);
        }
    }
}

function connectTarget(array $config, ?string $database): PDO
{
    if ($database !== null) {
        DatabaseBaseline::assertIsolatedTarget($database);
    }
    $pdo = new PDO('mysql:host='.$config['host'].';port='.$config['port'].';charset=utf8mb4'.($database ? ';dbname='.$database : ''),
        $config['username'], $config['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    demand($pdo->query('SELECT DATABASE()')->fetchColumn() === $database, 'Target mismatch.');
    $pdo->exec("SET time_zone='+00:00'");
    return $pdo;
}

function state(PDO $pdo, string $database, bool $includeRegistry = true): array
{
    demand($pdo->query('SELECT DATABASE()')->fetchColumn() === $database, 'Snapshot target mismatch.');
    $q = $pdo->prepare("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME");
    $q->execute([$database]);
    $result = [];
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $table) {
        if (!$includeRegistry && $table === 'migrations') {
            continue;
        }
        demand((bool) preg_match('/^[a-z0-9_]+$/D', $table), 'Unexpected identifier.');
        $ddl = $pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch(PDO::FETCH_NUM)[1];
        $rows = $pdo->query('SELECT * FROM `'.$table.'`')->fetchAll();
        $encoded = array_map(fn (array $row) => json_encode($row, JSON_THROW_ON_ERROR), $rows);
        sort($encoded, SORT_STRING);
        $result[$table] = ['ddl' => $ddl, 'rows' => count($rows), 'sha256' => hash('sha256', json_encode($encoded, JSON_THROW_ON_ERROR))];
    }
    return $result;
}

function command(array $config, array $arguments, string $defaultDatabase, bool $success = true): string
{
    DatabaseBaseline::assertIsolatedTarget($defaultDatabase);
    $env = ['APP_ENV' => 'testing', 'APP_KEY' => 'base64:'.base64_encode(str_repeat('r', 32)),
        'DB_CONNECTION' => 'mysql', 'DB_HOST' => $config['host'], 'DB_PORT' => (string) $config['port'],
        'DB_DATABASE' => $defaultDatabase, 'DB_USERNAME' => $config['username'], 'DB_PASSWORD' => $config['password'],
        'DB_URL' => '', 'DB_SOCKET' => '', 'DB_CHARSET' => 'utf8mb4', 'DB_COLLATION' => 'utf8mb4_unicode_ci',
        'CACHE_STORE' => 'array', 'SESSION_DRIVER' => 'array', 'QUEUE_CONNECTION' => 'sync', 'LOG_CHANNEL' => 'stderr',
        'APP_CONFIG_CACHE' => 'bootstrap/cache/config.php',
        'APP_SERVICES_CACHE' => 'bootstrap/cache/services.php',
        'APP_PACKAGES_CACHE' => 'bootstrap/cache/packages.php',
        'APP_ROUTES_CACHE' => 'bootstrap/cache/routes.php',
        'APP_EVENTS_CACHE' => 'bootstrap/cache/events.php'];
    $process = new Process(array_merge([PHP_BINARY, $config['workspace'].'/artisan'], $arguments, ['--no-interaction']), $config['workspace'], $env);
    $process->setTimeout(120);
    $process->run();
    $output = $process->getOutput().$process->getErrorOutput();
    if ($process->isSuccessful() !== $success) {
        file_put_contents(dirname($config['output']).'/rehearsal-command-error-private.txt', $output);
        throw new RuntimeException('Unexpected command outcome: '.implode(' ', $arguments).'; private error artifact saved.');
    }
    return $output;
}

function createTarget(array $config, PDO $server, string $suffix, string $sql, array &$created): string
{
    $database = 'pcpe_phase1b2_'.gmdate('Ymd_His').'_'.bin2hex(random_bytes(3)).'_'.$suffix;
    DatabaseBaseline::assertIsolatedTarget($database);
    $exists = $server->prepare('SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');
    $exists->execute([$database]);
    demand((int) $exists->fetchColumn() === 0, 'Disposable database already exists.');
    demand($server->query('SELECT DATABASE()')->fetchColumn() === null, 'Server connection must have no selected database.');
    $server->exec('CREATE DATABASE `'.$database.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci');
    $created[] = $database;
    $process = new Process([$config['mysql_binary'], '--no-defaults', '--host='.$config['host'], '--port='.$config['port'],
        '--user='.$config['username'], '--default-character-set=utf8mb4', '--database='.$database], null, ['MYSQL_PWD' => $config['password']]);
    $process->setInput(fopen($sql, 'r'));
    $process->setTimeout(120);
    $process->run();
    demand($process->isSuccessful(), 'Isolated import failed (no SQL/data emitted).');
    return $database;
}

function registrySql(): string
{
    return 'CREATE TABLE migrations (id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, migration VARCHAR(255) NOT NULL, batch INT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
}

function markerRows(PDO $pdo): array
{
    return $pdo->query('SELECT id,migration,batch FROM migrations ORDER BY id')->fetchAll();
}

$configPath = $argv[1] ?? '';
demand(is_file($configPath), 'Explicit private rehearsal configuration file required.');
$config = json_decode(file_get_contents($configPath), true, 512, JSON_THROW_ON_ERROR);
$root = str_replace('\\', '/', dirname(__DIR__, 2));
demand(is_file($config['production_dump']), 'Current verified private clone dump required.');
demand(!file_exists($config['workspace']), 'Rehearsal workspace must not exist.');
demand((bool) preg_match('/^pcpe-phase1b2-copy-[a-f0-9]+$/D', basename($config['workspace'])), 'Unexpected workspace name.');
$created = [];
$results = [];
$server = connectTarget($config, null);
try {
    mkdir($config['workspace'], 0777, true);
    foreach (['app', 'config', 'routes'] as $directory) {
        copyDirectory($root.'/'.$directory, $config['workspace'].'/'.$directory);
    }
    mkdir($config['workspace'].'/bootstrap/cache', 0777, true);
    foreach (['app.php', 'providers.php'] as $file) {
        copy($root.'/bootstrap/'.$file, $config['workspace'].'/bootstrap/'.$file);
    }
    mkdir($config['workspace'].'/storage/framework/views', 0777, true);
    copyDirectory($root.'/database/baseline', $config['workspace'].'/database/baseline');
    copyDirectory($root.'/database/migration-markers', $config['workspace'].'/database/migration-markers');
    copyDirectory($root.'/database/migrations-history/pre-baseline', $config['workspace'].'/database/migrations-history/pre-baseline');
    demand(count(glob($config['workspace'].'/database/migrations-history/pre-baseline/*.php')) === 51, 'Unexpected historical file count.');
    mkdir($config['workspace'].'/database/migrations', 0777, true);
    $markerFile = DatabaseBaseline::MARKER.'.php';
    copy($root.'/database/migration-markers/'.$markerFile, $config['workspace'].'/database/migrations/'.$markerFile);
    $artisan = str_replace("__DIR__.'/vendor/autoload.php'", var_export($root.'/vendor/autoload.php', true), file_get_contents($root.'/artisan'));
    file_put_contents($config['workspace'].'/artisan', $artisan);
    copy($root.'/composer.json', $config['workspace'].'/composer.json');
    $schemaSql = $root.'/database/baseline/pcpe-phase1a-v1/schema.sql';
    $expectedMarker = [['id' => 1, 'migration' => DatabaseBaseline::MARKER, 'batch' => 1]];

    $existing = createTarget($config, $server, 'existing', $config['production_dump'], $created);
    $pdo = connectTarget($config, $existing);
    $before = state($pdo, $existing);
    demand(count($before) === 58, 'Clone must have exactly 58 tables.');
    $verify = command($config, ['database:baseline', 'verify', '--target='.$existing], $existing);
    $first = command($config, ['database:baseline', 'adopt', '--target='.$existing], $existing);
    demand(str_contains($first, '"status":"adopted"'), 'First adoption did not report adoption.');
    demand($before === state($pdo, $existing, false), 'Existing business rows/DDL/sequences changed.');
    demand(markerRows($pdo) === $expectedMarker, 'Unexpected initial repository contents.');
    $results['existing_adoption'] = ['passed' => true, 'business_tables_unchanged' => 58,
        'business_state_sha256' => hash('sha256', json_encode($before, JSON_THROW_ON_ERROR)), 'registry' => markerRows($pdo)];
    $adopted = state($pdo, $existing);
    $second = command($config, ['database:baseline', 'adopt', '--target='.$existing], $existing);
    demand(str_contains($second, '"status":"safe-no-op"'), 'Repeat adoption did not report a no-op.');
    demand(state($pdo, $existing) === $adopted, 'Repeat adoption changed state.');
    $results['repeat_adoption'] = ['passed' => true, 'result' => 'SAFE NO-OP'];
    $rollback = command($config, ['migrate:rollback', '--force'], $existing, false);
    demand(str_contains($rollback, 'forward-only'), 'Baseline rollback did not explicitly refuse.');
    demand(state($pdo, $existing) === $adopted, 'Baseline rollback changed state.');
    $results['ordinary_baseline_rollback'] = ['passed' => true, 'result' => 'refused; marker and business state unchanged'];

    $fresh = createTarget($config, $server, 'fresh', $schemaSql, $created);
    $freshPdo = connectTarget($config, $fresh);
    $freshBefore = state($freshPdo, $fresh);
    demand(array_sum(array_column($freshBefore, 'rows')) === 0, 'Fresh target contains rows.');
    command($config, ['database:baseline', 'adopt', '--target='.$fresh], $fresh);
    demand(state($freshPdo, $fresh, false) === $freshBefore && markerRows($freshPdo) === $expectedMarker, 'Fresh adoption failed preservation.');
    $results['fresh_tracking'] = ['passed' => true, 'all_58_business_tables_empty' => true, 'reference_seeding' => 'not needed for structural tracking; not performed'];

    $markerUp = createTarget($config, $server, 'marker_up', $schemaSql, $created);
    $markerPdo = connectTarget($config, $markerUp);
    $markerBefore = state($markerPdo, $markerUp);
    command($config, ['migrate', '--force'], $markerUp);
    demand(state($markerPdo, $markerUp, false) === $markerBefore && markerRows($markerPdo) === $expectedMarker, 'Validation-only up() changed baseline.');
    $results['validation_only_marker_up'] = ['passed' => true];

    $fixtureName = '2099_01_01_000000_phase1b2_disposable_probe';
    $fixture = $config['workspace'].'/database/migrations/'.$fixtureName.'.php';
    file_put_contents($fixture, <<<'PHP'
<?php
return new class extends \Illuminate\Database\Migrations\Migration {
    public function up(): void {
        \Illuminate\Support\Facades\Schema::create('phase1b2_probe', function (\Illuminate\Database\Schema\Blueprint $table) { $table->id(); $table->string('value'); });
        \Illuminate\Support\Facades\DB::table('phase1b2_probe')->insert(['value'=>'disposable']);
    }
    public function down(): void { \Illuminate\Support\Facades\Schema::drop('phase1b2_probe'); }
};
PHP);
    command($config, ['migrate', '--force'], $fresh);
    $futureRows = markerRows($freshPdo);
    demand($futureRows === array_merge($expectedMarker, [['id' => 2, 'migration' => $fixtureName, 'batch' => 2]]), 'Future batch/marker mismatch.');
    demand((int) $freshPdo->query('SELECT COUNT(*) FROM phase1b2_probe')->fetchColumn() === 1, 'Future migration did not run exactly once.');
    $futureState = state($freshPdo, $fresh);
    command($config, ['migrate', '--force'], $fresh);
    demand(state($freshPdo, $fresh) === $futureState, 'Second future migrate changed state.');
    command($config, ['migrate:rollback', '--step=1', '--force'], $fresh);
    demand(state($freshPdo, $fresh, false) === $freshBefore && markerRows($freshPdo) === $expectedMarker, 'Disposable rollback changed baseline.');
    unlink($fixture);
    $results['future_migration'] = ['passed' => true, 'batch' => 2, 'executions' => 1, 'second_run' => 'no-op', 'fixture_rolled_back_and_removed' => !file_exists($fixture)];

    $cases = [
        'A_column_drift' => ['ALTER TABLE system_settings MODIFY setting_value MEDIUMTEXT NULL'],
        'B_missing_fk' => ['ALTER TABLE inventory_rescan DROP FOREIGN KEY inventory_rescan_submitted_by_user_id_foreign'],
        'C_extra_table' => ['CREATE TABLE unexpected_business_table (id INT PRIMARY KEY)'],
        'D_alternate_lifecycle' => ['CREATE TABLE asset_lifecycle_snapshot (id INT PRIMARY KEY)'],
        'E_missing_canonical' => ['SET FOREIGN_KEY_CHECKS=0', 'DROP TABLE replacement_rule_latest', 'SET FOREIGN_KEY_CHECKS=1'],
        'F_timestamp_regression' => ['ALTER TABLE asset_lifecycle_review MODIFY created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'],
        'G_unexpected_registry_contents' => [registrySql(), "INSERT INTO migrations(migration,batch) VALUES ('unreviewed_history',1)"],
        'G_empty_interrupted_registry' => [registrySql()],
        'H_marker_with_schema_drift' => [registrySql(), "INSERT INTO migrations(migration,batch) VALUES ('".DatabaseBaseline::MARKER."',1)", 'ALTER TABLE system_settings MODIFY setting_value MEDIUMTEXT NULL'],
        'missing_json_check' => ['ALTER TABLE inventory_rescan MODIFY previous_observation LONGTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL'],
        'missing_index' => ['ALTER TABLE inventory_rescan DROP INDEX inventory_rescan_status_rescan_id_index'],
    ];
    foreach ($cases as $name => $statements) {
        $database = createTarget($config, $server, strtolower(substr($name, 0, 14)), $schemaSql, $created);
        $testPdo = connectTarget($config, $database);
        foreach ($statements as $sql) {
            $testPdo->exec($sql);
        }
        $badBefore = state($testPdo, $database);
        command($config, ['database:baseline', 'adopt', '--target='.$database], $database, false);
        demand(state($testPdo, $database) === $badBefore, 'Failure case changed state: '.$name);
        $results['failure_cases'][$name] = 'FAIL CLOSED; no changes';
    }
    foreach (['missing_target' => [], 'production_target' => ['--target=pcpe_inventory_db'], 'wrong_target' => ['--target=pcpe_phase1b_typo']] as $name => $options) {
        $guardBefore = state($freshPdo, $fresh);
        $output = command($config, array_merge(['database:baseline', 'adopt'], $options), $fresh, false);
        demand(str_contains($output, 'Explicit isolated target required'), 'Wrong target guard did not fire.');
        demand(state($freshPdo, $fresh) === $guardBefore, 'Wrong target command mutated its default connection.');
        $results['failure_cases']['I_'.$name] = 'FAIL CLOSED before target connection';
    }
    $historical = '0001_01_01_000000_create_users_table.php';
    copy($root.'/database/migrations-history/pre-baseline/'.$historical, $config['workspace'].'/database/migrations/'.$historical);
    $guardBefore = state($freshPdo, $fresh);
    $rejection = command($config, ['database:baseline', 'adopt', '--target='.$fresh], $fresh, false);
    demand(str_contains($rejection, 'Historical/unreviewed migration remains active'), 'Unsafe active path was not refused.');
    demand(state($freshPdo, $fresh) === $guardBefore, 'Path rejection changed state.');
    unlink($config['workspace'].'/database/migrations/'.$historical);
    $results['failure_cases']['historical_path_not_isolated'] = 'FAIL CLOSED; historical file never executed';
    $results['historical_files'] = ['source_count' => count(glob($root.'/database/migrations-history/pre-baseline/*.php')),
        'private_archived_copies' => 51, 'source_files_moved' => 0, 'historical_migrations_executed' => 0];

    foreach ($created as $database) {
        DatabaseBaseline::assertIsolatedTarget($database);
        demand($server->query('SELECT DATABASE()')->fetchColumn() === null, 'Cleanup requires unselected server connection.');
        $server->exec('DROP DATABASE `'.$database.'`');
    }
    $results['cleanup'] = ['isolated_databases_dropped' => count($created), 'names' => $created];
    $results['result'] = 'PASS';
} catch (Throwable $error) {
    $results['result'] = 'FAIL';
    $results['failure'] = $error->getMessage();
    $results['retained_isolated_databases'] = $created;
}
file_put_contents($config['output'], json_encode($results, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR)."\n");
echo json_encode(['result' => $results['result'], 'results_file' => $config['output'], 'failure' => $results['failure'] ?? null], JSON_THROW_ON_ERROR)."\n";
exit($results['result'] === 'PASS' ? 0 : 1);
