<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\FundTechnicianPrerequisites;
use App\Services\AccountCredentialStatus;
use App\Services\WorkflowAudit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class DataManagementController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        if (!$this->canManageDataManagement($request)) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $this->ensureTechnicianUserType();
        $this->ensureTechnicianSpecializationColumn();
        $type = (string) $request->query('type', '');
        if ($type === 'fund') {
            $this->ensureFundSourceTable();
        }

        $cacheKey = $this->cacheKey('data-management:'.$type);

        return response()->json(Cache::remember($cacheKey, now()->addMinutes(5), fn () => match ($type) {
            'department' => $this->annotateDeleteState('department', DB::select("
                SELECT d.*, u.first_name, u.last_name
                FROM department d
                LEFT JOIN user u ON d.department_head = u.user_id
                ORDER BY d.department_name ASC
            "), 'department_id'),
            'office' => $this->annotateDeleteState('office', DB::select("
                SELECT o.*, d.department_name, u.first_name, u.last_name
                FROM office o
                LEFT JOIN department d ON o.department_id = d.department_id
                LEFT JOIN user u ON o.head_of_office = u.user_id
                ORDER BY o.office_name ASC
            "), 'office_id'),
            'location' => $this->annotateDeleteState('location', $this->locationRows(), 'location_id'),
            'category' => $this->annotateDeleteState('category', $this->classificationRows(), 'classification_id'),
            'classification' => $this->annotateDeleteState('classification', $this->classificationRows(), 'classification_id'),
            'article' => $this->annotateDeleteState('article', $this->articleRows(), 'article_id'),
            'supplier' => $this->annotateDeleteState('supplier', DB::select('SELECT * FROM supplier ORDER BY supplier_name ASC'), 'supplier_id'),
            'unit_of_measure' => $this->annotateDeleteState('unit_of_measure', $this->unitOfMeasureRows(), 'unit_of_measure_id'),
            'fund' => $this->fundSourceRows(),
            'user' => DB::select('SELECT user_id, first_name, last_name FROM user ORDER BY last_name ASC, first_name ASC'),
            'technician' => $this->annotateDeleteState('technician', $this->technicianRows(), 'technician_id'),
            default => [],
        }));
    }

    public function store(Request $request): JsonResponse
    {
        if (!$this->canManageDataManagement($request)) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        $this->ensureTechnicianUserType();
        $this->ensureTechnicianSpecializationColumn();

        if ($request->input('type') === 'fund') {
            $this->ensureFundSourceTable();
        }

        return match ((string) $request->input('action', '')) {
            'add' => $this->add($request),
            'update' => $this->update($request),
            'delete' => $this->delete($request),
            'toggle_active' => $this->toggleActive($request),
            default => response()->json(['message' => 'Invalid action'], 400),
        };
    }

    private function add(Request $request): JsonResponse
    {
        $type = (string) $request->input('type', '');
        $name = (string) $request->input('name', '');

        try {
            match ($type) {
                'department' => DB::table('department')->insert([
                    'department_name' => $name,
                    'department_head' => $this->nullableInt($request->input('department_head')),
                ]),
                'office' => DB::table('office')->insert([
                    'office_name' => $name,
                    'department_id' => $this->nullableInt($request->input('department_id')),
                    'head_of_office' => $this->nullableInt($request->input('head_of_office')),
                ]),
                'location' => DB::table('location')->insert($this->locationPayload($request, $name)),
                'category' => $this->insertClassification($request),
                'classification' => $this->insertClassification($request),
                'article' => $this->insertArticle($request),
                'supplier' => DB::table('supplier')->insert([
                    'supplier_name' => $name,
                    'address' => (string) $request->input('address', ''),
                    'contact_number' => (string) $request->input('contact_number', ''),
                ]),
                'unit_of_measure' => $this->insertUnitOfMeasure($request),
                'fund' => $this->insertFundSource($request),
                'technician' => $this->insertTechnicianUser($request, $name),
                default => throw new \RuntimeException('Invalid type'),
            };
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Add failed', 'error' => $e->getMessage()], 400);
        }
        $this->flushDataManagementCaches();

        return response()->json(['message' => 'Added successfully']);
    }

    private function update(Request $request): JsonResponse
    {
        $type = (string) $request->input('type', '');
        $id = (int) $request->input('id', 0);
        $name = (string) $request->input('name', '');
        if ($id <= 0) {
            return response()->json(['message' => 'Invalid ID'], 400);
        }

        try {
            $result = match ($type) {
                'department' => DB::table('department')->where('department_id', $id)->update([
                    'department_name' => $name,
                    'department_head' => $this->nullableInt($request->input('department_head')),
                ]),
                'office' => DB::table('office')->where('office_id', $id)->update([
                    'office_name' => $name,
                    'department_id' => $this->nullableInt($request->input('department_id')),
                    'head_of_office' => $this->nullableInt($request->input('head_of_office')),
                ]),
                'location' => DB::table('location')->where('location_id', $id)->update($this->locationPayload($request, $name)),
                'category' => $this->updateClassification($request, $id),
                'classification' => $this->updateClassification($request, $id),
                'article' => $this->updateArticle($request, $id),
                'supplier' => DB::table('supplier')->where('supplier_id', $id)->update([
                    'supplier_name' => $name,
                    'address' => (string) $request->input('address', ''),
                    'contact_number' => (string) $request->input('contact_number', ''),
                ]),
                'unit_of_measure' => $this->updateUnitOfMeasure($request, $id),
                'fund' => $this->updateFundSource($request, $id),
                'technician' => $this->updateTechnicianUser($request, $id, $name),
                default => throw new \RuntimeException('Invalid type'),
            };
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Update failed', 'error' => $e->getMessage()], 400);
        }
        $this->flushDataManagementCaches();

        return response()->json(['message' => is_string($result) ? $result : 'Updated successfully']);
    }

    private function delete(Request $request): JsonResponse
    {
        $type = (string) $request->input('type', '');
        $id = (int) $request->input('id', 0);

        $config = [
            'department' => ['table' => 'department', 'pk' => 'department_id'],
            'office' => ['table' => 'office', 'pk' => 'office_id'],
            'location' => ['table' => 'location', 'pk' => 'location_id'],
            'category' => ['table' => 'classification', 'pk' => 'classification_id'],
            'classification' => ['table' => 'classification', 'pk' => 'classification_id'],
            'article' => ['table' => 'article', 'pk' => 'article_id'],
            'supplier' => ['table' => 'supplier', 'pk' => 'supplier_id'],
            'technician' => ['table' => 'user', 'pk' => 'user_id'],
        ];

        if ($type === 'unit_of_measure') {
            return $this->deleteUnitOfMeasure($id);
        }

        if ($type === 'fund') {
            return $this->deleteFundSource($id);
        }

        if (!isset($config[$type])) {
            return response()->json(['message' => 'Invalid type'], 400);
        }

        if ($id <= 0) {
            return response()->json(['message' => 'Invalid ID'], 400);
        }

        if ($blockedMessage = $this->getDeleteBlockedMessage($type, $id)) {
            return response()->json(['message' => $blockedMessage], 409);
        }

        try {
            DB::table($config[$type]['table'])->where($config[$type]['pk'], $id)->delete();
        } catch (\Throwable $e) {
            return response()->json([
                'message' => $this->fallbackDeleteErrorMessage($type),
                'error' => $e->getMessage(),
            ], 409);
        }
        $this->flushDataManagementCaches();

        return response()->json(['message' => 'Deleted successfully']);
    }

    private function toggleActive(Request $request): JsonResponse
    {
        $type = (string) $request->input('type', '');
        $id = (int) $request->input('id', 0);

        if ($type !== 'article') {
            return response()->json(['message' => 'Toggle active is only supported for articles.'], 400);
        }

        if ($id <= 0) {
            return response()->json(['message' => 'Invalid ID'], 400);
        }

        if (!Schema::hasTable('article') || !Schema::hasColumn('article', 'is_active')) {
            return response()->json(['message' => 'Article archive is not available in this database schema.'], 400);
        }

        $article = DB::table('article')
            ->where('article_id', $id)
            ->first(['article_id', 'is_active']);

        if (!$article) {
            return response()->json(['message' => 'Article not found.'], 404);
        }

        $nextIsActive = (int) $request->input('is_active', (int) $article->is_active === 1 ? 0 : 1);

        DB::table('article')
            ->where('article_id', $id)
            ->update(['is_active' => $nextIsActive ? 1 : 0]);

        $this->flushDataManagementCaches();

        return response()->json([
            'message' => $nextIsActive ? 'Article restored successfully.' : 'Article archived successfully.',
        ]);
    }

    private function getDeleteBlockedMessage(string $type, int $id): ?string
    {
        return match ($type) {
            'department' => $this->firstUsageMessage([
                ['office', 'department_id', $id, 'Delete blocked. This department is still assigned to one or more offices.'],
                ['user', 'department_id', $id, 'Delete blocked. This department is still assigned to one or more users.'],
            ]),
            'office' => $this->firstUsageMessage([
                ['location', 'office_id', $id, 'Delete blocked. This office is still assigned to one or more locations.'],
                ['asset', 'office_id', $id, 'Delete blocked. This office is still assigned to one or more assets.'],
                ['user', 'office_id', $id, 'Delete blocked. This office is still assigned to one or more users.'],
            ]),
            'location' => $this->firstUsageMessage([
                ['asset', 'location_id', $id, 'Delete blocked. This location is still assigned to one or more assets.'],
            ]),
            'category', 'classification' => $this->firstUsageMessage([
                ['article', 'classification_id', $id, 'Delete blocked. This classification is still used by one or more articles.'],
                ['asset', 'classification_id', $id, 'Delete blocked. This classification is still used by one or more assets.'],
                ['asset_batch', 'classification_id', $id, 'Delete blocked. This classification is still used by one or more asset batches.'],
            ]),
            'article' => $this->firstUsageMessage([
                ['asset', 'article_id', $id, 'Delete blocked. This article is still used by one or more assets.'],
                ['asset_batch', 'article_id', $id, 'Delete blocked. This article is still used by one or more asset batches.'],
            ]),
            'supplier' => $this->firstUsageMessage([
                ['asset', 'supplier_id', $id, 'Delete blocked. This supplier is still used by one or more assets.'],
                ['delivery', 'supplier_id', $id, 'Delete blocked. This supplier is still used by one or more deliveries.'],
            ]),
            'unit_of_measure' => $this->getUnitOfMeasureBlockedMessage($id),
            'technician' => $this->firstUsageMessage([
                ['asset_maintenance_log', 'technician_user_id', $id, 'Delete blocked. This technician is still assigned to one or more maintenance logs.'],
            ]),
            default => null,
        };
    }

    private function annotateDeleteState(string $type, array $rows, string $idField): array
    {
        return array_map(function ($row) use ($type, $idField) {
            $id = (int) ($row->{$idField} ?? 0);
            $blockedMessage = $this->getDeleteBlockedMessage($type, $id);
            $row->can_delete = $blockedMessage === null;
            $row->delete_block_reason = $blockedMessage;

            return $row;
        }, $rows);
    }

    private function firstUsageMessage(array $checks): ?string
    {
        foreach ($checks as [$table, $column, $value, $message]) {
            if ($this->tableHasMatchingRows($table, $column, $value)) {
                return $message;
            }
        }

        return null;
    }

    private function tableHasMatchingRows(string $table, string $column, int $value): bool
    {
        if ($value <= 0 || !Schema::hasTable($table) || !Schema::hasColumn($table, $column)) {
            return false;
        }

        return DB::table($table)->where($column, $value)->exists();
    }

    private function fallbackDeleteErrorMessage(string $type): string
    {
        return match ($type) {
            'department' => 'Delete failed. This department may still be assigned to offices or users.',
            'office' => 'Delete failed. This office may still be assigned to locations, assets, or users.',
            'location' => 'Delete failed. This location may still be assigned to assets.',
            'category', 'classification' => 'Delete failed. This classification may still be used by articles or assets.',
            'article' => 'Delete failed. This article may still be used by assets.',
            'supplier' => 'Delete failed. This supplier may still be used by assets or deliveries.',
            'unit_of_measure' => 'Delete failed. This unit of measure may still be used by assets or batches.',
            'fund' => 'Delete failed. This fund may still be used by assets or batches.',
            'technician' => 'Delete failed. This technician may still be assigned to maintenance logs.',
            default => 'Delete failed. Record may be referenced by other records.',
        };
    }

    private function getUnitOfMeasureBlockedMessage(int $id): ?string
    {
        if ($id <= 0) {
            return 'Delete blocked. Invalid unit of measure.';
        }

        $assetUsage = Schema::hasColumn('asset', 'unit_of_measure_id')
            ? DB::table('asset')->where('unit_of_measure_id', $id)->count()
            : 0;
        $batchUsage = Schema::hasColumn('asset_batch', 'unit_of_measure_id')
            ? DB::table('asset_batch')->where('unit_of_measure_id', $id)->count()
            : 0;

        if ($assetUsage > 0 || $batchUsage > 0) {
            return 'Delete blocked. This unit of measure is still used by one or more assets or batches.';
        }

        return null;
    }

    private function classificationRows(): array
    {
        return $this->hasColumn('classification', 'classification_code')
            ? DB::select('
                SELECT classification_id,
                       classification_name,
                       classification_code,
                       standard_useful_life_years,
                       classification_id AS category_id,
                       classification_name AS category_name,
                       classification_code AS category_code
                FROM classification
                ORDER BY classification_name ASC
            ')
            : DB::select('
                SELECT classification_id,
                       classification_name,
                       NULL AS classification_code,
                       NULL AS standard_useful_life_years,
                       classification_id AS category_id,
                       classification_name AS category_name,
                       NULL AS category_code
                FROM classification
                ORDER BY classification_name ASC
            ');
    }

    private function articleRows(): array
    {
        return DB::select('
            SELECT ar.article_id,
                   ar.article_name,
                   ar.classification_id,
                   ar.is_active,
                   c.classification_name
            FROM article ar
            LEFT JOIN classification c ON ar.classification_id = c.classification_id
            ORDER BY c.classification_name ASC, ar.article_name ASC
        ');
    }

    private function unitOfMeasureRows(): array
    {
        if (!Schema::hasTable('unit_of_measure')) {
            return [];
        }

        return DB::select("
            SELECT um.unit_of_measure_id,
                   um.unit_name
            FROM unit_of_measure um
            ORDER BY CASE WHEN LOWER(um.unit_name) = 'unit' THEN 0 ELSE 1 END,
                     um.unit_name ASC
        ");
    }

    private function fundSourceRows(): array
    {
        $this->ensureFundSourceTable();

        return DB::table('fund_source')
            ->select(['fund_source_id', 'fund_code', 'fund_name'])
            ->orderByRaw("CASE WHEN fund_code = 'GF' THEN 0 WHEN fund_code = 'STF' THEN 1 ELSE 2 END")
            ->orderBy('fund_code')
            ->get()
            ->map(function ($row) {
                $usageCount = $this->fundSourceUsageCount((string) $row->fund_code);
                $row->usage_count = $usageCount;
                $row->can_delete = $usageCount === 0;
                $row->delete_block_reason = $usageCount > 0
                    ? 'Delete blocked. This fund is still used by one or more assets or batches.'
                    : null;

                return $row;
            })
            ->values()
            ->all();
    }

    private function ensureFundSourceTable(): void
    {
        app(FundTechnicianPrerequisites::class)->assertFunds();
    }

    private function insertFundSource(Request $request): void
    {
        $this->ensureFundSourceTable();
        $code = $this->normalizeFundCode((string) $request->input('fund_code', $request->input('name', '')));
        $name = $this->nullableText($request->input('fund_name'));

        if ($code === '') {
            throw new \RuntimeException('Fund code is required.');
        }

        if (DB::table('fund_source')->where('fund_code', $code)->exists()) {
            throw new \RuntimeException('Fund already exists.');
        }

        DB::table('fund_source')->insert([
            'fund_code' => $code,
            'fund_name' => $name,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function updateFundSource(Request $request, int $id): void
    {
        $this->ensureFundSourceTable();
        $code = $this->normalizeFundCode((string) $request->input('fund_code', $request->input('name', '')));
        $name = $this->nullableText($request->input('fund_name'));

        if ($code === '') {
            throw new \RuntimeException('Fund code is required.');
        }

        if (DB::table('fund_source')->where('fund_code', $code)->where('fund_source_id', '<>', $id)->exists()) {
            throw new \RuntimeException('Fund already exists.');
        }

        $existing = DB::table('fund_source')->where('fund_source_id', $id)->first(['fund_source_id', 'fund_code']);
        if (!$existing) {
            throw new \RuntimeException('Fund not found.');
        }

        DB::transaction(function () use ($id, $code, $name, $existing) {
            DB::table('fund_source')->where('fund_source_id', $id)->update([
                'fund_code' => $code,
                'fund_name' => $name,
                'updated_at' => now(),
            ]);

            if ($existing->fund_code !== $code) {
                foreach (['asset', 'asset_batch'] as $table) {
                    if (Schema::hasTable($table) && Schema::hasColumn($table, 'fund_source')) {
                        DB::table($table)->where('fund_source', $existing->fund_code)->update(['fund_source' => $code]);
                    }
                }
            }
        });
    }

    private function deleteFundSource(int $id): JsonResponse
    {
        if ($id <= 0) {
            return response()->json(['message' => 'Invalid ID'], 400);
        }

        $this->ensureFundSourceTable();
        $row = DB::table('fund_source')->where('fund_source_id', $id)->first(['fund_source_id', 'fund_code']);
        if (!$row) {
            return response()->json(['message' => 'Fund not found.'], 404);
        }

        if ($this->fundSourceUsageCount((string) $row->fund_code) > 0) {
            return response()->json(['message' => 'Delete blocked. This fund is still used by one or more assets or batches.'], 409);
        }

        DB::table('fund_source')->where('fund_source_id', $id)->delete();
        $this->flushDataManagementCaches();

        return response()->json(['message' => 'Deleted successfully']);
    }

    private function fundSourceUsageCount(string $code): int
    {
        $total = 0;

        foreach (['asset', 'asset_batch'] as $table) {
            if (Schema::hasTable($table) && Schema::hasColumn($table, 'fund_source')) {
                $total += DB::table($table)->where('fund_source', $code)->count();
            }
        }

        return $total;
    }

    private function normalizeFundCode(string $code): string
    {
        $normalized = strtoupper(trim((string) preg_replace('/\s+/', '', $code)));
        if ($normalized === '' || !preg_match('/^[A-Z0-9-]{1,10}$/', $normalized)) {
            return '';
        }

        return $normalized;
    }

    private function nullableText(mixed $value): ?string
    {
        $text = trim((string) $value);

        return $text === '' ? null : $text;
    }

    private function locationRows(): array
    {
        return DB::select("
            SELECT l.location_id,
                   COALESCE(NULLIF(l.location_name, ''), NULLIF(l.room_name, ''), CONCAT('Location #', l.location_id)) AS room_name,
                   l.building,
                   l.office_id,
                   o.office_name,
                   o.department_id,
                   d.department_name,
                   COALESCE(
                       NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''),
                       COALESCE(l.location_name, l.room_name),
                       l.building,
                       CONCAT('Location #', l.location_id)
                   ) AS location_name
            FROM location l
            LEFT JOIN office o ON l.office_id = o.office_id
            LEFT JOIN department d ON o.department_id = d.department_id
            ORDER BY COALESCE(d.department_name, 'Independent') ASC,
                     COALESCE(o.office_name, 'Unassigned') ASC,
                     l.building ASC,
                     COALESCE(NULLIF(l.location_name, ''), NULLIF(l.room_name, ''), CONCAT('Location #', l.location_id)) ASC
        ");
    }

    private function locationPayload(Request $request, string $name): array
    {
        $payload = [
            'building' => trim((string) $request->input('building', '')),
            'office_id' => $this->nullableInt($request->input('office_id')),
        ];

        if ($this->hasColumn('location', 'room_name')) {
            $payload['room_name'] = $name;
        }

        if ($this->hasColumn('location', 'location_name')) {
            $payload['location_name'] = $name;
        }

        return $payload;
    }

    private function insertClassification(Request $request): void
    {
        $name = (string) $request->input('name', '');
        $lifeYears = $this->nullablePositiveInt($request->input('standard_useful_life_years', $request->input('standard_useful_life')));

        if ($this->hasColumn('classification', 'classification_code')) {
            $code = strtoupper(trim((string) $request->input('classification_code', $request->input('category_code', ''))));
            if ($code === '') {
                $code = $this->generateUniqueClassificationCode($name);
            }
            $payload = ['classification_name' => $name, 'classification_code' => $code];
            if ($this->hasColumn('classification', 'standard_useful_life_years')) {
                $payload['standard_useful_life_years'] = $lifeYears;
            }
            DB::table('classification')->insert($payload);

            return;
        }

        DB::table('classification')->insert([
            'classification_name' => $name,
            'standard_useful_life_years' => $lifeYears,
        ]);
    }

    private function updateClassification(Request $request, int $id): void
    {
        $name = (string) $request->input('name', '');
        $lifeYears = $this->nullablePositiveInt($request->input('standard_useful_life_years', $request->input('standard_useful_life')));

        if ($this->hasColumn('classification', 'classification_code')) {
            $code = strtoupper(trim((string) $request->input('classification_code', $request->input('category_code', ''))));
            if ($code === '') {
                $code = $this->generateUniqueClassificationCode($name, $id);
            }
            $payload = [
                'classification_name' => $name,
                'classification_code' => $code,
            ];
            if ($this->hasColumn('classification', 'standard_useful_life_years')) {
                $payload['standard_useful_life_years'] = $lifeYears;
            }
            DB::table('classification')->where('classification_id', $id)->update($payload);

            return;
        }

        DB::table('classification')->where('classification_id', $id)->update([
            'classification_name' => $name,
            'standard_useful_life_years' => $lifeYears,
        ]);
    }

    private function insertArticle(Request $request): void
    {
        $classificationId = $this->nullableInt($request->input('classification_id', $request->input('category_id')));
        $name = trim((string) $request->input('name', ''));
        if ($classificationId === null || $name === '') {
            throw new \RuntimeException('Classification and article name are required.');
        }

        DB::table('article')->insert([
            'classification_id' => $classificationId,
            'article_name' => $name,
            'is_active' => 1,
            'created_at' => now(),
        ]);
    }

    private function updateArticle(Request $request, int $id): string
    {
        $classificationId = $this->nullableInt($request->input('classification_id', $request->input('category_id')));
        $name = trim((string) $request->input('name', ''));
        if ($classificationId === null || $name === '') {
            throw new \RuntimeException('Classification and article name are required.');
        }

        $existingArticle = DB::table('article')
            ->where('article_id', $id)
            ->first(['article_id', 'classification_id', 'article_name', 'is_active']);

        if (!$existingArticle) {
            throw new \RuntimeException('Article not found.');
        }

        $mergeTarget = DB::table('article')
            ->where('article_id', '<>', $id)
            ->where('classification_id', $classificationId)
            ->whereRaw('LOWER(article_name) = ?', [mb_strtolower($name)])
            ->orderBy('article_id')
            ->first(['article_id', 'classification_id', 'article_name', 'is_active']);

        if ($mergeTarget) {
            DB::transaction(function () use ($id, $classificationId, $mergeTarget) {
                if (Schema::hasTable('asset') && Schema::hasColumn('asset', 'article_id')) {
                    $assetUpdate = ['article_id' => (int) $mergeTarget->article_id];
                    if (Schema::hasColumn('asset', 'classification_id')) {
                        $assetUpdate['classification_id'] = $classificationId;
                    }

                    DB::table('asset')
                        ->where('article_id', $id)
                        ->update($assetUpdate);
                }

                if (Schema::hasTable('asset_batch') && Schema::hasColumn('asset_batch', 'article_id')) {
                    $batchUpdate = ['article_id' => (int) $mergeTarget->article_id];
                    if (Schema::hasColumn('asset_batch', 'classification_id')) {
                        $batchUpdate['classification_id'] = $classificationId;
                    }

                    DB::table('asset_batch')
                        ->where('article_id', $id)
                        ->update($batchUpdate);
                }

                DB::table('article')
                    ->where('article_id', (int) $mergeTarget->article_id)
                    ->update(['is_active' => 1]);

                DB::table('article')->where('article_id', $id)->delete();
            });

            return 'Article merged successfully. Existing asset records now use the selected article.';
        }

        DB::table('article')->where('article_id', $id)->update([
            'classification_id' => $classificationId,
            'article_name' => $name,
            'is_active' => 1,
        ]);

        return 'Updated successfully';
    }

    private function insertUnitOfMeasure(Request $request): void
    {
        if (!Schema::hasTable('unit_of_measure')) {
            throw new \RuntimeException('Unit of measure table is not available.');
        }

        $name = $this->normalizeUnitName((string) $request->input('name', ''));
        if ($name === '') {
            throw new \RuntimeException('Unit of measure name is required.');
        }

        if ($this->unitOfMeasureNameExists($name)) {
            throw new \RuntimeException('Unit of measure already exists.');
        }

        DB::table('unit_of_measure')->insert([
            'unit_name' => $name,
        ]);
    }

    private function updateUnitOfMeasure(Request $request, int $id): void
    {
        if (!Schema::hasTable('unit_of_measure')) {
            throw new \RuntimeException('Unit of measure table is not available.');
        }

        $name = $this->normalizeUnitName((string) $request->input('name', ''));
        if ($name === '') {
            throw new \RuntimeException('Unit of measure name is required.');
        }

        if ($this->unitOfMeasureNameExists($name, $id)) {
            throw new \RuntimeException('Unit of measure already exists.');
        }

        DB::table('unit_of_measure')
            ->where('unit_of_measure_id', $id)
            ->update(['unit_name' => $name]);

    }

    private function deleteUnitOfMeasure(int $id): JsonResponse
    {
        if ($id <= 0 || !Schema::hasTable('unit_of_measure')) {
            return response()->json(['message' => 'Invalid type'], 400);
        }

        $assetUsage = Schema::hasColumn('asset', 'unit_of_measure_id')
            ? DB::table('asset')->where('unit_of_measure_id', $id)->count()
            : 0;
        $batchUsage = Schema::hasColumn('asset_batch', 'unit_of_measure_id')
            ? DB::table('asset_batch')->where('unit_of_measure_id', $id)->count()
            : 0;

        if ($assetUsage > 0 || $batchUsage > 0) {
            return response()->json([
                'message' => 'Delete failed. Unit of measure is already used by assets or batches.',
            ], 400);
        }

        try {
            DB::table('unit_of_measure')->where('unit_of_measure_id', $id)->delete();
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Delete failed. Unit of measure could not be removed.',
                'error' => $e->getMessage(),
            ], 400);
        }

        $this->flushDataManagementCaches();

        return response()->json(['message' => 'Deleted successfully']);
    }

    private function ensureTechnicianUserType(): int
    {
        return app(FundTechnicianPrerequisites::class)->requiredRoleId('Technician');
    }

    private function ensureTechnicianSpecializationColumn(): void
    {
        app(FundTechnicianPrerequisites::class)->assertTechnicianSchema();
    }

    private function technicianRows(): array
    {
        $technicianRoleId = $this->ensureTechnicianUserType();
        $specializationSelect = Schema::hasColumn('user', 'technician_specialization')
            ? 'u.technician_specialization'
            : "NULL AS technician_specialization";

        return DB::select("
            SELECT
                u.user_id AS technician_id,
                TRIM(CONCAT(COALESCE(u.first_name, ''), CASE WHEN u.last_name IS NULL OR u.last_name = '' THEN '' ELSE ' ' END, COALESCE(u.last_name, ''))) AS technician_name,
                u.contact_number,
                u.username,
                u.status_id,
                $specializationSelect
            FROM user u
            WHERE u.user_type_id = ?
               OR LOWER(COALESCE(u.position, '')) LIKE '%technician%'
            ORDER BY technician_name ASC
        ", [$technicianRoleId]);
    }

    private function insertTechnicianUser(Request $request, string $name): void
    {
        $name = trim($name);
        if ($name === '') {
            throw new \RuntimeException('Technician name is required.');
        }

        $parts = preg_split('/\s+/', $name) ?: [];
        $firstName = array_shift($parts) ?: $name;
        $lastName = trim(implode(' ', $parts));
        $username = $this->uniqueUsername($name);
        $specialization = $this->normalizedTechnicianSpecialization($request->input('technician_specialization'));

        $payload = [
            'username' => $username,
            'password' => Hash::make('technician123'),
            'first_name' => $firstName,
            'middle_name' => null,
            'last_name' => $lastName !== '' ? $lastName : null,
            'position' => 'Technician',
            'contact_number' => (string) $request->input('contact_number', ''),
            'email' => null,
            'user_type_id' => $this->ensureTechnicianUserType(),
            'status_id' => 16,
            'office_id' => null,
            'department_id' => null,
            'profile_image' => null,
        ];

        if (Schema::hasColumn('user', 'technician_specialization')) {
            $payload['technician_specialization'] = $specialization;
        }

        DB::transaction(function () use ($payload, $request) {
            DB::table('user_type')->where('user_type_id', 1)->lockForUpdate()->first();
            $id = DB::table('user')->insertGetId($payload);
            WorkflowAudit::record('Technician account created', $this->authenticatedUserId($request), [
                'target_user_id' => $id, ...AccountCredentialStatus::event('temporary', 'data_management.technician.create'),
            ]);
        });
    }

    private function updateTechnicianUser(Request $request, int $id, string $name): int
    {
        $name = trim($name);
        if ($name === '') {
            throw new \RuntimeException('Technician name is required.');
        }

        $parts = preg_split('/\s+/', $name) ?: [];
        $firstName = array_shift($parts) ?: $name;
        $lastName = trim(implode(' ', $parts));

        $payload = [
            'first_name' => $firstName,
            'last_name' => $lastName !== '' ? $lastName : null,
            'position' => 'Technician',
            'contact_number' => (string) $request->input('contact_number', ''),
            'user_type_id' => $this->ensureTechnicianUserType(),
        ];

        if (Schema::hasColumn('user', 'technician_specialization')) {
            $payload['technician_specialization'] = $this->normalizedTechnicianSpecialization($request->input('technician_specialization'));
        }

        return DB::table('user')->where('user_id', $id)->update($payload);
    }

    private function normalizedTechnicianSpecialization(mixed $value): ?string
    {
        $normalized = strtolower(trim((string) $value));

        return in_array($normalized, ['it', 'non_it'], true) ? $normalized : null;
    }

    private function uniqueUsername(string $name): string
    {
        $base = strtolower((string) preg_replace('/[^a-zA-Z0-9]+/', '_', trim($name)));
        $base = trim($base, '_') ?: 'technician';
        $candidate = $base;
        $suffix = 1;

        while (DB::table('user')->where('username', $candidate)->exists()) {
            $suffix++;
            $candidate = $base.$suffix;
        }

        return $candidate;
    }

    private function nullableInt(mixed $value): ?int
    {
        if ($value === '' || $value === null) {
            return null;
        }

        return (int) $value;
    }

    private function nullablePositiveInt(mixed $value): ?int
    {
        if ($value === '' || $value === null) {
            return null;
        }

        $number = (int) $value;
        if ($number <= 0) {
            return null;
        }

        return $number;
    }

    private function normalizeUnitName(string $name): string
    {
        return mb_substr(trim((string) preg_replace('/\s+/', ' ', $name)), 0, 50);
    }

    private function unitOfMeasureNameExists(string $name, ?int $ignoreId = null): bool
    {
        $query = DB::table('unit_of_measure')
            ->whereRaw('LOWER(unit_name) = ?', [mb_strtolower($name)]);

        if ($ignoreId !== null) {
            $query->where('unit_of_measure_id', '<>', $ignoreId);
        }

        return $query->exists();
    }

    private function generateUniqueClassificationCode(string $classificationName, ?int $ignoreClassificationId = null): string
    {
        $base = $this->createClassificationCodeBase($classificationName);
        $candidate = $base;
        $suffix = 2;

        while (true) {
            $query = DB::table('classification')->where('classification_code', $candidate);
            if ($ignoreClassificationId !== null) {
                $query->where('classification_id', '<>', $ignoreClassificationId);
            }

            if (!$query->exists()) {
                return $candidate;
            }

            $candidate = $base.$suffix;
            $suffix++;
        }
    }

    private function createClassificationCodeBase(string $name): string
    {
        $clean = preg_replace('/[^A-Za-z0-9 ]/', '', $name);
        $clean = trim((string) preg_replace('/\s+/', ' ', (string) $clean));
        if ($clean === '') {
            return 'CAT';
        }

        $words = explode(' ', $clean);
        if (count($words) >= 2) {
            $code = '';
            foreach ($words as $word) {
                if ($word !== '') {
                    $code .= strtoupper(substr($word, 0, 1));
                }
                if (strlen($code) >= 4) {
                    break;
                }
            }

            return substr($code, 0, 4);
        }

        return strtoupper(substr((string) preg_replace('/[^A-Za-z0-9]/', '', $clean), 0, 4)) ?: 'CAT';
    }

    private function hasColumn(string $table, string $column): bool
    {
        return Schema::hasTable($table) && Schema::hasColumn($table, $column);
    }

    private function canManageDataManagement(Request $request): bool
    {
        $userTypeId = $this->authenticatedUserTypeId($request);
        $normalizedUserType = $this->normalizedUserType($request);

        if ($userTypeId === 1 || $normalizedUserType === 'admin') {
            return true;
        }

        if (!$this->roleCan($request, 'assets.manage')) {
            return false;
        }

        $type = (string) ($request->input('type', $request->query('type', '')));
        $action = (string) $request->input('action', '');
        $assetReferenceTypes = [
            'article',
            'category',
            'classification',
            'fund',
            'location',
            'office',
            'supplier',
            'unit_of_measure',
        ];

        if ($request->isMethod('get')) {
            return in_array($type, $assetReferenceTypes, true);
        }

        return $action === 'add' && in_array($type, $assetReferenceTypes, true);
    }

    private function flushDataManagementCaches(): void
    {
        $this->bumpCacheVersion('data-management');
        $this->bumpCacheVersion('assets');
        $this->bumpCacheVersion('issuance');
        $this->bumpCacheVersion('reports');
    }

    private function cacheKey(string $key): string
    {
        return $key.':v'.$this->cacheVersion('data-management');
    }

    private function cacheVersion(string $prefix): int
    {
        return (int) Cache::get('cache_version:'.$prefix, 1);
    }

    private function bumpCacheVersion(string $prefix): void
    {
        $versionKey = 'cache_version:'.$prefix;
        Cache::add($versionKey, 1, now()->addDay());
        Cache::increment($versionKey);
    }
}
