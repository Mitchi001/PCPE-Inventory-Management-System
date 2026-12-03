<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!$this->tableExists('user_type') || !$this->tableExists('user')) {
            return;
        }

        $inspectorRoleId = (int) DB::table('user_type')->where('role', 'Inspector')->value('user_type_id');
        $custodianRoleId = (int) DB::table('user_type')->where('role', 'Property Custodian')->value('user_type_id');

        if ($inspectorRoleId <= 0) {
            return;
        }

        if ($custodianRoleId > 0) {
            DB::table('user')
                ->where('user_type_id', $inspectorRoleId)
                ->update([
                    'user_type_id' => $custodianRoleId,
                    'position' => DB::raw("CASE WHEN TRIM(COALESCE(position, '')) = 'Inspector' THEN 'Property Custodian' ELSE position END"),
                ]);
        }

        if ($this->tableExists('inventory_count_session') && Schema::hasColumn('inventory_count_session', 'assigned_inspector_user_id')) {
            DB::table('inventory_count_session')->update([
                'assigned_inspector_user_id' => null,
            ]);
        }

        DB::table('user_type')->where('user_type_id', $inspectorRoleId)->delete();
    }

    public function down(): void
    {
        if (!$this->tableExists('user_type')) {
            return;
        }

        DB::table('user_type')->updateOrInsert(
            ['user_type_id' => 5],
            ['role' => 'Inspector']
        );
    }

    private function tableExists(string $tableName): bool
    {
        $row = DB::selectOne(
            'SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1',
            [$tableName]
        );

        return $row !== null;
    }
};
