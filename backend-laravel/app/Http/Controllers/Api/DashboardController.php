<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class DashboardController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $guard = $this->ensureCan($request, 'accountability.review', 'Only Property Custodian can access the operational dashboard');
        if ($guard !== null) {
            return $guard;
        }

        if (!$this->tableExists('asset')) {
            return response()->json([
                'total_assets' => 0,
                'available_assets' => 0,
                'issued_assets' => 0,
                'maintenance_assets' => 0,
                'condition_monitor' => ['new' => 0, 'good' => 0, 'fair' => 0, 'poor' => 0, 'condemned' => 0],
                'classification_breakdown' => [],
                'classification_breakdown_by_condition' => ['new' => [], 'good' => [], 'fair' => [], 'poor' => [], 'condemned' => []],
                'attention_summary' => $this->emptyAttentionSummary(),
                'top_accountable_users' => [],
                'recent_issuance_records' => [],
                'recent_activity' => [],
                'error' => 'Asset table is missing.',
            ]);
        }

        $hasStatusId = $this->columnExists('asset', 'status_id');
        $hasConditionRateId = $this->columnExists('asset', 'condition_rate_id');
        $hasAssetClassificationId = $this->columnExists('asset', 'classification_id');

        $response = [
            'total_assets' => $this->countQuery('SELECT COUNT(*) AS total FROM asset'.($hasStatusId ? ' WHERE status_id IS NULL OR status_id <> 7' : '')),
            'available_assets' => $hasStatusId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE status_id = 1') : 0,
            'issued_assets' => $hasStatusId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE status_id = 2') : 0,
            'maintenance_assets' => $hasStatusId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE status_id = 4') : 0,
            'condition_monitor' => [
                'new' => $hasConditionRateId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE (condition_rate_id = 1 OR condition_rate_id IS NULL)'.($hasStatusId ? ' AND (status_id IS NULL OR status_id <> 7)' : '')) : 0,
                'good' => $hasConditionRateId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE (condition_rate_id = 2)'.($hasStatusId ? ' AND (status_id IS NULL OR status_id <> 7)' : '')) : 0,
                'fair' => $hasConditionRateId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE (condition_rate_id = 3)'.($hasStatusId ? ' AND (status_id IS NULL OR status_id <> 7)' : '')) : 0,
                'poor' => $hasConditionRateId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE condition_rate_id IN (4,5)'.($hasStatusId ? ' AND (status_id IS NULL OR status_id <> 7)' : '')) : 0,
                'condemned' => $hasStatusId ? $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE status_id = 5') : 0,
            ],
            'classification_breakdown' => [],
            'classification_breakdown_by_condition' => [
                'new' => [],
                'good' => [],
                'fair' => [],
                'poor' => [],
                'condemned' => [],
            ],
            'attention_summary' => $this->emptyAttentionSummary(),
            'top_accountable_users' => [],
            'recent_issuance_records' => [],
            'recent_activity' => [],
        ];

        $response['attention_summary'] = $this->attentionSummary($hasStatusId, $hasConditionRateId);

        if ($hasAssetClassificationId && $this->tableExists('classification')) {
            $response['classification_breakdown'] = $this->classificationBreakdown();

            if ($hasConditionRateId) {
                $response['classification_breakdown_by_condition']['new'] = $this->classificationBreakdown('a.condition_rate_id = 1 OR a.condition_rate_id IS NULL');
                $response['classification_breakdown_by_condition']['good'] = $this->classificationBreakdown('a.condition_rate_id = 2');
                $response['classification_breakdown_by_condition']['fair'] = $this->classificationBreakdown('a.condition_rate_id = 3');
                $response['classification_breakdown_by_condition']['poor'] = $this->classificationBreakdown('a.condition_rate_id IN (4,5)'.($hasStatusId ? ' AND (a.status_id IS NULL OR a.status_id <> 7)' : ''));
            }
            if ($hasStatusId) {
                $response['classification_breakdown_by_condition']['condemned'] = $this->classificationBreakdown('a.status_id = 5');
            }
        }

        if ($this->tableExists('issuance')) {
            $response['recent_issuance_records'] = $this->recentIssuanceRecords();
            $response['recent_activity'] = $this->recentActivity();
            $response['top_accountable_users'] = $this->topAccountableUsers();
        }

        return response()->json($response);
    }

    private function emptyAttentionSummary(): array
    {
        return [
            'poor_condition_assets' => 0,
            'condemned_assets' => 0,
            'maintenance_assets' => 0,
            'issued_over_90_days' => 0,
            'pending_inspections' => 0,
            'disposal_candidates' => 0,
        ];
    }

    private function attentionSummary(bool $hasStatusId, bool $hasConditionRateId): array
    {
        $summary = $this->emptyAttentionSummary();

        if ($hasConditionRateId) {
            $summary['poor_condition_assets'] = $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE condition_rate_id IN (4,5)'.($hasStatusId ? ' AND (status_id IS NULL OR status_id <> 7)' : ''));
        }

        if ($hasStatusId) {
            $summary['condemned_assets'] = $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE status_id = 5');
            $summary['maintenance_assets'] = $this->countQuery('SELECT COUNT(*) AS total FROM asset WHERE status_id = 4');
        }

        if ($this->tableExists('issuance') && $this->columnExists('issuance', 'status_id')) {
            $dateColumn = $this->columnExists('issuance', 'date_issued')
                ? 'date_issued'
                : ($this->columnExists('issuance', 'issuance_date') ? 'issuance_date' : '');

            if ($dateColumn !== '') {
                $summary['issued_over_90_days'] = $this->countQuery("
                    SELECT COUNT(*) AS total
                    FROM issuance
                    WHERE status_id = 2
                      AND $dateColumn IS NOT NULL
                      AND $dateColumn < DATE_SUB(CURDATE(), INTERVAL 90 DAY)
                ");
            }
        }

        if ($this->tableExists('inspection_assignment')) {
            $summary['pending_inspections'] = $this->countQuery("
                SELECT COUNT(*) AS total
                FROM inspection_assignment
                WHERE status IN ('Pending', 'Assigned', 'In Progress', 'Returned for Clarification')
            ");
        }

        if ($this->tableExists('inventory_count') && $this->columnExists('inventory_count', 'disposal_verification_status')) {
            $summary['disposal_candidates'] = $this->countQuery("
                SELECT COUNT(*) AS total
                FROM inventory_count
                WHERE disposal_verification_status = 'candidate'
            ");
        }

        return $summary;
    }

    private function recentIssuanceRecords(): array
    {
        $hasIssuanceDate = $this->columnExists('issuance', 'issuance_date');
        $hasDateIssued = $this->columnExists('issuance', 'date_issued');
        $dateColumn = $hasIssuanceDate ? 'i.issuance_date' : ($hasDateIssued ? 'i.date_issued' : 'NOW()');

        $hasRefPar = $this->columnExists('issuance', 'reference_par_number');
        $hasTransType = $this->columnExists('issuance', 'transaction_type');
        $hasUserId = $this->columnExists('issuance', 'user_id');
        $hasAdId = $this->columnExists('issuance', 'accountability_document_id');
        $hasStatusIdIssuance = $this->columnExists('issuance', 'status_id');
        $hasAssetId = $this->columnExists('issuance', 'asset_id');
        $hasDateReturned = $this->columnExists('issuance', 'date_returned');

        $accountabilityJoin = '';
        $accountabilityRefExpr = "''";
        $accountabilityTypeExpr = "''";
        if ($hasAdId && $this->tableExists('accountability_document')) {
            $accountabilityJoin = 'LEFT JOIN accountability_document adref ON i.accountability_document_id = adref.accountability_document_id';
            $accountabilityRefExpr = $this->columnExists('accountability_document', 'accountability_reference_number')
                ? "COALESCE(NULLIF(TRIM(adref.accountability_reference_number), ''), '')"
                : "''";
            $accountabilityTypeExpr = $this->columnExists('accountability_document', 'reference_type')
                ? "COALESCE(NULLIF(TRIM(adref.reference_type), ''), '')"
                : "''";
        }

        $referenceParts = [$accountabilityRefExpr];
        if ($hasRefPar) {
            $referenceParts[] = "NULLIF(TRIM(i.reference_par_number), '')";
        }
        $referenceParts[] = "CONCAT('ISS-', DATE_FORMAT($dateColumn, '%Y'), '-', LPAD(i.issuance_id, 3, '0'))";
        $referenceExpr = 'COALESCE('.implode(', ', $referenceParts).')';

        $typeExpr = $hasRefPar
            ? "CASE WHEN $accountabilityTypeExpr <> '' THEN $accountabilityTypeExpr WHEN i.reference_par_number LIKE 'ICS%' THEN 'ICS' WHEN i.reference_par_number LIKE 'PAR%' THEN 'PAR' "
                . ($hasTransType ? "WHEN i.transaction_type IS NOT NULL AND TRIM(i.transaction_type) <> '' THEN i.transaction_type " : '')
                . "ELSE 'Issuance' END"
            : ($hasTransType ? "COALESCE(NULLIF($accountabilityTypeExpr, ''), NULLIF(TRIM(i.transaction_type), ''), 'Issuance')" : "COALESCE(NULLIF($accountabilityTypeExpr, ''), 'Issuance')");

        if ($hasUserId && $this->tableExists('user')) {
            $userJoin = 'LEFT JOIN user u ON i.user_id = u.user_id';
            $issuedToExpr = "TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')))";
        } elseif ($hasAdId && $this->tableExists('accountability_document') && $this->tableExists('user')) {
            $userJoin = 'LEFT JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id LEFT JOIN user u ON ad.issued_to_user_id = u.user_id';
            $issuedToExpr = "TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')))";
        } else {
            $userJoin = '';
            $issuedToExpr = "'-'";
        }

        $statusJoin = ($hasStatusIdIssuance && $this->tableExists('status')) ? 'LEFT JOIN status s ON i.status_id = s.status_id' : '';
        $statusExpr = ($hasStatusIdIssuance && $this->tableExists('status')) ? "COALESCE(s.status_label, 'Active')" : "'Active'";
        $returnedExpr = $hasDateReturned ? 'i.date_returned' : 'NULL';

        $assetJoin = '';
        $assetNameExpr = "'-'";
        $officeNameExpr = "'-'";
        if ($hasAssetId && $this->tableExists('asset')) {
            $assetJoin = 'LEFT JOIN asset a ON i.asset_id = a.asset_id';
            if ($this->tableExists('article') && $this->columnExists('asset', 'article_id')) {
                $assetJoin .= ' LEFT JOIN article ar ON a.article_id = ar.article_id';
                $assetNameExpr = "COALESCE(ar.article_name, a.description, '-')";
            } elseif ($this->columnExists('asset', 'description')) {
                $assetNameExpr = "COALESCE(a.description, '-')";
            }

            if ($this->tableExists('office') && $this->columnExists('asset', 'office_id')) {
                $assetJoin .= ' LEFT JOIN office o ON a.office_id = o.office_id';
                $officeNameExpr = "COALESCE(o.office_name, '-')";
            }
        }

        return DB::select("
            SELECT
                $referenceExpr AS reference_no,
                $typeExpr AS reference_type,
                $assetNameExpr AS asset_name,
                $officeNameExpr AS office_name,
                $issuedToExpr AS issued_to,
                $dateColumn AS date_issued,
                $returnedExpr AS date_returned,
                $statusExpr AS status_label
            FROM issuance i
            $accountabilityJoin
            $userJoin
            $statusJoin
            $assetJoin
            ORDER BY $dateColumn DESC
            LIMIT 8
        ");
    }

    private function topAccountableUsers(): array
    {
        if (!$this->tableExists('issuance') || !$this->tableExists('user') || !$this->columnExists('issuance', 'status_id')) {
            return [];
        }

        $dateColumn = $this->columnExists('issuance', 'date_issued')
            ? 'i.date_issued'
            : ($this->columnExists('issuance', 'issuance_date') ? 'i.issuance_date' : 'NULL');

        if ($this->columnExists('issuance', 'user_id')) {
            $join = 'JOIN user u ON i.user_id = u.user_id';
        } elseif ($this->columnExists('issuance', 'accountability_document_id') && $this->tableExists('accountability_document')) {
            $join = 'JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id JOIN user u ON ad.issued_to_user_id = u.user_id';
        } else {
            return [];
        }

        return DB::select("
            SELECT
                u.user_id,
                TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))) AS full_name,
                COUNT(i.issuance_id) AS issued_count,
                MIN($dateColumn) AS earliest_issue_date
            FROM issuance i
            $join
            WHERE i.status_id = 2
            GROUP BY u.user_id, u.first_name, u.last_name
            ORDER BY issued_count DESC, full_name ASC
            LIMIT 5
        ");
    }

    private function recentActivity(): array
    {
        $hasIssuanceDate = $this->columnExists('issuance', 'issuance_date');
        $hasDateIssued = $this->columnExists('issuance', 'date_issued');
        $dateColumn = $hasIssuanceDate ? 'i.issuance_date' : ($hasDateIssued ? 'i.date_issued' : 'NOW()');

        $assetJoin = ($this->tableExists('asset') && $this->columnExists('issuance', 'asset_id'))
            ? 'LEFT JOIN asset a ON i.asset_id = a.asset_id LEFT JOIN article ar ON a.article_id = ar.article_id'
            : '';
        $assetNameExpr = ($this->tableExists('asset') && $this->columnExists('issuance', 'asset_id'))
            ? "COALESCE(ar.article_name, '-')"
            : "'-'";

        $hasUserId = $this->columnExists('issuance', 'user_id');
        $hasAdId = $this->columnExists('issuance', 'accountability_document_id');
        if ($hasUserId && $this->tableExists('user')) {
            $userJoin = 'LEFT JOIN user u ON i.user_id = u.user_id';
        } elseif ($hasAdId && $this->tableExists('accountability_document') && $this->tableExists('user')) {
            $userJoin = 'LEFT JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id LEFT JOIN user u ON ad.issued_to_user_id = u.user_id';
        } else {
            $userJoin = '';
        }

        $firstNameExpr = $userJoin !== '' ? "COALESCE(u.first_name, '')" : "''";
        $lastNameExpr = $userJoin !== '' ? "COALESCE(u.last_name, '')" : "''";

        return DB::select("
            SELECT
                $dateColumn AS issuance_date,
                $assetNameExpr AS asset_name,
                $firstNameExpr AS first_name,
                $lastNameExpr AS last_name
            FROM issuance i
            $assetJoin
            $userJoin
            ORDER BY $dateColumn DESC
            LIMIT 5
        ");
    }

    private function classificationBreakdown(string $joinCondition = '', int $limit = 6): array
    {
        $conditionSql = trim($joinCondition) !== '' ? " AND ($joinCondition)" : '';
        $safeLimit = $limit > 0 ? $limit : 6;
        if ($this->columnExists('asset', 'status_id')) $conditionSql .= ' AND (a.status_id IS NULL OR a.status_id <> 7)';

        if ($this->columnExists('asset', 'classification_id') && $this->tableExists('classification')) {
            return DB::select("
                SELECT c.classification_name, COUNT(a.asset_id) AS total
                FROM classification c
                LEFT JOIN asset a ON a.classification_id = c.classification_id$conditionSql
                GROUP BY c.classification_id, c.classification_name
                HAVING COUNT(a.asset_id) > 0
                ORDER BY total DESC, c.classification_name ASC
                LIMIT $safeLimit
            ");
        }

        return [];
    }

    private function countQuery(string $sql): int
    {
        $row = DB::selectOne($sql);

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
