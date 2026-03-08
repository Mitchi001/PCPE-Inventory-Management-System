<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">

<?php 
session_start();

// 1. Security Check
if (!isset($_SESSION['user_id'])) {
    header("Location: login.php");
    exit();
}

// 2. Connect to Database
include('includes/db_connect.php'); 

// --- 3. STATUS COUNTS ---

// Issued / Checked Out (ID = 3)
$res1 = $conn->query("SELECT COUNT(*) as total FROM asset WHERE status_id = 2");
$checked_out = ($res1) ? $res1->fetch_assoc()['total'] : 0;

// Assuming checking 'issuance' table for pending requests
$res2 = $conn->query("SELECT COUNT(*) as total FROM issuance WHERE status_id = 8"); // Changed to 8 (Pending) based on your Status dump
$pending_req = ($res2) ? $res2->fetch_assoc()['total'] : 0;

// Maintenance Count (ID = 4 in 'asset' status)
$res3 = $conn->query("SELECT COUNT(*) as total FROM asset WHERE status_id = 4");
$maintenance = ($res3) ? $res3->fetch_assoc()['total'] : 0;

// --- 4. RECENT ISSUANCE REQUESTS ---
$recent_sql = "SELECT i.*, u.first_name, u.last_name, a.asset_name, s.status_label 
               FROM issuance i 
               JOIN user u ON i.user_id = u.user_id 
               JOIN asset a ON i.asset_id = a.asset_id 
               LEFT JOIN status s ON i.status_id = s.status_id 
               ORDER BY i.issuance_date DESC LIMIT 5";
$recent_issuance = $conn->query($recent_sql);

// --- 5. CHART DATA (Life Span Monitor) - UPDATED JOINS ---
// Relationship: Asset -> Asset Classification -> Category
$chart_sql = "SELECT c.category_name, 
              SUM(CASE WHEN cr.condition_label = 'New' THEN 1 ELSE 0 END) as count_new,
              SUM(CASE WHEN cr.condition_label = 'Good' THEN 1 ELSE 0 END) as count_good,
              SUM(CASE WHEN cr.condition_label = 'Aging' THEN 1 ELSE 0 END) as count_aging,
              SUM(CASE WHEN cr.condition_label = 'Needs Replacement' THEN 1 ELSE 0 END) as count_replacement
              FROM asset a
              LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
              LEFT JOIN category c ON ac.category_id = c.category_id
              LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
              WHERE c.category_name IS NOT NULL
              GROUP BY c.category_name LIMIT 5";

$result = $conn->query($chart_sql);
$labels = []; $newData = []; $goodData = []; $agingData = []; $replacementData = [];

if ($result) {
    while($row = $result->fetch_assoc()) {
        $labels[] = $row['category_name'];
        $newData[] = $row['count_new'];
        $goodData[] = $row['count_good'];
        $agingData[] = $row['count_aging'];
        $replacementData[] = $row['count_replacement'];
    }
}

// --- 6. PREDICTIVE MAINTENANCE DATA (Linear Regression Base) ---
// This uses Asset Classification for 'standard_useful_life'
$predict_sql = "SELECT a.asset_name, a.property_number, 
                ac.standard_useful_life, a.date_acquired,
                DATE_ADD(a.date_acquired, INTERVAL ac.standard_useful_life YEAR) as predicted_date,
                DATEDIFF(DATE_ADD(a.date_acquired, INTERVAL ac.standard_useful_life YEAR), CURDATE()) as days_left
                FROM asset a
                JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                WHERE a.status_id != 7 
                HAVING days_left <= 180 
                ORDER BY days_left ASC LIMIT 5";

$predict_result = $conn->query($predict_sql);

include('includes/header.php'); 
include('includes/sidebar.php'); 
?>

