<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('replacement_rule_latest', function (Blueprint $table): void {
            $table->dropColumn(['downtime_score', 'downtime_hours_12m']);
        });
    }

    public function down(): void
    {
        throw new RuntimeException('Forward-only cleanup: restore historical downtime values from the pre-cleanup backup using a reviewed recovery procedure.');
    }
};
