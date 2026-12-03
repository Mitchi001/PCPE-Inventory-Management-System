<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (Schema::hasTable('condition_rate')) {
            DB::table('condition_rate')->where('condition_rate_id', 5)->update(['condition_label' => 'Unserviceable']);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('condition_rate')) {
            DB::table('condition_rate')->where('condition_rate_id', 5)->where('condition_label', 'Unserviceable')->update(['condition_label' => 'Needs Replacement']);
        }
    }
};
