<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('issuance_form_snapshots')) return;
        Schema::create('issuance_form_snapshots', function (Blueprint $table) {
            $table->unsignedBigInteger('accountability_document_id')->primary();
            $table->json('payload');
            $table->timestamp('created_at');
        });
    }
    public function down(): void { Schema::dropIfExists('issuance_form_snapshots'); }
};
