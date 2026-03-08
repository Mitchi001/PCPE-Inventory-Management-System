<?php
include('../includes/cors.php');
include('../includes/db_connect.php');
session_start();

header("Content-Type: application/json");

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

function scalarInt($conn, $sql, $field = 'total') {
    $res = $conn->query($sql);
    if (!$res || $res->num_rows === 0) {
        return 0;
    }
    $row = $res->fetch_assoc();
    return intval($row[$field] ?? 0);
}

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(["message" => "Unauthorized"]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET') {
    http_response_code(405);
    echo json_encode(["message" => "Method not allowed"]);
    exit;
}

$tableCheck = $conn->query("SELECT 1 FROM INFORMATION_SCHEMA.TABLES
                            WHERE TABLE_SCHEMA = DATABASE()
                              AND TABLE_NAME = 'accountability_document'
                            LIMIT 1");
if (!$tableCheck || $tableCheck->num_rows === 0) {
    http_response_code(500);
    echo json_encode(["message" => "Accountability schema is not ready. Run the migration first."]);
    exit;
}

$mode = isset($_GET['mode']) ? trim($_GET['mode']) : 'list';

if ($mode === 'summary') {
    $assetExists = tableExists($conn, 'asset');
    $classificationExists = tableExists($conn, 'asset_classification');
    $categoryExists = tableExists($conn, 'category');
    $userExists = tableExists($conn, 'user');
    $issuanceExists = tableExists($conn, 'issuance');
    $documentExists = tableExists($conn, 'accountability_document');

    $assetStatusExists = $assetExists && columnExists($conn, 'asset', 'status_id');
    $assetValueColumn = '';
    if ($assetExists && columnExists($conn, 'asset', 'asset_value')) {
        $assetValueColumn = 'asset_value';
    } elseif ($assetExists && columnExists($conn, 'asset', 'unit_value')) {
        $assetValueColumn = 'unit_value';
    }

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
        'active_end_users' => 0
    ];

    if ($assetExists) {
        $summary['total_assets_registered'] = scalarInt($conn, "SELECT COUNT(*) AS total FROM asset");
        if ($assetStatusExists) {
            $summary['in_stock'] = scalarInt($conn, "SELECT COUNT(*) AS total FROM asset WHERE status_id = 1");
            $summary['currently_issued'] = scalarInt($conn, "SELECT COUNT(*) AS total FROM asset WHERE status_id = 2");
            $summary['under_maintenance'] = scalarInt($conn, "SELECT COUNT(*) AS total FROM asset WHERE status_id = 4");
            $summary['condemned'] = scalarInt($conn, "SELECT COUNT(*) AS total FROM asset WHERE status_id = 5");
        }
        if ($assetValueColumn !== '') {
            $summary['total_asset_value'] = scalarInt(
                $conn,
                "SELECT COALESCE(SUM(COALESCE($assetValueColumn, 0)), 0) AS total FROM asset"
            );
            $summary['avg_asset_value'] = scalarInt(
                $conn,
                "SELECT COALESCE(AVG(COALESCE($assetValueColumn, 0)), 0) AS total FROM asset"
            );
        }
    }

    if ($documentExists) {
        $summary['total_ics_documents'] = scalarInt(
            $conn,
            "SELECT COUNT(*) AS total FROM accountability_document WHERE reference_type = 'ICS'"
        );
        $summary['total_par_documents'] = scalarInt(
            $conn,
            "SELECT COUNT(*) AS total FROM accountability_document WHERE reference_type = 'PAR'"
        );

        $hasIssuanceAdId = $issuanceExists && columnExists($conn, 'issuance', 'accountability_document_id');
        $hasIssuanceReturned = $issuanceExists && columnExists($conn, 'issuance', 'date_returned');

        if ($hasIssuanceAdId && $hasIssuanceReturned) {
            $docStatusSql = "SELECT
                                SUM(CASE WHEN doc_status = 'Returned' THEN 1 ELSE 0 END) AS returned_total,
                                SUM(CASE WHEN doc_status = 'Active' THEN 1 ELSE 0 END) AS active_total
                             FROM (
                               SELECT ad.accountability_document_id,
                                      CASE
                                        WHEN COUNT(i.issuance_id) > 0
                                             AND SUM(CASE WHEN i.date_returned IS NULL THEN 1 ELSE 0 END) = 0
                                          THEN 'Returned'
                                        ELSE 'Active'
                                      END AS doc_status
                               FROM accountability_document ad
                               LEFT JOIN issuance i ON i.accountability_document_id = ad.accountability_document_id
                               GROUP BY ad.accountability_document_id
                             ) summary_status";
            $docStatusRes = $conn->query($docStatusSql);
            if ($docStatusRes && $docStatusRes->num_rows > 0) {
                $row = $docStatusRes->fetch_assoc();
                $summary['returned_documents'] = intval($row['returned_total'] ?? 0);
                $summary['active_accountability_docs'] = intval($row['active_total'] ?? 0);
            }
        } else {
            $totalDocs = scalarInt($conn, "SELECT COUNT(*) AS total FROM accountability_document");
            $summary['active_accountability_docs'] = $totalDocs;
            $summary['returned_documents'] = 0;
        }
    }

    if ($userExists) {
        $hasUserType = columnExists($conn, 'user', 'user_type_id');
        $hasUserStatus = columnExists($conn, 'user', 'status_id');
        if ($hasUserType && $hasUserStatus) {
            // Active non-admin users as "active end users"
            $summary['active_end_users'] = scalarInt(
                $conn,
                "SELECT COUNT(*) AS total FROM user WHERE user_type_id <> 1 AND status_id = 16"
            );
        } else {
            $summary['active_end_users'] = scalarInt($conn, "SELECT COUNT(*) AS total FROM user");
        }
    }

    $classificationRows = [];
    if ($assetExists) {
        $valueExpr = $assetValueColumn !== '' ? "COALESCE(a.$assetValueColumn, 0)" : "0";
        if ($classificationExists) {
            $classificationRowsSql = "SELECT
                                        COALESCE(ac.classification_name, 'Unclassified') AS classification_name,
                                        COUNT(a.asset_id) AS asset_count,
                                        COALESCE(SUM($valueExpr), 0) AS total_value
                                      FROM asset a
                                      LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                                      " . ($categoryExists ? "LEFT JOIN category c ON ac.category_id = c.category_id" : "") . "
                                      GROUP BY COALESCE(ac.classification_name, 'Unclassified')
                                      HAVING COUNT(a.asset_id) > 0
                                      ORDER BY asset_count DESC, classification_name ASC";
        } else {
            $classificationRowsSql = "SELECT
                                        'Unclassified' AS classification_name,
                                        COUNT(a.asset_id) AS asset_count,
                                        COALESCE(SUM($valueExpr), 0) AS total_value
                                      FROM asset a";
        }
        $rowsRes = $conn->query($classificationRowsSql);
        $classificationRows = $rowsRes ? $rowsRes->fetch_all(MYSQLI_ASSOC) : [];
    }

    echo json_encode([
        'summary' => $summary,
        'classification' => $classificationRows,
        'generated_at' => date('c')
    ]);
    exit;
}

