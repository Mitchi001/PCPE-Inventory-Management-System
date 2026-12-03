<?php

namespace App\Services;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class SharedReportCandidates
{
    /** Resolve current evidence without creating a scan or changing an asset. */
    public function forClerk(int $clerk): array
    {
        $latestScans = DB::table('inventory_count')->whereIn('inventory_count_id', DB::table('inventory_count')
            ->selectRaw('MAX(inventory_count_id)')->whereNotNull('asset_id')->groupBy('asset_id'))
            ->get()->keyBy('asset_id');
        $hasFindings = Schema::hasTable(PhysicalVerification::TABLE) && Schema::hasColumn('inventory_count', 'inventory_count_session_id');
        $physicalSources = $hasFindings && Schema::hasColumn('inventory_count_session', 'assigned_clerk_user_id');
        $findings = $hasFindings ? DB::table(PhysicalVerification::TABLE)->whereIn('verification_id', DB::table(PhysicalVerification::TABLE)
            ->selectRaw('MAX(verification_id)')->groupBy('asset_id'))->get()->keyBy('asset_id') : collect();
        $rows = [];
        $authoritative = [];
        if ($physicalSources) {
            $sessionScans = DB::table('inventory_count')->whereIn('inventory_count_id', DB::table('inventory_count')
                ->selectRaw('MAX(inventory_count_id)')->whereNotNull('asset_id')->whereNotNull('inventory_count_session_id')
                ->groupBy('asset_id', 'inventory_count_session_id'))->get()
                ->keyBy(fn ($scan) => $scan->inventory_count_session_id.':'.$scan->asset_id);
            $times = array_values(array_filter(['scanned_at', 'scan_datetime', 'created_at'], fn ($column) => Schema::hasColumn('inventory_count', $column)));
            $scanTimes = collect();
            if ($times) {
                $expression = count($times) === 1 ? $times[0] : 'COALESCE('.implode(', ', $times).')';
                $scanTimes = DB::table('inventory_count')->whereNotNull('asset_id')->whereNotNull('inventory_count_session_id')
                    ->selectRaw('asset_id, inventory_count_session_id, MAX('.$expression.') AS observed_at')
                    ->groupBy('asset_id', 'inventory_count_session_id')->get()->groupBy('asset_id');
            }
            // A newer decision (including Good, Missing or Recheck) must not expose
            // an older Poor scan or another clerk's inventory finding.
            foreach ($findings as $assetId => $finding) {
                if (!$this->newerOtherInventoryScan($scanTimes->get($assetId, collect()), $finding)) $authoritative[$assetId] = true;
            }
            $sessions = DB::table('inventory_count_session as s')->where('s.assigned_clerk_user_id', $clerk);
            if (Schema::hasColumn('inventory_count_session', 'parent_inventory_session_id')) $sessions->whereNull('s.parent_inventory_session_id');
            foreach ($sessions->get(['s.*']) as $session) {
                $session->scope_type ??= 'all';
                $session->department_id ??= null;
                $query = app(PhysicalVerification::class)->assets($session)
                    ->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')->whereNotIn('a.status_id', [6, 7]);
                if (Schema::hasColumn('asset', 'registration_status')) $query->where('a.registration_status', 'Registered');
                foreach ($query->get($this->assetColumns()) as $asset) {
                    $finding = $findings->get($asset->asset_id);
                    if (!$finding || !isset($authoritative[$asset->asset_id])
                        || (int) $finding->inventory_count_session_id !== (int) $session->inventory_count_session_id
                        || $finding->result !== 'found' || !in_array((int) $finding->observed_condition_rate_id, [4, 5], true)) continue;
                    $scan = $sessionScans->get($session->inventory_count_session_id.':'.$asset->asset_id);
                    $rows[$asset->asset_id] = $this->row($asset, [
                        'source_type' => PhysicalVerification::TABLE, 'source_id' => (int) $finding->verification_id,
                        'physical_verification_id' => (int) $finding->verification_id,
                        'inventory_count_session_id' => (int) $session->inventory_count_session_id,
                        'inventory_session_name' => $session->session_name,
                        'inventory_year' => app(PhysicalVerification::class)->year($session),
                        'scan_source_id' => $scan ? (int) $scan->inventory_count_id : null,
                        'scan_condition_id' => $scan->observed_condition_rate_id ?? null,
                        'clerk_condition_id' => (int) $finding->observed_condition_rate_id,
                        'verification_recorded_at' => $finding->recorded_at,
                        'verification_recorded_by_user_id' => (int) $finding->recorded_by_user_id,
                        'remarks' => $finding->remarks,
                    ]);
                }
            }
        }

        // Keep the legacy scan workflow for assets with no newer authoritative finding.
        $query = DB::table('inventory_count as ic')->join('asset as a', 'a.asset_id', '=', 'ic.asset_id')
            ->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')
            ->whereIn('ic.inventory_count_id', $latestScans->pluck('inventory_count_id'))->where('ic.scanned_by_user_id', $clerk)
            ->whereNotIn('a.status_id', [6, 7]);
        $columns = [...$this->assetColumns(), 'ic.inventory_count_id as source_id', 'ic.observed_condition_rate_id as scan_condition_id', 'ic.remarks'];
        if (Schema::hasColumn('inventory_count', 'inventory_count_session_id')) $columns[] = 'ic.inventory_count_session_id';
        if (Schema::hasColumn('inventory_count', 'inventory_count_session_id') && Schema::hasTable('inventory_count_session')) {
            $query->leftJoin('inventory_count_session as s', 's.inventory_count_session_id', '=', 'ic.inventory_count_session_id');
            $columns[] = 's.session_name as inventory_session_name';
        }
        // Older deployments without session assignment metadata retain their original
        // per-inventory verification overlay instead of widening access.
        $decisions = $hasFindings && !$physicalSources ? DB::table(PhysicalVerification::TABLE)->whereIn('verification_id', DB::table(PhysicalVerification::TABLE)
            ->selectRaw('MAX(verification_id)')->groupBy('inventory_count_session_id', 'asset_id'))->get()
            ->keyBy(fn ($finding) => $finding->inventory_count_session_id.':'.$finding->asset_id) : collect();
        foreach ($query->get($columns) as $asset) {
            if (isset($authoritative[$asset->asset_id])) continue;
            $decision = $decisions->get(($asset->inventory_count_session_id ?? '').':'.$asset->asset_id);
            if ($decision && $decision->result !== 'found') continue;
            $condition = $decision ? $decision->observed_condition_rate_id : $asset->scan_condition_id;
            if (!in_array((int) $condition, [4, 5], true)) continue;
            $rows[$asset->asset_id] = $this->row($asset, [
                'source_type' => 'inventory_count', 'source_id' => (int) $asset->source_id,
                'physical_verification_id' => $decision ? (int) $decision->verification_id : null,
                'scan_source_id' => (int) $asset->source_id,
                'clerk_condition_id' => (int) $condition, 'remarks' => $decision ? $decision->remarks : $asset->remarks,
            ]);
        }
        return array_values($rows);
    }

    private function assetColumns(): array
    {
        return ['a.asset_id', 'a.property_number', 'a.description', 'a.date_acquired', 'a.asset_value', 'a.fund_source', 'ar.article_name'];
    }

    private function row(object $asset, array $evidence): array
    {
        return [...(array) $asset, ...$evidence, 'quantity' => 1,
            'form_type' => $asset->asset_value === null ? 'unknown' : ($asset->asset_value >= 50000 ? 'ppe' : 'semi')];
    }

    private function newerOtherInventoryScan($scans, object $finding): bool
    {
        return $scans->contains(fn ($scan) => (int) $scan->inventory_count_session_id !== (int) $finding->inventory_count_session_id
            && $scan->observed_at && $finding->recorded_at && Carbon::parse($scan->observed_at)->gt(Carbon::parse($finding->recorded_at)));
    }
}
