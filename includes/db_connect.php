<?php
// Database Configuration
$servername = '127.0.0.1';
$username = 'pcpe_app';      // Default XAMPP username
$password = 'd7d8e556a972a9d4b1c1b11b9eb4bf3e2af606ab9f6fee241aa06efe2442bdbb';          // Default XAMPP password is empty
$dbname = 'pcpe_phase1b2_clean_production_20261007'; // YOUR DATABASE NAME

// Create connection
$conn = new mysqli($servername, $username, $password, $dbname, 33318);

// Check connection
if ($conn->connect_error) {
    // If connection fails, stop everything and show error
    die("Connection failed: " . $conn->connect_error);
}

// Set character set to UTF-8 (Good for special characters)
$conn->set_charset("utf8");
?>