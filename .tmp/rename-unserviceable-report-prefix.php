<?php
// Targeted maintenance: change only the report-number prefix and its stored links.
// Preview: php .tmp/rename-unserviceable-report-prefix.php
// Apply:   php .tmp/rename-unserviceable-report-prefix.php --apply
require __DIR__.'/../backend-laravel/vendor/autoload.php';
$app = require __DIR__.'/../backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

$apply = in_array('--apply', $argv, true);
$result = DB::transaction(function () use ($apply) {
    $tables = ['unserviceable_reports', 'unserviceable_report_versions', 'asset_disposal_plan'];
    foreach ($tables as $table) {
        if (!Schema::hasTable($table)) throw new RuntimeException('Required table missing: '.$table);
    }
    if (DB::connection()->getDriverName() === 'mysql') {
        $engines = DB::select('SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?)', [DB::connection()->getDatabaseName(), ...$tables]);
        foreach ($engines as $table) {
            if (strcasecmp($table->ENGINE, 'InnoDB') !== 0) throw new RuntimeException('Transactional storage required: '.$table->TABLE_NAME);
        }
    }
    $allReports = DB::table('unserviceable_reports')->orderBy('id')->lockForUpdate()->get();
    $reports = $allReports->filter(fn ($report) => str_starts_with($report->report_number, 'SHARED-'))->values();
    $mapping = [];
    $existing = $allReports->pluck('id', 'report_number')->all();
    foreach ($reports as $report) {
        $replacement = 'UPR-'.substr($report->report_number, strlen('SHARED-'));
        if (isset($existing[$replacement])) throw new RuntimeException('Report-number collision: '.$replacement);
        $mapping[$report->report_number] = $replacement;
    }
    if ($mapping === []) return ['applied' => false, 'message' => 'No SHARED-prefixed reports remain.'];

    $versions = DB::table('unserviceable_report_versions')->whereIn('report_id', $reports->pluck('id'))->orderBy('id')->lockForUpdate()->get();
    $plans = DB::table('asset_disposal_plan')->whereIn('report_reference', array_keys($mapping))->orderBy('id')->lockForUpdate()->get();
    $reportNumbers = $reports->pluck('report_number', 'id')->all();
    $renameSnapshot = function (string $json, string $original) use ($mapping): string {
        $snapshot = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($snapshot) || ($snapshot['report_number'] ?? null) !== $original) throw new RuntimeException('A snapshot report number does not match its stored reference.');
        $snapshot['report_number'] = $mapping[$original];
        $updated = json_encode($snapshot, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION);
        $verified = json_decode($updated, true, 512, JSON_THROW_ON_ERROR);
        $verified['report_number'] = $original;
        if ($verified !== json_decode($json, true, 512, JSON_THROW_ON_ERROR)) throw new RuntimeException('Snapshot content changed beyond the report number.');
        return $updated;
    };
    $changes = array_fill_keys($tables, []);
    foreach ($reports as $report) $changes['unserviceable_reports'][$report->id] = [
        'report_number' => $mapping[$report->report_number],
        'snapshot' => $renameSnapshot($report->snapshot, $report->report_number),
    ];
    foreach ($versions as $version) $changes['unserviceable_report_versions'][$version->id] = [
        'snapshot' => $renameSnapshot($version->snapshot, $reportNumbers[$version->report_id]),
    ];
    foreach ($plans as $plan) $changes['asset_disposal_plan'][$plan->id] = [
        'report_reference' => $mapping[$plan->report_reference],
        'report_snapshot' => $renameSnapshot($plan->report_snapshot, $plan->report_reference),
    ];
    $before = ['unserviceable_reports' => $reports->map(fn ($row) => (array) $row)->all(),
        'unserviceable_report_versions' => $versions->map(fn ($row) => (array) $row)->all(),
        'asset_disposal_plan' => $plans->map(fn ($row) => (array) $row)->all()];
    $summary = ['database' => DB::connection()->getDatabaseName(), 'applied' => $apply, 'renames' => $mapping,
        'reports' => count($before['unserviceable_reports']), 'saved_versions' => count($before['unserviceable_report_versions']), 'linked_plans' => count($before['asset_disposal_plan'])];
    if (!$apply) return $summary;

    $directory = storage_path('app/private/maintenance');
    Illuminate\Support\Facades\File::ensureDirectoryExists($directory, 0700);
    $backup = $directory.'/unserviceable-prefix-'.gmdate('Ymd-His').'-'.bin2hex(random_bytes(4)).'.json';
    $json = json_encode(['database' => $summary['database'], 'created_at' => gmdate('c'), 'mapping' => $mapping, 'before' => $before, 'changes' => $changes], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION);
    if (file_put_contents($backup, $json, LOCK_EX) !== strlen($json) || hash_file('sha256', $backup) !== hash('sha256', $json)) throw new RuntimeException('Backup verification failed. No changes applied.');

    foreach ($changes as $table => $rows) foreach ($rows as $id => $columns) {
        if (DB::table($table)->where('id', $id)->update($columns) !== 1) throw new RuntimeException('A record changed during the update. Rolling back.');
    }
    foreach ($before as $table => $rows) foreach ($rows as $row) {
        $actual = (array) DB::table($table)->where('id', $row['id'])->first();
        if ($actual !== array_replace($row, $changes[$table][$row['id']])) throw new RuntimeException('Unexpected data change detected. Rolling back.');
    }
    if (DB::table('unserviceable_reports')->where('report_number', 'like', 'SHARED-%')->exists()
        || DB::table('asset_disposal_plan')->whereIn('report_reference', array_keys($mapping))->exists()) throw new RuntimeException('A legacy reference remains. Rolling back.');
    return [...$summary, 'backup' => $backup, 'verified' => 'Only report numbers and matching snapshot/reference labels changed; IDs, versions, content, statuses and timestamps are preserved.'];
});
echo json_encode($result, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), PHP_EOL;
