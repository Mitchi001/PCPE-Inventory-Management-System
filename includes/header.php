<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>BISU PCPE Management System</title>
    <link rel="icon" type="image/png" href="img/default_profile.png">
    <link rel="stylesheet" href="CSS/style.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body>

<header class="main-header">
    <div class="header-left-spacer"></div> <div class="header-center-unit">
        <img src="img/bisu_logo.png" alt="BISU Logo" class="bisu-logo">
        <div class="header-text">
            <h1>BOHOL ISLAND STATE UNIVERSITY CANDIJAY CAMPUS</h1>
            <p>Physical Count of Property & Equipment Inventory Management System</p>
        </div>
    </div>
    
    <div class="header-right">
        <div class="user-profile">
            <div class="user-details">
                <span class="name"><?php echo isset($_SESSION['full_name']) ? $_SESSION['full_name'] : 'User'; ?></span>
                <span class="role"><?php echo isset($_SESSION['user_role']) ? $_SESSION['user_role'] : 'Staff'; ?></span>
            </div>
            <a href="profile_settings.php">
                <img src="img/<?php echo isset($_SESSION['profile_image']) ? $_SESSION['profile_image'] : 'default_profile.png'; ?>" 
                     alt="Profile" class="user-avatar">
            </a>
        </div>
    </div>
</header>

<div class="dashboard-wrapper">