<?php
include '../includes/connection.php';
include '../includes/functions.php';

if (!empty($_SESSION['username'])) {
    header('Location: ' . app_path('/dashboard/server/settings/'));
    exit();
}

$errMsg = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['login'])) {
    if (!verify_csrf()) {
        $errMsg = 'Invalid security token. Please refresh and try again.';
    } else {
        $username = sanitize($_POST['username'] ?? '');
        $password = (string) ($_POST['password'] ?? '');

        if (!$username || $password === '') {
            $errMsg = 'Please enter both username and password.';
        } else {
            $row = db_fetch_one('SELECT * FROM `users` WHERE `username` = ?', 's', $username);
            if (!$row) {
                $errMsg = 'Account does not exist.';
            } elseif ($row['banned'] !== null) {
                $errMsg = 'Banned: ' . $row['banned'];
            } elseif (!password_verify($password, $row['password'])) {
                $errMsg = 'Password is invalid.';
            } elseif (!empty($row['twofactor'])) {
                $twofactor = sanitize($_POST['twofactor'] ?? '');
                if (empty($twofactor)) {
                    $errMsg = 'Two-factor code is required for this account.';
                } else {
                    require_once '../auth/GoogleAuthenticator.php';
                    $gauth = new GoogleAuthenticator();
                    if (!$gauth->verifyCode($row['googleAuthCode'], $twofactor, 2)) {
                        $errMsg = 'Invalid 2FA code.';
                    }
                }
            }

            if ($errMsg === null) {
                $ip = get_client_ip();
                wh_log($Logs, "**{$row['username']}** logged in from IP `{$ip}`", $app_name . ' Logs');

                session_regenerate_id(true);
                $_SESSION['username'] = $row['username'];
                $_SESSION['email'] = $row['email'];
                $_SESSION['role'] = $row['role'];
                $_SESSION['admin'] = (int) $row['admin'];

                header('Location: ' . app_path('/dashboard/server/settings/'));
                exit();
            }
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= e($app_name) ?> &mdash; Login</title>
  <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
  <script src="<?= e(app_path('/assets/revcord.js')) ?>" defer></script>
</head>
<body class="rc-ambient rc-center-page">
  <div class="rc-auth-card">
    <div class="rc-auth-header">
      <a href="<?= e(app_path('/')) ?>"><img src="<?= e(app_path('/assets/revcord-logo.svg')) ?>" alt="RevCord"></a>
      <h1>Welcome Back</h1>
      <p>Sign in to your <?= e($app_name) ?> dashboard</p>
    </div>

    <?php if ($errMsg !== null): ?>
      <div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span><?= e($errMsg) ?></span></div>
    <?php endif; ?>

    <form method="post">
      <?= csrf_field() ?>
      <div class="rc-form-group">
        <label class="rc-label">Username</label>
        <input class="rc-input" type="text" name="username" placeholder="Enter username" value="<?= e($_POST['username'] ?? '') ?>" required>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Password</label>
        <input class="rc-input" type="password" name="password" placeholder="Enter password" required>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">2FA Code <span style="font-weight:400;color:var(--text-muted);">(if enabled)</span></label>
        <input class="rc-input" type="text" name="twofactor" maxlength="6" placeholder="6-digit authenticator code" autocomplete="one-time-code">
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;font-size:13px;">
        <a href="<?= e(app_path('/register/')) ?>">Create account</a>
        <a href="<?= e(app_path('/forgot/')) ?>">Forgot password?</a>
      </div>

      <button type="submit" name="login" class="rc-btn rc-btn-primary" style="width:100%;">
        <i class="fas fa-sign-in-alt"></i> Login
      </button>
    </form>
  </div>
</body>
</html>
