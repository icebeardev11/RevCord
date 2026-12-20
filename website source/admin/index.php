<?php
include '../includes/connection.php';
include '../includes/functions.php';

$user = require_auth();
$adminUser = $user['username'];

if (empty($user['admin'])) {
    http_response_code(403);
    ?>
    <!DOCTYPE html>
    <html lang="en" data-theme="dark">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title><?= e($app_name) ?> &mdash; Access Denied</title>
      <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
      <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
      <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
    </head>
    <body class="rc-ambient rc-center-page">
      <div class="rc-auth-card" style="text-align:center;">
        <div style="font-size:36px;color:var(--danger);margin-bottom:12px;"><i class="fas fa-shield-alt"></i></div>
        <h1 style="margin:0 0 8px;font-size:24px;">Admin Access Required</h1>
        <p style="color:var(--text-secondary);margin:0 0 20px;">You do not have permission to view this panel.</p>
        <a href="<?= e(app_path('/dashboard/server/settings/')) ?>" class="rc-btn rc-btn-primary">Back to Dashboard</a>
      </div>
    </body>
    </html>
    <?php
    exit();
}

$editingUser = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf()) {
        flash_set('error', 'Invalid security token.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['banserver'])) {
        $guild = trim((string) ($_POST['server'] ?? ''));
        $reason = sanitize($_POST['reason'] ?? '') ?: 'Policy violation';
        if (!ctype_digit($guild)) {
            flash_set('error', 'Guild ID must be numeric.');
        } else {
            db_execute('UPDATE `servers` SET `banned` = ? WHERE `guildid` = ?', 'ss', $reason, $guild);
            db_execute('INSERT INTO `banned` (`server`, `reason`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `reason` = VALUES(`reason`)', 'ss', $guild, $reason);
            wh_log($AdminLogs, "Admin **{$adminUser}** banned server `{$guild}` for: `{$reason}`", $app_name . ' Admin');
            flash_set('success', "Server {$guild} banned.");
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['unbanserver'])) {
        $guild = trim((string) ($_POST['unbanserver'] ?? ''));
        db_execute('UPDATE `servers` SET `banned` = NULL WHERE `guildid` = ?', 's', $guild);
        db_execute('DELETE FROM `banned` WHERE `server` = ?', 's', $guild);
        wh_log($AdminLogs, "Admin **{$adminUser}** unbanned server `{$guild}`", $app_name . ' Admin');
        flash_set('success', "Server {$guild} unbanned.");
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['banacc'])) {
        $target = sanitize($_POST['acc'] ?? '');
        $reason = sanitize($_POST['reason'] ?? '') ?: 'Terms violation';
        if ($target === $adminUser) {
            flash_set('error', 'You cannot ban your own account.');
        } elseif ($target) {
            db_execute('UPDATE `users` SET `banned` = ? WHERE `username` = ?', 'ss', $reason, $target);
            wh_log($AdminLogs, "Admin **{$adminUser}** banned user **{$target}** for: `{$reason}`", $app_name . ' Admin');
            flash_set('success', "User {$target} banned.");
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['unbanacc'])) {
        $target = sanitize($_POST['unbanacc'] ?? '');
        if ($target) {
            db_execute('UPDATE `users` SET `banned` = NULL WHERE `username` = ?', 's', $target);
            wh_log($AdminLogs, "Admin **{$adminUser}** unbanned user **{$target}**", $app_name . ' Admin');
            flash_set('success', "User {$target} unbanned.");
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['editacc'])) {
        $target = sanitize($_POST['editacc'] ?? '');
        if ($target) {
            $editingUser = db_fetch_one('SELECT * FROM `users` WHERE `username` = ?', 's', $target);
        }
    }

    if (isset($_POST['saveacc'])) {
        $target = sanitize($_POST['saveacc'] ?? '');
        $email = trim((string) ($_POST['email'] ?? ''));
        $role = sanitize($_POST['role'] ?? 'member');
        $totp = (($_POST['totp'] ?? '0') === '1') ? 1 : 0;
        $makeAdmin = (($_POST['is_admin'] ?? '0') === '1') ? 1 : 0;

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            flash_set('error', 'Invalid email address.');
        } elseif (!in_array($role, ['member', 'premium', 'admin', 'free'], true)) {
            flash_set('error', 'Invalid role.');
        } else {
            db_execute(
                'UPDATE `users` SET `email` = ?, `role` = ?, `twofactor` = ?, `admin` = ? WHERE `username` = ?',
                'ssiis',
                $email,
                $role,
                $totp,
                $makeAdmin,
                $target
            );
            wh_log($AdminLogs, "Admin **{$adminUser}** updated **{$target}** (role=`{$role}`, 2FA=`{$totp}`, admin=`{$makeAdmin}`)", $app_name . ' Admin');
            flash_set('success', "Updated account {$target}.");
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }
}

