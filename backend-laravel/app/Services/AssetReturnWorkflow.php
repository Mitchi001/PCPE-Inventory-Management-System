<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AssetReturnWorkflow
{
    public function cancelApproval(int $requestId, int $actorId): void
    {
        DB::transaction(function () use ($requestId, $actorId) {
            $record = DB::table('asset_return')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            abort_unless($record && $record->status === 'approved', 409, 'Only an approved return awaiting receipt can be cancelled.');
            DB::table('asset_return')->where('asset_return_id', $record->asset_return_id)->update(['status' => 'cancelled', 'updated_at' => now()]);
            DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->update([
                'maintenance_status' => 'declined', 'work_done' => 'Return approval cancelled before physical receipt.',
            ]);
            $this->audit($actorId, "Cancelled approval of return request #{$requestId} before physical receipt.");
        });
    }

    public function sendForInspection(int $requestId, int $actorId): void
    {
        DB::transaction(function () use ($requestId, $actorId) {
            $log = DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            abort_unless($log, 404, 'Return request not found.');
            $type = strtolower($log->maintenance_type ?? '');
            abort_unless(str_contains($type, 'return') || str_contains($type, 'disposal'), 422, 'This is not a return or disposal evaluation request.');
            abort_unless(strtolower($log->maintenance_status) === 'requested', 409, 'Only requested returns can be approved.');
            $asset = DB::table('asset')->where('asset_id', $log->asset_id)->lockForUpdate()->first();
            abort_unless($asset && (int) $asset->status_id !== 7, 409, 'This asset cannot be returned through this workflow.');
            TransferRequestWorkflow::ensureNoOpenRequest((int) $log->asset_id);
            abort_if(DB::table('asset_return')->where('asset_id', $log->asset_id)->whereIn('status', ['approved', 'awaiting_assignment', 'inspection', 'for_approval'])->exists(), 409, 'This asset already has an open return.');
            $issuance = DB::table('issuance')->where('asset_id', $log->asset_id)->where('status_id', 2)->lockForUpdate()->first();
            abort_unless($issuance, 409, 'No active issuance exists for this asset.');
            DB::table('asset_return')->insert([
                'maintenance_log_id' => $requestId, 'asset_id' => $log->asset_id,
                'issuance_id' => $issuance->issuance_id, 'status' => 'awaiting_assignment',
                'accountability_document_id' => $issuance->accountability_document_id ?? null,
                'approved_by_user_id' => null, 'approved_at' => null,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->update([
                'maintenance_status' => 'scheduled', 'work_done' => 'Sent for inspection. Accountability remains with the end user.',
            ]);
            abort_unless($this->assign($requestId, $actorId), 409, 'Inspection could not be started. Ensure an active inspector exists and the asset has no other open inspection.');
            $this->audit($actorId, "Sent return request #{$requestId} for inspection before approval.");
        });
    }

    public function approve(int $requestId, int $actorId): void
    {
        DB::transaction(function () use ($requestId, $actorId) {
            $record = DB::table('asset_return')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            abort_unless($record && $record->status === 'for_approval' && !$record->received_at, 409, 'Complete inspection before approving this return.');
            abort_unless($record->inspection_assignment_id && DB::table('inspection_assignment')->where('inspection_assignment_id', $record->inspection_assignment_id)->where('status', 'Completed')->exists(), 409, 'Inspection must be completed before approval.');
            $issuance = DB::table('issuance')->where('issuance_id', $record->issuance_id)->lockForUpdate()->first();
            abort_unless($issuance && (int) $issuance->status_id === 2 && ($issuance->accountability_document_id ?? null) == $record->accountability_document_id, 409, 'Original accountability is no longer active.');
            DB::table('asset_return')->where('asset_return_id', $record->asset_return_id)->update(['status' => 'approved', 'approved_by_user_id' => $actorId, 'approved_at' => now(), 'updated_at' => now()]);
            DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->update(['work_done' => 'Inspection reviewed. Return approved; awaiting physical receipt.']);
            $this->audit($actorId, "Approved inspected return #{$requestId}; awaiting physical receipt.");
        });
    }

    public function decline(int $requestId): void
    {
        DB::transaction(function () use ($requestId) {
            $log = DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            $record = DB::table('asset_return')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            abort_unless($log && (($record && $record->status === 'for_approval' && !$record->received_at) || (!$record && strtolower($log->maintenance_status) === 'requested')), 409, 'Only pending review or inspected returns awaiting a decision can be declined.');
            if ($record) DB::table('asset_return')->where('asset_return_id', $record->asset_return_id)->update(['status' => 'declined', 'updated_at' => now()]);
            DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->update(['maintenance_status' => 'declined', 'downtime_started_at' => null, 'resolved_at' => null]);
        });
    }

    public function receive(int $requestId, int $actorId, array $data): ?int
    {
        return DB::transaction(function () use ($requestId, $actorId, $data) {
            $record = DB::table('asset_return')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            abort_unless($record && $record->status === 'approved', 409, 'Return must be approved and not already received.');
            $asset = DB::table('asset')->where('asset_id', $record->asset_id)->lockForUpdate()->first();
            abort_unless($asset && (int) $asset->status_id !== 7, 409, 'Asset is no longer eligible for return.');
            $identifier = trim($data['asset_identifier'] ?? '');
            $identifiers = array_filter([$asset->qr_code_string ?? '', $asset->property_number ?? '', $asset->serial_number ?? '']);
            abort_unless($identifier !== '' && in_array($identifier, $identifiers, true), 422, 'Scanned QR, property number, or serial number does not match this asset.');
            abort_unless(trim($data['received_location'] ?? '') !== '' && trim($data['receipt_notes'] ?? '') !== '', 422, 'Receipt location and accessory/condition notes are required.');
            $issuance = DB::table('issuance')->where('issuance_id', $record->issuance_id)->lockForUpdate()->first();
            abort_unless($issuance && (int) $issuance->status_id === 2, 409, 'The original issuance is no longer active.');
            abort_unless(($issuance->accountability_document_id ?? null) == $record->accountability_document_id, 409, 'The accountable person changed after approval. Review the return before receipt.');
            $inspected = $record->inspection_assignment_id && DB::table('inspection_assignment')->where('inspection_assignment_id', $record->inspection_assignment_id)->where('status', 'Completed')->exists();
            DB::table('issuance')->where('issuance_id', $record->issuance_id)->update(['status_id' => 3, 'date_returned' => now()]);
            DB::table('asset')->where('asset_id', $record->asset_id)->update(['status_id' => 4]);
            DB::table('asset_return')->where('asset_return_id', $record->asset_return_id)->update([
                'status' => $inspected ? 'completed' : 'awaiting_assignment', 'received_by_user_id' => $actorId, 'received_at' => now(),
                'received_location' => trim($data['received_location']), 'receipt_notes' => trim($data['receipt_notes']), 'updated_at' => now(),
            ]);
            DB::table('asset_maintenance_log')->where('maintenance_log_id', $requestId)->update([
                'maintenance_status' => 'resolved', 'resolved_at' => now(), 'downtime_started_at' => null,
                'work_done' => $inspected ? 'Inspected asset physically received. Return completed.' : 'Asset physically received. Awaiting returned-asset inspection.',
            ]);
            app(ReturnReceipt::class)->capture($requestId);
            $this->audit($actorId, "Received asset for return request #{$requestId}.");
            if ($inspected) {
                app(\App\Http\Controllers\Api\InspectionsController::class)->applyReceivedReturnInspection((int) $record->inspection_assignment_id);
                return (int) $record->inspection_assignment_id;
            }
            return $this->assign($requestId, $actorId);
        });
    }

    public function assign(int $requestId, int $actorId): ?int
    {
        return DB::transaction(function () use ($requestId, $actorId) {
            $record = DB::table('asset_return')->where('maintenance_log_id', $requestId)->lockForUpdate()->first();
            abort_unless($record && in_array($record->status, ['awaiting_assignment', 'inspection']), 409, 'This return is not awaiting inspection.');
            if ($record->inspection_assignment_id) {
                return (int) $record->inspection_assignment_id;
            }
            DB::table('asset')->where('asset_id', $record->asset_id)->lockForUpdate()->first();
            if (!Schema::hasTable('inspection_assignment') || DB::table('inspection_assignment')->where('asset_id', $record->asset_id)->whereIn('status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'])->exists()) {
                return null;
            }
            $inspectors = DB::table('user as u')->join('user_type as ut', 'u.user_type_id', '=', 'ut.user_type_id')->whereRaw('LOWER(ut.role) = ?', ['inspector']);
            if (Schema::hasColumn('user', 'status_id')) {
                $inspectors->where('u.status_id', 16);
            }
            $inspectorId = (int) $inspectors->orderBy('u.user_id')->value('u.user_id');
            if (!$inspectorId) return null;
            $payload = [
                'asset_id' => $record->asset_id, 'assigned_to_user_id' => $inspectorId,
                'assigned_by_user_id' => $actorId, 'assigned_date' => now(),
                'reason_for_inspection' => 'Returned asset inspection for return request #'.$requestId,
                'priority' => 'High', 'status' => 'Assigned', 'created_at' => now(), 'updated_at' => now(),
            ];
            if (Schema::hasColumn('inspection_assignment', 'inspection_scope')) $payload['inspection_scope'] = 'Return';
            $assignmentId = (int) DB::table('inspection_assignment')->insertGetId($payload);
            DB::table('asset_return')->where('asset_return_id', $record->asset_return_id)->update([
                'inspection_assignment_id' => $assignmentId, 'status' => 'inspection', 'updated_at' => now(),
            ]);
            $this->audit($actorId, "Assigned inspection #{$assignmentId} for return request #{$requestId}.");
            if (Schema::hasTable('notification')) {
                DB::table('notification')->insert([
                    'user_id' => $inspectorId, 'title' => 'Returned Asset Needs Inspection',
                    'message' => "Return request #{$requestId} requires your inspection. Check the asset at its current location before the custodian decides on the return.",
                    'is_read' => 0, 'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            return $assignmentId;
        });
    }

    private function audit(int $actorId, string $action): void
    {
        if (Schema::hasTable('audit_trail')) DB::table('audit_trail')->insert(['user_id' => $actorId, 'action' => $action, 'timestamp' => now()]);
    }
}
