<?php

require_once __DIR__ . '/env.php';

$isHttps = (
    (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
    (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
);

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'secure' => $isHttps,
        'samesite' => 'Lax',
    ]);
    session_start();
}

$app_name = env_get('APP_NAME', 'RevCord') ?: 'RevCord';
$base_path = '/' . trim((string) env_get('APP_BASE_PATH', ''), '/');
if ($base_path === '/') {
    $base_path = '';
}

$detectedScheme = $isHttps ? 'https' : 'http';
$detectedHost = $_SERVER['HTTP_HOST'] ?? ($_SERVER['SERVER_NAME'] ?? 'localhost');
$app_url = rtrim((string) env_get('APP_URL', $detectedScheme . '://' . $detectedHost . $base_path), '/');

// Database config
$db_host = env_get('DB_HOST', '127.0.0.1');
$db_port = (int) (env_get('DB_PORT', '3306') ?: 3306);
$db_name = env_get('DB_NAME', 'revcord');
$db_user = env_get('DB_USER', 'root');
$db_pass = env_get('DB_PASS', '');

// Discord Bot & OAuth2
$client_id = (string) env_get('DISCORD_CLIENT_ID', '');
$client_secret = (string) env_get('DISCORD_CLIENT_SECRET', '');
$BotToken = (string) env_get('DISCORD_BOT_TOKEN', '');

$redirect_uri = $app_url . '/auth/';
$verify_uri = $app_url . '/verify/';

$discord_invite = (string) env_get('DISCORD_INVITE_URL', '');
if ($discord_invite === '' && $client_id !== '') {
    $discord_invite = 'https://discord.com/oauth2/authorize?client_id=' . urlencode($client_id) . '&permissions=268435457&scope=bot%20applications.commands';
}
$discord_support = (string) env_get('DISCORD_SUPPORT_URL', '');
$telegram_url = (string) env_get('TELEGRAM_URL', '');

// Security & Anti-VPN
$proxycheck_key = (string) env_get('PROXYCHECK_API_KEY', '');
$use_cloudflare = env_bool('USE_CLOUDFLARE', false);

// Webhooks
$AdminLogs = (string) env_get('ADMIN_LOG_WEBHOOK', '');
$Logs = (string) env_get('AUTH_LOG_WEBHOOK', '');

// reCAPTCHA v3 (optional)
$recaptcha_site_key = (string) env_get('RECAPTCHA_SITE_KEY', '');
$recaptcha_secret_key = (string) env_get('RECAPTCHA_SECRET_KEY', '');

// Mailjet (optional, for password reset)
$mailjet_public_key = (string) env_get('MAILJET_PUBLIC_KEY', '');
$mailjet_private_key = (string) env_get('MAILJET_PRIVATE_KEY', '');
$mail_from_email = (string) env_get('MAIL_FROM_EMAIL', 'noreply@revcord.local');
$mail_from_name = (string) env_get('MAIL_FROM_NAME', $app_name);

mysqli_report(MYSQLI_REPORT_OFF);
$link = @mysqli_connect($db_host, $db_user, $db_pass, $db_name, $db_port);

if ($link === false) {
    http_response_code(503);
    $errMsg = htmlspecialchars(mysqli_connect_error(), ENT_QUOTES, 'UTF-8');
    die("<!DOCTYPE html><html><head><meta charset='utf-8'><title>{$app_name} - Database Setup Required</title></head><body style='font-family:sans-serif;background:#070b14;color:#f1f5f9;padding:40px;'><h2>{$app_name}: Database connection failed</h2><p>Configure your <code>.env</code> file (copied from <code>.env.example</code>) and import <code>revcord_db_schema.sql</code>.</p><pre style='color:#fca5a5;'>{$errMsg}</pre></body></html>");
}

mysqli_set_charset($link, 'utf8mb4');
