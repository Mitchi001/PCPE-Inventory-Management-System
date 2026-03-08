<?php
// Allow React (localhost:5173) to talk to this PHP file
header("Access-Control-Allow-Origin: http://localhost:5173"); 

// Allow credentials (cookies, sessions) to be sent
header("Access-Control-Allow-Credentials: true");

// Allow specific headers (Content-Type is needed for sending JSON)
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");

// Allow specific methods (GET, POST, OPTIONS, PUT, DELETE)
header("Access-Control-Allow-Methods: GET, POST, OPTIONS, PUT, DELETE");

// Handle "Pre-flight" OPTIONS request
// (React sends a check request before the real one. We must say "OK" immediately)
if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit();
}
?>