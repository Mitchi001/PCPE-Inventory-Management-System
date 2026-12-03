<?php

// Run only against an independently restored, disposable MariaDB database:
// php tests/Integration/verify_database_relationships.php pcpe_fk_validation_YYYYMMDDHHMMSS
require dirname(__DIR__, 2).'/vendor/autoload.php';
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
set_exception_handler(function (Throwable $error): void {
    fwrite(STDERR, $error->getMessage()."\n");
    exit(1);
});
$target = $argv[1] ?? '';
if (!preg_match('/^pcpe_fk_validation_[0-9]{14}$/', $target)) {
    throw new RuntimeException('Use a disposable pcpe_fk_validation_YYYYMMDDHHMMSS database.');
}
config(['database.default' => 'mysql', 'database.connections.mysql.database' => $target, 'database.connections.mysql.url' => null]);
Illuminate\Support\Facades\DB::purge('mysql');
$db = Illuminate\Support\Facades\DB::connection('mysql');
if ($db->selectOne('SELECT DATABASE() AS name')->name !== $target) throw new RuntimeException('Wrong test database.');
$db->statement('SET SESSION FOREIGN_KEY_CHECKS = 1');
$service = new App\Services\DatabaseRelationships($db);
$checks = 0;
$assert = function (bool $condition, string $message) use (&$checks): void {
    if (!$condition) throw new RuntimeException($message);
    $checks++;
};
$fingerprints = function () use ($db, $target): array {
    $result = [];
    foreach ($db->select("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME", [$target]) as $table) {
        $rows = array_map(fn ($row) => json_encode($row, JSON_THROW_ON_ERROR), $db->select('SELECT * FROM `'.$table->TABLE_NAME.'`'));
        sort($rows, SORT_STRING);
        $result[$table->TABLE_NAME] = ['count' => count($rows), 'sha256' => hash('sha256', implode("\n", $rows))];
    }
    return $result;
};
$before = $fingerprints();
$plan = $service->plan();
$assert(!$plan['errors'], 'Preflight errors: '.implode('; ', $plan['errors']));

// Fail before DDL when pre-existing bad data is present. Never repair data silently.
if (array_filter($plan['changes'], fn ($change) => $change['relationship'] === 'asset.unit_of_measure_id -> unit_of_measure.unit_of_measure_id')) {
    $db->beginTransaction();
    try {
        $db->statement('UPDATE asset SET unit_of_measure_id = 2147483000 LIMIT 1');
        $assert(count($service->plan()['errors']) > 0, 'Orphan preflight did not reject invalid reference.');
        $blocked = false;
        try { $service->apply(); } catch (RuntimeException $error) { $blocked = str_contains($error->getMessage(), 'orphaned'); }
        $assert($blocked, 'Apply did not fail before changing the schema.');
    } finally {
        $db->rollBack();
    }
}
$applied = $service->apply();
$assert($before === $fingerprints(), 'Finalization changed stored records.');
$assert($service->apply()['applied'] === 0, 'Second application was not a no-op.');
(require database_path('migrations-history/pre-baseline/2026_09_29_000001_finalize_database_relationships.php'))->up();
$afterPlan = $service->plan();
$assert(!$afterPlan['errors'] && !$afterPlan['changes'], 'Final schema is not fully enforced.');

// Exercise constraints on currently empty workflow tables as well. All fixtures
// and writes below are enclosed in a transaction that is rolled back at the end.
$db->beginTransaction();
$userId = $db->table('user')->value('user_id');
$assetId = $db->table('asset')->value('asset_id');
$sessionId = $db->table('inventory_count_session')->value('inventory_count_session_id');
$fixtures = [
    'asset_transfer_logs' => ['asset_id' => $assetId, 'transfer_from' => $userId, 'transfer_to' => $userId, 'approved_by' => $userId],
    'asset_transfer_request' => ['asset_id' => $assetId, 'requested_by' => $userId, 'current_issuance_id' => $db->table('issuance')->value('issuance_id'), 'proposed_recipient_id' => $userId, 'reason' => 'Foreign key validation fixture'],
    'inventory_report_snapshots' => ['inventory_count_session_id' => $sessionId, 'revision_number' => 1, 'report_type' => 'ppe', 'created_by_user_id' => $userId, 'payload' => '{}'],
    'unserviceable_reports' => ['report_number' => 'FK-VALIDATION', 'form_type' => 'iirup', 'as_at' => '2026-09-29', 'created_by' => $userId, 'snapshot' => '{}'],
    'user_feature_permission' => ['user_id' => $userId, 'page' => 'dashboard', 'enabled' => 1],
    'user_type_feature_permission' => ['user_type_id' => $db->table('user_type')->value('user_type_id'), 'page' => 'dashboard', 'enabled' => 1],
];
foreach ($fixtures as $table => $row) if (!$db->table($table)->exists()) $db->table($table)->insert($row);

