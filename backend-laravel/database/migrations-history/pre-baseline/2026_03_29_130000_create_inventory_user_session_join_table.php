<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('inventory_user_session_join')) {
            return;
        }

        Schema::create('inventory_user_session_join', function (Blueprint $table) {
            $table->unsignedInteger('user_id')->primary();
            $table->unsignedInteger('inventory_count_session_id');
            $table->timestamps();

            $table->index('inventory_count_session_id', 'idx_inventory_user_session_join_session');
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('inventory_user_session_join')) {
            return;
        }

        Schema::drop('inventory_user_session_join');
    }
};
