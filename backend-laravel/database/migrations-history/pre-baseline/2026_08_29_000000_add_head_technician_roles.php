<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('user_type')) {
            return;
        }

        $hasDescription = Schema::hasColumn('user_type', 'description');
        foreach ($this->roles() as $role => $description) {
            $payload = ['role' => $role];
            if ($hasDescription) {
                $payload['description'] = $description;
            }

            DB::table('user_type')->updateOrInsert(['role' => $role], $payload);
        }
    }

    public function down(): void
    {
        if (!Schema::hasTable('user_type')) {
            return;
        }

        DB::table('user_type')
            ->whereIn('role', array_keys($this->roles()))
            ->delete();
    }

    private function roles(): array
    {
        return [
            'Head Technician - IT' => 'Supervises IT equipment maintenance requests and IT technician assignments.',
            'Head Technician - Non-IT' => 'Supervises non-IT equipment maintenance requests and non-IT technician assignments.',
        ];
    }
};
