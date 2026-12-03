<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        foreach (['scheduled_start_date', 'scheduled_end_date'] as $column) {
            if (!Schema::hasColumn('inventory_count_session', $column)) {
                Schema::table('inventory_count_session', fn (Blueprint $table) => $table->date($column)->nullable());
            }
        }
        if (!Schema::hasColumn('inventory_count_session', 'parent_inventory_session_id')) {
            Schema::table('inventory_count_session', fn (Blueprint $table) => $table->unsignedBigInteger('parent_inventory_session_id')->nullable()->index());
        }
    }

    public function down(): void
    {
        Schema::table('inventory_count_session', fn (Blueprint $table) => $table->dropColumn(['scheduled_start_date', 'scheduled_end_date', 'parent_inventory_session_id']));
    }
};
