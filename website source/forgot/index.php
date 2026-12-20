<?php
include '../includes/connection.php';
include '../includes/functions.php';

if (!empty($_SESSION['username'])) {
    header('Location: ' . app_path('/dashboard/server/settings/'));
    exit();
}

$errMsg = null;
$okMsg = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['reset'])) {
    if (!verify_csrf()) {
        $errMsg = 'Invalid security token. Please refresh and try again.';
    } elseif (!verify_recaptcha($_POST['recaptcha_response'] ?? null)) {
        $errMsg = 'Human verification failed.';
    } else {
        $email = trim((string) ($_POST['email'] ?? ''));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errMsg = 'Please enter a valid email address.';
        } elseif (empty($mailjet_public_key) || empty($mailjet_private_key)) {
            $errMsg = 'Password reset email service (Mailjet) is not configured in .env yet.';
        } else {
            $user = db_fetch_one('SELECT `id`, `username` FROM `users` WHERE `email` = ?', 's', $email);
            if (!$user) {
                $errMsg = 'No account found with that email.';
            } else {
                $newPass = bin2hex(random_bytes(8));
                $newPassHashed = password_hash($newPass, PASSWORD_BCRYPT);
                $un = $user['username'];

                $htmlContent = '<html><body>'
                    . '<h2>' . e($app_name) . ' Password Reset</h2>'
                    . '<p>Your temporary password is: <b>' . e($newPass) . '</b></p>'
                    . '<p>Your username is: <b>' . e($un) . '</b></p>'
                    . '<p>Please log in and change your password immediately.</p>'
                    . '</body></html>';

                $payload = json_encode([
                    'Messages' => [[
                        'From' => ['Email' => $mail_from_email, 'Name' => $mail_from_name],
                        'To' => [['Email' => $email, 'Name' => $un]],
                        'Subject' => $app_name . ' - Password Reset',
                        'HTMLPart' => $htmlContent,
                    ]],
                ]);

                $ch = curl_init('https://api.mailjet.com/v3.1/send');
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($ch, CURLOPT_POST, true);
                curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
                curl_setopt($ch, CURLOPT_USERPWD, $mailjet_public_key . ':' . $mailjet_private_key);
                curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
                curl_setopt($ch, CURLOPT_TIMEOUT, 12);
                curl_exec($ch);
                $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
                curl_close($ch);

                if ($httpCode >= 200 && $httpCode < 300) {
                    db_execute('UPDATE `users` SET `password` = ? WHERE `id` = ?', 'si', $newPassHashed, (int) $user['id']);
                    $okMsg = 'Temporary password sent! Please check your inbox and spam folder.';
                } else {
                    $errMsg = 'Failed to send reset email (Mailjet HTTP ' . $httpCode . ').';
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
  <title><?= e($app_name) ?> &mdash; Forgot Password</title>
  <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
  <?php if (!empty($recaptcha_site_key) && !empty($recaptcha_secret_key)): ?>
    <script src="https://www.google.com/recaptcha/api.js?render=<?= e($recaptcha_site_key) ?>"></script>
    <script>
      grecaptcha.ready(function () {
        grecaptcha.execute(<?= json_encode($recaptcha_site_key) ?>, { action: 'forgot' }).then(function (token) {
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
      <h1>Reset Password</h1>
      <p>Enter your account email to receive a temporary password</p>
    </div>

    <?php if ($errMsg !== null): ?>
      <div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span><?= e($errMsg) ?></span></div>
    <?php endif; ?>
    <?php if ($okMsg !== null): ?>
      <div class="rc-alert rc-alert-success"><i class="fas fa-check-circle"></i><span><?= e($okMsg) ?></span></div>
    <?php endif; ?>

    <form method="post">
      <?= csrf_field() ?>
      <input type="hidden" name="recaptcha_response" id="recaptchaResponse">
      <div class="rc-form-group">
        <label class="rc-label">Email Address</label>
        <input class="rc-input" type="email" name="email" placeholder="you@example.com" required>
      </div>
      <button type="submit" name="reset" class="rc-btn rc-btn-primary" style="width:100%;">
        <i class="fas fa-paper-plane"></i> Send Reset Email
      </button>
      <div style="text-align:center;margin-top:16px;font-size:13px;">
        <a href="<?= e(app_path('/login/')) ?>">Back to Login</a>
      </div>
    </form>
  </div>
</body>
</html>
