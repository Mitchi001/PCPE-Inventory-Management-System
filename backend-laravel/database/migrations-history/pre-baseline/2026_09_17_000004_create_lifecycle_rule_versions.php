<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('lifecycle_rule_version')) {
            Schema::create('lifecycle_rule_version', function (Blueprint $table) {
                $table->id('version');
                $table->text('parameters_json');
                $table->integer('created_by')->nullable();
                $table->text('reason');
                $table->timestamp('created_at');
            });
            DB::table('lifecycle_rule_version')->insert([
                'parameters_json' => json_encode(['warning_threshold_percent' => 80, 'frequent_repair_threshold' => 3, 'repair_window_months' => 12]),
                'reason' => 'Initial version preserving existing assessment rules.', 'created_at' => now(),
            ]);
        }
        foreach (['asset_lifecycle_snapshot', 'replacement_rule_latest'] as $name) {
            if (!Schema::hasTable($name)) continue;
            foreach (['lifecycle_rule_version' => 0, 'warning_threshold_percent' => 80, 'frequent_repair_threshold' => 3, 'repair_window_months' => 12, 'repair_count_window' => 0, 'repeated_fault_count_window' => 0] as $column => $default) {
                if (!Schema::hasColumn($name, $column)) Schema::table($name, fn (Blueprint $table) => $table->integer($column)->default($default));
            }
            if (!Schema::hasColumn($name, 'repair_cost_window')) Schema::table($name, fn (Blueprint $table) => $table->decimal('repair_cost_window', 12, 2)->default(0));
        }
    }

    public function down(): void
    {
        // Keep version attribution and history; rollback must not silently change approved rules.
    }
};
