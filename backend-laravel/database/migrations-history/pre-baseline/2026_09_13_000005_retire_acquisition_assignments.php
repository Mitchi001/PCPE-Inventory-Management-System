<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('inspection_assignment') || !Schema::hasColumn('asset', 'registration_inspection_assignment_id')) return;
        DB::table('inspection_assignment')->whereIn('inspection_assignment_id', DB::table('asset')->whereNotNull('registration_inspection_assignment_id')->select('registration_inspection_assignment_id'))
            ->whereNotIn('status', ['Completed', 'Cancelled'])->update(['status' => 'Cancelled', 'updated_at' => now()]);
    }
    public function down(): void {}
};
