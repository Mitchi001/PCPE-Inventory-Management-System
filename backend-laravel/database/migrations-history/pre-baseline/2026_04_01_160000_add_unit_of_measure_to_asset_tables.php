<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('asset') && !Schema::hasColumn('asset', 'unit_of_measure')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->string('unit_of_measure', 50)->default('unit')->after('asset_value');
            });

            DB::table('asset')
                ->whereNull('unit_of_measure')
                ->orWhere('unit_of_measure', '')
                ->update(['unit_of_measure' => 'unit']);
        }

        if (Schema::hasTable('asset_batch') && !Schema::hasColumn('asset_batch', 'unit_of_measure')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->string('unit_of_measure', 50)->default('unit')->after('asset_value');
            });

            DB::table('asset_batch')
                ->whereNull('unit_of_measure')
                ->orWhere('unit_of_measure', '')
                ->update(['unit_of_measure' => 'unit']);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'unit_of_measure')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->dropColumn('unit_of_measure');
            });
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'unit_of_measure')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->dropColumn('unit_of_measure');
            });
        }
    }
};
