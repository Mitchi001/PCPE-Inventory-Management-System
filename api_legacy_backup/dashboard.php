<?php
include(__DIR__ . '/../includes/cors.php');
include(__DIR__ . '/../includes/db_connect.php');

$response = [];

function tableExists($conn, $tableName) {
  $safeTable = $conn->real_escape_string($tableName);
  $sql = "SELECT 1 FROM INFORMATION_SCHEMA.TABLES
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = '$safeTable'
          LIMIT 1";
  $res = $conn->query($sql);
  return $res && $res->num_rows > 0;
}

function columnExists($conn, $tableName, $columnName) {
  $safeTable = $conn->real_escape_string($tableName);
  $safeColumn = $conn->real_escape_string($columnName);
  $sql = "SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = '$safeTable'
            AND COLUMN_NAME = '$safeColumn'
          LIMIT 1";
  $res = $conn->query($sql);
  return $res && $res->num_rows > 0;
}

function countFromQuery($conn, $sql) {
  $res = $conn->query($sql);
  if (!$res) return 0;
  $row = $res->fetch_assoc();
  return (int)($row['total'] ?? 0);
}

function classificationBreakdown($conn, $joinCondition = '', $limit = 6) {
  $conditionSql = trim($joinCondition) !== '' ? " AND ($joinCondition)" : '';
  $safeLimit = (int)$limit;
  if ($safeLimit <= 0) $safeLimit = 6;

  $sql = "SELECT ac.classification_name, COUNT(a.asset_id) AS total
          FROM asset_classification ac
          LEFT JOIN asset a ON a.asset_classification_id = ac.asset_classification_id$conditionSql
          GROUP BY ac.asset_classification_id, ac.classification_name
          HAVING COUNT(a.asset_id) > 0
          ORDER BY total DESC, ac.classification_name ASC
          LIMIT $safeLimit";
  $result = $conn->query($sql);
  return $result ? $result->fetch_all(MYSQLI_ASSOC) : [];
}

if (!tableExists($conn, 'asset')) {
  echo json_encode([
    'total_assets' => 0,
    'available_assets' => 0,
    'issued_assets' => 0,
    'maintenance_assets' => 0,
    'condition_monitor' => ['new' => 0, 'good' => 0, 'fair' => 0, 'poor' => 0, 'condemned' => 0],
    'classification_breakdown' => [],
    'classification_breakdown_by_condition' => ['new' => [], 'good' => [], 'fair' => [], 'poor' => [], 'condemned' => []],
    'recent_issuance_records' => [],
    'recent_activity' => [],
    'error' => 'Asset table is missing.'
  ]);
  exit;
}

$hasStatusId = columnExists($conn, 'asset', 'status_id');
$hasConditionRateId = columnExists($conn, 'asset', 'condition_rate_id');
$hasAssetClassificationId = columnExists($conn, 'asset', 'asset_classification_id');

// 1-4. Main counters
$response['total_assets'] = countFromQuery($conn, "SELECT COUNT(*) as total FROM asset");
$response['available_assets'] = $hasStatusId
  ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE status_id = 1")
  : 0;
$response['issued_assets'] = $hasStatusId
  ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE status_id = 2")
  : 0;
$response['maintenance_assets'] = $hasStatusId
  ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE status_id = 4")
  : 0;

// 5. Dashboard condition monitor
$response['condition_monitor'] = [
  'new' => $hasConditionRateId ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE condition_rate_id = 1 OR condition_rate_id IS NULL") : 0,
  'good' => $hasConditionRateId ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE condition_rate_id = 2") : 0,
  'fair' => $hasConditionRateId ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE condition_rate_id = 3") : 0,
  'poor' => $hasConditionRateId ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE condition_rate_id IN (4,5)") : 0,
  'condemned' => $hasStatusId ? countFromQuery($conn, "SELECT COUNT(*) as total FROM asset WHERE status_id = 5") : 0
];

// 6. Assets by classification
$response['classification_breakdown'] = [];
$response['classification_breakdown_by_condition'] = [
  'new' => [],
  'good' => [],
  'fair' => [],
  'poor' => [],
  'condemned' => []
];
if ($hasAssetClassificationId && tableExists($conn, 'asset_classification')) {
  $response['classification_breakdown'] = classificationBreakdown($conn);

  if ($hasConditionRateId) {
    $response['classification_breakdown_by_condition']['new'] = classificationBreakdown($conn, "a.condition_rate_id = 1 OR a.condition_rate_id IS NULL");
    $response['classification_breakdown_by_condition']['good'] = classificationBreakdown($conn, "a.condition_rate_id = 2");
    $response['classification_breakdown_by_condition']['fair'] = classificationBreakdown($conn, "a.condition_rate_id = 3");
    $response['classification_breakdown_by_condition']['poor'] = classificationBreakdown($conn, "a.condition_rate_id IN (4,5)");
  }
  if ($hasStatusId) {
    $response['classification_breakdown_by_condition']['condemned'] = classificationBreakdown($conn, "a.status_id = 5");
  }
}

