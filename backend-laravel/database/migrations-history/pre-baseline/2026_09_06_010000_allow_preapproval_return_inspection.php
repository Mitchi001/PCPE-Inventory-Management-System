<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (!Schema::hasTable('asset_return')) return;
        Schema::table('asset_return', function (Blueprint $table) {
            $table->unsignedInteger('approved_by_user_id')->nullable()->change();
            $table->dateTime('approved_at')->nullable()->change();
        });
    }
    public function down(): void { /* Retain nullable approvals for in-progress inspection requests. */ }
};
