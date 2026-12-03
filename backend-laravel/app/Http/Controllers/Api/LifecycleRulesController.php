<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\LifecycleRules;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class LifecycleRulesController extends Controller
{
    public function index(Request $request)
    {
        if ($guard = $this->ensureCan($request, 'settings.manage')) return $guard;
        abort_unless(Schema::hasTable('lifecycle_rule_version'), 503, 'Install lifecycle rule storage first.');
        return response()->json(LifecycleRules::current() + ['history' => DB::table('lifecycle_rule_version')->orderByDesc('version')->limit(30)->get()]);
    }

    public function store(Request $request)
    {
        if ($guard = $this->ensureCan($request, 'settings.manage')) return $guard;
        abort_unless(Schema::hasTable('lifecycle_rule_version'), 503, 'Install lifecycle rule storage first.');
        $actor = $this->authenticatedUserId($request);
        if ($request->input('action') === 'preview') {
            $data = $request->validate([
                'warning_threshold_percent' => 'required|integer|min:1|max:99',
                'frequent_repair_threshold' => 'required|integer|min:1|max:50',
                'repair_window_months' => 'required|integer|min:1|max:60',
            ]);
            return response()->json(app(LifecycleRules::class)->preview(array_map('intval', $data), $actor));
        }
        abort_unless($request->input('action') === 'apply', 422, 'Invalid action.');
        $data = $request->validate(['preview_token' => 'required|string|size:64', 'reason' => 'required|string|max:1000', 'confirmed' => 'accepted']);
        return response()->json(app(LifecycleRules::class)->apply($data['preview_token'], $actor, trim($data['reason'])));
    }
}
