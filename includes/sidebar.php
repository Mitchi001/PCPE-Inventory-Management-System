<?php $current_page = basename($_SERVER['PHP_SELF']); ?>

<aside class="sidebar">
    <div class="sidebar-header">
        <h3><?php echo strtoupper($_SESSION['user_role']); ?></h3>
    </div>
    <nav class="sidebar-nav">
        <ul>
            <li>
                <a href="index.php" class="<?php echo ($current_page == 'index.php') ? 'active' : ''; ?>">
                    <i class="fas fa-th-large"></i> Dashboard
                </a>
            </li>
            
            <?php if($_SESSION['user_type_id'] == 1 || $_SESSION['user_type_id'] == 2): ?>
                
                <li>
                    <a href="manage_assets.php" class="<?php echo ($current_page == 'manage_assets.php') ? 'active' : ''; ?>">
                        <i class="fas fa-laptop-house"></i> Manage Assets
                    </a>
                </li>

                <li>
                    <a href="issuance.php" class="<?php echo ($current_page == 'issuance.php') ? 'active' : ''; ?>">
                        <i class="fas fa-exchange-alt"></i> Issuance
                    </a>
                </li>

                <li><a href="#"><i class="fas fa-tools"></i> Maintenance Tracker</a></li>
                <li><a href="#"><i class="fas fa-chart-line"></i> Life Span Monitor</a></li>
            <?php endif; ?>

            <li><a href="#"><i class="fas fa-file-alt"></i> Reports</a></li>

            <?php if($_SESSION['user_type_id'] == 1): ?>
                <li>
                    <a href="#" class="<?php echo ($current_page == 'users.php') ? 'active' : ''; ?>">
                        <i class="fas fa-users-cog"></i> User Management
                    </a>
                </li>
            <?php endif; ?>

            <?php if($_SESSION['user_type_id'] == 1 || $_SESSION['user_type_id'] == 2): ?>
                <li>
                    <a href="system_settings.php" class="<?php echo ($current_page == 'system_settings.php') ? 'active' : ''; ?>">
                        <i class="fas fa-cogs"></i> System Settings
                    </a>
                </li>
            <?php endif; ?>

            <li>
                <a href="logout.php">
                    <i class="fas fa-sign-out-alt"></i> Logout
                </a>
            </li>
            
        </ul>
    </nav>
</aside>