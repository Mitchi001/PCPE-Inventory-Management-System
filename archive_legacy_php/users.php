<?php
session_start();
// Security Check: Only Admin (Type 1) can access this page
if (!isset($_SESSION['user_id']) || $_SESSION['user_type_id'] != 1) {
    header("Location: index.php");
    exit();
}
include('includes/db_connect.php');
include('includes/header.php');
include('includes/sidebar.php');

// Logic to fetch all users from the database
$users_sql = "SELECT u.*, ut.role FROM user u JOIN user_type ut ON u.user_type_id = ut.user_type_id";
$users_result = $conn->query($users_sql);
?>

<main class="main-content">
    <div class="widget">
        <div class="widget-header">
            <h3>System User Management</h3>
            <button class="view-btn">+ Add New User</button>
        </div>
        <table>
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Username</th>
                    <th>Role</th>
                    <th>Action</th>
                </tr>
            </thead>
            <tbody>
                <?php while($row = $users_result->fetch_assoc()): ?>
                <tr>
                    <td><?php echo $row['first_name'] . " " . $row['last_name']; ?></td>
                    <td><?php echo $row['username']; ?></td>
                    <td><span class="status approved"><?php echo $row['role']; ?></span></td>
                    <td><button class="view-btn" style="background: #e67e22;">Edit</button></td>
                </tr>
                <?php endwhile; ?>
            </tbody>
        </table>
    </div>
</main>

<?php include('includes/footer.php'); ?>