<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('asset_lifecycle_snapshot') || Schema::hasTable('replacement_rule_latest')) return;
        Schema::create('asset_lifecycle_snapshot', function (Blueprint $table) {
            $table->unsignedInteger('asset_id')->primary();
            $table->string('property_number', 100)->nullable();
            $table->string('asset_name')->nullable();
            foreach (['useful_life_years', 'age_years', 'life_percent', 'risk_score', 'age_score', 'condition_score', 'maintenance_score', 'maintenance_count_12m', 'repeated_fault_count_12m'] as $name) $table->integer($name)->default(0);
            $table->decimal('repair_cost_12m', 12, 2)->default(0);
            $table->date('last_physical_count_date')->nullable();
            foreach (['missing_in_physical_count', 'location_mismatch_flag', 'condition_mismatch_flag', 'status_inconsistent_flag', 'maintenance_overdue_flag'] as $name) $table->boolean($name)->default(false);
            $table->text('triggered_rules_json')->nullable();
            $table->text('alert_tags_json')->nullable();
            $table->integer('condition_rate_id')->nullable();
            $table->integer('status_id')->nullable();
            $table->string('risk_level', 40)->index();
            $table->string('recommendation')->nullable();
            $table->integer('predicted_replacement_year')->nullable();
            $table->dateTime('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        // Preserve assessments: this migration may have reused a pre-existing table.
    }
};
