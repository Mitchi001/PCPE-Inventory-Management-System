<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class AccountCredentialStatus
{
    private const ACTIONS = ['User account created', 'User password reset', 'End user account created',
        'End user password reset', 'Technician account created', 'Password changed'];

    public static function event(string $state, string $source): array
    {
        return ['credential' => ['version' => 1, 'state' => $state, 'source' => $source]];
    }

    /** Status describes recorded credential events, never a recovered password. */
    public function forUsers(array $userIds): array
    {
        $userIds = array_values(array_unique(array_map('intval', $userIds)));
        $unknown = ['state' => 'unknown', 'changed_at' => null];
        $result = array_fill_keys($userIds, $unknown);
        if ($userIds === [] || !Schema::hasTable('audit_trail') || !Schema::hasColumn('audit_trail', 'details')) return $result;
        // Guard malformed historical details before JSON extraction, on MySQL and SQLite.
        $target = "CASE WHEN JSON_VALID(details) THEN JSON_EXTRACT(details, '$.target_user_id') ELSE NULL END";
        $events = DB::table('audit_trail')->whereIn(DB::raw($target), $userIds)
            ->orderByDesc('audit_trail_id')->get(['action', 'timestamp', 'details']);
        $resolved = [];
        foreach ($events as $event) {
            $decoded = json_decode($event->details, true);
            $details = is_array($decoded) ? $decoded : [];
            $userId = (int) ($details['target_user_id'] ?? 0);
            if (isset($resolved[$userId])) continue;
            $credential = $details['credential'] ?? null;
            $changedFields = $details['changed_fields'] ?? [];
            $recognized = in_array($event->action, self::ACTIONS, true)
                || (is_array($changedFields) && in_array('password', $changedFields, true)) || array_key_exists('credential', $details)
                || (array_key_exists('changed_fields', $details) && !is_array($changedFields));
            if (!$recognized) continue;
            $resolved[$userId] = true;
            if (is_array($credential) && ($credential['version'] ?? null) === 1
                && in_array($credential['state'] ?? '', ['temporary', 'user_set'], true)) {
                $changedAt = null;
                if ($event->timestamp) {
                    try {
                        $changedAt = CarbonImmutable::parse($event->timestamp, config('app.timezone', 'UTC'))->utc()->toIso8601String();
                    } catch (\Throwable) {
                        // Malformed historical timestamps must not break account listings.
                    }
                }
                $result[$userId] = ['state' => $credential['state'], 'changed_at' => $changedAt];
            }
            // A newer unmarked legacy credential event supersedes an older marker.
        }
        return $result;
    }

    public function forUser(int $userId): array
    {
        return $this->forUsers([$userId])[$userId];
    }

    public function attach($users)
    {
        $statuses = $this->forUsers(collect($users)->pluck('user_id')->all());
        return collect($users)->map(function ($user) use ($statuses) {
            $copy = clone $user;
            $copy->password_status = $statuses[(int) $user->user_id];
            return $copy;
        });
    }
}
