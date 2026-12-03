<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class EndUserIssuanceSampleSeeder extends Seeder
{
    private const SAMPLE_PASSWORD = 'EndUser123!';
    private const REFERENCE_PREFIX = 'SMP-ICS-EU-';

    /**
     * Seed repeatable end users and sample asset issuances.
     */
    public function run(): void
    {
        DB::transaction(function () {
            $managerUserId = $this->resolveManagerUserId();
            $offices = $this->loadOffices();

            if ($offices->isEmpty()) {
                throw new \RuntimeException('No offices available for sample end users.');
            }

            $this->cleanupPreviousSampleIssuances();

            $users = $this->ensureSampleEndUsers($offices);

            if ($this->availableSampleAssetCount() < $users->count()) {
                throw new \RuntimeException('Not enough available sample assets to issue to seeded end users.');
            }

            foreach ($users->values() as $index => $user) {
                $asset = $this->nextAvailableSampleAsset((int) $user->office_id);
                if (!$asset) {
                    throw new \RuntimeException('Unable to reserve a sample asset for seeded end-user issuance.');
                }

                $issuedAt = now()->subDays($users->count() - $index);
                $documentId = DB::table('accountability_document')->insertGetId([
                    'reference_type' => 'ICS',
                    'accountability_reference_number' => sprintf('%s%02d', self::REFERENCE_PREFIX, $index + 1),
                    'issued_to_user_id' => (int) $user->user_id,
                    'issued_by_user_id' => $managerUserId,
                    'date_issued' => $issuedAt,
                    'remarks' => 'Sample accountability document for seeded end-user issuance.',
                ]);

                DB::table('issuance')->insert([
                    'accountability_document_id' => $documentId,
                    'date_issued' => $issuedAt,
                    'remarks' => 'Sample issued asset for end-user testing.',
                    'transaction_type_id' => 1,
                    'issued_condition_rate_id' => max(1, (int) ($asset->condition_rate_id ?? 0)),
                    'asset_id' => (int) $asset->asset_id,
                    'status_id' => 2,
                ]);

                DB::table('asset')
                    ->where('asset_id', (int) $asset->asset_id)
                    ->update(['status_id' => 2]);
            }
        });

        foreach (['users', 'end-users', 'issuance', 'assets', 'dashboard'] as $prefix) {
            $this->bumpCacheVersion($prefix);
        }
    }

    private function loadOffices(): Collection
    {
        return DB::table('office')
            ->select(['office_id', 'office_name', 'department_id'])
            ->orderBy('office_id')
            ->get();
    }

    private function ensureSampleEndUsers(Collection $offices): Collection
    {
        $passwordHash = Hash::make(self::SAMPLE_PASSWORD);
        $userIds = [];

        foreach ($this->userDefinitions() as $index => $definition) {
            $office = $offices->get($index % $offices->count());
            if (!$office) {
                continue;
            }

            $payload = [
                'username' => sprintf('sample_enduser%02d', $index + 1),
                'password' => $passwordHash,
                'first_name' => $definition['first_name'],
                'middle_name' => $definition['middle_name'],
                'last_name' => $definition['last_name'],
                'position' => $definition['position'],
                'contact_number' => sprintf('0917%07d', $index + 1),
                'email' => sprintf('sample.enduser%02d@bisu.local', $index + 1),
                'user_type_id' => 3,
                'status_id' => 16,
                'office_id' => (int) $office->office_id,
                'department_id' => $office->department_id ? (int) $office->department_id : null,
                'profile_image' => 'default_profile.png',
            ];

            $existingId = DB::table('user')
                ->where('username', $payload['username'])
                ->value('user_id');

            if ($existingId) {
                DB::table('user')
                    ->where('user_id', (int) $existingId)
                    ->update($payload);

                $userIds[] = (int) $existingId;
                continue;
            }

            $userIds[] = (int) DB::table('user')->insertGetId($payload);
        }

        return DB::table('user')
            ->whereIn('user_id', $userIds)
            ->orderBy('username')
            ->get(['user_id', 'username', 'first_name', 'last_name', 'office_id']);
    }

    private function cleanupPreviousSampleIssuances(): void
    {
        $documentIds = DB::table('accountability_document')
            ->where('accountability_reference_number', 'like', self::REFERENCE_PREFIX.'%')
            ->pluck('accountability_document_id')
            ->map(fn ($id) => (int) $id)
            ->values();

        if ($documentIds->isEmpty()) {
            return;
        }

        $assetIds = DB::table('issuance')
            ->whereIn('accountability_document_id', $documentIds)
            ->pluck('asset_id')
            ->filter(fn ($id) => $id !== null)
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        DB::table('issuance')
            ->whereIn('accountability_document_id', $documentIds)
            ->delete();

        if ($assetIds->isNotEmpty()) {
            DB::table('asset')
                ->whereIn('asset_id', $assetIds)
                ->update(['status_id' => 1]);
        }

        DB::table('accountability_document')
            ->whereIn('accountability_document_id', $documentIds)
            ->delete();
    }

    private function availableSampleAssetCount(): int
    {
        return (int) DB::table('asset')
            ->where('status_id', 1)
            ->where('property_number', 'like', 'SMP-ASSET-%')
            ->count();
    }

    private function nextAvailableSampleAsset(int $officeId): ?object
    {
        $asset = DB::table('asset')
            ->where('status_id', 1)
            ->where('property_number', 'like', 'SMP-ASSET-%')
            ->where('office_id', $officeId)
            ->orderBy('property_number')
            ->first(['asset_id', 'property_number', 'condition_rate_id']);

        if ($asset) {
            return $asset;
        }

        return DB::table('asset')
            ->where('status_id', 1)
            ->where('property_number', 'like', 'SMP-ASSET-%')
            ->orderBy('property_number')
            ->first(['asset_id', 'property_number', 'condition_rate_id']);
    }

    private function resolveManagerUserId(): ?int
    {
        $managerId = DB::table('user')
            ->whereIn('user_type_id', [1, 2])
            ->orderBy('user_type_id')
            ->orderBy('user_id')
            ->value('user_id');

        return $managerId !== null ? (int) $managerId : null;
    }

    private function userDefinitions(): array
    {
        return [
            ['first_name' => 'Angela', 'middle_name' => 'R.', 'last_name' => 'Santos', 'position' => 'Administrative Aide I'],
            ['first_name' => 'Brian', 'middle_name' => 'L.', 'last_name' => 'Mendoza', 'position' => 'Administrative Assistant II'],
            ['first_name' => 'Carla', 'middle_name' => 'T.', 'last_name' => 'Fernandez', 'position' => 'Office Clerk'],
            ['first_name' => 'Daniel', 'middle_name' => 'P.', 'last_name' => 'Reyes', 'position' => 'Program Staff'],
            ['first_name' => 'Elaine', 'middle_name' => 'M.', 'last_name' => 'Garcia', 'position' => 'Records Aide'],
            ['first_name' => 'Francis', 'middle_name' => 'D.', 'last_name' => 'Navarro', 'position' => 'Faculty Support Staff'],
            ['first_name' => 'Grace', 'middle_name' => 'A.', 'last_name' => 'Torres', 'position' => 'Administrative Assistant I'],
            ['first_name' => 'Harold', 'middle_name' => 'S.', 'last_name' => 'Lopez', 'position' => 'Student Services Staff'],
            ['first_name' => 'Ivy', 'middle_name' => 'C.', 'last_name' => 'Martinez', 'position' => 'Laboratory Custodian'],
            ['first_name' => 'James', 'middle_name' => 'V.', 'last_name' => 'Aquino', 'position' => 'College Office Staff'],
            ['first_name' => 'Karen', 'middle_name' => 'B.', 'last_name' => 'Dela Cruz', 'position' => 'Administrative Assistant III'],
            ['first_name' => 'Leo', 'middle_name' => 'N.', 'last_name' => 'Ramos', 'position' => 'Guidance Staff'],
            ['first_name' => 'Mia', 'middle_name' => 'E.', 'last_name' => 'Villanueva', 'position' => 'Scholarship Staff'],
            ['first_name' => 'Noel', 'middle_name' => 'J.', 'last_name' => 'Perez', 'position' => 'Office Aide'],
            ['first_name' => 'Olivia', 'middle_name' => 'F.', 'last_name' => 'Castro', 'position' => 'Administrative Officer I'],
        ];
    }

    private function bumpCacheVersion(string $prefix): void
    {
        $versionKey = 'cache_version:'.$prefix;
        Cache::add($versionKey, 1, now()->addDay());
        Cache::increment($versionKey);
    }
}
