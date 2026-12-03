<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('unserviceable_asset_flag', function (Blueprint $table) {
            $table->increments('flag_id');
            $table->unsignedInteger('parent_flag_id')->nullable();
            $table->integer('asset_id');
            $table->integer('active_asset_id')->nullable()->unique();
            $table->integer('inventory_count_session_id');
            $table->integer('flagged_by_user_id');
            $table->string('source_type', 60)->default('clerk_flag');
            $table->integer('source_id')->nullable();
            $table->string('observed_location', 255);
            $table->text('reason');
            $table->string('status', 40)->default('reported');
            $table->integer('inspection_assignment_id')->nullable();
            $table->integer('disposal_case_id')->nullable();
            $table->integer('reviewed_by_user_id')->nullable();
            $table->text('outcome')->nullable();
            $table->timestamps();
            $table->index(['inventory_count_session_id', 'status'], 'unserviceable_flag_inventory_status');
            $table->foreign('asset_id')->references('asset_id')->on('asset');
            $table->foreign('parent_flag_id')->references('flag_id')->on('unserviceable_asset_flag');
            $table->foreign('inventory_count_session_id')->references('inventory_count_session_id')->on('inventory_count_session');
            $table->foreign('flagged_by_user_id')->references('user_id')->on('user');
            $table->foreign('inspection_assignment_id')->references('inspection_assignment_id')->on('inspection_assignment');
            $table->foreign('disposal_case_id')->references('disposal_case_id')->on('disposal_case');
            $table->foreign('reviewed_by_user_id')->references('user_id')->on('user');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('unserviceable_asset_flag');
    }
};
