<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // Some legacy installations apply targeted migrations before repairing their registry.
        if (Schema::hasTable('asset_transfer_request')) return;
        Schema::create('asset_transfer_request', function (Blueprint $table) {
            $table->id('transfer_request_id');
            $table->integer('asset_id')->index();
            $table->integer('requested_by')->index();
            $table->integer('current_issuance_id');
            $table->integer('proposed_recipient_id')->index();
            $table->text('reason');
            $table->string('status', 20)->default('pending')->index();
            // Cleared on closure; unique nullable key also protects concurrent submissions.
            $table->integer('open_asset_id')->nullable()->unique();
            $table->integer('reviewed_by')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_remarks')->nullable();
            $table->integer('completed_transfer_id')->nullable()->unique();
            $table->integer('completed_document_id')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->integer('legacy_maintenance_log_id')->nullable()->unique();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('asset_transfer_request');
    }
};
