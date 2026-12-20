<?php
include '../../../includes/connection.php';
include '../../../includes/functions.php';

$user = require_auth();
$username = $user['username'];

require_once '../../../auth/GoogleAuthenticator.php';
$gauth = new GoogleAuthenticator();

$showEnableQr = null;
$showDisable2fa = false;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf()) {
        flash_set('error', 'Invalid security token. Please try again.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['updatesettings'])) {
        $pw = (string) ($_POST['pw'] ?? '');
        $newEmail = trim((string) ($_POST['email'] ?? ''));
        $newUsername = sanitize($_POST['username'] ?? '');
        $darkmode = (($_POST['darkmode'] ?? 'Enabled') === 'Enabled') ? 0 : 1;

        db_execute('UPDATE `users` SET `darkmode` = ? WHERE `username` = ?', 'is', $darkmode, $username);

        if ($newEmail !== '' && $newEmail !== $user['email']) {
            if (!filter_var($newEmail, FILTER_VALIDATE_EMAIL)) {
                flash_set('error', 'Invalid email address.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            $dupEmail = db_fetch_one('SELECT `id` FROM `users` WHERE `email` = ? AND `username` != ?', 'ss', $newEmail, $username);
            if ($dupEmail) {
                flash_set('error', 'Another account is already using that email.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            if (db_execute('UPDATE `users` SET `email` = ? WHERE `username` = ?', 'ss', $newEmail, $username) > 0) {
                wh_log($Logs, "**{$username}** changed email from `{$user['email']}` to `{$newEmail}`", $app_name . ' Logs');
                $_SESSION['email'] = $newEmail;
            }
        }

        if (!empty($newUsername) && $newUsername !== $username) {
            if (strlen($newUsername) < 3 || strlen($newUsername) > 32 || !preg_match('/^[a-zA-Z0-9_-]+$/', $newUsername)) {
                flash_set('error', 'Username must be 3-32 characters (letters, numbers, - or _).');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            $dupUser = db_fetch_one('SELECT `id` FROM `users` WHERE `username` = ?', 's', $newUsername);
            if ($dupUser) {
                flash_set('error', 'Another account already uses that username.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            if (db_execute('UPDATE `users` SET `username` = ? WHERE `username` = ?', 'ss', $newUsername, $username) > 0) {
                db_execute('UPDATE `servers` SET `owner` = ? WHERE `owner` = ?', 'ss', $newUsername, $username);
                wh_log($Logs, "**{$username}** changed username to **{$newUsername}**", $app_name . ' Logs');
                $_SESSION['username'] = $newUsername;
                $username = $newUsername;
            }
        }

        if ($pw !== '') {
            if (strlen($pw) < 6) {
                flash_set('error', 'New password must be at least 6 characters.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            $hash = password_hash($pw, PASSWORD_BCRYPT);
            db_execute('UPDATE `users` SET `password` = ? WHERE `username` = ?', 'ss', $hash, $username);
        }

        flash_set('success', 'Account settings updated!');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['method_2factor'])) {
        $secret = $gauth->createSecret();
        db_execute('UPDATE `users` SET `googleAuthCode` = ? WHERE `username` = ?', 'ss', $secret, $username);
        $showEnableQr = [
            'secret' => $secret,
            'qr' => $gauth->getQRCodeGoogleUrl($username, $secret, $app_name),
            'uri' => $gauth->getOtpAuthUri($username, $secret, $app_name),
        ];
    }

    if (isset($_POST['method_2factor_disable'])) {
        $showDisable2fa = true;
    }

    if (isset($_POST['submit_code'])) {
        $code = sanitize($_POST['scan_code'] ?? '');
        $fresh = db_fetch_one('SELECT `googleAuthCode` FROM `users` WHERE `username` = ?', 's', $username);
        if (!$code || !$fresh || empty($fresh['googleAuthCode'])) {
            flash_set('error', 'Please enter the 6-digit authenticator code.');
        } elseif ($gauth->verifyCode($fresh['googleAuthCode'], $code, 2)) {
            db_execute('UPDATE `users` SET `twofactor` = 1 WHERE `username` = ?', 's', $username);
            flash_set('success', 'Two-factor authentication enabled!');
        } else {
            flash_set('error', 'Incorrect 2FA code.');
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['submit_code_disable'])) {
        $code = sanitize($_POST['scan_code'] ?? '');
        $fresh = db_fetch_one('SELECT `googleAuthCode` FROM `users` WHERE `username` = ?', 's', $username);
        if (!$code || !$fresh || empty($fresh['googleAuthCode'])) {
            flash_set('error', 'Please enter the 6-digit authenticator code.');
        } elseif ($gauth->verifyCode($fresh['googleAuthCode'], $code, 2)) {
            db_execute('UPDATE `users` SET `twofactor` = 0 WHERE `username` = ?', 's', $username);
            flash_set('success', 'Two-factor authentication disabled.');
        } else {
            flash_set('error', 'Incorrect 2FA code.');
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }
}

$darkmodeLabel = ((int) $user['darkmode'] === 0) ? 'Enabled' : 'Disabled';
$twofactor = (int) $user['twofactor'];

render_dashboard_start('Account & 2FA Settings', 'account-settings', $user);
?>
<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Profile &amp; Preferences</h2>
    <span class="rc-badge rc-badge-info"><?= e(strtoupper($user['role'])) ?></span>
  </div>

  <form method="post">
    <?= csrf_field() ?>
    <div class="rc-form-grid">
      <div class="rc-form-group">
        <label class="rc-label">Current Username</label>
        <input class="rc-input" type="text" value="<?= e($user['username']) ?>" readonly>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Dark Mode</label>
        <select class="rc-select" name="darkmode">
          <option value="Enabled" <?= $darkmodeLabel === 'Enabled' ? 'selected' : '' ?>>Enabled (Dark Obsidian)</option>
          <option value="Disabled" <?= $darkmodeLabel === 'Disabled' ? 'selected' : '' ?>>Disabled (Light)</option>
        </select>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">New Password</label>
        <input class="rc-input" type="password" name="pw" minlength="6" placeholder="Leave blank to keep current password">
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Email Address</label>
        <input class="rc-input" type="email" name="email" value="<?= e($user['email']) ?>" placeholder="Change email address">
      </div>
      <div class="rc-form-group" style="grid-column:1 / -1;">
        <label class="rc-label">Change Username</label>
        <input class="rc-input" type="text" name="username" pattern="[A-Za-z0-9_-]{3,32}" placeholder="Leave blank to keep current username">
        <div class="rc-help">Warning: Changing your username also changes your verification links (<code>/verify/{username}/{server}</code>).</div>
      </div>
    </div>

    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;">
      <button type="submit" name="updatesettings" class="rc-btn rc-btn-primary"><i class="fas fa-check"></i> Save Changes</button>
      <?php if ($twofactor === 0): ?>
        <button type="submit" name="method_2factor" class="rc-btn rc-btn-ghost"><i class="fas fa-lock"></i> Enable 2FA</button>
      <?php else: ?>
        <button type="submit" name="method_2factor_disable" class="rc-btn rc-btn-danger"><i class="fas fa-unlock"></i> Disable 2FA</button>
      <?php endif; ?>
    </div>
  </form>
</div>

<?php if ($showEnableQr !== null): ?>
<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Complete 2FA Setup</h2>
  </div>
  <div style="display:flex;flex-wrap:wrap;gap:24px;align-items:center;">
    <img src="<?= e($showEnableQr['qr']) ?>" alt="2FA QR Code" style="width:180px;height:180px;border-radius:12px;background:#fff;padding:8px;" onerror="this.style.display='none'">
    <div style="flex:1;min-width:240px;">
      <p style="margin-top:0;color:var(--text-secondary);">Scan the QR code in Google Authenticator, Authy, or Bitwarden &mdash; or enter this manual secret key:</p>
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:16px;">
        <code class="rc-verify-pill"><?= e($showEnableQr['secret']) ?></code>
        <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="RevCord.copyText(<?= e(json_encode($showEnableQr['secret'])) ?>)">Copy Key</button>
      </div>
      <form method="post" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
        <?= csrf_field() ?>
        <input class="rc-input" style="max-width:220px;" type="text" name="scan_code" maxlength="6" placeholder="6-digit code" required>
        <button type="submit" name="submit_code" class="rc-btn rc-btn-primary">Verify &amp; Activate</button>
      </form>
    </div>
  </div>
</div>
<?php endif; ?>

<?php if ($showDisable2fa): ?>
<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Disable Two-Factor Authentication</h2>
  </div>
  <form method="post" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
    <?= csrf_field() ?>
    <input class="rc-input" style="max-width:240px;" type="text" name="scan_code" maxlength="6" placeholder="Enter current 6-digit 2FA code" required>
    <button type="submit" name="submit_code_disable" class="rc-btn rc-btn-danger">Confirm Disable</button>
  </form>
</div>
<?php endif; ?>
<?php
render_dashboard_end();
