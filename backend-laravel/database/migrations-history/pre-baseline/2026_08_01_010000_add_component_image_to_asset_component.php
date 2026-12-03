<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('asset_component') && !Schema::hasColumn('asset_component', 'component_image')) {
            Schema::table('asset_component', function (Blueprint $table) {
                $table->string('component_image', 255)->nullable()->after('serial_number');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('asset_component') && Schema::hasColumn('asset_component', 'component_image')) {
            Schema::table('asset_component', function (Blueprint $table) {
                $table->dropColumn('component_image');
            });
        }
    }
};
