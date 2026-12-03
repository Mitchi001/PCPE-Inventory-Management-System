<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class ClerkInventorySampleSeeder extends Seeder
{
    private const SAMPLE_PASSWORD = 'Clerk123!';

    /**
     * Seed repeatable clerk inventory sample users.
     */
    public function run(): void
    {
        $offices = $this->loadOffices();
        $passwordHash = Hash::make(self::SAMPLE_PASSWORD);

        foreach ($this->userDefinitions() as $index => $definition) {
            $office = $offices->get($index % max(1, $offices->count()));

            $payload = [
                'username' => sprintf('sample_clerk%02d', $index + 1),
                'password' => $passwordHash,
                'first_name' => $definition['first_name'],
                'middle_name' => $definition['middle_name'],
                'last_name' => $definition['last_name'],
                'position' => $definition['position'],
                'contact_number' => sprintf('0928%07d', $index + 1),
                'email' => sprintf('sample.clerk%02d@bisu.local', $index + 1),
                'user_type_id' => 4,
                'status_id' => 16,
                'office_id' => $office ? (int) $office->office_id : null,
                'department_id' => ($office && $office->department_id) ? (int) $office->department_id : null,
                'profile_image' => 'default_profile.png',
            ];

            $existingId = DB::table('user')
                ->where('username', $payload['username'])
                ->value('user_id');

            if ($existingId) {
                DB::table('user')
                    ->where('user_id', (int) $existingId)
                    ->update($payload);
                continue;
            }

            DB::table('user')->insert($payload);
        }

        foreach (['users', 'dashboard'] as $prefix) {
            $this->bumpCacheVersion($prefix);
        }
    }

    private function loadOffices(): Collection
    {
        return DB::table('office')
            ->select(['office_id', 'department_id'])
            ->orderBy('office_id')
            ->get();
    }

    private function userDefinitions(): array
    {
        return [
            ['first_name' => 'Paula', 'middle_name' => 'C.', 'last_name' => 'Neri', 'position' => 'Clerk Inventory I'],
            ['first_name' => 'Quentin', 'middle_name' => 'A.', 'last_name' => 'Morales', 'position' => 'Clerk Inventory I'],
            ['first_name' => 'Rhea', 'middle_name' => 'D.', 'last_name' => 'Salazar', 'position' => 'Clerk Inventory II'],
            ['first_name' => 'Samuel', 'middle_name' => 'E.', 'last_name' => 'Tolentino', 'position' => 'Inventory Records Clerk'],
            ['first_name' => 'Trisha', 'middle_name' => 'M.', 'last_name' => 'Yap', 'position' => 'Supply Records Clerk'],
        ];
    }

    private function bumpCacheVersion(string $prefix): void
    {
        $versionKey = 'cache_version:'.$prefix;
        Cache::add($versionKey, 1, now()->addDay());
        Cache::increment($versionKey);
    }
}
