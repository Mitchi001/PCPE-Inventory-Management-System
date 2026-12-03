<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AssetsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $guard = $this->ensureCan($request, 'assets.manage', 'Only Property Custodian can access asset records');
        if ($guard !== null) {
            return $guard;
        }

        $this->ensureRegistrationInspectionInfrastructure();

        $payload = Cache::remember(
            $this->cacheKey('assets:index'),
            now()->addSeconds(30),
            function () {
                $hasInspectionAssignments = Schema::hasTable('inspection_assignment');
                $hasInspectionRecords = Schema::hasTable('inspection_record');
                $activeInspectionStatus = $hasInspectionAssignments
                    ? "(SELECT ia.status FROM inspection_assignment ia WHERE ia.asset_id = a.asset_id AND ia.status IN ('Pending', 'Assigned', 'In Progress', 'Returned for Clarification') ORDER BY ia.assigned_date DESC, ia.inspection_assignment_id DESC LIMIT 1)"
                    : "NULL";
                $activeInspectionId = $hasInspectionAssignments
                    ? "(SELECT ia.inspection_assignment_id FROM inspection_assignment ia WHERE ia.asset_id = a.asset_id AND ia.status IN ('Pending', 'Assigned', 'In Progress', 'Returned for Clarification') ORDER BY ia.assigned_date DESC, ia.inspection_assignment_id DESC LIMIT 1)"
                    : "NULL";
                $latestInspectionDate = $hasInspectionRecords
                    ? "(SELECT ir.inspection_date FROM inspection_record ir WHERE ir.asset_id = a.asset_id ORDER BY ir.inspection_date DESC, ir.inspection_id DESC LIMIT 1)"
                    : "NULL";
                $latestInspectionFindings = $hasInspectionRecords
                    ? "(SELECT ir.findings FROM inspection_record ir WHERE ir.asset_id = a.asset_id ORDER BY ir.inspection_date DESC, ir.inspection_id DESC LIMIT 1)"
                    : "NULL";
                $latestInspectionCondition = $hasInspectionRecords
                    ? "(SELECT cr2.condition_label FROM inspection_record ir LEFT JOIN condition_rate cr2 ON ir.observed_condition_rate_id = cr2.condition_rate_id WHERE ir.asset_id = a.asset_id ORDER BY ir.inspection_date DESC, ir.inspection_id DESC LIMIT 1)"
                    : "NULL";

                return [
                    'assets' => $this->assetIndexRows(null, $activeInspectionId, $activeInspectionStatus, $latestInspectionDate, $latestInspectionCondition, $latestInspectionFindings),
                    'registration_assets' => $this->assetIndexRows(['Pending Inspection', 'Ready for Tagging', 'Returned for Correction'], $activeInspectionId, $activeInspectionStatus, $latestInspectionDate, $latestInspectionCondition, $latestInspectionFindings),
                    'classifications' => $this->classificationOptions(),
                    'articles' => $this->articleOptions(),
                    'unit_measures' => $this->unitOfMeasureOptions(),
                    'fund_sources' => $this->fundSourceOptions(),
                    'suppliers' => DB::table('supplier')->get(),
                    'offices' => $this->officeOptions(),
                    'locations' => $this->locationOptions(),
                    'deliveries' => DB::table('delivery as d')
                        ->leftJoin('supplier as s', 'd.supplier_id', '=', 's.supplier_id')
                        ->select([
                            'd.delivery_id',
                            'd.delivery_code',
                            'd.po_number',
                            'd.invoice_number',
                            'd.date_received',
                            'd.supplier_id',
                            's.supplier_name',
                        ])
                        ->orderByDesc('d.delivery_id')
                        ->limit(200)
                        ->get(),
                ];
            }
        );

        $assets = collect($payload['assets'] ?? []);
        $registrationAssets = collect($payload['registration_assets'] ?? []);
        $allVisibleAssets = $assets->merge($registrationAssets);
        $componentsByAsset = collect();

        if (Schema::hasTable('asset_component') && $allVisibleAssets->isNotEmpty()) {
            $componentsByAsset = DB::table('asset_component')
                ->whereIn('asset_id', $allVisibleAssets->pluck('asset_id')->filter()->unique()->values())
                ->orderBy('asset_component_id')
                ->get()
                ->map(function ($component) use ($request) {
                    $component->component_image_url = $this->assetImageUrl($request, $component->component_image ?? null);
                    return $component;
                })
                ->groupBy('asset_id');
        }

        $payload['assets'] = $assets
            ->map(function ($asset) use ($request) {
                $asset->asset_image_url = $this->assetImageUrl($request, $asset->asset_image ?? null);
                $asset->components = [];
                return $asset;
            })
            ->map(function ($asset) use ($componentsByAsset) {
                $asset->components = ($componentsByAsset->get($asset->asset_id) ?? collect())->values();
                return $asset;
            })
            ->values();
        $payload['registration_assets'] = $registrationAssets
            ->map(function ($asset) use ($request) {
                $asset->asset_image_url = $this->assetImageUrl($request, $asset->asset_image ?? null);
                $asset->components = [];
                return $asset;
            })
            ->map(function ($asset) use ($componentsByAsset) {
                $asset->components = ($componentsByAsset->get($asset->asset_id) ?? collect())->values();
                return $asset;
            })
            ->values();

        // Disposal is an archive state, not an active inventory entry.
        $payload['archived_assets'] = collect($payload['assets'])->merge($payload['registration_assets'])
            ->filter(fn ($asset) => (int) $asset->status_id === 7)->unique('asset_id')->values();
        $payload['assets'] = collect($payload['assets'])->reject(fn ($asset) => (int) $asset->status_id === 7)->values();
        $payload['registration_assets'] = collect($payload['registration_assets'])->reject(fn ($asset) => (int) $asset->status_id === 7)->values();

        return response()->json($payload);
    }

    private function assetIndexRows(?array $registrationStatuses, string $activeInspectionId, string $activeInspectionStatus, string $latestInspectionDate, string $latestInspectionCondition, string $latestInspectionFindings)
    {
        $query = DB::table('asset as a')
            ->leftJoin('unit_of_measure as um', 'a.unit_of_measure_id', '=', 'um.unit_of_measure_id')
            ->leftJoin('classification as c', 'a.classification_id', '=', 'c.classification_id')
            ->leftJoin('article as ar', 'a.article_id', '=', 'ar.article_id')
            ->leftJoin('supplier as s', 'a.supplier_id', '=', 's.supplier_id')
            ->leftJoin('asset_batch as b', 'a.asset_batch_id', '=', 'b.asset_batch_id')
            ->leftJoin('office as o', 'a.office_id', '=', 'o.office_id')
            ->leftJoin('department as d', 'o.department_id', '=', 'd.department_id')
            ->leftJoin('location as l', 'a.location_id', '=', 'l.location_id')
            ->leftJoin('condition_rate as cr', 'a.condition_rate_id', '=', 'cr.condition_rate_id')
            ->leftJoin('issuance as active_issue', function ($join) {
                $join->on('active_issue.issuance_id', '=', DB::raw('(
                    SELECT i2.issuance_id
                    FROM issuance i2
                    WHERE i2.asset_id = a.asset_id
                      AND i2.status_id = 2
                    ORDER BY COALESCE(i2.date_issued, NOW()) DESC, i2.issuance_id DESC
                    LIMIT 1
                )'));
            })
            ->leftJoin('accountability_document as ad', 'active_issue.accountability_document_id', '=', 'ad.accountability_document_id')
            ->leftJoin('user as holder', 'ad.issued_to_user_id', '=', 'holder.user_id');

        if ($registrationStatuses === null) {
            $query->where(function ($statusQuery) {
                $statusQuery->whereNull('a.registration_status')
                    ->orWhere('a.registration_status', 'Registered')
                    ->orWhere('a.status_id', 7);
            });
        } else {
            $query->whereIn('a.registration_status', $registrationStatuses);
        }

        return $query->select([
            'a.*',
            DB::raw("COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure"),
            DB::raw('ar.article_name AS asset_name'),
            DB::raw('a.classification_id AS category_id'),
            'c.classification_name',
            DB::raw('c.classification_name AS category_name'),
            'c.standard_useful_life_years',
            'ar.article_name',
            's.supplier_name',
            'b.batch_code',
            'o.office_name',
            'o.department_id',
            'd.department_name',
            DB::raw("NULLIF(TRIM(CONCAT(COALESCE(holder.first_name, ''), ' ', COALESCE(holder.last_name, ''))), '') AS current_holder_name"),
            'ad.accountability_reference_number AS current_reference_number',
            'active_issue.date_issued AS current_date_issued',
            'cr.condition_label',
            DB::raw("$activeInspectionId AS active_inspection_assignment_id"),
            DB::raw("$activeInspectionStatus AS active_inspection_status"),
            DB::raw("$latestInspectionDate AS latest_inspection_date"),
            DB::raw("$latestInspectionCondition AS latest_inspection_condition"),
            DB::raw("$latestInspectionFindings AS latest_inspection_findings"),
            DB::raw("COALESCE(NULLIF(l.location_name, ''), NULLIF(l.room_name, '')) AS room_name"),
            'l.building',
            DB::raw("COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), NULL) AS location_name"),
        ])
            ->orderByDesc('a.asset_id')
            ->get();
    }

    public function store(Request $request): JsonResponse
    {
        $guard = $this->ensureCan($request, 'assets.manage', 'Only Property Custodian can manage asset records');
        if ($guard !== null) {
            return $guard;
        }

        $action = (string) $request->input('action', '');
        if ($request->filled('asset_id') && DB::table('asset')->where('asset_id', (int) $request->input('asset_id'))->where('status_id', 7)->exists()) {
            return response()->json(['message' => 'Disposed assets are archived and read-only. Their records cannot be edited or deleted.'], 409);
        }

        return match ($action) {
            'delete' => $this->delete($request),
            'save' => $this->save($request),
            'receive_batch' => $this->receiveBatch($request),
            default => response()->json(['message' => 'Invalid action'], 400),
        };
    }

    private function delete(Request $request): JsonResponse
    {
        $assetId = (int) $request->input('asset_id');

        DB::table('asset')->where('asset_id', $assetId)->delete();
        $this->flushAssetCaches();

        return response()->json(['message' => 'Asset deleted!']);
    }

    private function save(Request $request): JsonResponse
    {
        $propertyNumber = (string) $request->input('property_number', '');
        $description = (string) $request->input('description', '');
        $classificationId = $request->filled('classification_id')
            ? (int) $request->input('classification_id')
            : ($request->filled('category_id') ? (int) $request->input('category_id') : null);
        $articleId = $request->filled('article_id') ? (int) $request->input('article_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int) $request->input('supplier_id') : null;
        $officeId = $request->filled('office_id') ? (int) $request->input('office_id') : null;
        $locationId = $request->filled('location_id') ? (int) $request->input('location_id') : null;
        $assignmentType = $this->locationAssignmentType($request);
        $fundSource = $this->normalizeFundSource($request->input('fund_source'));
        $assetValueInput = $request->input('asset_value', $request->input('unit_value'));
        $assetValue = $this->nullableFloat($assetValueInput);
        [$unitOfMeasureId] = $this->resolveUnitOfMeasurePayload(
            $request->input('unit_of_measure_id'),
            $request->input('unit_of_measure')
        );
        $dateAcquired = (string) $request->input('date_acquired', '');
        $serialNumber = $this->nullableString($request->input('serial_number'));
        $qrCodeString = (string) $request->input('qr_code_string', $propertyNumber);
        [$articleId, $classificationId, $assetName] = $this->resolveArticlePayload(
            $articleId,
            $classificationId,
            (string) $request->input('asset_name', '')
        );
        try {
            $assetImage = $this->storeAssetImage($request);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }

        if ($assetName === '') {
            return response()->json(['message' => 'Article is required.'], 400);
        }

        if ($fundSource === null) {
            return response()->json(['message' => 'Fund is required.'], 400);
        }

        if ($serialNumber !== null) {
            $duplicateSerialQuery = DB::table('asset')->where('serial_number', $serialNumber);
            if ($request->filled('asset_id')) {
                $duplicateSerialQuery->where('asset_id', '!=', (int) $request->input('asset_id'));
            }
            if ($duplicateSerialQuery->exists()) {
                return response()->json(['message' => 'Serial number already exists.'], 400);
            }
        }

        if ($officeId !== null && !DB::table('office')->where('office_id', $officeId)->exists()) {
            return response()->json(['message' => 'Selected office does not exist.'], 400);
        }

        try {
            [$officeId, $locationId] = $this->resolveLocationAssignment($officeId, $locationId);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }

        $payload = [
            'property_number' => $propertyNumber,
            'description' => $description,
            'classification_id' => $classificationId,
            'article_id' => $articleId,
            'fund_source' => $fundSource,
            'supplier_id' => $supplierId,
            'asset_value' => $assetValue,
            'unit_of_measure_id' => $unitOfMeasureId,
            'date_acquired' => $dateAcquired,
            'qr_code_string' => $qrCodeString,
            'serial_number' => $serialNumber,
            'office_id' => $officeId,
            'location_id' => $locationId,
        ];

        if ($assignmentType !== null) $payload['location_assignment_type'] = $assignmentType;

        if ($assetImage !== null && Schema::hasColumn('asset', 'asset_image')) {
            $payload['asset_image'] = $assetImage;
        }

        if ($request->filled('asset_id')) {
            $this->ensureRegistrationInspectionInfrastructure();
            $assetId = (int) $request->input('asset_id');
            $payload['registration_status'] = 'Registered';
            DB::table('asset')->where('asset_id', $assetId)->update($payload);
            $this->flushAssetCaches();

            return response()->json(['message' => 'Asset Updated!']);
        }

        $this->ensureRegistrationInspectionInfrastructure();
        $payload['status_id'] = 1;
        $payload['registration_status'] = 'Registered';
        $payload['registration_requested_by_user_id'] = $this->authenticatedUserId($request);
        $payload['registration_submitted_at'] = now();
        if (Schema::hasColumn('asset', 'condition_rate_id')) {
            $payload['condition_rate_id'] = 1;
        }
        if (Schema::hasColumn('asset', 'actual_useful_life')) {
            $payload['actual_useful_life'] = $this->resolveUsefulLifeYears($classificationId);
        }

        $assetId = DB::table('asset')->insertGetId($payload);
        $this->flushAssetCaches();

        return response()->json([
            'message' => 'Accepted asset registered.',
            'asset_id' => $assetId,
        ]);
    }

    private function receiveBatch(Request $request): JsonResponse
    {
        $this->locationAssignmentType($request);
        $description = trim((string) $request->input('description', ''));
        $classificationId = $request->filled('classification_id')
            ? (int) $request->input('classification_id')
            : ($request->filled('category_id') ? (int) $request->input('category_id') : null);
        $articleId = $request->filled('article_id') ? (int) $request->input('article_id') : null;
        $supplierId = $request->filled('supplier_id') ? (int) $request->input('supplier_id') : null;
        $officeId = $request->filled('office_id') ? (int) $request->input('office_id') : null;
        $locationId = $request->filled('location_id') ? (int) $request->input('location_id') : null;
        $fundSource = $this->normalizeFundSource($request->input('fund_source'));
        $quantityRaw = trim((string) $request->input('quantity', ''));
        $quantity = $this->isWholeNumberString($quantityRaw) ? (int) $quantityRaw : 0;
        $assetValue = $this->nullableFloat($request->input('asset_value'));
        [$unitOfMeasureId, $unitOfMeasure] = $this->resolveUnitOfMeasurePayload(
            $request->input('unit_of_measure_id'),
            $request->input('unit_of_measure')
        );
        $date = trim((string) $request->input('date_acquired', ''));
        $poNumber = $this->nullableString($request->input('po_number'));
        $invoiceNumber = $this->nullableString($request->input('invoice_number'));
        $serialNumbers = $this->normalizeSerialNumbers($request->input('serial_numbers', []));
        $hasSerialNumber = $this->booleanInput($request->input('has_serial_number'))
            || count(array_filter($serialNumbers, static fn ($value) => $value !== '')) > 0;
        $deliveryIdInput = (int) $request->input('delivery_id', 0);
        $deliveryCodeInput = trim((string) $request->input('delivery_code', ''));
        try {
            $assetImage = $this->storeAssetImage($request);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }
        [$articleId, $classificationId, $name] = $this->resolveArticlePayload(
            $articleId,
            $classificationId,
            (string) $request->input('asset_name', '')
        );

        if ($name === '' || $quantity <= 0) {
            return response()->json(['message' => 'Article and quantity are required. Quantity must be a whole number.'], 400);
        }

        if ($fundSource === null) {
            return response()->json(['message' => 'Fund is required.'], 400);
        }

        if ($description === '') {
            return response()->json(['message' => 'Description is required.'], 400);
        }

        if ($date === '') {
            return response()->json(['message' => 'Date acquired is required.'], 400);
        }

        if ($poNumber === null || $invoiceNumber === null) {
            return response()->json(['message' => 'PO Number and Invoice Number are required.'], 400);
        }

        if ($quantity > 1000) {
            return response()->json(['message' => 'Quantity is too large. Maximum is 1000 per batch.'], 400);
        }

        try {
            $unitDetails = $this->normalizeUnitDetails($request, $quantity);
            $components = $this->normalizeAssetComponents($request->input('components', []), $request);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }

        if ($officeId !== null && !DB::table('office')->where('office_id', $officeId)->exists()) {
            return response()->json(['message' => 'Selected office does not exist.'], 400);
        }

        try {
            [$officeId, $locationId] = $this->resolveLocationAssignment($officeId, $locationId);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 400);
        }

        foreach ($unitDetails as $index => $unitDetail) {
            $unitOfficeId = $unitDetail['office_id'] ?? $officeId;
            $unitLocationId = $unitDetail['location_id'] ?? $locationId;

            if ($unitOfficeId !== null && !DB::table('office')->where('office_id', $unitOfficeId)->exists()) {
                return response()->json(['message' => 'Selected office for unit '.($index + 1).' does not exist.'], 400);
            }

            try {
                [$unitOfficeId, $unitLocationId] = $this->resolveLocationAssignment($unitOfficeId, $unitLocationId);
            } catch (\RuntimeException $e) {
                return response()->json(['message' => 'Unit '.($index + 1).': '.$e->getMessage()], 400);
            }

            $unitDetails[$index]['office_id'] = $unitOfficeId;
            $unitDetails[$index]['location_id'] = $unitLocationId;
        }

        if ($hasSerialNumber) {
            if (!empty($unitDetails)) {
                $serialNumbers = array_map(
                    static fn ($unitDetail) => trim((string) ($unitDetail['serial_number'] ?? '')),
                    $unitDetails
                );
            }

            if (count($serialNumbers) !== $quantity) {
                return response()->json(['message' => 'Serial numbers must match the item quantity.'], 400);
            }

            foreach ($serialNumbers as $serialNumber) {
                if ($serialNumber === '') {
                    return response()->json(['message' => 'All serial numbers are required.'], 400);
                }
            }

            $normalizedSerialKeys = array_map(static fn ($value) => mb_strtolower(trim($value)), $serialNumbers);
            if (count(array_unique($normalizedSerialKeys)) !== count($serialNumbers)) {
                return response()->json(['message' => 'Serial numbers must be unique.'], 400);
            }

            $existingSerialNumbers = DB::table('asset')
                ->whereIn('serial_number', $serialNumbers)
                ->pluck('serial_number')
                ->all();

            if (!empty($existingSerialNumbers)) {
                return response()->json([
                    'message' => 'One or more serial numbers already exist: '.implode(', ', $existingSerialNumbers),
                ], 400);
            }
        }

        $year = (int) substr($date, 0, 4);
        if ($year <= 0) {
            $year = (int) now()->format('Y');
        }

        $prefixInput = trim((string) $request->input('property_prefix', ''));
        $prefix = $prefixInput !== '' ? $prefixInput : ('BISU-'.$year);
        $prefix = preg_replace('/[^A-Za-z0-9\-]/', '', $prefix) ?: ('BISU-'.$year);
        $batchCode = $this->generateBatchCode();
        $assetSupportsImage = Schema::hasColumn('asset', 'asset_image');
        $batchSupportsImage = Schema::hasColumn('asset_batch', 'asset_image');
        $componentSupportsImage = Schema::hasTable('asset_component') && Schema::hasColumn('asset_component', 'component_image');
        $this->ensureRegistrationInspectionInfrastructure();
        try {
            $result = DB::transaction(function () use (
                $deliveryIdInput,
                $deliveryCodeInput,
                $supplierId,
                $poNumber,
                $invoiceNumber,
                $date,
                $name,
                $description,
                $classificationId,
                $articleId,
                $fundSource,
                $hasSerialNumber,
                $serialNumbers,
                $quantity,
                $assetValue,
                $unitOfMeasureId,
                $officeId,
                $locationId,
                $assetImage,
                $unitDetails,
                $components,
                $prefix,
                $batchCode,
                $assetSupportsImage,
                $batchSupportsImage,
                $componentSupportsImage,
                $request
            ) {
                $resolvedSupplierId = $supplierId;
                $resolvedPoNumber = $poNumber;
                $resolvedInvoiceNumber = $invoiceNumber;
                $resolvedDate = $date;

                if ($deliveryIdInput > 0) {
                    $delivery = DB::table('delivery')
                        ->where('delivery_id', $deliveryIdInput)
                        ->first([
                            'delivery_id',
                            'delivery_code',
                            'supplier_id',
                            'po_number',
                            'invoice_number',
                            'date_received',
                        ]);

                    if (!$delivery) {
                        throw new \RuntimeException('Selected delivery does not exist.');
                    }

                    $deliveryId = (int) $delivery->delivery_id;
                    $deliveryCode = (string) $delivery->delivery_code;
                    $resolvedSupplierId = $delivery->supplier_id !== null ? (int) $delivery->supplier_id : null;
                    $resolvedPoNumber = $delivery->po_number ?: null;
                    $resolvedInvoiceNumber = $delivery->invoice_number ?: null;
                    $resolvedDate = $delivery->date_received ?: $resolvedDate;
                } else {
                    $deliveryCode = $deliveryCodeInput !== '' ? $deliveryCodeInput : $this->generateDeliveryCode();
                    $deliveryId = DB::table('delivery')->insertGetId([
                        'delivery_code' => $deliveryCode,
                        'supplier_id' => $resolvedSupplierId,
                        'po_number' => $resolvedPoNumber,
                        'invoice_number' => $resolvedInvoiceNumber,
                        'date_received' => $resolvedDate,
                    ]);
                }

                $batchPayload = [
                    'delivery_id' => $deliveryId,
                    'batch_code' => $batchCode,
                    'description' => $description,
                    'classification_id' => $classificationId,
                    'article_id' => $articleId,
                    'fund_source' => $fundSource,
                    'has_serial_number' => $hasSerialNumber ? 1 : 0,
                    'quantity_received' => $quantity,
                    'asset_value' => $assetValue,
                    'unit_of_measure_id' => $unitOfMeasureId,
                ];

                if ($batchSupportsImage && $assetImage !== null) {
                    $batchPayload['asset_image'] = $assetImage;
                }

                $batchId = DB::table('asset_batch')->insertGetId($batchPayload);

                $nextSeq = $this->getNextPropertySequence($prefix);
                $createdAssets = [];
                $createdAssetIds = [];
                $usefulLifeYears = $this->resolveUsefulLifeYears($classificationId);

                for ($i = 0; $i < $quantity; $i++) {
                    $propertyNumber = $prefix.'-'.($nextSeq + $i);
                    $unitDetail = $unitDetails[$i] ?? [];
                    $serialNumber = $hasSerialNumber ? ($serialNumbers[$i] ?? null) : null;
                    $unitImage = $unitDetail['asset_image'] ?? $assetImage;
                    $assetPayload = [
                        'property_number' => $propertyNumber,
                        'description' => $description,
                        'date_acquired' => $resolvedDate,
                        'asset_value' => $assetValue,
                        'unit_of_measure_id' => $unitOfMeasureId,
                        'qr_code_string' => $propertyNumber,
                        'po_number' => $resolvedPoNumber,
                        'invoice_number' => $resolvedInvoiceNumber,
                        'status_id' => 1,
                        'classification_id' => $classificationId,
                        'article_id' => $articleId,
                        'fund_source' => $fundSource,
                        'actual_useful_life' => $usefulLifeYears,
                        'supplier_id' => $resolvedSupplierId,
                        'asset_batch_id' => $batchId,
                        'serial_number' => $serialNumber,
                        'office_id' => $unitDetail['office_id'] ?? $officeId,
                        'location_id' => $unitDetail['location_id'] ?? $locationId,
                        'registration_status' => 'Registered',
                        'registration_requested_by_user_id' => $this->authenticatedUserId($request),
                        'registration_submitted_at' => now(),
                    ];
                    if ($request->filled('location_assignment_type')) $assetPayload['location_assignment_type'] = $this->locationAssignmentType($request);

                    if (Schema::hasColumn('asset', 'condition_rate_id')) {
                        $assetPayload['condition_rate_id'] = 1;
                    }

                    if ($assetSupportsImage && $unitImage !== null) {
                        $assetPayload['asset_image'] = $unitImage;
                    }

                    $assetId = DB::table('asset')->insertGetId($assetPayload);
                    $createdAssetIds[] = $assetId;

                    $assetComponents = !empty($unitDetail['components'] ?? []) ? $unitDetail['components'] : $components;
                    if (!empty($assetComponents) && Schema::hasTable('asset_component')) {
                        $componentRows = array_map(
                            static function ($component) use ($assetId, $componentSupportsImage) {
                                $row = [
                                    'asset_id' => $assetId,
                                    'component_name' => $component['component_name'],
                                    'description' => $component['description'],
                                    'serial_number' => $component['serial_number'],
                                    'quantity' => $component['quantity'],
                                    'created_at' => now(),
                                    'updated_at' => now(),
                                ];

                                if ($componentSupportsImage) {
                                    $row['component_image'] = $component['component_image'] ?? null;
                                }

                                return $row;
                            },
                            $assetComponents
                        );
                        DB::table('asset_component')->insert($componentRows);
                    }

                    $createdAssets[] = [
                        'asset_id' => $assetId,
                        'property_number' => $propertyNumber,
                        'qr_code_string' => $propertyNumber,
                        'serial_number' => $serialNumber,
                    ];
                }

                return [
                    'message' => 'Accepted assets registered.',
                    'delivery_id' => $deliveryId,
                    'delivery_code' => $deliveryCode,
                    'batch_id' => $batchId,
                    'batch_code' => $batchCode,
                    'created_count' => $quantity,
                    'created_assets' => $createdAssets,
                ];
            });
            $this->flushAssetCaches();

            return response()->json($result);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Asset registration failed',
                'error' => $e->getMessage(),
            ], 400);
        }
    }

    private function storeAssetImage(Request $request): ?string
    {
        if (!$request->hasFile('asset_image')) {
            return null;
        }

        return $this->storeAssetImageFile($request->file('asset_image'));
    }

    private function storeAssetImageFile(mixed $file): ?string
    {
        if (!$file->isValid()) {
            throw new \RuntimeException('Please select a valid item picture to upload.');
        }

        $allowedMimeTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/jpg'];
        if (!in_array($file->getMimeType(), $allowedMimeTypes, true)) {
            throw new \RuntimeException('Item picture must be a JPG, PNG, GIF, or WebP image.');
        }

        if ($file->getSize() > 5 * 1024 * 1024) {
            throw new \RuntimeException('Item picture must not exceed 5 MB.');
        }

        $directory = base_path('..'.DIRECTORY_SEPARATOR.'uploads'.DIRECTORY_SEPARATOR.'asset_images');
        if (!is_dir($directory) && !mkdir($directory, 0775, true) && !is_dir($directory)) {
            throw new \RuntimeException('Unable to prepare the item picture upload folder.');
        }

        $originalName = pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME);
        $safeName = Str::slug($originalName) ?: 'asset-image';
        $extension = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'jpg');
        $fileName = now()->timestamp.'_'.Str::lower(Str::random(8)).'_'.$safeName.'.'.$extension;

        $file->move($directory, $fileName);

        return $fileName;
    }

    private function normalizeUnitDetails(Request $request, int $quantity): array
    {
        $unitDetails = $request->input('unit_details', []);
        if (is_string($unitDetails)) {
            $decoded = json_decode($unitDetails, true);
            $unitDetails = is_array($decoded) ? $decoded : [];
        }

        if (!is_array($unitDetails) || count($unitDetails) === 0) {
            return [];
        }

        if (count($unitDetails) !== $quantity) {
            throw new \RuntimeException('Customized unit rows must match the item quantity.');
        }

        $normalized = [];
        for ($i = 0; $i < $quantity; $i++) {
            $unit = is_array($unitDetails[$i] ?? null) ? $unitDetails[$i] : [];
            $unitImage = null;
            $fileKey = 'unit_asset_image_'.$i;

            if ($request->hasFile($fileKey)) {
                $unitImage = $this->storeAssetImageFile($request->file($fileKey));
            }

            $unitComponents = [];
            $rawComponents = is_array($unit['components'] ?? null) ? array_values($unit['components']) : [];
            foreach ($rawComponents as $componentIndex => $component) {
                if (!is_array($component)) {
                    continue;
                }

                $componentImage = null;
                $componentFileKey = 'unit_component_image_'.$i.'_'.$componentIndex;
                if ($request->hasFile($componentFileKey)) {
                    $componentImage = $this->storeAssetImageFile($request->file($componentFileKey));
                }

                $name = trim((string) ($component['component_name'] ?? $component['name'] ?? ''));
                $description = $this->nullableString($component['description'] ?? null);
                $serialNumber = $this->nullableString($component['serial_number'] ?? null);
                $quantityRaw = trim((string) ($component['quantity'] ?? '1'));
                $componentQuantity = $this->isWholeNumberString($quantityRaw) ? (int) $quantityRaw : 0;

                if ($name === '' && $description === null && $serialNumber === null && $componentImage === null) {
                    continue;
                }

                if ($name === '') {
                    throw new \RuntimeException('Unit '.($i + 1).' component '.($componentIndex + 1).' needs a name.');
                }

                if ($componentQuantity <= 0) {
                    throw new \RuntimeException('Unit '.($i + 1).' component '.($componentIndex + 1).' quantity must be a whole number.');
                }

                $unitComponents[] = [
                    'component_name' => $name,
                    'description' => $description,
                    'serial_number' => $serialNumber,
                    'quantity' => $componentQuantity,
                    'component_image' => $componentImage,
                ];
            }

            $normalized[] = [
                'serial_number' => trim((string) ($unit['serial_number'] ?? '')),
                'office_id' => $this->nullableInt($unit['office_id'] ?? null),
                'location_id' => $this->nullableInt($unit['location_id'] ?? null),
                'asset_image' => $unitImage,
                'components' => $unitComponents,
            ];
        }

        return $normalized;
    }

    private function normalizeAssetComponents(mixed $value, ?Request $request = null): array
    {
        if (is_string($value)) {
            $decoded = json_decode($value, true);
            $value = is_array($decoded) ? $decoded : [];
        }

        if (!is_array($value)) {
            return [];
        }

        $components = [];
        foreach (array_values($value) as $index => $component) {
            if (!is_array($component)) {
                continue;
            }

            $name = trim((string) ($component['component_name'] ?? $component['name'] ?? ''));
            $description = $this->nullableString($component['description'] ?? null);
            $serialNumber = $this->nullableString($component['serial_number'] ?? null);
            $quantityRaw = trim((string) ($component['quantity'] ?? '1'));
            $quantity = $this->isWholeNumberString($quantityRaw) ? (int) $quantityRaw : 0;

            if ($name === '' && $description === '' && $serialNumber === null) {
                continue;
            }

            if ($name === '') {
                throw new \RuntimeException('Component '.($index + 1).' needs a name.');
            }

            if ($quantity <= 0) {
                throw new \RuntimeException('Component '.($index + 1).' quantity must be a whole number.');
            }

            $componentImage = $this->nullableString($component['component_image'] ?? null);
            if ($request !== null && $request->hasFile('component_image_'.$index)) {
                $componentImage = $this->storeAssetImageFile($request->file('component_image_'.$index));
            }

            $components[] = [
                'component_name' => $name,
                'description' => $description,
                'serial_number' => $serialNumber,
                'quantity' => $quantity,
                'component_image' => $componentImage,
            ];
        }

        return $components;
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

    private function nullableString(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    private function nullableFloat(mixed $value): ?float
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (float) $value;
    }

    private function nullableInt(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (int) $value;
    }

    private function normalizeSerialNumbers(mixed $value): array
    {
        if (!is_array($value)) {
            return [];
        }

        return array_map(
            static fn ($item) => trim((string) $item),
            array_values($value)
        );
    }

    private function generateBatchCode(): string
    {
        do {
            $candidate = 'BATCH-'.now()->format('YmdHis').'-'.Str::upper(Str::random(6));
            $exists = DB::table('asset_batch')->where('batch_code', $candidate)->exists();
        } while ($exists);

        return $candidate;
    }

    private function generateDeliveryCode(): string
    {
        do {
            $candidate = 'DEL-'.now()->format('YmdHis').'-'.Str::upper(Str::random(6));
            $exists = DB::table('delivery')->where('delivery_code', $candidate)->exists();
        } while ($exists);

        return $candidate;
    }

    private function getNextPropertySequence(string $prefix): int
    {
        $regex = '^'.preg_quote($prefix, '/').'-[0-9]+$';
        $prefixLike = $prefix.'-%';

        $row = DB::table('asset')
            ->selectRaw("MAX(CAST(SUBSTRING_INDEX(property_number, '-', -1) AS UNSIGNED)) AS max_seq")
            ->where('property_number', 'like', $prefixLike)
            ->whereRaw('property_number REGEXP ?', [$regex])
            ->first();

        return ((int) ($row->max_seq ?? 0)) + 1;
    }

    private function classificationOptions(): \Illuminate\Support\Collection
    {
        $query = DB::table('classification')
            ->select([
                'classification_id',
                'classification_name',
                'standard_useful_life_years',
                DB::raw('classification_id AS category_id'),
                DB::raw('classification_name AS category_name'),
            ])
            ->orderBy('classification_name');

        if (Schema::hasColumn('classification', 'classification_code')) {
            $query->addSelect('classification_code');
            $query->addSelect(DB::raw('classification_code AS category_code'));
        } else {
            $query->addSelect(DB::raw('NULL AS classification_code'));
            $query->addSelect(DB::raw('NULL AS category_code'));
        }

        return $query->get();
    }

    private function articleOptions(): \Illuminate\Support\Collection
    {
        return DB::table('article as ar')
            ->leftJoin('classification as c', 'ar.classification_id', '=', 'c.classification_id')
            ->select([
                'ar.article_id',
                'ar.article_name',
                'ar.classification_id',
                'ar.is_active',
                'c.classification_name',
            ])
            ->orderBy('c.classification_name')
            ->orderBy('ar.article_name')
            ->get();
    }

    private function unitOfMeasureOptions(): \Illuminate\Support\Collection
    {
        if (!Schema::hasTable('unit_of_measure')) {
            return collect();
        }

        return DB::table('unit_of_measure')
            ->select([
                'unit_of_measure_id',
                'unit_name',
            ])
            ->orderByRaw("CASE WHEN LOWER(unit_name) = 'unit' THEN 0 ELSE 1 END")
            ->orderBy('unit_name')
            ->get();
    }

    private function fundSourceOptions(): \Illuminate\Support\Collection
    {
        $rows = collect([
            (object) ['fund_source_id' => null, 'fund_code' => 'GF', 'fund_name' => 'General Fund'],
            (object) ['fund_source_id' => null, 'fund_code' => 'STF', 'fund_name' => 'Special Trust Fund'],
        ]);

        if (Schema::hasTable('fund_source')) {
            $rows = $rows->merge(
                DB::table('fund_source')
                    ->select(['fund_source_id', 'fund_code', 'fund_name'])
                    ->get()
            );
        }

        foreach (['asset', 'asset_batch'] as $table) {
            if (!Schema::hasTable($table) || !Schema::hasColumn($table, 'fund_source')) {
                continue;
            }

            $rows = $rows->merge(
                DB::table($table)
                    ->whereNotNull('fund_source')
                    ->where('fund_source', '<>', '')
                    ->distinct()
                    ->pluck('fund_source')
                    ->map(fn ($code) => (object) [
                        'fund_source_id' => null,
                        'fund_code' => $this->normalizeFundSource($code),
                        'fund_name' => null,
                    ])
            );
        }

        return $rows
            ->filter(fn ($row) => !empty($row->fund_code))
            ->unique(fn ($row) => $row->fund_code)
            ->sortBy(fn ($row) => match ($row->fund_code) {
                'GF' => '0-GF',
                'STF' => '1-STF',
                default => '2-'.$row->fund_code,
            })
            ->values();
    }

    private function officeOptions(): \Illuminate\Support\Collection
    {
        return DB::table('office as o')
            ->leftJoin('department as d', 'o.department_id', '=', 'd.department_id')
            ->select([
                'o.office_id',
                'o.office_name',
                'o.department_id',
                'd.department_name',
            ])
            ->orderBy('o.office_name')
            ->get();
    }

    private function locationOptions(): \Illuminate\Support\Collection
    {
        return DB::table('location as l')
            ->leftJoin('office as o', 'l.office_id', '=', 'o.office_id')
            ->leftJoin('department as d', 'o.department_id', '=', 'd.department_id')
            ->select([
                'l.location_id',
                DB::raw("COALESCE(NULLIF(l.location_name, ''), NULLIF(l.room_name, '')) AS room_name"),
                'l.building',
                'l.office_id',
                'o.office_name',
                'o.department_id',
                'd.department_name',
                DB::raw("COALESCE(NULLIF(TRIM(CONCAT_WS(' - ', NULLIF(l.building, ''), NULLIF(COALESCE(l.location_name, l.room_name), ''))), ''), NULLIF(COALESCE(l.location_name, l.room_name), ''), l.building, CONCAT('Location #', l.location_id)) AS location_name"),
            ])
            ->orderBy('d.department_name')
            ->orderBy('o.office_name')
            ->orderBy('l.building')
            ->orderByRaw("COALESCE(NULLIF(l.location_name, ''), NULLIF(l.room_name, ''), CONCAT('Location #', l.location_id))")
            ->get();
    }

    private function resolveArticlePayload(?int $articleId, ?int $classificationId, string $fallbackName): array
    {
        $articleId = ($articleId ?? 0) > 0 ? $articleId : null;
        $classificationId = ($classificationId ?? 0) > 0 ? $classificationId : null;
        $assetName = trim($fallbackName);

        if ($articleId === null) {
            return [null, $classificationId, $assetName];
        }

        $article = DB::table('article')
            ->where('article_id', $articleId)
            ->first(['article_id', 'classification_id', 'article_name']);

        if (!$article) {
            return [null, $classificationId, $assetName];
        }

        return [
            (int) $article->article_id,
            $article->classification_id !== null ? (int) $article->classification_id : $classificationId,
            trim((string) ($article->article_name ?? $assetName)),
        ];
    }

    private function resolveUsefulLifeYears(?int $classificationId): int
    {
        if (($classificationId ?? 0) > 0 && Schema::hasTable('classification')) {
            $lifeYears = DB::table('classification')
                ->where('classification_id', $classificationId)
                ->value('standard_useful_life_years');
            if (is_numeric($lifeYears) && (int) $lifeYears > 0) {
                return (int) $lifeYears;
            }
        }

        $defaultLife = DB::table('system_settings')
            ->where('setting_key', 'default_useful_life_years')
            ->value('setting_value');

        return is_numeric($defaultLife) && (int) $defaultLife > 0 ? (int) $defaultLife : 5;
    }

    private function resolveLocationAssignment(?int $officeId, ?int $locationId): array
    {
        if ($locationId === null) {
            return [$officeId, null];
        }

        $location = DB::table('location')
            ->where('location_id', $locationId)
            ->first(['location_id', 'office_id']);

        if (!$location) {
            throw new \RuntimeException('Selected location does not exist.');
        }

        $locationOfficeId = $location->office_id !== null ? (int) $location->office_id : null;

        if ($officeId === null && $locationOfficeId !== null) {
            $officeId = $locationOfficeId;
        }

        if ($officeId !== null && $locationOfficeId !== null && $officeId !== $locationOfficeId) {
            throw new \RuntimeException('Selected location belongs to a different office/unit.');
        }

        return [$officeId, (int) $location->location_id];
    }

    private function locationAssignmentType(Request $request): ?string
    {
        $data = $request->validate(['location_assignment_type' => 'nullable|in:fixed,mobile,unclassified']);
        $value = $data['location_assignment_type'] ?? null;
        if ($value !== null) abort_unless(Schema::hasColumn('asset', 'location_assignment_type'), 503, 'Install the custody verification migration first.');
        return $value;
    }

    private function isWholeNumberString(string $value): bool
    {
        return preg_match('/^\d+$/', $value) === 1;
    }

    private function booleanInput(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }

        return in_array(strtolower(trim((string) $value)), ['1', 'true', 'yes', 'on'], true);
    }

    private function normalizeFundSource(mixed $value): ?string
    {
        $normalized = strtoupper(trim((string) ($value ?? '')));

        if ($normalized === '' || strlen($normalized) > 10 || !preg_match('/^[A-Z0-9-]+$/', $normalized)) {
            return null;
        }

        return $normalized;
    }

    private function resolveUnitOfMeasurePayload(mixed $unitOfMeasureId, mixed $unitOfMeasure): array
    {
        abort_unless(Schema::hasTable('unit_of_measure'), 503, 'Unit of measure reference data is not available.');

        if ($unitOfMeasureId !== null && $unitOfMeasureId !== '') {
            $id = filter_var($unitOfMeasureId, FILTER_VALIDATE_INT);
            $row = $id !== false && $id > 0
                ? DB::table('unit_of_measure')->where('unit_of_measure_id', $id)->first()
                : null;
        } else {
            // Older clients may send a unit name. Resolve it to the same reference ID.
            $name = $this->normalizeUnitOfMeasure($unitOfMeasure);
            $row = DB::table('unit_of_measure')
                ->whereRaw('LOWER(TRIM(unit_name)) = ?', [mb_strtolower($name)])
                ->first();
        }

        if (!$row) {
            throw ValidationException::withMessages([
                'unit_of_measure_id' => 'Select an existing unit of measure.',
            ]);
        }

        return [(int) $row->unit_of_measure_id, (string) $row->unit_name];
    }

    private function normalizeUnitOfMeasure(mixed $value): string
    {
        $normalized = trim((string) ($value ?? ''));

        if ($normalized === '') {
            return 'unit';
        }

        return mb_substr($normalized, 0, 50);
    }

    private function ensureRegistrationInspectionInfrastructure(): void
    {
        app(\App\Services\InspectionSchemaPrerequisites::class)->assertCore();
        app(\App\Services\HistoricalReferencePrerequisites::class)->assertConditions();
    }

    private function flushAssetCaches(): void
    {
        $this->bumpCacheVersion('assets');
        $this->bumpCacheVersion('inspections');
        $this->bumpCacheVersion('issuance');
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
