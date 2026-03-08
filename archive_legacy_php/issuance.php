<?php
session_start();
include('includes/db_connect.php');

if (!isset($_SESSION['user_id'])) {
    header("Location: login.php");
    exit();
}

function resolveLegacyAccountabilityDocumentId($conn, $referenceType, $referenceNumber, $issuedToUserId, $issuedByUserId, $remarks) {
    $safeType = $conn->real_escape_string($referenceType);
    $safeRef = $conn->real_escape_string($referenceNumber);
    $safeRemarks = $conn->real_escape_string($remarks);
    $issuedBySql = $issuedByUserId > 0 ? (string)$issuedByUserId : "NULL";
    $remarksSql = $safeRemarks !== '' ? ("'" . $safeRemarks . "'") : "NULL";

    $findSql = "SELECT accountability_document_id
                FROM accountability_document
                WHERE reference_type = '$safeType'
                  AND accountability_reference_number = '$safeRef'
                LIMIT 1";
    $res = $conn->query($findSql);
    if ($res && $res->num_rows > 0) {
        return intval($res->fetch_assoc()['accountability_document_id']);
    }

    $insertSql = "INSERT INTO accountability_document (
                    reference_type,
                    accountability_reference_number,
                    issued_to_user_id,
                    issued_by_user_id,
                    date_issued,
                    remarks
                  ) VALUES (
                    '$safeType',
                    '$safeRef',
                    $issuedToUserId,
                    $issuedBySql,
                    NOW(),
                    $remarksSql
                  )";
    if ($conn->query($insertSql)) {
        return intval($conn->insert_id);
    }
    return 0;
}

