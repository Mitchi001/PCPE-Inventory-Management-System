<?php
require __DIR__.'/../backend-laravel/vendor/autoload.php';
$env = Dotenv\Dotenv::createArrayBacked(__DIR__.'/../backend-laravel')->load();
$db = $env['DB_DATABASE'];
$pdo = new PDO('mysql:host='.($env['DB_HOST'] ?? '127.0.0.1').';port='.($env['DB_PORT'] ?? '3306').';dbname='.$db.';charset=utf8mb4', $env['DB_USERNAME'], $env['DB_PASSWORD'] ?? '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$pdo->exec('SET SESSION TRANSACTION READ ONLY');
$pdo->beginTransaction();
$result = ['database' => $db, 'checked_at' => date(DATE_ATOM), 'drivers' => array_intersect_key($env, array_flip(['SESSION_DRIVER','CACHE_STORE','QUEUE_CONNECTION'])), 'tables' => []];
$q = $pdo->prepare('SELECT TABLE_NAME, TABLE_TYPE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME');
$q->execute([$db]);
foreach ($q->fetchAll() as $t) {
    $name = $t['TABLE_NAME'];
    $result['tables'][$name] = ['type' => $t['TABLE_TYPE'], 'rows' => (int)$pdo->query('SELECT COUNT(*) FROM `'.str_replace('`','``',$name).'`')->fetchColumn()];
}
foreach ([
    'foreign_keys' => 'SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME IS NOT NULL',
    'triggers' => 'SELECT TRIGGER_NAME, EVENT_OBJECT_TABLE, ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ?',
    'views' => 'SELECT TABLE_NAME, VIEW_DEFINITION FROM information_schema.VIEWS WHERE TABLE_SCHEMA = ?',
    'routines' => 'SELECT ROUTINE_NAME, ROUTINE_DEFINITION FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ?',
    'events' => 'SELECT EVENT_NAME, EVENT_DEFINITION FROM information_schema.EVENTS WHERE EVENT_SCHEMA = ?'
] as $key => $sql) {
    $q = $pdo->prepare($sql);
    $q->execute([$db]);
    $result[$key] = $q->fetchAll();
}
$result['issuance_transaction_type_usage'] = $pdo->query('SELECT transaction_type_id, COUNT(*) AS issuance_count FROM issuance GROUP BY transaction_type_id')->fetchAll();
$pdo->rollBack();
echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
