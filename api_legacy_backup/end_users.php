<?php
header('Content-Type: application/json');
include('../includes/cors.php');
include('../includes/db_connect.php');

session_start();

$method = $_SERVER['REQUEST_METHOD'];

// GET - Fetch all end users (user_type_id = 3)
if ($method === 'GET') {
    try {
        // Fetch all end users with their user_type information
        $sql = "SELECT u.user_id, u.first_name, u.middle_name, u.last_name, u.username, 
                       u.position, u.contact_number, u.email, u.profile_image, 
                       ut.role as user_type
                FROM user u
                LEFT JOIN user_type ut ON u.user_type_id = ut.user_type_id
                WHERE u.user_type_id = 3
                ORDER BY u.first_name ASC";
        
        $result = $conn->query($sql);
        $endUsers = [];
        
        if ($result && $result->num_rows > 0) {
            while ($row = $result->fetch_assoc()) {
                $endUsers[] = $row;
            }
        }
        
        // Get position values for filter (positions of end users)
        $posSql = "SELECT DISTINCT position FROM user WHERE user_type_id = 3 AND position IS NOT NULL ORDER BY position ASC";
        $posResult = $conn->query($posSql);
        $positions = [];
        
        if ($posResult) {
            while ($row = $posResult->fetch_assoc()) {
                if (!empty($row['position'])) {
                    $positions[] = $row['position'];
                }
            }
        }
        
        http_response_code(200);
        echo json_encode([
            'success' => true,
            'end_users' => $endUsers,
            'departments' => [],
            'positions' => $positions,
            'total' => count($endUsers)
        ]);
        exit;
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to fetch end users: ' . $e->getMessage()]);
        exit;
    }
}

// POST - Create, Update, or Delete end user
if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $action = isset($input['action']) ? $input['action'] : '';
    $defaultPassword = 'password123';
    
    try {
        if ($action === 'create') {
            // Create new end user
            $first_name = $conn->real_escape_string($input['first_name'] ?? '');
            $middle_name = $conn->real_escape_string($input['middle_name'] ?? '');
            $last_name = $conn->real_escape_string($input['last_name'] ?? '');
            $username = $conn->real_escape_string($input['username'] ?? '');
            $email = $conn->real_escape_string($input['email'] ?? '');
            $position = $conn->real_escape_string($input['position'] ?? '');
            $contact_number = $conn->real_escape_string($input['contact_number'] ?? '');
            
            if (empty($first_name) || empty($last_name) || empty($username) || empty($email)) {
                http_response_code(400);
                echo json_encode(['error' => 'Missing required fields']);
                exit;
            }
            
            // Check if username already exists
            $checkSql = "SELECT user_id FROM user WHERE username = '$username'";
            $checkResult = $conn->query($checkSql);
            
            if ($checkResult && $checkResult->num_rows > 0) {
                http_response_code(400);
                echo json_encode(['error' => 'Username already exists']);
                exit;
            }
            
            // Insert new end user (user_type_id = 3 for End User)
            $insertSql = "INSERT INTO user (username, password, first_name, middle_name, last_name, email, 
                                          position, contact_number, user_type_id, status_id, profile_image)
                         VALUES ('$username', '$defaultPassword', '$first_name', '$middle_name', '$last_name', '$email', 
                                '$position', '$contact_number', 3, 11, 'default_profile.png')";
            
            if ($conn->query($insertSql)) {
                echo json_encode([
                    'success' => true,
                    'message' => 'End user created successfully',
                    'user_id' => $conn->insert_id
                ]);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'Failed to create end user: ' . $conn->error]);
            }
            exit;
            
        } elseif ($action === 'update') {
            // Update end user
            $user_id = isset($input['user_id']) ? intval($input['user_id']) : 0;
            
            if ($user_id <= 0) {
                http_response_code(400);
                echo json_encode(['error' => 'Invalid user ID']);
                exit;
            }
            
            $first_name = $conn->real_escape_string($input['first_name'] ?? '');
            $middle_name = $conn->real_escape_string($input['middle_name'] ?? '');
            $last_name = $conn->real_escape_string($input['last_name'] ?? '');
            $email = $conn->real_escape_string($input['email'] ?? '');
            $position = $conn->real_escape_string($input['position'] ?? '');
            $contact_number = $conn->real_escape_string($input['contact_number'] ?? '');
            
            $updateSql = "UPDATE user SET 
                         first_name = '$first_name',
                         middle_name = '$middle_name',
                         last_name = '$last_name',
                         email = '$email',
                         position = '$position',
                         contact_number = '$contact_number'
                         WHERE user_id = $user_id AND user_type_id = 3";
            
            if ($conn->query($updateSql)) {
                echo json_encode([
                    'success' => true,
                    'message' => 'End user updated successfully'
                ]);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'Failed to update end user: ' . $conn->error]);
            }
            exit;
            
        } elseif ($action === 'reset_password') {
            // Reset end user password to default
            $user_id = isset($input['user_id']) ? intval($input['user_id']) : 0;

            if ($user_id <= 0) {
                http_response_code(400);
                echo json_encode(['error' => 'Invalid user ID']);
                exit;
            }

            $resetSql = "UPDATE user
                         SET password = '$defaultPassword'
                         WHERE user_id = $user_id AND user_type_id = 3";

            if ($conn->query($resetSql)) {
                // affected_rows can be 0 when password is already default; treat as success if user exists.
                $checkSql = "SELECT user_id FROM user WHERE user_id = $user_id AND user_type_id = 3 LIMIT 1";
                $checkResult = $conn->query($checkSql);
                if ($checkResult && $checkResult->num_rows > 0) {
                    echo json_encode([
                        'success' => true,
                        'message' => 'Password reset successfully',
                        'default_password' => $defaultPassword
                    ]);
                } else {
                    http_response_code(400);
                    echo json_encode(['error' => 'User not found']);
                }
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'Failed to reset password: ' . $conn->error]);
            }
            exit;

        } elseif ($action === 'delete') {
            // Delete end user
            $user_id = isset($input['user_id']) ? intval($input['user_id']) : 0;
            
            if ($user_id <= 0) {
                http_response_code(400);
                echo json_encode(['error' => 'Invalid user ID']);
                exit;
            }
            
            // Only delete if user is an End User (user_type_id = 3)
            $deleteSql = "DELETE FROM user WHERE user_id = $user_id AND user_type_id = 3";
            
            if ($conn->query($deleteSql)) {
                echo json_encode([
                    'success' => true,
                    'message' => 'End user deleted successfully'
                ]);
            } else {
                http_response_code(400);
                echo json_encode(['error' => 'Failed to delete end user: ' . $conn->error]);
            }
            exit;
        } else {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid action']);
            exit;
        }
    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['error' => 'Server error: ' . $e->getMessage()]);
        exit;
    }
}

// Return 405 Method Not Allowed for other methods
http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
?>
        'success' => false,
        'message' => 'Method not allowed'
    ]);
}

$conn->close();
?>
