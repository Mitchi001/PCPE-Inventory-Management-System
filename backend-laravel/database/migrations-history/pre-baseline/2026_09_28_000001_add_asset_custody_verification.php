<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('asset') && !Schema::hasColumn('asset', 'location_assignment_type')) {
            Schema::table('asset', fn (Blueprint $table) => $table->string('location_assignment_type', 20)->nullable());
        }
        if (Schema::hasTable('inventory_physical_verification') && !Schema::hasColumn('inventory_physical_verification', 'custody_json')) {
            Schema::table('inventory_physical_verification', fn (Blueprint $table) => $table->text('custody_json')->nullable());
        }
        foreach (['asset_lifecycle_snapshot', 'replacement_rule_latest'] as $name) {
            if (Schema::hasTable($name) && !Schema::hasColumn($name, 'custody_json')) {
                Schema::table($name, fn (Blueprint $table) => $table->text('custody_json')->nullable());
            }
        }
    }

    public function down(): void
    {
        foreach (['inventory_physical_verification', 'asset_lifecycle_snapshot', 'replacement_rule_latest'] as $name) {
            if (Schema::hasTable($name) && Schema::hasColumn($name, 'custody_json')) Schema::table($name, fn (Blueprint $table) => $table->dropColumn('custody_json'));
        }
        if (Schema::hasColumn('asset', 'location_assignment_type')) Schema::table('asset', fn (Blueprint $table) => $table->dropColumn('location_assignment_type'));
    }
};
