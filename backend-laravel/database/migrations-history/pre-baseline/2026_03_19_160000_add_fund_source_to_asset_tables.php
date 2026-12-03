<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('asset', function (Blueprint $table) {
            $table->string('fund_source', 10)->nullable()->after('article_id');
            $table->index('fund_source', 'idx_asset_fund_source');
        });

        Schema::table('asset_batch', function (Blueprint $table) {
            $table->string('fund_source', 10)->nullable()->after('article_id');
            $table->index('fund_source', 'idx_asset_batch_fund_source');
        });
    }

    public function down(): void
    {
        Schema::table('asset_batch', function (Blueprint $table) {
            $table->dropIndex('idx_asset_batch_fund_source');
            $table->dropColumn('fund_source');
        });

        Schema::table('asset', function (Blueprint $table) {
            $table->dropIndex('idx_asset_fund_source');
            $table->dropColumn('fund_source');
        });
    }
};
