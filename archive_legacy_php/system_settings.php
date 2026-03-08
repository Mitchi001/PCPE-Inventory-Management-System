<?php
session_start();
include('includes/db_connect.php');

// Security
if (!isset($_SESSION['user_id'])) {
    header("Location: login.php");
    exit();
}

function getOrCreateStandardUsefulLifeId($conn, $lifeSpan) {
    $life = intval($lifeSpan);
    if ($life <= 0) {
        return "NULL";
    }

    $check = $conn->query("SELECT standard_useful_life_id FROM standard_useful_life WHERE life_span = $life LIMIT 1");
    if ($check && $check->num_rows > 0) {
        $row = $check->fetch_assoc();
        return (string) intval($row['standard_useful_life_id']);
    }

    $conn->query("INSERT INTO standard_useful_life (life_span) VALUES ($life)");
    return (string) intval($conn->insert_id);
}

// --- DELETE HANDLERS ---
if (isset($_POST['delete_item'])) {
    $table = $_POST['table'];
    $pk_column = $_POST['pk_column'];
    $id = intval($_POST['id']);
    
    try {
        if ($conn->query("DELETE FROM $table WHERE $pk_column = $id")) {
            echo "<script>alert('Deleted successfully!'); window.location.href='system_settings.php';</script>";
        } else {
            throw new Exception($conn->error);
        }
    } catch (Exception $e) {
        echo "<script>alert('Cannot delete this item because it is currently linked to another record.'); window.location.href='system_settings.php';</script>";
    }
}

// --- ADD & UPDATE HANDLERS ---

// 1. Department (With Head)
if (isset($_POST['save_dept'])) {
    $name = $conn->real_escape_string($_POST['department_name']);
    // Check if head is selected, else NULL
    $head_id = !empty($_POST['department_head']) ? "'" . intval($_POST['department_head']) . "'" : "NULL";
    
    if (!empty($_POST['department_id'])) {
        $id = intval($_POST['department_id']);
        $conn->query("UPDATE department SET department_name='$name', department_head=$head_id WHERE department_id=$id");
    } else {
        $conn->query("INSERT INTO department (department_name, department_head) VALUES ('$name', $head_id)");
    }
    echo "<script>window.location.href='system_settings.php';</script>";
}

// 2. Office (With Optional Department)
if (isset($_POST['save_office'])) {
    // Check if dept is selected, else NULL
    $dept_id = !empty($_POST['department_id']) ? "'" . intval($_POST['department_id']) . "'" : "NULL";
    // Check if head is selected, else NULL
    $head_id = !empty($_POST['head_of_office']) ? "'" . intval($_POST['head_of_office']) . "'" : "NULL";
    
    $name = $conn->real_escape_string($_POST['office_name']);
    
    if (!empty($_POST['office_id'])) {
        $id = intval($_POST['office_id']);
        $conn->query("UPDATE office SET department_id=$dept_id, head_of_office=$head_id, office_name='$name' WHERE office_id=$id");
    } else {
        $conn->query("INSERT INTO office (department_id, head_of_office, office_name) VALUES ($dept_id, $head_id, '$name')");
    }
    echo "<script>window.location.href='system_settings.php';</script>";
}

// 3. Category
if (isset($_POST['save_category'])) {
    $name = $conn->real_escape_string($_POST['category_name']);
    if (!empty($_POST['category_id'])) {
        $id = intval($_POST['category_id']);
        $conn->query("UPDATE category SET category_name='$name' WHERE category_id=$id");
    } else {
        $conn->query("INSERT INTO category (category_name) VALUES ('$name')");
    }
    echo "<script>window.location.href='system_settings.php';</script>";
}

// 4. Asset Classification
if (isset($_POST['save_class'])) {
    $cat_id = intval($_POST['category_id']);
    $name = $conn->real_escape_string($_POST['class_name']);
    $lifeId = getOrCreateStandardUsefulLifeId($conn, intval($_POST['useful_life']));

    if (!empty($_POST['class_id'])) {
        $id = intval($_POST['class_id']);
        $conn->query("UPDATE asset_classification SET category_id='$cat_id', classification_name='$name', standard_useful_life_id=$lifeId WHERE asset_classification_id=$id");
    } else {
        $conn->query("INSERT INTO asset_classification (category_id, classification_name, standard_useful_life_id) VALUES ('$cat_id', '$name', $lifeId)");
    }
    echo "<script>window.location.href='system_settings.php';</script>";
}

