<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\PhysicalVerification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class PhysicalVerificationsController extends Controller
{
    private function session(Request $request): object
    {
        abort_unless($this->authenticatedUserId($request) > 0, 401, 'Unauthenticated');
        abort_unless(!$request->filled('helper_token') && $this->roleCan($request, 'verification.manage'), 403, 'Only Clerk Inventory can record committee physical verification.');
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', (int) $request->input('session_id'))->first();
        abort_unless($session, 422, 'Select an inventory session.');
        $userId = $this->authenticatedUserId($request);
        $assigned = (int) ($session->assigned_clerk_user_id ?? 0) === $userId;
        abort_unless($assigned, 403, 'You are not assigned to this inventory session.');
        // Helper scopes use the parent count as the authoritative verification record.
        abort_if(!empty($session->parent_inventory_session_id), 422, 'Select the main inventory session to record physical verification.');
        return $session;
    }

    public function index(Request $request, PhysicalVerification $verification)
    {
        $session = $this->session($request);
        $decisions = $verification->decisions((int) $session->inventory_count_session_id);
        $flags = Schema::hasTable(\App\Services\UnserviceableAssetFlags::TABLE) ? DB::table(\App\Services\UnserviceableAssetFlags::TABLE)->whereNotNull('active_asset_id')->pluck('flag_id', 'asset_id') : collect();
        $history = Schema::hasTable(PhysicalVerification::TABLE) ? DB::table(PhysicalVerification::TABLE.' as v')
            ->leftJoin('user as clerk', 'clerk.user_id', '=', 'v.recorded_by_user_id')
            ->where('v.inventory_count_session_id', $session->inventory_count_session_id)->orderByDesc('v.verification_id')
            ->get(['v.*', 'clerk.first_name', 'clerk.last_name'])
            ->map(function ($decision) {
                $decision->recorded_by_name = trim(($decision->first_name ?? '').' '.($decision->last_name ?? ''));
                unset($decision->first_name, $decision->last_name);
                return $decision;
            })->groupBy('asset_id') : collect();
        $scans = DB::table('inventory_count')->where('inventory_count_session_id', $session->inventory_count_session_id)
            ->whereNotNull('asset_id')->groupBy('asset_id')
            ->selectRaw('asset_id, COUNT(*) AS scan_count, MAX(scanned_at) AS last_scanned_at');
        $records = $verification->assets($session)->leftJoin('office as o', 'o.office_id', '=', 'a.office_id')
            ->leftJoin('unit_of_measure as um', 'a.unit_of_measure_id', '=', 'um.unit_of_measure_id')
            ->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')
            ->leftJoin('classification as c', 'c.classification_id', '=', 'a.classification_id')
            ->leftJoin('condition_rate as cr', 'cr.condition_rate_id', '=', 'a.condition_rate_id')
            ->leftJoinSub($scans, 'scans', 'scans.asset_id', '=', 'a.asset_id')
            ->orderBy('a.property_number')->get(['a.*', 'o.office_name', 'ar.article_name as asset_name', 'c.classification_name', 'cr.condition_label',
                DB::raw("COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure"),
                DB::raw('COALESCE(scans.scan_count, 0) AS scan_count'), 'scans.last_scanned_at'])
            ->map(fn ($asset) => (array) $asset + ['verification' => $decisions->get($asset->asset_id), 'history' => $history->get($asset->asset_id, collect()), 'unserviceable_flag_id' => $flags->get($asset->asset_id)]);
        return response()->json(['records' => $records, 'conditions' => DB::table('condition_rate')->get(['condition_rate_id', 'condition_label']),
            'offices' => DB::table('office as o')->leftJoin('department as d', 'd.department_id', '=', 'o.department_id')->orderBy('o.office_name')->get(['o.office_id', 'o.office_name', 'd.department_name']),
            'custodians' => DB::table('user')->orderBy('first_name')->get(['user_id', 'first_name', 'last_name']),
            'custody_ready' => Schema::hasColumn(PhysicalVerification::TABLE, 'custody_json'),
            'schema_ready' => Schema::hasTable(PhysicalVerification::TABLE), 'session' => $session]);
    }

    public function store(Request $request, PhysicalVerification $verification)
    {
        $session = $this->session($request);
        $data = $request->validate([
            'asset_id' => 'required|integer|min:1',
            'previous_verification_id' => 'required|integer|min:0',
            'result' => 'required|in:found,not_found,recheck',
            'observed_condition_rate_id' => 'nullable|required_if:result,found|integer|exists:condition_rate,condition_rate_id',
            'observed_location' => 'nullable|required_if:result,found|string|max:255',
            'accountability_findings' => 'nullable|required_if:result,found|string|max:2000',
            'observed_office_id' => 'nullable|integer|exists:office,office_id',
            'observed_holder_user_id' => 'nullable|integer|exists:user,user_id',
            'authorization_status' => 'nullable|in:unverified,documented',
            'authorization_reference' => 'nullable|required_if:authorization_status,documented|string|max:500',
            'remarks' => 'required|string|max:4000',
            'committee_confirmed' => 'accepted',
        ]);
        if (($data['authorization_status'] ?? '') === 'documented') {
            abort_unless($data['result'] === 'found' && (!empty($data['observed_office_id']) || !empty($data['observed_holder_user_id'])) && trim($data['authorization_reference'] ?? '') !== '', 422, 'Record observed custody and the authorization reference checked by the committee.');
        }
        abort_if((!empty($data['observed_office_id']) || !empty($data['observed_holder_user_id']) || ($data['authorization_status'] ?? '') === 'documented') && !Schema::hasColumn(PhysicalVerification::TABLE, 'custody_json'), 503, 'Install the custody verification migration before recording structured custody.');
        $record = DB::transaction(function () use ($verification, $session, $data, $request) {
            $record = $verification->record($session, (int) $data['asset_id'], $data, $this->authenticatedUserId($request));
            if (Schema::hasTable(\App\Services\UnserviceableAssetFlags::TABLE) && $data['result'] === 'found' && (int) $data['observed_condition_rate_id'] === 5) {
                app(\App\Services\UnserviceableAssetFlags::class)->create((int) $data['asset_id'], $session, $this->authenticatedUserId($request), $data['observed_location'], $data['remarks'], PhysicalVerification::TABLE, (int) $record->verification_id);
            }
            return $record;
        });
        return response()->json(['message' => 'Committee physical verification recorded.', 'verification' => $record]);
    }
}
