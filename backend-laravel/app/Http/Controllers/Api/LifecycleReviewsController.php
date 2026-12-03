<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\LifecycleAssessment;
use App\Services\LifecycleReviews;
use App\Services\ReportInspectionWorkflow;
use App\Services\WorkflowAudit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class LifecycleReviewsController extends Controller
{
    public function index(Request $request)
    {
        if ($guard = $this->ensureCan($request, 'lifecycle_alerts.view')) return $guard;
        abort_unless(Schema::hasTable('asset_lifecycle_review'), 503, 'Install lifecycle review storage before recording reviews.');
        $service = app(LifecycleReviews::class);
        $assetId = (int) $request->query('asset_id');
        $latest = $service->latest();
        if (Schema::hasTable('inspection_assignment')) $latest->leftJoin('inspection_assignment as ia', 'ia.inspection_assignment_id', '=', 'r.inspection_assignment_id')->select('r.*', 'ia.status as inspection_status');
        if (!$assetId) return response()->json([
            'reviews' => $latest->orderByDesc('r.review_id')->get()->map(fn ($row) => $service->present($row)),
            'today' => today()->toDateString(),
        ]);
        abort_unless(DB::table('asset')->where('asset_id', $assetId)->exists(), 404, 'Asset not found.');
        $inspectors = $this->roleCan($request, 'inspection.assign') ? DB::table('user as u')
            ->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')
            ->where('u.status_id', 16)->whereRaw('LOWER(t.role) = ?', ['inspector'])->get(['u.user_id', 'u.first_name', 'u.last_name']) : collect();
        return response()->json([
            'history' => DB::table('asset_lifecycle_review')->where('asset_id', $assetId)->orderByDesc('review_id')->get()->map(fn ($row) => $service->present($row)),
            'inspectors' => $inspectors,
            'can_assign_inspection' => $this->roleCan($request, 'inspection.assign'),
            'inspection_records' => Schema::hasTable('inspection_record') ? DB::table('inspection_record')->where('asset_id', $assetId)->orderByDesc('inspection_id')->get(['inspection_id', 'inspection_assignment_id', 'inspection_date', 'findings', 'remarks']) : [],
            'inspections' => Schema::hasTable('inspection_assignment') ? DB::table('inspection_assignment')->where('asset_id', $assetId)->orderByDesc('inspection_assignment_id')->get(['inspection_assignment_id', 'status', 'reason_for_inspection', 'assigned_date']) : [],
            'disposal_cases' => Schema::hasTable('disposal_case') ? DB::table('disposal_case')->where('asset_id', $assetId)->get(['disposal_case_id', 'status']) : [],
            'today' => today()->toDateString(),
        ]);
    }

    public function store(Request $request)
    {
        if ($guard = $this->ensureCan($request, 'lifecycle_alerts.view')) return $guard;
        abort_unless(Schema::hasTable('asset_lifecycle_review'), 503, 'Install lifecycle review storage before recording reviews.');
        foreach (['findings', 'remarks'] as $key) if (is_string($request->input($key))) $request->merge([$key => trim($request->input($key))]);
        $data = $request->validate([
            'asset_id' => 'required|integer|min:1', 'submission_key' => 'required|uuid',
            'expected_latest_id' => 'required|integer|min:0',
            'outcome' => ['required', Rule::in(['continue_monitoring', 'refer_inspection', 'recommend_replacement'])],
            'findings' => 'nullable|string|max:4000', 'remarks' => 'required|string|max:4000',
            'next_review_date' => 'required|date_format:Y-m-d|after:today',
            'inspection_assignment_id' => 'nullable|integer|min:1',
            'inspector_id' => 'nullable|integer|min:1', 'disposal_case_id' => 'nullable|integer|min:1',
        ]);
        $actor = $this->authenticatedUserId($request);
        $review = DB::transaction(function () use ($data, $actor, $request) {
            $asset = DB::table('asset')->where('asset_id', $data['asset_id'])->lockForUpdate()->first();
            abort_unless($asset, 404, 'Asset not found.');
            $duplicate = DB::table('asset_lifecycle_review')->where('submission_key', $data['submission_key'])->first();
            if ($duplicate) {
                abort_unless((int) $duplicate->asset_id === (int) $asset->asset_id && (int) $duplicate->reviewed_by === $actor, 409, 'This submission key has already been used.');
                return $duplicate;
            }
            abort_if(in_array((int) $asset->status_id, [5, 6, 7], true), 409, 'This asset is no longer active for lifecycle review.');
            $latestId = (int) DB::table('asset_lifecycle_review')->where('asset_id', $asset->asset_id)->max('review_id');
            abort_unless($latestId === (int) $data['expected_latest_id'], 409, 'Another review was recorded. Reload the history before saving your review.');
            $settings = Schema::hasTable('system_settings') ? DB::table('system_settings')->pluck('setting_value', 'setting_key')->all() : [];
            $facts = app(LifecycleAssessment::class)->assess($asset, $settings);
            abort_if($facts['risk_level'] === 'normal' && $facts['assessment_status'] !== 'needs_validation' && !$latestId, 409, 'This asset is currently Normal and has no follow-up review to record.');
            $inspectionId = $data['inspection_assignment_id'] ?? null;
            if ($inspectionId) {
                abort_unless(Schema::hasTable('inspection_assignment') && DB::table('inspection_assignment')->where('inspection_assignment_id', $inspectionId)->where('asset_id', $asset->asset_id)->where('status', '!=', 'Cancelled')->exists(), 422, 'Choose an inspection belonging to this asset that has not been cancelled.');
            }
            $disposalId = $data['disposal_case_id'] ?? null;
            if ($disposalId) abort_unless(Schema::hasTable('disposal_case') && DB::table('disposal_case')->where('disposal_case_id', $disposalId)->where('asset_id', $asset->asset_id)->exists(), 422, 'Choose a disposal case belonging to this asset.');
            if ($data['outcome'] === 'refer_inspection') {
                abort_unless($this->roleCan($request, 'inspection.assign'), 403, 'Inspection assignment access is required to refer an asset.');
                abort_unless(Schema::hasTable('inspection_assignment'), 503, 'Inspection storage is not installed.');
                if ($inspectionId) {
                    abort_unless(DB::table('inspection_assignment')->where('inspection_assignment_id', $inspectionId)->whereIn('status', ReportInspectionWorkflow::ACTIVE)->exists(), 422, 'A referral must link an active inspection.');
                } else {
                    $inspector = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')
                        ->where('u.user_id', $data['inspector_id'] ?? 0)->where('u.status_id', 16)->whereRaw('LOWER(t.role) = ?', ['inspector'])->first();
                    abort_unless($inspector, 422, 'Select an active Inspector for the referral.');
                    abort_if(DB::table('inspection_assignment')->where('asset_id', $asset->asset_id)->whereIn('status', ReportInspectionWorkflow::ACTIVE)->exists(), 409, 'This asset already has an active inspection. Link that assignment instead.');
                    $inspectionId = DB::table('inspection_assignment')->insertGetId([
                        'asset_id' => $asset->asset_id, 'assigned_to_user_id' => $inspector->user_id,
                        'assigned_by_user_id' => $actor, 'assigned_date' => now(),
                        'reason_for_inspection' => 'Lifecycle review: '.mb_substr($data['remarks'], 0, 230),
                        'priority' => $facts['risk_level'] === 'near_eol' ? 'Normal' : 'High',
                        'status' => 'Assigned', 'created_at' => now(), 'updated_at' => now(),
                    ], 'inspection_assignment_id');
                    app(ReportInspectionWorkflow::class)->notify((int) $inspector->user_id, 'Lifecycle Inspection Assigned', 'Inspect '.($asset->property_number ?: 'Asset #'.$asset->asset_id).' following a lifecycle review.');
                }
            }
            $user = DB::table('user')->where('user_id', $actor)->first();
            $id = DB::table('asset_lifecycle_review')->insertGetId([
                'asset_id' => $asset->asset_id, 'reviewed_by' => $actor,
                'reviewer_name' => trim(($user->first_name ?? '').' '.($user->last_name ?? '')) ?: 'Custodian #'.$actor,
                'submission_key' => $data['submission_key'], 'outcome' => $data['outcome'],
                'findings' => $data['findings'] ?? '', 'remarks' => $data['remarks'], 'next_review_date' => $data['next_review_date'],
                'risk_level' => $facts['risk_level'], 'assessment_json' => json_encode($facts, JSON_THROW_ON_ERROR),
                'inspection_assignment_id' => $inspectionId, 'disposal_case_id' => $disposalId, 'created_at' => now(),
            ], 'review_id');
            WorkflowAudit::record('Lifecycle review recorded', $actor, ['review_id' => $id, 'asset_id' => $asset->asset_id, 'outcome' => $data['outcome'], 'next_review_date' => $data['next_review_date'], 'inspection_assignment_id' => $inspectionId]);
            return DB::table('asset_lifecycle_review')->where('review_id', $id)->first();
        });
        foreach (['inspections', 'users', 'dashboard', 'alerts'] as $prefix) Cache::forever('cache_version:'.$prefix, (int) Cache::get('cache_version:'.$prefix, 1) + 1);
        $review->inspection_status = $review->inspection_assignment_id && Schema::hasTable('inspection_assignment')
            ? DB::table('inspection_assignment')->where('inspection_assignment_id', $review->inspection_assignment_id)->value('status') : null;
        return response()->json(['message' => 'Lifecycle review recorded.', 'review' => app(LifecycleReviews::class)->present($review)]);
    }
}