// 5. Supplier
if (isset($_POST['save_supplier'])) {
    $name = $conn->real_escape_string($_POST['supplier_name']);
    $address = $conn->real_escape_string($_POST['address']);
    $contact = $conn->real_escape_string($_POST['contact_number']);

    if (!empty($_POST['supplier_id'])) {
        $id = intval($_POST['supplier_id']);
        $conn->query("UPDATE supplier SET supplier_name='$name', address='$address', contact_number='$contact' WHERE supplier_id=$id");
    } else {
        $conn->query("INSERT INTO supplier (supplier_name, address, contact_number) VALUES ('$name', '$address', '$contact')");
    }
    echo "<script>window.location.href='system_settings.php';</script>";
}

include('includes/header.php');
include('includes/sidebar.php');
?>

<main class="main-content">
    <div class="page-header">
        <h2><i class="fas fa-cogs"></i> System Data Management</h2>
    </div>

    <div class="settings-grid">
        
        <div class="widget">
            <div class="widget-header">
                <h3>Departments</h3>
                <button class="btn-green btn-sm" onclick="openDeptModal()"><i class="fas fa-plus"></i> Add</button>
            </div>
            <div class="scroll-box">
                <table>
                    <thead>
                        <tr>
                            <th>Department Name</th>
                            <th>Head</th>
                            <th style="width: 100px;">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php 
                        // Join with User table to get Head's name
                        $dept_sql = "SELECT d.*, u.first_name, u.last_name 
                                     FROM department d 
                                     LEFT JOIN user u ON d.department_head = u.user_id 
                                     ORDER BY d.department_name ASC";
                        $res = $conn->query($dept_sql);
                        while($row = $res->fetch_assoc()): 
                        ?>
                        <tr>
                            <td><?php echo $row['department_name']; ?></td>
                            <td style="font-size: 12px; color: #555;">
                                <?php echo !empty($row['last_name']) ? $row['first_name'].' '.$row['last_name'] : '<span style="color:#ccc">--</span>'; ?>
                            </td>
                            <td class="action-cell">
                                <button class="btn-edit" onclick="openDeptModal(
                                    <?php echo $row['department_id']; ?>, 
                                    '<?php echo $row['department_name']; ?>',
                                    '<?php echo $row['department_head']; ?>'
                                )"><i class="fas fa-edit"></i></button>
                                
                                <form method="POST" onsubmit="return confirm('Delete this department?');">
                                    <input type="hidden" name="table" value="department">
                                    <input type="hidden" name="pk_column" value="department_id">
                                    <input type="hidden" name="id" value="<?php echo $row['department_id']; ?>">
                                    <button type="submit" name="delete_item" class="btn-delete"><i class="fas fa-trash"></i></button>
                                </form>
                            </td>
                        </tr>
                        <?php endwhile; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div class="widget">
    <div class="widget-header">
        <h3>Offices / Units</h3>
        <button class="btn-green btn-sm" onclick="openOfficeModal()"><i class="fas fa-plus"></i> Add</button>
    </div>
    <div class="scroll-box">
        <table>
            <thead>
                <tr>
                    <th>Office Name</th>
                    <th>Head</th> <th>Department</th>
                    <th style="width: 100px;">Action</th>
                </tr>
            </thead>
            <tbody>
                <?php 
                // JOIN with Department AND User table
                $off_sql = "SELECT o.*, d.department_name, u.first_name, u.last_name 
                            FROM office o 
                            LEFT JOIN department d ON o.department_id = d.department_id 
                            LEFT JOIN user u ON o.head_of_office = u.user_id 
                            ORDER BY o.office_name ASC";
                $res = $conn->query($off_sql);
                while($row = $res->fetch_assoc()): 
                ?>
                <tr>
                    <td><?php echo $row['office_name']; ?></td>
                    
                    <td style="font-size: 12px; color: #555;">
                        <?php echo !empty($row['last_name']) ? $row['first_name'].' '.$row['last_name'] : '<span style="color:#ccc">--</span>'; ?>
                    </td>

                    <td style="font-size: 12px; color: #2980b9; font-weight: bold;">
                        <?php echo !empty($row['department_name']) ? $row['department_name'] : 'Independent'; ?>
                    </td>
                    
                    <td class="action-cell">
                        <button class="btn-edit" onclick="openOfficeModal(
                            <?php echo $row['office_id']; ?>, 
                            '<?php echo $row['department_id']; ?>',
                            '<?php echo $row['head_of_office']; ?>', 
                            '<?php echo $row['office_name']; ?>'
                        )"><i class="fas fa-edit"></i></button>
                        
                        <form method="POST" onsubmit="return confirm('Delete this office?');">
                            <input type="hidden" name="table" value="office">
                            <input type="hidden" name="pk_column" value="office_id">
                            <input type="hidden" name="id" value="<?php echo $row['office_id']; ?>">
                            <button type="submit" name="delete_item" class="btn-delete"><i class="fas fa-trash"></i></button>
                        </form>
                    </td>
                </tr>
                <?php endwhile; ?>
            </tbody>
        </table>
    </div>
