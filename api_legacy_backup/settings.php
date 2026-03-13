<?php
header('Content-Type: application/json');
include('../includes/cors.php');
include('../includes/db_connect.php');
session_start();

$method = $_SERVER['REQUEST_METHOD'];
$user_id = isset($_SESSION['user_id']) ? intval($_SESSION['user_id']) : 0;
$user_type_id = isset($_SESSION['user_type_id']) ? intval($_SESSION['user_type_id']) : 0;

if ($user_id <= 0) {
    http_response_code(401);
    echo json_encode(['error' => 'Not authenticated']);
    exit;
}

function ensureSystemSettingsTable($conn) {
    $sql = "CREATE TABLE IF NOT EXISTS system_settings (
                setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
                setting_value TEXT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci";
    $conn->query($sql);
}

function getSystemSettings($conn) {
    $defaults = [
        'default_useful_life_years' => '5',
        'aging_threshold_percent' => '70',
        'critical_risk_threshold_percent' => '90',
        'enable_predictive_alerts' => '1',
        'physical_count_frequency' => 'Annual',
        'allow_multiple_scans' => '0',
        'auto_close_session_days' => '30',
        'allow_reopen_completed_session' => '0',
        'enable_email_notifications' => '0',
        'enable_in_app_notifications' => '1',
        'notify_asset_critical' => '1',
        'notify_issuance_submitted' => '1',
        'notify_count_session_completed' => '1',
        'minimum_password_length' => '8',
        'force_password_change_days' => '90',
        'maximum_login_attempts' => '5',
        'session_timeout_minutes' => '30',
        'enable_2fa' => '0',
        'system_name' => 'Physical Count of Property & Equipment Inventory Management System',
        'campus_name' => 'BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS',
        'contact_email' => 'admin@bisu.local',
        'version_number' => '1.0.0',
        'logo_url' => '/logo.png'
    ];

    $rows = $conn->query("SELECT setting_key, setting_value FROM system_settings");
    if ($rows) {
        while ($row = $rows->fetch_assoc()) {
            $defaults[$row['setting_key']] = $row['setting_value'];
        }
    }

    return $defaults;
}

