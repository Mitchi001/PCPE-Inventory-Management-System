<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('location')) {
            return;
        }

        if (!Schema::hasColumn('location', 'location_name')) {
            Schema::table('location', function (Blueprint $table) {
                $table->string('location_name', 100)->nullable();
            });
        }

        if (Schema::hasColumn('location', 'room_name') && Schema::hasColumn('location', 'location_name')) {
            DB::statement("
                UPDATE location
                SET location_name = COALESCE(NULLIF(location_name, ''), NULLIF(room_name, ''))
                WHERE location_name IS NULL OR location_name = ''
            ");

            DB::statement("
                UPDATE location
                SET room_name = COALESCE(NULLIF(room_name, ''), NULLIF(location_name, ''))
                WHERE room_name IS NULL OR room_name = ''
            ");
        }
    }

    public function down(): void
    {
        // Intentionally left as a no-op to avoid destructive rollback of location names.
    }
};
