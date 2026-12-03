<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class AccountAudit
{
    /** Call inside a transaction; all account credential writes use this lock order. */
    public static function lockUser(int $userId): object
    {
        DB::table('user_type')->where('user_type_id', 1)->lockForUpdate()->first();
        $user = DB::table('user')->where('user_id', $userId)->lockForUpdate()->first();
        abort_unless($user, 404, 'User not found');
        return $user;
    }

    public static function update(int $userId, int $actor, string $action, array $values, array $auditDetails = []): void
    {
        DB::transaction(function () use ($userId, $actor, $action, $values, $auditDetails) {
            // Serialize changes that could remove the final active administrator.
            $before = self::lockUser($userId);
            if (array_key_exists('status_id', $values) || array_key_exists('user_type_id', $values)) AccountPolicy::guardChange($before, $values, $actor);
            $changed = [];
            $accessChanges = [];
            foreach ($values as $field => $value) {
                if (($before->$field ?? null) === $value) continue;
                $changed[] = $field;
                if (in_array($field, ['user_type_id', 'status_id', 'technician_specialization'], true)) {
                    $accessChanges[$field] = ['before' => $before->$field ?? null, 'after' => $value];
                }
            }
            DB::table('user')->where('user_id', $userId)->update($values);
            if ($changed) WorkflowAudit::record($action, $actor, [
                ...$auditDetails,
                'target_user_id' => $userId, 'changed_fields' => $changed,
                'access_changes' => $accessChanges,
            ]);
        });
    }
}