if ($mode === 'detail') {
    $documentId = intval(isset($_GET['document_id']) ? $_GET['document_id'] : 0);
    if ($documentId <= 0) {
        http_response_code(400);
        echo json_encode(["message" => "Invalid document_id"]);
        exit;
    }

    $sqlDoc = "SELECT ad.accountability_document_id,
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
               WHERE ad.accountability_document_id = $documentId
               LIMIT 1";
    $docRes = $conn->query($sqlDoc);
    if (!$docRes || $docRes->num_rows === 0) {
        http_response_code(404);
        echo json_encode(["message" => "Accountability document not found"]);
        exit;
    }
    $document = $docRes->fetch_assoc();

    $assetValueSelect = 'NULL AS asset_value';
    if (tableExists($conn, 'asset')) {
        if (columnExists($conn, 'asset', 'asset_value')) {
            $assetValueSelect = 'a.asset_value AS asset_value';
        } elseif (columnExists($conn, 'asset', 'unit_value')) {
            $assetValueSelect = 'a.unit_value AS asset_value';
        }
    }

    $issuanceDateColumn = columnExists($conn, 'issuance', 'date_issued')
        ? 'date_issued'
        : (columnExists($conn, 'issuance', 'issuance_date') ? 'issuance_date' : '');
    $issuanceDateSelect = $issuanceDateColumn !== '' ? "i.$issuanceDateColumn AS date_issued" : "NULL AS date_issued";
    $issuanceOrderExpr = $issuanceDateColumn !== '' ? "i.$issuanceDateColumn DESC" : "i.issuance_id DESC";

    $sqlAssets = "SELECT i.issuance_id,
                         i.asset_id,
                         $issuanceDateSelect,
                         ad.reference_type,
                         ad.accountability_reference_number,
                         i.remarks,
                         a.property_number,
                         a.asset_name,
                         $assetValueSelect,
                         c.category_name
                  FROM issuance i
                  JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                  JOIN asset a ON i.asset_id = a.asset_id
                  LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                  LEFT JOIN category c ON ac.category_id = c.category_id
                  WHERE i.accountability_document_id = $documentId
                  ORDER BY $issuanceOrderExpr, a.asset_name ASC";
    $assetsRes = $conn->query($sqlAssets);
    $assets = $assetsRes ? $assetsRes->fetch_all(MYSQLI_ASSOC) : [];

    echo json_encode([
        "document" => $document,
        "assets" => $assets
    ]);
    exit;
}

