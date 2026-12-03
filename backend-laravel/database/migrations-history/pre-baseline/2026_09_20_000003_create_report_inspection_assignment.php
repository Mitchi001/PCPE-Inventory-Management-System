<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (!Schema::hasTable('report_inspection_assignment')) Schema::create('report_inspection_assignment', function (Blueprint $table) {
            $table->id(); $table->unsignedBigInteger('report_id')->index();
            $table->unsignedInteger('inspection_assignment_id')->unique();
        });
        if (Schema::hasTable('inspection_record') && !Schema::hasColumn('inspection_record', 'appraised_value')) Schema::table('inspection_record', fn (Blueprint $table) => $table->decimal('appraised_value', 15, 2)->nullable());
    }
    public function down(): void { Schema::dropIfExists('report_inspection_assignment'); }
};
