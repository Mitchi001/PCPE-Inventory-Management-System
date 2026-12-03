<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('user_type')) {
            $query = DB::table('user_type')->where('role', 'Inspector');
            $hasDescription = Schema::hasColumn('user_type', 'description');

            if ($query->exists()) {
                if ($hasDescription) {
                    $query->update([
                        'description' => 'Authorized personnel who inspect and verify existing property and equipment.',
                    ]);
                }
            } else {
                $payload = ['role' => 'Inspector'];
                if ($hasDescription) {
                    $payload['description'] = 'Authorized personnel who inspect and verify existing property and equipment.';
                }

                DB::table('user_type')->insert($payload);
            }
        }

        if (!Schema::hasTable('inspection_assignment')) {
            Schema::create('inspection_assignment', function ($table) {
                $table->increments('inspection_assignment_id');
                $table->unsignedInteger('inventory_count_id')->nullable();
                $table->unsignedInteger('asset_id');
                $table->unsignedInteger('assigned_to_user_id');
                $table->unsignedInteger('assigned_by_user_id')->nullable();
                $table->dateTime('assigned_date')->useCurrent();
                $table->string('reason_for_inspection', 255)->nullable();
                $table->string('priority', 30)->default('Normal');
                $table->string('status', 30)->default('Assigned');
                $table->text('clarification_reason')->nullable();
                $table->unsignedInteger('clarification_requested_by_user_id')->nullable();
                $table->dateTime('clarification_requested_at')->nullable();
                $table->dateTime('started_at')->nullable();
                $table->dateTime('completed_at')->nullable();
                $table->dateTime('created_at')->useCurrent();
                $table->dateTime('updated_at')->useCurrent()->useCurrentOnUpdate();
                $table->index('inventory_count_id');
                $table->index('asset_id');
                $table->index('assigned_to_user_id');
                $table->index('status');
            });
        } else {
            Schema::table('inspection_assignment', function ($table) {
                if (!Schema::hasColumn('inspection_assignment', 'inventory_count_id')) {
                    $table->unsignedInteger('inventory_count_id')->nullable()->after('inspection_assignment_id');
                    $table->index('inventory_count_id');
                }
                if (!Schema::hasColumn('inspection_assignment', 'clarification_reason')) {
                    $table->text('clarification_reason')->nullable()->after('status');
                }
                if (!Schema::hasColumn('inspection_assignment', 'clarification_requested_by_user_id')) {
                    $table->unsignedInteger('clarification_requested_by_user_id')->nullable()->after('clarification_reason');
                }
                if (!Schema::hasColumn('inspection_assignment', 'clarification_requested_at')) {
                    $table->dateTime('clarification_requested_at')->nullable()->after('clarification_requested_by_user_id');
                }
            });
        }

        if (!Schema::hasTable('inspection_record')) {
            Schema::create('inspection_record', function ($table) {
                $table->increments('inspection_id');
                $table->unsignedInteger('asset_id');
                $table->unsignedInteger('inspector_user_id');
                $table->unsignedInteger('inspection_assignment_id')->nullable();
                $table->date('inspection_date');
                $table->string('observed_location', 255)->nullable();
                $table->unsignedInteger('observed_condition_rate_id')->nullable();
                $table->boolean('identity_verified')->default(false);
                $table->boolean('location_verified')->default(false);
                $table->boolean('condition_verified')->default(false);
                $table->text('findings');
                $table->text('remarks')->nullable();
                $table->string('inspection_status', 30)->default('Completed');
                $table->dateTime('created_at')->useCurrent();
                $table->dateTime('updated_at')->useCurrent()->useCurrentOnUpdate();
                $table->index('asset_id');
                $table->index('inspector_user_id');
                $table->index('inspection_assignment_id');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('inspection_record');
        Schema::dropIfExists('inspection_assignment');

        if (Schema::hasTable('user_type')) {
            DB::table('user_type')->where('role', 'Inspector')->delete();
        }
    }
};
