<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const OLD_TABLE = 'replacement_rule_latest';
    private const NEW_TABLE = 'asset_lifecycle_snapshot';

    public function up(): void
    {
        if (Schema::hasTable(self::OLD_TABLE) && !Schema::hasTable(self::NEW_TABLE)) {
            Schema::rename(self::OLD_TABLE, self::NEW_TABLE);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable(self::NEW_TABLE) && !Schema::hasTable(self::OLD_TABLE)) {
            Schema::rename(self::NEW_TABLE, self::OLD_TABLE);
        }
    }
};
