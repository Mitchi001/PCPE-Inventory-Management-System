<?php
session_start();
include('includes/db_connect.php');

// Security Check: Redirect if not logged in
if (!isset($_SESSION['user_id'])) {
    header("Location: login.php");
    exit();
}

$user_id = $_SESSION['user_id'];
$success = "";
$error = "";

// 1. Handle Profile Picture Update
if (isset($_POST['update_profile'])) {
    $target_dir = "img/";
    $file_name = time() . "_" . basename($_FILES["profile_pic"]["name"]);
    $target_file = $target_dir . $file_name;

    if (move_uploaded_file($_FILES["profile_pic"]["tmp_name"], $target_file)) {
        $sql = "UPDATE user SET profile_image = '$file_name' WHERE user_id = '$user_id'";
        if ($conn->query($sql)) {
            $_SESSION['profile_image'] = $file_name;
            // REDIRECT AFTER SUCCESS
            header("Location: profile_settings.php?status=pic_success");
            exit();
        }
    }
}

// 2. Handle Password Change
if (isset($_POST['change_password'])) {
    $current_pass = $_POST['current_pass'];
    $new_pass = $_POST['new_pass'];
    $confirm_pass = $_POST['confirm_pass'];

    $res = $conn->query("SELECT password FROM user WHERE user_id = '$user_id'");
    $user = $res->fetch_assoc();

    if ($current_pass != $user['password']) {
        $error = "Current password is incorrect.";
    } elseif ($new_pass != $confirm_pass) {
        $error = "New passwords do not match.";
    } else {
        $update = "UPDATE user SET password = '$new_pass' WHERE user_id = '$user_id'";
        if ($conn->query($update)) {
            // REDIRECT AFTER SUCCESS
            header("Location: profile_settings.php?status=pass_success");
            exit();
        } else {
            $error = "Update failed. Please try again.";
        }
    }
}

include('includes/header.php');
include('includes/sidebar.php');
?>

<main class="main-content">
    <div class="dashboard-middle" style="grid-template-columns: 1fr 1fr; gap: 20px; align-items: start;">
        
        <div class="widget" style="text-align: center;">
            <h3>Profile Information</h3>
            <?php 
                if(isset($_GET['status']) && $_GET['status'] == 'pic_success') {
                    echo "<p style='color:green; font-size:14px; margin-top:10px;'>Profile picture updated successfully!</p>";
                }
            ?>
            
            <div style="margin: 20px 0;">
                <img src="img/<?php echo $_SESSION['profile_image']; ?>" class="user-avatar" style="width:120px; height:120px; border: 3px solid #1e3c72; object-fit: cover;">
            </div>
            
            <button type="button" class="view-btn" onclick="toggleModal('profileModal', 'block')">Change Profile Picture</button>

            <div style="text-align: left; background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 20px; margin-top: 10px;">
                <p style="font-size: 13px; color: #7f8c8d; margin-bottom: 5px;">Full Name:</p>
                <p style="font-weight: bold; font-size: 15px; color: #2c3e50; margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                    <?php echo $_SESSION['full_name']; ?>
                </p>
                
                <p style="font-size: 13px; color: #7f8c8d; margin-bottom: 5px;">Username:</p>
                <p style="font-weight: bold; font-size: 15px; color: #2c3e50; margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 5px;">
                    <?php echo isset($_SESSION['username']) ? $_SESSION['username'] : 'Not Available'; ?>
                </p>

                <p style="font-size: 13px; color: #7f8c8d; margin-bottom: 5px;">Designated Role:</p>
                <p style="font-weight: bold; font-size: 15px; color: #1e3c72;">
                    <?php echo $_SESSION['user_role']; ?>
                </p>
            </div>
        </div>

        <div class="widget">
            <h3>Account Security</h3>
            <?php 
                if(isset($_GET['status']) && $_GET['status'] == 'pass_success') {
                    echo "<p style='color:green; font-size:14px; margin-top:10px;'>Password changed successfully!</p>";
                }
                if($error) {
                    echo "<p style='color:red; font-size:14px; margin-top:10px;'>$error</p>";
                }
            ?>
            
            <form action="" method="POST" style="margin-top: 20px;">
                <div class="input-group" style="margin-bottom: 15px;">
                    <label style="display:block; font-size:13px; margin-bottom:5px;">Current Password</label>
                    <input type="password" name="current_pass" required style="width:100%; padding:8px; border:1px solid #ddd; border-radius:4px;">
                </div>
                <div class="input-group" style="margin-bottom: 15px;">
                    <label style="display:block; font-size:13px; margin-bottom:5px;">New Password</label>
                    <input type="password" name="new_pass" required style="width:100%; padding:8px; border:1px solid #ddd; border-radius:4px;">
                </div>
                <div class="input-group" style="margin-bottom: 15px;">
                    <label style="display:block; font-size:13px; margin-bottom:5px;">Confirm New Password</label>
                    <input type="password" name="confirm_pass" required style="width:100%; padding:8px; border:1px solid #ddd; border-radius:4px;">
                </div>
                <button type="submit" name="change_password" class="view-btn" style="background:#2c3e50;">Change Password</button>
            </form>
        </div>
    </div>

    <div id="profileModal" class="modal-overlay">
        <div class="modal-card">
            <span class="close-x" onclick="toggleModal('profileModal', 'none')">&times;</span>
            <h3>Update Profile Picture</h3>
            <form action="" method="POST" enctype="multipart/form-data" style="margin-top: 20px;">
                <div class="input-group" style="margin-bottom: 20px;">
                    <input type="file" name="profile_pic" required>
                </div>
                <button type="submit" name="update_profile" class="view-btn">Upload & Save</button>
            </form>
        </div>
    </div>
</main>

<script>
function toggleModal(id, state) {
    document.getElementById(id).style.display = state;
}

// Close if clicking outside the box
window.onclick = function(event) {
    let modal = document.getElementById('profileModal');
    if (event.target == modal) {
        modal.style.display = "none";
    }
}

// Auto-hide success messages after 5 seconds
setTimeout(function() {
    let messages = document.querySelectorAll('p[style*="color:green"]');
    messages.forEach(msg => msg.style.display = 'none');
}, 5000);

</script>

<?php include('includes/footer.php'); ?>