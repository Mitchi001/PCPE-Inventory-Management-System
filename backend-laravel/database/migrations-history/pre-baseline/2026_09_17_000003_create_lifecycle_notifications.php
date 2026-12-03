<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('lifecycle_notification')) return;
        Schema::create('lifecycle_notification', function (Blueprint $table) {
            $table->id('lifecycle_notification_id');
            $table->integer('asset_id');
            $table->integer('user_id');
            $table->string('fingerprint', 64);
            $table->unsignedInteger('revision')->default(1);
            $table->boolean('active')->default(true);
            $table->string('risk_level', 40);
            $table->string('title');
            $table->text('message');
            $table->text('rules_json');
            $table->timestamps();
            $table->unique(['asset_id', 'user_id']);
            $table->index(['user_id', 'active']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lifecycle_notification');
    }
};
