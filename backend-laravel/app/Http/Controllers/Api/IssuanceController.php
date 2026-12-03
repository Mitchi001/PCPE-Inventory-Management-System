<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\IssuanceForm;
use App\Services\TransferRequestWorkflow;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class IssuanceController extends Controller
{
    private const ASSET_LIFECYCLE_ASSESSMENT_TABLE = 'asset_lifecycle_assessment';

    public function index(Request $request): JsonResponse
    {
        $authGuard = $this->ensureAuthenticated($request);
        if ($authGuard !== null) {
            return $authGuard;
        }

        if ($request->input('mode') === 'history') {
            $guard = $this->ensureCan($request, 'accountability.manage');
            if ($guard !== null) return $guard;
            $query = DB::table('accountability_document as ad')
                ->leftJoin('user as u', 'u.user_id', '=', 'ad.issued_to_user_id')
                ->select('ad.*', 'u.first_name', 'u.last_name');
            if ($request->filled('search')) {
                $term = '%'.$request->string('search')->toString().'%';
                $query->where(fn ($q) => $q->where('ad.accountability_reference_number', 'like', $term)->orWhere('u.first_name', 'like', $term)->orWhere('u.last_name', 'like', $term));
            }
            return response()->json($query->orderByDesc('ad.accountability_document_id')->paginate(min(50, max(10, (int) $request->input('per_page', 10)))));
        }

        if ($request->input('mode') === 'form') {
            $guard = $this->ensureCan($request, 'accountability.manage', 'Only Property Custodian can view issuance forms');
            if ($guard !== null) return $guard;
            $request->validate(['document_id' => 'required|integer|min:1']);
            return response()->json(app(IssuanceForm::class)->readForView((int) $request->input('document_id')));
        }

        if ($request->input('mode') === 'asset_photo') {
            $guard = $this->ensureCan($request, 'accountability.manage', 'Only Property Custodian can view transfer asset photos');
            if ($guard !== null) return $guard;
            $request->validate(['asset_id' => 'required|integer|min:1']);
            $asset = DB::table('asset')->where('asset_id', (int) $request->input('asset_id'))->first(['asset_id', 'asset_image']);
            if (!$asset) return response()->json(['message' => 'This asset record is no longer available.'], 404);
            return response()->json([
                'asset_id' => $asset->asset_id,
                'asset_image' => $asset->asset_image,
                'asset_image_url' => $this->assetImageUrl($request, $asset->asset_image),
            ]);
        }

        if ($request->input('mode') === 'generate_reference') {
            $managerGuard = $this->ensureCan($request, 'accountability.manage', 'Only Property Custodian can generate accountability references');
            if ($managerGuard !== null) {
                return $managerGuard;
            }

            return $this->generateReferenceResponse($request);
        }

        if ($request->filled('end_user_id')) {
            $requestedUserId = (int) $request->input('end_user_id');

            if ($requestedUserId <= 0) {
                return response()->json(['message' => 'Valid end_user_id is required'], 400);
            }

            if (!$this->isManager($request) && $requestedUserId !== $this->authenticatedUserId($request)) {
                return response()->json(['message' => 'You may only view your own accountability records'], 403);
            }

            return response()->json($this->endUserAssets($request, $requestedUserId));
        }

        if (!$this->isManager($request)) {
            return response()->json([
                'condition_rates' => DB::table('condition_rate')
                    ->select(['condition_rate_id', 'condition_label'])
                    ->orderBy('condition_rate_id')
                    ->get(),
            ]);
        }

        $payload = Cache::remember(
            $this->cacheKey('issuance:index'),
            now()->addSeconds(20),
            function () {
                return [
                    'issued' => $this->issuedAssets(),
                    'available' => $this->availableAssets(),
                    'users' => $this->issuableUsers(),
                    'offices' => DB::table('office')
                        ->select(['office_id', 'office_name'])
                        ->orderBy('office_name')
                        ->get(),
                    'condition_rates' => DB::table('condition_rate')
                        ->select(['condition_rate_id', 'condition_label'])
                        ->orderBy('condition_rate_id')
                        ->get(),
                    'classifications' => DB::table('classification')
                        ->select([
                            'classification_id',
                            'classification_name',
                            'classification_code',
                            'standard_useful_life_years',
                            DB::raw('classification_id AS category_id'),
                            DB::raw('classification_name AS category_name'),
                        ])
                        ->orderBy('classification_name')
                        ->get(),
                    'categories' => DB::table('classification')
                        ->select([
                            'classification_id',
                            'classification_name',
                            'classification_code',
                            'standard_useful_life_years',
                            DB::raw('classification_id AS category_id'),
                            DB::raw('classification_name AS category_name'),
                        ])
                        ->orderBy('classification_name')
                        ->get(),
                ];
            }
        );

        $payload['issued'] = array_map(function ($asset) use ($request) {
            $asset = clone $asset;
            $asset->asset_image_url = $this->assetImageUrl($request, $asset->asset_image ?? null);
            return $asset;
        }, $payload['issued']);

        return response()->json($payload);
    }

    public function store(Request $request): JsonResponse
    {
        $guard = $this->ensureCan($request, 'accountability.manage', 'Only Property Custodian can manage accountability records');
        if ($guard !== null) {
            return $guard;
        }

        return match ((string) $request->input('action', '')) {
            'issue' => $this->issue($request),
            'issue_bulk' => $this->issueBulk($request),
            'return' => $this->returnAsset($request),
            'transfer' => $this->transfer($request),
            default => response()->json(['message' => 'Invalid action'], 400),
        };
    }

    private function generateReferenceResponse(Request $request): JsonResponse
    {
        $referenceType = (string) $request->input('reference_type', 'PAR');
        $userId = (int) $request->input('user_id');
        if ($userId <= 0) {
            return response()->json(['message' => 'Valid user_id is required'], 400);
        }

        $generated = $this->buildAutoAccountabilityReference($referenceType, $userId);
        if ($generated === '') {
            return response()->json(['message' => 'Unable to generate reference for selected user'], 404);
        }

        return response()->json([
            'reference_type' => strtoupper(trim($referenceType)) === 'ICS' ? 'ICS' : 'PAR',
            'accountability_reference_number' => $generated,
        ]);
    }

    private function issuedAssets(): array
    {
        $hasTransfers = Schema::hasTable('asset_transfer_request');
        $transferFields = $hasTransfers ? 'tr.transfer_request_id AS open_transfer_request_id, tr.status AS open_transfer_status,' : '';
        $transferJoin = $hasTransfers ? 'LEFT JOIN asset_transfer_request tr ON tr.open_asset_id = a.asset_id' : '';
        return DB::select("
            SELECT a.asset_id,
                   a.property_number,
                   a.asset_image,
                   ar.article_name AS asset_name,
                   a.description AS asset_description,
                   a.fund_source,
                   a.asset_value,
                   a.office_id,
                   o.office_name,
                   a.classification_id AS category_id,
                   c.classification_name,
                   c.classification_name AS category_name,
                   i.date_issued,
                   i.issuance_id,
                   ad.accountability_document_id,
                   ad.reference_type,
                   ad.accountability_reference_number,
                   {$transferFields}
                   u.first_name,
                   u.last_name,
                   u.user_id
            FROM asset a
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN office o ON a.office_id = o.office_id
            JOIN issuance i ON a.asset_id = i.asset_id AND i.status_id = 2
            JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
            JOIN user u ON ad.issued_to_user_id = u.user_id
            {$transferJoin}
            WHERE a.status_id = 2
            ORDER BY i.date_issued DESC
        ");
    }

    private function availableAssets(): array
    {
        return DB::select("
            SELECT a.*,
                   COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure,
                   ar.article_name AS asset_name,
                   a.office_id,
                   o.office_name,
                   a.classification_id AS category_id,
                   c.classification_name,
                   c.classification_name AS category_name
            FROM asset a
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN unit_of_measure um ON a.unit_of_measure_id = um.unit_of_measure_id
            LEFT JOIN office o ON a.office_id = o.office_id
            WHERE a.status_id = 1
            ORDER BY ar.article_name ASC
        ");
    }

    private function issuableUsers(): array
    {
        return DB::select("
            SELECT u.user_id, u.first_name, u.last_name, u.position, u.office_id, o.office_name
            FROM user u
            JOIN user_type ut ON u.user_type_id = ut.user_type_id
            LEFT JOIN office o ON o.office_id = u.office_id
            WHERE ut.role = 'End User' AND u.status_id = 16
            ORDER BY u.last_name ASC, u.first_name ASC
        ");
    }

    private function endUserAssets(Request $request, int $endUserId): array
    {
        $hasAssetActualLife = $this->columnExists('asset', 'actual_useful_life');
        $snapshotTable = $this->resolveLifecycleSnapshotTable();
        $hasReplacementRules = $snapshotTable !== null;
        $hasMaintenanceLog = $this->tableExists('asset_maintenance_log');

        $lifeExprParts = [];
        if ($hasReplacementRules && $this->columnExists($snapshotTable, 'useful_life_years')) {
            $lifeExprParts[] = 'NULLIF(rrl.useful_life_years, 0)';
        }
        if ($hasAssetActualLife) {
            $lifeExprParts[] = 'CASE WHEN a.actual_useful_life > 0 THEN a.actual_useful_life END';
        }
        if ($this->columnExists('classification', 'standard_useful_life_years')) {
            $lifeExprParts[] = 'NULLIF(c.standard_useful_life_years, 0)';
        }
        $defaultLife = $this->tableExists('system_settings')
            ? DB::table('system_settings')->where('setting_key', 'default_useful_life_years')->value('setting_value') : null;
        $lifeExprParts[] = (string) max(1, (int) ($defaultLife ?? 5));
        $lifeExpr = 'COALESCE('.implode(', ', $lifeExprParts).')';
        $dateAddedExpression = $this->columnExists('asset', 'date_acquired')
            ? 'a.date_acquired'
            : ($this->columnExists('asset', 'created_at') ? 'DATE(a.created_at)' : 'NULL');

        $riskJoin = $hasReplacementRules
            ? 'LEFT JOIN '.$snapshotTable.' rrl ON a.asset_id = rrl.asset_id'
            : '';
        $maintenanceJoin = $hasMaintenanceLog
            ? "LEFT JOIN (
                    SELECT asset_id, MAX(maintenance_date) AS last_maintenance_date
                    FROM asset_maintenance_log
                    GROUP BY asset_id
               ) lm ON a.asset_id = lm.asset_id"
            : "LEFT JOIN (SELECT NULL AS asset_id, NULL AS last_maintenance_date) lm ON 1=0";
        $riskLevelSelect = $hasReplacementRules
            ? "COALESCE(rrl.risk_level, '') AS risk_level"
            : "'' AS risk_level";
        $assessmentFields = [];
        foreach (['triggered_rules_json', 'recommendation'] as $column) {
            $assessmentFields[] = $hasReplacementRules && $this->columnExists($snapshotTable, $column)
                ? "rrl.{$column}" : "NULL AS {$column}";
        }
        $assessmentSelect = implode(', ', $assessmentFields);
        $maintenanceCountSelect = $hasReplacementRules
            ? 'rrl.maintenance_count_12m'
            : 'NULL AS maintenance_count_12m';
        $lastCountSelect = $hasReplacementRules
            ? "COALESCE(rrl.last_physical_count_date, {$dateAddedExpression}) AS effective_last_count_date,
               rrl.last_physical_count_date"
            : "{$dateAddedExpression} AS effective_last_count_date,
               NULL AS last_physical_count_date";

        $assets = DB::select("
            SELECT a.asset_id,
                   a.property_number,
                   ar.article_name AS asset_name,
                   a.description,
                   a.fund_source,
                   a.asset_value,
                   COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure,
                   a.serial_number,
                   a.asset_image,
                   a.date_acquired,
                   {$dateAddedExpression} AS date_added,
                   a.classification_id AS category_id,
                   a.classification_id,
                   a.qr_code_string,
                   c.classification_name,
                   c.classification_name AS category_name,
                   cr.condition_label,
                   o.office_name,
                   o.department_id,
                   d.department_name,
                   COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), NULL) AS location_name,
                   COALESCE(NULLIF(l.location_name, ''), NULLIF(l.room_name, '')) AS room_name,
                   l.building,
                   s.supplier_name,
                   $lifeExpr AS useful_life_years,
                   i.issuance_id,
                   i.date_issued,
                   i.date_returned,
                   i.status_id,
                   a.status_id AS asset_status_id,
                   ast.status_label AS asset_status_label,
                   a.condition_rate_id AS current_condition_id,
                   current_cr.condition_label AS current_condition_label,
                   i.issued_condition_rate_id AS issued_condition_id,
                   i.returned_condition_rate_id AS returned_condition_id,
                   COALESCE(i.returned_condition_rate_id, i.issued_condition_rate_id, a.condition_rate_id) AS condition_id,
                   i.remarks,
                   ad.reference_type,
                   ad.accountability_reference_number,
                   $riskLevelSelect,
                   $assessmentSelect,
                   $maintenanceCountSelect,
                   $lastCountSelect,
                   lm.last_maintenance_date,
                   issuer.first_name AS issued_by_first_name,
                   issuer.last_name AS issued_by_last_name
            FROM issuance i
            JOIN asset a ON i.asset_id = a.asset_id
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN unit_of_measure um ON a.unit_of_measure_id = um.unit_of_measure_id
            JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            LEFT JOIN condition_rate cr ON COALESCE(i.returned_condition_rate_id, i.issued_condition_rate_id, a.condition_rate_id) = cr.condition_rate_id
            LEFT JOIN condition_rate current_cr ON a.condition_rate_id = current_cr.condition_rate_id
            LEFT JOIN status ast ON a.status_id = ast.status_id
            LEFT JOIN office o ON a.office_id = o.office_id
            LEFT JOIN department d ON o.department_id = d.department_id
            LEFT JOIN location l ON a.location_id = l.location_id
            $riskJoin
            $maintenanceJoin
            LEFT JOIN supplier s ON a.supplier_id = s.supplier_id
            LEFT JOIN user issuer ON ad.issued_by_user_id = issuer.user_id
            WHERE ad.issued_to_user_id = ?
              AND i.status_id IN (2, 3)
            ORDER BY COALESCE(i.date_returned, i.date_issued) DESC
        ", [$endUserId]);

        return collect($assets)
            ->map(function ($asset) use ($request) {
                $asset->asset_image_url = $this->assetImageUrl($request, $asset->asset_image ?? null);
                return $asset;
            })
            ->values()
            ->all();
    }

    private function issue(Request $request): JsonResponse
    {
        $assetId = (int) $request->input('asset_id');
        $issuedToUserId = (int) $request->input('user_id');
        $remarks = (string) $request->input('remarks', '');
        $accountabilityRef = trim((string) $request->input('accountability_reference_number', ''));
        $actorUserId = (int) $request->session()->get('user_id');

        if ($actorUserId <= 0) return response()->json(['message' => 'Unauthorized: Please log in again.'], 401);
        if ($assetId <= 0 || $issuedToUserId <= 0) return response()->json(['message' => 'User is required for issuance'], 400);

        $asset = DB::table('asset')->where('asset_id', $assetId)->first(['asset_value', 'condition_rate_id', 'status_id']);
        if (!$asset) return response()->json(['message' => 'Asset not found'], 404);
        if ((int) $asset->status_id !== 1) return response()->json(['message' => 'Asset is no longer available for issuance'], 409);

        $referenceType = ((float) ($asset->asset_value ?? 0) < 50000) ? 'ICS' : 'PAR';
        if ($accountabilityRef === '') $accountabilityRef = $this->buildAutoAccountabilityReference($referenceType, $issuedToUserId);
        if ($accountabilityRef === '') return response()->json(['message' => 'Accountability reference number is required'], 400);

        try {
            $documentId = DB::transaction(function () use ($referenceType, $accountabilityRef, $issuedToUserId, $actorUserId, $remarks, $assetId, $asset) {
                $asset = DB::table('asset')->where('asset_id', $assetId)->lockForUpdate()->first();
                abort_unless($asset && (int) $asset->status_id === 1, 409, 'Asset is no longer available for issuance.');
                [$documentId, $documentErr] = $this->resolveAccountabilityDocumentId($referenceType, $accountabilityRef, $issuedToUserId, $actorUserId, $remarks);
                if ($documentErr !== null || $documentId <= 0) {
                    throw new \RuntimeException($documentErr ?: 'Failed to resolve accountability document');
                }

                $nextConditionRateId = $this->conditionRateIdAfterIssuance($asset->condition_rate_id ?? null);

                DB::table('issuance')->insert([
                    'accountability_document_id' => $documentId,
                    'date_issued' => now(),
                    'remarks' => $remarks !== '' ? $remarks : null,
                    'transaction_type_id' => 1,
                    'issued_condition_rate_id' => $nextConditionRateId,
                    'status_id' => 2,
                    'asset_id' => $assetId,
                ]);

                DB::table('asset')->where('asset_id', $assetId)->update([
                    'status_id' => 2,
                    'condition_rate_id' => $nextConditionRateId,
                ]);
                app(IssuanceForm::class)->captureNewDocument($documentId);
                return $documentId;
            });
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e) {
            return response()->json(['message' => $e->getMessage()], $e->getStatusCode());
        } catch (\Throwable $e) {
            report($e);
            return response()->json(['message' => 'Unable to save accountability records. Please retry.'], 500);
        }
        $this->flushIssuanceCaches();

        return response()->json(['message' => 'Issuance successful', 'reference_type' => $referenceType, 'document_ids' => [$documentId]]);
    }

    private function issueBulk(Request $request): JsonResponse
    {
        $issuedToUserId = (int) $request->input('user_id');
        $remarks = (string) $request->input('remarks', '');
        $accountabilityRefIcs = trim((string) $request->input('accountability_reference_number_ics', ''));
        $accountabilityRefPar = trim((string) $request->input('accountability_reference_number_par', ''));
        $assetIds = collect($request->input('asset_ids', []))->map(fn ($id) => (int) $id)->filter(fn ($id) => $id > 0)->unique()->values();
        $actorUserId = (int) $request->session()->get('user_id');

        if ($actorUserId <= 0) return response()->json(['message' => 'Unauthorized: Please log in again.'], 401);
        if ($issuedToUserId <= 0) return response()->json(['message' => 'User is required for issuance'], 400);
        if ($assetIds->isEmpty()) return response()->json(['message' => 'At least one asset is required'], 400);

        $assets = DB::table('asset')->whereIn('asset_id', $assetIds)->get(['asset_id', 'asset_value', 'condition_rate_id', 'status_id'])->keyBy('asset_id');
        if ($assets->count() !== $assetIds->count()) return response()->json(['message' => 'Some selected assets do not exist'], 400);
        foreach ($assetIds as $id) {
            if ((int) $assets[$id]->status_id !== 1) return response()->json(['message' => 'One or more selected assets are no longer available'], 409);
        }

        $icsCount = 0;
        $parCount = 0;
        foreach ($assetIds as $id) {
            (((float) ($assets[$id]->asset_value ?? 0) < 50000) ? $icsCount++ : $parCount++);
        }

        if ($icsCount > 0 && $accountabilityRefIcs === '') $accountabilityRefIcs = $this->buildAutoAccountabilityReference('ICS', $issuedToUserId);
        if ($parCount > 0 && $accountabilityRefPar === '') $accountabilityRefPar = $this->buildAutoAccountabilityReference('PAR', $issuedToUserId);
        if ($icsCount > 0 && $accountabilityRefIcs === '') return response()->json(['message' => 'ICS reference number is required for selected ICS assets'], 400);
        if ($parCount > 0 && $accountabilityRefPar === '') return response()->json(['message' => 'PAR reference number is required for selected PAR assets'], 400);

        try {
            $documentIds = DB::transaction(function () use ($icsCount, $parCount, $accountabilityRefIcs, $accountabilityRefPar, $issuedToUserId, $actorUserId, $remarks, $assetIds, $assets) {
                $assets = DB::table('asset')->whereIn('asset_id', $assetIds)->orderBy('asset_id')->lockForUpdate()->get()->keyBy('asset_id');
                foreach ($assetIds as $id) abort_unless(isset($assets[$id]) && (int) $assets[$id]->status_id === 1, 409, 'An asset is no longer available for issuance.');
                $icsDocumentId = 0;
                $parDocumentId = 0;

                if ($icsCount > 0) {
                    [$icsDocumentId, $icsErr] = $this->resolveAccountabilityDocumentId('ICS', $accountabilityRefIcs, $issuedToUserId, $actorUserId, $remarks);
                    if ($icsErr !== null || $icsDocumentId <= 0) throw new \RuntimeException($icsErr ?: 'Failed to resolve ICS accountability document');
                }
                if ($parCount > 0) {
                    [$parDocumentId, $parErr] = $this->resolveAccountabilityDocumentId('PAR', $accountabilityRefPar, $issuedToUserId, $actorUserId, $remarks);
                    if ($parErr !== null || $parDocumentId <= 0) throw new \RuntimeException($parErr ?: 'Failed to resolve PAR accountability document');
                }

                foreach ($assetIds as $id) {
                    $asset = $assets[$id];
                    $referenceType = ((float) ($asset->asset_value ?? 0) < 50000) ? 'ICS' : 'PAR';
                    $documentId = $referenceType === 'ICS' ? $icsDocumentId : $parDocumentId;
                    $conditionId = $this->conditionRateIdAfterIssuance($asset->condition_rate_id ?? null);

                    DB::table('issuance')->insert([
                        'accountability_document_id' => $documentId,
                        'date_issued' => now(),
                        'remarks' => $remarks !== '' ? $remarks : null,
                        'transaction_type_id' => 1,
                        'issued_condition_rate_id' => $conditionId,
                        'status_id' => 2,
                        'asset_id' => $id,
                    ]);
                    DB::table('asset')->where('asset_id', $id)->update([
                        'status_id' => 2,
                        'condition_rate_id' => $conditionId,
                    ]);
                }
                $ids = array_values(array_filter([$icsDocumentId, $parDocumentId]));
                foreach ($ids as $id) app(IssuanceForm::class)->captureNewDocument($id);
                return $ids;
            });
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e) {
            return response()->json(['message' => $e->getMessage()], $e->getStatusCode());
        } catch (\Throwable $e) {
            report($e);
            return response()->json(['message' => 'Unable to save accountability records. Please retry.'], 500);
        }
        $this->flushIssuanceCaches();

        return response()->json([
            'message' => 'Bulk issuance successful',
            'issued_total' => $assetIds->count(),
            'document_ids' => $documentIds,
            'ics_count' => $icsCount,
            'par_count' => $parCount,
            'ics_reference_number' => $icsCount > 0 ? $accountabilityRefIcs : null,
            'par_reference_number' => $parCount > 0 ? $accountabilityRefPar : null,
        ]);
    }

    private function returnAsset(Request $request): JsonResponse
    {
        return response()->json([
            'message' => 'Submit and approve a return request, then record physical receipt in Return Requests. Direct returns cannot bypass inspection.',
            'next_action' => 'return_request',
        ], 409);
    }

    private function conditionRateIdAfterIssuance(mixed $conditionRateId): int
    {
        $currentConditionRateId = (int) ($conditionRateId ?? 0);

        return $currentConditionRateId === 1 ? 2 : max(1, $currentConditionRateId);
    }

    private function transfer(Request $request): JsonResponse
    {
        $request->validate([
            'asset_id' => 'required|integer|min:1',
            'new_user_id' => 'required|integer|min:1',
            'transfer_request_id' => 'nullable|integer|min:1',
            'current_issuance_id' => 'nullable|integer|min:1',
            'reference_type' => 'nullable|in:ICS,PAR',
            'accountability_reference_number_transfer' => 'required|string|max:100',
            'handover_confirmed' => 'accepted',
            'remarks' => ($request->filled('transfer_request_id') ? 'nullable' : 'required').'|string|max:4000',
        ], [
            'handover_confirmed.accepted' => 'Confirm that physical handover and the required accountability documentation are complete.',
            'remarks.required' => 'Enter the reason for this transfer.',
        ]);
        $assetId = (int) $request->input('asset_id');
        $toUserId = (int) $request->input('new_user_id');
        $remarks = trim((string) $request->input('remarks', ''));
        $transferRequestId = (int) $request->input('transfer_request_id');
        $expectedIssuanceId = (int) $request->input('current_issuance_id');
        $expectedReferenceType = $request->input('reference_type');
        $transferAccountabilityRef = trim((string) $request->input('accountability_reference_number_transfer', ''));
        $actorUserId = (int) $request->session()->get('user_id');

        if ($actorUserId <= 0) return response()->json(['message' => 'Unauthorized: Please log in again.'], 401);
        if ($assetId <= 0 || $toUserId <= 0) return response()->json(['message' => 'New user is required for transfer'], 400);
        if ($transferAccountabilityRef === '') return response()->json(['message' => 'New accountability reference number is required for transfer'], 400);

        $current = DB::selectOne("
            SELECT i.issuance_id, i.accountability_document_id, ad.reference_type
            FROM issuance i
            JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
            WHERE i.asset_id = ?
              AND i.status_id = 2
            ORDER BY i.date_issued DESC
            LIMIT 1
        ", [$assetId]);
        if (!$current) return response()->json(['message' => 'No active issuance found for this asset'], 404);

        try {
            $documentId = DB::transaction(function () use ($transferAccountabilityRef, $toUserId, $actorUserId, $remarks, $assetId, $current, $transferRequestId, $expectedIssuanceId, $expectedReferenceType) {
                $asset = DB::table('asset')->where('asset_id', $assetId)->lockForUpdate()->first();
                abort_unless($asset && (int) $asset->status_id === 2, 409, 'Asset is no longer issued.');
                $current = DB::table('issuance')->where('issuance_id', $current->issuance_id)->lockForUpdate()->first();
                abort_unless($current && (int) $current->status_id === 2, 409, 'This issuance is no longer active.');
                abort_if($expectedIssuanceId > 0 && $expectedIssuanceId !== (int) $current->issuance_id, 409, 'Accountability changed while this dialog was open. Close it, refresh the issuance list, and review the current holder.');
                $currentDocument = DB::table('accountability_document')->where('accountability_document_id', $current->accountability_document_id)->lockForUpdate()->first();
                abort_unless($currentDocument, 409, 'Current accountability document is unavailable. Refresh the issuance list before transferring.');
                $referenceType = $currentDocument->reference_type === 'ICS' ? 'ICS' : 'PAR';
                abort_if($expectedReferenceType !== null && $expectedReferenceType !== $referenceType, 409, 'The accountability document type changed. Refresh the issuance list and review the transfer again.');
                app(IssuanceForm::class)->assertTransferSnapshot((int) $current->accountability_document_id);
                $fromUserId = (int) $currentDocument->issued_to_user_id;
                $transferRequest = null;
                if ($transferRequestId > 0) {
                    $transferRequest = DB::table('asset_transfer_request')->where('transfer_request_id', $transferRequestId)->lockForUpdate()->first();
                    abort_unless($transferRequest && $transferRequest->status === 'approved', 409, 'An approved, uncompleted transfer request is required.');
                    abort_unless((int) $transferRequest->asset_id === $assetId && (int) $transferRequest->current_issuance_id === (int) $current->issuance_id && (int) $transferRequest->requested_by === $fromUserId && (int) $transferRequest->proposed_recipient_id === $toUserId, 409, 'Transfer details no longer match the approved request.');
                } else {
                    TransferRequestWorkflow::ensureNoOpenRequest($assetId);
                }
                TransferRequestWorkflow::eligible($assetId, $toUserId, $fromUserId);

                [$documentId, $docErr] = $this->resolveAccountabilityDocumentId($referenceType, $transferAccountabilityRef, $toUserId, $actorUserId, $remarks);
                abort_if($docErr !== null || $documentId <= 0, 422, $docErr ?: 'Enter a valid new accountability reference.');

                $transferredAt = now();
                $transferId = DB::table('asset_transfer_logs')->insertGetId([
                    'asset_id' => $assetId,
                    'transfer_from' => $fromUserId,
                    'transfer_to' => $toUserId,
                    'remarks' => $remarks,
                    'transfer_date' => $transferredAt,
                    'created_at' => $transferredAt,
                    'updated_at' => $transferredAt,
                ]);

                DB::table('issuance')->where('issuance_id', $current->issuance_id)->update([
                    'status_id' => 3, 'date_returned' => now(),
                ]);
                DB::table('issuance')->insert([
                    'asset_id' => $assetId, 'accountability_document_id' => $documentId,
                    'date_issued' => now(), 'status_id' => 2, 'transaction_type_id' => 4,
                    'issued_condition_rate_id' => $asset->condition_rate_id,
                    'remarks' => $remarks ?: null,
                ]);
                app(IssuanceForm::class)->captureNewDocument($documentId);
                if ($transferRequest) {
                    DB::table('asset_transfer_request')->where('transfer_request_id', $transferRequestId)->update([
                        'status' => 'completed', 'open_asset_id' => null, 'completed_transfer_id' => $transferId,
                        'completed_document_id' => $documentId, 'completed_at' => now(), 'updated_at' => now(),
                    ]);
                    TransferRequestWorkflow::record($transferRequest, $actorUserId, 'completed');
                }
                return $documentId;
            });
        } catch (\Symfony\Component\HttpKernel\Exception\HttpExceptionInterface $e) {
            $error = ['message' => $e->getMessage()];
            if ($e->getStatusCode() === 409 && Schema::hasTable('asset_transfer_request')) {
                $openRequestId = DB::table('asset_transfer_request')->where('open_asset_id', $assetId)->value('transfer_request_id');
                if ($openRequestId) $error['transfer_request_id'] = $openRequestId;
            }
            return response()->json($error, $e->getStatusCode());
        } catch (\Throwable $e) {
            report($e);
            return response()->json(['message' => 'Unable to save accountability records. Please retry.'], 500);
        }

        $this->flushIssuanceCaches();
        return response()->json(['message' => 'Transfer successful', 'document_ids' => [$documentId]]);
    }

    private function resolveAccountabilityDocumentId(string $referenceType, string $referenceNumber, int $issuedToUserId, int $issuedByUserId, string $remarks): array
    {
        $recipient = DB::table('user')->where('user_id', $issuedToUserId)->lockForUpdate()->first();
        abort_unless($recipient, 422, 'Recipient not found.');
        if (isset($recipient->status_id)) abort_unless((int) $recipient->status_id === 16, 422, 'Recipient must be active.');
        $existing = DB::table('accountability_document')
            ->where('reference_type', $referenceType)
            ->where('accountability_reference_number', $referenceNumber)
            ->first(['accountability_document_id', 'issued_to_user_id']);

        if ($existing) {
            if ((int) $existing->issued_to_user_id !== $issuedToUserId) return [0, 'Accountability reference number already exists for another person'];
            return [0, 'This reference already exists. Use a new reference for this issuance.'];
        }

        $documentId = DB::table('accountability_document')->insertGetId([
            'reference_type' => $referenceType,
            'accountability_reference_number' => $referenceNumber,
            'issued_to_user_id' => $issuedToUserId,
            'issued_by_user_id' => $issuedByUserId,
            'date_issued' => now(),
            'remarks' => $remarks !== '' ? $remarks : null,
        ]);

        return [$documentId, null];
    }

    private function buildAutoAccountabilityReference(string $referenceType, int $issuedToUserId): string
    {
        $safeType = strtoupper(trim($referenceType)) === 'ICS' ? 'ICS' : 'PAR';
        if ($issuedToUserId <= 0) return '';

        $user = DB::table('user')->where('user_id', $issuedToUserId)->first(['first_name', 'last_name']);
        if (!$user) return '';

        $lastName = $this->normalizeReferenceToken((string) ($user->last_name ?? ''));
        $firstName = trim((string) ($user->first_name ?? ''));
        $firstInitial = $firstName !== '' ? strtoupper(substr($firstName, 0, 1)) : 'X';
        $existingTotal = (int) DB::table('accountability_document')->where('issued_to_user_id', $issuedToUserId)->count();

        return sprintf('%s-%s-%s-%s-%02d', $safeType, $lastName, $firstInitial, date('Y'), $existingTotal + 1);
    }

    private function normalizeReferenceToken(string $value): string
    {
        $upper = strtoupper(trim($value));
        $clean = preg_replace('/[^A-Z0-9]+/', '', $upper);
        return $clean !== '' ? $clean : 'UNKNOWN';
    }

    private function tableExists(string $tableName): bool
    {
        return Schema::hasTable($tableName);
    }

    private function resolveLifecycleSnapshotTable(): ?string
    {
        return Schema::hasTable(self::ASSET_LIFECYCLE_ASSESSMENT_TABLE) ? self::ASSET_LIFECYCLE_ASSESSMENT_TABLE : null;
    }

    private function columnExists(string $tableName, string $columnName): bool
    {
        return Schema::hasColumn($tableName, $columnName);
    }

    private function assetImageUrl(Request $request, mixed $fileName): ?string
    {
        $fileName = trim((string) ($fileName ?? ''));
        if ($fileName === '') {
            return null;
        }

        return sprintf(
            '%s://%s/PCPE-Inventory-Management-System/uploads/asset_images/%s',
            $request->getScheme(),
            $request->getHost(),
            rawurlencode($fileName)
        );
    }

    private function flushIssuanceCaches(): void
    {
        $this->bumpCacheVersion('issuance');
        $this->bumpCacheVersion('assets');
        $this->bumpCacheVersion('dashboard');
        $this->bumpCacheVersion('alerts');
        $this->bumpCacheVersion('reports');
    }

    private function cacheKey(string $key): string
    {
        return $key.':v'.$this->cacheVersion(strtok($key, ':') ?: $key);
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
