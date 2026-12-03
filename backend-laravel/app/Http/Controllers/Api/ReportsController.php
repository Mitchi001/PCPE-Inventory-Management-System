<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ReportsController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $guard = $this->ensureCan($request, 'inventory_reports.generate', 'Only Property Custodian or Clerk Inventory can generate inventory reports');
        if ($guard !== null) {
            return $guard;
        }

        if ($request->query('mode') === 'disposal_list') {
            if ($guard = $this->ensureCan($request, 'accountability.manage', 'Only Property Custodian can access disposal reports')) return $guard;
        }

        if (!$this->tableExists('accountability_document')) {
            return response()->json(['message' => 'Accountability schema is not ready. Run the migration first.'], 500);
        }

        return match ((string) $request->query('mode', 'list')) {
            'versions' => $this->reportVersions($request),
            'summary' => $this->summary(),
            'detail' => $this->detail((int) $request->query('document_id', 0)),
            'property_card_list' => $this->propertyCardList($request),
            'property_card_detail' => $this->propertyCardDetail((int) $request->query('asset_id', 0)),
            'physical_count_ppe' => DB::transaction(fn () => $this->physicalCountPpeReport($request)),
            'physical_count_rpcsp' => DB::transaction(fn () => $this->physicalCountPpeReport($request, true)),
            'semi_expendable_issued' => $this->semiExpendableIssued($request),
            'disposal_list' => $this->disposalListReport($request),
            default => $this->documentList($request),
        };
    }

    private function semiExpendableIssued(Request $request): JsonResponse
    {
        if ($guard = $this->ensureCan($request, 'accountability.manage')) return $guard;
        $data = $request->validate([
            'date_from' => 'required|date_format:Y-m-d',
            'date_to' => 'required|date_format:Y-m-d|after_or_equal:date_from',
            'fund_source' => 'nullable|string|max:100',
        ]);
        $query = DB::table('issuance as i')
            ->join('accountability_document as ad', 'ad.accountability_document_id', '=', 'i.accountability_document_id')
            ->join('asset as a', 'a.asset_id', '=', 'i.asset_id')
            ->leftJoin('unit_of_measure as um', 'a.unit_of_measure_id', '=', 'um.unit_of_measure_id')
            ->leftJoin('article as ar', 'ar.article_id', '=', 'a.article_id')
            ->where('ad.reference_type', 'ICS')
            ->whereNotNull('a.asset_value')->where('a.asset_value', '>=', 0)->where('a.asset_value', '<', 50000)
            ->where('i.date_issued', '>=', $data['date_from'].' 00:00:00')
            ->where('i.date_issued', '<', \Carbon\CarbonImmutable::parse($data['date_to'])->addDay()->format('Y-m-d'));
        $funds = (clone $query)->whereNotNull('a.fund_source')->distinct()->orderBy('a.fund_source')->pluck('a.fund_source');
        if (!empty($data['fund_source'])) $query->where('a.fund_source', $data['fund_source']);
        // An issuance is a historical event: returned items remain in the period's report.
        // Each tagged asset is one unit; do not multiply by its acquisition batch size.
        $rows = $query->orderBy('i.date_issued')->orderBy('i.issuance_id')->get([
            'i.issuance_id', 'i.date_issued', 'ad.accountability_reference_number as ics_number',
            'a.property_number', 'ar.article_name', 'a.description', DB::raw("COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure"),
            'a.asset_value as unit_cost', 'a.fund_source', DB::raw('1 as quantity'),
            'a.asset_value as amount',
        ]);
        return response()->json(['rows' => $rows, 'fund_sources' => $funds, 'meta' => [
            'date_from' => $data['date_from'], 'date_to' => $data['date_to'],
            'total_quantity' => $rows->count(), 'total_amount' => $rows->sum('amount'),
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        if ($guard = $this->ensureCan($request, 'inventory_reports.generate')) return $guard;
        $data = $request->validate([
            'mode' => 'required|in:physical_count_ppe,physical_count_rpcsp',
            'presentation' => 'nullable|array',
        ]);
        abort_unless(Schema::hasTable('inventory_report_snapshots'), 503, 'Install the final workflow migration before generating reports.');
        return DB::transaction(function () use ($request, $data) {
            $request->query->add($request->except('presentation'));
            $request->query->set('final', '1');
            $payload = $this->physicalCountPpeReport($request, $data['mode'] === 'physical_count_rpcsp')->getData(true);
            $meta = $payload['meta'];
            $id = DB::table('inventory_report_snapshots')->insertGetId([
                'inventory_count_session_id' => $meta['session_id'], 'revision_number' => $meta['revision_number'],
                'report_type' => $data['mode'], 'created_by_user_id' => $this->authenticatedUserId($request),
                'created_at' => now(), 'payload' => '{}',
            ]);
            $payload['meta']['snapshot_id'] = $id;
            $payload['meta']['generated_at'] = now()->toIso8601String();
            $payload['meta']['version_label'] = 'Count revision '.$meta['revision_number'].' / Report #'.$id;
            $payload['meta']['report_type'] = $data['mode'];
            $payload['presentation'] = $data['presentation'] ?? [];
            $payload['criteria'] = $request->only(['year', 'session_id', 'search', 'classification_id', 'fund_source']);
            DB::table('inventory_report_snapshots')->where('id', $id)->update(['payload' => json_encode($payload, JSON_THROW_ON_ERROR)]);
            return response()->json($payload);
        });
    }

    private function reportVersions(Request $request): JsonResponse
    {
        abort_unless(Schema::hasTable('inventory_report_snapshots'), 503, 'Report version storage is not installed.');
        if ($request->filled('snapshot_id')) {
            $snapshot = DB::table('inventory_report_snapshots')->where('id', (int) $request->query('snapshot_id'))->first();
            abort_unless($snapshot, 404, 'Report version not found.');
            return response()->json(json_decode($snapshot->payload, true, 512, JSON_THROW_ON_ERROR));
        }
        $query = DB::table('inventory_report_snapshots')->select('id', 'inventory_count_session_id', 'revision_number', 'report_type', 'created_by_user_id', 'created_at');
        if ($request->filled('session_id')) $query->where('inventory_count_session_id', (int) $request->query('session_id'));
        return response()->json($query->orderByDesc('id')->paginate(25));
    }

    private function summary(): JsonResponse
    {
        $assetExists = $this->tableExists('asset');
        $classificationExists = $this->tableExists('classification');
        $userExists = $this->tableExists('user');
        $issuanceExists = $this->tableExists('issuance');
        $assetHasClassificationId = $assetExists && $this->columnExists('asset', 'classification_id');

        $assetStatusExists = $assetExists && $this->columnExists('asset', 'status_id');
        $assetValueColumn = $assetExists && $this->columnExists('asset', 'asset_value')
            ? 'asset_value'
            : (($assetExists && $this->columnExists('asset', 'unit_value')) ? 'unit_value' : '');

        $summary = [
            'total_assets_registered' => 0,
            'in_stock' => 0,
            'currently_issued' => 0,
            'under_maintenance' => 0,
            'condemned' => 0,
            'total_ics_documents' => 0,
            'total_par_documents' => 0,
            'active_accountability_docs' => 0,
            'returned_documents' => 0,
            'total_asset_value' => 0,
            'avg_asset_value' => 0,
            'active_end_users' => 0,
        ];

        if ($assetExists) {
            $summary['total_assets_registered'] = $this->scalarInt('SELECT COUNT(*) AS total FROM asset');
            if ($assetStatusExists) {
                $summary['in_stock'] = $this->scalarInt('SELECT COUNT(*) AS total FROM asset WHERE status_id = 1');
                $summary['currently_issued'] = $this->scalarInt('SELECT COUNT(*) AS total FROM asset WHERE status_id = 2');
                $summary['under_maintenance'] = $this->scalarInt('SELECT COUNT(*) AS total FROM asset WHERE status_id = 4');
                $summary['condemned'] = $this->scalarInt('SELECT COUNT(*) AS total FROM asset WHERE status_id = 5');
            }
            if ($assetValueColumn !== '') {
                $summary['total_asset_value'] = $this->scalarInt("SELECT COALESCE(SUM(COALESCE($assetValueColumn, 0)), 0) AS total FROM asset");
                $summary['avg_asset_value'] = $this->scalarInt("SELECT COALESCE(AVG(COALESCE($assetValueColumn, 0)), 0) AS total FROM asset");
            }
        }

        $summary['total_ics_documents'] = $this->scalarInt("SELECT COUNT(*) AS total FROM accountability_document WHERE reference_type = 'ICS'");
        $summary['total_par_documents'] = $this->scalarInt("SELECT COUNT(*) AS total FROM accountability_document WHERE reference_type = 'PAR'");

        $hasIssuanceAdId = $issuanceExists && $this->columnExists('issuance', 'accountability_document_id');
        $hasIssuanceReturned = $issuanceExists && $this->columnExists('issuance', 'date_returned');
        if ($hasIssuanceAdId && $hasIssuanceReturned) {
            $docStatus = DB::selectOne("
                SELECT
                    SUM(CASE WHEN doc_status = 'Returned' THEN 1 ELSE 0 END) AS returned_total,
                    SUM(CASE WHEN doc_status = 'Active' THEN 1 ELSE 0 END) AS active_total
                FROM (
                    SELECT ad.accountability_document_id,
                           CASE
                               WHEN COUNT(i.issuance_id) > 0 AND SUM(CASE WHEN i.date_returned IS NULL THEN 1 ELSE 0 END) = 0
                                   THEN 'Returned'
                               ELSE 'Active'
                           END AS doc_status
                    FROM accountability_document ad
                    LEFT JOIN issuance i ON i.accountability_document_id = ad.accountability_document_id
                    GROUP BY ad.accountability_document_id
                ) summary_status
            ");
            $summary['returned_documents'] = (int) ($docStatus->returned_total ?? 0);
            $summary['active_accountability_docs'] = (int) ($docStatus->active_total ?? 0);
        } else {
            $summary['active_accountability_docs'] = $this->scalarInt('SELECT COUNT(*) AS total FROM accountability_document');
        }

        if ($userExists && $this->columnExists('user', 'user_type_id') && $this->columnExists('user', 'status_id')) {
            $summary['active_end_users'] = $this->scalarInt('SELECT COUNT(*) AS total FROM user WHERE user_type_id <> 1 AND status_id = 16');
        } elseif ($userExists) {
            $summary['active_end_users'] = $this->scalarInt('SELECT COUNT(*) AS total FROM user');
        }

        $classificationRows = [];
        if ($assetExists) {
            $valueExpr = $assetValueColumn !== '' ? "COALESCE(a.$assetValueColumn, 0)" : '0';
            if ($assetHasClassificationId && $classificationExists) {
                $classificationRows = DB::select("
                    SELECT COALESCE(c.classification_name, 'Unclassified') AS classification_name,
                           COUNT(a.asset_id) AS asset_count,
                           COALESCE(SUM($valueExpr), 0) AS total_value
                    FROM asset a
                    LEFT JOIN classification c ON a.classification_id = c.classification_id
                    GROUP BY COALESCE(c.classification_name, 'Unclassified')
                    HAVING COUNT(a.asset_id) > 0
                    ORDER BY asset_count DESC, classification_name ASC
                ");
            } else {
                $classificationRows = DB::select("
                    SELECT 'Unclassified' AS classification_name,
                           COUNT(a.asset_id) AS asset_count,
                           COALESCE(SUM($valueExpr), 0) AS total_value
                    FROM asset a
                ");
            }
        }

        return response()->json([
            'summary' => $summary,
            'classification' => $classificationRows,
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    private function detail(int $documentId): JsonResponse
    {
        if ($documentId <= 0) {
            return response()->json(['message' => 'Invalid document_id'], 400);
        }

        $document = DB::selectOne("
            SELECT ad.accountability_document_id,
                   ad.reference_type,
                   ad.accountability_reference_number,
                   ad.date_issued,
                   ad.remarks,
                   ad.issued_to_user_id,
                   ad.issued_by_user_id,
                   u_to.first_name AS to_first_name,
                   u_to.last_name AS to_last_name,
                   u_by.first_name AS by_first_name,
                   u_by.last_name AS by_last_name
            FROM accountability_document ad
            LEFT JOIN user u_to ON ad.issued_to_user_id = u_to.user_id
            LEFT JOIN user u_by ON ad.issued_by_user_id = u_by.user_id
            WHERE ad.accountability_document_id = ?
            LIMIT 1
        ", [$documentId]);

        if (!$document) {
            return response()->json(['message' => 'Accountability document not found'], 404);
        }

        $assetValueSelect = 'NULL AS asset_value';
        if ($this->tableExists('asset')) {
            if ($this->columnExists('asset', 'asset_value')) {
                $assetValueSelect = 'a.asset_value AS asset_value';
            } elseif ($this->columnExists('asset', 'unit_value')) {
                $assetValueSelect = 'a.unit_value AS asset_value';
            }
        }

        $issuanceDateColumn = $this->columnExists('issuance', 'date_issued')
            ? 'date_issued'
            : ($this->columnExists('issuance', 'issuance_date') ? 'issuance_date' : '');
        $issuanceDateSelect = $issuanceDateColumn !== '' ? "i.$issuanceDateColumn AS date_issued" : 'NULL AS date_issued';
        $issuanceOrderExpr = $issuanceDateColumn !== '' ? "i.$issuanceDateColumn DESC" : 'i.issuance_id DESC';

        $assets = DB::select("
            SELECT i.issuance_id,
                   i.asset_id,
                   $issuanceDateSelect,
                   ad.reference_type,
                   ad.accountability_reference_number,
                   i.remarks,
                   a.property_number,
                   COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure,
                   ar.article_name AS asset_name,
                   $assetValueSelect,
                   c.classification_name,
                   c.classification_name AS category_name
            FROM issuance i
            JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
            JOIN asset a ON i.asset_id = a.asset_id
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN unit_of_measure um ON a.unit_of_measure_id = um.unit_of_measure_id
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            WHERE i.accountability_document_id = ?
            ORDER BY $issuanceOrderExpr, ar.article_name ASC
        ", [$documentId]);

        return response()->json([
            'document' => $document,
            'assets' => $assets,
        ]);
    }

    private function documentList(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $type = trim((string) $request->query('type', ''));
        $dateFrom = trim((string) $request->query('date_from', ''));
        $dateTo = trim((string) $request->query('date_to', ''));
        $hasIssuanceReturned = $this->tableExists('issuance') && $this->columnExists('issuance', 'date_returned');

        $sql = "
            SELECT ad.accountability_document_id,
                   ad.reference_type,
                   ad.accountability_reference_number,
                   ad.date_issued,
                   ad.remarks,
                   ad.issued_to_user_id,
                   ad.issued_by_user_id,
                   u_to.first_name AS to_first_name,
                   u_to.last_name AS to_last_name,
                   u_by.first_name AS by_first_name,
                   u_by.last_name AS by_last_name,
                   COUNT(i.issuance_id) AS asset_count,
                   ".($hasIssuanceReturned
                        ? "CASE
                               WHEN COUNT(i.issuance_id) > 0 AND SUM(CASE WHEN i.date_returned IS NULL THEN 1 ELSE 0 END) = 0
                                   THEN 'Returned'
                               ELSE 'Active'
                           END"
                        : "'Active'")." AS document_status
            FROM accountability_document ad
            LEFT JOIN user u_to ON ad.issued_to_user_id = u_to.user_id
            LEFT JOIN user u_by ON ad.issued_by_user_id = u_by.user_id
            LEFT JOIN issuance i ON i.accountability_document_id = ad.accountability_document_id
            WHERE 1 = 1
        ";
        $bindings = [];

        if ($type === 'ICS' || $type === 'PAR') {
            $sql .= ' AND ad.reference_type = ?';
            $bindings[] = $type;
        }
        if ($search !== '') {
            $sql .= " AND (
                ad.accountability_reference_number LIKE ?
                OR CONCAT(COALESCE(u_to.first_name,''), ' ', COALESCE(u_to.last_name,'')) LIKE ?
                OR CONCAT(COALESCE(u_by.first_name,''), ' ', COALESCE(u_by.last_name,'')) LIKE ?
            )";
            $like = '%'.$search.'%';
            array_push($bindings, $like, $like, $like);
        }
        if ($dateFrom !== '') {
            $sql .= ' AND DATE(ad.date_issued) >= ?';
            $bindings[] = $dateFrom;
        }
        if ($dateTo !== '') {
            $sql .= ' AND DATE(ad.date_issued) <= ?';
            $bindings[] = $dateTo;
        }

        $sql .= '
            GROUP BY ad.accountability_document_id,
                     ad.reference_type,
                     ad.accountability_reference_number,
                     ad.date_issued,
                     ad.remarks,
                     ad.issued_to_user_id,
                     ad.issued_by_user_id,
                     u_to.first_name,
                     u_to.last_name,
                     u_by.first_name,
                     u_by.last_name
            ORDER BY ad.date_issued DESC
        ';

        return response()->json([
            'documents' => DB::select($sql, $bindings),
        ]);
    }

    private function propertyCardList(Request $request): JsonResponse
    {
        if (!$this->tableExists('asset')) {
            return response()->json(['property_cards' => []]);
        }

        $search = trim((string) $request->query('search', ''));
        $classificationId = (int) $request->query('classification_id', 0);
        $statusId = (int) $request->query('status_id', 0);
        $statusLabelSql = $this->assetStatusLabelSql('a.status_id');

        $sql = "
            SELECT a.asset_id,
                   a.property_number,
                   a.description,
                   a.classification_id,
                   a.status_id,
                   a.asset_value,
                   COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure,
                   a.date_acquired,
                   a.fund_source,
                   ar.article_name AS asset_name,
                   c.classification_name,
                   $statusLabelSql AS status_label,
                   CONCAT(COALESCE(holder.first_name, ''), ' ', COALESCE(holder.last_name, '')) AS current_holder_name,
                   ad.accountability_reference_number AS current_reference_number
            FROM asset a
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN unit_of_measure um ON a.unit_of_measure_id = um.unit_of_measure_id
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            LEFT JOIN issuance active_issue ON active_issue.issuance_id = (
                SELECT i2.issuance_id
                FROM issuance i2
                WHERE i2.asset_id = a.asset_id
                  AND i2.status_id = 2
                ORDER BY COALESCE(i2.date_issued, NOW()) DESC, i2.issuance_id DESC
                LIMIT 1
            )
            LEFT JOIN accountability_document ad ON active_issue.accountability_document_id = ad.accountability_document_id
            LEFT JOIN user holder ON ad.issued_to_user_id = holder.user_id
            WHERE 1 = 1
        ";
        $bindings = [];

        if ($classificationId > 0) {
            $sql .= ' AND a.classification_id = ?';
            $bindings[] = $classificationId;
        }

        if ($statusId > 0) {
            $sql .= ' AND a.status_id = ?';
            $bindings[] = $statusId;
        }

        if ($search !== '') {
            $sql .= "
                AND (
                    a.property_number LIKE ?
                    OR COALESCE(ar.article_name, '') LIKE ?
                    OR COALESCE(a.description, '') LIKE ?
                    OR CONCAT(COALESCE(holder.first_name, ''), ' ', COALESCE(holder.last_name, '')) LIKE ?
                )
            ";
            $like = '%'.$search.'%';
            array_push($bindings, $like, $like, $like, $like);
        }

        $sql .= ' ORDER BY a.asset_id DESC';

        return response()->json([
            'property_cards' => DB::select($sql, $bindings),
        ]);
    }

    private function disposalListReport(Request $request): JsonResponse
    {
        if (!$this->tableExists('asset')) {
            return response()->json(['rows' => [], 'classifications' => [], 'fund_sources' => [], 'meta' => []]);
        }

        $this->ensureDisposalReportingTables();

        $search = trim((string) $request->query('search', ''));
        $classificationId = (int) $request->query('classification_id', 0);
        $fundSource = trim((string) $request->query('fund_source', ''));
        $status = trim((string) $request->query('status', 'active'));
        $statusLabelSql = $this->assetStatusLabelSql('a.status_id');

        $sql = "
            SELECT a.asset_id,
                   a.property_number,
                   a.description,
                   a.asset_value,
                   COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure,
                   a.date_acquired,
                   a.fund_source,
                   a.status_id,
                   ar.article_name,
                   c.classification_id,
                   c.classification_name,
                   o.office_name,
                   d.department_name,
                   s.supplier_name,
                   $statusLabelSql AS status_label,
                   dc.disposal_case_id,
                   dc.status AS disposal_case_status,
                   dc.reason AS disposal_reason,
                   dc.inspector_findings,
                   dc.validation_remarks,
                   dc.date_disposed AS case_date_disposed,
                   dc.mode_of_disposal AS case_mode_of_disposal,
                   dc.reference_number AS case_reference_number,
                   dc.final_remarks,
                   disp.date_disposed,
                   disp.reference_number,
                   disp.iirup_number,
                   disp.remarks AS disposal_remarks,
                   dt.mode_of_disposal,
                   CONCAT(COALESCE(rv.first_name, ''), ' ', COALESCE(rv.last_name, '')) AS reviewed_by_name,
                   CONCAT(COALESCE(fv.first_name, ''), ' ', COALESCE(fv.last_name, '')) AS finalized_by_name
            FROM asset a
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN unit_of_measure um ON a.unit_of_measure_id = um.unit_of_measure_id
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            LEFT JOIN office o ON a.office_id = o.office_id
            LEFT JOIN department d ON o.department_id = d.department_id
            LEFT JOIN supplier s ON a.supplier_id = s.supplier_id
            LEFT JOIN disposal_case dc ON dc.disposal_case_id = (
                SELECT dc2.disposal_case_id
                FROM disposal_case dc2
                WHERE dc2.asset_id = a.asset_id
                ORDER BY dc2.disposal_case_id DESC
                LIMIT 1
            )
            LEFT JOIN disposal disp ON disp.disposal_id = (
                SELECT disp2.disposal_id
                FROM disposal disp2
                WHERE disp2.asset_id = a.asset_id
                ORDER BY COALESCE(disp2.date_disposed, disp2.created_at) DESC, disp2.disposal_id DESC
                LIMIT 1
            )
            LEFT JOIN disposal_type dt ON disp.disposal_type_id = dt.disposal_type_id
            LEFT JOIN user rv ON dc.reviewed_by_user_id = rv.user_id
            LEFT JOIN user fv ON COALESCE(dc.finalized_by_user_id, disp.finalized_by_user_id) = fv.user_id
            WHERE a.status_id IN (5, 7)
        ";
        $bindings = [];

        if ($status === 'active' || $status === 'for_disposal') {
            $sql .= ' AND a.status_id = 5';
        } elseif ($status === 'disposed') {
            $sql .= ' AND a.status_id = 7';
        }

        if ($classificationId > 0) {
            $sql .= ' AND a.classification_id = ?';
            $bindings[] = $classificationId;
        }

        if ($fundSource !== '') {
            $sql .= ' AND COALESCE(a.fund_source, \'\') = ?';
            $bindings[] = $fundSource;
        }

        if ($search !== '') {
            $sql .= "
                AND (
                    a.property_number LIKE ?
                    OR COALESCE(ar.article_name, '') LIKE ?
                    OR COALESCE(a.description, '') LIKE ?
                    OR COALESCE(dc.reason, '') LIKE ?
                    OR COALESCE(disp.remarks, '') LIKE ?
                )
            ";
            $like = '%'.$search.'%';
            array_push($bindings, $like, $like, $like, $like, $like);
        }

        $sql .= ' ORDER BY a.status_id ASC, COALESCE(dc.updated_at, disp.date_disposed, a.asset_id) DESC, a.asset_id DESC LIMIT 500';
        $rows = collect(DB::select($sql, $bindings));

        return response()->json([
            'rows' => $rows->all(),
            'classifications' => $this->tableExists('classification')
                ? DB::table('classification')->select('classification_id', 'classification_name')->orderBy('classification_name')->get()
                : [],
            'fund_sources' => DB::table('asset')
                ->whereNotNull('fund_source')
                ->where('fund_source', '<>', '')
                ->distinct()
                ->orderBy('fund_source')
                ->pluck('fund_source'),
            'meta' => [
                'for_disposal' => $rows->where('status_id', 5)->count(),
                'disposed' => $rows->where('status_id', 7)->count(),
                'total_value' => $rows->sum(fn ($row) => (float) ($row->asset_value ?? 0)),
            ],
        ]);
    }

    private function physicalCountPpeReport(Request $request, bool $semiExpendable = false): JsonResponse
    {
        if (!$this->tableExists('asset')) {
            return response()->json(['rows' => [], 'classifications' => [], 'fund_sources' => []]);
        }

        $search = trim((string) $request->query('search', ''));
        $classificationId = (int) $request->query('classification_id', 0);
        $fundSource = trim((string) $request->query('fund_source', ''));
        $year = (int) $request->query('year', (int) date('Y'));
        if ($year < 2000 || $year > 2100) {
            $year = (int) date('Y');
        }
        $verification = app(\App\Services\PhysicalVerification::class);
        $sessions = Schema::hasTable('inventory_count_session')
            ? DB::table('inventory_count_session')->get()->filter(fn ($s) => $verification->year($s) === $year && empty($s->parent_inventory_session_id))->values()
            : collect();
        $selectedSessionId = (int) $request->query('session_id', 0);
        if (!$selectedSessionId && Schema::hasTable('inventory_year_count')) {
            $selectedSessionId = (int) DB::table('inventory_year_count')->where('inventory_year', $year)->value('inventory_count_session_id');
        }
        if (!$selectedSessionId && $sessions->count() === 1) $selectedSessionId = (int) $sessions->first()->inventory_count_session_id;
        $selectedSession = $sessions->firstWhere('inventory_count_session_id', $selectedSessionId);
        abort_if($request->filled('session_id') && (int) $request->query('session_id') > 0 && !$selectedSession, 422, 'Select a main inventory session from the report year.');
        if ($selectedSession) $selectedSession = DB::table('inventory_count_session')->where('inventory_count_session_id', $selectedSessionId)->lockForUpdate()->first();
        $decisions = $selectedSession ? $verification->decisions($selectedSessionId) : collect();
        $unresolved = $selectedSession ? $verification->unresolved($selectedSession, $decisions) : null;
        $canFinalize = $selectedSession && (empty($selectedSession->reopened_at) || (int) $selectedSession->status_id === 14) && $unresolved === 0 && Schema::hasTable(\App\Services\PhysicalVerification::TABLE);
        if ($request->boolean('final')) {
            abort_unless($canFinalize, 422, $selectedSession
                ? "Cannot finalize: resolve all pending verifications and complete any reopened count first ($unresolved unresolved assets)."
                : 'Select an inventory session with completed physical verification before exporting.');
        }
        $classificationCodeSelect = $this->columnExists('classification', 'classification_code')
            ? 'c.classification_code'
            : 'NULL';

        $sql = "
            SELECT a.asset_id,
                   COALESCE(ar.article_name, 'Unspecified Article') AS article_name,
                   a.description,
                   a.property_number,
                   COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure,
                   COALESCE(a.asset_value, 0) AS unit_value,
                   COALESCE(c.classification_name, 'Unclassified') AS classification_name,
                   $classificationCodeSelect AS classification_code,
                   a.classification_id,
                   COALESCE(NULLIF(a.fund_source, ''), 'Unspecified Fund') AS fund_source,
                   CONCAT(COALESCE(holder.first_name, ''), ' ', COALESCE(holder.last_name, '')) AS current_holder_name,
                   COALESCE(o.office_name, d.department_name, '') AS accountable_office
            FROM asset a
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN unit_of_measure um ON a.unit_of_measure_id = um.unit_of_measure_id
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            LEFT JOIN office o ON a.office_id = o.office_id
            LEFT JOIN department d ON o.department_id = d.department_id
            LEFT JOIN issuance active_issue ON active_issue.issuance_id = (
                SELECT i2.issuance_id
                FROM issuance i2
                WHERE i2.asset_id = a.asset_id
                  AND i2.date_issued <= '{$year}-12-31 23:59:59'
                  AND (i2.date_returned IS NULL OR i2.date_returned > '{$year}-12-31 23:59:59')
                ORDER BY COALESCE(i2.date_issued, NOW()) DESC, i2.issuance_id DESC
                LIMIT 1
            )
            LEFT JOIN accountability_document ad ON active_issue.accountability_document_id = ad.accountability_document_id
            LEFT JOIN user holder ON ad.issued_to_user_id = holder.user_id
            WHERE (a.date_acquired IS NULL OR a.date_acquired <= '{$year}-12-31')
        ";
        $bindings = [];
        if ($selectedSession) {
            $scopeIds = $verification->assets($selectedSession)->pluck('a.asset_id')->all();
            if ($scopeIds) {
                $sql .= ' AND a.asset_id IN ('.implode(',', array_fill(0, count($scopeIds), '?')).')';
                array_push($bindings, ...$scopeIds);
            } else {
                $sql .= ' AND 1 = 0';
            }
        }
        // Match the ICS/PAR issuance threshold, including exactly 50,000 in PPE.
        $sql .= $semiExpendable
            ? ' AND COALESCE(a.asset_value, 0) < ?'
            : ' AND COALESCE(a.asset_value, 0) >= ?';
        $bindings[] = 50000;
        if ($this->tableExists('disposal')) {
            $sql .= ' AND NOT EXISTS (SELECT 1 FROM disposal dp WHERE dp.asset_id = a.asset_id AND dp.date_disposed <= ?)';
            $bindings[] = $year.'-12-31';
        }

        if ($classificationId > 0) {
            $sql .= ' AND a.classification_id = ?';
            $bindings[] = $classificationId;
        }

        if ($fundSource !== '') {
            $sql .= ' AND a.fund_source = ?';
            $bindings[] = $fundSource;
        }

        if ($search !== '') {
            $sql .= " AND (
                COALESCE(ar.article_name, '') LIKE ?
                OR COALESCE(a.description, '') LIKE ?
                OR COALESCE(a.property_number, '') LIKE ?
                OR COALESCE(c.classification_name, '') LIKE ?
            )";
            $like = '%'.$search.'%';
            array_push($bindings, $like, $like, $like, $like);
        }

        $sql .= ' ORDER BY c.classification_name ASC, ar.article_name ASC, a.property_number ASC';

        $conditionLabels = DB::table('condition_rate')->pluck('condition_label', 'condition_rate_id');
        $rows = collect(DB::select($sql, $bindings))->map(function ($row) use ($decisions, $conditionLabels) {
            $decision = $decisions->get($row->asset_id);
            $result = $decision->result ?? 'pending';
            $physicalCountQty = match ($result) { 'found' => 1, 'not_found' => 0, default => null };
            $holder = trim((string) ($row->current_holder_name ?? ''));
            $remarks = match ($result) {
                'found' => 'Verified found; Condition: '.($conditionLabels->get($decision->observed_condition_rate_id) ?? 'Unspecified').'; Location: '.$decision->observed_location.'; Accountability: '.$decision->accountability_findings,
                'not_found' => 'Verified not found',
                'recheck' => 'Needs recheck — physical count unresolved',
                default => 'Pending physical verification',
            };
            if ($decision) $remarks .= '; '.$decision->remarks;
            if ($holder !== '') {
                $remarks .= '/'.$holder;
            }

            return [
                'asset_id' => (int) $row->asset_id,
                'article_name' => $row->article_name,
                'description' => $row->description ?: $row->article_name,
                'property_number' => $row->property_number,
                'unit_of_measure' => $row->unit_of_measure,
                'unit_value' => (float) $row->unit_value,
                'quantity_property_card' => 1,
                'quantity_physical_count' => $physicalCountQty,
                'physical_verification_status' => $result,
                'physical_verified_at' => $decision->recorded_at ?? null,
                'physical_verified_by_user_id' => $decision->recorded_by_user_id ?? null,
                'shortage_quantity' => $physicalCountQty === 0 ? 1 : null,
                'shortage_value' => $physicalCountQty === 0 ? (float) $row->unit_value : null,
                'overage_quantity' => null,
                'overage_value' => null,
                'remarks' => $remarks,
                'classification_id' => $row->classification_id,
                'classification_name' => $row->classification_name,
                'classification_code' => $row->classification_code,
                'fund_source' => $row->fund_source,
                'accountable_office' => $row->accountable_office,
            ];
        })->values();

        $classificationColumns = ['classification_id', 'classification_name'];
        if ($this->columnExists('classification', 'classification_code')) {
            $classificationColumns[] = 'classification_code';
        }

        return response()->json([
            'rows' => $rows,
            'classifications' => DB::table('classification')
                ->select($classificationColumns)
                ->orderBy('classification_name')
                ->get(),
            'fund_sources' => DB::table('asset')
                ->select('fund_source')
                ->whereNotNull('fund_source')
                ->where('fund_source', '<>', '')
                ->distinct()
                ->orderBy('fund_source')
                ->pluck('fund_source'),
            'meta' => [
                'year' => $year,
                'session_id' => $selectedSessionId ?: null,
                'session_name' => $selectedSession->session_name ?? null,
                'sessions' => $sessions->map(fn ($s) => ['inventory_count_session_id' => $s->inventory_count_session_id, 'session_name' => $s->session_name])->values(),
                'unresolved_count' => $unresolved,
                'can_finalize' => (bool) $canFinalize,
                'report_state' => $request->boolean('final') ? 'final' : 'draft',
                'revision_number' => (int) ($selectedSession->revision_number ?? 1),
                'physical_count_completed' => (int) ($selectedSession->status_id ?? 0) === 14,
                'reconciliation_note' => 'Physical count completion does not certify discrepancy clearance.',
                'as_at' => $year.'-12-31',
                'total_value' => $rows->sum('unit_value'),
                'total_property_card_quantity' => $rows->sum('quantity_property_card'),
                'total_physical_count_quantity' => $rows->sum('quantity_physical_count'),
            ],
        ]);
    }

    private function propertyCardDetail(int $assetId): JsonResponse
    {
        if ($assetId <= 0) {
            return response()->json(['message' => 'Invalid asset_id'], 400);
        }

        if (!$this->tableExists('asset')) {
            return response()->json(['message' => 'Asset table is not available'], 500);
        }

        $statusLabelSql = $this->assetStatusLabelSql('a.status_id');

        $asset = DB::selectOne("
            SELECT a.asset_id,
                   a.property_number,
                   a.description,
                   a.asset_value,
                   COALESCE(NULLIF(um.unit_name, ''), 'unit') AS unit_of_measure,
                   a.date_acquired,
                   a.fund_source,
                   a.status_id,
                   a.po_number,
                   a.invoice_number,
                   ar.article_name AS asset_name,
                   c.classification_name,
                   c.standard_useful_life_years,
                   o.office_name,
                   d.department_name,
                   s.supplier_name,
                   $statusLabelSql AS status_label,
                   CONCAT(COALESCE(holder.first_name, ''), ' ', COALESCE(holder.last_name, '')) AS current_holder_name,
                   ad.accountability_reference_number AS current_reference_number,
                   ad.reference_type AS current_reference_type
            FROM asset a
            LEFT JOIN article ar ON a.article_id = ar.article_id
            LEFT JOIN unit_of_measure um ON a.unit_of_measure_id = um.unit_of_measure_id
            LEFT JOIN classification c ON a.classification_id = c.classification_id
            LEFT JOIN office o ON a.office_id = o.office_id
            LEFT JOIN department d ON o.department_id = d.department_id
            LEFT JOIN supplier s ON a.supplier_id = s.supplier_id
            LEFT JOIN issuance active_issue ON active_issue.issuance_id = (
                SELECT i2.issuance_id
                FROM issuance i2
                WHERE i2.asset_id = a.asset_id
                  AND i2.status_id = 2
                ORDER BY COALESCE(i2.date_issued, NOW()) DESC, i2.issuance_id DESC
                LIMIT 1
            )
            LEFT JOIN accountability_document ad ON active_issue.accountability_document_id = ad.accountability_document_id
            LEFT JOIN user holder ON ad.issued_to_user_id = holder.user_id
            WHERE a.asset_id = ?
            LIMIT 1
        ", [$assetId]);

        if (!$asset) {
            return response()->json(['message' => 'Asset not found'], 404);
        }

        $issuances = $this->tableExists('issuance')
            ? DB::select("
                SELECT i.issuance_id,
                       i.asset_id,
                       i.date_issued,
                       i.date_returned,
                       i.status_id,
                       i.transaction_type_id,
                       i.remarks,
                       ad.reference_type,
                       ad.accountability_reference_number,
                       ad.issued_to_user_id,
                       ad.issued_by_user_id,
                       to_user.first_name AS to_first_name,
                       to_user.last_name AS to_last_name,
                       by_user.first_name AS by_first_name,
                       by_user.last_name AS by_last_name
                FROM issuance i
                LEFT JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                LEFT JOIN user to_user ON ad.issued_to_user_id = to_user.user_id
                LEFT JOIN user by_user ON ad.issued_by_user_id = by_user.user_id
                WHERE i.asset_id = ?
                ORDER BY COALESCE(i.date_issued, NOW()) ASC, i.issuance_id ASC
            ", [$assetId])
            : [];

        $transferLogs = $this->tableExists('asset_transfer_logs')
            ? DB::select("
                SELECT atl.asset_id,
                       atl.transfer_date,
                       atl.remarks,
                       atl.transfer_from,
                       atl.transfer_to,
                       from_user.first_name AS from_first_name,
                       from_user.last_name AS from_last_name,
                       to_user.first_name AS to_first_name,
                       to_user.last_name AS to_last_name
                FROM asset_transfer_logs atl
                LEFT JOIN user from_user ON atl.transfer_from = from_user.user_id
                LEFT JOIN user to_user ON atl.transfer_to = to_user.user_id
                WHERE atl.asset_id = ?
                ORDER BY COALESCE(atl.transfer_date, NOW()) ASC
            ", [$assetId])
            : [];

        return response()->json([
            'property_card' => $asset,
            'movements' => $this->buildPropertyCardMovements($asset, $issuances, $transferLogs),
        ]);
    }

    private function buildPropertyCardMovements(object $asset, array $issuances, array $transferLogs): array
    {
        $movements = [];
        $assetValue = (float) ($asset->asset_value ?? 0);

        if (!empty($asset->date_acquired)) {
            $receiptReference = trim(implode(' / ', array_filter([
                $asset->po_number ? 'PO: '.$asset->po_number : null,
                $asset->invoice_number ? 'Invoice: '.$asset->invoice_number : null,
            ])));

            $movements[] = [
                'date' => $asset->date_acquired,
                'transaction_label' => 'Receipt',
                'reference_number' => $receiptReference !== '' ? $receiptReference : 'Initial Receipt',
                'party' => trim((string) ($asset->office_name ?? '')) ?: 'Property Office',
                'quantity_in' => 1,
                'quantity_out' => 0,
                'amount' => $assetValue,
                'remarks' => trim((string) ($asset->supplier_name ?? '')),
                'sort_weight' => 10,
            ];
        }

        foreach ($issuances as $issuance) {
            $issuedToName = $this->fullName($issuance->to_first_name ?? null, $issuance->to_last_name ?? null);
            $issuedByName = $this->fullName($issuance->by_first_name ?? null, $issuance->by_last_name ?? null);
            $referenceNumber = trim(implode(' ', array_filter([
                trim((string) ($issuance->reference_type ?? '')),
                trim((string) ($issuance->accountability_reference_number ?? '')),
            ])));

            if (!empty($issuance->date_issued)) {
                $issueRemarks = [];
                if ($issuedByName !== '') {
                    $issueRemarks[] = 'Issued by '.$issuedByName;
                }
                if (!empty($issuance->remarks)) {
                    $issueRemarks[] = trim((string) $issuance->remarks);
                }

                $movements[] = [
                    'date' => $issuance->date_issued,
                    'transaction_label' => 'Issue',
                    'reference_number' => $referenceNumber !== '' ? $referenceNumber : '-',
                    'party' => $issuedToName !== '' ? $issuedToName : '-',
                    'quantity_in' => 0,
                    'quantity_out' => 1,
                    'amount' => $assetValue,
                    'remarks' => implode(' | ', $issueRemarks),
                    'sort_weight' => 20,
                ];
            }

            if (!empty($issuance->date_returned)) {
                $returnRemarks = !empty($issuance->remarks) ? trim((string) $issuance->remarks) : 'Returned to stock';

                $movements[] = [
                    'date' => $issuance->date_returned,
                    'transaction_label' => 'Return',
                    'reference_number' => $referenceNumber !== '' ? $referenceNumber : '-',
                    'party' => $issuedToName !== '' ? $issuedToName : '-',
                    'quantity_in' => 1,
                    'quantity_out' => 0,
                    'amount' => $assetValue,
                    'remarks' => $returnRemarks,
                    'sort_weight' => 40,
                ];
            }
        }

        foreach ($transferLogs as $transfer) {
            $fromName = $this->fullName($transfer->from_first_name ?? null, $transfer->from_last_name ?? null);
            $toName = $this->fullName($transfer->to_first_name ?? null, $transfer->to_last_name ?? null);

            $movements[] = [
                'date' => $transfer->transfer_date,
                'transaction_label' => 'Transfer',
                'reference_number' => 'Transfer Log',
                'party' => trim($fromName.($fromName !== '' && $toName !== '' ? ' -> ' : '').$toName) ?: '-',
                'quantity_in' => 0,
                'quantity_out' => 0,
                'amount' => $assetValue,
                'remarks' => trim((string) ($transfer->remarks ?? '')),
                'sort_weight' => 30,
            ];
        }

        usort($movements, function (array $left, array $right) {
            $leftTs = strtotime((string) ($left['date'] ?? '')) ?: 0;
            $rightTs = strtotime((string) ($right['date'] ?? '')) ?: 0;

            if ($leftTs === $rightTs) {
                return ($left['sort_weight'] ?? 0) <=> ($right['sort_weight'] ?? 0);
            }

            return $leftTs <=> $rightTs;
        });

        $balance = 0;
        foreach ($movements as &$movement) {
            $balance += (int) ($movement['quantity_in'] ?? 0);
            $balance -= (int) ($movement['quantity_out'] ?? 0);
            $movement['balance'] = $balance;
            unset($movement['sort_weight']);
        }
        unset($movement);

        return $movements;
    }

    private function fullName(?string $firstName, ?string $lastName): string
    {
        return trim(implode(' ', array_filter([
            trim((string) ($firstName ?? '')),
            trim((string) ($lastName ?? '')),
        ])));
    }

    private function assetStatusLabelSql(string $column): string
    {
        return "CASE
            WHEN $column = 1 THEN 'In Stock'
            WHEN $column = 2 THEN 'Issued'
            WHEN $column = 3 THEN 'Returned'
            WHEN $column = 4 THEN 'Under Maintenance'
            WHEN $column = 5 THEN 'Condemned'
            WHEN $column = 7 THEN 'Disposed / Archived'
            ELSE 'Unknown'
        END";
    }

    private function ensureDisposalReportingTables(): void
    {
        app(\App\Services\MaintenanceDisposalSchemaPrerequisites::class)->assertDisposal();
    }

    private function scalarInt(string $sql): int
    {
        try {
            $row = DB::selectOne($sql);
        } catch (\Throwable) {
            return 0;
        }

        return (int) ($row->total ?? 0);
    }

    private function tableExists(string $tableName): bool
    {
        return Schema::hasTable($tableName);
    }

    private function columnExists(string $tableName, string $columnName): bool
    {
        return Schema::hasColumn($tableName, $columnName);
    }
}