$searchQuery = trim((string) ($_GET['q'] ?? ''));
if ($searchQuery !== '') {
    $like = '%' . $searchQuery . '%';
    $users = db_fetch_all('SELECT * FROM `users` WHERE `username` LIKE ? OR `email` LIKE ? ORDER BY `id` DESC LIMIT 100', 'ss', $like, $like);
} else {
    $users = db_fetch_all('SELECT * FROM `users` ORDER BY `id` DESC LIMIT 50');
}

$servers = db_fetch_all('SELECT * FROM `servers` ORDER BY `id` DESC LIMIT 50');

render_dashboard_start('Admin Panel', 'admin', $user);
?>
<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Users Management</h2>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <form method="get" style="display:flex;gap:8px;">
        <input class="rc-input" type="search" name="q" value="<?= e($searchQuery) ?>" placeholder="Search username or email...">
        <button type="submit" class="rc-btn rc-btn-primary rc-btn-sm"><i class="fas fa-search"></i> Search</button>
        <?php if ($searchQuery !== ''): ?>
          <a href="<?= e(app_path('/admin/')) ?>" class="rc-btn rc-btn-ghost rc-btn-sm">Reset</a>
        <?php endif; ?>
      </form>
      <button type="button" class="rc-btn rc-btn-danger rc-btn-sm" data-modal-open="rcBanServerModal"><i class="fas fa-ban"></i> Ban Guild ID</button>
    </div>
  </div>

  <div class="rc-table-wrap">
    <table class="rc-table">
      <thead>
        <tr>
          <th>Username</th>
          <th>Email</th>
          <th>Role</th>
          <th>Admin</th>
          <th>Status</th>
          <th>2FA</th>
          <th style="text-align:right;">Manage</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($users as $row): ?>
          <tr>
            <td><strong><?= e($row['username']) ?></strong></td>
            <td><?= e($row['email']) ?></td>
            <td><span class="rc-badge rc-badge-info"><?= e($row['role']) ?></span></td>
            <td><?= !empty($row['admin']) ? '<span class="rc-badge rc-badge-success">Yes</span>' : '<span class="rc-badge rc-badge-neutral">No</span>' ?></td>
            <td><?= $row['banned'] !== null ? '<span class="rc-badge rc-badge-danger">Banned</span>' : '<span class="rc-badge rc-badge-success">Active</span>' ?></td>
            <td><?= !empty($row['twofactor']) ? 'On' : 'Off' ?></td>
            <td style="text-align:right;">
              <div class="rc-dropdown">
                <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-dropdown-toggle>Manage <i class="fas fa-chevron-down" style="font-size:11px;"></i></button>
                <div class="rc-dropdown-menu">
                  <button type="button" class="rc-dropdown-item" onclick="openBanUserModal(<?= e(json_encode($row['username'])) ?>)" style="color:var(--danger);"><i class="fas fa-ban"></i> Ban User</button>
                  <form method="post">
                    <?= csrf_field() ?>
                    <button type="submit" name="unbanacc" value="<?= e($row['username']) ?>" class="rc-dropdown-item"><i class="fas fa-check"></i> Unban User</button>
                    <button type="submit" name="editacc" value="<?= e($row['username']) ?>" class="rc-dropdown-item"><i class="fas fa-edit"></i> Edit User</button>
                  </form>
                </div>
              </div>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>

<div class="rc-card">
  <div class="rc-card-header">
    <h2 class="rc-card-title">Servers Overview (Latest 50)</h2>
  </div>
  <div class="rc-table-wrap">
    <table class="rc-table">
      <thead>
        <tr>
          <th>Owner</th>
          <th>Slug Name</th>
          <th>Guild ID</th>
          <th>VPN Check</th>
          <th>Status</th>
          <th style="text-align:right;">Action</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($servers as $srv): ?>
          <tr>
            <td><?= e($srv['owner']) ?></td>
            <td><?= e($srv['name']) ?></td>
            <td><code><?= e($srv['guildid'] ?? 'Not set') ?></code></td>
            <td><?= !empty($srv['vpncheck']) ? 'On' : 'Off' ?></td>
            <td><?= $srv['banned'] !== null ? '<span class="rc-badge rc-badge-danger">' . e($srv['banned']) . '</span>' : '<span class="rc-badge rc-badge-success">Active</span>' ?></td>
            <td style="text-align:right;">
              <?php if (!empty($srv['guildid']) && $srv['banned'] !== null): ?>
                <form method="post" style="display:inline;">
                  <?= csrf_field() ?>
                  <button type="submit" name="unbanserver" value="<?= e($srv['guildid']) ?>" class="rc-btn rc-btn-primary rc-btn-sm">Unban</button>
                </form>
              <?php elseif (!empty($srv['guildid'])): ?>
                <button type="button" class="rc-btn rc-btn-danger rc-btn-sm" onclick="openBanServerModal(<?= e(json_encode($srv['guildid'])) ?>)">Ban</button>
              <?php endif; ?>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>

