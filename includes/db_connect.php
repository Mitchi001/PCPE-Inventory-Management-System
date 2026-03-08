<?php
// Database Configuration
$servername = "localhost";
$username = "root";      // Default XAMPP username
$password = "";          // Default XAMPP password is empty
$dbname = "pcpe_inventory_db"; // YOUR DATABASE NAME

// Create connection
$conn = new mysqli($servername, $username, $password, $dbname);

// Check connection
if ($conn->connect_error) {
    // If connection fails, stop everything and show error
    die("Connection failed: " . $conn->connect_error);
}

// Set character set to UTF-8 (Good for special characters)
$conn->set_charset("utf8");
?>