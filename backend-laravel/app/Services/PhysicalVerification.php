<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class PhysicalVerification
{
    public const TABLE = 'inventory_physical_verification';

    public function year(object $session): int
    {
        return (int) ($session->inventory_year ?? substr($session->created_at ?? $session->started_at ?? '', 0, 4));
    }

    public function scope(Builder $query, object $session, string $alias = 'a'): Builder
    {
        return app(InventorySessionScope::class)->apply($query, $session, "$alias.office_id");
    }

    public function assets(object $session): Builder
    {
        $query = $this->scope(DB::table('asset as a'), $session);
        $year = $this->year($session);
        if ($year && Schema::hasColumn('asset', 'date_acquired')) {
            $query->where(fn ($q) => $q->whereNull('a.date_acquired')->orWhere('a.date_acquired', '<=', "$year-12-31"));
        }
        if ($year && Schema::hasTable('disposal')) {
            $query->whereNotExists(fn ($q) => $q->selectRaw('1')->from('disposal as dp')->whereColumn('dp.asset_id', 'a.asset_id')->where('dp.date_disposed', '<=', "$year-12-31"));
        }
        return $query;
    }

    public function decisions(int $sessionId): \Illuminate\Support\Collection
    {
        if (!Schema::hasTable(self::TABLE)) return collect();
        return DB::table(self::TABLE)->whereIn('verification_id', DB::table(self::TABLE)
            ->selectRaw('MAX(verification_id)')->where('inventory_count_session_id', $sessionId)->groupBy('asset_id'))
            ->get()->keyBy('asset_id');
    }

    public function summary(object $session): array
    {
        $decisions = $this->decisions((int) $session->inventory_count_session_id);
        $summary = ['total' => 0, 'found' => 0, 'not_found' => 0, 'pending' => 0, 'recheck' => 0];
        foreach ($this->assets($session)->pluck('a.asset_id') as $id) {
            $result = $decisions->get($id)->result ?? 'pending';
            $summary[in_array($result, ['found', 'not_found', 'recheck'], true) ? $result : 'pending']++;
            $summary['total']++;
        }
        $summary['completed'] = $summary['found'] + $summary['not_found'];
        $summary['remaining'] = $summary['pending'] + $summary['recheck'];
        return $summary;
    }

    public function unresolved(object $session, ?\Illuminate\Support\Collection $decisions = null): int
    {
        $decisions ??= $this->decisions((int) $session->inventory_count_session_id);
        return $this->assets($session)->pluck('a.asset_id')->filter(fn ($id) => !in_array($decisions->get($id)->result ?? 'pending', ['found', 'not_found'], true))->count();
    }

    public function record(object $session, int $assetId, array $data, int $userId): object
    {
        abort_unless(Schema::hasTable(self::TABLE), 503, 'Physical verification is not ready. Run the physical verification migration.');
        return DB::transaction(function () use ($session, $assetId, $data, $userId) {
            // Serialize decisions with session completion and reject stale reviewer forms.
            $session = DB::table('inventory_count_session')->where('inventory_count_session_id', $session->inventory_count_session_id)->lockForUpdate()->first();
            abort_unless($session && in_array((int) $session->status_id, [13, 16], true), 409, 'Reopen the completed inventory session before changing verification results.');
            abort_unless($this->assets($session)->where('a.asset_id', $assetId)->exists(), 422, 'This asset is outside the inventory scope or reporting period.');
            $latest = DB::table(self::TABLE)->where('inventory_count_session_id', $session->inventory_count_session_id)->where('asset_id', $assetId)->orderByDesc('verification_id')->first();
            abort_unless((int) ($latest->verification_id ?? 0) === (int) $data['previous_verification_id'], 409, 'The verification changed. Refresh and review the latest result.');
            $result = $data['result'];
            if (in_array($latest->result ?? '', ['found', 'not_found'], true)) {
                abort_unless($result === 'recheck', 409, 'Reopen this verification for recheck before changing a confirmed result.');
            }
            $asset = DB::table('asset')->where('asset_id', $assetId)->lockForUpdate()->first();
            $custody = $result === 'found' ? [
                'observed_office_id' => $data['observed_office_id'] ?? null,
                'observed_holder_user_id' => $data['observed_holder_user_id'] ?? null,
                'expected_office_id' => $asset->office_id ?? null,
                'expected_holder_ids' => AssetCustody::holderIds($assetId),
                'authorization_status' => $data['authorization_status'] ?? 'unverified',
                'authorization_reference' => trim($data['authorization_reference'] ?? ''),
            ] : null;
            $payload = [
                'inventory_count_session_id' => $session->inventory_count_session_id,
                'asset_id' => $assetId, 'result' => $result,
                'observed_condition_rate_id' => $result === 'found' ? $data['observed_condition_rate_id'] : null,
                'observed_location' => $result === 'found' ? trim($data['observed_location']) : null,
                'accountability_findings' => $result === 'found' ? trim($data['accountability_findings']) : null,
                'remarks' => trim($data['remarks']), 'recorded_by_user_id' => $userId, 'recorded_at' => now(),
            ];
            if (Schema::hasColumn(self::TABLE, 'custody_json')) $payload['custody_json'] = json_encode($custody, JSON_THROW_ON_ERROR);
            $id = DB::table(self::TABLE)->insertGetId($payload, 'verification_id');
            return DB::table(self::TABLE)->where('verification_id', $id)->first();
        });
    }
}
