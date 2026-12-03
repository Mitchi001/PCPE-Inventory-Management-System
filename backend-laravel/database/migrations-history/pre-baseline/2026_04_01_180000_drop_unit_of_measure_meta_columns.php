<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('unit_of_measure')) {
            Schema::table('unit_of_measure', function (Blueprint $table) {
                if (Schema::hasColumn('unit_of_measure', 'is_active')) {
                    $table->dropColumn('is_active');
                }

                if (Schema::hasColumn('unit_of_measure', 'sort_order')) {
                    $table->dropColumn('sort_order');
                }
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('unit_of_measure')) {
            Schema::table('unit_of_measure', function (Blueprint $table) {
                if (!Schema::hasColumn('unit_of_measure', 'is_active')) {
                    $table->boolean('is_active')->default(true)->after('unit_name');
                }

                if (!Schema::hasColumn('unit_of_measure', 'sort_order')) {
                    $table->unsignedInteger('sort_order')->default(0)->after('is_active');
                }
            });
        }
    }
};
