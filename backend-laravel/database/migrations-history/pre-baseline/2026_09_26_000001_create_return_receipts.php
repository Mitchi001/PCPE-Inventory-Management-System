<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('return_receipt_sequences')) Schema::create('return_receipt_sequences', function (Blueprint $table) {
            $table->unsignedInteger('year')->primary();
            $table->unsignedInteger('last_number')->default(0);
        });
        if (!Schema::hasTable('return_receipts')) Schema::create('return_receipts', function (Blueprint $table) {
            $table->bigIncrements('id');
            $table->unsignedInteger('asset_return_id')->unique();
            $table->unsignedInteger('maintenance_log_id')->unique();
            $table->string('receipt_number', 40)->unique();
            $table->string('ics_number')->index();
            $table->string('end_user')->index();
            $table->string('property_number')->nullable();
            $table->date('receipt_date')->index();
            $table->longText('payload');
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('return_receipts');
        Schema::dropIfExists('return_receipt_sequences');
    }
};
