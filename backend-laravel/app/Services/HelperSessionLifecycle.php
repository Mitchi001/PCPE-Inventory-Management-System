<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class HelperSessionLifecycle
{
    public function parentInventory(object $scope): ?object
    {
        if (!in_array($scope->scope_type, ['office', 'department'], true) || !Schema::hasTable('inventory_year_count')) return null;
        $id = $scope->parent_inventory_session_id ?? null;
        if (!$id) {
            $year = $scope->inventory_year ?? (int) substr($scope->created_at ?? '', 0, 4);
            $id = DB::table('inventory_year_count')->where('inventory_year', $year)->value('inventory_count_session_id');
        }
        return $id ? DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->first() : null;
    }

    public function start(object $scope): object
    {
        return DB::transaction(function () use ($scope) {
            $parent = $this->parentInventory($scope);
            abort_unless($parent, 409, 'Start the main inventory in Physical Inventory before starting a helper session.');
            $parent = DB::table('inventory_count_session')->where('inventory_count_session_id', $parent->inventory_count_session_id)->lockForUpdate()->first();
            abort_unless((int) $parent->status_id === 13, 409, 'Start or continue the main inventory in Physical Inventory first.');
            $scope = DB::table('inventory_count_session')->where('inventory_count_session_id', $scope->inventory_count_session_id)->lockForUpdate()->first();
            abort_unless((int) $parent->assigned_clerk_user_id > 0 && (int) $parent->assigned_clerk_user_id === (int) ($scope->assigned_clerk_user_id ?? 0), 403, 'The main inventory and helper session must have the same assigned clerk.');
            abort_unless(in_array((int) $scope->status_id, [12, 16], true), 409, 'Only planned or paused helper sessions can start.');
            abort_unless((int) ($scope->inventory_year ?? substr($scope->created_at ?? '', 0, 4)) === (int) now()->year, 409, 'Only helper sessions for the current inventory year can start.');
            DB::table('inventory_count_session')->where('inventory_count_session_id', $scope->inventory_count_session_id)->update([
                'status_id' => 13, 'started_at' => $scope->started_at ?: now(), 'updated_at' => now(),
                'parent_inventory_session_id' => $parent->inventory_count_session_id,
            ]);
            return $parent;
        });
    }

    public function coverageSession(object $scope): object
    {
        $coverage = clone $scope;
        $coverage->scope_session_id = $scope->inventory_count_session_id;
        // Closed legacy sessions retain their original scan history.
        if (($scope->parent_inventory_session_id ?? null) || in_array((int) $scope->status_id, [12, 13, 16], true)) {
            $parent = $this->parentInventory($scope);
            if ($parent) $coverage->inventory_count_session_id = $parent->inventory_count_session_id;
        }
        return $coverage;
    }
}
