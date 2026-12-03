<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('asset') && !Schema::hasColumn('asset', 'category_id')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->integer('category_id')->nullable()->after('asset_classification_id');
            });
        }

        if (Schema::hasTable('asset_batch') && !Schema::hasColumn('asset_batch', 'category_id')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->integer('category_id')->nullable()->after('asset_classification_id');
            });
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'category_id')) {
            DB::statement('ALTER TABLE asset MODIFY category_id INT(11) NULL');
        }

        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'category_id')) {
            DB::statement('ALTER TABLE asset_batch MODIFY category_id INT(11) NULL');
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'category_id') && Schema::hasTable('asset_classification')) {
            DB::statement("
                UPDATE asset a
                LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                LEFT JOIN standard_useful_life sul ON ac.standard_useful_life_id = sul.standard_useful_life_id
                SET a.category_id = COALESCE(a.category_id, ac.category_id),
                    a.actual_useful_life = COALESCE(a.actual_useful_life, sul.life_span)
                WHERE a.asset_classification_id IS NOT NULL
            ");
        }

        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'category_id') && Schema::hasTable('asset_classification')) {
            DB::statement("
                UPDATE asset_batch ab
                LEFT JOIN asset_classification ac ON ab.asset_classification_id = ac.asset_classification_id
                SET ab.category_id = COALESCE(ab.category_id, ac.category_id)
                WHERE ab.asset_classification_id IS NOT NULL
            ");
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'category_id') && !$this->indexExists('asset', 'idx_asset_category_id')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->index('category_id', 'idx_asset_category_id');
            });
        }

        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'category_id') && !$this->indexExists('asset_batch', 'idx_asset_batch_category')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->index('category_id', 'idx_asset_batch_category');
            });
        }

        if (Schema::hasTable('asset') && Schema::hasTable('category') && Schema::hasColumn('asset', 'category_id') && !$this->foreignKeyExists('asset', 'fk_asset_category_direct')) {
            DB::statement("
                ALTER TABLE asset
                ADD CONSTRAINT fk_asset_category_direct
                FOREIGN KEY (category_id) REFERENCES category(category_id)
                ON DELETE SET NULL ON UPDATE CASCADE
            ");
        }

        if (Schema::hasTable('asset_batch') && Schema::hasTable('category') && Schema::hasColumn('asset_batch', 'category_id') && !$this->foreignKeyExists('asset_batch', 'fk_asset_batch_category_direct')) {
            DB::statement("
                ALTER TABLE asset_batch
                ADD CONSTRAINT fk_asset_batch_category_direct
                FOREIGN KEY (category_id) REFERENCES category(category_id)
                ON DELETE SET NULL ON UPDATE CASCADE
            ");
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('asset_batch') && $this->foreignKeyExists('asset_batch', 'fk_asset_batch_category_direct')) {
            DB::statement('ALTER TABLE asset_batch DROP FOREIGN KEY fk_asset_batch_category_direct');
        }
        if (Schema::hasTable('asset') && $this->foreignKeyExists('asset', 'fk_asset_category_direct')) {
            DB::statement('ALTER TABLE asset DROP FOREIGN KEY fk_asset_category_direct');
        }

        if (Schema::hasTable('asset_batch') && $this->indexExists('asset_batch', 'idx_asset_batch_category')) {
            DB::statement('ALTER TABLE asset_batch DROP INDEX idx_asset_batch_category');
        }
        if (Schema::hasTable('asset') && $this->indexExists('asset', 'idx_asset_category_id')) {
            DB::statement('ALTER TABLE asset DROP INDEX idx_asset_category_id');
        }

        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'category_id')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->dropColumn('category_id');
            });
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'category_id')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->dropColumn('category_id');
            });
        }
    }

    private function indexExists(string $table, string $index): bool
    {
        $row = DB::selectOne(
            'SELECT 1 FROM information_schema.statistics WHERE table_schema = database() AND table_name = ? AND index_name = ? LIMIT 1',
            [$table, $index]
        );

        return $row !== null;
    }

    private function foreignKeyExists(string $table, string $constraint): bool
    {
        $row = DB::selectOne(
            'SELECT 1 FROM information_schema.table_constraints WHERE table_schema = database() AND table_name = ? AND constraint_name = ? AND constraint_type = ? LIMIT 1',
            [$table, $constraint, 'FOREIGN KEY']
        );

        return $row !== null;
    }
};