$negative = 0;
$nullable = 0;
$empty = [];
foreach ($afterPlan['relationships'] as $relation) {
    ['table' => $table, 'column' => $column] = $relation;
    if (!$db->table($table)->exists()) { $empty[] = "$table.$column"; continue; }
    $db->beginTransaction();
    try {
        $missing = str_starts_with($relation['parent_type'], 'varchar') ? 'FKMISSING' : 2147483000;
        $assert(!$db->table($relation['parent'])->where($relation['key'], $missing)->exists(), 'Invalid-parent fixture unexpectedly exists.');
        $rejected = false;
        try { $db->update("UPDATE `$table` SET `$column` = ? LIMIT 1", [$missing]); }
        catch (Illuminate\Database\QueryException $error) { $rejected = (int) ($error->errorInfo[1] ?? 0) === 1452; }
        $assert($rejected, "$table.$column did not reject a missing parent with error 1452.");
        $negative++;
    } finally { $db->rollBack(); }
    $metadata = $db->selectOne('SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?', [$target, $table, $column]);
    if ($metadata->IS_NULLABLE === 'YES') {
        $db->beginTransaction();
        try { $db->update("UPDATE `$table` SET `$column` = NULL LIMIT 1"); $nullable++; }
        finally { $db->rollBack(); }
    }
}

// Fund-code editing must continue to rename references atomically.
$db->beginTransaction();
try {
    $fund = $db->table('asset')->whereNotNull('fund_source')->value('fund_source');
    $counts = [];
    foreach (['asset', 'asset_batch'] as $table) $counts[$table] = $db->table($table)->where('fund_source', $fund)->count();
    $db->table('fund_source')->where('fund_code', $fund)->update(['fund_code' => 'FKTEST']);
    foreach ($counts as $table => $count) $assert($db->table($table)->where('fund_source', 'FKTEST')->count() === $count, "Fund rename did not cascade to $table.");
} finally { $db->rollBack(); }

// History must block parent deletion, including formerly cascading asset/count links.
$deleteChecks = 0;
foreach ([['asset_maintenance_log', 'asset_id', 'asset', 'asset_id'], ['inventory_count', 'inventory_count_session_id', 'inventory_count_session', 'inventory_count_session_id'], ['inspection_record', 'inspection_assignment_id', 'inspection_assignment', 'inspection_assignment_id'], ['return_receipts', 'asset_return_id', 'asset_return', 'asset_return_id']] as [$child, $column, $parent, $key]) {
    $value = $db->table($child)->whereNotNull($column)->value($column);
    $assert($value !== null, "Missing history deletion fixture: $child.");
    $db->beginTransaction();
    try {
        $rejected = false;
        try { $db->table($parent)->where($key, $value)->delete(); }
        catch (Illuminate\Database\QueryException $error) { $rejected = (int) ($error->errorInfo[1] ?? 0) === 1451; }
        $assert($rejected, "History did not block deletion of $parent.");
        $deleteChecks++;
    } finally { $db->rollBack(); }
}
$db->rollBack();
$assert($before === $fingerprints(), 'Validation left changed records behind.');
echo json_encode(['database' => $target, 'assertions' => $checks, 'changes_applied' => $applied['applied'], 'relationships_verified' => count($afterPlan['relationships']), 'missing_parent_rejections' => $negative, 'nullable_relationships_checked' => $nullable, 'history_delete_rejections' => $deleteChecks, 'empty_relationships_metadata_only' => $empty, 'data_fingerprints_unchanged' => true], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)."\n";
