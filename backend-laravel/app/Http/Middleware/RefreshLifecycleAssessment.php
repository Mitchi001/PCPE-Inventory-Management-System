<?php

namespace App\Http\Middleware;

use App\Services\LifecycleAssessment;
use Closure;
use Illuminate\Http\Request;

class RefreshLifecycleAssessment
{
    public function handle(Request $request, Closure $next)
    {
        $response = $next($request);
        if (!$request->isMethodSafe() && $response->isSuccessful()
            && $request->is('api/assets', 'api/alerts', 'api/issuance', 'api/inventory-counts', 'api/inventory-rescans',
                'api/inventory-sessions', 'api/physical-verifications', 'api/inspections', 'api/settings', 'api/transfer-requests',
                'api/data-management', 'api/users')
            && $request->input('action') !== 'generate_ai_risk_narrative') {
            try {
                app(LifecycleAssessment::class)->refresh();
            } catch (\Throwable $error) {
                // The workflow already committed. Preserve its successful response;
                // report the failure and retry on the next lifecycle read or scheduled run.
                report($error);
            }
        }
        return $response;
    }
}
