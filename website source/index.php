<?php
include 'includes/connection.php';
include 'includes/functions.php';

$serversRow = db_fetch_one('SELECT COUNT(*) AS cnt FROM `servers`');
$usersRow = db_fetch_one('SELECT COUNT(*) AS cnt FROM `users`');
$membersRow = db_fetch_one('SELECT COUNT(*) AS cnt FROM `members`');

$servers = number_format((int) ($serversRow['cnt'] ?? 0));
$users = number_format((int) ($usersRow['cnt'] ?? 0));
$members = number_format((int) ($membersRow['cnt'] ?? 0));

$isLoggedIn = !empty($_SESSION['username']);
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($app_name) ?> &mdash; Discord Community Shield &amp; Member Recovery</title>
  <meta name="theme-color" content="#10b981">
  <meta name="description" content="Back up verified Discord members and restore your community quickly in the event of a raid or server loss.">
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
      <div class="rc-nav-links">
        <a href="#features">Features</a>
        <?php if (!empty($discord_support)): ?>
          <a href="<?= e($discord_support) ?>" target="_blank">Support</a>
        <?php endif; ?>
        <a href="<?= e(app_path('/terms/')) ?>">Terms &amp; Privacy</a>
      </div>
      <div style="display:flex;gap:10px;align-items:center;">
        <?php if ($isLoggedIn): ?>
          <a href="<?= e(app_path('/dashboard/server/settings/')) ?>" class="rc-btn rc-btn-primary">Dashboard</a>
        <?php else: ?>
          <a href="<?= e(app_path('/login/')) ?>" class="rc-btn rc-btn-ghost">Login</a>
          <a href="<?= e(app_path('/register/')) ?>" class="rc-btn rc-btn-primary">Get Started</a>
        <?php endif; ?>
      </div>
    </div>
  </nav>

  <main class="rc-container">
    <section class="rc-hero">
      <div class="rc-pill"><i class="fas fa-shield-alt"></i> Built for Resilient Discord Communities</div>
      <h1>Keep Your Discord Community <span class="rc-gradient-text">Safe &amp; Recoverable</span></h1>
      <p>Verify members via official Discord OAuth2, block malicious IPs and VPNs automatically, and restore verified members to your server with a single <code>/pull</code> command.</p>
      <div class="rc-hero-actions">
        <?php if (!empty($discord_invite)): ?>
          <a href="<?= e($discord_invite) ?>" target="_blank" class="rc-btn rc-btn-blurple rc-btn-lg"><i class="fab fa-discord"></i> Add Bot to Discord</a>
        <?php endif; ?>
        <a href="<?= e(app_path($isLoggedIn ? '/dashboard/server/settings/' : '/register/')) ?>" class="rc-btn rc-btn-primary rc-btn-lg"><i class="fas fa-rocket"></i> <?= $isLoggedIn ? 'Open Dashboard' : 'Create Free Account' ?></a>
        <?php if (!empty($discord_support)): ?>
          <a href="<?= e($discord_support) ?>" target="_blank" class="rc-btn rc-btn-ghost rc-btn-lg"><i class="fas fa-headset"></i> Support Server</a>
        <?php endif; ?>
      </div>
    </section>

    <section class="rc-stats-grid">
      <div class="rc-stat-card">
        <div class="rc-stat-value"><?= e($servers) ?></div>
        <div class="rc-stat-label">Protected Servers</div>
      </div>
      <div class="rc-stat-card">
        <div class="rc-stat-value"><?= e($users) ?></div>
        <div class="rc-stat-label">Registered Owners</div>
      </div>
      <div class="rc-stat-card">
        <div class="rc-stat-value"><?= e($members) ?></div>
        <div class="rc-stat-label">Verified Members</div>
      </div>
    </section>

    <section id="features" class="rc-features-grid">
      <div class="rc-feature-card">
        <div class="rc-feature-icon"><i class="fas fa-key"></i></div>
        <h3>OAuth2 Backup &amp; Refresh</h3>
        <p>Stores OAuth2 authorization tokens securely and automatically refreshes expired tokens during a <code>/pull</code> recovery.</p>
      </div>
      <div class="rc-feature-card">
        <div class="rc-feature-icon"><i class="fas fa-user-shield"></i></div>
        <h3>Anti-VPN &amp; IP Blacklist</h3>
        <p>Block abusive users by Discord ID or IP address and optionally reject VPN/proxy connections before verification completes.</p>
      </div>
      <div class="rc-feature-card">
        <div class="rc-feature-icon"><i class="fas fa-bolt"></i></div>
        <h3>Rate-Limit Smart Pulls</h3>
        <p>Built-in <code>Retry-After</code> handling and concurrent-pull locks ensure smooth, reliable member restoration.</p>
      </div>
      <div class="rc-feature-card">
        <div class="rc-feature-icon"><i class="fas fa-bell"></i></div>
        <h3>Webhook Logs &amp; 2FA</h3>
        <p>Real-time Discord webhook notifications on verify, VPN block, or opt-out, paired with TOTP 2FA account protection.</p>
      </div>
    </section>
  </main>

  <footer class="rc-footer">
    &copy; <?= date('Y') ?> <?= e($app_name) ?> &bull; <a href="<?= e(app_path('/terms/')) ?>">Terms of Service &amp; Privacy</a>
  </footer>
</body>
</html>
