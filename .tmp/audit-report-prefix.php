<?php
require __DIR__.'/../backend-laravel/vendor/autoload.php';
$app = require __DIR__.'/../backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$db = Illuminate\Support\Facades\DB::connection();
$reports = $db->table('unserviceable_reports')->orderBy('id')->get(['id', 'report_number', 'status', 'version', 'snapshot']);
$mapping = [];
$mismatches = [];
foreach ($reports as $report) {
    if (!str_starts_with($report->report_number, 'SHARED-')) continue;
    $mapping[] = ['id' => $report->id, 'from' => $report->report_number, 'to' => 'UPR-'.substr($report->report_number, 7)];
    $snapshot = json_decode($report->snapshot, true, 512, JSON_THROW_ON_ERROR);
    if (($snapshot['report_number'] ?? null) !== $report->report_number) $mismatches[] = $report->id;
}
$versions = $db->table('unserviceable_report_versions')->whereIn('report_id', array_column($mapping, 'id'))->count();
$plans = Illuminate\Support\Facades\Schema::hasTable('asset_disposal_plan') ? $db->table('asset_disposal_plan')->whereIn('report_reference', array_column($mapping, 'from'))->count() : 0;
$engines = $db->getDriverName() === 'mysql' ? $db->select('SELECT TABLE_NAME, ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?)', [$db->getDatabaseName(), 'unserviceable_reports', 'unserviceable_report_versions', 'asset_disposal_plan']) : [];
echo json_encode(['driver' => $db->getDriverName(), 'database' => $db->getDatabaseName(), 'renames' => $mapping, 'version_count' => $versions, 'linked_plans' => $plans, 'snapshot_mismatches' => $mismatches, 'engines' => $engines], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), PHP_EOL;
