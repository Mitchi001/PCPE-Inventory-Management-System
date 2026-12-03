<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('article') && !Schema::hasColumn('asset', 'article_id')) {
            Schema::drop('article');
        }

        Schema::create('article', function (Blueprint $table) {
            $table->increments('article_id');
            $table->integer('classification_id')->nullable();
            $table->string('article_name', 255);
            $table->boolean('is_active')->default(true);
            $table->dateTime('created_at')->useCurrent();

            $table->index('classification_id', 'idx_article_classification');
            $table->index('article_name', 'idx_article_name');
            $table->foreign('classification_id', 'fk_article_classification')
                ->references('classification_id')
                ->on('classification');
        });

        Schema::table('asset', function (Blueprint $table) {
            $table->unsignedInteger('article_id')->nullable()->after('classification_id');
            $table->index('article_id', 'idx_asset_article');
            $table->foreign('article_id', 'fk_asset_article')
                ->references('article_id')
                ->on('article');
        });

        Schema::table('asset_batch', function (Blueprint $table) {
            $table->unsignedInteger('article_id')->nullable()->after('classification_id');
            $table->index('article_id', 'idx_asset_batch_article');
            $table->foreign('article_id', 'fk_asset_batch_article')
                ->references('article_id')
                ->on('article');
        });

        $articleMap = [];

        $seedRows = collect(DB::table('asset')
            ->select(['classification_id', 'asset_name'])
            ->whereNotNull('asset_name')
            ->get())
            ->merge(
                DB::table('asset_batch')
                    ->select(['classification_id', 'asset_name'])
                    ->whereNotNull('asset_name')
                    ->get()
            );

        foreach ($seedRows as $row) {
            $name = trim((string) ($row->asset_name ?? ''));
            if ($name === '') {
                continue;
            }

            $classificationId = $row->classification_id !== null ? (int) $row->classification_id : null;
            $key = ($classificationId ?? 'null').'|'.mb_strtolower($name);
            if (isset($articleMap[$key])) {
                continue;
            }

            $articleId = DB::table('article')->insertGetId([
                'classification_id' => $classificationId,
                'article_name' => $name,
                'is_active' => 1,
                'created_at' => now(),
            ]);

            $articleMap[$key] = $articleId;
        }

        $assets = DB::table('asset')
            ->select(['asset_id', 'classification_id', 'asset_name'])
            ->get();

        foreach ($assets as $asset) {
            $name = trim((string) ($asset->asset_name ?? ''));
            if ($name === '') {
                continue;
            }

            $classificationId = $asset->classification_id !== null ? (int) $asset->classification_id : null;
            $key = ($classificationId ?? 'null').'|'.mb_strtolower($name);
            $articleId = $articleMap[$key] ?? null;
            if ($articleId === null) {
                continue;
            }

            DB::table('asset')
                ->where('asset_id', (int) $asset->asset_id)
                ->update(['article_id' => $articleId]);
        }

        $batches = DB::table('asset_batch')
            ->select(['asset_batch_id', 'classification_id', 'asset_name'])
            ->get();

        foreach ($batches as $batch) {
            $name = trim((string) ($batch->asset_name ?? ''));
            if ($name === '') {
                continue;
            }

            $classificationId = $batch->classification_id !== null ? (int) $batch->classification_id : null;
            $key = ($classificationId ?? 'null').'|'.mb_strtolower($name);
            $articleId = $articleMap[$key] ?? null;
            if ($articleId === null) {
                continue;
            }

            DB::table('asset_batch')
                ->where('asset_batch_id', (int) $batch->asset_batch_id)
                ->update(['article_id' => $articleId]);
        }
    }

    public function down(): void
    {
        Schema::table('asset_batch', function (Blueprint $table) {
            $table->dropForeign('fk_asset_batch_article');
            $table->dropIndex('idx_asset_batch_article');
            $table->dropColumn('article_id');
        });

        Schema::table('asset', function (Blueprint $table) {
            $table->dropForeign('fk_asset_article');
            $table->dropIndex('idx_asset_article');
            $table->dropColumn('article_id');
        });

        Schema::table('article', function (Blueprint $table) {
            $table->dropForeign('fk_article_classification');
            $table->dropIndex('idx_article_classification');
            $table->dropIndex('idx_article_name');
        });

        Schema::dropIfExists('article');
    }
};