$search = $conn->real_escape_string(isset($_GET['search']) ? trim($_GET['search']) : '');
$type = $conn->real_escape_string(isset($_GET['type']) ? trim($_GET['type']) : '');
$dateFrom = $conn->real_escape_string(isset($_GET['date_from']) ? trim($_GET['date_from']) : '');
$dateTo = $conn->real_escape_string(isset($_GET['date_to']) ? trim($_GET['date_to']) : '');

$where = "WHERE 1=1";
$hasIssuanceReturned = tableExists($conn, 'issuance') && columnExists($conn, 'issuance', 'date_returned');
if ($type === 'ICS' || $type === 'PAR') {
    $where .= " AND ad.reference_type = '$type'";
}
if ($search !== '') {
    $where .= " AND (
        ad.accountability_reference_number LIKE '%$search%'
        OR CONCAT(COALESCE(u_to.first_name,''), ' ', COALESCE(u_to.last_name,'')) LIKE '%$search%'
        OR CONCAT(COALESCE(u_by.first_name,''), ' ', COALESCE(u_by.last_name,'')) LIKE '%$search%'
    )";
}
if ($dateFrom !== '') {
    $where .= " AND DATE(ad.date_issued) >= '$dateFrom'";
}
if ($dateTo !== '') {
    $where .= " AND DATE(ad.date_issued) <= '$dateTo'";
}

$documentStatusExpr = $hasIssuanceReturned
    ? "CASE
         WHEN COUNT(i.issuance_id) > 0
              AND SUM(CASE WHEN i.date_returned IS NULL THEN 1 ELSE 0 END) = 0
           THEN 'Returned'
         ELSE 'Active'
       END"
    : "'Active'";

$sql = "SELECT ad.accountability_document_id,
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
               $documentStatusExpr AS document_status
        FROM accountability_document ad
        LEFT JOIN user u_to ON ad.issued_to_user_id = u_to.user_id
        LEFT JOIN user u_by ON ad.issued_by_user_id = u_by.user_id
        LEFT JOIN issuance i ON i.accountability_document_id = ad.accountability_document_id
        $where
        GROUP BY ad.accountability_document_id
        ORDER BY ad.date_issued DESC";

$res = $conn->query($sql);
echo json_encode([
    "documents" => $res ? $res->fetch_all(MYSQLI_ASSOC) : []
]);
exit;
?>
