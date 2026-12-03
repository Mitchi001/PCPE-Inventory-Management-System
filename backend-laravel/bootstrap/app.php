<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->api(append: [\App\Http\Middleware\RefreshLifecycleAssessment::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(function (\Illuminate\Database\QueryException $error, \Illuminate\Http\Request $request) {
            if (!$request->is('api/*')) return null;
            $code = (int) ($error->errorInfo[1] ?? 0);
            if ($code === 1451) {
                return response()->json(['success' => false, 'message' => 'This record is used by other records and cannot be deleted or changed. Preserve it for history; deactivate it where available.'], 409);
            }
            if ($code === 1452) {
                return response()->json(['success' => false, 'message' => 'A selected related record no longer exists. Refresh the page and select a valid record.'], 422);
            }
            return null;
        });
    })->create();
