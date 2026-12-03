<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class OfficeAssetSampleSeeder extends Seeder
{
    /**
     * Seed repeatable office sample assets.
     */
    public function run(): void
    {
        DB::transaction(function () {
            $classifications = $this->loadRequiredClassifications();
            $articles = $this->ensureArticleMasters($classifications);
            $offices = $this->loadOffices();
            $unitId = $this->resolveUnitId();
            $supplierId = Schema::hasTable('supplier')
                ? (int) DB::table('supplier')->orderBy('supplier_id')->value('supplier_id')
                : 0;

            foreach ($offices as $office) {
                $locationId = $this->ensureOfficeLocation($office);

                foreach ($this->assetTemplates() as $slot => $template) {
                    $article = $articles->get($template['article_name']);
                    if (!$article) {
                        continue;
                    }

                    $propertyNumber = sprintf('SMP-ASSET-O%02d-%d', $office->office_id, $slot + 1);
                    $payload = [
                        'description' => $template['description'].' Assigned to '.$office->office_name.'.',
                        'date_acquired' => now()->subDays(($office->office_id * 10) + $slot + 1)->toDateString(),
                        'asset_value' => $template['asset_value'],
                        'actual_useful_life' => 5,
                        'residual_value' => 0,
                        'qr_code_string' => $propertyNumber,
                        'po_number' => sprintf('SMP-PO-%02d-%02d', $office->office_id, $slot + 1),
                        'invoice_number' => sprintf('SMP-INV-%02d-%02d', $office->office_id, $slot + 1),
                        'serial_number' => $this->serialNumberFor($template['serial_prefix'], (int) $office->office_id, $slot + 1),
                        'last_verified_date' => null,
                        'location_id' => $locationId,
                        'status_id' => 1,
                        'office_id' => (int) $office->office_id,
                        'classification_id' => (int) $article->classification_id,
                        'article_id' => (int) $article->article_id,
                        'fund_source' => $template['fund_source'],
                        'supplier_id' => $supplierId ?: null,
                        'asset_batch_id' => null,
                        'condition_rate_id' => $template['condition_rate_id'],
                    ];

                    if (Schema::hasColumn('asset', 'unit_of_measure_id')) {
                        $payload['unit_of_measure_id'] = $unitId ?: null;
                    }

                    DB::table('asset')->updateOrInsert(
                        ['property_number' => $propertyNumber],
                        $payload
                    );
                }
            }
        });

        foreach (['assets', 'data-management', 'issuance', 'reports', 'dashboard'] as $prefix) {
            $this->bumpCacheVersion($prefix);
        }
    }

    private function loadRequiredClassifications(): array
    {
        $required = [
            'ICT Equipment',
            'Office Furniture and Fixtures',
        ];

        $rows = DB::table('classification')
            ->whereIn('classification_name', $required)
            ->pluck('classification_id', 'classification_name')
            ->all();

        foreach ($required as $name) {
            if (empty($rows[$name])) {
                throw new \RuntimeException("Missing classification: {$name}");
            }
        }

        return array_map('intval', $rows);
    }

    private function ensureArticleMasters(array $classifications): Collection
    {
        $definitions = [
            ['name' => 'Chair', 'classification' => 'Office Furniture and Fixtures'],
            ['name' => 'Table', 'classification' => 'Office Furniture and Fixtures'],
            ['name' => 'Filing Cabinet', 'classification' => 'Office Furniture and Fixtures'],
            ['name' => 'Desktop', 'classification' => 'ICT Equipment'],
            ['name' => 'Printer', 'classification' => 'ICT Equipment'],
        ];

        foreach ($definitions as $definition) {
            $classificationId = $classifications[$definition['classification']];
            $article = DB::table('article')
                ->where('classification_id', $classificationId)
                ->whereRaw('LOWER(article_name) = ?', [mb_strtolower($definition['name'])])
                ->orderBy('article_id')
                ->first(['article_id']);

            if ($article) {
                DB::table('article')
                    ->where('article_id', (int) $article->article_id)
                    ->update(['is_active' => 1]);
                continue;
            }

            DB::table('article')->insert([
                'classification_id' => $classificationId,
                'article_name' => $definition['name'],
                'is_active' => 1,
                'created_at' => now(),
            ]);
        }

        return DB::table('article')
            ->whereIn('article_name', array_column($definitions, 'name'))
            ->orderBy('article_id')
            ->get(['article_id', 'article_name', 'classification_id'])
            ->keyBy('article_name');
    }

    private function loadOffices(): Collection
    {
        return DB::table('office as o')
            ->leftJoin('department as d', 'o.department_id', '=', 'd.department_id')
            ->select('o.office_id', 'o.office_name', 'o.department_id', 'd.department_name')
            ->orderBy('o.office_name')
            ->get();
    }

    private function ensureOfficeLocation(object $office): ?int
    {
        $existing = DB::table('location')
            ->where('office_id', $office->office_id)
            ->orderBy('location_id')
            ->value('location_id');

        if ($existing) {
            return (int) $existing;
        }

        $locationName = $office->office_name.' Main Area';
        $building = $office->department_name ?: 'Administrative Building';

        return (int) DB::table('location')->insertGetId([
            'location_name' => $locationName,
            'room_name' => $locationName,
            'building' => $building,
            'office_id' => $office->office_id,
        ]);
    }

    private function assetTemplates(): array
    {
        return [
            [
                'article_name' => 'Chair',
                'fund_source' => 'GF',
                'asset_value' => 3500.00,
                'condition_rate_id' => 2,
                'description' => 'Guest seating chair for office transactions and meetings.',
                'serial_prefix' => null,
            ],
            [
                'article_name' => 'Table',
                'fund_source' => 'STF',
                'asset_value' => 8200.00,
                'condition_rate_id' => 1,
                'description' => 'Office work table for documents, records, and office tasks.',
                'serial_prefix' => null,
            ],
            [
                'article_name' => 'Filing Cabinet',
                'fund_source' => 'GF',
                'asset_value' => 9800.00,
                'condition_rate_id' => 1,
                'description' => 'Filing cabinet for forms, folders, and archived records.',
                'serial_prefix' => null,
            ],
            [
                'article_name' => 'Desktop',
                'fund_source' => 'STF',
                'asset_value' => 48500.00,
                'condition_rate_id' => 1,
                'description' => 'Desktop workstation for daily encoding, printing, and reporting.',
                'serial_prefix' => 'DTP',
            ],
            [
                'article_name' => 'Printer',
                'fund_source' => 'GF',
                'asset_value' => 18500.00,
                'condition_rate_id' => 2,
                'description' => 'Shared office printer for forms, reports, and official communications.',
                'serial_prefix' => 'PRN',
            ],
        ];
    }

    private function serialNumberFor(?string $prefix, int $officeId, int $slot): ?string
    {
        if (!$prefix) {
            return null;
        }

        return sprintf('SMP-%s-O%02d-%02d', $prefix, $officeId, $slot);
    }

    private function resolveUnitId(): ?int
    {
        if (!Schema::hasTable('unit_of_measure')) {
            return null;
        }

        $unitId = DB::table('unit_of_measure')
            ->whereRaw('LOWER(unit_name) = ?', ['unit'])
            ->value('unit_of_measure_id');

        return $unitId !== null ? (int) $unitId : null;
    }

    private function bumpCacheVersion(string $prefix): void
    {
        $versionKey = 'cache_version:'.$prefix;
        Cache::add($versionKey, 1, now()->addDay());
        Cache::increment($versionKey);
    }
}
