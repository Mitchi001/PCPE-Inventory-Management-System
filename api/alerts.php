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
        'warning' => max(1, min(100, getSystemSettingInt($conn, 'aging_threshold_percent', 40))),
        'critical' => max(1, min(100, getSystemSettingInt($conn, 'critical_risk_threshold_percent', 65))),
        'overdue' => max(1, min(100, getSystemSettingInt($conn, 'overdue_threshold_percent', 85)))
    ];
}

function getRiskWeights($conn) {
    return [
        'age' => max(0, min(100, getSystemSettingInt($conn, 'risk_weight_age', 45))),
        'condition' => max(0, min(100, getSystemSettingInt($conn, 'risk_weight_condition', 25))),
        'maintenance' => max(0, min(100, getSystemSettingInt($conn, 'risk_weight_maintenance', 20))),
        'downtime' => max(0, min(100, getSystemSettingInt($conn, 'risk_weight_downtime', 10)))
    ];
}

function normalizeScore($score) {
    return max(0, min(100, intval(round(floatval($score)))));
}

function mapConditionScore($conditionId, $statusId) {
    if ($conditionId === 5 || in_array($statusId, [4, 6], true)) return 95;
    if ($conditionId === 4 || $statusId === 3) return 75;
    if ($conditionId === 3 || $statusId === 2) return 45;
    if ($conditionId === 2 || $statusId === 1) return 20;
    if ($conditionId === 1) return 10;
    return 25;
}

function getMaintenanceScore($maintenanceCount, $totalRepairCost) {
    if ($maintenanceCount >= 8 || $totalRepairCost >= 100000) return 95;
    if ($maintenanceCount >= 5 || $totalRepairCost >= 50000) return 80;
    if ($maintenanceCount >= 3 || $totalRepairCost >= 20000) return 60;
    if ($maintenanceCount >= 1 || $totalRepairCost > 0) return 35;
    return 10;
}

function getDowntimeScore($downtimeHours) {
    if ($downtimeHours > 72) return 95;
    if ($downtimeHours >= 25) return 75;
    if ($downtimeHours >= 8) return 45;
    if ($downtimeHours > 0) return 20;
    return 5;
}

