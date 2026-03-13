<?php
include('../includes/cors.php');
include('../includes/db_connect.php');
session_start();

if (!isset($_SESSION['user_id']) || intval($_SESSION['user_type_id'] ?? 0) !== 1) {
    http_response_code(403);
    echo json_encode(["message" => "Forbidden"]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$input = json_decode(file_get_contents('php://input'), true);

function ensureTechnicianTable($conn) {
    $conn->query("CREATE TABLE IF NOT EXISTS technician (
                    technician_id INT AUTO_INCREMENT PRIMARY KEY,
                    technician_name VARCHAR(150) NOT NULL,
                    contact_number VARCHAR(50) NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_technician_name (technician_name)
                  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci");
}

function nullableInt($value) {
    if (!isset($value) || $value === '' || $value === null) {
        return "NULL";
    }
    return (string) intval($value);
}

function getOrCreateStandardUsefulLifeId($conn, $value) {
    if (!isset($value) || $value === '' || $value === null) {
        return "NULL";
    }

    $lifeSpan = intval($value);
    if ($lifeSpan <= 0) {
        return "NULL";
    }

    $check = $conn->query("SELECT standard_useful_life_id FROM standard_useful_life WHERE life_span = $lifeSpan LIMIT 1");
    if ($check && $check->num_rows > 0) {
        $row = $check->fetch_assoc();
        return (string) intval($row['standard_useful_life_id']);
    }

    $conn->query("INSERT INTO standard_useful_life (life_span) VALUES ($lifeSpan)");
    if ($conn->error) {
        return "NULL";
    }

    return (string) intval($conn->insert_id);
}

function hasColumn($conn, $table, $column) {
    $safeTable = $conn->real_escape_string($table);
    $safeColumn = $conn->real_escape_string($column);
    $check = $conn->query("SHOW COLUMNS FROM `$safeTable` LIKE '$safeColumn'");
    return $check && $check->num_rows > 0;
}

function createCategoryCodeBase($name) {
    $clean = preg_replace('/[^A-Za-z0-9 ]/', '', (string)$name);
    $clean = trim(preg_replace('/\s+/', ' ', $clean));
    if ($clean === '') {
        return 'CAT';
    }

    $words = explode(' ', $clean);
    if (count($words) >= 2) {
        $code = '';
        foreach ($words as $w) {
            if ($w !== '') {
                $code .= strtoupper(substr($w, 0, 1));
            }
            if (strlen($code) >= 4) break;
        }
        return substr($code, 0, 4);
    }

    return strtoupper(substr(preg_replace('/[^A-Za-z0-9]/', '', $clean), 0, 4));
}

function generateUniqueCategoryCode($conn, $categoryName) {
    $base = createCategoryCodeBase($categoryName);
    if ($base === '') $base = 'CAT';

    $candidate = $base;
    $suffix = 2;

    while (true) {
        $safe = $conn->real_escape_string($candidate);
        $res = $conn->query("SELECT category_id FROM category WHERE category_code = '$safe' LIMIT 1");
        if ($res && $res->num_rows === 0) {
            return $candidate;
        }
        $candidate = $base . $suffix;
        $suffix++;
    }
}

$typeConfig = [
    'department' => ['table' => 'department', 'pk' => 'department_id'],
    'office' => ['table' => 'office', 'pk' => 'office_id'],
    'category' => ['table' => 'category', 'pk' => 'category_id'],
    'classification' => ['table' => 'asset_classification', 'pk' => 'asset_classification_id'],
    'supplier' => ['table' => 'supplier', 'pk' => 'supplier_id'],
    'technician' => ['table' => 'technician', 'pk' => 'technician_id']
];

// --- GET: Fetch Data based on 'type' parameter ---
if ($method === 'GET') {
    ensureTechnicianTable($conn);
    $type = isset($_GET['type']) ? $_GET['type'] : '';
    $data = [];

    if ($type === 'department') {
        $sql = "SELECT d.*, u.first_name, u.last_name
                FROM department d
                LEFT JOIN user u ON d.department_head = u.user_id
                ORDER BY d.department_name ASC";
    } elseif ($type === 'office') {
        $sql = "SELECT o.*, d.department_name, u.first_name, u.last_name
                FROM office o
                LEFT JOIN department d ON o.department_id = d.department_id
                LEFT JOIN user u ON o.head_of_office = u.user_id
                ORDER BY o.office_name ASC";
    } elseif ($type === 'category') {
        if (hasColumn($conn, 'category', 'category_code')) {
            $sql = "SELECT * FROM category ORDER BY category_name ASC";
        } else {
            $sql = "SELECT category_id, category_name, NULL AS category_code FROM category ORDER BY category_name ASC";
        }
    } elseif ($type === 'classification') {
        $sql = "SELECT ac.*, c.category_name, sul.life_span AS standard_useful_life
                FROM asset_classification ac
                LEFT JOIN category c ON ac.category_id = c.category_id
                LEFT JOIN standard_useful_life sul ON ac.standard_useful_life_id = sul.standard_useful_life_id
                ORDER BY ac.classification_name ASC";
    } elseif ($type === 'supplier') {
        $sql = "SELECT * FROM supplier ORDER BY supplier_name ASC";
    } elseif ($type === 'user') {
        $sql = "SELECT user_id, first_name, last_name
                FROM user
                ORDER BY last_name ASC, first_name ASC";
    } elseif ($type === 'technician') {
        $sql = "SELECT technician_id, technician_name, contact_number
                FROM technician
                ORDER BY technician_name ASC";
    }

    if (isset($sql)) {
        $result = $conn->query($sql);
        if ($result) {
            $data = $result->fetch_all(MYSQLI_ASSOC);
        } else {
            http_response_code(400);
            echo json_encode(["message" => "Fetch failed", "error" => $conn->error]);
            exit;
        }
    }
    
    echo json_encode($data);
    exit;
}

// --- POST: Add or Delete ---
if ($method === 'POST') {
    ensureTechnicianTable($conn);
    $action = isset($input['action']) ? $input['action'] : '';
    $type = isset($input['type']) ? $input['type'] : '';

    if ($action === 'add') {
        if ($type === 'department') {
            $name = $conn->real_escape_string($input['name']);
            $departmentHead = nullableInt(isset($input['department_head']) ? $input['department_head'] : null);
            $conn->query("INSERT INTO department (department_name, department_head) VALUES ('$name', $departmentHead)");
        }
        elseif ($type === 'office') {
            $name = $conn->real_escape_string($input['name']);
            $departmentId = nullableInt(isset($input['department_id']) ? $input['department_id'] : null);
            $headOfOffice = nullableInt(isset($input['head_of_office']) ? $input['head_of_office'] : null);
            $conn->query("INSERT INTO office (office_name, department_id, head_of_office) VALUES ('$name', $departmentId, $headOfOffice)");
        }
        elseif ($type === 'category') {
            $name = $conn->real_escape_string($input['name']);
            $rawCategoryCode = isset($input['category_code']) ? trim($input['category_code']) : '';
            $categoryCode = strtoupper($conn->real_escape_string($rawCategoryCode));
            if (hasColumn($conn, 'category', 'category_code')) {
                if ($categoryCode === '') {
                    $categoryCode = generateUniqueCategoryCode($conn, $input['name']);
                }
                $conn->query("INSERT INTO category (category_name, category_code) VALUES ('$name', '$categoryCode')");
            } else {
                $conn->query("INSERT INTO category (category_name) VALUES ('$name')");
            }
        }
        elseif ($type === 'classification') {
            $name = $conn->real_escape_string($input['name']);
            $cat_id = intval($input['category_id']);
            $standardLifeId = getOrCreateStandardUsefulLifeId($conn, isset($input['standard_useful_life']) ? $input['standard_useful_life'] : null);
            $conn->query("INSERT INTO asset_classification (classification_name, category_id, standard_useful_life_id) VALUES ('$name', '$cat_id', $standardLifeId)");
        }
        elseif ($type === 'supplier') {
            $name = $conn->real_escape_string($input['name']);
            $address = $conn->real_escape_string(isset($input['address']) ? $input['address'] : '');
            $contact = $conn->real_escape_string(isset($input['contact_number']) ? $input['contact_number'] : '');
            $conn->query("INSERT INTO supplier (supplier_name, address, contact_number) VALUES ('$name', '$address', '$contact')");
        }
        elseif ($type === 'technician') {
            $name = $conn->real_escape_string($input['name']);
            $contact = $conn->real_escape_string(isset($input['contact_number']) ? $input['contact_number'] : '');
            $conn->query("INSERT INTO technician (technician_name, contact_number) VALUES ('$name', '$contact')");
        }

        if ($conn->error) {
            http_response_code(400);
            echo json_encode(["message" => "Add failed", "error" => $conn->error]);
        } else {
            echo json_encode(["message" => "Added successfully"]);
        }
    } 
    elseif ($action === 'update') {
        $id = isset($input['id']) ? intval($input['id']) : 0;
        if ($id <= 0) {
            http_response_code(400);
            echo json_encode(["message" => "Invalid ID"]);
            exit;
        }

        if ($type === 'department') {
            $name = $conn->real_escape_string($input['name']);
            $departmentHead = nullableInt(isset($input['department_head']) ? $input['department_head'] : null);
            $conn->query("UPDATE department SET department_name='$name', department_head=$departmentHead WHERE department_id=$id");
        }
        elseif ($type === 'office') {
            $name = $conn->real_escape_string($input['name']);
            $departmentId = nullableInt(isset($input['department_id']) ? $input['department_id'] : null);
            $headOfOffice = nullableInt(isset($input['head_of_office']) ? $input['head_of_office'] : null);
            $conn->query("UPDATE office SET office_name='$name', department_id=$departmentId, head_of_office=$headOfOffice WHERE office_id=$id");
        }
        elseif ($type === 'category') {
            $name = $conn->real_escape_string($input['name']);
            if (hasColumn($conn, 'category', 'category_code')) {
                $rawCategoryCode = isset($input['category_code']) ? trim($input['category_code']) : '';
                $categoryCode = strtoupper($conn->real_escape_string($rawCategoryCode));
                if ($categoryCode === '') {
                    $categoryCode = generateUniqueCategoryCode($conn, $input['name']);
                }
                $conn->query("UPDATE category SET category_name='$name', category_code='$categoryCode' WHERE category_id=$id");
            } else {
                $conn->query("UPDATE category SET category_name='$name' WHERE category_id=$id");
            }
        }
        elseif ($type === 'classification') {
            $name = $conn->real_escape_string($input['name']);
            $cat_id = intval($input['category_id']);
            $standardLifeId = getOrCreateStandardUsefulLifeId($conn, isset($input['standard_useful_life']) ? $input['standard_useful_life'] : null);
            $conn->query("UPDATE asset_classification SET classification_name='$name', category_id='$cat_id', standard_useful_life_id=$standardLifeId WHERE asset_classification_id=$id");
        }
        elseif ($type === 'supplier') {
            $name = $conn->real_escape_string($input['name']);
            $address = $conn->real_escape_string(isset($input['address']) ? $input['address'] : '');
            $contact = $conn->real_escape_string(isset($input['contact_number']) ? $input['contact_number'] : '');
            $conn->query("UPDATE supplier SET supplier_name='$name', address='$address', contact_number='$contact' WHERE supplier_id=$id");
        }
        elseif ($type === 'technician') {
            $name = $conn->real_escape_string($input['name']);
            $contact = $conn->real_escape_string(isset($input['contact_number']) ? $input['contact_number'] : '');
            $conn->query("UPDATE technician SET technician_name='$name', contact_number='$contact' WHERE technician_id=$id");
        } else {
            http_response_code(400);
            echo json_encode(["message" => "Invalid type"]);
            exit;
        }

        if ($conn->error) {
            http_response_code(400);
            echo json_encode(["message" => "Update failed", "error" => $conn->error]);
        } else {
            echo json_encode(["message" => "Updated successfully"]);
        }
    }
    
    elseif ($action === 'delete') {
        if (!isset($typeConfig[$type])) {
            http_response_code(400);
            echo json_encode(["message" => "Invalid type"]);
            exit;
        }

        $id = intval($input['id']);
        $table = $typeConfig[$type]['table'];
        $pk = $typeConfig[$type]['pk'];

        $conn->query("DELETE FROM $table WHERE $pk = $id");

        if ($conn->error) {
            http_response_code(400);
            echo json_encode(["message" => "Delete failed. Record may be referenced by other records.", "error" => $conn->error]);
        } else {
            echo json_encode(["message" => "Deleted successfully"]);
        }
    }
    exit;
}
?>
