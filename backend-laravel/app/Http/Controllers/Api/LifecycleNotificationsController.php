<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\LifecycleAssessment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class LifecycleNotificationsController extends Controller
{
    public function index(Request $request)
    {
        if ($guard = $this->ensureAuthenticated($request)) return $guard;
        $manager = $this->roleCan($request, 'lifecycle_alerts.view');
        if (!$manager && !$this->roleCan($request, 'own_assets.view')) abort(403, 'Lifecycle notices are available to Custodians and accountable End Users.');
        abort_unless(Schema::hasTable('lifecycle_notification'), 503, 'Lifecycle notification storage is not installed.');
        app(LifecycleAssessment::class)->refresh();
        $userId = $this->authenticatedUserId($request);
        $query = DB::table('lifecycle_notification as ln')->where('ln.user_id', $userId)->where('ln.active', true);
        // Recheck ownership at read time; old recipients cannot see later asset findings.
        if (!$manager) {
            $query->whereExists(function ($q) use ($userId) {
                $q->selectRaw('1')->from('issuance as i')
                    ->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')
                    ->whereColumn('i.asset_id', 'ln.asset_id')->where('i.status_id', 2)->where('ad.issued_to_user_id', $userId);
            });
        }
        $items = $query->orderByDesc('ln.updated_at')->orderByDesc('ln.lifecycle_notification_id')->limit(200)->get()
            ->map(fn ($row) => [
                'id' => 'lifecycle-'.$row->lifecycle_notification_id.'-'.$row->revision,
                'asset_id' => $row->asset_id, 'title' => $row->title, 'body' => $row->message,
                'date' => $row->updated_at, 'risk_level' => $row->risk_level,
                'triggered_rules' => json_decode($row->rules_json, true),
                'tone' => in_array($row->risk_level, ['critical_condition', 'replacement_due'], true) ? 'danger' : 'warning',
                'target' => $manager ? ['page' => 'alerts'] : ['type' => 'endUserAssets'],
            ]);
        $reminders = $manager ? app(\App\Services\LifecycleReviews::class)->reminders($userId) : [];
        return response()->json(['notifications' => collect($reminders)->concat($items)->values()]);
    }
}
