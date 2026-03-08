<?php
/**
 * Database Migration Script
 * Adds profile_picture column to user table if it doesn't exist
 */

include('db_connect.php');

$user_id = 1; // For testing/initial user

// Check if profile_picture column exists
$result = $conn->query("SHOW COLUMNS FROM user LIKE 'profile_picture'");

if ($result->num_rows == 0) {
    // Column doesn't exist, add it
    $sql = "ALTER TABLE user ADD COLUMN profile_picture VARCHAR(255) DEFAULT NULL AFTER password";
    
    if ($conn->query($sql)) {
        echo json_encode(["success" => true, "message" => "profile_picture column added successfully"]);
    } else {
        echo json_encode(["success" => false, "message" => "Error adding column: " . $conn->error]);
    }
} else {
    echo json_encode(["success" => true, "message" => "profile_picture column already exists"]);
}

$conn->close();
?>
