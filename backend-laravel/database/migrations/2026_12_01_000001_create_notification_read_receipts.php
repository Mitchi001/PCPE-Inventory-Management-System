<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_read_receipt', function (Blueprint $table) {
            $table->integer('user_id');
            $table->string('notification_key', 191);
            $table->timestamp('read_at');
            $table->primary(['user_id', 'notification_key'], 'notification_read_receipt_primary');
            $table->foreign('user_id')->references('user_id')->on('user')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_read_receipt');
    }
};
