<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('inventory_count_session')) {
            if (Schema::hasColumn('inventory_count_session', 'inventory_year')) {
                DB::statement('ALTER TABLE inventory_count_session MODIFY inventory_year INT NULL');
            } else {
                DB::statement('ALTER TABLE inventory_count_session ADD COLUMN inventory_year INT NULL AFTER inventory_count_session_id');
            }
        }

        if (Schema::hasTable('user') && Schema::hasColumn('user', 'profile_image')) {
            DB::statement('ALTER TABLE user MODIFY profile_image TEXT NULL');
        }

        foreach ($this->tablesWithCreatedAtOnly() as $table) {
            DB::statement("ALTER TABLE `{$table}` ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at");
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('inventory_count_session') && Schema::hasColumn('inventory_count_session', 'inventory_year')) {
            DB::statement('ALTER TABLE inventory_count_session MODIFY inventory_year YEAR NULL');
        }

        if (Schema::hasTable('user') && Schema::hasColumn('user', 'profile_image')) {
            DB::statement("ALTER TABLE user MODIFY profile_image VARCHAR(255) DEFAULT 'default_profile.png'");
        }
    }

    private function tablesWithCreatedAtOnly(): array
    {
        $frameworkTables = [
            'cache',
            'cache_locks',
            'failed_jobs',
            'job_batches',
            'jobs',
            'migrations',
            'password_reset_tokens',
            'sessions',
        ];

        $placeholders = implode(',', array_fill(0, count($frameworkTables), '?'));
        $rows = DB::select(
            "
                SELECT c.table_name
                FROM information_schema.columns c
                WHERE c.table_schema = DATABASE()
                    AND c.column_name = 'created_at'
                    AND c.data_type IN ('datetime', 'timestamp')
                    AND c.table_name NOT IN ({$placeholders})
                    AND NOT EXISTS (
                        SELECT 1
                        FROM information_schema.columns u
                        WHERE u.table_schema = c.table_schema
                            AND u.table_name = c.table_name
                            AND u.column_name = 'updated_at'
                    )
                ORDER BY c.table_name
            ",
            $frameworkTables
        );

        return array_map(static fn ($row) => (string) $row->table_name, $rows);
    }
};