function saveSystemSettings($conn, $settings) {
    foreach ($settings as $key => $value) {
        $k = $conn->real_escape_string($key);
        $v = $conn->real_escape_string((string)$value);
        $conn->query("INSERT INTO system_settings (setting_key, setting_value)
                      VALUES ('$k', '$v')
                      ON DUPLICATE KEY UPDATE setting_value = '$v'");
    }
}

if ($method === 'GET') {
    $sql = "SELECT u.user_id, u.first_name, u.middle_name, u.last_name, u.username, u.position,
                   u.contact_number, u.email, u.profile_image, u.user_type_id, ut.role as user_type, u.office_id, u.department_id
            FROM user u
            LEFT JOIN user_type ut ON u.user_type_id = ut.user_type_id
            WHERE u.user_id = $user_id";
    $result = $conn->query($sql);

    if (!$result || $result->num_rows === 0) {
        http_response_code(404);
        echo json_encode(['error' => 'User not found']);
        exit;
    }

    $user = $result->fetch_assoc();
    if ($user['profile_image'] && $user['profile_image'] !== 'default_profile.png') {
        $protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http';
        $host = $_SERVER['HTTP_HOST'];
        $user['profile_picture'] = $protocol . '://' . $host . '/PCPE-Inventory-Management-System/uploads/profile_pictures/' . $user['profile_image'];
    } else {
        $user['profile_picture'] = null;
    }

    if ($user_type_id === 1) {
        ensureSystemSettingsTable($conn);
        $user['system_settings'] = getSystemSettings($conn);
    }

    echo json_encode($user);
    exit;
}

if ($method === 'POST') {
    $action = isset($_POST['action']) ? $_POST['action'] : null;
    $input = null;
    if (!$action) {
        $input = json_decode(file_get_contents('php://input'), true);
        $action = isset($input['action']) ? $input['action'] : null;
    }

    if ($action === 'update_system_settings') {
        if ($user_type_id !== 1) {
            http_response_code(403);
            echo json_encode(['message' => 'Only Admin can update system settings']);
            exit;
        }
        if ($input === null) {
            $input = json_decode(file_get_contents('php://input'), true);
        }

        ensureSystemSettingsTable($conn);
        $payload = isset($input['settings']) && is_array($input['settings']) ? $input['settings'] : [];

        // Basic normalization
        $normalized = [
            'default_useful_life_years' => max(1, intval($payload['default_useful_life_years'] ?? 5)),
            'aging_threshold_percent' => max(1, min(100, intval($payload['aging_threshold_percent'] ?? 70))),
            'critical_risk_threshold_percent' => max(1, min(100, intval($payload['critical_risk_threshold_percent'] ?? 90))),
            'enable_predictive_alerts' => !empty($payload['enable_predictive_alerts']) ? 1 : 0,
            'physical_count_frequency' => in_array(($payload['physical_count_frequency'] ?? 'Annual'), ['Annual', 'Semi-Annual']) ? $payload['physical_count_frequency'] : 'Annual',
            'allow_multiple_scans' => !empty($payload['allow_multiple_scans']) ? 1 : 0,
            'auto_close_session_days' => max(1, intval($payload['auto_close_session_days'] ?? 30)),
            'allow_reopen_completed_session' => !empty($payload['allow_reopen_completed_session']) ? 1 : 0,
            'enable_email_notifications' => !empty($payload['enable_email_notifications']) ? 1 : 0,
            'enable_in_app_notifications' => !empty($payload['enable_in_app_notifications']) ? 1 : 0,
            'notify_asset_critical' => !empty($payload['notify_asset_critical']) ? 1 : 0,
            'notify_issuance_submitted' => !empty($payload['notify_issuance_submitted']) ? 1 : 0,
            'notify_count_session_completed' => !empty($payload['notify_count_session_completed']) ? 1 : 0,
            'minimum_password_length' => max(6, intval($payload['minimum_password_length'] ?? 8)),
            'force_password_change_days' => max(0, intval($payload['force_password_change_days'] ?? 90)),
            'maximum_login_attempts' => max(1, intval($payload['maximum_login_attempts'] ?? 5)),
            'session_timeout_minutes' => max(5, intval($payload['session_timeout_minutes'] ?? 30)),
            'enable_2fa' => !empty($payload['enable_2fa']) ? 1 : 0,
            'system_name' => trim((string)($payload['system_name'] ?? 'Physical Count of Property & Equipment Inventory Management System')),
            'campus_name' => trim((string)($payload['campus_name'] ?? 'BOHOL ISLAND STATE UNIVERSITY - CANDIJAY CAMPUS')),
            'contact_email' => trim((string)($payload['contact_email'] ?? 'admin@bisu.local')),
            'version_number' => trim((string)($payload['version_number'] ?? '1.0.0')),
            'logo_url' => trim((string)($payload['logo_url'] ?? '/logo.png'))
        ];

        saveSystemSettings($conn, $normalized);
        echo json_encode([
            'message' => 'System settings updated successfully!',
            'system_settings' => getSystemSettings($conn)
        ]);
        exit;
    }

    if ($action === 'update_profile_picture') {
        $profile_image_name = null;
        if (isset($_FILES['profile_picture']) && $_FILES['profile_picture']['error'] == 0) {
            $upload_dir = '../uploads/profile_pictures/';
            if (!is_dir($upload_dir)) {
                mkdir($upload_dir, 0755, true);
            }
            $timestamp = time();
            $file_name = $timestamp . '_' . pathinfo($_FILES['profile_picture']['name'], PATHINFO_FILENAME) . '.' . pathinfo($_FILES['profile_picture']['name'], PATHINFO_EXTENSION);
            $file_path = $upload_dir . $file_name;
            $allowed_types = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/jpg'];

            if (in_array($_FILES['profile_picture']['type'], $allowed_types) && move_uploaded_file($_FILES['profile_picture']['tmp_name'], $file_path)) {
                $profile_image_name = $file_name;
            }
        }

        if ($profile_image_name) {
            $sql = "UPDATE user SET profile_image='$profile_image_name' WHERE user_id=$user_id";
            if ($conn->query($sql)) {
                $protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http';
                $host = $_SERVER['HTTP_HOST'];
                $profile_picture_path = $protocol . '://' . $host . '/PCPE-Inventory-Management-System/uploads/profile_pictures/' . $profile_image_name . '?t=' . time();
                echo json_encode([
                    'message' => 'Profile picture updated successfully!',
                    'profile_picture' => $profile_picture_path,
                    'profile_image' => $profile_image_name
                ]);
            } else {
                http_response_code(500);
                echo json_encode(['message' => 'Error updating profile picture: ' . $conn->error]);
            }
        } else {
            http_response_code(400);
            echo json_encode(['message' => 'Please select a valid profile picture to upload']);
        }
        exit;
    }

    if ($action === 'change_password') {
        if ($input === null) {
            $input = json_decode(file_get_contents('php://input'), true);
        }
        $current_password = isset($input['current_password']) ? $input['current_password'] : null;
        $new_password = isset($input['new_password']) ? $input['new_password'] : null;

        if (!$current_password || !$new_password) {
            http_response_code(400);
            echo json_encode(['message' => 'Missing required fields']);
            exit;
        }

        $sql = "SELECT password FROM user WHERE user_id = $user_id";
        $result = $conn->query($sql);
        if (!$result || $result->num_rows == 0) {
            http_response_code(404);
            echo json_encode(['message' => 'User not found']);
            exit;
        }

        $user = $result->fetch_assoc();
        if ($current_password === $user['password']) {
            $new_password_safe = $conn->real_escape_string($new_password);
            $update_sql = "UPDATE user SET password='$new_password_safe' WHERE user_id=$user_id";
            if ($conn->query($update_sql)) {
                echo json_encode(['message' => 'Password changed successfully!']);
            } else {
                http_response_code(500);
                echo json_encode(['message' => 'Error changing password']);
            }
        } else {
            http_response_code(401);
            echo json_encode(['message' => 'Current password is incorrect']);
        }
        exit;
    }

    http_response_code(400);
    echo json_encode(['message' => 'Invalid action']);
    exit;
}

http_response_code(405);
echo json_encode(['message' => 'Method not allowed']);

