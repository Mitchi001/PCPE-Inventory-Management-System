<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\InventoryRescan;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class InventoryRescansController extends Controller
{
    private function authorize(Request $request, bool $review = false): int
    {
        $actor = $this->authenticatedUserId($request);
        abort_unless($actor > 0, 401, 'Unauthenticated');
        abort_if($request->filled('helper_token'), 403, 'Ask the assigned inventory clerk to correct this scan.');
        abort_unless($this->roleCan($request, $review ? 'discrepancies.review' : 'inventory_counts.scan'), 403, 'You are not authorized for this rescan action.');
        return $actor;
    }

    private function count(Request $request, int $actor, bool $review = false): object
    {
        $query = DB::table('inventory_count');
        if ($request->filled('inventory_count_id')) $query->where('inventory_count_id', (int) $request->input('inventory_count_id'));
        else $query->where('inventory_count_session_id', (int) $request->input('session_id'))->where('asset_id', (int) $request->input('asset_id'));
        $count = $query->first();
        abort_unless($count, 404, 'Original scan not found.');
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $count->inventory_count_session_id)->first();
        abort_unless($session, 404, 'Inventory session not found.');
        if (!$review) {
            $assigned = (int) ($session->assigned_clerk_user_id ?? 0) === $actor;
            abort_unless($assigned, 403, 'You are not assigned to this inventory session.');
        }
        return $count;
    }

    public function index(Request $request, InventoryRescan $rescans)
    {
        $review = $request->input('view') === 'review';
        $actor = $this->authorize($request, $review);
        $rescans->ready();
        if ($review && !$request->filled('inventory_count_id')) {
            $rows = DB::table('inventory_rescan as r')->join('inventory_count as ic', 'ic.inventory_count_id', '=', 'r.inventory_count_id')
                ->join('asset as a', 'a.asset_id', '=', 'ic.asset_id')
                ->join('inventory_count_session as s', 's.inventory_count_session_id', '=', 'ic.inventory_count_session_id')
                ->where('r.status', 'pending')->orderBy('r.rescan_id')
                ->get(['r.rescan_id', 'r.inventory_count_id', 'r.reason', 'r.created_at', 'a.property_number', 's.inventory_count_session_id', 's.session_name']);
            return response()->json(['records' => $rows]);
        }
        $count = $this->count($request, $actor, $review);
        $asset = $rescans->asset($count);
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $count->inventory_count_session_id)->first();
        $pending = DB::table('inventory_rescan')->where('open_inventory_count_id', $count->inventory_count_id)->exists();
        return response()->json([
            'record' => $count, 'asset' => ['asset_id' => $asset->asset_id, 'property_number' => $asset->property_number, 'qr_code_string' => $asset->qr_code_string],
            'session' => $session, 'version' => $rescans->version($count), 'history' => $rescans->history($count->inventory_count_id),
            'conditions' => DB::table('condition_rate')->get(['condition_rate_id', 'condition_label']),
            'expected_location' => $rescans->expectedLocation($asset), 'requires_review' => $rescans->requiresReview($count),
            'can_submit' => !$review && $rescans->editable($session) && !$pending, 'can_review' => $review && $rescans->editable($session),
            'unavailable_reason' => !$rescans->editable($session) ? 'Continue inventory or reopen the completed count before rescanning.' : ($pending ? 'A correction is awaiting reviewer approval.' : ''),
        ]);
    }

    public function store(Request $request, InventoryRescan $rescans)
    {
        $review = $request->input('action') === 'review';
        $actor = $this->authorize($request, $review);
        if ($review) {
            $data = $request->validate(['rescan_id' => 'required|integer|min:1', 'decision' => 'required|in:approved,rejected', 'review_remarks' => 'required|string|max:4000']);
            $rescans->review($data['rescan_id'], $data['decision'], $data['review_remarks'], $actor);
            return response()->json(['message' => $data['decision'] === 'approved' ? 'Correction approved. Any previous committee finding now needs recheck.' : 'Correction rejected. The original observation is unchanged.']);
        }
        abort_unless($request->input('action') === 'rescan', 422, 'Invalid rescan action.');
        $data = $request->validate([
            'inventory_count_id' => 'required|integer|min:1', 'version' => 'required|string|size:64',
            'qr_code_string' => 'required|string|max:255', 'observed_condition_rate_id' => 'required|integer|min:1',
            'scanned_location' => 'required|string|max:255', 'remarks' => 'nullable|string|max:4000', 'reason' => 'required|string|max:2000',
        ]);
        $count = $this->count($request, $actor);
        $rescan = $rescans->submit($count->inventory_count_id, $data, $actor);
        return response()->json(['status' => $rescan->status, 'message' => $rescan->status === 'pending'
            ? 'Correction submitted for reviewer approval. The current observation is unchanged.'
            : 'Corrected observation saved. Previous observations remain in rescan history.']);
    }
}
