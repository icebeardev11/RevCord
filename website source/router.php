<?php
// Local PHP built-in server router (mirrors Apache .htaccess rules for /verify/*)
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$fullPath = __DIR__ . $uriPath;

// Serve existing static files directly
if ($uriPath !== '/' && is_file($fullPath)) {
    return false;
}

// Route /verify/{owner}/{server} to verify/index.php
if (preg_match('#^/verify(/|$)#', $uriPath) && !is_file($fullPath)) {
    require __DIR__ . '/verify/index.php';
    return true;
}

// Route directory requests with index.php
if (is_dir($fullPath) && is_file(rtrim($fullPath, '/') . '/index.php')) {
    require rtrim($fullPath, '/') . '/index.php';
    return true;
}

// Default to index.php or 404
if ($uriPath === '/') {
    require __DIR__ . '/index.php';
    return true;
}

http_response_code(404);
echo '404 Not Found';
return true;
