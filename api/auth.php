<?php
header('Content-Type: application/json');
include('../includes/cors.php');
include('../includes/db_connect.php');

// Start session early to avoid header issues
session_start();

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    
    // Check if this is a logout request
    $action = isset($input['action']) ? $input['action'] : '';
    
    if ($action === 'logout') {
        // Destroy the session
        session_destroy();
        
        echo json_encode([
            'success' => true,
            'message' => 'Logged out successfully'
        ]);
        exit;
    }
    
    // Otherwise, treat as login
    $username = isset($input['username']) ? $conn->real_escape_string($input['username']) : '';
    $password = isset($input['password']) ? $input['password'] : '';
    
    if (empty($username) || empty($password)) {
        http_response_code(400);
        echo json_encode(['error' => 'Username and password are required']);
        exit;
    }
    
    // Authenticate from user table (all users - staff and end users)
    $sql = "SELECT u.user_id, u.first_name, u.middle_name, u.last_name, u.username, u.position, 
                   u.contact_number, u.email, u.profile_image, u.password, u.user_type_id, ut.role as user_type
            FROM user u 
            LEFT JOIN user_type ut ON u.user_type_id = ut.user_type_id 
            WHERE u.username = '$username'";
    
    $result = $conn->query($sql);
    
    if ($result && $result->num_rows > 0) {
        $user = $result->fetch_assoc();
        
        // Verify password
        if ($user['password'] === $password) {
            // Generate a token
            $token = bin2hex(random_bytes(32));
            
            // Store token in session
            $_SESSION['user_id'] = $user['user_id'];
            $_SESSION['username'] = $user['username'];
            $_SESSION['token'] = $token;
            $_SESSION['user_type'] = $user['user_type']; // Use role from database
            $_SESSION['user_type_id'] = $user['user_type_id'];
            
            // Return user data (without password)
            unset($user['password']);
            
            // Format profile picture URL
            if ($user['profile_image'] && $user['profile_image'] != 'default_profile.png') {
                $protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http';
                $host = $_SERVER['HTTP_HOST'];
                $user['profile_picture'] = $protocol . '://' . $host . '/PCPE-Inventory-Management-System/uploads/profile_pictures/' . $user['profile_image'];
            } else {
                $user['profile_picture'] = null;
            }
            
            echo json_encode([
                'success' => true,
                'message' => 'Login successful',
                'token' => $token,
                'user' => $user
            ]);
            exit;
        }
    }
    
    // User not found
    http_response_code(401);
    echo json_encode(['error' => 'Invalid username or password']);
    exit;
}

// GET request to check if user is logged in
if ($method === 'GET') {
    if (isset($_SESSION['user_id'])) {
        // Check if user is in user table
        $user_id = $_SESSION['user_id'];
        $sql = "SELECT u.user_id, u.first_name, u.middle_name, u.last_name, u.username, u.position, 
                       u.contact_number, u.email, u.profile_image, u.user_type_id, ut.role as user_type
                FROM user u 
                LEFT JOIN user_type ut ON u.user_type_id = ut.user_type_id 
                WHERE u.user_id = $user_id";
        
        $result = $conn->query($sql);
        if ($result && $result->num_rows > 0) {
            $user = $result->fetch_assoc();
            
            // Format profile picture URL
            if ($user['profile_image'] && $user['profile_image'] != 'default_profile.png') {
                $protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http';
                $host = $_SERVER['HTTP_HOST'];
                $user['profile_picture'] = $protocol . '://' . $host . '/PCPE-Inventory-Management-System/uploads/profile_pictures/' . $user['profile_image'];
            } else {
                $user['profile_picture'] = null;
            }
            
            echo json_encode([
                'authenticated' => true,
                'user' => $user
            ]);
            exit;
        }
    }
    
    // Not logged in
    echo json_encode(['authenticated' => false]);
    exit;
}

// Return 405 Method Not Allowed for other methods
http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);
?>
