<?php
// Chat has been removed. Preserve the stored history but reject legacy requests.
header('Content-Type: application/json');
http_response_code(410);
echo json_encode(['message' => 'Chat is no longer available.']);
