<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('asset_component')) {
            Schema::create('asset_component', function (Blueprint $table) {
                $table->id('asset_component_id');
                $table->unsignedInteger('asset_id');
                $table->string('component_name', 150);
                $table->text('description')->nullable();
                $table->string('serial_number', 150)->nullable();
                $table->unsignedInteger('quantity')->default(1);
                $table->timestamps();

                $table->index('asset_id', 'idx_asset_component_asset');
                $table->foreign('asset_id', 'fk_asset_component_asset')
                    ->references('asset_id')
                    ->on('asset')
                    ->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('asset_component');
    }
};
