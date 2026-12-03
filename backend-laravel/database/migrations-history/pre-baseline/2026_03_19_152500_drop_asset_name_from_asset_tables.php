<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('asset')->whereNull('article_id')->exists()) {
            throw new RuntimeException('Cannot drop asset.asset_name while some assets do not have article_id.');
        }

        if (DB::table('asset_batch')->whereNull('article_id')->exists()) {
            throw new RuntimeException('Cannot drop asset_batch.asset_name while some batches do not have article_id.');
        }

        Schema::table('asset', function (Blueprint $table) {
            $table->dropColumn('asset_name');
        });

        Schema::table('asset_batch', function (Blueprint $table) {
            $table->dropColumn('asset_name');
        });
    }

    public function down(): void
    {
        Schema::table('asset', function (Blueprint $table) {
            $table->string('asset_name', 255)->nullable()->after('property_number');
        });

        Schema::table('asset_batch', function (Blueprint $table) {
            $table->string('asset_name', 255)->nullable()->after('batch_code');
        });

        DB::statement('
            UPDATE asset a
            LEFT JOIN article ar ON a.article_id = ar.article_id
            SET a.asset_name = ar.article_name
        ');

        DB::statement('
            UPDATE asset_batch ab
            LEFT JOIN article ar ON ab.article_id = ar.article_id
            SET ab.asset_name = ar.article_name
        ');

        DB::statement("UPDATE asset SET asset_name = 'Unknown Article' WHERE asset_name IS NULL OR TRIM(asset_name) = ''");
        DB::statement("UPDATE asset_batch SET asset_name = 'Unknown Article' WHERE asset_name IS NULL OR TRIM(asset_name) = ''");

        DB::statement('ALTER TABLE asset MODIFY asset_name VARCHAR(255) NOT NULL');
        DB::statement('ALTER TABLE asset_batch MODIFY asset_name VARCHAR(255) NOT NULL');
    }
};
