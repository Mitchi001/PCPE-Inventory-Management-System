<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (!Schema::hasTable('asset_disposal_plan')) Schema::create('asset_disposal_plan', function (Blueprint $table) {
            $table->id();
            $table->string('source_type');
            $table->unsignedInteger('source_id');
            $table->unsignedInteger('asset_id');
            $table->string('method');
            $table->text('details')->nullable();
            $table->string('report_reference');
            $table->longText('report_snapshot');
            $table->unsignedInteger('recorded_by');
            $table->timestamps();
            $table->unique(['source_type', 'source_id']);
        });
        if (Schema::hasTable('disposal')) Schema::table('disposal', function (Blueprint $table) {
            if (!Schema::hasColumn('disposal', 'or_number')) $table->string('or_number', 100)->nullable();
            if (!Schema::hasColumn('disposal', 'method_details')) $table->text('method_details')->nullable();
            if (!Schema::hasColumn('disposal', 'sale_amount')) $table->decimal('sale_amount', 15, 2)->nullable();
        });
    }
    public function down(): void { Schema::dropIfExists('asset_disposal_plan'); }
};
