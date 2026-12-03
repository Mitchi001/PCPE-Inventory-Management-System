<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('inventory_physical_verification')) return;
        // Append-only decisions preserve the original confirmation and every explicit recheck.
        Schema::create('inventory_physical_verification', function (Blueprint $table) {
            $table->bigIncrements('verification_id');
            $table->integer('inventory_count_session_id');
            $table->integer('asset_id');
            $table->string('result', 20);
            $table->integer('observed_condition_rate_id')->nullable();
            $table->string('observed_location', 255)->nullable();
            $table->text('accountability_findings')->nullable();
            $table->text('remarks');
            $table->integer('recorded_by_user_id');
            $table->timestamp('recorded_at');
            $table->index(['inventory_count_session_id', 'asset_id', 'verification_id'], 'physical_verification_lookup');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_physical_verification');
    }
};
