<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('location')) {
            return;
        }

        if (!Schema::hasColumn('location', 'room_name')) {
            Schema::table('location', function (Blueprint $table) {
                $table->string('room_name', 100)->nullable();
            });
        }

        if (!Schema::hasColumn('location', 'building')) {
            Schema::table('location', function (Blueprint $table) {
                $table->string('building', 100)->nullable();
            });
        }

        if (Schema::hasColumn('location', 'location_name')) {
            \Illuminate\Support\Facades\DB::statement("
                UPDATE location
                SET room_name = COALESCE(NULLIF(room_name, ''), NULLIF(location_name, ''))
                WHERE room_name IS NULL OR room_name = ''
            ");
        }

        if (!Schema::hasColumn('location', 'office_id')) {
            Schema::table('location', function (Blueprint $table) {
                $table->integer('office_id')->nullable();
                $table->index('office_id', 'idx_location_office_id');
                $table->foreign('office_id', 'fk_location_office')
                    ->references('office_id')
                    ->on('office')
                    ->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (!Schema::hasTable('location')) {
            return;
        }

        if (Schema::hasColumn('location', 'office_id')) {
            Schema::table('location', function (Blueprint $table) {
                $table->dropForeign('fk_location_office');
                $table->dropIndex('idx_location_office_id');
                $table->dropColumn('office_id');
            });
        }

        if (Schema::hasColumn('location', 'building')) {
            Schema::table('location', function (Blueprint $table) {
                $table->dropColumn('building');
            });
        }

        if (Schema::hasColumn('location', 'room_name')) {
            Schema::table('location', function (Blueprint $table) {
                $table->dropColumn('room_name');
            });
        }
    }
};
