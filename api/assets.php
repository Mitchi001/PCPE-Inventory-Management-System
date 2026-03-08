<?php
include('../includes/cors.php'); // Ensure you created this file from the previous step!
include('../includes/db_connect.php');

$method = $_SERVER['REQUEST_METHOD'];
$input = json_decode(file_get_contents('php://input'), true);

function nullableIntValue($value) {
    if (!isset($value) || $value === '' || $value === null) {
        return "NULL";
    }
    return (string) intval($value);
}

function nullableFloatLiteral($value) {
    if (!isset($value) || $value === '' || $value === null) {
        return "NULL";
    }
    return "'" . floatval($value) . "'";
}

function nullableEscapedStringLiteral($conn, $value) {
    if (!isset($value) || $value === '' || $value === null) {
        return "NULL";
    }
    return "'" . $conn->real_escape_string($value) . "'";
}

function generateBatchCode($conn) {
    do {
        $candidate = "BATCH-" . date('YmdHis') . "-" . strtoupper(substr(md5(uniqid((string)mt_rand(), true)), 0, 6));
        $safe = $conn->real_escape_string($candidate);
        $check = $conn->query("SELECT asset_batch_id FROM asset_batch WHERE batch_code = '$safe' LIMIT 1");
    } while ($check && $check->num_rows > 0);

    return $candidate;
}

function generateDeliveryCode($conn) {
    do {
        $candidate = "DEL-" . date('YmdHis') . "-" . strtoupper(substr(md5(uniqid((string)mt_rand(), true)), 0, 6));
        $safe = $conn->real_escape_string($candidate);
        $check = $conn->query("SELECT delivery_id FROM delivery WHERE delivery_code = '$safe' LIMIT 1");
    } while ($check && $check->num_rows > 0);

    return $candidate;
}

function getNextPropertySequence($conn, $prefix) {
    $regex = '^' . preg_quote($prefix, '/') . '-[0-9]+$';
    $safeRegex = $conn->real_escape_string($regex);
    $safePrefixLike = $conn->real_escape_string($prefix . '-%');

    $sql = "SELECT MAX(CAST(SUBSTRING_INDEX(property_number, '-', -1) AS UNSIGNED)) AS max_seq
            FROM asset
            WHERE property_number LIKE '$safePrefixLike'
              AND property_number REGEXP '$safeRegex'";
    $res = $conn->query($sql);
    if ($res && $row = $res->fetch_assoc()) {
        $maxSeq = intval($row['max_seq']);
        return $maxSeq + 1;
    }
    return 1;
}

