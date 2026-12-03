<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('asset_transfer_logs', function (Blueprint $table): void {
            // Historical recording/edit times are unknown, so existing rows stay null.
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::table('asset_transfer_logs', function (Blueprint $table): void {
            $table->dropTimestamps();
        });
    }
};
