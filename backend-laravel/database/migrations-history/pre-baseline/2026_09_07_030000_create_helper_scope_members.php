<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
return new class extends Migration {
    public function up(): void {
        if (Schema::hasTable('inventory_helper_scope_member')) return;
        Schema::create('inventory_helper_scope_member', function (Blueprint $table) {
            $table->unsignedInteger('inventory_session_helper_id')->primary();
            $table->unsignedBigInteger('invitation_id')->index();
        });
        foreach (DB::table('inventory_helper_invitation')->whereNotNull('inventory_session_helper_id')->get() as $row) {
            DB::table('inventory_helper_scope_member')->insertOrIgnore(['inventory_session_helper_id' => $row->inventory_session_helper_id, 'invitation_id' => $row->id]);
        }
    }
    public function down(): void { Schema::dropIfExists('inventory_helper_scope_member'); }
};
