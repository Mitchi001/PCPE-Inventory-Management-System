<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('user') && !Schema::hasColumn('user', 'technician_specialization')) {
            Schema::table('user', function (Blueprint $table) {
                $table->string('technician_specialization', 20)->nullable()->after('position');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('user') && Schema::hasColumn('user', 'technician_specialization')) {
            Schema::table('user', function (Blueprint $table) {
                $table->dropColumn('technician_specialization');
            });
        }
    }
};
