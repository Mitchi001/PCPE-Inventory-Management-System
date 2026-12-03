<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('inspection_record') && !Schema::hasColumn('inspection_record', 'unserviceable_reason')) {
            Schema::table('inspection_record', fn (Blueprint $table) => $table->text('unserviceable_reason')->nullable());
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('inspection_record', 'unserviceable_reason')) {
            Schema::table('inspection_record', fn (Blueprint $table) => $table->dropColumn('unserviceable_reason'));
        }
    }
};