function ensureMaintenanceLogTable($conn) {
    $conn->query("CREATE TABLE IF NOT EXISTS asset_maintenance_log (
                    maintenance_log_id INT AUTO_INCREMENT PRIMARY KEY,
                    asset_id INT NOT NULL,
                    maintenance_date DATE NOT NULL,
                    maintenance_type VARCHAR(80) NULL,
                    maintenance_status VARCHAR(30) NOT NULL DEFAULT 'reported',
                    fault_type VARCHAR(120) NULL,
                    repair_cost DECIMAL(12,2) NULL,
                    downtime_hours DECIMAL(10,2) NULL,
                    remarks TEXT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_aml_asset_date (asset_id, maintenance_date),
                    INDEX idx_aml_asset_status (maintenance_status),
                    INDEX idx_aml_asset_fault (asset_id, fault_type),
                    CONSTRAINT fk_aml_asset FOREIGN KEY (asset_id) REFERENCES asset(asset_id) ON DELETE CASCADE
                 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    if (!columnExists($conn, 'asset_maintenance_log', 'maintenance_status')) {
        $conn->query("ALTER TABLE asset_maintenance_log ADD COLUMN maintenance_status VARCHAR(30) NOT NULL DEFAULT 'reported' AFTER maintenance_type");
    }
}

function getMaintenanceStats($conn, $assetId, $lookbackMonths = 12) {
    if (!tableExists($conn, 'asset_maintenance_log')) {
        return [
            'maintenance_count' => 0,
            'repeated_fault_count' => 0,
            'total_repair_cost' => 0.0,
            'total_downtime_hours' => 0.0
        ];
    }

    $assetId = intval($assetId);
    $months = max(1, intval($lookbackMonths));
    $sql = "SELECT
                COUNT(*) AS maintenance_count,
                SUM(COALESCE(repair_cost, 0)) AS total_repair_cost,
                SUM(COALESCE(downtime_hours, 0)) AS total_downtime_hours
            FROM asset_maintenance_log
            WHERE asset_id = $assetId
              AND maintenance_date >= DATE_SUB(CURDATE(), INTERVAL $months MONTH)";
    $res = $conn->query($sql);
    $base = ($res && $res->num_rows > 0) ? $res->fetch_assoc() : [];

    $faultRes = $conn->query("SELECT COUNT(*) AS repeated_fault_count
                              FROM (
                                SELECT fault_type
                                FROM asset_maintenance_log
                                WHERE asset_id = $assetId
                                  AND maintenance_date >= DATE_SUB(CURDATE(), INTERVAL $months MONTH)
                                  AND fault_type IS NOT NULL
                                  AND fault_type <> ''
                                GROUP BY fault_type
                                HAVING COUNT(*) >= 2
                              ) rf");
    $faultRow = ($faultRes && $faultRes->num_rows > 0) ? $faultRes->fetch_assoc() : ['repeated_fault_count' => 0];

    return [
        'maintenance_count' => intval($base['maintenance_count'] ?? 0),
        'repeated_fault_count' => intval($faultRow['repeated_fault_count'] ?? 0),
        'total_repair_cost' => round(floatval($base['total_repair_cost'] ?? 0), 2),
        'total_downtime_hours' => round(floatval($base['total_downtime_hours'] ?? 0), 2)
    ];
}

function computeNearEolStats($riskAssets, $thresholds) {
    $warningCount = 0;
    $criticalCount = 0;
    $overdueCount = 0;
    $estReplacementValue = 0.0;

    foreach ($riskAssets as $asset) {
        $riskLevel = trim((string)($asset['risk_level'] ?? ''));
        $unitValue = floatval($asset['unit_value'] ?? 0);

        if ($riskLevel === 'near_eol') {
            $warningCount++;
        } elseif ($riskLevel === 'critical_condition') {
            $criticalCount++;
        } elseif ($riskLevel === 'replacement_due') {
            $overdueCount++;
        }

        $estReplacementValue += max(0, $unitValue);
    }

    return [
        'warning' => $warningCount,
        'critical' => $criticalCount,
        'overdue' => $overdueCount,
        'est_replacement_value' => round($estReplacementValue, 2),
        'pending_extensions' => $warningCount,
        'pending_replacements' => ($criticalCount + $overdueCount)
    ];
}

function ensureRuleBasedColumns($conn) {
    if (tableExists($conn, 'replacement_rule_history')) {
        if (!columnExists($conn, 'replacement_rule_history', 'risk_score')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN risk_score INT NULL AFTER life_percent");
        if (!columnExists($conn, 'replacement_rule_history', 'age_score')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN age_score INT NULL AFTER risk_score");
        if (!columnExists($conn, 'replacement_rule_history', 'condition_score')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN condition_score INT NULL AFTER age_score");
        if (!columnExists($conn, 'replacement_rule_history', 'maintenance_score')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN maintenance_score INT NULL AFTER condition_score");
        if (!columnExists($conn, 'replacement_rule_history', 'downtime_score')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN downtime_score INT NULL AFTER maintenance_score");
        if (!columnExists($conn, 'replacement_rule_history', 'maintenance_count_12m')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN maintenance_count_12m INT NULL AFTER downtime_score");
        if (!columnExists($conn, 'replacement_rule_history', 'repeated_fault_count_12m')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN repeated_fault_count_12m INT NULL AFTER maintenance_count_12m");
        if (!columnExists($conn, 'replacement_rule_history', 'repair_cost_12m')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN repair_cost_12m DECIMAL(12,2) NULL AFTER repeated_fault_count_12m");
        if (!columnExists($conn, 'replacement_rule_history', 'downtime_hours_12m')) $conn->query("ALTER TABLE replacement_rule_history ADD COLUMN downtime_hours_12m DECIMAL(10,2) NULL AFTER repair_cost_12m");
    }

    if (tableExists($conn, 'replacement_rule_latest')) {
        if (!columnExists($conn, 'replacement_rule_latest', 'risk_score')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN risk_score INT NULL AFTER life_percent");
        if (!columnExists($conn, 'replacement_rule_latest', 'age_score')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN age_score INT NULL AFTER risk_score");
        if (!columnExists($conn, 'replacement_rule_latest', 'condition_score')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN condition_score INT NULL AFTER age_score");
        if (!columnExists($conn, 'replacement_rule_latest', 'maintenance_score')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN maintenance_score INT NULL AFTER condition_score");
        if (!columnExists($conn, 'replacement_rule_latest', 'downtime_score')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN downtime_score INT NULL AFTER maintenance_score");
        if (!columnExists($conn, 'replacement_rule_latest', 'maintenance_count_12m')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN maintenance_count_12m INT NULL AFTER downtime_score");
        if (!columnExists($conn, 'replacement_rule_latest', 'repeated_fault_count_12m')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN repeated_fault_count_12m INT NULL AFTER maintenance_count_12m");
        if (!columnExists($conn, 'replacement_rule_latest', 'repair_cost_12m')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN repair_cost_12m DECIMAL(12,2) NULL AFTER repeated_fault_count_12m");
        if (!columnExists($conn, 'replacement_rule_latest', 'downtime_hours_12m')) $conn->query("ALTER TABLE replacement_rule_latest ADD COLUMN downtime_hours_12m DECIMAL(10,2) NULL AFTER repair_cost_12m");
    }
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
                    risk_score INT NULL,
                    age_score INT NULL,
                    condition_score INT NULL,
                    maintenance_score INT NULL,
                    downtime_score INT NULL,
                    maintenance_count_12m INT NULL,
                    repeated_fault_count_12m INT NULL,
                    repair_cost_12m DECIMAL(12,2) NULL,
                    downtime_hours_12m DECIMAL(10,2) NULL,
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
                    risk_score INT NULL,
                    age_score INT NULL,
                    condition_score INT NULL,
                    maintenance_score INT NULL,
                    downtime_score INT NULL,
                    maintenance_count_12m INT NULL,
                    repeated_fault_count_12m INT NULL,
                    repair_cost_12m DECIMAL(12,2) NULL,
                    downtime_hours_12m DECIMAL(10,2) NULL,
                    condition_rate_id INT NULL,
                    status_id INT NULL,
                    risk_level VARCHAR(40) NOT NULL,
                    recommendation VARCHAR(255) NULL,
                    predicted_replacement_year INT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_rrl_risk (risk_level),
                    INDEX idx_rrl_life_percent (life_percent),
                    INDEX idx_rrl_risk_score (risk_score),
                    CONSTRAINT fk_rrl_asset FOREIGN KEY (asset_id) REFERENCES asset(asset_id) ON DELETE CASCADE
                 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");

    ensureRuleBasedColumns($conn);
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

function evaluateRisk($assetRow, $thresholds, $weights, $maintenanceStats, $now) {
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
    $ageScore = normalizeScore(min($lifePercent, 100));
    $conditionScore = normalizeScore(mapConditionScore($conditionId, $statusId));

    $maintenanceCount = intval($maintenanceStats['maintenance_count'] ?? 0);
    $repeatedFaultCount = intval($maintenanceStats['repeated_fault_count'] ?? 0);
    $totalRepairCost = floatval($maintenanceStats['total_repair_cost'] ?? 0);
    $totalDowntimeHours = floatval($maintenanceStats['total_downtime_hours'] ?? 0);

    $maintenanceScore = getMaintenanceScore($maintenanceCount, $totalRepairCost);
    if ($repeatedFaultCount > 0) {
        $maintenanceScore = min(100, $maintenanceScore + min(20, $repeatedFaultCount * 5));
    }
    $downtimeScore = getDowntimeScore($totalDowntimeHours);

    $weightAge = floatval($weights['age'] ?? 45);
    $weightCondition = floatval($weights['condition'] ?? 25);
    $weightMaintenance = floatval($weights['maintenance'] ?? 20);
    $weightDowntime = floatval($weights['downtime'] ?? 10);
    $totalWeight = max(1.0, $weightAge + $weightCondition + $weightMaintenance + $weightDowntime);

    $riskScoreRaw =
        (($weightAge * $ageScore) +
         ($weightCondition * $conditionScore) +
         ($weightMaintenance * $maintenanceScore) +
         ($weightDowntime * $downtimeScore)) / $totalWeight;
    $riskScore = normalizeScore($riskScoreRaw);

    $warningThreshold = intval($thresholds['warning'] ?? 40);
    $criticalThreshold = intval($thresholds['critical'] ?? 65);
    $overdueThreshold = intval($thresholds['overdue'] ?? 85);

    $isCriticalByCondition = ($conditionId === 5) || in_array($statusId, [4, 6], true);

    if ($isCriticalByCondition || $riskScore >= $criticalThreshold) {
        $riskLevel = ($riskScore >= $overdueThreshold) ? 'replacement_due' : 'critical_condition';
    } elseif ($riskScore >= $warningThreshold) {
        $riskLevel = 'near_eol';
    } else {
        $riskLevel = 'normal';
    }

    if ($riskLevel === 'replacement_due') {
        $recommendation = 'Prioritize replacement in the current cycle due to high composite risk.';
        $confidence = 0.92;
    } elseif ($riskLevel === 'critical_condition') {
        $recommendation = 'Immediate technical assessment required; condition and maintenance burden are high.';
        $confidence = 0.88;
    } elseif ($riskLevel === 'near_eol') {
        $recommendation = 'Monitor closely and prepare extension/replacement plan based on maintenance trend.';
        $confidence = 0.78;
    } else {
        $recommendation = 'No immediate replacement action required; continue routine monitoring.';
        $confidence = 0.62;
    }

    return [
        'risk_level' => $riskLevel,
        'recommendation' => $recommendation,
        'age_years' => $ageYears,
        'life_percent' => $lifePercent,
        'risk_score' => $riskScore,
        'age_score' => $ageScore,
        'condition_score' => $conditionScore,
        'maintenance_score' => normalizeScore($maintenanceScore),
        'downtime_score' => normalizeScore($downtimeScore),
        'maintenance_count_12m' => $maintenanceCount,
        'repeated_fault_count_12m' => $repeatedFaultCount,
        'repair_cost_12m' => round($totalRepairCost, 2),
        'downtime_hours_12m' => round($totalDowntimeHours, 2),
        'predicted_replacement_year' => $predictedYear,
        'confidence' => $confidence
    ];
}

function logRuleOutput($conn, $assetRow, $evaluation) {
    $assetId = intval($assetRow['asset_id']);
    $propertyNumber = $conn->real_escape_string((string)($assetRow['property_number'] ?? ''));
    $assetName = $conn->real_escape_string((string)($assetRow['asset_name'] ?? ''));
    $usefulLifeYears = intval($assetRow['useful_life_years'] ?? 5);
    $ageYears = intval($evaluation['age_years']);
    $lifePercent = intval($evaluation['life_percent']);
    $riskScore = intval($evaluation['risk_score'] ?? 0);
    $ageScore = intval($evaluation['age_score'] ?? 0);
    $conditionScore = intval($evaluation['condition_score'] ?? 0);
    $maintenanceScore = intval($evaluation['maintenance_score'] ?? 0);
    $downtimeScore = intval($evaluation['downtime_score'] ?? 0);
    $maintenanceCount12m = intval($evaluation['maintenance_count_12m'] ?? 0);
    $repeatedFaultCount12m = intval($evaluation['repeated_fault_count_12m'] ?? 0);
    $repairCost12m = round(floatval($evaluation['repair_cost_12m'] ?? 0), 2);
    $downtimeHours12m = round(floatval($evaluation['downtime_hours_12m'] ?? 0), 2);
    $conditionRateId = intval($assetRow['condition_rate_id'] ?? 0);
    $statusId = intval($assetRow['status_id'] ?? 0);
    $riskLevel = $conn->real_escape_string((string)$evaluation['risk_level']);
    $recommendation = $conn->real_escape_string((string)$evaluation['recommendation']);
    $predictedYear = intval($evaluation['predicted_replacement_year']);

    $conn->query("INSERT INTO replacement_rule_history
                 (asset_id, property_number, asset_name, useful_life_years, age_years, life_percent, risk_score, age_score, condition_score, maintenance_score, downtime_score, maintenance_count_12m, repeated_fault_count_12m, repair_cost_12m, downtime_hours_12m, condition_rate_id, status_id, risk_level, recommendation, predicted_replacement_year, model_type, generated_at)
                  VALUES
                 ($assetId, '$propertyNumber', '$assetName', $usefulLifeYears, $ageYears, $lifePercent, $riskScore, $ageScore, $conditionScore, $maintenanceScore, $downtimeScore, $maintenanceCount12m, $repeatedFaultCount12m, $repairCost12m, $downtimeHours12m, " . ($conditionRateId > 0 ? $conditionRateId : "NULL") . ", " . ($statusId > 0 ? $statusId : "NULL") . ", '$riskLevel', '$recommendation', $predictedYear, 'rule_based', NOW())");

    $conn->query("INSERT INTO replacement_rule_latest
                 (asset_id, property_number, asset_name, useful_life_years, age_years, life_percent, risk_score, age_score, condition_score, maintenance_score, downtime_score, maintenance_count_12m, repeated_fault_count_12m, repair_cost_12m, downtime_hours_12m, condition_rate_id, status_id, risk_level, recommendation, predicted_replacement_year, updated_at)
                  VALUES
                 ($assetId, '$propertyNumber', '$assetName', $usefulLifeYears, $ageYears, $lifePercent, $riskScore, $ageScore, $conditionScore, $maintenanceScore, $downtimeScore, $maintenanceCount12m, $repeatedFaultCount12m, $repairCost12m, $downtimeHours12m, " . ($conditionRateId > 0 ? $conditionRateId : "NULL") . ", " . ($statusId > 0 ? $statusId : "NULL") . ", '$riskLevel', '$recommendation', $predictedYear, NOW())
                  ON DUPLICATE KEY UPDATE
                    property_number = VALUES(property_number),
                    asset_name = VALUES(asset_name),
                    useful_life_years = VALUES(useful_life_years),
                    age_years = VALUES(age_years),
                    life_percent = VALUES(life_percent),
                    risk_score = VALUES(risk_score),
                    age_score = VALUES(age_score),
                    condition_score = VALUES(condition_score),
                    maintenance_score = VALUES(maintenance_score),
                    downtime_score = VALUES(downtime_score),
                    maintenance_count_12m = VALUES(maintenance_count_12m),
                    repeated_fault_count_12m = VALUES(repeated_fault_count_12m),
                    repair_cost_12m = VALUES(repair_cost_12m),
                    downtime_hours_12m = VALUES(downtime_hours_12m),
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
    ensureMaintenanceLogTable($conn);
    ensureRuleBasedTables($conn);

    $defaultUsefulLife = max(1, getSystemSettingInt($conn, 'default_useful_life_years', 5));
    $thresholds = getNearEolThresholds($conn);
    $weights = getRiskWeights($conn);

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
        $maintenanceStats = getMaintenanceStats($conn, intval($assetRow['asset_id'] ?? 0));
        $evaluation = evaluateRisk($assetRow, $thresholds, $weights, $maintenanceStats, $now);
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
        $riskScore = intval($evaluation['risk_score'] ?? 0);
        $predictedYear = intval($evaluation['predicted_replacement_year']);

        if ($riskLevel === 'critical_condition') {
            $title = "Critical Near-End-of-Life Alert: " . ($propNo !== '' ? $propNo : ("Asset #" . $assetId));
        } elseif ($riskLevel === 'replacement_due') {
            $title = "Replacement Due Alert: " . ($propNo !== '' ? $propNo : ("Asset #" . $assetId));
        } else {
            $title = "Near Lifespan Alert: " . ($propNo !== '' ? $propNo : ("Asset #" . $assetId));
        }
        $message = "$assetName is tagged as " . strtoupper(str_replace('_', ' ', $riskLevel)) . " (Risk Score: $riskScore, Life Used: $lifePercent%, predicted replacement year $predictedYear).";

        $created += createAlertForRecipients($conn, $title, $message);
    }

    return [
        'created' => $created,
        'evaluated' => $evaluated,
        'risk_counts' => $riskCounts
    ];
}


function canManageNearEol($userTypeId) {
    return in_array(intval($userTypeId), [1, 2], true);
}

function getMaintenanceLogs($conn, $limit = 100) {
    ensureMaintenanceLogTable($conn);
    $limit = max(1, min(300, intval($limit)));
    $sql = "SELECT ml.maintenance_log_id,
                   ml.asset_id,
                   a.property_number,
                   a.asset_name,
                   ml.maintenance_date,
                   ml.maintenance_type,
                   ml.fault_type,
                   ml.repair_cost,
                   ml.downtime_hours,
                   ml.remarks,
                   ml.created_at
            FROM asset_maintenance_log ml
            INNER JOIN asset a ON ml.asset_id = a.asset_id
            ORDER BY ml.maintenance_date DESC, ml.maintenance_log_id DESC
            LIMIT $limit";
    $res = $conn->query($sql);
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
}

function getMaintenanceAssetOptions($conn) {
    $res = $conn->query("SELECT asset_id, property_number, asset_name
                         FROM asset
                         ORDER BY asset_name ASC
                         LIMIT 500");
    return $res ? $res->fetch_all(MYSQLI_ASSOC) : [];
}

function addMaintenanceLog($conn, $input) {
    ensureMaintenanceLogTable($conn);

    $assetId = intval($input['asset_id'] ?? 0);
    $maintenanceDate = trim((string)($input['maintenance_date'] ?? ''));
    $maintenanceType = trim((string)($input['maintenance_type'] ?? ''));
    $faultType = trim((string)($input['fault_type'] ?? ''));
    $incomingStatus = strtolower(trim((string)($input['maintenance_status'] ?? 'reported')));
    $allowedStatuses = ['reported', 'ongoing', 'scheduled', 'resolved'];
    $maintenanceStatus = in_array($incomingStatus, $allowedStatuses, true) ? $incomingStatus : 'reported';
    $repairCost = floatval($input['repair_cost'] ?? 0);
    $downtimeHours = floatval($input['downtime_hours'] ?? 0);
    $remarks = trim((string)($input['remarks'] ?? ''));

    if ($assetId <= 0) {
        return ['ok' => false, 'code' => 400, 'message' => 'Asset is required.'];
    }

    if ($maintenanceDate === '') {
        $maintenanceDate = date('Y-m-d');
    }

    $assetExists = $conn->query("SELECT asset_id FROM asset WHERE asset_id = $assetId LIMIT 1");
    if (!$assetExists || $assetExists->num_rows === 0) {
        return ['ok' => false, 'code' => 400, 'message' => 'Selected asset does not exist.'];
    }

    $safeDate = $conn->real_escape_string($maintenanceDate);
    $safeType = $conn->real_escape_string($maintenanceType);
    $safeFault = $conn->real_escape_string($faultType);
    $safeStatus = $conn->real_escape_string($maintenanceStatus);
    $safeRemarks = $conn->real_escape_string($remarks);
    $costLiteral = round(max(0, $repairCost), 2);
    $downtimeLiteral = round(max(0, $downtimeHours), 2);

    $sql = "INSERT INTO asset_maintenance_log
            (asset_id, maintenance_date, maintenance_type, maintenance_status, fault_type, repair_cost, downtime_hours, remarks)
            VALUES
            ($assetId, '$safeDate', " . ($safeType !== '' ? "'$safeType'" : "NULL") . ", '$safeStatus', " . ($safeFault !== '' ? "'$safeFault'" : "NULL") . ", $costLiteral, $downtimeLiteral, " . ($safeRemarks !== '' ? "'$safeRemarks'" : "NULL") . ")";

    if (!$conn->query($sql)) {
        return ['ok' => false, 'code' => 500, 'message' => 'Failed to save maintenance log.'];
    }

    return [
        'ok' => true,
        'code' => 200,
        'message' => 'Maintenance log saved successfully.',
        'maintenance_log_id' => intval($conn->insert_id)
    ];
}


function updateMaintenanceLogStatus($conn, $logId, $status) {
    ensureMaintenanceLogTable($conn);

    $id = intval($logId);
    if ($id <= 0) {
        return ['ok' => false, 'code' => 400, 'message' => 'Invalid maintenance log id.'];
    }

    $incomingStatus = strtolower(trim((string)$status));
    $allowedStatuses = ['reported', 'ongoing', 'scheduled', 'resolved'];
    if (!in_array($incomingStatus, $allowedStatuses, true)) {
        return ['ok' => false, 'code' => 400, 'message' => 'Invalid maintenance status.'];
    }

    $safeStatus = $conn->real_escape_string($incomingStatus);
    $conn->query("UPDATE asset_maintenance_log
                  SET maintenance_status = '$safeStatus'
                  WHERE maintenance_log_id = $id
                  LIMIT 1");

    return ['ok' => true, 'code' => 200, 'message' => 'Maintenance status updated.'];
}
function deleteMaintenanceLog($conn, $logId) {
    ensureMaintenanceLogTable($conn);
    $id = intval($logId);
    if ($id <= 0) {
        return ['ok' => false, 'code' => 400, 'message' => 'Invalid maintenance log id.'];
    }

    $conn->query("DELETE FROM asset_maintenance_log WHERE maintenance_log_id = $id LIMIT 1");
    return ['ok' => true, 'code' => 200, 'message' => 'Maintenance log deleted.'];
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
    $canManage = canManageNearEol($userTypeId);
    $autoRun = intval($_GET['auto_run'] ?? 0) === 1;
    $autoGenerated = ['created' => 0, 'evaluated' => 0, 'risk_counts' => ['normal' => 0, 'near_eol' => 0, 'replacement_due' => 0, 'critical_condition' => 0]];

    if ($action === 'list' && $autoRun && $canManage) {
        $autoGenerated = generateReplacementAlerts($conn);
    }

    if ($action === 'maintenance_logs') {
        if (!$canManage) {
            http_response_code(403);
            echo json_encode(['message' => 'Only Admin/Property Custodian can view maintenance logs']);
            exit;
        }
        $limit = intval($_GET['limit'] ?? 100);
        echo json_encode([
            'maintenance_logs' => getMaintenanceLogs($conn, $limit),
            'maintenance_assets' => getMaintenanceAssetOptions($conn)
        ]);
        exit;
    }

    if ($action === 'generate') {
        if (!$canManage) {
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
    $riskWeights = getRiskWeights($conn);
    $ruleSummary = in_array($userTypeId, [1, 2], true) ? getRuleSummary($conn) : null;
    $riskAssets = [];
    if (in_array($userTypeId, [1, 2], true) && tableExists($conn, 'replacement_rule_latest')) {
        $riskRes = $conn->query("SELECT r.asset_id,
                                        r.property_number,
                                        r.asset_name,
                                        r.useful_life_years,
                                        r.age_years,
                                        r.life_percent,
                                        r.risk_score,
                                        r.age_score,
                                        r.condition_score,
                                        r.maintenance_score,
                                        r.downtime_score,
                                        r.maintenance_count_12m,
                                        r.repeated_fault_count_12m,
                                        r.repair_cost_12m,
                                        r.downtime_hours_12m,
                                        r.risk_level,
                                        r.recommendation,
                                        r.predicted_replacement_year,
                                        r.updated_at,
                                        COALESCE(a.unit_value, a.asset_value, 0) AS unit_value,
                                        ac.classification_name,
                                        c.category_name
                                 FROM replacement_rule_latest r
                                 LEFT JOIN asset a ON r.asset_id = a.asset_id
                                 LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                                 LEFT JOIN category c ON ac.category_id = c.category_id
                                 WHERE r.risk_level IN ('near_eol', 'replacement_due', 'critical_condition')
                                 ORDER BY r.risk_score DESC, r.life_percent DESC, r.updated_at DESC
                                 LIMIT 100");
        $riskAssets = $riskRes ? $riskRes->fetch_all(MYSQLI_ASSOC) : [];
    }
    $nearEolStats = computeNearEolStats($riskAssets, $thresholds);
    $maintenanceLogs = $canManage ? getMaintenanceLogs($conn, intval($_GET['maintenance_limit'] ?? 100)) : [];
    $maintenanceAssets = $canManage ? getMaintenanceAssetOptions($conn) : [];

    echo json_encode([
        'alerts' => $alerts,
        'unread_total' => $unread,
        'auto_generated' => $autoGenerated,
        'thresholds' => $thresholds,
        'risk_weights' => $riskWeights,
        'rule_summary' => $ruleSummary,
        'risk_assets' => $riskAssets,
        'near_eol_stats' => $nearEolStats,
        'maintenance_logs' => $maintenanceLogs,
        'maintenance_assets' => $maintenanceAssets
    ]);
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $action = trim((string)($input['action'] ?? ''));
    $canManage = canManageNearEol($userTypeId);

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


    if ($action === 'add_maintenance_log') {
        if (!$canManage) {
            http_response_code(403);
            echo json_encode(['message' => 'Only Admin/Property Custodian can add maintenance logs']);
            exit;
        }

        $result = addMaintenanceLog($conn, is_array($input) ? $input : []);
        http_response_code(intval($result['code'] ?? 200));
        echo json_encode([
            'message' => (string)($result['message'] ?? 'Maintenance log saved.'),
            'maintenance_log_id' => intval($result['maintenance_log_id'] ?? 0)
        ]);
        exit;
    }


    if ($action === 'update_maintenance_status') {
        if (!$canManage) {
            http_response_code(403);
            echo json_encode(['message' => 'Only Admin/Property Custodian can update maintenance status']);
            exit;
        }

        $result = updateMaintenanceLogStatus(
            $conn,
            intval($input['maintenance_log_id'] ?? 0),
            (string)($input['maintenance_status'] ?? '')
        );
        http_response_code(intval($result['code'] ?? 200));
        echo json_encode(['message' => (string)($result['message'] ?? 'Maintenance status updated.')]);
        exit;
    }
    if ($action === 'delete_maintenance_log') {
        if (!$canManage) {
            http_response_code(403);
            echo json_encode(['message' => 'Only Admin/Property Custodian can delete maintenance logs']);
            exit;
        }

        $result = deleteMaintenanceLog($conn, intval($input['maintenance_log_id'] ?? 0));
        http_response_code(intval($result['code'] ?? 200));
        echo json_encode(['message' => (string)($result['message'] ?? 'Maintenance log deleted.')]);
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
