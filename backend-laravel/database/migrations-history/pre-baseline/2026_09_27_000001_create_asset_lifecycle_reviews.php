<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('asset_lifecycle_review')) return;
        Schema::create('asset_lifecycle_review', function (Blueprint $table) {
            $table->id('review_id');
            $table->unsignedInteger('asset_id');
            $table->unsignedInteger('reviewed_by');
            $table->string('reviewer_name');
            $table->uuid('submission_key')->unique();
            $table->string('outcome', 40);
            $table->text('findings');
            $table->text('remarks');
            $table->date('next_review_date');
            $table->string('risk_level', 40);
            $table->longText('assessment_json');
            $table->unsignedInteger('inspection_assignment_id')->nullable();
            $table->unsignedInteger('disposal_case_id')->nullable();
            $table->timestamp('created_at');
            $table->index(['asset_id', 'review_id']);
            $table->index(['reviewed_by', 'next_review_date']);
        });
    }

    public function down(): void { Schema::dropIfExists('asset_lifecycle_review'); }
};
