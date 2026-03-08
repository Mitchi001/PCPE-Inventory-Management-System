<?php
session_start();
include('includes/db_connect.php');

// 1. Security Check
if (!isset($_SESSION['user_id'])) {
    header("Location: login.php");
    exit();
}

// 2. Fetch Dropdown Data
$cat_result = $conn->query("SELECT * FROM category ORDER BY category_name ASC");
// Removed Office query since we don't need it here anymore
$supp_result = $conn->query("SELECT * FROM supplier ORDER BY supplier_name ASC");

// 3. Handle Form Submission
if (isset($_POST['save_asset'])) {
    // Sanitize Inputs
    $property_number = $conn->real_escape_string($_POST['property_number']);
    $asset_name = $conn->real_escape_string($_POST['asset_name']);
    $description = $conn->real_escape_string($_POST['description']);
    $date_acquired = $_POST['date_acquired'];
    $asset_value = $_POST['asset_value'];
    
    // Foreign Keys
    $classification_id = $_POST['classification_id'];
    $supplier_id = !empty($_POST['supplier_id']) ? $_POST['supplier_id'] : 'NULL';
    
    // Defaults for New Items
    $condition_id = 1; // "New"
    $status_id = 1;    // "In Stock"

    // Generate QR Code String
    $qr_code_string = $property_number;

    // Insert Query (Removed office_id)
    $sql = "INSERT INTO asset (
        property_number, asset_name, description, date_acquired, asset_value, 
        qr_code_string, asset_classification_id, 
        supplier_id, condition_rate_id, status_id
    ) VALUES (
        '$property_number', '$asset_name', '$description', '$date_acquired', '$asset_value',
        '$qr_code_string', '$classification_id',
        $supplier_id, '$condition_id', '$status_id'
    )";

    if ($conn->query($sql) === TRUE) {
        // Log to Audit Trail
        $user_id = $_SESSION['user_id'];
        $conn->query("INSERT INTO audit_trail (action, user_id) VALUES ('Added new asset: $property_number', '$user_id')");
        
        echo "<script>alert('Asset successfully added!'); window.location.href='manage_assets.php';</script>";
    } else {
        $error = "Error: " . $conn->error;
    }
}

include('includes/header.php');
include('includes/sidebar.php');
?>

<main class="main-content">
    <div class="inventory-container">
        
        <div class="page-header">
            <h2><i class="fas fa-plus-circle"></i> Add New Asset</h2>
            <a href="manage_assets.php" class="btn-gray">Back to List</a>
        </div>`

        <?php if(isset($error)): ?>
            <div style="background: #f8d7da; color: #721c24; padding: 10px; border-radius: 5px; margin-bottom: 20px;">
                <?php echo $error; ?>
            </div>
        <?php endif; ?>

        <form method="POST" action="" class="add-asset-form">
            <div class="form-grid">
                
                <div class="form-section">
                    <h3>Identification</h3>
                    
                    <div class="input-group">
                        <label>Property Number <span style="color:red">*</span></label>
                        <input type="text" name="property_number" required placeholder="e.g. BISU-2026-001">
                    </div>

                    <div class="input-group">
                        <label>Asset Name <span style="color:red">*</span></label>
                        <input type="text" name="asset_name" required placeholder="e.g. Lenovo Thinkpad E14">
                    </div>

                    <div class="input-group">
                        <label>Description</label>
                        <textarea name="description" rows="3" placeholder="Serial No, Color, Specs..."></textarea>
                    </div>
                </div>

                <div class="form-section">
                    <h3>Classification</h3>

                    <div class="input-group">
                        <label>Category <span style="color:red">*</span></label>
                        <select name="category_id" required>
                            <option value="">-- Select Category --</option>
                            <?php while($row = $cat_result->fetch_assoc()): ?>
                                <option value="<?php echo $row['category_id']; ?>"><?php echo $row['category_name']; ?></option>
                            <?php endwhile; ?>
                        </select>
                    </div>

                    <div class="input-group">
                        <label>Asset Classification (COA) <span style="color:red">*</span></label>
                        <select name="classification_id" id="classification_select" required disabled style="background-color: #e9ecef;">
                            <option value="">-- Select Category First --</option>
                        </select>
                        <small style="color: #666; font-size: 11px;">* Auto-populated based on Category selection</small>
                    </div>
                </div>

                <div class="form-section">
                    <h3>Acquisition Details</h3>

                    <div class="input-group">
                        <label>Date Acquired <span style="color:red">*</span></label>
                        <input type="date" name="date_acquired" required>
                    </div>

                    <div class="input-group">
                        <label>Asset Value (PHP) <span style="color:red">*</span></label>
                        <input type="number" step="0.01" name="asset_value" required placeholder="0.00">
                    </div>

                    <div class="input-group">
                        <label>Supplier</label>
                        <select name="supplier_id">
                            <option value="">-- Select Supplier --</option>
                            <?php while($row = $supp_result->fetch_assoc()): ?>
                                <option value="<?php echo $row['supplier_id']; ?>"><?php echo $row['supplier_name']; ?></option>
                            <?php endwhile; ?>
                        </select>
                    </div>
                </div>

            </div>

            <div class="form-actions">
                <button type="submit" name="save_asset" class="btn-green large-btn">
                    <i class="fas fa-save"></i> Save Asset
                </button>
            </div>
        </form>

    </div>
</main>

<script>
document.addEventListener("DOMContentLoaded", function() {
    const categorySelect = document.querySelector('select[name="category_id"]');
    const classSelect = document.getElementById('classification_select');

    categorySelect.addEventListener('change', function() {
        const categoryId = this.value;
        classSelect.innerHTML = '<option value="">Loading...</option>';
        
        if (categoryId) {
            classSelect.disabled = false;
            classSelect.style.backgroundColor = "white";

            const formData = new FormData();
            formData.append('category_id', categoryId);

            fetch('get_classifications.php', {
                method: 'POST',
                body: formData
            })
            .then(response => response.text())
            .then(data => {
                classSelect.innerHTML = data;
            })
            .catch(error => console.error('Error:', error));
        } else {
            classSelect.disabled = true;
            classSelect.style.backgroundColor = "#e9ecef";
            classSelect.innerHTML = '<option value="">-- Select Category First --</option>';
        }
    });
});
</script>

<?php include('includes/footer.php'); ?>


