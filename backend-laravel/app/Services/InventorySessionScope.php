<?php

namespace App\Services;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

/** Relational session coverage; display metadata is derived, never stored. */
class InventorySessionScope
{
    public function officeIds(object|array $scope): array
    {
        $scope = (object) $scope;
        return match ($scope->scope_type ?? '') {
            'all' => DB::table('office')->pluck('office_id')->map(fn ($id) => (int) $id)->all(),
            'department' => DB::table('office')->where('department_id', $scope->department_id ?? null)
                ->when(empty($scope->department_id), fn ($query) => $query->whereRaw('1 = 0'))
                ->pluck('office_id')->map(fn ($id) => (int) $id)->all(),
            'office' => isset($scope->office_ids)
                ? array_values(array_unique(array_map('intval', $scope->office_ids)))
                : DB::table('inventory_session_office')
                    ->where('inventory_count_session_id', $scope->scope_session_id ?? $scope->inventory_count_session_id ?? 0)
                    ->pluck('office_id')->map(fn ($id) => (int) $id)->all(),
            default => abort(422, 'Unsupported inventory scope.'),
        };
    }

    public function apply(Builder $query, object $session, string $officeColumn): Builder
    {
        if ($session->scope_type === 'all') return $query;
        return $query->whereIn($officeColumn, $this->officeIds($session));
    }

    public function saveOffices(int $sessionId, array $officeIds): void
    {
        DB::transaction(function () use ($sessionId, $officeIds): void {
            DB::table('inventory_session_office')->where('inventory_count_session_id', $sessionId)->delete();
            $rows = array_map(fn ($id) => ['inventory_count_session_id' => $sessionId, 'office_id' => (int) $id], array_values(array_unique($officeIds)));
            if ($rows) DB::table('inventory_session_office')->insert($rows);
        });
    }

    /** Preserve the existing API shape without duplicating names/IDs in storage. */
    public function describe(object $session): object
    {
        $type = $session->scope_type;
        $session->department_id ??= null;
        if ($type === 'department') {
            $name = DB::table('department')->where('department_id', $session->department_id)->value('department_name');
            $session->scope_id = $session->department_id;
            $session->scope_value = (string) $name;
            $meta = ['department_id' => $session->department_id, 'department_name' => (string) $name];
        } elseif ($type === 'office') {
            $offices = DB::table('office as o')->leftJoin('department as d', 'd.department_id', '=', 'o.department_id')
                ->whereIn('o.office_id', $this->officeIds($session))->orderBy('o.office_name')
                ->get(['o.office_id', 'o.office_name', 'o.department_id', 'd.department_name']);
            $names = $offices->pluck('office_name')->all();
            $label = implode(', ', array_slice($names, 0, 2));
            if (count($names) > 2) $label .= ', +'.(count($names) - 2).' more';
            $session->scope_id = count($names) === 1 ? (int) $offices->first()->office_id : null;
            $session->scope_value = mb_substr($label, 0, 150);
            $meta = ['office_ids' => $offices->pluck('office_id')->map(fn ($id) => (int) $id)->all(), 'offices' => $offices->all()];
        } else {
            abort_unless($type === 'all', 422, 'Unsupported inventory scope.');
            $session->scope_id = null;
            $session->scope_value = 'All Assets';
            $meta = new \stdClass();
        }
        $session->scope_meta = json_encode($meta, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        $session->scope_label ??= ucfirst($type).': '.($session->scope_value ?: '-');
        return $session;
    }
}
