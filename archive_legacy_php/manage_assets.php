<?php
session_start();
include('includes/db_connect.php');

// --- 1. CHECK LOGIN ---
if (!isset($_SESSION['user_id'])) {
    header("Location: login.php");
    exit();
}

// --- 2. HANDLING FILTERS & SEARCH ---
$where_clauses = [];

// A. Search Bar Logic
if (!empty($_GET['search'])) {
    $search = $conn->real_escape_string($_GET['search']);
    $where_clauses[] = "(a.property_number LIKE '%$search%' 
                        OR a.asset_name LIKE '%$search%' 
                        OR u.first_name LIKE '%$search%' 
                        OR u.last_name LIKE '%$search%')";
}

// B. Category Filter Logic
if (!empty($_GET['category'])) {
    $cat_id = intval($_GET['category']);
    $where_clauses[] = "c.category_id = $cat_id";
}

// C. Status Filter Logic
if (!empty($_GET['status'])) {
    $stat_id = intval($_GET['status']);
    $where_clauses[] = "a.status_id = $stat_id";
}

// Build the final WHERE SQL
$where_sql = "";
if (count($where_clauses) > 0) {
    $where_sql = "WHERE " . implode(' AND ', $where_clauses);
}

// --- 3. MAIN QUERY ---
$sql = "SELECT a.asset_id, a.property_number, a.asset_name, a.description, a.date_acquired, 
        c.category_name, cr.condition_label, s.status_label, s.status_id,
        u.first_name, u.last_name
        FROM asset a
        LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
        LEFT JOIN category c ON ac.category_id = c.category_id
        LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
        LEFT JOIN status s ON a.status_id = s.status_id
        -- Get the current End User (Only if item is currently Issued)
        LEFT JOIN issuance i ON a.asset_id = i.asset_id AND i.status_id = 2
        LEFT JOIN user u ON i.user_id = u.user_id
        $where_sql  
        ORDER BY a.asset_id DESC";

$result = $conn->query($sql);

// --- 4. FETCH OPTIONS FOR DROPDOWNS ---
$cat_result = $conn->query("SELECT * FROM category ORDER BY category_name ASC");
$stat_result = $conn->query("SELECT * FROM status WHERE status_type_id = 1"); 

include('includes/header.php');
include('includes/sidebar.php');
?>

<main class="main-content">
    <div class="inventory-container">
        
        <div class="page-header">
            <h2><i class="fas fa-laptop-house"></i> Manage Assets</h2>
            <div class="header-actions">
                <a href="add_asset.php" class="btn-green" style="text-decoration: none; display: inline-block;">
                    <i class="fas fa-plus"></i> Add New Item
                </a>
                <button class="btn-blue"><i class="fas fa-file-export"></i> Export to Excel</button>
            </div>
        </div>

        <form method="GET" action="manage_assets.php">
            <div class="filter-bar">
                <div class="filter-group">
                    <a href="manage_assets.php" class="tab-btn"><i class="fas fa-sync-alt"></i> Reset Filters</a>
                </div>
                
                <div class="search-tools">
                    <div class="input-wrapper">
                        <i class="fas fa-search"></i>
                        <input type="text" name="search" placeholder="Search item, prop #, or user..." 
                               value="<?php echo isset($_GET['search']) ? $_GET['search'] : ''; ?>">
                        <button type="submit" style="display:none;"></button>
                    </div>

                    <select name="category" class="filter-select" onchange="this.form.submit()">
                        <option value="">All Categories</option>
                        <?php while($c = $cat_result->fetch_assoc()): ?>
                            <option value="<?php echo $c['category_id']; ?>" 
                                <?php echo (isset($_GET['category']) && $_GET['category'] == $c['category_id']) ? 'selected' : ''; ?>>
                                <?php echo $c['category_name']; ?>
                            </option>
                        <?php endwhile; ?>
                    </select>

                    <select name="status" class="filter-select" onchange="this.form.submit()">
                        <option value="">All Statuses</option>
                        <?php while($s = $stat_result->fetch_assoc()): ?>
                            <option value="<?php echo $s['status_id']; ?>" 
                                <?php echo (isset($_GET['status']) && $_GET['status'] == $s['status_id']) ? 'selected' : ''; ?>>
                                <?php echo $s['status_label']; ?>
                            </option>
                        <?php endwhile; ?>
                    </select>
                </div>
            </div>
        </form>

        <div class="table-container">
            <table class="inventory-table">
                <thead>
                    <tr>
                        <th>Property Number</th>
                        <th>End User</th>
                        <th>Item</th>
                        <th>Description</th>
                        <th>Category</th>
                        <th>Condition</th>
                        <th>Status</th>
                        <th style="text-align: center;">Action</th>
                    </tr>
                </thead>
                <tbody>
                    <?php if ($result && $result->num_rows > 0): ?>
                        <?php while($row = $result->fetch_assoc()): ?>
                        <tr>
                            <td style="font-weight: bold; color: #2c3e50;">
                                <?php echo !empty($row['property_number']) ? $row['property_number'] : '--'; ?>
                            </td>
                            <td style="color: #3498db; font-weight:500;">
                                <?php echo $row['first_name'] ? $row['first_name'] . ' ' . $row['last_name'] : 'Not Issued Yet'; ?>
                            </td>
                            <td><?php echo $row['asset_name']; ?></td>
                            <td><?php echo !empty($row['description']) ? $row['description'] : '--'; ?></td>
                            <td><?php echo !empty($row['category_name']) ? $row['category_name'] : '--'; ?></td>
                            
                            <td>
                                <span class="badge condition-<?php echo strtolower(str_replace(' ', '-', $row['condition_label'] ?? '')); ?>">
                                    <?php echo $row['condition_label'] ?? '--'; ?>
                                </span>
                            </td>
                            <td>
                                <span class="badge status-<?php echo strtolower(str_replace(' ', '-', $row['status_label'] ?? '')); ?>">
                                    <?php echo $row['status_label'] ?? '--'; ?>
                                </span>
                            </td>

                            <td class="action-cell">
                                <div class="action-buttons">
                                    <a href="edit_asset.php?id=<?php echo $row['asset_id']; ?>" class="btn-icon btn-edit" title="Edit Details">
                                        <i class="fas fa-edit"></i>
                                    </a>

                                    <a href="history_asset.php?id=<?php echo $row['asset_id']; ?>" class="btn-icon btn-history" title="View History">
                                        <i class="fas fa-history"></i>
                                    </a>
                                </div>
                            </td>
                        </tr>
                        <?php endwhile; ?>
                    <?php else: ?>
                        <tr><td colspan="8" style="text-align:center; padding: 30px; color: #777;">
                            No assets found matching your criteria.
                        </td></tr>
                    <?php endif; ?>
                </tbody>
            </table>
        </div>
    </div>
</main>

<?php include('includes/footer.php'); ?>