</div>

        <div class="widget">
            <div class="widget-header">
                <h3>Asset Categories</h3>
                <button class="btn-green btn-sm" onclick="openCategoryModal()"><i class="fas fa-plus"></i> Add</button>
            </div>
            <div class="scroll-box">
                <table>
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th style="width: 100px;">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php 
                        $res = $conn->query("SELECT * FROM category ORDER BY category_name ASC");
                        while($row = $res->fetch_assoc()): 
                        ?>
                        <tr>
                            <td><?php echo $row['category_name']; ?></td>
                            <td class="action-cell">
                                <button class="btn-edit" onclick="openCategoryModal(<?php echo $row['category_id']; ?>, '<?php echo $row['category_name']; ?>')"><i class="fas fa-edit"></i></button>
                                <form method="POST" onsubmit="return confirm('Delete this category?');">
                                    <input type="hidden" name="table" value="category">
                                    <input type="hidden" name="pk_column" value="category_id">
                                    <input type="hidden" name="id" value="<?php echo $row['category_id']; ?>">
                                    <button type="submit" name="delete_item" class="btn-delete"><i class="fas fa-trash"></i></button>
                                </form>
                            </td>
                        </tr>
                        <?php endwhile; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div class="widget">
            <div class="widget-header">
                <h3>Asset Classifications</h3>
                <button class="btn-green btn-sm" onclick="openClassModal()"><i class="fas fa-plus"></i> Add New</button>
            </div>
            <div class="scroll-box">
                <table>
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Life</th>
                            <th style="width: 100px;">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php 
                        $class_sql = "SELECT ac.*, c.category_name, sul.life_span AS standard_useful_life
                                      FROM asset_classification ac 
                                      JOIN category c ON ac.category_id = c.category_id 
                                      LEFT JOIN standard_useful_life sul ON ac.standard_useful_life_id = sul.standard_useful_life_id
                                      ORDER BY ac.classification_name ASC";
                        $res = $conn->query($class_sql);
                        while($row = $res->fetch_assoc()): 
                        ?>
                        <tr>
                            <td>
                                <b><?php echo $row['classification_name']; ?></b><br>
                                <small style="color: #777;"><?php echo $row['category_name']; ?></small>
                            </td>
                            <td><?php echo $row['standard_useful_life']; ?></td>
                            <td class="action-cell">
                                <button class="btn-edit" onclick="openClassModal(
                                    <?php echo $row['asset_classification_id']; ?>, 
                                    '<?php echo $row['category_id']; ?>',
                                    '',
                                    '<?php echo $row['classification_name']; ?>',
                                    '<?php echo $row['standard_useful_life']; ?>'
                                )"><i class="fas fa-edit"></i></button>
                                <form method="POST" onsubmit="return confirm('Delete?');">
                                    <input type="hidden" name="table" value="asset_classification">
                                    <input type="hidden" name="pk_column" value="asset_classification_id">
                                    <input type="hidden" name="id" value="<?php echo $row['asset_classification_id']; ?>">
                                    <button type="submit" name="delete_item" class="btn-delete"><i class="fas fa-trash"></i></button>
                                </form>
                            </td>
                        </tr>
                        <?php endwhile; ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div class="widget" style="grid-column: span 2;">
            <div class="widget-header">
                <h3>Registered Suppliers</h3>
                <button class="btn-green btn-sm" onclick="openSupplierModal()"><i class="fas fa-plus"></i> Add New</button>
            </div>
            <div class="scroll-box" style="max-height: 250px;">
                <table>
                    <thead>
                        <tr>
                            <th>Supplier Name</th>
                            <th>Address</th>
                            <th>Contact</th>
                            <th style="width: 100px;">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php 
                        $res = $conn->query("SELECT * FROM supplier ORDER BY supplier_id DESC");
                        while($row = $res->fetch_assoc()): 
                        ?>
                        <tr>
                            <td><?php echo $row['supplier_name']; ?></td>
                            <td><?php echo $row['address']; ?></td>
                            <td><?php echo $row['contact_number']; ?></td>
                            <td class="action-cell">
                                <button class="btn-edit" onclick="openSupplierModal(
                                    <?php echo $row['supplier_id']; ?>, 
                                    '<?php echo $row['supplier_name']; ?>',
                                    '<?php echo $row['address']; ?>',
                                    '<?php echo $row['contact_number']; ?>'
                                )"><i class="fas fa-edit"></i></button>
                                <form method="POST" onsubmit="return confirm('Delete?');">
                                    <input type="hidden" name="table" value="supplier">
                                    <input type="hidden" name="pk_column" value="supplier_id">
                                    <input type="hidden" name="id" value="<?php echo $row['supplier_id']; ?>">
                                    <button type="submit" name="delete_item" class="btn-delete"><i class="fas fa-trash"></i></button>
                                </form>
                            </td>
                        </tr>
                        <?php endwhile; ?>
                    </tbody>
                </table>
            </div>
        </div>

    </div>
