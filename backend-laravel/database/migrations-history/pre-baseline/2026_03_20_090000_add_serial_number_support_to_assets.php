<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('asset', function (Blueprint $table) {
            if (!Schema::hasColumn('asset', 'serial_number')) {
                $table->string('serial_number', 150)->nullable()->after('invoice_number');
                $table->unique('serial_number', 'uq_asset_serial_number');
            }
        });

        Schema::table('asset_batch', function (Blueprint $table) {
            if (!Schema::hasColumn('asset_batch', 'has_serial_number')) {
                $table->boolean('has_serial_number')->default(false)->after('fund_source');
            }
        });
    }

    public function down(): void
    {
        Schema::table('asset', function (Blueprint $table) {
            if (Schema::hasColumn('asset', 'serial_number')) {
                $table->dropUnique('uq_asset_serial_number');
                $table->dropColumn('serial_number');
            }
        });

        Schema::table('asset_batch', function (Blueprint $table) {
            if (Schema::hasColumn('asset_batch', 'has_serial_number')) {
                $table->dropColumn('has_serial_number');
            }
        });
    }
};
