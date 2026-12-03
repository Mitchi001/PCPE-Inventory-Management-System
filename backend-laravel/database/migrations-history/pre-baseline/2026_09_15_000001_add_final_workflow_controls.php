<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('inventory_count_session', function (Blueprint $table) {
            if (!Schema::hasColumn('inventory_count_session', 'revision_number')) $table->unsignedInteger('revision_number')->default(1);
            if (!Schema::hasColumn('inventory_count_session', 'reopened_at')) $table->timestamp('reopened_at')->nullable();
        });
        Schema::table('audit_trail', function (Blueprint $table) {
            if (!Schema::hasColumn('audit_trail', 'details')) $table->longText('details')->nullable();
        });
        Schema::table('asset_maintenance_log', function (Blueprint $table) {
            if (!Schema::hasColumn('asset_maintenance_log', 'resulting_condition_rate_id')) $table->integer('resulting_condition_rate_id')->nullable();
            if (!Schema::hasColumn('asset_maintenance_log', 'completed_by_user_id')) $table->integer('completed_by_user_id')->nullable();
            if (!Schema::hasColumn('asset_maintenance_log', 'completed_at')) $table->timestamp('completed_at')->nullable();
        });
        if (!Schema::hasTable('inventory_report_snapshots')) Schema::create('inventory_report_snapshots', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->integer('inventory_count_session_id')->index();
            $table->unsignedInteger('revision_number');
            $table->string('report_type', 40);
            $table->integer('created_by_user_id');
            $table->timestamp('created_at');
            $table->longText('payload');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_report_snapshots');
        Schema::table('asset_maintenance_log', fn (Blueprint $table) => $table->dropColumn(['resulting_condition_rate_id', 'completed_by_user_id', 'completed_at']));
        Schema::table('audit_trail', fn (Blueprint $table) => $table->dropColumn('details'));
        Schema::table('inventory_count_session', fn (Blueprint $table) => $table->dropColumn(['revision_number', 'reopened_at']));
    }
};
