<?php
include '../includes/connection.php';
include '../includes/functions.php';

if (!empty($telegram_url) && is_valid_http_url($telegram_url)) {
    header('Location: ' . $telegram_url);
    exit();
}
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <title><?= e($app_name) ?> - Telegram</title>
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
</head>
<body class="rc-ambient rc-center-page">
  <div class="rc-auth-card" style="text-align:center;">
    <h2>Telegram Link Not Configured</h2>
    <p style="color:var(--text-secondary);">Set <code>TELEGRAM_URL</code> in your <code>.env</code> file if you want to link a Telegram channel.</p>
    <a href="<?= e(app_path('/')) ?>" class="rc-btn rc-btn-primary">Back Home</a>
  </div>
</body>
</html>
