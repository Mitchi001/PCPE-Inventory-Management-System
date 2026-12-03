<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\TransferRequestWorkflow;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TransferRequestsController extends Controller
{
    public function index(Request $request)
    {
        if ($guard = $this->ensureAuthenticated($request)) return $guard;
        $manager = $this->isManager($request);
        if (!$manager && ($guard = $this->ensureCan($request, 'requests.submit'))) return $guard;
        $userId = $this->authenticatedUserId($request);
        $query = DB::table('asset_transfer_request as tr')
            ->join('asset as a', 'a.asset_id', '=', 'tr.asset_id')
            ->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')
            ->join('user as u', 'u.user_id', '=', 'tr.requested_by')
            ->join('user as recipient', 'recipient.user_id', '=', 'tr.proposed_recipient_id')
            ->select('tr.*', 'a.property_number', 'ar.article_name as asset_name', 'u.first_name', 'u.last_name', 'recipient.first_name as recipient_first_name', 'recipient.last_name as recipient_last_name');
        if (!$manager) $query->where(fn ($q) => $q->where('tr.requested_by', $userId)->orWhere(fn ($q) => $q->where('tr.proposed_recipient_id', $userId)->where('tr.status', 'completed')));
        return response()->json(['transfer_requests' => $query->orderByDesc('tr.updated_at')->orderByDesc('tr.transfer_request_id')->get()]);
    }

    public function store(Request $request)
    {
        $action = (string) $request->input('action', 'create');
        if ($guard = $this->ensureCan($request, in_array($action, ['create', 'cancel'], true) ? 'requests.submit' : 'accountability.manage')) return $guard;
        $actor = $this->authenticatedUserId($request);
        if ($action === 'create') {
            $data = $request->validate(['asset_id' => 'required|integer|min:1', 'proposed_recipient_id' => 'required|integer|min:1', 'reason' => 'required|string|max:4000']);
            return DB::transaction(function () use ($data, $actor) {
                TransferRequestWorkflow::eligible($data['asset_id'], $data['proposed_recipient_id'], $actor);
                $issuance = DB::table('issuance as i')->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')
                    ->where('i.asset_id', $data['asset_id'])->where('i.status_id', 2)->where('ad.issued_to_user_id', $actor)->select('i.*')->lockForUpdate()->first();
                abort_unless($issuance, 403, 'You may request transfers only for assets currently assigned to you.');
                TransferRequestWorkflow::ensureNoOpenRequest($data['asset_id']);
                $id = DB::table('asset_transfer_request')->insertGetId([
                    ...$data, 'requested_by' => $actor, 'current_issuance_id' => $issuance->issuance_id,
                    'open_asset_id' => $data['asset_id'], 'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
                ]);
                TransferRequestWorkflow::record(DB::table('asset_transfer_request')->where('transfer_request_id', $id)->first(), $actor, 'pending');
                return response()->json(['message' => 'Transfer request submitted.', 'transfer_request_id' => $id], 201);
            });
        }
        abort_unless(in_array($action, ['approve', 'reject', 'cancel'], true), 422, 'Invalid action.');
        $data = $request->validate(['transfer_request_id' => 'required|integer|min:1', 'review_remarks' => ($action === 'reject' ? 'required' : 'nullable').'|string|max:4000']);
        return DB::transaction(function () use ($data, $actor, $action) {
            $record = DB::table('asset_transfer_request')->where('transfer_request_id', $data['transfer_request_id'])->first();
            abort_unless($record, 404, 'Transfer request not found.');
            DB::table('asset')->where('asset_id', $record->asset_id)->lockForUpdate()->first();
            $record = DB::table('asset_transfer_request')->where('transfer_request_id', $record->transfer_request_id)->lockForUpdate()->first();
            abort_if($action === 'cancel' && (int) $record->requested_by !== $actor, 403, 'You can cancel only your own request.');
            abort_unless($record->status === 'pending' || ($action === 'reject' && $record->status === 'approved'), 409, 'This request can no longer receive that decision.');
            if ($action === 'approve') {
                TransferRequestWorkflow::eligible($record->asset_id, $record->proposed_recipient_id, $record->requested_by);
                abort_unless(DB::table('issuance as i')->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')->where('i.issuance_id', $record->current_issuance_id)->where('i.status_id', 2)->where('ad.issued_to_user_id', $record->requested_by)->exists(), 409, 'Original accountability has changed. Reject this request and submit a new one.');
            }
            $status = ['approve' => 'approved', 'reject' => 'rejected', 'cancel' => 'cancelled'][$action];
            $updates = ['status' => $status, 'open_asset_id' => $action === 'approve' ? $record->asset_id : null, 'updated_at' => now()];
            if ($action !== 'cancel') $updates += ['reviewed_by' => $actor, 'reviewed_at' => now(), 'review_remarks' => $data['review_remarks'] ?? null];
            DB::table('asset_transfer_request')->where('transfer_request_id', $record->transfer_request_id)->update($updates);
            TransferRequestWorkflow::record($record, $actor, $status);
            return response()->json(['message' => 'Transfer request '.$status.'.']);
        });
    }
}