<main class="main-content">
    
    <div class="stats-grid">
        <div class="card blue">
            <div class="card-info">
                <h3>Total Items</h3>
                <p><?php echo array_sum($newData) + array_sum($goodData) + array_sum($agingData) + array_sum($replacementData); ?></p>
            </div>
            <i class="fas fa-boxes"></i>
        </div>
        <div class="card green">
            <div class="card-info">
                <h3>Issued Assets</h3>
                <p><?php echo $checked_out; ?></p>
            </div>
             <i class="fas fa-hand-holding"></i>
        </div>

        <div class="card orange">
            <div class="card-info">
                <h3>Pending Requests</h3>
                <p><?php echo $pending_req; ?></p>
            </div>
            <i class="fas fa-clock"></i>
        </div>

        <div class="card red">
            <div class="card-info">
                <h3>Maintenance</h3>
                <p><?php echo $maintenance; ?></p>
            </div>
            <i class="fas fa-tools"></i>
        </div>
    </div>

    <div class="dashboard-middle">
        
        <div class="widget table-widget">
            <div class="widget-header">
                <h3>Recent Issuance Requests</h3>
                <button class="view-btn">View All</button>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>End User</th>
                        <th>Item</th>
                        <th>Date</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
                    <?php if ($recent_issuance && $recent_issuance->num_rows > 0): ?>
                        <?php while($row = $recent_issuance->fetch_assoc()): ?>
                        <tr>
                            <td><?php echo $row['first_name'] . " " . $row['last_name']; ?></td>
                            <td><?php echo $row['asset_name']; ?></td>
                            <td><?php echo date('m/d/Y', strtotime($row['issuance_date'])); ?></td>
                            <td><span class="status <?php echo strtolower($row['status_label']); ?>"><?php echo $row['status_label']; ?></span></td>
                        </tr>
                        <?php endwhile; ?>
                    <?php else: ?>
                        <tr><td colspan="4" style="text-align:center;">No recent requests.</td></tr>
                    <?php endif; ?>
                </tbody>
            </table>
        </div>

        <div class="widget chart-widget">
            <h3>Equipment Life Span Monitor</h3>
            <div class="chart-container">
                <canvas id="lifespanChart"></canvas>
            </div>
        </div>
    </div>

    <div class="widget alert-widget" style="margin-top: 20px;">
        <div class="widget-header">
            <h3><i class="fas fa-exclamation-triangle" style="color: #e67e22;"></i> Maintenance Predictions</h3>
            <span class="badge condition-aging">Regression-Based</span>
        </div>
        <table class="inventory-table">
            <thead>
                <tr>
                    <th>Item</th>
                    <th>Useful Life</th>
                    <th>Predicted Replacement</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                <?php if ($predict_result && $predict_result->num_rows > 0): ?>
                    <?php while($p = $predict_result->fetch_assoc()): ?>
                    <tr>
                        <td>
                            <strong><?php echo $p['asset_name']; ?></strong><br>
                            <small><?php echo $p['property_number']; ?></small>
                        </td>
                        <td><?php echo $p['standard_useful_life']; ?> Yrs</td>
                        <td><?php echo date('M Y', strtotime($p['predicted_date'])); ?></td>
                        <td>
                            <?php if($p['days_left'] < 0): ?>
                                <span class="badge condition-needs-replacement">Overdue</span>
                            <?php else: ?>
                                <span class="badge condition-aging"><?php echo $p['days_left']; ?> days left</span>
                            <?php endif; ?>
                        </td>
                    </tr>
                    <?php endwhile; ?>
                <?php else: ?>
                    <tr><td colspan="4" style="text-align:center;">No upcoming replacements predicted.</td></tr>
                <?php endif; ?>
            </tbody>
        </table>
    </div>

</main>

<script>
    const ctx = document.getElementById('lifespanChart').getContext('2d');
    const lifespanChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: <?php echo json_encode($labels); ?>, 
            datasets: [
                {
                    label: 'New',
                    data: <?php echo json_encode($newData); ?>,
                    backgroundColor: '#1e3c72' 
                },
                {
                    label: 'Good',
                    data: <?php echo json_encode($goodData); ?>,
                    backgroundColor: '#2ecc71' 
                },
                {
                    label: 'Aging',
                    data: <?php echo json_encode($agingData); ?>,
                    backgroundColor: '#f39c12' 
                },
                {
                    label: 'Needs Replacement',
                    data: <?php echo json_encode($replacementData); ?>,
                    backgroundColor: '#e74c3c' 
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { stepSize: 1 }
                }
            },
            plugins: {
                legend: { position: 'bottom' }
            }
        }
    });
</script>

<?php include('includes/footer.php'); ?>