// --- HANDLERS (Issue, Return, Transfer) ---
if (isset($_POST['issue_btn'])) {
    $asset_id = $_POST['asset_id'];
    $user_id = $_POST['user_id'];
    $remarks = $conn->real_escape_string($_POST['remarks']);
    $issued_by = intval($_SESSION['user_id'] ?? 0);
    $reference_type = 'PAR';
    $reference_number = '';

    $asset_value_result = $conn->query("SELECT asset_value FROM asset WHERE asset_id = '$asset_id' LIMIT 1");
    if ($asset_value_result && $asset_value_result->num_rows > 0) {
        $asset_row = $asset_value_result->fetch_assoc();
        if ($asset_row['asset_value'] !== null && floatval($asset_row['asset_value']) < 50000) {
            $reference_type = 'ICS';
        }
    }
    $reference_number = 'AUTO-' . $reference_type . '-' . date('YmdHis') . '-' . intval($asset_id);
    $doc_id = resolveLegacyAccountabilityDocumentId($conn, $reference_type, $reference_number, intval($user_id), $issued_by, $remarks);
    
    $conn->query("INSERT INTO issuance (accountability_document_id, asset_id, date_issued, remarks, transaction_type_id, status_id) 
                  VALUES ('$doc_id', '$asset_id', NOW(), '$remarks', 1, 2)");
    $conn->query("UPDATE asset SET status_id = 2 WHERE asset_id = '$asset_id'");
    
    echo "<script>alert('Asset Issued Successfully!'); window.location.href='issuance.php?tab=AvailableTab';</script>";
}

if (isset($_POST['return_btn'])) {
    $asset_id = $_POST['asset_id'];
    $remarks = $conn->real_escape_string($_POST['remarks']);
    
    $conn->query("UPDATE issuance SET date_returned = NOW(), status_id = 3, transaction_type_id = 2, remarks = CONCAT(COALESCE(remarks,''), CASE WHEN COALESCE(remarks,'') = '' THEN '' ELSE ' | ' END, 'Return Note: $remarks') 
                  WHERE asset_id = '$asset_id' AND status_id = 2");
    $conn->query("UPDATE asset SET status_id = 1 WHERE asset_id = '$asset_id'");
    
    echo "<script>alert('Asset Returned Successfully!'); window.location.href='issuance.php?tab=IssuedTab';</script>";
}

if (isset($_POST['transfer_btn'])) {
    $asset_id = $_POST['asset_id'];
    $curr_user = $_POST['current_user_id'];
    $new_user = $_POST['new_user_id'];
    $remarks = $_POST['remarks'];
    $issued_by = intval($_SESSION['user_id'] ?? 0);

    $ref_result = $conn->query("SELECT ad.reference_type
                                FROM issuance i
                                JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                                WHERE i.asset_id = '$asset_id' AND i.status_id = 2
                                ORDER BY i.date_issued DESC
                                LIMIT 1");
    $ref_type = 'PAR';
    if ($ref_result && $ref_result->num_rows > 0) {
        $ref_row = $ref_result->fetch_assoc();
        $ref_type = ($ref_row['reference_type'] === 'ICS') ? 'ICS' : 'PAR';
    }
    $new_ref = 'AUTO-' . $ref_type . '-TR-' . date('YmdHis') . '-' . intval($asset_id);
    $new_doc_id = resolveLegacyAccountabilityDocumentId($conn, $ref_type, $new_ref, intval($new_user), $issued_by, $remarks);

    $conn->query("INSERT INTO asset_transfer_logs (asset_id, transfer_from, transfer_to, remarks, transfer_date) 
                  VALUES ('$asset_id', '$curr_user', '$new_user', '$remarks', NOW())");
    $conn->query("UPDATE issuance SET accountability_document_id = '$new_doc_id', transaction_type_id = 4 WHERE asset_id = '$asset_id' AND status_id = 2");

    echo "<script>alert('Asset Transferred Successfully!'); window.location.href='issuance.php?tab=IssuedTab';</script>";
}

// --- FILTER LOGIC ---
$active_tab = isset($_GET['tab']) ? $_GET['tab'] : 'IssuedTab';
$search = isset($_GET['search']) ? $conn->real_escape_string($_GET['search']) : '';
$category_filter = isset($_GET['category']) ? intval($_GET['category']) : '';

// Prepare SQL WHERE clauses
$where_issued = "WHERE a.status_id = 2";
if (!empty($search)) {
    $where_issued .= " AND (a.property_number LIKE '%$search%' OR a.asset_name LIKE '%$search%' OR u.first_name LIKE '%$search%' OR u.last_name LIKE '%$search%')";
}

$where_avail = "WHERE a.status_id = 1";
if (!empty($search)) {
    $where_avail .= " AND (a.property_number LIKE '%$search%' OR a.asset_name LIKE '%$search%')";
}
if (!empty($category_filter)) {
    $where_avail .= " AND c.category_id = $category_filter";
}

$cat_result = $conn->query("SELECT * FROM category ORDER BY category_name ASC");

include('includes/header.php');
include('includes/sidebar.php');
?>

<main class="main-content">
    <div class="page-header">
        <h2><i class="fas fa-exchange-alt"></i> Issuance</h2>
    </div>

    <div class="toolbar-container" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 1px solid #ddd;">
        
        <div class="tabs" style="border-bottom: none; margin-bottom: 0;">
            <button class="tab-link <?php echo ($active_tab == 'IssuedTab') ? 'active' : ''; ?>" onclick="openTab(event, 'IssuedTab')">
                <i class="fas fa-user-check"></i> Currently Issued
            </button>
            <button class="tab-link <?php echo ($active_tab == 'AvailableTab') ? 'active' : ''; ?>" onclick="openTab(event, 'AvailableTab')">
                <i class="fas fa-box-open"></i> Available for Issue
            </button>
        </div>

        <form method="GET" action="issuance.php" id="filterForm" style="margin-bottom: 5px;">
            <input type="hidden" name="tab" id="activeTabInput" value="<?php echo $active_tab; ?>">
            <div class="search-tools">
                
                <div class="input-wrapper">
                    <i class="fas fa-search"></i>
                    <input type="text" name="search" placeholder="Search..." value="<?php echo htmlspecialchars($search); ?>">
                </div>
                
                <select name="category" class="filter-select" onchange="document.getElementById('filterForm').submit()">
                    <option value="">All Categories</option>
                    <?php 
                    if($cat_result->num_rows > 0) {
                        $cat_result->data_seek(0);
                        while($c = $cat_result->fetch_assoc()): 
                    ?>
                        <option value="<?php echo $c['category_id']; ?>" <?php echo ($category_filter == $c['category_id']) ? 'selected' : ''; ?>>
                            <?php echo $c['category_name']; ?>
                        </option>
                    <?php endwhile; } ?>
                </select>

                <button type="submit" class="btn-green btn-sm" style="height: 38px;">
                    <i class="fas fa-search"></i>
                </button>

                <a href="issuance.php" class="tab-btn" style="text-decoration: none; height: 38px; display: flex; align-items: center; gap: 5px;">
                    <i class="fas fa-sync-alt"></i> Reset
                </a>

            </div>
        </form>
    </div>

    <div id="IssuedTab" class="tab-content" style="display: <?php echo ($active_tab == 'IssuedTab') ? 'block' : 'none'; ?>;">
        <div class="widget">
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Property #</th>
                            <th>Item Name</th>
                            <th>Current Holder</th>
                            <th>Date Issued</th>
                            <th style="text-align:center;">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php 
                        $sql_issued = "SELECT a.asset_id, a.property_number, a.asset_name, i.date_issued, 
                                       u.first_name, u.last_name, u.user_id 
                                       FROM asset a
                                       JOIN issuance i ON a.asset_id = i.asset_id AND i.status_id = 2
                                       JOIN accountability_document ad ON i.accountability_document_id = ad.accountability_document_id
                                       JOIN user u ON ad.issued_to_user_id = u.user_id
                                       $where_issued
                                       ORDER BY i.date_issued DESC";
                        $res_issued = $conn->query($sql_issued);
                        
                        if ($res_issued && $res_issued->num_rows > 0):
                            while($row = $res_issued->fetch_assoc()):
                        ?>
                        <tr>
                            <td><b><?php echo $row['property_number']; ?></b></td>
                            <td><?php echo $row['asset_name']; ?></td>
                            <td style="color: #2980b9; font-weight: 500;">
                                <?php echo $row['first_name'] . ' ' . $row['last_name']; ?>
                            </td>
                            <td><?php echo date('M d, Y', strtotime($row['date_issued'])); ?></td>
                            <td class="action-cell">
                                <div class="action-buttons">
                                    <button class="btn-icon btn-return" title="Return to Stock" 
                                            onclick="openReturnModal(<?php echo $row['asset_id']; ?>, '<?php echo $row['property_number']; ?>')">
                                        <i class="fas fa-undo"></i>
                                    </button>

                                    <button class="btn-icon btn-transfer" title="Transfer Owner"
                                            onclick="openTransferModal(
                                                <?php echo $row['asset_id']; ?>, 
                                                '<?php echo $row['property_number']; ?>', 
                                                '<?php echo $row['user_id']; ?>',
                                                '<?php echo $row['first_name'].' '.$row['last_name']; ?>'
                                            )">
                                        <i class="fas fa-exchange-alt"></i>
                                    </button>
                                </div>
                            </td>
                        </tr>
                        <?php endwhile; else: ?>
                            <tr><td colspan="5" style="text-align:center; padding:20px; color:#777;">No matching records found.</td></tr>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>

    <div id="AvailableTab" class="tab-content" style="display: <?php echo ($active_tab == 'AvailableTab') ? 'block' : 'none'; ?>;">
        <div class="widget">
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Property #</th>
                            <th>Item Name</th>
                            <th>Category</th>
                            <th>Condition</th>
                            <th style="text-align:center;">Action</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php 
                        $sql_avail = "SELECT a.*, c.category_name, cr.condition_label
                                      FROM asset a
                                      LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
                                      LEFT JOIN category c ON ac.category_id = c.category_id
                                      LEFT JOIN condition_rate cr ON a.condition_rate_id = cr.condition_rate_id
                                      $where_avail
                                      ORDER BY a.asset_name ASC";
                        $res_avail = $conn->query($sql_avail);
                        
                        if ($res_avail && $res_avail->num_rows > 0):
                            while($row = $res_avail->fetch_assoc()):
                        ?>
                        <tr>
                            <td><b><?php echo $row['property_number']; ?></b></td>
                            <td><?php echo $row['asset_name']; ?></td>
                            <td><?php echo $row['category_name']; ?></td>
                            <td><span class="badge condition-good"><?php echo $row['condition_label']; ?></span></td>
                            <td class="action-cell">
                                <button class="btn-green btn-sm" onclick="openIssueModal(<?php echo $row['asset_id']; ?>, '<?php echo $row['property_number']; ?>', '<?php echo $row['asset_name']; ?>')">
                                    <i class="fas fa-hand-holding"></i> Issue
                                </button>
                            </td>
                        </tr>
                        <?php endwhile; else: ?>
                            <tr><td colspan="5" style="text-align:center; padding:20px; color:#777;">No matching records found.</td></tr>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </div>
    </div>

</main>

<div id="issueModal" class="modal">
    <div class="modal-content">
        <div class="modal-header"><h3>Issue Asset</h3><span class="close" onclick="closeModal('issueModal')">&times;</span></div>
        <form method="POST"><div class="modal-body"><input type="hidden" name="asset_id" id="issue_id"><label>Item:</label><input type="text" id="issue_name" readonly class="form-control" style="background:#e9ecef;"><label>Property #:</label><input type="text" id="issue_prop" readonly class="form-control" style="background:#e9ecef;"><label>Issue To:</label><select name="user_id" required class="form-control"><option value="">-- Select Faculty/Staff --</option><?php $u_res = $conn->query("SELECT * FROM user WHERE user_type_id != 1 ORDER BY last_name ASC"); while($u = $u_res->fetch_assoc()): ?><option value="<?php echo $u['user_id']; ?>"><?php echo $u['last_name'].', '.$u['first_name']; ?></option><?php endwhile; ?></select><label>Remarks:</label><textarea name="remarks" class="form-control" placeholder="Purpose..."></textarea></div><div class="modal-footer"><button type="submit" name="issue_btn" class="btn-green">Confirm Issue</button></div></form>
    </div>
</div>

<div id="returnModal" class="modal">
    <div class="modal-content">
        <div class="modal-header"><h3>Return Asset</h3><span class="close" onclick="closeModal('returnModal')">&times;</span></div>
        <form method="POST"><div class="modal-body"><input type="hidden" name="asset_id" id="ret_id"><p>Returning Item: <b id="ret_prop"></b></p><label>Remarks / Condition:</label><textarea name="remarks" class="form-control" placeholder="e.g. Returned in good condition" required></textarea></div><div class="modal-footer"><button type="submit" name="return_btn" class="btn-green" style="background:#e67e22;">Confirm Return</button></div></form>
    </div>
</div>

<div id="transferModal" class="modal">
    <div class="modal-content">
        <div class="modal-header"><h3>Transfer Asset</h3><span class="close" onclick="closeModal('transferModal')">&times;</span></div>
        <form method="POST"><div class="modal-body"><input type="hidden" name="asset_id" id="trans_id"><input type="hidden" name="current_user_id" id="trans_curr_id"><label>Property #:</label><input type="text" id="trans_prop" readonly class="form-control" style="background:#e9ecef;"><label>From:</label><input type="text" id="trans_curr_name" readonly class="form-control" style="background:#f8d7da; color:#721c24;"><label>Transfer To:</label><select name="new_user_id" required class="form-control"><option value="">-- Select New User --</option><?php $u_res->data_seek(0); while($u = $u_res->fetch_assoc()): ?><option value="<?php echo $u['user_id']; ?>"><?php echo $u['last_name'].', '.$u['first_name']; ?></option><?php endwhile; ?></select><label>Reason:</label><textarea name="remarks" class="form-control" placeholder="Reason..."></textarea></div><div class="modal-footer"><button type="submit" name="transfer_btn" class="btn-green" style="background:#3498db;">Confirm Transfer</button></div></form>
    </div>
</div>

<script>
function openTab(evt, tabName) {
    var i, tabcontent, tablinks;
    tabcontent = document.getElementsByClassName("tab-content");
    for (i = 0; i < tabcontent.length; i++) { tabcontent[i].style.display = "none"; }
    tablinks = document.getElementsByClassName("tab-link");
    for (i = 0; i < tablinks.length; i++) { tablinks[i].className = tablinks[i].className.replace(" active", ""); }
    document.getElementById(tabName).style.display = "block";
    evt.currentTarget.className += " active";
    document.getElementById("activeTabInput").value = tabName;
}
function closeModal(id) { document.getElementById(id).style.display = "none"; }
function openIssueModal(id, prop, name) { document.getElementById('issue_id').value = id; document.getElementById('issue_prop').value = prop; document.getElementById('issue_name').value = name; document.getElementById('issueModal').style.display = 'block'; }
function openReturnModal(id, prop) { document.getElementById('ret_id').value = id; document.getElementById('ret_prop').innerText = prop; document.getElementById('returnModal').style.display = 'block'; }
function openTransferModal(id, prop, currId, currName) { document.getElementById('trans_id').value = id; document.getElementById('trans_curr_id').value = currId; document.getElementById('trans_prop').value = prop; document.getElementById('trans_curr_name').value = currName; document.getElementById('transferModal').style.display = 'block'; }
window.onclick = function(e) { if (e.target.classList.contains('modal')) { e.target.style.display = "none"; } }
</script>

<?php include('includes/footer.php'); ?>
