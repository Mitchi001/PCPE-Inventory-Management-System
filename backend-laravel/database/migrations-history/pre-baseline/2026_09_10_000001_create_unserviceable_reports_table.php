<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('unserviceable_reports')) return;
        Schema::create('unserviceable_reports', function (Blueprint $table) {
            $table->id();
            $table->string('report_number')->unique();
            $table->string('form_type', 20);
            $table->date('as_at');
            $table->unsignedBigInteger('created_by');
            $table->json('snapshot');
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('unserviceable_reports');
    }
};
