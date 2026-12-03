<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('asset') && !Schema::hasColumn('asset', 'asset_image')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->string('asset_image', 255)->nullable();
            });
        }

        if (Schema::hasTable('asset_batch') && !Schema::hasColumn('asset_batch', 'asset_image')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->string('asset_image', 255)->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'asset_image')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->dropColumn('asset_image');
            });
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'asset_image')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->dropColumn('asset_image');
            });
        }
    }
};
