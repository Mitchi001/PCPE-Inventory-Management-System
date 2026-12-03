<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ScannerInventory
{
    /** Resolve the main count without modifying the clerk's web session selection. */
    public function resolve(int $userId): array
    {
        $year = (int) now()->year;
        $query = DB::table('inventory_count_session as s')
            ->where('s.scope_type', 'all')
            ->whereNull('s.parent_inventory_session_id')
            ->where(function ($query) use ($year) {
                $query->where('s.inventory_year', $year)
                    ->orWhere(function ($query) use ($year) {
                        $query->whereNull('s.inventory_year')->whereYear('s.created_at', $year);
                    });
            })
            ->where('s.assigned_clerk_user_id', $userId);

        $designation = Schema::hasTable('inventory_year_count')
            ? DB::table('inventory_year_count')->where('inventory_year', $year)->first()
            : null;

        if ($designation) {
            // A closed or unassigned designated count must not fall through to another count.
            $session = $designation->inventory_count_session_id
                ? $query->where('s.inventory_count_session_id', $designation->inventory_count_session_id)->first()
                : null;
        } else {
            // Older installations may not yet have a year designation. Never guess between counts.
            $candidates = $query->whereIn('s.status_id', [12, 13, 16])->limit(2)->get();
            if ($candidates->count() > 1) {
                return [
                    'inventory_year' => $year,
                    'assignment_state' => 'ambiguous',
                    'inventory' => null,
                    'message' => 'More than one main inventory is assigned. Open Physical Inventory in the web dashboard to establish the main count for this year.',
                ];
            }
            $session = $candidates->first();
        }

        if (!$session) {
            return [
                'inventory_year' => $year,
                'assignment_state' => 'none',
                'inventory' => null,
                'message' => 'No main inventory is assigned to you for this year. Check your assignment in the web dashboard.',
            ];
        }

        $session->scope_label = 'All assets';
        $session->status_label = match ((int) $session->status_id) {
            12 => 'Planned', 13 => 'Ongoing', 14 => 'Completed', 15 => 'Cancelled', 16 => 'Paused',
            default => 'Unavailable',
        };

        return [
            'inventory_year' => $year,
            'assignment_state' => 'assigned',
            'inventory' => $session,
            'message' => null,
        ];
    }
}