</main>

<div id="deptModal" class="modal">
    <div class="modal-content">
        <div class="modal-header">
            <h3 id="deptModalTitle">Add Department</h3>
            <span class="close" onclick="closeModal('deptModal')">&times;</span>
        </div>
        <form method="POST">
            <div class="modal-body">
                <input type="hidden" name="department_id" id="dept_id">
                
                <label>Department Name</label>
                <input type="text" name="department_name" id="dept_name" required class="form-control" placeholder="e.g. College of Sciences">
                
                <label>Department Head (Optional)</label>
                <select name="department_head" id="dept_head" class="form-control">
                    <option value="">-- Select Head --</option>
                    <?php 
                    $u_res = $conn->query("SELECT user_id, first_name, last_name FROM user ORDER BY last_name ASC");
                    while($u = $u_res->fetch_assoc()): 
                    ?>
                        <option value="<?php echo $u['user_id']; ?>"><?php echo $u['last_name'] . ', ' . $u['first_name']; ?></option>
                    <?php endwhile; ?>
                </select>
            </div>
            <div class="modal-footer">
                <button type="submit" name="save_dept" class="btn-green">Save</button>
            </div>
        </form>
    </div>
</div>

<div id="officeModal" class="modal">
    <div class="modal-content">
        <div class="modal-header">
            <h3 id="offModalTitle">Add Office</h3>
            <span class="close" onclick="closeModal('officeModal')">&times;</span>
        </div>
        <form method="POST">
            <div class="modal-body">
                <input type="hidden" name="office_id" id="off_id">
                
                <label>Office Name <span style="color:red">*</span></label>
                <input type="text" name="office_name" id="off_name" required class="form-control" placeholder="e.g. Registrar's Office">

                <label>Head of Office</label>
                <select name="head_of_office" id="off_head" class="form-control">
                    <option value="">-- Select Head --</option>
                    <?php 
                    // Reuse the user query from previous sections
                    $u_res = $conn->query("SELECT user_id, first_name, last_name FROM user ORDER BY last_name ASC");
                    while($u = $u_res->fetch_assoc()): 
                    ?>
                        <option value="<?php echo $u['user_id']; ?>"><?php echo $u['last_name'] . ', ' . $u['first_name']; ?></option>
                    <?php endwhile; ?>
                </select>
                
                <label>Department (Optional)</label>
                <select name="department_id" id="off_dept_id" class="form-control">
                    <option value="">-- Independent Office --</option>
                    <?php 
                    $d_res = $conn->query("SELECT * FROM department ORDER BY department_name ASC");
                    while($d = $d_res->fetch_assoc()): 
                    ?>
                        <option value="<?php echo $d['department_id']; ?>"><?php echo $d['department_name']; ?></option>
                    <?php endwhile; ?>
                </select>
            </div>
            <div class="modal-footer">
                <button type="submit" name="save_office" class="btn-green">Save</button>
            </div>
        </form>
    </div>
</div>

<div id="categoryModal" class="modal">
    <div class="modal-content">
        <div class="modal-header">
            <h3 id="catModalTitle">Add Category</h3>
            <span class="close" onclick="closeModal('categoryModal')">&times;</span>
        </div>
        <form method="POST">
            <div class="modal-body">
                <input type="hidden" name="category_id" id="cat_id">
                <label>Category Name</label>
                <input type="text" name="category_name" id="cat_name" required class="form-control">
            </div>
            <div class="modal-footer">
                <button type="submit" name="save_category" class="btn-green">Save</button>
            </div>
        </form>
    </div>
</div>

