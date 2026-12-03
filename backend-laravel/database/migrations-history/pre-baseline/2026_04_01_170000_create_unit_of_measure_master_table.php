<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('unit_of_measure')) {
            Schema::create('unit_of_measure', function (Blueprint $table) {
                $table->increments('unit_of_measure_id');
                $table->string('unit_name', 50)->unique();
                $table->boolean('is_active')->default(true);
                $table->unsignedInteger('sort_order')->default(0);
            });
        }

        $defaultUnits = [
            ['unit_name' => 'unit', 'sort_order' => 10],
            ['unit_name' => 'set', 'sort_order' => 20],
            ['unit_name' => 'piece', 'sort_order' => 30],
            ['unit_name' => 'box', 'sort_order' => 40],
            ['unit_name' => 'pack', 'sort_order' => 50],
            ['unit_name' => 'ream', 'sort_order' => 60],
            ['unit_name' => 'pair', 'sort_order' => 70],
            ['unit_name' => 'lot', 'sort_order' => 80],
        ];

        foreach ($defaultUnits as $unit) {
            $exists = DB::table('unit_of_measure')
                ->whereRaw('LOWER(unit_name) = ?', [mb_strtolower($unit['unit_name'])])
                ->exists();

            if (!$exists) {
                DB::table('unit_of_measure')->insert([
                    'unit_name' => $unit['unit_name'],
                    'is_active' => 1,
                    'sort_order' => $unit['sort_order'],
                ]);
            }
        }

        $this->seedExistingUnitNames('asset');
        $this->seedExistingUnitNames('asset_batch');

        if (Schema::hasTable('asset') && !Schema::hasColumn('asset', 'unit_of_measure_id')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->unsignedInteger('unit_of_measure_id')->nullable()->after('unit_of_measure');
                $table->index('unit_of_measure_id', 'idx_asset_unit_of_measure');
            });
        }

        if (Schema::hasTable('asset_batch') && !Schema::hasColumn('asset_batch', 'unit_of_measure_id')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->unsignedInteger('unit_of_measure_id')->nullable()->after('unit_of_measure');
                $table->index('unit_of_measure_id', 'idx_asset_batch_unit_of_measure');
            });
        }

        $defaultUnitId = (int) (
            DB::table('unit_of_measure')
                ->whereRaw('LOWER(unit_name) = ?', ['unit'])
                ->value('unit_of_measure_id')
        );

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'unit_of_measure') && Schema::hasColumn('asset', 'unit_of_measure_id')) {
            DB::statement("
                UPDATE asset a
                LEFT JOIN unit_of_measure u
                    ON LOWER(TRIM(u.unit_name)) COLLATE utf8mb4_general_ci = LOWER(TRIM(COALESCE(NULLIF(a.unit_of_measure, ''), 'unit')))
                SET a.unit_of_measure_id = COALESCE(u.unit_of_measure_id, NULLIF(a.unit_of_measure_id, 0), {$defaultUnitId}),
                    a.unit_of_measure = COALESCE(u.unit_name, NULLIF(TRIM(a.unit_of_measure), ''), 'unit')
            ");
        }

        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'unit_of_measure') && Schema::hasColumn('asset_batch', 'unit_of_measure_id')) {
            DB::statement("
                UPDATE asset_batch ab
                LEFT JOIN unit_of_measure u
                    ON LOWER(TRIM(u.unit_name)) COLLATE utf8mb4_general_ci = LOWER(TRIM(COALESCE(NULLIF(ab.unit_of_measure, ''), 'unit')))
                SET ab.unit_of_measure_id = COALESCE(u.unit_of_measure_id, NULLIF(ab.unit_of_measure_id, 0), {$defaultUnitId}),
                    ab.unit_of_measure = COALESCE(u.unit_name, NULLIF(TRIM(ab.unit_of_measure), ''), 'unit')
            ");
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'unit_of_measure_id')) {
            Schema::table('asset_batch', function (Blueprint $table) {
                $table->dropIndex('idx_asset_batch_unit_of_measure');
                $table->dropColumn('unit_of_measure_id');
            });
        }

        if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'unit_of_measure_id')) {
            Schema::table('asset', function (Blueprint $table) {
                $table->dropIndex('idx_asset_unit_of_measure');
                $table->dropColumn('unit_of_measure_id');
            });
        }

        Schema::dropIfExists('unit_of_measure');
    }

    private function seedExistingUnitNames(string $tableName): void
    {
        if (!Schema::hasTable($tableName) || !Schema::hasColumn($tableName, 'unit_of_measure')) {
            return;
        }

        $unitNames = DB::table($tableName)
            ->select('unit_of_measure')
            ->whereNotNull('unit_of_measure')
            ->pluck('unit_of_measure')
            ->map(static fn ($value) => trim((string) $value))
            ->filter(static fn ($value) => $value !== '')
            ->unique(static fn ($value) => mb_strtolower($value))
            ->values();

        foreach ($unitNames as $unitName) {
            $exists = DB::table('unit_of_measure')
                ->whereRaw('LOWER(unit_name) = ?', [mb_strtolower($unitName)])
                ->exists();

            if (!$exists) {
                DB::table('unit_of_measure')->insert([
                    'unit_name' => $unitName,
                    'is_active' => 1,
                    'sort_order' => 100,
                ]);
            }
        }
    }
};
