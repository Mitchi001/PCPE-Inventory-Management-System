<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Validate every row before any DDL or data changes. A retry after partial
        // DDL can use the already populated relational scope and retained dates.
        $plans = [];
        foreach (DB::table('inventory_count_session')->get() as $row) {
            $id = (int) $row->inventory_count_session_id;
            $meta = json_decode($row->scope_meta ?? '{}', true, 512, JSON_THROW_ON_ERROR);
            if (!is_array($meta)) throw new RuntimeException("Invalid scope metadata for session {$id}.");
            if (!in_array($row->scope_type, ['all', 'department', 'office'], true)) throw new RuntimeException("Unsupported scope for session {$id}.");
            foreach (['start_date' => 'started_at', 'end_date' => 'ended_at'] as $old => $new) {
                if (!empty($row->$old) && !empty($row->$new) && $row->$old !== $row->$new) throw new RuntimeException("Conflicting {$old}/{$new} on session {$id}.");
            }
            $departmentId = $row->scope_type === 'department' ? (int) ($row->scope_id ?? $row->department_id ?? 0) : null;
            if ($row->scope_type === 'department' && (!$departmentId || !DB::table('department')->where('department_id', $departmentId)->exists())) throw new RuntimeException("Invalid department on session {$id}.");
            if ($row->scope_type === 'department' && isset($meta['department_id']) && (int) $meta['department_id'] !== $departmentId) throw new RuntimeException("Conflicting department metadata on session {$id}.");
            if (!empty($row->department_id) && (int) $row->department_id !== $departmentId) throw new RuntimeException("Conflicting department reference on session {$id}.");
            $officeIds = [];
            if ($row->scope_type === 'office') {
                if (array_key_exists('office_ids', $meta)) {
                    if (!is_array($meta['office_ids'])) throw new RuntimeException("Invalid office list on session {$id}.");
                    $officeIds = $meta['office_ids'];
                } elseif (!empty($row->scope_id)) {
                    $officeIds = [$row->scope_id];
                } elseif (Schema::hasTable('inventory_session_office')) {
                    $officeIds = DB::table('inventory_session_office')->where('inventory_count_session_id', $id)->pluck('office_id')->all();
                }
                foreach ($officeIds as $officeId) {
                    if (!is_scalar($officeId) || !ctype_digit((string) $officeId) || (int) $officeId < 1) throw new RuntimeException("Invalid office ID on session {$id}.");
                }
                $officeIds = array_values(array_unique(array_map('intval', $officeIds)));
                sort($officeIds);
                if (!$officeIds || DB::table('office')->whereIn('office_id', $officeIds)->count() !== count($officeIds)) throw new RuntimeException("Missing office reference on session {$id}.");
                if (!empty($row->scope_id) && $officeIds !== [(int) $row->scope_id]) throw new RuntimeException("Conflicting office scope on session {$id}.");
            }
            $allowed = match ($row->scope_type) { 'department' => ['department_id', 'department_name'], 'office' => ['office_ids', 'offices'], default => [] };
            if (array_diff(array_keys($meta), $allowed)) throw new RuntimeException("Unrecognized scope metadata on session {$id}.");
            if ($row->scope_type === 'all' && !empty($row->scope_id)) throw new RuntimeException("Unexpected scope ID on main session {$id}.");
            $plans[] = [$row, $departmentId, $officeIds];
        }

        if (!Schema::hasColumn('inventory_count_session', 'department_id')) {
            Schema::table('inventory_count_session', function (Blueprint $table): void {
                $table->integer('department_id')->nullable()->after('scope_type');
                $table->foreign('department_id', 'fk_session_scope_department')->references('department_id')->on('department')->cascadeOnUpdate()->restrictOnDelete();
            });
        }
        if (!Schema::hasTable('inventory_session_office')) {
            Schema::create('inventory_session_office', function (Blueprint $table): void {
                $table->integer('inventory_count_session_id');
                $table->integer('office_id');
                $table->primary(['inventory_count_session_id', 'office_id']);
                $table->foreign('inventory_count_session_id', 'fk_session_office_session')->references('inventory_count_session_id')->on('inventory_count_session')->cascadeOnUpdate()->restrictOnDelete();
                $table->foreign('office_id', 'fk_session_office_office')->references('office_id')->on('office')->cascadeOnUpdate()->restrictOnDelete();
            });
        }
        DB::transaction(function () use ($plans): void {
            foreach ($plans as [$row, $departmentId, $officeIds]) {
                $values = ['department_id' => $departmentId];
                foreach (['start_date' => 'started_at', 'end_date' => 'ended_at'] as $old => $new) {
                    if (Schema::hasColumn('inventory_count_session', $new)) $values[$new] = $row->$new ?? $row->$old ?? null;
                }
                // Preserve the audit date even on MariaDB's auto-updating column.
                if (property_exists($row, 'updated_at')) $values['updated_at'] = $row->updated_at;
                DB::table('inventory_count_session')->where('inventory_count_session_id', $row->inventory_count_session_id)->update($values);
                $existing = DB::table('inventory_session_office')->where('inventory_count_session_id', $row->inventory_count_session_id)->orderBy('office_id')->pluck('office_id')->map(fn ($id) => (int) $id)->all();
                if ($existing && $existing !== $officeIds) throw new RuntimeException('Existing office links conflict with the source scope.');
                foreach ($officeIds as $officeId) DB::table('inventory_session_office')->updateOrInsert(['inventory_count_session_id' => $row->inventory_count_session_id, 'office_id' => $officeId]);
            }
        });
        $oldColumns = array_values(array_filter(['start_date', 'end_date', 'scope_id', 'scope_value', 'scope_meta'], fn ($column) => Schema::hasColumn('inventory_count_session', $column)));
        if ($oldColumns) Schema::table('inventory_count_session', fn (Blueprint $table) => $table->dropColumn($oldColumns));
    }

    public function down(): void
    {
        throw new RuntimeException('Forward-only session cleanup. Restore original scope labels, JSON and legacy date values from the pre-migration backup using a reviewed recovery procedure.');
    }
};
