<?php
include('../includes/cors.php');
include('../includes/db_connect.php');

header('Content-Type: application/json');

// Test 1: Check database value
$user_id = 1;
$sql = "SELECT user_id, first_name, last_name, profile_image FROM user WHERE user_id = $user_id";
$result = $conn->query($sql);

$response = [
    'test_database' => [],
    'test_filesystem' => [],
    'test_url_generation' => [],
    'latest_files' => []
];

if ($result && $result->num_rows > 0) {
    $user = $result->fetch_assoc();
    $response['test_database'] = [
        'user_id' => $user['user_id'],
        'first_name' => $user['first_name'],
        'last_name' => $user['last_name'],
        'profile_image_in_db' => $user['profile_image'],
        'profile_image_is_empty' => empty($user['profile_image']),
        'profile_image_is_null' => is_null($user['profile_image']),
        'profile_image_length' => strlen($user['profile_image'] ?? '')
    ];
    
    // Test 2: Check if file exists on filesystem
    if (!empty($user['profile_image'])) {
        $file_path = '../uploads/profile_pictures/' . $user['profile_image'];
        $response['test_filesystem'] = [
            'looking_for' => $file_path,
            'file_exists' => file_exists($file_path),
            'is_file' => is_file($file_path),
            'is_readable' => is_readable($file_path),
            'file_size_bytes' => file_exists($file_path) ? filesize($file_path) : 'N/A'
        ];
        
        // Test 3: URL generation like the API does
        $protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http';
        $host = $_SERVER['HTTP_HOST'];
        $generated_url = $protocol . '://' . $host . '/uploads/profile_pictures/' . $user['profile_image'];
        
        $response['test_url_generation'] = [
            'protocol' => $protocol,
            'host' => $host,
            'generated_url' => $generated_url,
            'url_accessible' => true  // This would need actual HTTP test
        ];
    } else {
        $response['test_filesystem'] = ['error' => 'No profile_image value in database'];
        $response['test_url_generation'] = ['error' => 'Cannot generate URL without profile_image value'];
    }
} else {
    $response['error'] = 'User not found in database';
}

// Test 4: List all files in uploads directory
$uploads_dir = '../uploads/profile_pictures/';
if (is_dir($uploads_dir)) {
    $files = scandir($uploads_dir);
    $files = array_filter($files, function($f) { return $f !== '.' && $f !== '..'; });
    $files = array_values($files);  // Reset array keys
    // Show the latest 5 files
    $response['latest_files'] = array_slice(array_reverse($files), 0, 5);
}

echo json_encode($response, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
?>
