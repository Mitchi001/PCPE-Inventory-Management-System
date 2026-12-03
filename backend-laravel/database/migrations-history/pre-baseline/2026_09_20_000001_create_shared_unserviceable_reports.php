<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('shared_unserviceable_reports')) {
            Schema::create('shared_unserviceable_reports', function (Blueprint $table) {
                $table->id();
                $table->string('report_number')->unique();
                $table->unsignedInteger('created_by');
                $table->string('status')->default('draft');
                $table->unsignedInteger('version')->default(1);
                $table->longText('snapshot');
                $table->timestamps();
            });
        }
        if (!Schema::hasTable('shared_unserviceable_report_versions')) {
            Schema::create('shared_unserviceable_report_versions', function (Blueprint $table) {
                $table->id();
                $table->unsignedBigInteger('report_id');
                $table->unsignedInteger('version');
                $table->unsignedInteger('actor_id');
                $table->string('action');
                $table->longText('snapshot');
                $table->timestamp('created_at');
                $table->unique(['report_id', 'version']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('shared_unserviceable_report_versions');
        Schema::dropIfExists('shared_unserviceable_reports');
    }
};
