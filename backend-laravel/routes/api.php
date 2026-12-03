<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AssetsController;
use App\Http\Controllers\Api\AlertsController;
use App\Http\Controllers\Api\DataManagementController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\EndUsersController;
use App\Http\Controllers\Api\InventoryCountsController;
use App\Http\Controllers\Api\InventorySessionsController;
use App\Http\Controllers\Api\InspectionsController;
use App\Http\Controllers\Api\IssuanceController;
use App\Http\Controllers\Api\ReportsController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\UsersController;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    return response()->json([
        'ok' => true,
        'app' => config('app.name'),
    ]);
});

Route::middleware([StartSession::class])->prefix('auth')->group(function () {
    Route::get('/', [AuthController::class, 'show']);
    Route::post('/', [AuthController::class, 'store'])->middleware('throttle:10,1');
});

Route::middleware([StartSession::class])->prefix('settings')->group(function () {
    Route::get('/', [SettingsController::class, 'show']);
    Route::post('/', [SettingsController::class, 'store']);
});

Route::middleware([StartSession::class])->group(function () {
    Route::get('/unserviceable-assets', [\App\Http\Controllers\Api\UnserviceableAssetsController::class, 'index']);
    Route::post('/unserviceable-assets', [\App\Http\Controllers\Api\UnserviceableAssetsController::class, 'store']);
    Route::get('/inventory-rescans', [\App\Http\Controllers\Api\InventoryRescansController::class, 'index']);
    Route::post('/inventory-rescans', [\App\Http\Controllers\Api\InventoryRescansController::class, 'store']);
    Route::get('/physical-verifications', [\App\Http\Controllers\Api\PhysicalVerificationsController::class, 'index']);
    Route::post('/physical-verifications', [\App\Http\Controllers\Api\PhysicalVerificationsController::class, 'store']);
    Route::get('/assets', [AssetsController::class, 'index']);
    Route::post('/assets', [AssetsController::class, 'store']);
    Route::get('/dashboard', [DashboardController::class, 'index']);
    Route::get('/users', [UsersController::class, 'index']);
    Route::post('/users', [UsersController::class, 'store']);
    Route::get('/end-users', [EndUsersController::class, 'index']);
    Route::post('/end-users', [EndUsersController::class, 'store']);
    Route::get('/transfer-requests', [\App\Http\Controllers\Api\TransferRequestsController::class, 'index']);
    Route::post('/transfer-requests', [\App\Http\Controllers\Api\TransferRequestsController::class, 'store']);
    Route::get('/issuance', [IssuanceController::class, 'index']);
    Route::post('/issuance', [IssuanceController::class, 'store']);
    Route::get('/data-management', [DataManagementController::class, 'index']);
    Route::post('/data-management', [DataManagementController::class, 'store']);
    Route::get('/reports', [ReportsController::class, 'index']);
    Route::get('/return-receipts', [\App\Http\Controllers\Api\ReturnReceiptsController::class, 'index']);
    Route::post('/reports', [ReportsController::class, 'store']);
    Route::get('/shared-unserviceable-reports', [\App\Http\Controllers\Api\UnserviceableReportsController::class, 'index']);
    Route::post('/shared-unserviceable-reports', [\App\Http\Controllers\Api\UnserviceableReportsController::class, 'store']);
    Route::get('/unserviceable-reports', [\App\Http\Controllers\Api\UnserviceableReportsController::class, 'index']);
    Route::post('/unserviceable-reports', [\App\Http\Controllers\Api\UnserviceableReportsController::class, 'store']);
    Route::get('/lifecycle-rules', [\App\Http\Controllers\Api\LifecycleRulesController::class, 'index']);
    Route::post('/lifecycle-rules', [\App\Http\Controllers\Api\LifecycleRulesController::class, 'store']);
    Route::get('/lifecycle-notifications', [\App\Http\Controllers\Api\LifecycleNotificationsController::class, 'index']);
    Route::get('/notification-read-state', [\App\Http\Controllers\Api\NotificationReadStateController::class, 'index']);
    Route::post('/notification-read-state', [\App\Http\Controllers\Api\NotificationReadStateController::class, 'store']);
    Route::get('/lifecycle-reviews', [\App\Http\Controllers\Api\LifecycleReviewsController::class, 'index']);
    Route::post('/lifecycle-reviews', [\App\Http\Controllers\Api\LifecycleReviewsController::class, 'store']);
    Route::get('/alerts', [AlertsController::class, 'index']);
    Route::post('/alerts', [AlertsController::class, 'store']);
    Route::get('/inventory-sessions', [InventorySessionsController::class, 'index']);
    Route::post('/inventory-sessions', [InventorySessionsController::class, 'store']);
    Route::get('/inventory-counts', [InventoryCountsController::class, 'index']);
    Route::post('/inventory-counts', [InventoryCountsController::class, 'store']);
    Route::get('/inspections', [InspectionsController::class, 'index']);
    Route::post('/inspections', [InspectionsController::class, 'store']);
});
