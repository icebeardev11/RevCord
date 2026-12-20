<?php
include '../../../includes/connection.php';
include '../../../includes/functions.php';

$user = require_auth();
$username = $user['username'];

handle_server_actions($username);
$activeServer = get_active_server($username);

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['updatesettings']) && $activeServer) {
    if (!verify_csrf()) {
        flash_set('error', 'Invalid security token.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    $guildid = trim((string) ($_POST['serv'] ?? ''));
    $roleid = trim((string) ($_POST['rol'] ?? ''));
    $serverico = trim((string) ($_POST['ico'] ?? ''));
    $redirect = trim((string) ($_POST['redirect'] ?? ''));
    $wh = trim((string) ($_POST['wh'] ?? ''));
    $vpncheck = (($_POST['vpncheck'] ?? '0') === '1') ? 1 : 0;

    if (!ctype_digit($guildid) || strlen($guildid) < 17 || strlen($guildid) > 20) {
        flash_set('error', 'Guild/Server ID must be a valid 17-20 digit Discord snowflake.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if ($roleid !== '' && (!ctype_digit($roleid) || strlen($roleid) < 17 || strlen($roleid) > 20)) {
        flash_set('error', 'Role ID must be a valid 17-20 digit Discord snowflake (or leave blank).');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if ($serverico === '') {
        $serverico = '/assets/default-avatar.svg';
    } elseif (!is_valid_http_url($serverico) && !str_starts_with($serverico, '/assets/')) {
        flash_set('error', 'Server icon must be a valid http/https URL.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if ($redirect !== '' && !is_valid_http_url($redirect)) {
        flash_set('error', 'Redirect URL must be a valid http/https URL.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if ($wh !== '' && !is_valid_http_url($wh)) {
        flash_set('error', 'Webhook URL must be a valid http/https URL.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    $dup = db_fetch_one('SELECT `id` FROM `servers` WHERE `guildid` = ? AND `id` != ?', 'si', $guildid, (int) $activeServer['id']);
    if ($dup) {
        flash_set('error', 'Another server already registered that Guild ID.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    $oldGuildId = $activeServer['guildid'];
    $roleParam = $roleid !== '' ? $roleid : null;
    $redirectParam = $redirect !== '' ? $redirect : null;
    $whParam = $wh !== '' ? $wh : null;

    db_execute(
        'UPDATE `servers` SET `guildid` = ?, `roleid` = ?, `pic` = ?, `redirecturl` = ?, `webhook` = ?, `vpncheck` = ? WHERE `id` = ? AND `owner` = ?',
        'sssssiis',
        $guildid,
        $roleParam,
        $serverico,
        $redirectParam,
        $whParam,
        $vpncheck,
        (int) $activeServer['id'],
        $username
    );

    if (!empty($oldGuildId) && $oldGuildId !== $guildid) {
        db_execute('UPDATE `members` SET `server` = ? WHERE `server` = ?', 'ss', $guildid, (string) $oldGuildId);
        db_execute('UPDATE `blacklist` SET `server` = ? WHERE `server` = ?', 'ss', $guildid, (string) $oldGuildId);
    }

    $_SESSION['serverid'] = $guildid;
    wh_log($Logs, "**{$username}** updated settings for **{$activeServer['name']}** (Guild `{$guildid}`)", $app_name . ' Logs');
    flash_set('success', 'Server settings saved!');
    header('Location: ' . $_SERVER['REQUEST_URI']);
    exit();
}

render_dashboard_start('Server Settings', 'server-settings', $user);
render_server_banner($username, $activeServer);

if ($activeServer):
?>
<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Discord &amp; Security Configuration</h2>
  </div>
  <form method="post">
    <?= csrf_field() ?>
    <div class="rc-form-grid">
      <div class="rc-form-group">
        <label class="rc-label">Discord Guild (Server) ID</label>
        <input class="rc-input" name="serv" type="text" inputmode="numeric" pattern="[0-9]{17,20}" value="<?= e($activeServer['guildid'] ?? '') ?>" placeholder="e.g. 123456789012345678" required>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Verified Role ID <span style="font-weight:400;color:var(--text-muted);">(optional)</span></label>
        <input class="rc-input" name="rol" type="text" inputmode="numeric" pattern="[0-9]{17,20}" value="<?= e($activeServer['roleid'] ?? '') ?>" placeholder="Role ID granted upon verification">
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Server Icon URL</label>
        <input class="rc-input" name="ico" type="text" value="<?= e($activeServer['pic'] ?? '/assets/default-avatar.svg') ?>" placeholder="https://...">
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Post-Verify Redirect URL <span style="font-weight:400;color:var(--text-muted);">(optional)</span></label>
        <input class="rc-input" name="redirect" type="url" value="<?= e($activeServer['redirecturl'] ?? '') ?>" placeholder="https://discord.gg/...">
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Discord Webhook URL <span style="font-weight:400;color:var(--text-muted);">(optional)</span></label>
        <input class="rc-input" name="wh" type="url" value="<?= e($activeServer['webhook'] ?? '') ?>" placeholder="https://discord.com/api/webhooks/...">
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Anti-VPN / Proxy Check</label>
        <select name="vpncheck" class="rc-select">
          <option value="0" <?= ((int) $activeServer['vpncheck'] === 0) ? 'selected' : '' ?>>Disabled</option>
          <option value="1" <?= ((int) $activeServer['vpncheck'] === 1) ? 'selected' : '' ?>>Enabled (Block VPNs via proxycheck.io)</option>
        </select>
      </div>
    </div>
    <button type="submit" name="updatesettings" class="rc-btn rc-btn-primary"><i class="fas fa-save"></i> Save Server Settings</button>
  </form>
</div>
<?php
endif;
render_dashboard_end();
