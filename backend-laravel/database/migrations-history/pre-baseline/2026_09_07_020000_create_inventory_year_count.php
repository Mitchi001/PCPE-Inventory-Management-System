<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (Schema::hasTable('inventory_year_count')) return;
        Schema::create('inventory_year_count', function (Blueprint $table) {
            $table->unsignedInteger('inventory_year')->primary();
            $table->unsignedInteger('inventory_count_session_id')->nullable()->unique();
        });
    }
    public function down(): void { Schema::dropIfExists('inventory_year_count'); }
};
