<?php
include '../../../includes/connection.php';
include '../../../includes/functions.php';

$user = require_auth();
$username = $user['username'];

handle_server_actions($username);
$activeServer = get_active_server($username);

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $activeServer && !empty($activeServer['guildid'])) {
    if (isset($_POST['deleteuser']) || isset($_POST['banuser'])) {
        if (!verify_csrf()) {
            flash_set('error', 'Invalid security token.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
        $guildid = (string) $activeServer['guildid'];

        if (isset($_POST['deleteuser'])) {
            $targetId = trim((string) $_POST['deleteuser']);
            $affected = db_execute('DELETE FROM `members` WHERE `userid` = ? AND `server` = ?', 'ss', $targetId, $guildid);
            flash_set($affected > 0 ? 'success' : 'error', $affected > 0 ? 'Member removed from backup.' : 'Member not found.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }

        if (isset($_POST['banuser'])) {
            $targetId = trim((string) $_POST['banuser']);
            $member = db_fetch_one('SELECT `ip` FROM `members` WHERE `userid` = ? AND `server` = ?', 'ss', $targetId, $guildid);
            if (!$member) {
                flash_set('error', 'Member not found.');
            } else {
                $ip = !empty($member['ip']) ? $member['ip'] : '0.0.0.0';
                db_execute('INSERT INTO `blacklist` (`user`, `ip`, `server`, `reason`) VALUES (?, ?, ?, ?)', 'ssss', $targetId, $ip, $guildid, 'Banned from dashboard');
                db_execute('DELETE FROM `members` WHERE `userid` = ? AND `server` = ?', 'ss', $targetId, $guildid);
                flash_set('success', 'User and IP added to blacklist.');
            }
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
    }
}

render_dashboard_start('Backed-Up Members', 'server-members', $user);
render_server_banner($username, $activeServer);

if ($activeServer):
    $guildid = $activeServer['guildid'];
    $members = !empty($guildid)
        ? db_fetch_all('SELECT `userid`, `ip`, `verified_at` FROM `members` WHERE `server` = ? ORDER BY `id` DESC', 's', (string) $guildid)
        : [];
?>
<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Verified Members (<?= count($members) ?>)</h2>
  </div>

  <?php if (empty($guildid)): ?>
    <div class="rc-alert rc-alert-info"><i class="fas fa-info-circle"></i><span>Configure a Guild ID in <a href="<?= e(app_path('/dashboard/server/settings/')) ?>">Server Settings</a> first to start backing up members.</span></div>
  <?php else: ?>
    <div class="rc-table-tools">
      <input type="search" class="rc-input" style="max-width:280px;" placeholder="Search by User ID or IP..." data-table-search="rcMembersTable">
      <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="RevCord.exportTableCsv('rcMembersTable', 'revcord-members.csv')"><i class="fas fa-download"></i> Export CSV</button>
    </div>

    <div class="rc-table-wrap">
      <table id="rcMembersTable" class="rc-table">
        <thead>
          <tr>
            <th>Discord User ID</th>
            <th>Last IP</th>
            <th>Verified At</th>
            <th style="text-align:right;">Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php if (empty($members)): ?>
            <tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px;">No verified members yet. Share your verify link above to back up members!</td></tr>
          <?php else: ?>
            <?php foreach ($members as $m): ?>
              <tr>
                <td><code><?= e($m['userid']) ?></code></td>
                <td><?= e($m['ip'] ?? 'N/A') ?></td>
                <td style="color:var(--text-secondary);"><?= e($m['verified_at'] ?? '') ?></td>
                <td style="text-align:right;">
                  <div class="rc-dropdown">
                    <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-dropdown-toggle>Manage <i class="fas fa-chevron-down" style="font-size:11px;"></i></button>
                    <div class="rc-dropdown-menu">
                      <form method="post">
                        <?= csrf_field() ?>
                        <button type="submit" name="deleteuser" value="<?= e($m['userid']) ?>" class="rc-dropdown-item"><i class="fas fa-trash"></i> Remove Member</button>
                        <button type="submit" name="banuser" value="<?= e($m['userid']) ?>" class="rc-dropdown-item" style="color:var(--danger);"><i class="fas fa-ban"></i> Blacklist User &amp; IP</button>
                      </form>
                    </div>
                  </div>
                </td>
              </tr>
            <?php endforeach; ?>
          <?php endif; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
<?php
endif;
render_dashboard_end();
