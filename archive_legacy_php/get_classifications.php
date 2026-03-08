<?php
include('includes/db_connect.php');

if (isset($_POST['category_id'])) {
    $category_id = intval($_POST['category_id']);
    
    // Fetch classifications ONLY for the selected category
    $sql = "SELECT * FROM asset_classification 
            WHERE category_id = $category_id 
            ORDER BY classification_name ASC";
            
    $result = $conn->query($sql);

    // Generate the <option> list
    echo '<option value="">-- Select Classification --</option>';
    if ($result->num_rows > 0) {
        while($row = $result->fetch_assoc()) {
            echo '<option value="'.$row['asset_classification_id'].'">'.$row['classification_name'].' ('.$row['standard_useful_life'].' Yrs Life)</option>';
        }
    } else {
        echo '<option value="">No classifications found for this category</option>';
    }
}
?>