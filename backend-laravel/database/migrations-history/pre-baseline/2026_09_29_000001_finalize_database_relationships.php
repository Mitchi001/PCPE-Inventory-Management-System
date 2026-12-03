<?php

use App\Services\DatabaseRelationships;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // SQLite feature tests build their own intentionally minimal schemas.
        if (DB::getDriverName() === 'sqlite') return;
        (new DatabaseRelationships(DB::connection()))->apply();
    }

    public function down(): void
    {
        throw new RuntimeException('This data-preserving finalization is forward-only. Restore the verified pre-finalization backup for a full rollback.');
    }
};
