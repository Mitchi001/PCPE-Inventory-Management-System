<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'category_id') && Schema::hasTable('asset_classification')) {
            DB::statement("
                UPDATE asset a
                LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                SET a.category_id = COALESCE(a.category_id, ac.category_id)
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

        if (Schema::hasTable('category') && !Schema::hasColumn('category', 'standard_useful_life_years')) {
            Schema::table('category', function (Blueprint $table) {
                $table->integer('standard_useful_life_years')->nullable()->after('category_code');
            });
        }

        if (Schema::hasTable('category')) {
            if (Schema::hasTable('asset_classification') && Schema::hasTable('standard_useful_life')) {
                DB::statement("
                    UPDATE category c
                    LEFT JOIN (
                        SELECT ac.category_id,
                               CASE
                                   WHEN COUNT(DISTINCT sul.life_span) = 1 THEN MAX(sul.life_span)
                                   ELSE NULL
                               END AS resolved_life
                        FROM asset_classification ac
                        LEFT JOIN standard_useful_life sul ON ac.standard_useful_life_id = sul.standard_useful_life_id
                        WHERE sul.life_span IS NOT NULL
                        GROUP BY ac.category_id
                    ) lu ON c.category_id = lu.category_id
                    SET c.standard_useful_life_years = COALESCE(c.standard_useful_life_years, lu.resolved_life)
                ");
            }

            if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'category_id') && Schema::hasColumn('asset', 'actual_useful_life')) {
                DB::statement("
                    UPDATE category c
                    LEFT JOIN (
                        SELECT category_id,
                               CASE
                                   WHEN COUNT(DISTINCT actual_useful_life) = 1 THEN MAX(actual_useful_life)
                                   ELSE NULL
                               END AS resolved_life
                        FROM asset
                        WHERE category_id IS NOT NULL
                          AND actual_useful_life IS NOT NULL
                        GROUP BY category_id
                    ) au ON c.category_id = au.category_id
                    SET c.standard_useful_life_years = COALESCE(c.standard_useful_life_years, au.resolved_life)
                ");
            }
        }

        $this->dropForeignKeyIfExists('asset', 'fk_asset_category_direct');
        $this->dropForeignKeyIfExists('asset_batch', 'fk_asset_batch_category_direct');
        $this->dropForeignKeyIfExists('asset', 'asset_ibfk_5');
        $this->dropForeignKeyIfExists('asset_batch', 'fk_asset_batch_classification');

        if (Schema::hasTable('category') && !Schema::hasTable('classification')) {
            DB::statement('RENAME TABLE category TO classification');
        }

        if (Schema::hasTable('classification') && Schema::hasColumn('classification', 'category_id')) {
            DB::statement('ALTER TABLE classification CHANGE category_id classification_id INT(11) NOT NULL AUTO_INCREMENT');
        }
        if (Schema::hasTable('classification') && Schema::hasColumn('classification', 'category_name')) {
            DB::statement('ALTER TABLE classification CHANGE category_name classification_name VARCHAR(100) NULL');
        }
        if (Schema::hasTable('classification') && Schema::hasColumn('classification', 'category_code')) {
            DB::statement('ALTER TABLE classification CHANGE category_code classification_code VARCHAR(50) NULL');
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'category_id')) {
            DB::statement('ALTER TABLE asset CHANGE category_id classification_id INT(11) NULL');
        }
        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'category_id')) {
            DB::statement('ALTER TABLE asset_batch CHANGE category_id classification_id INT(11) NULL');
        }

        $this->dropIndexIfExists('asset', 'idx_asset_category_id');
        $this->dropIndexIfExists('asset_batch', 'idx_asset_batch_category');

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'classification_id') && !$this->indexExists('asset', 'idx_asset_classification_id')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->index('classification_id', 'idx_asset_classification_id');
            });
        }
        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'classification_id') && !$this->indexExists('asset_batch', 'idx_asset_batch_classification_id_direct')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->index('classification_id', 'idx_asset_batch_classification_id_direct');
            });
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'classification_id') && Schema::hasTable('classification') && !$this->foreignKeyExists('asset', 'fk_asset_classification_direct')) {
            DB::statement("
                ALTER TABLE asset
                ADD CONSTRAINT fk_asset_classification_direct
                FOREIGN KEY (classification_id) REFERENCES classification(classification_id)
                ON DELETE SET NULL ON UPDATE CASCADE
            ");
        }

        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'classification_id') && Schema::hasTable('classification') && !$this->foreignKeyExists('asset_batch', 'fk_asset_batch_classification_direct')) {
            DB::statement("
                ALTER TABLE asset_batch
                ADD CONSTRAINT fk_asset_batch_classification_direct
                FOREIGN KEY (classification_id) REFERENCES classification(classification_id)
                ON DELETE SET NULL ON UPDATE CASCADE
            ");
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'asset_classification_id')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->dropColumn('asset_classification_id');
            });
        }
        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'asset_classification_id')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->dropColumn('asset_classification_id');
            });
        }

        if (Schema::hasTable('asset_classification')) {
            Schema::drop('asset_classification');
        }
        if (Schema::hasTable('standard_useful_life')) {
            Schema::drop('standard_useful_life');
        }
    }

    public function down(): void
    {
        // Irreversible cleanup migration.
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

    private function dropForeignKeyIfExists(string $table, string $constraint): void
    {
        if ($this->foreignKeyExists($table, $constraint)) {
            DB::statement("ALTER TABLE {$table} DROP FOREIGN KEY {$constraint}");
        }
    }

    private function dropIndexIfExists(string $table, string $index): void
    {
        if ($this->indexExists($table, $index)) {
            DB::statement("ALTER TABLE {$table} DROP INDEX {$index}");
        }
    }
};
