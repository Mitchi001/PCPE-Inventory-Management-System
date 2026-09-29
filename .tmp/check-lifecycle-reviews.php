<?php
require __DIR__.'/../backend-laravel/vendor/autoload.php';
$app = require __DIR__.'/../backend-laravel/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$user = Illuminate\Support\Facades\DB::table('user')->where('user_type_id', 2)->where('status_id', 16)->first();
$assetId = Illuminate\Support\Facades\DB::table('asset')->value('asset_id');
if (!$user || !$assetId) throw new RuntimeException('No local review test context available.');
$request = Illuminate\Http\Request::create('/api/lifecycle-reviews', 'GET', ['asset_id' => $assetId]);
$session = new Illuminate\Session\Store('review-check', new Illuminate\Session\ArraySessionHandler(120));
$session->put(['user_id' => $user->user_id, 'user_type_id' => 2]);
$request->setLaravelSession($session);
$response = app(App\Http\Controllers\Api\LifecycleReviewsController::class)->index($request);
$data = $response->getData(true);
echo json_encode(['status' => $response->getStatusCode(), 'history_count' => count($data['history'] ?? []), 'inspectors_available' => count($data['inspectors'] ?? []), 'inspection_options_readable' => isset($data['inspections']), 'disposal_options_readable' => isset($data['disposal_cases'])], JSON_PRETTY_PRINT).PHP_EOL;