<!-- Ban User Modal -->
<div id="rcBanUserModal" class="rc-modal-backdrop">
  <div class="rc-modal">
    <div class="rc-modal-header">
      <h3>Ban Account</h3>
      <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
    </div>
    <form method="post">
      <?= csrf_field() ?>
      <input type="hidden" id="rcBanUsername" name="acc">
      <div class="rc-form-group">
        <label class="rc-label">Ban Reason</label>
        <input type="text" name="reason" class="rc-input" placeholder="Reason for ban" required>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button>
        <button type="submit" name="banacc" class="rc-btn rc-btn-danger">Confirm Ban</button>
      </div>
    </form>
  </div>
</div>

<!-- Ban Server Modal -->
<div id="rcBanServerModal" class="rc-modal-backdrop">
  <div class="rc-modal">
    <div class="rc-modal-header">
      <h3>Ban Guild ID</h3>
      <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
    </div>
    <form method="post">
      <?= csrf_field() ?>
      <div class="rc-form-group">
        <label class="rc-label">Guild ID</label>
        <input type="text" id="rcBanGuildInput" name="server" pattern="[0-9]{17,20}" class="rc-input" placeholder="123456789012345678" required>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Ban Reason</label>
        <input type="text" name="reason" class="rc-input" value="Terms violation" required>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button>
        <button type="submit" name="banserver" class="rc-btn rc-btn-danger">Ban Server</button>
      </div>
    </form>
  </div>
</div>

<?php if ($editingUser): ?>
<div id="rcEditUserModal" class="rc-modal-backdrop open">
  <div class="rc-modal">
    <div class="rc-modal-header">
      <h3>Edit Account: <?= e($editingUser['username']) ?></h3>
      <a href="<?= e(app_path('/admin/')) ?>" class="rc-modal-close">&times;</a>
    </div>
    <form method="post">
      <?= csrf_field() ?>
      <div class="rc-form-group">
        <label class="rc-label">Email</label>
        <input type="email" name="email" class="rc-input" value="<?= e($editingUser['email']) ?>" required>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Role</label>
        <select name="role" class="rc-select">
          <option value="member" <?= $editingUser['role'] === 'member' ? 'selected' : '' ?>>member</option>
          <option value="premium" <?= $editingUser['role'] === 'premium' ? 'selected' : '' ?>>premium</option>
          <option value="admin" <?= $editingUser['role'] === 'admin' ? 'selected' : '' ?>>admin</option>
        </select>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Admin Access</label>
        <select name="is_admin" class="rc-select">
          <option value="0" <?= empty($editingUser['admin']) ? 'selected' : '' ?>>No</option>
          <option value="1" <?= !empty($editingUser['admin']) ? 'selected' : '' ?>>Yes</option>
        </select>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">2FA Enabled</label>
        <select name="totp" class="rc-select">
          <option value="0" <?= empty($editingUser['twofactor']) ? 'selected' : '' ?>>False</option>
          <option value="1" <?= !empty($editingUser['twofactor']) ? 'selected' : '' ?>>True</option>
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <a href="<?= e(app_path('/admin/')) ?>" class="rc-btn rc-btn-ghost">Cancel</a>
        <button type="submit" name="saveacc" value="<?= e($editingUser['username']) ?>" class="rc-btn rc-btn-primary">Save Changes</button>
      </div>
    </form>
  </div>
</div>
<?php endif; ?>

<script>
function openBanUserModal(username) {
  document.getElementById('rcBanUsername').value = username;
  RevCord.openModal('rcBanUserModal');
}
function openBanServerModal(guildId) {
  document.getElementById('rcBanGuildInput').value = guildId || '';
  RevCord.openModal('rcBanServerModal');
}
</script>
<?php
render_dashboard_end();
