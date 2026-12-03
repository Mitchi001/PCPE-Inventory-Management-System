<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  if (Schema::hasTable('inventory_helper_session_scope')) return;
  Schema::create('inventory_helper_session_scope', function (Blueprint $table) {
   $table->unsignedBigInteger('invitation_id')->primary();
   $table->unsignedInteger('scope_session_id')->index();
   $table->text('encrypted_qr');
  });
 }
 public function down(): void { Schema::dropIfExists('inventory_helper_session_scope'); }
};
