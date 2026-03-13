<?php
include('../includes/cors.php');
include('../includes/db_connect.php');
session_start();

header("Content-Type: application/json");

$method = $_SERVER['REQUEST_METHOD'];
$input = json_decode(file_get_contents('php://input'), true);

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

function normalizeReferenceToken($value) {
    $upper = strtoupper(trim((string)$value));
    $clean = preg_replace('/[^A-Z0-9]+/', '', $upper);
    return $clean !== '' ? $clean : 'UNKNOWN';
}

function buildAutoAccountabilityReference($conn, $referenceType, $issuedToUserId) {
    $safeType = strtoupper(trim((string)$referenceType)) === 'ICS' ? 'ICS' : 'PAR';
    $userId = intval($issuedToUserId);
    if ($userId <= 0) {
        return '';
    }

    $userRes = $conn->query("SELECT first_name, last_name
                             FROM user
                             WHERE user_id = $userId
                             LIMIT 1");
    if (!$userRes || $userRes->num_rows === 0) {
        return '';
    }
    $userRow = $userRes->fetch_assoc();
    $lastName = normalizeReferenceToken($userRow['last_name'] ?? '');
    $firstName = trim((string)($userRow['first_name'] ?? ''));
    $firstInitial = $firstName !== '' ? strtoupper(substr($firstName, 0, 1)) : 'X';

    $countRes = $conn->query("SELECT COUNT(*) AS total
                              FROM accountability_document
                              WHERE issued_to_user_id = $userId");
    $existingTotal = 0;
    if ($countRes && $countRes->num_rows > 0) {
        $existingTotal = intval($countRes->fetch_assoc()['total'] ?? 0);
    }
    $nextSequence = $existingTotal + 1;
    $year = date('Y');
    $sequenceText = str_pad((string)$nextSequence, 2, '0', STR_PAD_LEFT);

    return $safeType . '-' . $lastName . '-' . $firstInitial . '-' . $year . '-' . $sequenceText;
}

function resolveAccountabilityDocumentId($conn, $referenceType, $referenceNumber, $issuedToUserId, $issuedByUserIdSql, $remarks) {
    $safeType = $conn->real_escape_string($referenceType);
    $safeRef = $conn->real_escape_string($referenceNumber);
    $safeRemarks = $conn->real_escape_string($remarks);

    $existingRes = $conn->query("SELECT accountability_document_id, issued_to_user_id
                                 FROM accountability_document
                                 WHERE reference_type = '$safeType'
                                   AND accountability_reference_number = '$safeRef'
                                 LIMIT 1");
    if ($existingRes && $existingRes->num_rows > 0) {
        $existing = $existingRes->fetch_assoc();
        if (intval($existing['issued_to_user_id']) !== intval($issuedToUserId)) {
            return [0, "Accountability reference number already exists for another person"];
        }
        return [intval($existing['accountability_document_id']), null];
    }

    $remarksSql = $safeRemarks !== '' ? ("'" . $safeRemarks . "'") : "NULL";
    $sqlInsertDoc = "INSERT INTO accountability_document (
                        reference_type,
                        accountability_reference_number,
                        issued_to_user_id,
                        issued_by_user_id,
                        date_issued,
                        remarks
                     ) VALUES (
                        '$safeType',
                        '$safeRef',
                        $issuedToUserId,
                        $issuedByUserIdSql,
                        NOW(),
                        $remarksSql
                     )";
    if (!$conn->query($sqlInsertDoc)) {
        return [0, "Failed to save accountability document"];
    }

    return [intval($conn->insert_id), null];
}

if ($method === 'GET') {
    if (isset($_GET['mode']) && $_GET['mode'] === 'generate_reference') {
        $referenceType = isset($_GET['reference_type']) ? (string)$_GET['reference_type'] : 'PAR';
        $issuedToUserId = intval(isset($_GET['user_id']) ? $_GET['user_id'] : 0);
        if ($issuedToUserId <= 0) {
            http_response_code(400);
            echo json_encode(["message" => "Valid user_id is required"]);
            exit;
        }

        $generated = buildAutoAccountabilityReference($conn, $referenceType, $issuedToUserId);
        if ($generated === '') {
            http_response_code(404);
            echo json_encode(["message" => "Unable to generate reference for selected user"]);
            exit;
        }

        echo json_encode([
            "reference_type" => strtoupper(trim($referenceType)) === 'ICS' ? 'ICS' : 'PAR',
            "accountability_reference_number" => $generated
        ]);
        exit;
    }

    // End-user specific issued assets (used by EndUserDashboard)
    if (isset($_GET['end_user_id']) && $_GET['end_user_id'] !== '') {
        $endUserId = intval($_GET['end_user_id']);
        $hasAcTable = tableExists($conn, 'asset_classification');
        $hasSulTable = tableExists($conn, 'standard_useful_life');
        $hasAcDirect = $hasAcTable && columnExists($conn, 'asset_classification', 'standard_useful_life');
        $hasAcRef = $hasAcTable && $hasSulTable && columnExists($conn, 'asset_classification', 'standard_useful_life_id');
        $hasAssetActualLife = columnExists($conn, 'asset', 'actual_useful_life');

        $lifeExprParts = [];
        if ($hasAssetActualLife) $lifeExprParts[] = "a.actual_useful_life";
        if ($hasAcDirect) $lifeExprParts[] = "ac.standard_useful_life";
        if ($hasAcRef) $lifeExprParts[] = "sul.life_span";
        $lifeExprParts[] = "5";
        $lifeExpr = "COALESCE(" . implode(', ', $lifeExprParts) . ")";

        $sulJoin = $hasAcRef
            ? "LEFT JOIN standard_useful_life sul ON ac.standard_useful_life_id = sul.standard_useful_life_id"
            : "";

        $sql = "SELECT a.asset_id,
                       a.property_number,
                       a.asset_name,
                       a.description,
                       a.asset_value,
                       a.date_acquired,
                       a.qr_code_string,
                       ac.classification_name,
                       c.category_name,
                       s.supplier_name,
                       $lifeExpr AS useful_life_years,
                       i.issuance_id,
                       i.date_issued,
                       i.date_returned,
                       i.status_id,
                       COALESCE(i.returned_condition_rate_id, i.issued_condition_rate_id, a.condition_rate_id) AS condition_id,
                       i.remarks,
                       ad.reference_type,
                       ad.accountability_reference_number,
                       issuer.first_name AS issued_by_first_name,
                       issuer.last_name AS issued_by_last_name
                FROM issuance i
                JOIN asset a ON i.asset_id = a.asset_id
                JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                $sulJoin
                LEFT JOIN category c ON ac.category_id = c.category_id
                LEFT JOIN supplier s ON a.supplier_id = s.supplier_id
                LEFT JOIN user issuer ON ad.issued_by_user_id = issuer.user_id
                WHERE ad.issued_to_user_id = $endUserId
                  AND i.status_id IN (2, 3)
                ORDER BY COALESCE(i.date_returned, i.date_issued) DESC";

        $result = $conn->query($sql);
        echo json_encode($result ? $result->fetch_all(MYSQLI_ASSOC) : []);
        exit;
    }

    $response = [];

    // 1) Currently issued assets
    $sqlIssued = "SELECT a.asset_id,
                         a.property_number,
                         a.asset_name,
                         a.description AS asset_description,
                         ac.classification_name,
                         i.date_issued,
                         u.first_name,
                         u.last_name,
                         u.user_id
                  FROM asset a
                  LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                  JOIN issuance i ON a.asset_id = i.asset_id AND i.status_id = 2
                  JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                  JOIN user u ON ad.issued_to_user_id = u.user_id
                  WHERE a.status_id = 2
                  ORDER BY i.date_issued DESC";
    $resultIssued = $conn->query($sqlIssued);
    $response['issued'] = $resultIssued ? $resultIssued->fetch_all(MYSQLI_ASSOC) : [];

    // 2) Available assets
    $sqlAvailable = "SELECT a.*, ac.classification_name, c.category_name
                     FROM asset a
                     LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                     LEFT JOIN category c ON ac.category_id = c.category_id
                     WHERE a.status_id = 1
                     ORDER BY a.asset_name ASC";
    $resultAvailable = $conn->query($sqlAvailable);
    $response['available'] = $resultAvailable ? $resultAvailable->fetch_all(MYSQLI_ASSOC) : [];

    // 3) Issuable users (End Users only)
    $sqlUsers = "SELECT u.user_id, u.first_name, u.last_name
                 FROM user u
                 JOIN user_type ut ON u.user_type_id = ut.user_type_id
                 WHERE ut.role = 'End User'
                 ORDER BY u.last_name ASC, u.first_name ASC";
    $resultUsers = $conn->query($sqlUsers);
    $response['users'] = $resultUsers ? $resultUsers->fetch_all(MYSQLI_ASSOC) : [];

    // 4) Condition rates for issuance/return
    $sqlConditions = "SELECT condition_rate_id, condition_label
                      FROM condition_rate
                      ORDER BY condition_rate_id ASC";
    $resultConditions = $conn->query($sqlConditions);
    $response['condition_rates'] = $resultConditions ? $resultConditions->fetch_all(MYSQLI_ASSOC) : [];

    // 4) Classification lookup (fallback mapping by ID)
    $sqlClassifications = "SELECT asset_classification_id, classification_name
                           FROM asset_classification
                           ORDER BY classification_name ASC";
    $resultClassifications = $conn->query($sqlClassifications);
    $response['classifications'] = $resultClassifications ? $resultClassifications->fetch_all(MYSQLI_ASSOC) : [];

    echo json_encode($response);
    exit;
}

if ($method === 'POST') {
    $action = isset($input['action']) ? $input['action'] : '';
    $assetId = intval(isset($input['asset_id']) ? $input['asset_id'] : 0);
    $actorUserId = intval($_SESSION['user_id'] ?? 0);

    if (in_array($action, ['issue', 'issue_bulk', 'transfer'], true) && $actorUserId <= 0) {
        http_response_code(401);
        echo json_encode(["message" => "Unauthorized: Please log in again."]);
        exit;
    }

    if (in_array($action, ['issue', 'return', 'transfer'], true) && $assetId <= 0) {
        http_response_code(400);
        echo json_encode(["message" => "Invalid asset_id"]);
        exit;
    }

    if ($action === 'issue') {
        $issuedToUserId = intval(isset($input['user_id']) ? $input['user_id'] : 0);
        $remarks = $conn->real_escape_string(isset($input['remarks']) ? $input['remarks'] : '');
        $accountabilityRef = trim(isset($input['accountability_reference_number']) ? (string)$input['accountability_reference_number'] : '');
        $issuedConditionRateId = intval(isset($input['issued_condition_rate_id']) ? $input['issued_condition_rate_id'] : 0);

        if ($issuedToUserId <= 0) {
            http_response_code(400);
            echo json_encode(["message" => "User is required for issuance"]);
            exit;
        }

        if (!tableExists($conn, 'accountability_document') || !columnExists($conn, 'issuance', 'accountability_document_id')) {
            http_response_code(500);
            echo json_encode(["message" => "Accountability schema is not ready. Run the migration first."]);
            exit;
        }

        $assetRes = $conn->query("SELECT asset_value, condition_rate_id, status_id FROM asset WHERE asset_id = $assetId LIMIT 1");
        if (!$assetRes || $assetRes->num_rows === 0) {
            http_response_code(404);
            echo json_encode(["message" => "Asset not found"]);
            exit;
        }
        $assetRow = $assetRes->fetch_assoc();
        if (intval($assetRow['status_id']) !== 1) {
            http_response_code(409);
            echo json_encode(["message" => "Asset is no longer available for issuance"]);
            exit;
        }

        $issuedBy = $actorUserId > 0 ? (string)$actorUserId : "NULL";
        $assetValue = $assetRow['asset_value'] !== null ? floatval($assetRow['asset_value']) : null;
        $referenceType = ($assetValue !== null && $assetValue < 50000) ? 'ICS' : 'PAR';
        if ($accountabilityRef === '') {
            $accountabilityRef = buildAutoAccountabilityReference($conn, $referenceType, $issuedToUserId);
        }
        if ($accountabilityRef === '') {
            http_response_code(400);
            echo json_encode(["message" => "Accountability reference number is required"]);
            exit;
        }

        if ($issuedConditionRateId <= 0) {
            $issuedConditionRateId = intval($assetRow['condition_rate_id']);
            if ($issuedConditionRateId <= 0) {
                $issuedConditionRateId = 1;
            }
        }

        $remarksSql = ($remarks !== '') ? ("'" . $remarks . "'") : "NULL";

        $conn->begin_transaction();
        try {
            list($documentId, $documentErr) = resolveAccountabilityDocumentId(
                $conn,
                $referenceType,
                $accountabilityRef,
                $issuedToUserId,
                $issuedBy,
                $remarks
            );
            if ($documentErr !== null || $documentId <= 0) {
                throw new Exception($documentErr !== null ? $documentErr : "Failed to resolve accountability document");
            }

            $sqlIssue = "INSERT INTO issuance (
                            accountability_document_id,
                            date_issued,
                            remarks,
                            transaction_type_id,
                            issued_condition_rate_id,
                            status_id,
                            asset_id
                        ) VALUES (
                            $documentId,
                            NOW(),
                            $remarksSql,
                            1,
                            $issuedConditionRateId,
                            2,
                            $assetId
                        )";
            if (!$conn->query($sqlIssue)) {
                throw new Exception("Failed to save issuance record");
            }

            if (!$conn->query("UPDATE asset SET status_id = 2 WHERE asset_id = $assetId")) {
                throw new Exception("Failed to update asset status");
            }

            $conn->commit();
            echo json_encode(["message" => "Issuance successful", "reference_type" => $referenceType]);
            exit;
        } catch (Exception $e) {
            $conn->rollback();
            http_response_code(500);
            echo json_encode(["message" => $e->getMessage()]);
            exit;
        }
    }

    if ($action === 'issue_bulk') {
        $issuedToUserId = intval(isset($input['user_id']) ? $input['user_id'] : 0);
        $remarks = $conn->real_escape_string(isset($input['remarks']) ? $input['remarks'] : '');
        $accountabilityRefIcs = trim(isset($input['accountability_reference_number_ics']) ? (string)$input['accountability_reference_number_ics'] : '');
        $accountabilityRefPar = trim(isset($input['accountability_reference_number_par']) ? (string)$input['accountability_reference_number_par'] : '');
        $issuedConditionRateId = intval(isset($input['issued_condition_rate_id']) ? $input['issued_condition_rate_id'] : 0);
        $assetIdsRaw = isset($input['asset_ids']) && is_array($input['asset_ids']) ? $input['asset_ids'] : [];

        $assetIds = [];
        foreach ($assetIdsRaw as $id) {
            $idInt = intval($id);
            if ($idInt > 0) {
                $assetIds[$idInt] = $idInt;
            }
        }
        $assetIds = array_values($assetIds);

        if ($issuedToUserId <= 0) {
            http_response_code(400);
            echo json_encode(["message" => "User is required for issuance"]);
            exit;
        }

        if (count($assetIds) === 0) {
            http_response_code(400);
            echo json_encode(["message" => "At least one asset is required"]);
            exit;
        }

        if (!tableExists($conn, 'accountability_document') || !columnExists($conn, 'issuance', 'accountability_document_id')) {
            http_response_code(500);
            echo json_encode(["message" => "Accountability schema is not ready. Run the migration first."]);
            exit;
        }

        $assetIdsCsv = implode(',', $assetIds);
        $assetRes = $conn->query("SELECT asset_id, asset_value, condition_rate_id, status_id FROM asset WHERE asset_id IN ($assetIdsCsv)");
        if (!$assetRes) {
            http_response_code(500);
            echo json_encode(["message" => "Failed to load selected assets"]);
            exit;
        }

        $assets = [];
        while ($row = $assetRes->fetch_assoc()) {
            $assets[intval($row['asset_id'])] = $row;
        }

        if (count($assets) !== count($assetIds)) {
            http_response_code(400);
            echo json_encode(["message" => "Some selected assets do not exist"]);
            exit;
        }

        foreach ($assetIds as $id) {
            if (intval($assets[$id]['status_id']) !== 1) {
                http_response_code(409);
                echo json_encode(["message" => "One or more selected assets are no longer available"]);
                exit;
            }
        }

        $icsCount = 0;
        $parCount = 0;
        foreach ($assetIds as $id) {
            $assetValue = $assets[$id]['asset_value'] !== null ? floatval($assets[$id]['asset_value']) : null;
            $referenceType = ($assetValue !== null && $assetValue < 50000) ? 'ICS' : 'PAR';
            if ($referenceType === 'ICS') {
                $icsCount++;
            } else {
                $parCount++;
            }
        }

        if ($icsCount > 0 && $accountabilityRefIcs === '') {
            $accountabilityRefIcs = buildAutoAccountabilityReference($conn, 'ICS', $issuedToUserId);
        }
        if ($parCount > 0 && $accountabilityRefPar === '') {
            $accountabilityRefPar = buildAutoAccountabilityReference($conn, 'PAR', $issuedToUserId);
        }
        if ($icsCount > 0 && $accountabilityRefIcs === '') {
            http_response_code(400);
            echo json_encode(["message" => "ICS reference number is required for selected ICS assets"]);
            exit;
        }
        if ($parCount > 0 && $accountabilityRefPar === '') {
            http_response_code(400);
            echo json_encode(["message" => "PAR reference number is required for selected PAR assets"]);
            exit;
        }

        $issuedBy = $actorUserId > 0 ? (string)$actorUserId : "NULL";
        $remarksSql = ($remarks !== '') ? ("'" . $remarks . "'") : "NULL";

        $conn->begin_transaction();
        try {
            $icsDocumentId = 0;
            $parDocumentId = 0;

            if ($icsCount > 0) {
                list($icsDocumentId, $icsDocErr) = resolveAccountabilityDocumentId(
                    $conn,
                    'ICS',
                    $accountabilityRefIcs,
                    $issuedToUserId,
                    $issuedBy,
                    $remarks
                );
                if ($icsDocErr !== null || $icsDocumentId <= 0) {
                    throw new Exception($icsDocErr !== null ? $icsDocErr : "Failed to resolve ICS accountability document");
                }
            }

            if ($parCount > 0) {
                list($parDocumentId, $parDocErr) = resolveAccountabilityDocumentId(
                    $conn,
                    'PAR',
                    $accountabilityRefPar,
                    $issuedToUserId,
                    $issuedBy,
                    $remarks
                );
                if ($parDocErr !== null || $parDocumentId <= 0) {
                    throw new Exception($parDocErr !== null ? $parDocErr : "Failed to resolve PAR accountability document");
                }
            }

            foreach ($assetIds as $id) {
                $assetRow = $assets[$id];
                $assetValue = $assetRow['asset_value'] !== null ? floatval($assetRow['asset_value']) : null;
                $referenceType = ($assetValue !== null && $assetValue < 50000) ? 'ICS' : 'PAR';
                $documentId = $referenceType === 'ICS' ? $icsDocumentId : $parDocumentId;

                $conditionId = $issuedConditionRateId;
                if ($conditionId <= 0) {
                    $conditionId = intval($assetRow['condition_rate_id']);
                    if ($conditionId <= 0) {
                        $conditionId = 1;
                    }
                }

                $sqlIssue = "INSERT INTO issuance (
                                accountability_document_id,
                                date_issued,
                                remarks,
                                transaction_type_id,
                                issued_condition_rate_id,
                                status_id,
                                asset_id
                            ) VALUES (
                                $documentId,
                                NOW(),
                                $remarksSql,
                                1,
                                $conditionId,
                                2,
                                $id
                            )";

                if (!$conn->query($sqlIssue)) {
                    throw new Exception("Failed to insert issuance for asset ID $id");
                }

                if (!$conn->query("UPDATE asset SET status_id = 2 WHERE asset_id = $id")) {
                    throw new Exception("Failed to update asset status for asset ID $id");
                }
            }

            $conn->commit();
            echo json_encode([
                "message" => "Bulk issuance successful",
                "issued_total" => count($assetIds),
                "ics_count" => $icsCount,
                "par_count" => $parCount,
                "ics_reference_number" => $icsCount > 0 ? $accountabilityRefIcs : null,
                "par_reference_number" => $parCount > 0 ? $accountabilityRefPar : null
            ]);
            exit;
        } catch (Exception $e) {
            $conn->rollback();
            http_response_code(500);
            echo json_encode(["message" => $e->getMessage()]);
            exit;
        }
    }

    if ($action === 'return') {
        $remarks = $conn->real_escape_string(isset($input['remarks']) ? $input['remarks'] : '');
        $returnedConditionRateId = intval(isset($input['returned_condition_rate_id']) ? $input['returned_condition_rate_id'] : 0);

        if ($returnedConditionRateId <= 0) {
            $assetConditionRes = $conn->query("SELECT condition_rate_id FROM asset WHERE asset_id = $assetId LIMIT 1");
            if ($assetConditionRes && $assetConditionRes->num_rows > 0) {
                $returnedConditionRateId = intval($assetConditionRes->fetch_assoc()['condition_rate_id']);
            }
        }
        $returnedConditionSql = $returnedConditionRateId > 0 ? (string)$returnedConditionRateId : "NULL";
        $remarksSql = ($remarks !== '') ? ("CONCAT(COALESCE(remarks,''), CASE WHEN COALESCE(remarks,'') = '' THEN '' ELSE ' | ' END, 'Return Note: " . $remarks . "')") : "remarks";

        $conn->query("UPDATE issuance
                      SET date_returned = NOW(),
                          status_id = 3,
                          returned_condition_rate_id = $returnedConditionSql,
                          remarks = $remarksSql
                      WHERE asset_id = $assetId AND status_id = 2
                      ORDER BY date_issued DESC
                      LIMIT 1");
        $conn->query("UPDATE asset SET status_id = 1 WHERE asset_id = $assetId");

        echo json_encode(["message" => "Return successful"]);
        exit;
    }

    if ($action === 'transfer') {
        $fromUserId = intval(isset($input['current_user_id']) ? $input['current_user_id'] : 0);
        $toUserId = intval(isset($input['new_user_id']) ? $input['new_user_id'] : 0);
        $remarks = $conn->real_escape_string(isset($input['remarks']) ? $input['remarks'] : '');
        $transferAccountabilityRef = trim(isset($input['accountability_reference_number_transfer']) ? (string)$input['accountability_reference_number_transfer'] : '');

        if ($toUserId <= 0) {
            http_response_code(400);
            echo json_encode(["message" => "New user is required for transfer"]);
            exit;
        }

        if ($transferAccountabilityRef === '') {
            http_response_code(400);
            echo json_encode(["message" => "New accountability reference number is required for transfer"]);
            exit;
        }

        if (!tableExists($conn, 'accountability_document') || !columnExists($conn, 'issuance', 'accountability_document_id')) {
            http_response_code(500);
            echo json_encode(["message" => "Accountability schema is not ready. Run the migration first."]);
            exit;
        }

        $sqlCurrent = "SELECT i.issuance_id,
                              ad.reference_type
                       FROM issuance i
                       JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                       WHERE i.asset_id = $assetId
                         AND i.status_id = 2
                       ORDER BY i.date_issued DESC
                       LIMIT 1";
        $currentRes = $conn->query($sqlCurrent);
        if (!$currentRes || $currentRes->num_rows === 0) {
            http_response_code(404);
            echo json_encode(["message" => "No active issuance found for this asset"]);
            exit;
        }
        $currentRow = $currentRes->fetch_assoc();
        $currentIssuanceId = intval($currentRow['issuance_id']);
        $referenceType = ($currentRow['reference_type'] === 'ICS') ? 'ICS' : 'PAR';
        $issuedBy = $actorUserId > 0 ? (string)$actorUserId : "NULL";

        $conn->begin_transaction();
        try {
            list($newDocumentId, $docErr) = resolveAccountabilityDocumentId(
                $conn,
                $referenceType,
                $transferAccountabilityRef,
                $toUserId,
                $issuedBy,
                $remarks
            );
            if ($docErr !== null || $newDocumentId <= 0) {
                throw new Exception($docErr !== null ? $docErr : "Failed to resolve transfer accountability document");
            }

            if (!$conn->query("INSERT INTO asset_transfer_logs (asset_id, transfer_from, transfer_to, remarks, transfer_date)
                               VALUES ($assetId, $fromUserId, $toUserId, '$remarks', NOW())")) {
                throw new Exception("Failed to save transfer log");
            }

            if (!$conn->query("UPDATE issuance
                               SET accountability_document_id = $newDocumentId,
                                   transaction_type_id = 4
                               WHERE issuance_id = $currentIssuanceId")) {
                throw new Exception("Failed to update issuance transfer record");
            }

            $conn->commit();
            echo json_encode(["message" => "Transfer successful"]);
            exit;
        } catch (Exception $e) {
            $conn->rollback();
            http_response_code(500);
            echo json_encode(["message" => $e->getMessage()]);
            exit;
        }
    }

    http_response_code(400);
    echo json_encode(["message" => "Invalid action"]);
    exit;
}

http_response_code(405);
echo json_encode(["message" => "Method not allowed"]);
?>