// 7. Recent issuance records (for dashboard table)
$response['recent_issuance_records'] = [];
if (tableExists($conn, 'issuance')) {
  $hasIssuanceDate = columnExists($conn, 'issuance', 'issuance_date');
  $hasDateIssued = columnExists($conn, 'issuance', 'date_issued');
  $dateColumn = $hasIssuanceDate ? 'i.issuance_date' : ($hasDateIssued ? 'i.date_issued' : 'NOW()');

  $hasRefPar = columnExists($conn, 'issuance', 'reference_par_number');
  $hasTransType = columnExists($conn, 'issuance', 'transaction_type');
  $hasUserId = columnExists($conn, 'issuance', 'user_id');
  $hasAdId = columnExists($conn, 'issuance', 'accountability_document_id');
  $hasStatusIdIssuance = columnExists($conn, 'issuance', 'status_id');

  $referenceExpr = $hasRefPar
    ? "COALESCE(NULLIF(TRIM(i.reference_par_number), ''), CONCAT('ISS-', DATE_FORMAT($dateColumn, '%Y'), '-', LPAD(i.issuance_id, 3, '0')))"
    : "CONCAT('ISS-', DATE_FORMAT($dateColumn, '%Y'), '-', LPAD(i.issuance_id, 3, '0'))";

  $typeExpr = $hasRefPar
    ? "CASE
         WHEN i.reference_par_number LIKE 'ICS%' THEN 'ICS'
         WHEN i.reference_par_number LIKE 'PAR%' THEN 'PAR'
         " . ($hasTransType ? "WHEN i.transaction_type IS NOT NULL AND TRIM(i.transaction_type) <> '' THEN i.transaction_type" : "") . "
         ELSE 'Issuance'
       END"
    : ($hasTransType ? "COALESCE(NULLIF(TRIM(i.transaction_type), ''), 'Issuance')" : "'Issuance'");

  $userJoin = "";
  if ($hasUserId && tableExists($conn, 'user')) {
    $userJoin = "LEFT JOIN user u ON i.user_id = u.user_id";
    $issuedToExpr = "TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')))";
  } elseif ($hasAdId && tableExists($conn, 'accountability_document') && tableExists($conn, 'user')) {
    $userJoin = "LEFT JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                 LEFT JOIN user u ON ad.issued_to_user_id = u.user_id";
    $issuedToExpr = "TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')))";
  } else {
    $issuedToExpr = "'-'";
  }

  $statusJoin = ($hasStatusIdIssuance && tableExists($conn, 'status')) ? "LEFT JOIN status s ON i.status_id = s.status_id" : "";
  $statusExpr = ($hasStatusIdIssuance && tableExists($conn, 'status')) ? "COALESCE(s.status_label, 'Active')" : "'Active'";

  $sql_recent_issuance = "SELECT
                            $referenceExpr AS reference_no,
                            $typeExpr AS reference_type,
                            $issuedToExpr AS issued_to,
                            $dateColumn AS date_issued,
                            $statusExpr AS status_label
                          FROM issuance i
                          $userJoin
                          $statusJoin
                          ORDER BY $dateColumn DESC
                          LIMIT 8";
  $recent_issuance_result = $conn->query($sql_recent_issuance);
  $response['recent_issuance_records'] = $recent_issuance_result ? $recent_issuance_result->fetch_all(MYSQLI_ASSOC) : [];
}

// 8. Backward-compatible recent activity
$response['recent_activity'] = [];
if (tableExists($conn, 'issuance')) {
  $hasIssuanceDate = columnExists($conn, 'issuance', 'issuance_date');
  $hasDateIssued = columnExists($conn, 'issuance', 'date_issued');
  $dateColumn = $hasIssuanceDate ? 'i.issuance_date' : ($hasDateIssued ? 'i.date_issued' : 'NOW()');

  $assetJoin = tableExists($conn, 'asset') && columnExists($conn, 'issuance', 'asset_id')
    ? "LEFT JOIN asset a ON i.asset_id = a.asset_id"
    : "";
  $assetNameExpr = (tableExists($conn, 'asset') && columnExists($conn, 'issuance', 'asset_id'))
    ? "COALESCE(a.asset_name, '-')"
    : "'-'";

  $hasUserId = columnExists($conn, 'issuance', 'user_id');
  $hasAdId = columnExists($conn, 'issuance', 'accountability_document_id');
  if ($hasUserId && tableExists($conn, 'user')) {
    $userJoin = "LEFT JOIN user u ON i.user_id = u.user_id";
  } elseif ($hasAdId && tableExists($conn, 'accountability_document') && tableExists($conn, 'user')) {
    $userJoin = "LEFT JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                 LEFT JOIN user u ON ad.issued_to_user_id = u.user_id";
  } else {
    $userJoin = "";
  }

  $firstNameExpr = $userJoin !== "" ? "COALESCE(u.first_name, '')" : "''";
  $lastNameExpr = $userJoin !== "" ? "COALESCE(u.last_name, '')" : "''";

  $sql_recent = "SELECT
                   $dateColumn AS issuance_date,
                   $assetNameExpr AS asset_name,
                   $firstNameExpr AS first_name,
                   $lastNameExpr AS last_name
                 FROM issuance i
                 $assetJoin
                 $userJoin
                 ORDER BY $dateColumn DESC
                 LIMIT 5";
  $recent_activity_result = $conn->query($sql_recent);
  $response['recent_activity'] = $recent_activity_result ? $recent_activity_result->fetch_all(MYSQLI_ASSOC) : [];
}

echo json_encode($response);
?>
