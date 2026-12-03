<?php
namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class UnserviceableReportIndex
{
    public function preparer(int $userId): array
    {
        $user = DB::table('user')->where('user_id', $userId)->first(['first_name', 'last_name']);
        return ['user_id' => $userId, 'name' => trim(($user->first_name ?? '').' '.($user->last_name ?? ''))];
    }

    public function funds(): array
    {
        return Schema::hasTable('fund_source') ? DB::table('fund_source')->orderBy('fund_code')->get(['fund_code', 'fund_name'])->map(fn ($fund) => (array) $fund)->all() : [];
    }

    public function officers(): array
    {
        $query = DB::table('user as u')->where('u.status_id', 16);
        $columns = ['u.user_id', 'u.first_name', 'u.last_name'];
        if (Schema::hasColumn('user', 'office_id') && Schema::hasTable('office')) {
            $query->leftJoin('office as o', 'o.office_id', '=', 'u.office_id');
            $columns[] = 'o.office_name';
        }
        return $query->orderBy('u.first_name')->orderBy('u.last_name')->get($columns)
            ->map(fn ($person) => ['user_id' => $person->user_id, 'name' => trim(($person->first_name ?? '').' '.($person->last_name ?? '')), 'office_name' => $person->office_name ?? ''])
            ->filter(fn ($person) => $person['name'] !== '')->values()->all();
    }

    public function validateFund(string $fund): void
    {
        abort_unless(collect($this->funds())->contains(fn ($row) => $row['fund_code'] === $fund), 422, 'Select a registered fund source.');
    }

    public function defaults(): array
    {
        $campus = Schema::hasTable('system_settings') ? DB::table('system_settings')->where('setting_key', 'campus_name')->value('setting_value') : null;
        $campus = trim($campus ?? '') ?: 'Bohol Island State University - Candijay Campus';
        return ['entity' => $campus, 'station' => $campus];
    }

    public function summaries($reports): array
    {
        $snapshots = collect($reports)->map(fn ($r) => json_decode($r->snapshot, true));
        $countIds = $snapshots->flatMap(fn ($s) => collect([...($s['rows'] ?? []), ...($s['excluded_rows'] ?? [])])->where('source_type', 'inventory_count')->pluck('source_id'))->unique()->values();
        $sessionLookup = collect();
        if (Schema::hasColumn('inventory_count', 'inventory_count_session_id') && Schema::hasTable('inventory_count_session')) {
            $sessionLookup = DB::table('inventory_count as ic')->join('inventory_count_session as s', 's.inventory_count_session_id', '=', 'ic.inventory_count_session_id')
                ->whereIn('ic.inventory_count_id', $countIds)->get(['ic.inventory_count_id', 's.inventory_count_session_id as id', 's.session_name as name'])->keyBy('inventory_count_id');
        }
        return collect($reports)->map(function ($report) use ($sessionLookup) {
            $s = json_decode($report->snapshot, true);
            $sessions = $s['inventory_sessions'] ?? collect([...($s['rows'] ?? []), ...($s['excluded_rows'] ?? [])])->map(function ($row) use ($sessionLookup) {
                if (($row['source_type'] ?? '') === 'inventory_physical_verification') {
                    $sessionId = (int) ($row['inventory_count_session_id'] ?? 0);
                    return $sessionId > 0 ? ['id' => $sessionId, 'name' => $row['inventory_session_name'] ?? '', 'inventory_year' => $row['inventory_year'] ?? null] : null;
                }
                if (($row['source_type'] ?? '') !== 'inventory_count') return null;
                $session = $sessionLookup->get($row['source_id']);
                return $session ? ['id' => $session->id, 'name' => $session->name] : null;
            })->filter()->unique('id')->values()->all();
            return ['id' => $report->id, 'report_number' => $report->report_number, 'form_type' => $s['form_type'], 'as_at' => $s['as_at'],
                'accountable_officer' => $s['fields']['accountable_officer'] ?? '', 'inventory_sessions' => $sessions,
                'batch_name' => $s['batch']['name'] ?? '', 'fund_cluster' => $s['fields']['fund_cluster'] ?? '', 'station' => $s['fields']['station'] ?? '', 'asset_count' => count($s['rows'] ?? []),
                'has_return_items' => collect($s['rows'] ?? [])->contains(fn ($r) => ($r['source_type'] ?? '') === 'disposal_case'),
                'status' => $report->status ?? (($s['stage'] ?? '') === 'disposed' ? 'completed' : 'finalized'), 'version' => $report->version ?? 1];
        })->values()->all();
    }

    public function captureSessions(array $snapshot): array
    {
        return $this->summaries([(object) ['id' => 0, 'report_number' => '', 'snapshot' => json_encode($snapshot)]])[0]['inventory_sessions'];
    }
}
