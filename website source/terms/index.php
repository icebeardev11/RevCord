<?php
include '../includes/connection.php';
include '../includes/functions.php';
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($app_name) ?> &mdash; Terms of Service &amp; Privacy</title>
  <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
</head>
<body class="rc-ambient">
  <nav class="rc-navbar">
    <div class="rc-container rc-navbar-inner">
      <a href="<?= e(app_path('/')) ?>" class="rc-brand">
        <img src="<?= e(app_path('/assets/revcord-logo.svg')) ?>" alt="RevCord">
        <span><?= e($app_name) ?></span>
      </a>
      <div style="display:flex;gap:10px;">
        <a href="<?= e(app_path('/')) ?>" class="rc-btn rc-btn-ghost">Home</a>
        <a href="<?= e(app_path('/login/')) ?>" class="rc-btn rc-btn-primary">Login</a>
      </div>
    </div>
  </nav>

  <main class="rc-container" style="padding:48px 24px 72px;max-width:860px;">
    <div class="rc-card">
      <h1 style="margin-top:0;font-size:30px;">Terms of Service &amp; Privacy Policy</h1>
      <p style="color:var(--text-secondary);">By creating an account or verifying through <?= e($app_name) ?>, you agree to comply with the following rules and data practices.</p>

      <h3>Prohibited Conduct</h3>
      <ul style="color:var(--text-secondary);padding-left:20px;line-height:1.8;">
        <li>Violating any part of <a href="https://discord.com/terms" target="_blank" rel="noopener">Discord Terms of Service</a> or <a href="https://discord.com/guidelines" target="_blank" rel="noopener">Community Guidelines</a> (including scam, phishing, or member-selling servers).</li>
        <li>Abusing, scraping, DDoS-ing, or attempting unauthorized access against this platform or connected APIs.</li>
      </ul>

      <h3>Data We Collect</h3>
      <ul style="color:var(--text-secondary);padding-left:20px;line-height:1.8;">
        <li>Account credentials: username, email address, and securely hashed passwords (bcrypt).</li>
        <li>Verification records: Discord User ID, OAuth2 <code>identify</code> &amp; <code>guilds.join</code> tokens, and connection IP address for anti-abuse/blacklist enforcement.</li>
        <li>Members may remove their verification data at any time using the <strong>Opt Out</strong> button on the server verification page.</li>
      </ul>
    </div>
  </main>

  <footer class="rc-footer">
    &copy; <?= date('Y') ?> <?= e($app_name) ?>
  </footer>
</body>
</html>
