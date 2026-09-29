<?php
require __DIR__.'/../backend-laravel/vendor/autoload.php';
$app = require __DIR__.'/../backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
$tables = ['asset', 'asset_lifecycle_snapshot', 'replacement_rule_latest', 'inspection_assignment', 'disposal_case', 'audit_trail', 'notification'];
$snapshot = function () use ($tables) {
    $result = [];
    foreach ($tables as $table) if (Schema::hasTable($table)) $result[$table] = hash('sha256', DB::table($table)->get()->toJson());
    return $result;
};
$before = $snapshot();
(require __DIR__.'/../backend-laravel/database/migrations/2026_09_27_000001_create_asset_lifecycle_reviews.php')->up();
$evidence = [
    'installed_at' => now()->toIso8601String(),
    'migration' => '2026_09_27_000001_create_asset_lifecycle_reviews',
    'method' => 'Targeted up() because existing migration registry has MariaDB tablespace error 1813',
    'review_table_installed' => Schema::hasTable('asset_lifecycle_review'),
    'existing_records_unchanged' => $before === $snapshot(),
    'review_count' => DB::table('asset_lifecycle_review')->count(),
];
file_put_contents(__DIR__.'/../docs/lifecycle-reviews-installed.json', json_encode($evidence, JSON_PRETTY_PRINT).PHP_EOL);
echo json_encode($evidence, JSON_PRETTY_PRINT).PHP_EOL;
