<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('inventory_rescan')) return;
        Schema::create('inventory_rescan', function (Blueprint $table) {
            $table->id('rescan_id');
            $table->integer('inventory_count_id');
            $table->integer('open_inventory_count_id')->nullable()->unique();
            $table->integer('submitted_by_user_id');
            $table->string('base_version', 64);
            $table->json('previous_observation');
            $table->json('corrected_observation');
            $table->text('reason');
            $table->string('status', 20);
            $table->integer('reviewed_by_user_id')->nullable();
            $table->text('review_remarks')->nullable();
            $table->dateTime('created_at');
            $table->dateTime('reviewed_at')->nullable();
            $table->index(['inventory_count_id', 'rescan_id']);
            $table->index(['status', 'rescan_id']);
            $table->foreign('inventory_count_id')->references('inventory_count_id')->on('inventory_count');
            $table->foreign('open_inventory_count_id')->references('inventory_count_id')->on('inventory_count');
            $table->foreign('submitted_by_user_id')->references('user_id')->on('user');
            $table->foreign('reviewed_by_user_id')->references('user_id')->on('user');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_rescan');
    }
};