// --- GET: Fetch All Assets & Dropdown Options ---
if ($method === 'GET') {
    $response = [];

    // 1. Get Assets List
    $sql = "SELECT a.*, c.category_name, ac.classification_name, s.supplier_name, b.batch_code 
            FROM asset a
            LEFT JOIN asset_classification ac ON a.asset_classification_id = ac.asset_classification_id
            LEFT JOIN category c ON ac.category_id = c.category_id
            LEFT JOIN supplier s ON a.supplier_id = s.supplier_id
            LEFT JOIN asset_batch b ON a.asset_batch_id = b.asset_batch_id
            ORDER BY a.asset_id DESC";
    $result = $conn->query($sql);
    $response['assets'] = $result->fetch_all(MYSQLI_ASSOC);

    // 2. Get Dropdowns (for the Add/Edit Form)
    $response['categories'] = $conn->query("SELECT * FROM category")->fetch_all(MYSQLI_ASSOC);
    $response['classifications'] = $conn->query("
        SELECT ac.*, c.category_name
        FROM asset_classification ac
        LEFT JOIN category c ON ac.category_id = c.category_id
        ORDER BY ac.classification_name ASC
    ")->fetch_all(MYSQLI_ASSOC);
    $response['suppliers'] = $conn->query("SELECT * FROM supplier")->fetch_all(MYSQLI_ASSOC);
    $response['deliveries'] = $conn->query("
        SELECT d.delivery_id, d.delivery_code, d.po_number, d.invoice_number, d.date_received, d.supplier_id, s.supplier_name
        FROM delivery d
        LEFT JOIN supplier s ON d.supplier_id = s.supplier_id
        ORDER BY d.delivery_id DESC
        LIMIT 200
    ")->fetch_all(MYSQLI_ASSOC);

    echo json_encode($response);
    exit;
}

// --- POST: Add, Update, Delete ---
if ($method === 'POST') {
    $action = $input['action'];

    if ($action === 'delete') {
        $id = $input['asset_id'];
        $conn->query("DELETE FROM asset WHERE asset_id = $id");
        echo json_encode(["message" => "Asset deleted!"]);
    }

    elseif ($action === 'save') {
        // Extract data
        $prop_num = $conn->real_escape_string(isset($input['property_number']) ? $input['property_number'] : '');
        $name = $conn->real_escape_string($input['asset_name']);
        $desc = $conn->real_escape_string($input['description']);
        $class_id = isset($input['asset_classification_id']) && $input['asset_classification_id'] !== '' ? intval($input['asset_classification_id']) : 0;
        $class_sql = $class_id > 0 ? (string)$class_id : "NULL";
        $supp_id = isset($input['supplier_id']) && $input['supplier_id'] !== '' ? intval($input['supplier_id']) : "NULL";
        $assetValueInput = isset($input['asset_value']) ? $input['asset_value'] : (isset($input['unit_value']) ? $input['unit_value'] : null);
        $assetValue = nullableFloatLiteral($assetValueInput);
        $date = $conn->real_escape_string($input['date_acquired']);
        $qr_code_string = $conn->real_escape_string(isset($input['qr_code_string']) && $input['qr_code_string'] !== '' ? $input['qr_code_string'] : $prop_num);

        if (isset($input['asset_id']) && $input['asset_id'] != '') {
            // UPDATE EXISTING
            $id = intval($input['asset_id']);
            $sql = "UPDATE asset SET property_number='$prop_num', asset_name='$name', description='$desc', 
                    asset_classification_id=$class_sql, supplier_id=$supp_id, asset_value=$assetValue, date_acquired='$date',
                    qr_code_string='$qr_code_string'
                    WHERE asset_id=$id";
            $conn->query($sql);
            echo json_encode(["message" => "Asset Updated!"]);
        } else {
            // INSERT NEW
            $sql = "INSERT INTO asset (property_number, asset_name, description, asset_classification_id, supplier_id, asset_value, date_acquired, status_id, qr_code_string) 
                    VALUES ('$prop_num', '$name', '$desc', $class_sql, $supp_id, $assetValue, '$date', 1, '$qr_code_string')";
            $conn->query($sql);
            echo json_encode(["message" => "Asset Added!"]);
        }
    }
    elseif ($action === 'receive_batch') {
        $name = $conn->real_escape_string(isset($input['asset_name']) ? $input['asset_name'] : '');
        $desc = $conn->real_escape_string(isset($input['description']) ? $input['description'] : '');
        $class_id = isset($input['asset_classification_id']) && $input['asset_classification_id'] !== '' ? intval($input['asset_classification_id']) : 0;
        $class_sql = $class_id > 0 ? (string)$class_id : "NULL";
        $supp_id = isset($input['supplier_id']) && $input['supplier_id'] !== '' ? intval($input['supplier_id']) : "NULL";
        $quantity = intval(isset($input['quantity']) ? $input['quantity'] : 0);
        $assetValue = nullableFloatLiteral(isset($input['asset_value']) ? $input['asset_value'] : null);
        $dateRaw = isset($input['date_acquired']) ? trim($input['date_acquired']) : '';
        $date = $conn->real_escape_string($dateRaw !== '' ? $dateRaw : date('Y-m-d'));
        $poNumber = nullableEscapedStringLiteral($conn, isset($input['po_number']) ? trim($input['po_number']) : null);
        $invoiceNumber = nullableEscapedStringLiteral($conn, isset($input['invoice_number']) ? trim($input['invoice_number']) : null);
        $deliveryIdInput = isset($input['delivery_id']) ? intval($input['delivery_id']) : 0;
        $deliveryCodeInput = isset($input['delivery_code']) ? trim($input['delivery_code']) : '';

        if ($name === '' || $quantity <= 0) {
            http_response_code(400);
            echo json_encode(["message" => "Asset name and quantity are required."]);
            exit;
        }

        if ($quantity > 1000) {
            http_response_code(400);
            echo json_encode(["message" => "Quantity is too large. Maximum is 1000 per batch."]);
            exit;
        }

        $year = intval(substr($date, 0, 4));
        if ($year <= 0) {
            $year = intval(date('Y'));
        }

        $prefixInput = isset($input['property_prefix']) ? trim($input['property_prefix']) : '';
        $prefix = $prefixInput !== '' ? $prefixInput : ("BISU-" . $year);
        $prefix = preg_replace('/[^A-Za-z0-9\-]/', '', $prefix);
        if ($prefix === '') {
            $prefix = "BISU-" . $year;
        }

        $batchCode = generateBatchCode($conn);

        $conn->begin_transaction();
        try {
            $deliveryId = 0;
            $deliveryCode = '';

            if ($deliveryIdInput > 0) {
                $deliveryRes = $conn->query("
                    SELECT delivery_id, delivery_code, supplier_id, po_number, invoice_number, date_received
                    FROM delivery
                    WHERE delivery_id = $deliveryIdInput
                    LIMIT 1
                ");
                if (!$deliveryRes || $deliveryRes->num_rows === 0) {
                    throw new Exception("Selected delivery does not exist.");
                }

                $deliveryRow = $deliveryRes->fetch_assoc();
                $deliveryId = intval($deliveryRow['delivery_id']);
                $deliveryCode = (string) $deliveryRow['delivery_code'];
                $supp_id = $deliveryRow['supplier_id'] !== null ? (string) intval($deliveryRow['supplier_id']) : "NULL";
                $poNumber = ($deliveryRow['po_number'] !== null && $deliveryRow['po_number'] !== '')
                    ? ("'" . $conn->real_escape_string($deliveryRow['po_number']) . "'")
                    : "NULL";
                $invoiceNumber = ($deliveryRow['invoice_number'] !== null && $deliveryRow['invoice_number'] !== '')
                    ? ("'" . $conn->real_escape_string($deliveryRow['invoice_number']) . "'")
                    : "NULL";
                if ($deliveryRow['date_received'] !== null && $deliveryRow['date_received'] !== '') {
                    $date = $conn->real_escape_string($deliveryRow['date_received']);
                }
            } else {
                $deliveryCode = $deliveryCodeInput !== '' ? $deliveryCodeInput : generateDeliveryCode($conn);
                $safeDeliveryCode = $conn->real_escape_string($deliveryCode);
                $sqlDelivery = "INSERT INTO delivery (delivery_code, supplier_id, po_number, invoice_number, date_received)
                                VALUES ('$safeDeliveryCode', $supp_id, $poNumber, $invoiceNumber, '$date')";
                if (!$conn->query($sqlDelivery)) {
                    throw new Exception($conn->error);
                }
                $deliveryId = intval($conn->insert_id);
            }

            $safeBatchCode = $conn->real_escape_string($batchCode);
            $sqlBatch = "INSERT INTO asset_batch (delivery_id, batch_code, asset_name, description, asset_classification_id, quantity_received, asset_value)
                         VALUES ($deliveryId, '$safeBatchCode', '$name', '$desc', $class_sql, $quantity, $assetValue)";
            if (!$conn->query($sqlBatch)) {
                throw new Exception($conn->error);
            }

            $batchId = intval($conn->insert_id);
            $nextSeq = getNextPropertySequence($conn, $prefix);
            $createdAssets = [];

            for ($i = 0; $i < $quantity; $i++) {
                $propertyNumber = $prefix . '-' . ($nextSeq + $i);
                $safePropertyNumber = $conn->real_escape_string($propertyNumber);
                $qrCode = $safePropertyNumber;

                $sqlItem = "INSERT INTO asset (
                                property_number, asset_name, description, date_acquired, asset_value,
                                qr_code_string, po_number, invoice_number, status_id, asset_classification_id, supplier_id, asset_batch_id
                            ) VALUES (
                                '$safePropertyNumber', '$name', '$desc', '$date', $assetValue,
                                '$qrCode', $poNumber, $invoiceNumber, 1, $class_sql, $supp_id, $batchId
                            )";

                if (!$conn->query($sqlItem)) {
                    throw new Exception($conn->error);
                }

                $createdAssets[] = [
                    "asset_id" => intval($conn->insert_id),
                    "property_number" => $propertyNumber,
                    "qr_code_string" => $propertyNumber
                ];
            }

            $conn->commit();
            echo json_encode([
                "message" => "Batch received successfully.",
                "delivery_id" => $deliveryId,
                "delivery_code" => $deliveryCode,
                "batch_id" => $batchId,
                "batch_code" => $batchCode,
                "created_count" => $quantity,
                "created_assets" => $createdAssets
            ]);
        } catch (Exception $e) {
            $conn->rollback();
            http_response_code(400);
            echo json_encode(["message" => "Batch receive failed", "error" => $e->getMessage()]);
        }
    }
    exit;
}
?>
