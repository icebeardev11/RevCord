<?php
include '../includes/connection.php';
include '../includes/functions.php';

if (!empty($discord_support) && is_valid_http_url($discord_support)) {
    header('Location: ' . $discord_support);
    exit();
}
if (!empty($discord_invite) && is_valid_http_url($discord_invite)) {
    header('Location: ' . $discord_invite);
    exit();
}

http_response_code(200);
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <title><?= e($app_name) ?> - Discord</title>
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
</head>
<body class="rc-ambient rc-center-page">
  <div class="rc-auth-card" style="text-align:center;">
    <h2>Discord Link Not Configured</h2>
    <p style="color:var(--text-secondary);">Set <code>DISCORD_SUPPORT_URL</code> or <code>DISCORD_CLIENT_ID</code> in your <code>.env</code> file.</p>
    <a href="<?= e(app_path('/')) ?>" class="rc-btn rc-btn-primary">Back Home</a>
  </div>
</body>
</html>
