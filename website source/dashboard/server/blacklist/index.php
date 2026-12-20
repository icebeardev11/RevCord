<?php
include '../../../includes/connection.php';
include '../../../includes/functions.php';

$user = require_auth();
$username = $user['username'];

handle_server_actions($username);
$activeServer = get_active_server($username);

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $activeServer && !empty($activeServer['guildid'])) {
    if (isset($_POST['deleteblack']) || isset($_POST['addblack'])) {
        if (!verify_csrf()) {
            flash_set('error', 'Invalid security token.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
        $guildid = (string) $activeServer['guildid'];

        if (isset($_POST['deleteblack'])) {
            $id = (int) $_POST['deleteblack'];
            $affected = db_execute('DELETE FROM `blacklist` WHERE `id` = ? AND `server` = ?', 'is', $id, $guildid);
            flash_set($affected > 0 ? 'success' : 'error', $affected > 0 ? 'Blacklist entry removed.' : 'Entry not found.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }

        if (isset($_POST['addblack'])) {
            $bUser = trim((string) ($_POST['black_user'] ?? '0'));
            $bIp = trim((string) ($_POST['black_ip'] ?? ''));
            $bReason = sanitize($_POST['black_reason'] ?? '') ?: 'Manual ban';

            if ($bUser === '') {
                $bUser = '0';
            }
            if (!ctype_digit($bUser)) {
                flash_set('error', 'User ID must be numeric (or 0 for IP-only block).');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            if ($bIp === '' && $bUser === '0') {
                flash_set('error', 'Provide a Discord User ID, an IP address, or both.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            if ($bIp !== '' && !filter_var($bIp, FILTER_VALIDATE_IP)) {
                flash_set('error', 'Invalid IP address format.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            if ($bIp === '') {
                $bIp = '0.0.0.0';
            }

            db_execute(
                'INSERT INTO `blacklist` (`user`, `ip`, `server`, `reason`) VALUES (?, ?, ?, ?)',
                'ssss',
                $bUser,
                $bIp,
                $guildid,
                $bReason
            );
            flash_set('success', 'Entry added to blacklist.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
    }
}

render_dashboard_start('Server Blacklist', 'server-blacklist', $user);
render_server_banner($username, $activeServer);

if ($activeServer):
    $guildid = $activeServer['guildid'];
    $entries = !empty($guildid)
        ? db_fetch_all('SELECT * FROM `blacklist` WHERE `server` = ? ORDER BY `id` DESC', 's', (string) $guildid)
        : [];
?>
<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Blacklisted Users &amp; IPs (<?= count($entries) ?>)</h2>
    <?php if (!empty($guildid)): ?>
      <button type="button" class="rc-btn rc-btn-primary rc-btn-sm" data-modal-open="rcAddBlacklistModal"><i class="fas fa-plus"></i> Add Blacklist Entry</button>
    <?php endif; ?>
  </div>

  <?php if (empty($guildid)): ?>
    <div class="rc-alert rc-alert-info"><i class="fas fa-info-circle"></i><span>Configure a Guild ID in <a href="<?= e(app_path('/dashboard/server/settings/')) ?>">Server Settings</a> first.</span></div>
  <?php else: ?>
    <div class="rc-table-tools">
      <input type="search" class="rc-input" style="max-width:280px;" placeholder="Filter blacklist..." data-table-search="rcBlacklistTable">
      <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="RevCord.exportTableCsv('rcBlacklistTable', 'revcord-blacklist.csv')"><i class="fas fa-download"></i> Export CSV</button>
    </div>

    <div class="rc-table-wrap">
      <table id="rcBlacklistTable" class="rc-table">
        <thead>
          <tr>
            <th>User ID</th>
            <th>IP Address</th>
            <th>Reason</th>
            <th style="text-align:right;">Action</th>
          </tr>
        </thead>
        <tbody>
          <?php if (empty($entries)): ?>
            <tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px;">No blacklisted users or IPs for this server.</td></tr>
          <?php else: ?>
            <?php foreach ($entries as $row): ?>
              <tr>
                <td><code><?= e($row['user']) ?></code></td>
                <td><?= e($row['ip']) ?></td>
                <td style="color:var(--text-secondary);"><?= e($row['reason'] ?? '—') ?></td>
                <td style="text-align:right;">
                  <form method="post" style="display:inline;">
                    <?= csrf_field() ?>
                    <button type="submit" name="deleteblack" value="<?= (int) $row['id'] ?>" class="rc-btn rc-btn-danger rc-btn-sm"><i class="fas fa-trash"></i> Remove</button>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          <?php endif; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<?php if (!empty($guildid)): ?>
<div id="rcAddBlacklistModal" class="rc-modal-backdrop">
  <div class="rc-modal">
    <div class="rc-modal-header">
      <h3>Add Blacklist Entry</h3>
      <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
    </div>
    <form method="post">
      <?= csrf_field() ?>
      <div class="rc-form-group">
        <label class="rc-label">Discord User ID <span style="font-weight:400;color:var(--text-muted);">(optional if IP given)</span></label>
        <input class="rc-input" type="text" name="black_user" placeholder="e.g. 123456789012345678">
      </div>
      <div class="rc-form-group">
        <label class="rc-label">IP Address <span style="font-weight:400;color:var(--text-muted);">(optional if User ID given)</span></label>
        <input class="rc-input" type="text" name="black_ip" placeholder="e.g. 203.0.113.5">
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Reason</label>
        <input class="rc-input" type="text" name="black_reason" placeholder="Raider / Alt account">
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button>
        <button type="submit" name="addblack" class="rc-btn rc-btn-danger">Add to Blacklist</button>
      </div>
    </form>
  </div>
</div>
<?php endif; ?>
<?php
endif;
render_dashboard_end();
