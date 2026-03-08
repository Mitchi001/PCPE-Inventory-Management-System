<?php
header('Content-Type: application/json');
include('../includes/cors.php');
include('../includes/db_connect.php');
session_start();

$method = $_SERVER['REQUEST_METHOD'];
$defaultPassword = 'password123';

// Allow only authenticated Admin users.
if (!isset($_SESSION['user_id']) || intval($_SESSION['user_type_id'] ?? 0) !== 1) {
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Forbidden']);
    exit;
}

if ($method === 'GET') {
    $sql = "SELECT u.user_id, u.username, u.first_name, u.middle_name, u.last_name, u.position,
                   u.contact_number, u.email, u.user_type_id, ut.role AS user_type,
                   u.status_id, s.status_label
            FROM user u
            LEFT JOIN user_type ut ON u.user_type_id = ut.user_type_id
            LEFT JOIN status s ON u.status_id = s.status_id
            ORDER BY u.last_name ASC, u.first_name ASC";
    $result = $conn->query($sql);

    $users = [];
    if ($result) {
        while ($row = $result->fetch_assoc()) {
            $users[] = $row;
        }
    }

    $rolesResult = $conn->query("SELECT user_type_id, role FROM user_type ORDER BY user_type_id ASC");
    $roles = [];
    if ($rolesResult) {
        while ($row = $rolesResult->fetch_assoc()) {
            $roles[] = $row;
        }
    }

    // Admin dashboard system-wide metrics
    $totalAssetsResult = $conn->query("SELECT COUNT(*) AS total FROM asset");
    $totalAssets = ($totalAssetsResult && $totalAssetsResult->num_rows > 0)
        ? intval($totalAssetsResult->fetch_assoc()['total'])
        : 0;

    $criticalAssetsResult = $conn->query(
        "SELECT COUNT(*) AS total
         FROM asset a
         LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
         WHERE a.condition_rate_id = 5 OR cr.condition_label = 'Needs Replacement'"
    );
    $criticalAssets = ($criticalAssetsResult && $criticalAssetsResult->num_rows > 0)
        ? intval($criticalAssetsResult->fetch_assoc()['total'])
        : 0;

    $pendingIssuanceResult = $conn->query("SELECT COUNT(*) AS total FROM issuance WHERE status_id = 8");
    $pendingIssuance = ($pendingIssuanceResult && $pendingIssuanceResult->num_rows > 0)
        ? intval($pendingIssuanceResult->fetch_assoc()['total'])
        : 0;

    $maintenanceAssetsResult = $conn->query("SELECT COUNT(*) AS total FROM asset WHERE status_id = 4");
    $maintenanceAssets = ($maintenanceAssetsResult && $maintenanceAssetsResult->num_rows > 0)
        ? intval($maintenanceAssetsResult->fetch_assoc()['total'])
        : 0;

    // Physical count monitoring (status_id 13 = Ongoing)
    $ongoingSessionsResult = $conn->query("SELECT COUNT(*) AS total FROM inventory_count_session WHERE status_id = 13");
    $ongoingSessions = ($ongoingSessionsResult && $ongoingSessionsResult->num_rows > 0)
        ? intval($ongoingSessionsResult->fetch_assoc()['total'])
        : 0;

    $totalScannedResult = $conn->query(
        "SELECT COUNT(*) AS total
         FROM inventory_count ic
         INNER JOIN inventory_count_session ics ON ic.inventory_count_session_id = ics.inventory_count_session_id
         WHERE ics.status_id = 13"
    );
    $totalScannedOngoing = ($totalScannedResult && $totalScannedResult->num_rows > 0)
        ? intval($totalScannedResult->fetch_assoc()['total'])
        : 0;

    $discrepanciesResult = $conn->query(
        "SELECT COUNT(*) AS total
         FROM inventory_count ic
         INNER JOIN inventory_count_session ics ON ic.inventory_count_session_id = ics.inventory_count_session_id
         INNER JOIN asset a ON ic.asset_id = a.asset_id
         WHERE ics.status_id = 13
           AND (
               (ic.observed_condition_rate_id IS NOT NULL AND a.condition_rate_id IS NOT NULL AND ic.observed_condition_rate_id <> a.condition_rate_id)
               OR
               (ic.scanned_location_id IS NOT NULL AND a.location_id IS NOT NULL AND ic.scanned_location_id <> a.location_id)
           )"
    );
    $discrepanciesFound = ($discrepanciesResult && $discrepanciesResult->num_rows > 0)
        ? intval($discrepanciesResult->fetch_assoc()['total'])
        : 0;

    // Risk summary from condition and status
    $highRiskResult = $conn->query(
        "SELECT COUNT(*) AS total
         FROM asset a
         LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
         WHERE a.status_id IN (4, 6)
            OR a.condition_rate_id = 5
            OR cr.condition_label = 'Needs Replacement'"
    );
    $highRiskAssets = ($highRiskResult && $highRiskResult->num_rows > 0)
        ? intval($highRiskResult->fetch_assoc()['total'])
        : 0;

    $mediumRiskResult = $conn->query("SELECT COUNT(*) AS total FROM asset WHERE condition_rate_id IN (3, 4)");
    $mediumRiskAssets = ($mediumRiskResult && $mediumRiskResult->num_rows > 0)
        ? intval($mediumRiskResult->fetch_assoc()['total'])
        : 0;

    $lowRiskResult = $conn->query("SELECT COUNT(*) AS total FROM asset WHERE condition_rate_id IN (1, 2)");
    $lowRiskAssets = ($lowRiskResult && $lowRiskResult->num_rows > 0)
        ? intval($lowRiskResult->fetch_assoc()['total'])
        : 0;

    // Recent audit trail activity
    $activitySql = "SELECT at.audit_trail_id, at.action, at.timestamp,
                           u.username,
                           CASE
                             WHEN LOWER(at.action) LIKE '%issuance%' OR LOWER(at.action) LIKE '%issued%' THEN 'Issuance'
                             WHEN LOWER(at.action) LIKE '%count%' OR LOWER(at.action) LIKE '%scan%' THEN 'Count'
                             WHEN LOWER(at.action) LIKE '%disposal%' OR LOWER(at.action) LIKE '%disposed%' THEN 'Disposal'
                             WHEN LOWER(at.action) LIKE '%asset%' OR LOWER(at.action) LIKE '%classification%' THEN 'Asset'
                             ELSE 'System'
                           END AS module
                    FROM audit_trail at
                    LEFT JOIN user u ON at.user_id = u.user_id
                    ORDER BY at.timestamp DESC
                    LIMIT 10";
    $activityResult = $conn->query($activitySql);
    $recentActivity = [];
    if ($activityResult) {
        while ($row = $activityResult->fetch_assoc()) {
            $recentActivity[] = $row;
        }
    }

    echo json_encode([
        'success' => true,
        'users' => $users,
        'roles' => $roles,
        'stats' => [
            'total_users' => count($users),
            'total_assets' => $totalAssets,
            'critical_assets' => $criticalAssets,
            'pending_issuance_approvals' => $pendingIssuance,
            'assets_under_maintenance' => $maintenanceAssets,
            'ongoing_count_sessions' => $ongoingSessions,
            'total_scanned_ongoing' => $totalScannedOngoing,
            'discrepancies_found' => $discrepanciesFound,
            'high_risk_assets' => $highRiskAssets,
            'medium_risk_assets' => $mediumRiskAssets,
            'low_risk_assets' => $lowRiskAssets
        ],
        'recent_activity' => $recentActivity,
        'default_password' => $defaultPassword,
        'total' => count($users)
    ]);
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $action = $input['action'] ?? '';

    if ($action === 'create') {
        $firstName = $conn->real_escape_string(trim($input['first_name'] ?? ''));
        $middleName = $conn->real_escape_string(trim($input['middle_name'] ?? ''));
        $lastName = $conn->real_escape_string(trim($input['last_name'] ?? ''));
        $username = $conn->real_escape_string(trim($input['username'] ?? ''));
        $email = $conn->real_escape_string(trim($input['email'] ?? ''));
        $position = $conn->real_escape_string(trim($input['position'] ?? ''));
        $contactNumber = $conn->real_escape_string(trim($input['contact_number'] ?? ''));
        $userTypeId = intval($input['user_type_id'] ?? 0);
        $statusId = intval($input['status_id'] ?? 16);

        if ($firstName === '' || $lastName === '' || $username === '' || $userTypeId <= 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Missing required fields']);
            exit;
        }

        $checkUserType = $conn->query("SELECT user_type_id FROM user_type WHERE user_type_id = $userTypeId LIMIT 1");
        if (!$checkUserType || $checkUserType->num_rows === 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid user role']);
            exit;
        }

        $existing = $conn->query("SELECT user_id FROM user WHERE username = '$username' LIMIT 1");
        if ($existing && $existing->num_rows > 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Username already exists']);
            exit;
        }

        $insertSql = "INSERT INTO user
                        (username, password, first_name, middle_name, last_name, position, contact_number, email, user_type_id, status_id, profile_image)
                      VALUES
                        ('$username', '$defaultPassword', '$firstName', '$middleName', '$lastName', '$position', '$contactNumber', '$email', $userTypeId, $statusId, 'default_profile.png')";

        if ($conn->query($insertSql)) {
            echo json_encode([
                'success' => true,
                'message' => 'User created successfully',
                'user_id' => $conn->insert_id
            ]);
        } else {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Failed to create user: ' . $conn->error]);
        }
        exit;
    }

    if ($action === 'update') {
        $userId = intval($input['user_id'] ?? 0);
        $firstName = $conn->real_escape_string(trim($input['first_name'] ?? ''));
        $middleName = $conn->real_escape_string(trim($input['middle_name'] ?? ''));
        $lastName = $conn->real_escape_string(trim($input['last_name'] ?? ''));
        $email = $conn->real_escape_string(trim($input['email'] ?? ''));
        $position = $conn->real_escape_string(trim($input['position'] ?? ''));
        $contactNumber = $conn->real_escape_string(trim($input['contact_number'] ?? ''));
        $userTypeId = intval($input['user_type_id'] ?? 0);
        $statusId = intval($input['status_id'] ?? 16);

        if ($userId <= 0 || $firstName === '' || $lastName === '' || $userTypeId <= 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Missing required fields']);
            exit;
        }

        if ($userId === intval($_SESSION['user_id']) && $userTypeId !== 1) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'You cannot remove your own Admin role']);
            exit;
        }

        $updateSql = "UPDATE user SET
                        first_name = '$firstName',
                        middle_name = '$middleName',
                        last_name = '$lastName',
                        email = '$email',
                        position = '$position',
                        contact_number = '$contactNumber',
                        user_type_id = $userTypeId,
                        status_id = $statusId
                      WHERE user_id = $userId";

        if ($conn->query($updateSql)) {
            echo json_encode(['success' => true, 'message' => 'User updated successfully']);
        } else {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Failed to update user: ' . $conn->error]);
        }
        exit;
    }

    if ($action === 'reset_password') {
        $userId = intval($input['user_id'] ?? 0);
        if ($userId <= 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid user ID']);
            exit;
        }

        $resetSql = "UPDATE user SET password = '$defaultPassword' WHERE user_id = $userId";
        if ($conn->query($resetSql)) {
            echo json_encode([
                'success' => true,
                'message' => 'Password reset successfully',
                'default_password' => $defaultPassword
            ]);
        } else {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Failed to reset password: ' . $conn->error]);
        }
        exit;
    }

    if ($action === 'delete') {
        $userId = intval($input['user_id'] ?? 0);
        if ($userId <= 0) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Invalid user ID']);
            exit;
        }

        if ($userId === intval($_SESSION['user_id'])) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'You cannot delete your own account']);
            exit;
        }

        $deleteSql = "DELETE FROM user WHERE user_id = $userId";
        if ($conn->query($deleteSql)) {
            echo json_encode(['success' => true, 'message' => 'User deleted successfully']);
        } else {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'Failed to delete user: ' . $conn->error]);
        }
        exit;
    }

    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Invalid action']);
    exit;
}

http_response_code(405);
echo json_encode(['success' => false, 'error' => 'Method not allowed']);
