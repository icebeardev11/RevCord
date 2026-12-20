<?php
include '../includes/connection.php';
include '../includes/functions.php';

if (!empty($_SESSION['username'])) {
    header('Location: ' . app_path('/dashboard/server/settings/'));
    exit();
}

$errMsg = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['register'])) {
    if (!verify_csrf()) {
        $errMsg = 'Invalid security token. Please refresh and try again.';
    } elseif (!verify_recaptcha($_POST['recaptcha_response'] ?? null)) {
        $errMsg = 'Human verification failed. Please try again.';
    } else {
        $username = sanitize($_POST['username'] ?? '');
        $email = trim((string) ($_POST['email'] ?? ''));
        $password = (string) ($_POST['password'] ?? '');

        if (!$username || strlen($username) < 3 || strlen($username) > 32 || !preg_match('/^[a-zA-Z0-9_-]+$/', $username)) {
            $errMsg = 'Username must be 3-32 characters (letters, numbers, - or _ only).';
        } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errMsg = 'Please enter a valid email address.';
        } elseif (strlen($password) < 6) {
            $errMsg = 'Password must be at least 6 characters long.';
        } else {
            $existingUser = db_fetch_one('SELECT id FROM `users` WHERE `username` = ?', 's', $username);
            if ($existingUser) {
                $errMsg = 'Username is already taken.';
            } else {
                $existingEmail = db_fetch_one('SELECT id FROM `users` WHERE `email` = ?', 's', $email);
                if ($existingEmail) {
                    $errMsg = 'An account with this email already exists.';
                } else {
                    $pass_encrypted = password_hash($password, PASSWORD_BCRYPT);
                    $inserted = db_execute(
                        'INSERT INTO `users` (`username`, `email`, `password`, `role`) VALUES (?, ?, ?, ?)',
                        'ssss',
                        $username,
                        $email,
                        $pass_encrypted,
                        'member'
                    );
                    if ($inserted > 0) {
                        session_regenerate_id(true);
                        $_SESSION['username'] = $username;
                        $_SESSION['email'] = $email;
                        $_SESSION['role'] = 'member';
                        $_SESSION['admin'] = 0;

                        wh_log($Logs, "New user registered: **{$username}** from IP `" . get_client_ip() . "`", $app_name . ' Logs');
                        flash_set('success', 'Welcome to ' . $app_name . '! Create your first server below.');
                        header('Location: ' . app_path('/dashboard/server/settings/'));
                        exit();
                    }
                    $errMsg = 'Registration failed due to a database error.';
                }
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
  <title><?= e($app_name) ?> &mdash; Register</title>
  <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
  <?php if (!empty($recaptcha_site_key) && !empty($recaptcha_secret_key)): ?>
    <script src="https://www.google.com/recaptcha/api.js?render=<?= e($recaptcha_site_key) ?>"></script>
    <script>
      grecaptcha.ready(function () {
        grecaptcha.execute(<?= json_encode($recaptcha_site_key) ?>, { action: 'register' }).then(function (token) {
          var el = document.getElementById('recaptchaResponse');
          if (el) el.value = token;
        });
      });
    </script>
  <?php endif; ?>
</head>
<body class="rc-ambient rc-center-page">
  <div class="rc-auth-card">
    <div class="rc-auth-header">
      <a href="<?= e(app_path('/')) ?>"><img src="<?= e(app_path('/assets/revcord-logo.svg')) ?>" alt="RevCord"></a>
      <h1>Create Account</h1>
      <p>Protect your Discord community with <?= e($app_name) ?></p>
    </div>

    <?php if ($errMsg !== null): ?>
      <div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span><?= e($errMsg) ?></span></div>
    <?php endif; ?>

    <form method="post">
      <?= csrf_field() ?>
      <input type="hidden" name="recaptcha_response" id="recaptchaResponse">
      <div class="rc-form-group">
        <label class="rc-label">Username</label>
        <input class="rc-input" type="text" name="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9_-]+" placeholder="e.g. alex_admin" value="<?= e($_POST['username'] ?? '') ?>" required>
        <div class="rc-help">Used in your verify links (letters, numbers, - and _ only).</div>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Email</label>
        <input class="rc-input" type="email" name="email" placeholder="you@example.com" value="<?= e($_POST['email'] ?? '') ?>" required>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Password</label>
        <input class="rc-input" type="password" name="password" minlength="6" placeholder="Minimum 6 characters" required>
      </div>

      <p style="font-size:12.5px;color:var(--text-muted);margin:0 0 16px;">
        By registering you agree to our <a href="<?= e(app_path('/terms/')) ?>" target="_blank">Terms of Service &amp; Privacy Policy</a>.
      </p>

      <button type="submit" name="register" class="rc-btn rc-btn-primary" style="width:100%;">
        <i class="fas fa-user-plus"></i> Register
      </button>

      <div style="text-align:center;margin-top:16px;font-size:13px;">
        Already have an account? <a href="<?= e(app_path('/login/')) ?>">Login</a>
      </div>
    </form>
  </div>
</body>
</html>