<div id="classModal" class="modal">
    <div class="modal-content">
        <div class="modal-header">
            <h3 id="classModalTitle">Add Classification</h3>
            <span class="close" onclick="closeModal('classModal')">&times;</span>
        </div>
        <form method="POST">
            <div class="modal-body">
                <input type="hidden" name="class_id" id="class_id">
                
                <label>Category</label>
                <select name="category_id" id="class_cat_id" required class="form-control">
                    <option value="">-- Select Category --</option>
                    <?php 
                    $c_res = $conn->query("SELECT * FROM category ORDER BY category_name ASC");
                    while($c = $c_res->fetch_assoc()): 
                    ?>
                        <option value="<?php echo $c['category_id']; ?>"><?php echo $c['category_name']; ?></option>
                    <?php endwhile; ?>
                </select>

                <label>Code</label>
                <input type="text" name="class_code" id="class_code" required class="form-control">
                
                <label>Name</label>
                <input type="text" name="class_name" id="class_name" required class="form-control">
                
                <label>Useful Life (Years)</label>
                <input type="number" name="useful_life" id="class_life" required class="form-control">
            </div>
            <div class="modal-footer">
                <button type="submit" name="save_class" class="btn-green">Save</button>
            </div>
        </form>
    </div>
</div>

<div id="supplierModal" class="modal">
    <div class="modal-content">
        <div class="modal-header">
            <h3 id="suppModalTitle">Add Supplier</h3>
            <span class="close" onclick="closeModal('supplierModal')">&times;</span>
        </div>
        <form method="POST">
            <div class="modal-body">
                <input type="hidden" name="supplier_id" id="supp_id">
                <label>Supplier Name</label>
                <input type="text" name="supplier_name" id="supp_name" required class="form-control">
                <label>Address</label>
                <input type="text" name="address" id="supp_address" class="form-control">
                <label>Contact Number</label>
                <input type="text" name="contact_number" id="supp_contact" class="form-control">
            </div>
            <div class="modal-footer">
                <button type="submit" name="save_supplier" class="btn-green">Save</button>
            </div>
        </form>
    </div>
</div>

<script>
// Generic Close Modal
function closeModal(id) {
    document.getElementById(id).style.display = 'none';
}

// 1. Department Scripts
function openDeptModal(id = '', name = '', headId = '') {
    document.getElementById('deptModal').style.display = 'block';
    document.getElementById('dept_id').value = id;
    document.getElementById('dept_name').value = name;
    document.getElementById('dept_head').value = headId;
    document.getElementById('deptModalTitle').innerText = id ? 'Edit Department' : 'Add Department';
}

// 2. Office Scripts
function openOfficeModal(id = '', deptId = '', headId = '', name = '') {
    document.getElementById('officeModal').style.display = 'block';
    document.getElementById('off_id').value = id;
    document.getElementById('off_dept_id').value = deptId;
    document.getElementById('off_head').value = headId; // Set the Head ID
    document.getElementById('off_name').value = name;
    document.getElementById('offModalTitle').innerText = id ? 'Edit Office' : 'Add Office';
}

// 3. Category Scripts
function openCategoryModal(id = '', name = '') {
    document.getElementById('categoryModal').style.display = 'block';
    document.getElementById('cat_id').value = id;
    document.getElementById('cat_name').value = name;
    document.getElementById('catModalTitle').innerText = id ? 'Edit Category' : 'Add Category';
}

// 4. Classification Scripts
function openClassModal(id = '', catId = '', code = '', name = '', life = '') {
    document.getElementById('classModal').style.display = 'block';
    document.getElementById('class_id').value = id;
    document.getElementById('class_cat_id').value = catId;
    document.getElementById('class_code').value = code;
    document.getElementById('class_name').value = name;
    document.getElementById('class_life').value = life;
    document.getElementById('classModalTitle').innerText = id ? 'Edit Classification' : 'Add Classification';
}

// 5. Supplier Scripts
function openSupplierModal(id = '', name = '', address = '', contact = '') {
    document.getElementById('supplierModal').style.display = 'block';
    document.getElementById('supp_id').value = id;
    document.getElementById('supp_name').value = name;
    document.getElementById('supp_address').value = address;
    document.getElementById('supp_contact').value = contact;
    document.getElementById('suppModalTitle').innerText = id ? 'Edit Supplier' : 'Add Supplier';
}

// Close modal if clicked outside
window.onclick = function(event) {
    if (event.target.classList.contains('modal')) {
        event.target.style.display = "none";
    }
}
</script>

<?php include('includes/footer.php'); ?>
