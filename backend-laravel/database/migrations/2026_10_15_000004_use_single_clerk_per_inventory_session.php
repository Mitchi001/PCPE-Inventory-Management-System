<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $hasMembers = Schema::hasTable('inventory_session_clerk');
        $members = $hasMembers ? DB::table('inventory_session_clerk')->get()->groupBy('inventory_count_session_id') : collect();
        $backfills = [];
        // An existing named clerk is authoritative. Recover a missing assignment
        // only when the old membership has exactly one unambiguous clerk.
        foreach (DB::table('inventory_count_session')->get() as $session) {
            $id = (int) $session->inventory_count_session_id;
            $assigned = (int) ($session->assigned_clerk_user_id ?? 0);
            if ($assigned <= 0) {
                $ids = $members->get($id, collect())->pluck('user_id')->unique()->values();
                if ($ids->count() !== 1) throw new RuntimeException("Choose one assigned clerk for inventory session {$id} before removing memberships.");
                $assigned = (int) $ids->first();
            }
            $role = DB::table('user as u')->join('user_type as t', 't.user_type_id', '=', 'u.user_type_id')->where('u.user_id', $assigned)->value('t.role');
            if (strtolower(trim((string) $role)) !== 'clerk inventory') throw new RuntimeException("Inventory session {$id} needs a valid Clerk Inventory user.");
            if ((int) ($session->assigned_clerk_user_id ?? 0) <= 0) $backfills[] = [$session, $assigned];
        }
        DB::transaction(function () use ($backfills): void {
            foreach ($backfills as [$session, $assigned]) {
                $values = ['assigned_clerk_user_id' => $assigned];
                if (property_exists($session, 'updated_at')) $values['updated_at'] = $session->updated_at;
                DB::table('inventory_count_session')->where('inventory_count_session_id', $session->inventory_count_session_id)->update($values);
            }
        });
        if ($hasMembers) Schema::drop('inventory_session_clerk');
    }

    public function down(): void
    {
        throw new RuntimeException('Forward-only single-clerk cleanup. Recover original shared assignments and assignment timestamps from the pre-migration backup using a reviewed recovery procedure.');
    }
};
