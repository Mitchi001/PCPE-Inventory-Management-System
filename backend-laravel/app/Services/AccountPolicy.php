<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AccountPolicy
{
    public static function minimumPasswordLength(): int
    {
        $value = Schema::hasTable('system_settings') ? DB::table('system_settings')->where('setting_key', 'minimum_password_length')->value('setting_value') : 8;
        return max(8, min(72, (int) ($value ?? 8)));
    }

    public static function responsibilities(int $userId): array
    {
        $counts = ['active_assets' => 0, 'open_inspections' => 0, 'open_repairs' => 0];
        if (Schema::hasTable('issuance') && Schema::hasTable('accountability_document')) {
            $counts['active_assets'] = DB::table('issuance as i')->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')->where('ad.issued_to_user_id', $userId)->where('i.status_id', 2)->count();
        }
        if (Schema::hasTable('inspection_assignment')) {
            $counts['open_inspections'] = DB::table('inspection_assignment')->where('assigned_to_user_id', $userId)->whereIn('status', ['Pending', 'Assigned', 'In Progress', 'Returned for Clarification'])->count();
        }
        if (Schema::hasTable('asset_maintenance_log') && Schema::hasColumn('asset_maintenance_log', 'technician_user_id')) {
            $counts['open_repairs'] = DB::table('asset_maintenance_log')->where('technician_user_id', $userId)->whereIn('maintenance_status', ['reported', 'requested', 'scheduled', 'ongoing'])->count();
        }
        return $counts;
    }

    public static function guardChange(object $before, array $values, int $actor): void
    {
        $nextRole = (int) ($values['user_type_id'] ?? $before->user_type_id);
        $nextStatus = (int) ($values['status_id'] ?? $before->status_id);
        if ($nextRole === (int) $before->user_type_id && $nextStatus === (int) $before->status_id) return;
        $removesAccess = $nextStatus !== 16 || $nextRole !== (int) $before->user_type_id;
        if (!$removesAccess) return;
        abort_if((int) $before->user_id === $actor, 409, 'You cannot deactivate your own account or change your own role.');
        if ((int) $before->user_type_id === 1 && (int) $before->status_id === 16 && ($nextRole !== 1 || $nextStatus !== 16)) {
            abort_if(DB::table('user')->where('user_type_id', 1)->where('status_id', 16)->count() <= 1, 409, 'At least one active administrator must remain.');
        }
        abort_if(array_sum(self::responsibilities((int) $before->user_id)) > 0, 409, 'Return or transfer active assets and reassign open inspections or repairs before changing this account’s role or deactivating it.');
    }
}
