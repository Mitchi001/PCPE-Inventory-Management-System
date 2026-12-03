<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('inventory_helper_invitation')) return;
        Schema::create('inventory_helper_invitation', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('inventory_count_session_id')->index();
            $table->unsignedInteger('office_id');
            $table->string('helper_name', 120);
            $table->string('token_hash', 64)->unique();
            $table->unsignedInteger('created_by_user_id');
            $table->unsignedInteger('inventory_session_helper_id')->nullable()->unique();
            $table->timestamp('expires_at');
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
        });
    }
    public function down(): void { Schema::dropIfExists('inventory_helper_invitation'); }
};
