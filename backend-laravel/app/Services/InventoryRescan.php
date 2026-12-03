<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class InventoryRescan
{
    public function ready(): void
    {
        abort_unless(Schema::hasTable('inventory_rescan'), 503, 'Rescan history setup is required. Install the inventory rescan migration.');
    }

    public function editable(object $session): bool
    {
        return (int) $session->status_id === 13
            || ((int) $session->status_id === 16 && !empty($session->reopened_at));
    }

    public function verification(object $count): ?object
    {
        if (!Schema::hasTable(PhysicalVerification::TABLE)) return null;
        return DB::table(PhysicalVerification::TABLE)->where('inventory_count_session_id', $count->inventory_count_session_id)
            ->where('asset_id', $count->asset_id)->orderByDesc('verification_id')->first();
    }

    public function asset(object $count): object
    {
        $asset = DB::table('asset')->where('asset_id', $count->asset_id)->first();
        abort_unless($asset && !(int) $count->is_duplicate, 422, 'Select the original registered asset scan to correct it.');
        return $asset;
    }

    public function version(object $count): string
    {
        $asset = $this->asset($count);
        // Include review and assignment changes, not just the second-resolution scan timestamp.
        $inspections = Schema::hasTable('inspection_assignment') ? DB::table('inspection_assignment')
            ->where('inventory_count_id', $count->inventory_count_id)->orderBy('inspection_assignment_id')->get()->all() : [];
        return hash('sha256', json_encode([$count, $this->verification($count), $inspections,
            $asset->condition_rate_id, $asset->location_id, $asset->office_id, $asset->qr_code_string, $asset->property_number], JSON_THROW_ON_ERROR));
    }

    public function requiresReview(object $count): bool
    {
        foreach (['discrepancy_status', 'condition_verification_status', 'disposal_verification_status'] as $field) {
            if (!in_array(strtolower(trim((string) ($count->$field ?? ''))), ['', 'pending', 'recheck', 'reinspection'], true)) return true;
        }
        if (in_array($this->verification($count)->result ?? '', ['found', 'not_found'], true)) return true;
        // An assigned inspection may already have acted on the previous observation.
        return Schema::hasTable('inspection_assignment') && DB::table('inspection_assignment')->where('inventory_count_id', $count->inventory_count_id)->exists();
    }

    public function history(int $countId): array
    {
        return DB::table('inventory_rescan as r')->leftJoin('user as u', 'u.user_id', '=', 'r.submitted_by_user_id')
            ->leftJoin('user as reviewer', 'reviewer.user_id', '=', 'r.reviewed_by_user_id')
            ->where('r.inventory_count_id', $countId)->orderByDesc('r.rescan_id')
            ->get(['r.*', 'u.first_name', 'u.last_name', 'reviewer.first_name as reviewer_first_name', 'reviewer.last_name as reviewer_last_name'])
            ->map(function ($row) {
                $row->previous_observation = json_decode($row->previous_observation, true, 512, JSON_THROW_ON_ERROR);
                $row->corrected_observation = json_decode($row->corrected_observation, true, 512, JSON_THROW_ON_ERROR);
                $row->submitted_by_name = trim(($row->first_name ?? '').' '.($row->last_name ?? ''));
                $row->reviewed_by_name = trim(($row->reviewer_first_name ?? '').' '.($row->reviewer_last_name ?? ''));
                return $row;
            })->all();
    }

    private function lockedCount(int $id): array
    {
        $sessionId = DB::table('inventory_count')->where('inventory_count_id', $id)->value('inventory_count_session_id');
        $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $sessionId)->lockForUpdate()->first();
        abort_unless($session && $this->editable($session), 409, 'Continue the inventory, or reopen the completed count for correction, before rescanning.');
        $count = DB::table('inventory_count')->where('inventory_count_id', $id)->lockForUpdate()->first();
        abort_unless($count, 404, 'Scan not found.');
        $asset = $this->asset($count);
        abort_unless(app(PhysicalVerification::class)->assets($session)->where('a.asset_id', $asset->asset_id)->exists(), 422, 'This asset is outside the inventory scope or reporting period.');
        return [$count, $asset];
    }

    public function submit(int $id, array $data, int $actor): object
    {
        $this->ready();
        return DB::transaction(function () use ($id, $data, $actor) {
            [$count, $asset] = $this->lockedCount($id);
            abort_unless(hash_equals($this->version($count), $data['version']), 409, 'This scan or its review changed. Close and reopen Rescan to load the latest observation.');
            abort_if(DB::table('inventory_rescan')->where('open_inventory_count_id', $id)->exists(), 409, 'A correction is already awaiting reviewer approval.');
            $qr = trim($data['qr_code_string']);
            abort_unless(in_array($qr, array_filter([$asset->qr_code_string, $asset->property_number]), true), 422, 'Scan the QR code of the selected asset. A different asset cannot replace this record.');
            $location = trim($data['scanned_location']);
            $reason = trim($data['reason']);
            abort_if($location === '' || $reason === '', 422, 'Observed location and correction reason are required.');
            $condition = (int) $data['observed_condition_rate_id'];
            abort_unless(DB::table('condition_rate')->where('condition_rate_id', $condition)->exists(), 422, 'Select a valid observed condition.');
            $remarks = trim($data['remarks'] ?? '');
            abort_if($condition === (int) $count->observed_condition_rate_id && $location === (string) $count->scanned_location_text && $remarks === (string) $count->remarks, 422, 'Change an observation before saving a correction.');
            $expected = $this->expectedLocation($asset);
            $after = [
                'qr_code_string' => $qr, 'observed_condition_rate_id' => $condition,
                'scanned_location_id' => null, 'scanned_location_text' => $location, 'remarks' => $remarks,
                'scanned_by_user_id' => $actor, 'inventory_session_helper_id' => null,
                'scanned_at' => now()->toDateTimeString(), 'scan_datetime' => now()->toDateTimeString(),
                'is_duplicate' => 0,
                'is_condition_match' => $asset->condition_rate_id === null || $condition === (int) $asset->condition_rate_id ? 1 : 0,
                'is_location_match' => $expected !== '' && mb_strtolower($location) === mb_strtolower($expected) ? 1 : 0,
            ];
            $pending = $this->requiresReview($count);
            $rescanId = DB::table('inventory_rescan')->insertGetId([
                'inventory_count_id' => $id, 'open_inventory_count_id' => $pending ? $id : null,
                'submitted_by_user_id' => $actor, 'base_version' => $data['version'],
                'previous_observation' => json_encode($count, JSON_THROW_ON_ERROR),
                'corrected_observation' => json_encode($after, JSON_THROW_ON_ERROR),
                'reason' => $reason, 'status' => $pending ? 'pending' : 'applied', 'created_at' => now(),
            ], 'rescan_id');
            if (!$pending) $this->apply($count, $after, $actor, $reason);
            WorkflowAudit::record($pending ? 'Inventory rescan submitted' : 'Inventory scan corrected', $actor, ['inventory_count_id' => $id, 'rescan_id' => $rescanId, 'reason' => $reason]);
            return DB::table('inventory_rescan')->where('rescan_id', $rescanId)->first();
        });
    }

    public function review(int $rescanId, string $decision, string $remarks, int $actor): void
    {
        $this->ready();
        abort_unless(in_array($decision, ['approved', 'rejected'], true) && trim($remarks) !== '', 422, 'A decision and review remarks are required.');
        DB::transaction(function () use ($rescanId, $decision, $remarks, $actor) {
            $id = DB::table('inventory_rescan')->where('rescan_id', $rescanId)->value('inventory_count_id');
            abort_unless($id, 404, 'Correction not found.');
            [$count] = $this->lockedCount((int) $id);
            $rescan = DB::table('inventory_rescan')->where('rescan_id', $rescanId)->lockForUpdate()->first();
            abort_unless($rescan->status === 'pending', 409, 'This correction has already been reviewed.');
            if ($decision === 'approved') {
                abort_unless(hash_equals($rescan->base_version, $this->version($count)), 409, 'The original scan or review has changed. Reject this stale correction and request a new rescan.');
                $this->apply($count, json_decode($rescan->corrected_observation, true, 512, JSON_THROW_ON_ERROR), $actor, $rescan->reason);
            }
            DB::table('inventory_rescan')->where('rescan_id', $rescanId)->update([
                'status' => $decision, 'open_inventory_count_id' => null,
                'reviewed_by_user_id' => $actor, 'review_remarks' => trim($remarks), 'reviewed_at' => now(),
            ]);
            WorkflowAudit::record('Inventory rescan '.$decision, $actor, ['inventory_count_id' => $id, 'rescan_id' => $rescanId, 'remarks' => trim($remarks)]);
        });
    }

    private function apply(object $count, array $after, int $actor, string $reason): void
    {
        foreach (['discrepancy', 'condition', 'disposal'] as $kind) {
            $after[$kind === 'discrepancy' ? 'discrepancy_status' : $kind.'_verification_status'] = 'pending';
            $after[$kind.'_verified_by_user_id'] = null;
            $after[$kind === 'discrepancy' ? 'discrepancy_remarks' : $kind.'_verification_remarks'] = null;
        }
        $after['updated_at'] = now();
        DB::table('inventory_count')->where('inventory_count_id', $count->inventory_count_id)->update($after);
        $verification = $this->verification($count);
        if (in_array($verification->result ?? '', ['found', 'not_found'], true)) {
            DB::table(PhysicalVerification::TABLE)->insert([
                'inventory_count_session_id' => $count->inventory_count_session_id, 'asset_id' => $count->asset_id,
                'result' => 'recheck', 'remarks' => 'Scan correction approved; committee recheck required. '.$reason,
                'recorded_by_user_id' => $actor, 'recorded_at' => now(),
            ]);
        }
    }

    public function expectedLocation(object $asset): string
    {
        $location = $asset->location_id ? DB::table('location')->where('location_id', $asset->location_id)->first() : null;
        $room = trim((string) (($location->location_name ?? '') ?: ($location->room_name ?? '')));
        $label = implode(' - ', array_filter([trim((string) ($location->building ?? '')), $room], fn ($part) => $part !== ''));
        return $label ?: trim((string) DB::table('office')->where('office_id', $asset->office_id)->value('office_name'));
    }
}
