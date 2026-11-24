<?php
declare(strict_types=1);

$workspace = dirname(__DIR__, 2);
$backend = $workspace . '/backend-laravel';
require $backend . '/vendor/autoload.php';
$app = require $backend . '/bootstrap/app.php';
(new Illuminate\Foundation\Bootstrap\LoadEnvironmentVariables())->bootstrap($app);
(new Illuminate\Foundation\Bootstrap\LoadConfiguration())->bootstrap($app);
$app->register(Illuminate\Database\DatabaseServiceProvider::class);

try {
    $connection = $app->make('db')->connection();
    $pdo = $connection->getPdo();
    $pdo->exec('START TRANSACTION READ ONLY');
    $database = $pdo->query('SELECT DATABASE()')->fetchColumn();
    $query = static function (string $sql) use ($pdo, $database): array {
        $statement = $pdo->prepare($sql);
        $statement->execute([$database]);
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    };
    $metadata = [
        'database' => $database,
        'verified_at' => (new DateTimeImmutable('now', new DateTimeZone('Asia/Singapore')))->format(DATE_ATOM),
        'database_defaults' => $query('SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?')[0],
        'tables' => $query("SELECT TABLE_NAME, ENGINE, TABLE_COLLATION FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME"),
        'columns' => $query('SELECT TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, EXTRA, CHARACTER_SET_NAME, COLLATION_NAME, COLUMN_COMMENT, GENERATION_EXPRESSION FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, ORDINAL_POSITION'),
        'indexes' => $query('SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, SEQ_IN_INDEX, COLUMN_NAME, COLLATION, SUB_PART, NULLABLE, INDEX_TYPE, INDEX_COMMENT FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX'),
        'fks' => $query('SELECT k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION, k.COLUMN_NAME, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.UPDATE_RULE, r.DELETE_RULE FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME AND r.TABLE_NAME = k.TABLE_NAME WHERE k.CONSTRAINT_SCHEMA = ? AND k.REFERENCED_TABLE_NAME IS NOT NULL ORDER BY k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION'),
        'checks' => $query('SELECT TABLE_NAME, CONSTRAINT_NAME, CHECK_CLAUSE FROM INFORMATION_SCHEMA.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = ? ORDER BY TABLE_NAME, CONSTRAINT_NAME'),
        'create_table_sql' => [],
    ];
    foreach ($metadata['tables'] as $table) {
        $name = $table['TABLE_NAME'];
        $row = $pdo->query('SHOW CREATE TABLE `' . str_replace('`', '``', $name) . '`')->fetch(PDO::FETCH_NUM);
        $metadata['create_table_sql'][$name] = $row[1];
    }
    $pdo->exec('ROLLBACK');
    file_put_contents(__DIR__ . '/live-schema.json', json_encode($metadata, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));

    $previous = json_decode(file_get_contents($workspace . '/docs/schema-after-inspection-observed-location.json'), true, flags: JSON_THROW_ON_ERROR);
    $differences = [];
    foreach (['database_defaults', 'tables', 'columns', 'indexes', 'fks', 'checks'] as $section) {
        if ($metadata[$section] != $previous[$section]) {
            $differences[] = $section;
        }
    }
    $summary = [
        'database' => $database,
        'verified_at' => $metadata['verified_at'],
        'table_count' => count($metadata['tables']),
        'column_count' => count($metadata['columns']),
        'foreign_key_count' => count(array_unique(array_map(static fn ($fk) => $fk['TABLE_NAME'] . ':' . $fk['CONSTRAINT_NAME'], $metadata['fks']))),
        'index_count' => count(array_unique(array_map(static fn ($index) => $index['TABLE_NAME'] . ':' . $index['INDEX_NAME'], $metadata['indexes']))),
        'check_count' => count($metadata['checks']),
        'tables' => array_column($metadata['tables'], 'TABLE_NAME'),
        'different_sections_from_docs_snapshot' => $differences,
    ];
    file_put_contents(__DIR__ . '/live-schema-summary.json', json_encode($summary, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    echo json_encode($summary, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), PHP_EOL;
} catch (Throwable $error) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fwrite(STDERR, 'Metadata inspection failed: ' . get_class($error) . ' (credentials omitted).' . PHP_EOL);
    exit(1);
}
