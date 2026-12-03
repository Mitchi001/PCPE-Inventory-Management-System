<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class WorkflowAudit
{
    public static function record(string $action, int $actor, array $details): void
    {
        DB::table('audit_trail')->insert([
            'action' => $action, 'user_id' => $actor, 'timestamp' => now(),
            'details' => json_encode($details, JSON_THROW_ON_ERROR),
        ]);
    }
}
