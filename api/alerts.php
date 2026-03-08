<?php
header('Content-Type: application/json');
include('../includes/cors.php');
include('../includes/db_connect.php');
session_start();

$method = $_SERVER['REQUEST_METHOD'];
$userId = intval($_SESSION['user_id'] ?? 0);
$userTypeId = intval($_SESSION['user_type_id'] ?? 0);

if ($userId <= 0) {
    http_response_code(401);
    echo json_encode(['message' => 'Unauthorized']);
    exit;
}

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

function getSystemSettingInt($conn, $key, $defaultValue) {
    if (!tableExists($conn, 'system_settings')) return $defaultValue;
    $safeKey = $conn->real_escape_string($key);
    $res = $conn->query("SELECT setting_value FROM system_settings WHERE setting_key = '$safeKey' LIMIT 1");
    if ($res && $res->num_rows > 0) {
        $row = $res->fetch_assoc();
        return intval($row['setting_value']);
    }
    return $defaultValue;
}

function ensureSystemSettingsTable($conn) {
    $conn->query("CREATE TABLE IF NOT EXISTS system_settings (
                    setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
                    setting_value TEXT NULL,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

function saveSystemSettingInt($conn, $key, $value) {
    ensureSystemSettingsTable($conn);
    $safeKey = $conn->real_escape_string($key);
    $safeValue = $conn->real_escape_string((string)intval($value));
    $conn->query("INSERT INTO system_settings (setting_key, setting_value)
                  VALUES ('$safeKey', '$safeValue')
                  ON DUPLICATE KEY UPDATE setting_value = '$safeValue'");
}

function getNearEolThresholds($conn) {
    return [
        'warning' => max(1, min(100, getSystemSettingInt($conn, 'aging_threshold_percent', 80))),
        'critical' => max(1, min(100, getSystemSettingInt($conn, 'critical_risk_threshold_percent', 90))),
        'overdue' => max(1, min(100, getSystemSettingInt($conn, 'overdue_threshold_percent', 100)))
    ];
}

function computeNearEolStats($riskAssets, $thresholds) {
    $warning = intval($thresholds['warning']);
    $critical = intval($thresholds['critical']);
    $overdue = intval($thresholds['overdue']);

    $warningCount = 0;
    $criticalCount = 0;
    $overdueCount = 0;
    $estReplacementValue = 0.0;

    foreach ($riskAssets as $asset) {
        $lifePercent = intval($asset['life_percent'] ?? 0);
        $riskLevel = trim((string)($asset['risk_level'] ?? ''));
        $unitValue = floatval($asset['unit_value'] ?? 0);

        if ($lifePercent >= $warning && $lifePercent < $critical) {
            $warningCount++;
        } elseif ($lifePercent >= $critical && $lifePercent < $overdue) {
            $criticalCount++;
        } elseif ($lifePercent >= $overdue || $riskLevel === 'critical_condition') {
            $overdueCount++;
        }

        $estReplacementValue += max(0, $unitValue);
    }

    return [
        'warning' => $warningCount,
        'critical' => $criticalCount,
        'overdue' => $overdueCount,
        'est_replacement_value' => round($estReplacementValue, 2),
        'pending_extensions' => 0,
        'pending_replacements' => 0
    ];
}

function ensureRuleBasedTables($conn) {
    $conn->query("CREATE TABLE IF NOT EXISTS replacement_rule_history (
                    replacement_rule_history_id INT AUTO_INCREMENT PRIMARY KEY,
                    asset_id INT NOT NULL,
                    property_number VARCHAR(100) NULL,
                    asset_name VARCHAR(255) NULL,
                    useful_life_years INT NOT NULL,
                    age_years INT NOT NULL,
                    life_percent INT NOT NULL,
                    condition_rate_id INT NULL,
                    status_id INT NULL,
                    risk_level VARCHAR(40) NOT NULL,
                    recommendation VARCHAR(255) NULL,
                    predicted_replacement_year INT NULL,
                    model_type VARCHAR(40) NOT NULL DEFAULT 'rule_based',
                    generated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_rrh_asset_time (asset_id, generated_at),
                    INDEX idx_rrh_risk_time (risk_level, generated_at)
                 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    $conn->query("CREATE TABLE IF NOT EXISTS replacement_rule_latest (
                    asset_id INT PRIMARY KEY,
                    property_number VARCHAR(100) NULL,
                    asset_name VARCHAR(255) NULL,
                    useful_life_years INT NOT NULL,
                    age_years INT NOT NULL,
                    life_percent INT NOT NULL,
                    condition_rate_id INT NULL,
                    status_id INT NULL,
                    risk_level VARCHAR(40) NOT NULL,
                    recommendation VARCHAR(255) NULL,
                    predicted_replacement_year INT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_rrl_risk (risk_level),
                    INDEX idx_rrl_life_percent (life_percent),
                    CONSTRAINT fk_rrl_asset FOREIGN KEY (asset_id) REFERENCES asset(asset_id) ON DELETE CASCADE
                 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

function createAlertForRecipients($conn, $title, $message, $recipientRoleSql = "IN (1,2)") {
    $safeTitle = $conn->real_escape_string($title);
    $safeMessage = $conn->real_escape_string($message);

    $recipientsRes = $conn->query("SELECT user_id FROM user WHERE user_type_id $recipientRoleSql");
    if (!$recipientsRes) return 0;

    $created = 0;
    while ($r = $recipientsRes->fetch_assoc()) {
        $uid = intval($r['user_id']);
        $dupeRes = $conn->query("SELECT notification_id
                                 FROM notification
                                 WHERE user_id = $uid
                                   AND title = '$safeTitle'
                                   AND DATE(created_at) = CURDATE()
                                 LIMIT 1");
        if ($dupeRes && $dupeRes->num_rows > 0) {
            continue;
        }

        if ($conn->query("INSERT INTO notification (user_id, title, message, is_read, created_at)
                          VALUES ($uid, '$safeTitle', '$safeMessage', 0, NOW())")) {
            $created++;
        }
    }
    return $created;
}

function evaluateRisk($assetRow, $agingThreshold, $criticalThreshold, $now) {
    $dateAcquired = trim((string)($assetRow['date_acquired'] ?? ''));
    $usefulLifeYears = max(1, intval($assetRow['useful_life_years'] ?? 5));
    $conditionId = intval($assetRow['condition_rate_id'] ?? 0);
    $statusId = intval($assetRow['status_id'] ?? 0);

    $ageYears = 0;
    $predictedYear = intval((int)$now->format('Y') + $usefulLifeYears);
    if ($dateAcquired !== '' && $dateAcquired !== '0000-00-00') {
        try {
            $acquired = new DateTime($dateAcquired);
            $ageYears = max(0, intval($acquired->diff($now)->y));
            $predictedYear = intval($acquired->format('Y')) + $usefulLifeYears;
        } catch (Exception $e) {
            $ageYears = 0;
        }
    }

    $lifePercent = min(999, intval(round(($ageYears / $usefulLifeYears) * 100)));
    $isCriticalByCondition = ($conditionId === 5) || in_array($statusId, [4, 6], true);
    $isReplacementDue = $lifePercent >= 100 || $lifePercent >= $criticalThreshold;
    $isNearEol = $lifePercent >= $agingThreshold;

    if ($isCriticalByCondition) {
        return [
            'risk_level' => 'critical_condition',
            'recommendation' => 'Immediate replacement/maintenance assessment required.',
            'age_years' => $ageYears,
            'life_percent' => $lifePercent,
            'predicted_replacement_year' => $predictedYear,
            'confidence' => 0.95
        ];
    }
    if ($isReplacementDue) {
        return [
            'risk_level' => 'replacement_due',
            'recommendation' => 'Prioritize replacement planning in current cycle.',
            'age_years' => $ageYears,
            'life_percent' => $lifePercent,
            'predicted_replacement_year' => $predictedYear,
            'confidence' => 0.9
        ];
    }
    if ($isNearEol) {
        return [
            'risk_level' => 'near_eol',
            'recommendation' => 'Monitor closely and prepare replacement request.',
            'age_years' => $ageYears,
            'life_percent' => $lifePercent,
            'predicted_replacement_year' => $predictedYear,
            'confidence' => 0.78
        ];
    }
    return [
        'risk_level' => 'normal',
        'recommendation' => 'No immediate replacement action required.',
        'age_years' => $ageYears,
        'life_percent' => $lifePercent,
        'predicted_replacement_year' => $predictedYear,
        'confidence' => 0.6
    ];
}

function logRuleOutput($conn, $assetRow, $evaluation) {
    $assetId = intval($assetRow['asset_id']);
    $propertyNumber = $conn->real_escape_string((string)($assetRow['property_number'] ?? ''));
    $assetName = $conn->real_escape_string((string)($assetRow['asset_name'] ?? ''));
    $usefulLifeYears = intval($assetRow['useful_life_years'] ?? 5);
    $ageYears = intval($evaluation['age_years']);
    $lifePercent = intval($evaluation['life_percent']);
    $conditionRateId = intval($assetRow['condition_rate_id'] ?? 0);
    $statusId = intval($assetRow['status_id'] ?? 0);
    $riskLevel = $conn->real_escape_string((string)$evaluation['risk_level']);
    $recommendation = $conn->real_escape_string((string)$evaluation['recommendation']);
    $predictedYear = intval($evaluation['predicted_replacement_year']);

    $conn->query("INSERT INTO replacement_rule_history
                 (asset_id, property_number, asset_name, useful_life_years, age_years, life_percent, condition_rate_id, status_id, risk_level, recommendation, predicted_replacement_year, model_type, generated_at)
                  VALUES
                 ($assetId, '$propertyNumber', '$assetName', $usefulLifeYears, $ageYears, $lifePercent, " . ($conditionRateId > 0 ? $conditionRateId : "NULL") . ", " . ($statusId > 0 ? $statusId : "NULL") . ", '$riskLevel', '$recommendation', $predictedYear, 'rule_based', NOW())");

    $conn->query("INSERT INTO replacement_rule_latest
                 (asset_id, property_number, asset_name, useful_life_years, age_years, life_percent, condition_rate_id, status_id, risk_level, recommendation, predicted_replacement_year, updated_at)
                  VALUES
                 ($assetId, '$propertyNumber', '$assetName', $usefulLifeYears, $ageYears, $lifePercent, " . ($conditionRateId > 0 ? $conditionRateId : "NULL") . ", " . ($statusId > 0 ? $statusId : "NULL") . ", '$riskLevel', '$recommendation', $predictedYear, NOW())
                  ON DUPLICATE KEY UPDATE
                    property_number = VALUES(property_number),
                    asset_name = VALUES(asset_name),
                    useful_life_years = VALUES(useful_life_years),
                    age_years = VALUES(age_years),
                    life_percent = VALUES(life_percent),
                    condition_rate_id = VALUES(condition_rate_id),
                    status_id = VALUES(status_id),
                    risk_level = VALUES(risk_level),
                    recommendation = VALUES(recommendation),
                    predicted_replacement_year = VALUES(predicted_replacement_year),
                    updated_at = NOW()");

    if (tableExists($conn, 'asset_prediction')) {
        $confidence = floatval($evaluation['confidence']);
        $conn->query("INSERT INTO asset_prediction
                     (asset_id, predicted_maintenance_cost, predicted_replacement_year, prediction_confidence, generated_at)
                      VALUES
                     ($assetId, NULL, $predictedYear, $confidence, NOW())");
    }
}

function generateReplacementAlerts($conn) {
    ensureRuleBasedTables($conn);

    $defaultUsefulLife = max(1, getSystemSettingInt($conn, 'default_useful_life_years', 5));
    $thresholds = getNearEolThresholds($conn);
    $agingThreshold = intval($thresholds['warning']);
    $criticalThreshold = intval($thresholds['overdue']);

    $hasAssetClassificationTable = tableExists($conn, 'asset_classification');
    $hasClassificationLifeDirect = $hasAssetClassificationTable && columnExists($conn, 'asset_classification', 'standard_useful_life');
    $hasClassificationLifeRef = $hasAssetClassificationTable && columnExists($conn, 'asset_classification', 'standard_useful_life_id') && tableExists($conn, 'standard_useful_life');
    $hasAssetActualLife = columnExists($conn, 'asset', 'actual_useful_life');
    $hasAssetClassId = columnExists($conn, 'asset', 'asset_classification_id');
    $hasCondition = columnExists($conn, 'asset', 'condition_rate_id');
    $hasStatus = columnExists($conn, 'asset', 'status_id');

    $lifeExprParts = [];
    if ($hasAssetActualLife) $lifeExprParts[] = "a.actual_useful_life";
    if ($hasClassificationLifeDirect) $lifeExprParts[] = "ac.standard_useful_life";
    if ($hasClassificationLifeRef) $lifeExprParts[] = "sul.life_span";
    $lifeExprParts[] = (string)$defaultUsefulLife;
    $lifeExpr = "COALESCE(" . implode(', ', $lifeExprParts) . ")";

    $classJoin = $hasAssetClassId && $hasAssetClassificationTable
        ? "LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id"
        : "";
    $lifeJoin = $hasClassificationLifeRef
        ? "LEFT JOIN standard_useful_life sul ON ac.standard_useful_life_id = sul.standard_useful_life_id"
        : "";

    $sql = "SELECT a.asset_id,
                   a.property_number,
                   a.asset_name,
                   a.date_acquired,
                   " . ($hasCondition ? "a.condition_rate_id" : "NULL AS condition_rate_id") . ",
                   " . ($hasStatus ? "a.status_id" : "NULL AS status_id") . ",
                   $lifeExpr AS useful_life_years
            FROM asset a
            $classJoin
            $lifeJoin";
    $res = $conn->query($sql);
    if (!$res) {
        return [
            'created' => 0,
            'evaluated' => 0,
            'risk_counts' => ['normal' => 0, 'near_eol' => 0, 'replacement_due' => 0, 'critical_condition' => 0]
        ];
    }

    $created = 0;
    $evaluated = 0;
    $riskCounts = ['normal' => 0, 'near_eol' => 0, 'replacement_due' => 0, 'critical_condition' => 0];
    $now = new DateTime();

    while ($assetRow = $res->fetch_assoc()) {
        $evaluated++;
        $evaluation = evaluateRisk($assetRow, $agingThreshold, $criticalThreshold, $now);
        $riskLevel = $evaluation['risk_level'];
        if (isset($riskCounts[$riskLevel])) {
            $riskCounts[$riskLevel]++;
        } else {
            $riskCounts['normal']++;
        }

        logRuleOutput($conn, $assetRow, $evaluation);

        if (!in_array($riskLevel, ['near_eol', 'replacement_due', 'critical_condition'], true)) {
            continue;
        }

        $assetId = intval($assetRow['asset_id']);
        $propNo = trim((string)($assetRow['property_number'] ?? ''));
        $assetName = trim((string)($assetRow['asset_name'] ?? 'Asset'));
        $lifePercent = intval($evaluation['life_percent']);
        $predictedYear = intval($evaluation['predicted_replacement_year']);

        if ($riskLevel === 'critical_condition') {
            $title = "Critical Near-End-of-Life Alert: " . ($propNo !== '' ? $propNo : ("Asset #" . $assetId));
        } elseif ($riskLevel === 'replacement_due') {
            $title = "Replacement Due Alert: " . ($propNo !== '' ? $propNo : ("Asset #" . $assetId));
        } else {
            $title = "Near Lifespan Alert: " . ($propNo !== '' ? $propNo : ("Asset #" . $assetId));
        }
        $message = "$assetName is tagged as " . strtoupper(str_replace('_', ' ', $riskLevel)) . " ($lifePercent% life used, predicted replacement year $predictedYear).";

        $created += createAlertForRecipients($conn, $title, $message);
    }

    return [
        'created' => $created,
        'evaluated' => $evaluated,
        'risk_counts' => $riskCounts
    ];
}

function getRuleSummary($conn) {
    if (!tableExists($conn, 'replacement_rule_latest')) {
        return [
            'normal' => 0,
            'near_eol' => 0,
            'replacement_due' => 0,
            'critical_condition' => 0
        ];
    }

    $counts = [
        'normal' => 0,
        'near_eol' => 0,
        'replacement_due' => 0,
        'critical_condition' => 0
    ];
    $res = $conn->query("SELECT risk_level, COUNT(*) AS total FROM replacement_rule_latest GROUP BY risk_level");
    if ($res) {
        while ($row = $res->fetch_assoc()) {
            $key = trim((string)$row['risk_level']);
            if (isset($counts[$key])) {
                $counts[$key] = intval($row['total']);
            }
        }
    }
    return $counts;
}

if ($method === 'GET') {
    $action = trim((string)($_GET['action'] ?? 'list'));
    $autoRun = intval($_GET['auto_run'] ?? 0) === 1;
    $autoGenerated = ['created' => 0, 'evaluated' => 0, 'risk_counts' => ['normal' => 0, 'near_eol' => 0, 'replacement_due' => 0, 'critical_condition' => 0]];

    if ($action === 'list' && $autoRun && in_array($userTypeId, [1, 2], true)) {
        $autoGenerated = generateReplacementAlerts($conn);
    }

    if ($action === 'generate') {
        if (!in_array($userTypeId, [1, 2], true)) {
            http_response_code(403);
            echo json_encode(['message' => 'Only Admin/Property Custodian can generate alerts']);
            exit;
        }
        $result = generateReplacementAlerts($conn);
        echo json_encode([
            'message' => 'Rule-based alert generation complete',
            'created_alerts' => $result['created'],
            'evaluated_assets' => $result['evaluated'],
            'risk_counts' => $result['risk_counts']
        ]);
        exit;
    }

    $limit = intval($_GET['limit'] ?? 50);
    if ($limit <= 0 || $limit > 200) $limit = 50;

    $listRes = $conn->query("SELECT notification_id, title, message, is_read, created_at
                             FROM notification
                             WHERE user_id = $userId
                             ORDER BY created_at DESC
                             LIMIT $limit");
    $alerts = $listRes ? $listRes->fetch_all(MYSQLI_ASSOC) : [];

    $unreadRes = $conn->query("SELECT COUNT(*) AS total FROM notification WHERE user_id = $userId AND is_read = 0");
    $unread = ($unreadRes && $unreadRes->num_rows > 0) ? intval($unreadRes->fetch_assoc()['total']) : 0;

    $thresholds = getNearEolThresholds($conn);
    $ruleSummary = in_array($userTypeId, [1, 2], true) ? getRuleSummary($conn) : null;
    $riskAssets = [];
    if (in_array($userTypeId, [1, 2], true) && tableExists($conn, 'replacement_rule_latest')) {
        $riskRes = $conn->query("SELECT r.asset_id,
                                        r.property_number,
                                        r.asset_name,
                                        r.useful_life_years,
                                        r.age_years,
                                        r.life_percent,
                                        r.risk_level,
                                        r.recommendation,
                                        r.predicted_replacement_year,
                                        r.updated_at,
                                        a.unit_value,
                                        ac.classification_name,
                                        c.category_name
                                 FROM replacement_rule_latest r
                                 LEFT JOIN asset a ON r.asset_id = a.asset_id
                                 LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                                 LEFT JOIN category c ON ac.category_id = c.category_id
                                 WHERE r.risk_level IN ('near_eol', 'replacement_due', 'critical_condition')
                                 ORDER BY r.life_percent DESC, r.updated_at DESC
                                 LIMIT 100");
        $riskAssets = $riskRes ? $riskRes->fetch_all(MYSQLI_ASSOC) : [];
    }
    $nearEolStats = computeNearEolStats($riskAssets, $thresholds);

    echo json_encode([
        'alerts' => $alerts,
        'unread_total' => $unread,
        'auto_generated' => $autoGenerated,
        'thresholds' => $thresholds,
        'rule_summary' => $ruleSummary,
        'risk_assets' => $riskAssets,
        'near_eol_stats' => $nearEolStats
    ]);
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $action = trim((string)($input['action'] ?? ''));

    if ($action === 'mark_read') {
        $id = intval($input['notification_id'] ?? 0);
        if ($id > 0) {
            $conn->query("UPDATE notification SET is_read = 1 WHERE notification_id = $id AND user_id = $userId");
            echo json_encode(['message' => 'Notification updated']);
            exit;
        }

        $conn->query("UPDATE notification SET is_read = 1 WHERE user_id = $userId AND is_read = 0");
        echo json_encode(['message' => 'All notifications marked as read']);
        exit;
    }

    if ($action === 'update_thresholds') {
        if (!in_array($userTypeId, [1, 2], true)) {
            http_response_code(403);
            echo json_encode(['message' => 'Only Admin/Property Custodian can update thresholds']);
            exit;
        }

        $incoming = is_array($input['thresholds'] ?? null) ? $input['thresholds'] : [];
        $warning = max(1, min(100, intval($incoming['warning'] ?? 80)));
        $critical = max(1, min(100, intval($incoming['critical'] ?? 90)));
        $overdue = max(1, min(100, intval($incoming['overdue'] ?? 100)));
        if (!($warning < $critical && $critical < $overdue)) {
            http_response_code(400);
            echo json_encode(['message' => 'Thresholds must be in ascending order (Warning < Critical < Overdue).']);
            exit;
        }

        saveSystemSettingInt($conn, 'aging_threshold_percent', $warning);
        saveSystemSettingInt($conn, 'critical_risk_threshold_percent', $critical);
        saveSystemSettingInt($conn, 'overdue_threshold_percent', $overdue);

        echo json_encode([
            'message' => 'Near-End-of-Life thresholds updated successfully.',
            'thresholds' => getNearEolThresholds($conn)
        ]);
        exit;
    }

    http_response_code(400);
    echo json_encode(['message' => 'Invalid action']);
    exit;
}

http_response_code(405);
echo json_encode(['message' => 'Method not allowed']);
