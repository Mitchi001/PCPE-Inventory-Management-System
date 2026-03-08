<?php
session_start();
include('includes/db_connect.php');

if (!isset($_SESSION['user_id'])) {
    header("Location: login.php");
    exit();
}

// 1. Get Asset ID & Existing Data
if (isset($_GET['id'])) {
    $id = intval($_GET['id']);
    
    // FIX: Added JOIN to asset_classification to get category_id
    $qry = $conn->query("SELECT a.*, ac.category_id 
                         FROM asset a 
                         LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id 
                         WHERE a.asset_id = $id");
                         
    if($qry->num_rows > 0){
        $meta = $qry->fetch_assoc();
    } else {
        echo "<script>alert('Asset not found.'); window.location.href='manage_assets.php';</script>";
        exit();
    }
}

// 2. Fetch Dropdowns
$cat_result = $conn->query("SELECT * FROM category ORDER BY category_name ASC");
$supp_result = $conn->query("SELECT * FROM supplier ORDER BY supplier_name ASC");

// 3. Handle Update Submission
if (isset($_POST['update_asset'])) {
    $property_number = $conn->real_escape_string($_POST['property_number']);
    $asset_name = $conn->real_escape_string($_POST['asset_name']);
    $description = $conn->real_escape_string($_POST['description']);
    $date_acquired = $_POST['date_acquired'];
    $asset_value = $_POST['asset_value'];
    
    $classification_id = $_POST['classification_id'];
    $supplier_id = !empty($_POST['supplier_id']) ? $_POST['supplier_id'] : 'NULL';

    $sql = "UPDATE asset SET 
            property_number = '$property_number',
            asset_name = '$asset_name',
            description = '$description',
            date_acquired = '$date_acquired',
            asset_value = '$asset_value',
            asset_classification_id = '$classification_id',
            supplier_id = $supplier_id
            WHERE asset_id = $id";

    if ($conn->query($sql) === TRUE) {
        echo "<script>alert('Asset updated successfully!'); window.location.href='manage_assets.php';</script>";
    } else {
        echo "<script>alert('Error: " . $conn->error . "');</script>";
    }
}

include('includes/header.php');
include('includes/sidebar.php');
?>

<main class="main-content">
    <div class="inventory-container">
        <div class="page-header">
            <h2><i class="fas fa-edit"></i> Edit Asset Details</h2>
            <a href="manage_assets.php" class="btn-gray">Cancel</a>
        </div>

        <form method="POST" action="" class="add-asset-form">
            <div class="form-grid">
                <div class="form-section">
                    <h3>Identification</h3>
                    <div class="input-group">
                        <label>Property Number</label>
                        <input type="text" name="property_number" required value="<?php echo $meta['property_number']; ?>">
                    </div>
                    <div class="input-group">
                        <label>Asset Name</label>
                        <input type="text" name="asset_name" required value="<?php echo $meta['asset_name']; ?>">
                    </div>
                    <div class="input-group">
                        <label>Description</label>
                        <textarea name="description" rows="3"><?php echo $meta['description']; ?></textarea>
                    </div>
                </div>

                <div class="form-section">
                    <h3>Classification</h3>
                    <div class="input-group">
                        <label>Category</label>
                        <select name="category_id" id="category_select" required>
                            <option value="">-- Select Category --</option>
                            <?php while($row = $cat_result->fetch_assoc()): ?>
                                <option value="<?php echo $row['category_id']; ?>" 
                                    <?php echo (isset($meta['category_id']) && $meta['category_id'] == $row['category_id']) ? 'selected' : ''; ?>>
                                    <?php echo $row['category_name']; ?>
                                </option>
                            <?php endwhile; ?>
                        </select>
                    </div>

                    <div class="input-group">
                        <label>Asset Classification</label>
                        <select name="classification_id" id="classification_select" required>
                            <?php 
                                if(isset($meta['category_id'])) {
                                    $curr_cat = $meta['category_id'];
                                    $class_qry = $conn->query("SELECT * FROM asset_classification WHERE category_id = '$curr_cat'");
                                    while($c = $class_qry->fetch_assoc()):
                                ?>
                                    <option value="<?php echo $c['asset_classification_id']; ?>"
                                        <?php echo ($meta['asset_classification_id'] == $c['asset_classification_id']) ? 'selected' : ''; ?>>
                                        <?php echo $c['classification_name']; ?>
                                    </option>
                                <?php endwhile;
                                } else { echo '<option value="">-- Select Category First --</option>'; }
                                ?>
                        </select>
                    </div>
                </div>

                <div class="form-section">
                    <h3>Acquisition Details</h3>
                    <div class="input-group">
                        <label>Date Acquired</label>
                        <input type="date" name="date_acquired" required value="<?php echo $meta['date_acquired']; ?>">
                    </div>
                    <div class="input-group">
                        <label>Asset Value (PHP)</label>
                        <input type="number" step="0.01" name="asset_value" required value="<?php echo $meta['asset_value']; ?>">
                    </div>
                    <div class="input-group">
                        <label>Supplier</label>
                        <select name="supplier_id">
                            <option value="">-- Select Supplier --</option>
                            <?php while($row = $supp_result->fetch_assoc()): ?>
                                <option value="<?php echo $row['supplier_id']; ?>"
                                    <?php echo ($meta['supplier_id'] == $row['supplier_id']) ? 'selected' : ''; ?>>
                                    <?php echo $row['supplier_name']; ?>
                                </option>
                            <?php endwhile; ?>
                        </select>
                    </div>
                </div>
            </div>
            <div class="form-actions">
                <button type="submit" name="update_asset" class="btn-green large-btn">Update Asset</button>
            </div>
        </form>
    </div>
</main>
<script>
document.addEventListener("DOMContentLoaded", function() {
    const categorySelect = document.getElementById('category_select');
    const classSelect = document.getElementById('classification_select');
    categorySelect.addEventListener('change', function() {
        const categoryId = this.value;
        classSelect.innerHTML = '<option value="">Loading...</option>';
        if (categoryId) {
            const formData = new FormData();
            formData.append('category_id', categoryId);
            fetch('get_classifications.php', { method: 'POST', body: formData })
            .then(response => response.text())
            .then(data => { classSelect.innerHTML = data; });
        }
    });
});
</script>
<?php include('includes/footer.php'); ?>


