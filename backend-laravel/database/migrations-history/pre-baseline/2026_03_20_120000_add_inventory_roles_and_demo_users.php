<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!$this->tableExists('user_type') || !$this->tableExists('user')) {
            return;
        }

        $this->upsertRole(4, 'Clerk Inventory');

        $this->createDemoUserIfMissing(
            'clerk_inventory',
            [
                'password' => 'password123',
                'first_name' => 'Carla',
                'middle_name' => '',
                'last_name' => 'Inventory',
                'position' => 'Clerk Inventory',
                'contact_number' => null,
                'email' => 'clerk.inventory@bisu.local',
                'user_type_id' => 4,
                'status_id' => 16,
                'office_id' => null,
                'department_id' => null,
                'profile_image' => 'default_profile.png',
            ]
        );

    }

    public function down(): void
    {
        if (!$this->tableExists('user_type') || !$this->tableExists('user')) {
            return;
        }

        DB::table('user')->whereIn('username', ['clerk_inventory'])->delete();
        DB::table('user_type')->whereIn('user_type_id', [4])->delete();
    }

    private function createDemoUserIfMissing(string $username, array $payload): void
    {
        if (DB::table('user')->where('username', $username)->exists()) {
            return;
        }

        $nextUserId = (int) DB::table('user')->max('user_id') + 1;

        DB::table('user')->insert(array_merge(
            ['user_id' => $nextUserId, 'username' => $username],
            $payload
        ));
    }

    private function upsertRole(int $userTypeId, string $role): void
    {
        $values = ['role' => $role];

        if (Schema::hasColumn('user_type', 'description')) {
            $values['description'] = match ($role) {
                'Clerk Inventory' => 'Operational inventory staff who scan asset QR codes and monitor scanned records during physical count.',
                default => null,
            };
        }

        DB::table('user_type')->updateOrInsert(
            ['user_type_id' => $userTypeId],
            $values
        );
    }

    private function tableExists(string $tableName): bool
    {
        $row = DB::selectOne(
            'SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1',
            [$tableName]
        );

        return $row !== null;
    }
};
