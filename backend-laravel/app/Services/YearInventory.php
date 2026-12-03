<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;

class YearInventory
{
    public function start(int $year, int $userId): object
    {
        abort_unless($year === (int) now()->year, 422, 'Inventory year is set automatically to the current year. Refresh the page to continue.');
        return DB::transaction(function () use ($year, $userId) {
            // The primary key serializes simultaneous starts for the same year.
            DB::table('inventory_year_count')->insertOrIgnore(['inventory_year' => $year]);
            $entry = DB::table('inventory_year_count')->where('inventory_year', $year)->lockForUpdate()->first();
            $session = $entry->inventory_count_session_id ? DB::table('inventory_count_session')->where('inventory_count_session_id', $entry->inventory_count_session_id)->lockForUpdate()->first() : null;
            if ($session) abort_unless((int) $session->assigned_clerk_user_id === $userId, 403, 'Only the assigned clerk can start or continue this inventory.');
            abort_if($session && !in_array((int) $session->status_id, [12, 13, 16], true), 409, 'This year is already completed. View its saved count; it cannot be started again.');
            abort_if(!empty($session->reopened_at), 409, 'This count is open for committee corrections. Complete corrections without restarting scanner access.');
            // Never close another count as a side effect of starting this one.
            $otherCounts = DB::table('inventory_count_session')->where('scope_type', 'all')->where('status_id', 13)->when($session, fn ($query) => $query->where('inventory_count_session_id', '<>', $session->inventory_count_session_id))->lockForUpdate()->get();
            foreach ($otherCounts as $other) {
                $assigned = (int) $other->assigned_clerk_user_id === $userId;
                abort_unless($assigned, 409, 'Another clerk has an ongoing count. Ask them to pause or close it first.');
            }
            foreach ($otherCounts as $other) DB::table('inventory_count_session')->where('inventory_count_session_id', $other->inventory_count_session_id)->update(['status_id' => 16, 'updated_at' => now()]);
            if (!$session) {
                $id = DB::table('inventory_count_session')->insertGetId([
                    'inventory_year' => $year, 'session_name' => 'Inventory '.$year,
                    'scope_type' => 'all', 'department_id' => null,
                    'created_by_user_id' => $userId, 'assigned_clerk_user_id' => $userId,
                    'status_id' => 13, 'started_at' => now(), 'created_at' => now(), 'updated_at' => now(),
                ]);
                DB::table('inventory_year_count')->where('inventory_year', $year)->update(['inventory_count_session_id' => $id]);
            } else {
                $id = $session->inventory_count_session_id;
                DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->update(['status_id' => 13, 'started_at' => $session->started_at ?: now(), 'updated_at' => now()]);
            }
            return DB::table('inventory_count_session')->where('inventory_count_session_id', $id)->first();
        });
    }
}
