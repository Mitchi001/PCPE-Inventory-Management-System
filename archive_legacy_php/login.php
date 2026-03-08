<?php
session_start();
include('includes/db_connect.php');

if (isset($_POST['login'])) {
    $username = $conn->real_escape_string($_POST['username']);
    $password = $_POST['password']; 

    // Join with user_type to get the role name immediately
    $sql = "SELECT u.*, ut.role 
            FROM user u 
            JOIN user_type ut ON u.user_type_id = ut.user_type_id 
            WHERE u.username = '$username' AND u.password = '$password'";
    
    $result = $conn->query($sql);

    // successful login block
if ($result && $result->num_rows > 0) {
    $user = $result->fetch_assoc();
    
    $_SESSION['user_id'] = $user['user_id'];
    $_SESSION['username'] = $user['username']; // <--- ADD THIS LINE
    $_SESSION['full_name'] = $user['first_name'] . " " . $user['last_name'];
    $_SESSION['user_role'] = $user['role'];
    $_SESSION['user_type_id'] = $user['user_type_id'];
    $_SESSION['profile_image'] = !empty($user['profile_image']) ? $user['profile_image'] : 'default_profile.png';

    header("Location: index.php");
    exit();
    } else {
        $error = "Invalid Username or Password!";
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Login - BISU PCPE System</title>
    <link rel="stylesheet" href="CSS/style.css">
    <style>
        body { 
            display: flex; justify-content: center; align-items: center; 
            height: 100vh; background: linear-gradient(135deg, #2c1b66, #4b3291); 
        }
        .login-card { 
            background: white; padding: 40px; border-radius: 12px; 
            box-shadow: 0 15px 35px rgba(0,0,0,0.3); width: 400px; text-align: center; 
        }
        .login-card img { width: 100px; margin-bottom: 20px; }
        .login-card h2 { color: #3a257f; margin-bottom: 5px; font-size: 22px; }
        .login-card p { color: #7f8c8d; margin-bottom: 25px; font-size: 14px; }
        .input-group { margin-bottom: 15px; text-align: left; }
        .input-group label { display: block; margin-bottom: 5px; color: #2c3e50; font-weight: 600; }
        .input-group input { 
            width: 100%; padding: 12px; border: 1px solid #ddd; 
            border-radius: 6px; outline: none; transition: 0.3s; 
        }
        .input-group input:focus { border-color: #4b3291; box-shadow: 0 0 5px rgba(75,50,145,0.3); }
        .login-btn { 
            width: 100%; padding: 12px; background: #3a257f; color: white; 
            border: none; border-radius: 6px; font-size: 16px; font-weight: bold; 
            cursor: pointer; transition: 0.3s; 
        }
        .login-btn:hover { background: #4b3291; }
        .error-msg { color: #e74c3c; margin-bottom: 15px; font-size: 14px; }
    </style>
</head>
<body>
    <div class="login-card">
        <img src="img/bisu_logo.png" alt="BISU Logo">
        <h2>Welcome Back</h2>
        <p>Sign in to manage campus inventory</p>

        <?php if(isset($error)): ?>
            <div class="error-msg"><?php echo $error; ?></div>
        <?php endif; ?>

        <form method="POST" action="">
            <div class="input-group">
                <label>Username</label>
                <input type="text" name="username" required placeholder="Enter your username">
            </div>
            <div class="input-group">
                <label>Password</label>
                <input type="password" name="password" required placeholder="Enter your password">
            </div>
            <button type="submit" name="login" class="login-btn">SIGN IN</button>
        </form>
    </div>
</body>
</html>
