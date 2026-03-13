<?php
header('Content-Type: application/json');
include('../includes/cors.php');
include('../includes/db_connect.php');
session_start();

$method = $_SERVER['REQUEST_METHOD'];
$userId = intval($_SESSION['user_id'] ?? 0);

if ($userId <= 0) {
    http_response_code(401);
    echo json_encode(['message' => 'Unauthorized']);
    exit;
}

function ensureMessagesTable($conn) {
    $sql = "CREATE TABLE IF NOT EXISTS chat_message (
                chat_message_id INT AUTO_INCREMENT PRIMARY KEY,
                sender_user_id INT NOT NULL,
                receiver_user_id INT NOT NULL,
                message_text TEXT NOT NULL,
                is_read TINYINT(1) DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_chat_pair (sender_user_id, receiver_user_id, created_at),
                INDEX idx_chat_receiver_read (receiver_user_id, is_read),
                CONSTRAINT fk_chat_sender FOREIGN KEY (sender_user_id) REFERENCES user(user_id) ON DELETE CASCADE,
                CONSTRAINT fk_chat_receiver FOREIGN KEY (receiver_user_id) REFERENCES user(user_id) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci";
    $conn->query($sql);
}

ensureMessagesTable($conn);

if ($method === 'GET') {
    $peerId = intval($_GET['peer_id'] ?? 0);
    $response = [];

    $usersSql = "SELECT u.user_id,
                        CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS full_name,
                        COALESCE(ut.role, 'User') AS role,
                        (
                          SELECT COUNT(*)
                          FROM chat_message cmu
                          WHERE cmu.sender_user_id = u.user_id
                            AND cmu.receiver_user_id = $userId
                            AND cmu.is_read = 0
                        ) AS unread_count
                 FROM user u
                 LEFT JOIN user_type ut ON u.user_type_id = ut.user_type_id
                 WHERE u.user_id <> $userId
                 ORDER BY unread_count DESC, full_name ASC";
    $usersRes = $conn->query($usersSql);
    $response['users'] = $usersRes ? $usersRes->fetch_all(MYSQLI_ASSOC) : [];

    $response['messages'] = [];
    if ($peerId > 0) {
        $msgSql = "SELECT cm.chat_message_id,
                          cm.sender_user_id,
                          cm.receiver_user_id,
                          cm.message_text,
                          cm.is_read,
                          cm.created_at
                   FROM chat_message cm
                   WHERE (cm.sender_user_id = $userId AND cm.receiver_user_id = $peerId)
                      OR (cm.sender_user_id = $peerId AND cm.receiver_user_id = $userId)
                   ORDER BY cm.created_at ASC, cm.chat_message_id ASC
                   LIMIT 300";
        $msgRes = $conn->query($msgSql);
        $response['messages'] = $msgRes ? $msgRes->fetch_all(MYSQLI_ASSOC) : [];

        $conn->query("UPDATE chat_message
                      SET is_read = 1
                      WHERE sender_user_id = $peerId
                        AND receiver_user_id = $userId
                        AND is_read = 0");
    }

    $unreadRes = $conn->query("SELECT COUNT(*) AS total FROM chat_message WHERE receiver_user_id = $userId AND is_read = 0");
    $response['unread_total'] = ($unreadRes && $unreadRes->num_rows > 0) ? intval($unreadRes->fetch_assoc()['total']) : 0;
    echo json_encode($response);
    exit;
}

if ($method === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    $action = trim((string)($input['action'] ?? 'send'));

    if ($action === 'mark_read') {
        $peerId = intval($input['peer_id'] ?? 0);
        if ($peerId <= 0) {
            http_response_code(400);
            echo json_encode(['message' => 'Invalid peer']);
            exit;
        }
        $conn->query("UPDATE chat_message
                      SET is_read = 1
                      WHERE sender_user_id = $peerId
                        AND receiver_user_id = $userId
                        AND is_read = 0");
        echo json_encode(['message' => 'Marked as read']);
        exit;
    }

    $receiverId = intval($input['receiver_id'] ?? 0);
    $messageText = trim((string)($input['message_text'] ?? ''));

    if ($receiverId <= 0 || $messageText === '') {
        http_response_code(400);
        echo json_encode(['message' => 'Receiver and message are required']);
        exit;
    }

    if (mb_strlen($messageText) > 2000) {
        http_response_code(400);
        echo json_encode(['message' => 'Message is too long']);
        exit;
    }

    $checkRes = $conn->query("SELECT user_id FROM user WHERE user_id = $receiverId LIMIT 1");
    if (!$checkRes || $checkRes->num_rows === 0) {
        http_response_code(404);
        echo json_encode(['message' => 'Receiver not found']);
        exit;
    }

    $safeMsg = $conn->real_escape_string($messageText);
    $sql = "INSERT INTO chat_message (sender_user_id, receiver_user_id, message_text, is_read, created_at)
            VALUES ($userId, $receiverId, '$safeMsg', 0, NOW())";
    if (!$conn->query($sql)) {
        http_response_code(500);
        echo json_encode(['message' => 'Failed to send message']);
        exit;
    }

    echo json_encode([
        'message' => 'Message sent',
        'chat_message_id' => intval($conn->insert_id)
    ]);
    exit;
}

http_response_code(405);
echo json_encode(['message' => 'Method not allowed']);

