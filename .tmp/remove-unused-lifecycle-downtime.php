<?php
// Explicit operator cleanup; this directory is denied by Apache.
require dirname(__DIR__).'/backend-laravel/vendor/autoload.php';
$root = dirname(__DIR__);
$target = 'pcpe_phase1b2_clean_production_20261007';
$marker = '2026_10_09_000001_remove_unused_lifecycle_downtime_columns';
$removed = ['downtime_score', 'downtime_hours_12m'];
$env = Dotenv\Dotenv::parse(file_get_contents($root.'/backend-laravel/.env'));
if ($env['DB_HOST'] !== '127.0.0.1' || $env['DB_PORT'] !== '33318' || $env['DB_DATABASE'] !== $target || !empty($env['DB_URL'])) throw new RuntimeException('Unexpected deployment target');
$secret = json_decode(file_get_contents('C:/Users/datah/PCPE-MariaDB/production-clean-20261007/connection-private.json'), true, 512, JSON_THROW_ON_ERROR);
$pdo = new PDO('mysql:host=127.0.0.1;port=33318;dbname='.$target.';charset=utf8mb4', 'root', $secret['admin_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$id = $pdo->query('SELECT @@port port, @@datadir datadir, DATABASE() db')->fetch();
if ((int) $id['port'] !== 33318 || $id['db'] !== $target || strtolower(str_replace('\\', '/', rtrim($id['datadir'], '/\\'))) !== 'c:/users/datah/pcpe-mariadb/production-clean-20261007/data') throw new RuntimeException('Server identity mismatch');
$validator = new App\Services\DatabaseBaselineValidator($pdo, $target, $root.'/backend-laravel/database/baseline/pcpe-phase1a-v1');
$beforeMeta = $validator->validate();
$tables = array_column($beforeMeta['tables'], 'TABLE_NAME');
$dir = $root.'/.tmp/lifecycle-downtime-cleanup-'.date('Ymd-His');
if (!mkdir($dir, 0700)) throw new RuntimeException('Cannot create private backup directory');
$pdo->exec('SET SESSION lock_wait_timeout=15');
$pdo->exec('LOCK TABLES '.implode(', ', array_map(fn ($t) => '`'.$t.'` '.(in_array($t, ['replacement_rule_latest', 'migrations'], true) ? 'WRITE' : 'READ'), $tables)));
try {
    $rows = $pdo->query('SELECT * FROM replacement_rule_latest ORDER BY asset_id')->fetchAll();
    $ddl = $pdo->query('SHOW CREATE TABLE replacement_rule_latest')->fetch()['Create Table'];
    $registry = $pdo->query('SELECT * FROM migrations ORDER BY id')->fetchAll();
    $backup = json_encode(['database'=>$target, 'created_at'=>date(DATE_ATOM), 'ddl'=>$ddl, 'rows'=>$rows, 'migrations'=>$registry], JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR);
    if (file_put_contents($dir.'/table-before.json', $backup, LOCK_EX) !== strlen($backup) || hash_file('sha256', $dir.'/table-before.json') !== hash('sha256', $backup)) throw new RuntimeException('Backup verification failed');
    $fingerprint = function () use ($pdo, $tables, $removed): array {
        $out = [];
        foreach ($tables as $t) {
            if ($t === 'migrations') continue;
            $data = $pdo->query('SELECT * FROM `'.$t.'`')->fetchAll();
            if ($t === 'replacement_rule_latest') foreach ($data as &$row) { foreach ($removed as $c) unset($row[$c]); } unset($row);
            $encoded = array_map(fn ($r) => json_encode($r, JSON_THROW_ON_ERROR), $data);
            sort($encoded, SORT_STRING);
            $out[$t] = ['rows'=>count($data), 'sha256'=>hash('sha256', implode("\n", $encoded))];
        }
        return $out;
    };
    $before = $fingerprint();
    file_put_contents($dir.'/preservation-before.json', json_encode($before, JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR));
    $pdo->exec('ALTER TABLE replacement_rule_latest DROP COLUMN downtime_score, DROP COLUMN downtime_hours_12m');
    $after = $fingerprint();
    if ($before !== $after) throw new RuntimeException('Retained business data differs; backup exists, manual recovery required');
    $q = $pdo->prepare('INSERT INTO migrations (migration,batch) VALUES (?,?)');
    $q->execute([$marker, 1 + max(array_column($registry, 'batch'))]);
} finally {
    $pdo->exec('UNLOCK TABLES');
}
$afterMeta = $validator->metadata();
$expected = $beforeMeta;
$expected['columns'] = array_values(array_filter($expected['columns'], fn ($c) => $c['TABLE_NAME'] !== 'replacement_rule_latest' || !in_array($c['COLUMN_NAME'], $removed, true)));
foreach ($expected['columns'] as &$c) if ($c['TABLE_NAME'] === 'replacement_rule_latest') $c['ORDINAL_POSITION'] -= ($c['ORDINAL_POSITION'] > 15 ? 2 : ($c['ORDINAL_POSITION'] > 10 ? 1 : 0));
unset($c);
// The migrations registry gains a row only; its structure remains identical.
if ($expected !== $afterMeta) throw new RuntimeException('Unexpected schema delta');
$metadata = json_decode(file_get_contents($root.'/backend-laravel/database/baseline/pcpe-phase1a-v1/schema.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($afterMeta as $section => $values) $metadata[$section] = array_values(array_filter($values, fn ($r) => $r['TABLE_NAME'] !== 'migrations'));
$metadata['applied_migrations'] = [$marker];
$metadata['verified_at'] = date(DATE_ATOM);
$metadata['create_table_sql']['replacement_rule_latest'] = preg_replace('/ AUTO_INCREMENT=\d+/', '', $pdo->query('SHOW CREATE TABLE replacement_rule_latest')->fetch()['Create Table']);
file_put_contents($root.'/docs/schema-after-lifecycle-downtime-cleanup.json', json_encode($metadata, JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)."\n");
$summary = ['database'=>$target, 'removed_columns'=>$removed, 'retained_columns'=>35, 'business_columns'=>540, 'business_table_fingerprints_preserved'=>count($after), 'assessment_rows_preserved'=>count($rows), 'backup_path'=>$dir, 'backup_sha256'=>hash('sha256',$backup), 'migration'=>$marker, 'verified_at'=>date(DATE_ATOM)];
file_put_contents($dir.'/result.json', json_encode($summary, JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR));
echo json_encode($summary, JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR);
