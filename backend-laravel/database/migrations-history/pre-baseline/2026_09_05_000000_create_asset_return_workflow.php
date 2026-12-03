<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('asset_return')) return;
        Schema::create('asset_return', function (Blueprint $table) {
            $table->increments('asset_return_id');
            $table->unsignedInteger('maintenance_log_id')->unique();
            $table->unsignedInteger('asset_id')->index();
            $table->unsignedInteger('issuance_id');
            $table->unsignedInteger('accountability_document_id')->nullable();
            $table->string('status', 40)->default('approved')->index();
            $table->unsignedInteger('approved_by_user_id');
            $table->dateTime('approved_at');
            $table->unsignedInteger('received_by_user_id')->nullable();
            $table->dateTime('received_at')->nullable();
            $table->string('received_location')->nullable();
            $table->text('receipt_notes')->nullable();
            $table->unsignedInteger('inspection_assignment_id')->nullable()->unique();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('asset_return');
    }
};
