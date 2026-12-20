<?php

function e($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function app_path(string $path = ''): string
{
    global $base_path;
    $clean = '/' . ltrim($path, '/');
    return ($base_path ?? '') . ($path === '' ? '/' : $clean);
}

function app_url(string $path = ''): string
{
    global $app_url;
    if ($path === '') {
        return $app_url;
    }
    return rtrim($app_url, '/') . '/' . ltrim($path, '/');
}

function sanitize($input): ?string
{
    if ($input === null) {
        return null;
    }
    if (is_array($input)) {
        return null;
    }
    $trimmed = trim((string) $input);
    if ($trimmed === '' && !is_numeric($trimmed)) {
        return null;
    }
    return strip_tags($trimmed);
}

function is_valid_http_url(?string $url): bool
{
    if ($url === null || $url === '') {
        return false;
    }
    if (!filter_var($url, FILTER_VALIDATE_URL)) {
        return false;
    }
    $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
    return in_array($scheme, ['http', 'https'], true);
}

function get_client_ip(): string
{
    global $use_cloudflare;
    if (!empty($use_cloudflare) && !empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
        $cf = trim((string) $_SERVER['HTTP_CF_CONNECTING_IP']);
        if (filter_var($cf, FILTER_VALIDATE_IP)) {
            return $cf;
        }
    }
    $remote = trim((string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'));
    return filter_var($remote, FILTER_VALIDATE_IP) ? $remote : '0.0.0.0';
}

/* ---------- Prepared Statement Helpers ---------- */

function db_fetch_one(string $sql, string $types = '', ...$params): ?array
{
    global $link;
    $stmt = mysqli_prepare($link, $sql);
    if (!$stmt) {
        return null;
    }
    if ($types !== '' && !empty($params)) {
        mysqli_stmt_bind_param($stmt, $types, ...$params);
    }
    mysqli_stmt_execute($stmt);
    $res = mysqli_stmt_get_result($stmt);
    $row = $res ? mysqli_fetch_assoc($res) : null;
    mysqli_stmt_close($stmt);
    return $row ?: null;
}

function db_fetch_all(string $sql, string $types = '', ...$params): array
{
    global $link;
    $stmt = mysqli_prepare($link, $sql);
    if (!$stmt) {
        return [];
    }
    if ($types !== '' && !empty($params)) {
        mysqli_stmt_bind_param($stmt, $types, ...$params);
    }
    mysqli_stmt_execute($stmt);
    $res = mysqli_stmt_get_result($stmt);
    $rows = [];
    if ($res) {
        while ($r = mysqli_fetch_assoc($res)) {
            $rows[] = $r;
        }
    }
    mysqli_stmt_close($stmt);
    return $rows;
}

function db_execute(string $sql, string $types = '', ...$params): int
{
    global $link;
    $stmt = mysqli_prepare($link, $sql);
    if (!$stmt) {
        return -1;
    }
    if ($types !== '' && !empty($params)) {
        mysqli_stmt_bind_param($stmt, $types, ...$params);
    }
    $ok = mysqli_stmt_execute($stmt);
    $affected = $ok ? mysqli_stmt_affected_rows($stmt) : -1;
    mysqli_stmt_close($stmt);
    return $affected;
}

/* ---------- CSRF & Flash Messages ---------- */

function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf_token" value="' . e(csrf_token()) . '">';
}

function verify_csrf(): bool
{
    $posted = $_POST['csrf_token'] ?? '';
    $stored = $_SESSION['csrf_token'] ?? '';
    return is_string($posted) && is_string($stored) && $stored !== '' && hash_equals($stored, $posted);
}

function flash_set(string $type, string $msg): void
{
    $_SESSION['rc_flashes'][] = ['type' => $type, 'msg' => $msg];
}

function flash_take(): array
{
    $items = $_SESSION['rc_flashes'] ?? [];
    unset($_SESSION['rc_flashes']);
    return $items;
}

function error($msg): void
{
    echo '<script>document.addEventListener("DOMContentLoaded",function(){if(window.RevCord){RevCord.toast("error",' . json_encode((string) $msg) . ');}});</script>';
}

function success($msg): void
{
    echo '<script>document.addEventListener("DOMContentLoaded",function(){if(window.RevCord){RevCord.toast("success",' . json_encode((string) $msg) . ');}});</script>';
}

/* ---------- Discord & Utility Helpers ---------- */

function verify_recaptcha(?string $token): bool
{
    global $recaptcha_secret_key;
    if (empty($recaptcha_secret_key)) {
        return true;
    }
    if (empty($token)) {
        return false;
    }
    $res = apiRequest('https://www.google.com/recaptcha/api/siteverify', [
        'secret' => $recaptcha_secret_key,
        'response' => $token,
    ]);
    $data = $res['body'];
    return is_object($data) && !empty($data->success) && (($data->score ?? 0) >= 0.5);
}

function apiRequest(string $url, $post = false, array $headers = [], string $method = 'GET'): array
{
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_IPRESOLVE, CURL_IPRESOLVE_V4);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 12);

    if ($method !== 'GET') {
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
    }

    if ($post !== false) {
        if ($method === 'GET') {
            curl_setopt($ch, CURLOPT_POST, true);
        }
        $payload = is_array($post) ? http_build_query($post) : (string) $post;
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
    }

    $hasAccept = false;
    foreach ($headers as $h) {
        if (stripos($h, 'Accept:') === 0) {
            $hasAccept = true;
            break;
        }
    }
    if (!$hasAccept) {
        $headers[] = 'Accept: application/json';
    }

    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $decoded = is_string($raw) ? json_decode($raw) : null;
    return [
        'status' => $status,
        'body' => $decoded,
        'raw' => is_string($raw) ? $raw : '',
    ];
}

function wh_log(?string $webhook_url, string $msg, string $un = 'RevCord Logs', ?array $embeds = null): void
{
    if (empty($webhook_url) || !is_valid_http_url($webhook_url)) {
        return;
    }

    $payload = ['username' => $un];
    if ($embeds !== null) {
        $payload['embeds'] = $embeds;
    } else {
        $payload['content'] = $msg;
    }

    $json_data = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

    $ch = curl_init($webhook_url);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    curl_setopt($ch, CURLOPT_POST, 1);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $json_data);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, 1);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, 1);
    curl_setopt($ch, CURLOPT_TIMEOUT, 5);
    curl_exec($ch);
    curl_close($ch);
}

function get(string $key, $default = null)
{
    return array_key_exists($key, $_GET) ? $_GET[$key] : $default;
}

function session(string $key, $default = null)
{
    return array_key_exists($key, $_SESSION) ? $_SESSION[$key] : $default;
}

function require_auth(): array
{
    if (empty($_SESSION['username'])) {
        header('Location: ' . app_path('/login/'));
        exit();
    }

    $user = db_fetch_one('SELECT * FROM `users` WHERE `username` = ?', 's', $_SESSION['username']);
    if (!$user || $user['banned'] !== null) {
        session_destroy();
        header('Location: ' . app_path('/login/'));
        exit();
    }

    $_SESSION['role'] = $user['role'];
    $_SESSION['email'] = $user['email'];
    $_SESSION['admin'] = (int) $user['admin'];
    $_SESSION['darkmode'] = (int) $user['darkmode'];
    return $user;
}

/* ---------- Server Selection / Management Handler ---------- */

function handle_server_actions(string $username): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        return;
    }

    $actionKeys = ['create_server', 'select_server', 'rename_server', 'delete_server'];
    $triggered = false;
    foreach ($actionKeys as $k) {
        if (isset($_POST[$k])) {
            $triggered = true;
            break;
        }
    }
    if (!$triggered) {
        return;
    }

    if (!verify_csrf()) {
        flash_set('error', 'Invalid security token. Please try again.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['create_server'])) {
        $appname = sanitize($_POST['appname'] ?? '');
        if (!$appname || strlen($appname) < 2 || strlen($appname) > 32 || !preg_match('/^[a-zA-Z0-9_-]+$/', $appname)) {
            flash_set('error', 'Server name must be 2-32 characters (letters, numbers, - or _).');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
        $existing = db_fetch_one('SELECT id FROM `servers` WHERE `name` = ? AND `owner` = ?', 'ss', $appname, $username);
        if ($existing) {
            flash_set('error', 'You already own a server with this name.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
        $rows = db_execute('INSERT INTO `servers` (`owner`, `name`) VALUES (?, ?)', 'ss', $username, $appname);
        if ($rows > 0) {
            $_SESSION['server_to_manage'] = $appname;
            $_SESSION['serverid'] = null;
            flash_set('success', 'Server created successfully!');
        } else {
            flash_set('error', 'Failed to create server.');
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['select_server'])) {
        $selected = sanitize($_POST['taskOption'] ?? '');
        $srv = db_fetch_one('SELECT * FROM `servers` WHERE `name` = ? AND `owner` = ?', 'ss', (string) $selected, $username);
        if (!$srv) {
            flash_set('error', 'Server not found.');
        } elseif ($srv['banned'] !== null) {
            flash_set('error', 'This server is banned: ' . $srv['banned']);
        } else {
            $_SESSION['server_to_manage'] = $srv['name'];
            $_SESSION['serverid'] = $srv['guildid'];
            flash_set('success', 'Switched active server to ' . $srv['name'] . '.');
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['rename_server'])) {
        $current = $_SESSION['server_to_manage'] ?? '';
        $newName = sanitize($_POST['new_server_name'] ?? '');
        if (!$newName || strlen($newName) < 2 || strlen($newName) > 32 || !preg_match('/^[a-zA-Z0-9_-]+$/', $newName)) {
            flash_set('error', 'Server name must be 2-32 characters (letters, numbers, - or _).');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
        $dup = db_fetch_one('SELECT id FROM `servers` WHERE `owner` = ? AND `name` = ?', 'ss', $username, $newName);
        if ($dup) {
            flash_set('error', 'You already have a server with that name.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }
        $affected = db_execute(
            'UPDATE `servers` SET `name` = ? WHERE `name` = ? AND `owner` = ?',
            'sss',
            $newName,
            $current,
            $username
        );
        if ($affected > 0) {
            $_SESSION['server_to_manage'] = $newName;
            flash_set('success', 'Server renamed to ' . $newName . '.');
        } else {
            flash_set('error', 'Server rename failed.');
        }
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    if (isset($_POST['delete_server'])) {
        $current = $_SESSION['server_to_manage'] ?? '';
        $srv = db_fetch_one('SELECT * FROM `servers` WHERE `name` = ? AND `owner` = ?', 'ss', $current, $username);
        if ($srv) {
            if (!empty($srv['guildid'])) {
                db_execute('DELETE FROM `members` WHERE `server` = ?', 's', (string) $srv['guildid']);
                db_execute('DELETE FROM `blacklist` WHERE `server` = ?', 's', (string) $srv['guildid']);
            }
            $affected = db_execute('DELETE FROM `servers` WHERE `id` = ? AND `owner` = ?', 'is', (int) $srv['id'], $username);
            if ($affected > 0) {
                unset($_SESSION['server_to_manage'], $_SESSION['serverid']);
                flash_set('success', 'Server and associated records deleted.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
        }
        flash_set('error', 'Server deletion failed.');
        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }
}

function get_active_server(string $username): ?array
{
    if (!empty($_SESSION['server_to_manage'])) {
        $srv = db_fetch_one(
            'SELECT * FROM `servers` WHERE `name` = ? AND `owner` = ? AND `banned` IS NULL',
            'ss',
            $_SESSION['server_to_manage'],
            $username
        );
        if ($srv) {
            $_SESSION['serverid'] = $srv['guildid'];
            return $srv;
        }
        unset($_SESSION['server_to_manage'], $_SESSION['serverid']);
    }

    $servers = db_fetch_all('SELECT * FROM `servers` WHERE `owner` = ? AND `banned` IS NULL ORDER BY `id` ASC', 's', $username);
    if (count($servers) === 1) {
        $_SESSION['server_to_manage'] = $servers[0]['name'];
        $_SESSION['serverid'] = $servers[0]['guildid'];
        return $servers[0];
    }
    return null;
}

function render_server_banner(string $username, ?array $activeServer): void
{
    global $discord_invite;
    $userServers = db_fetch_all('SELECT `name`, `guildid`, `banned` FROM `servers` WHERE `owner` = ? ORDER BY `id` ASC', 's', $username);

    if ($activeServer):
        $verifyLink = app_url('/verify/' . rawurlencode($username) . '/' . rawurlencode($activeServer['name']));
    ?>
    <div class="rc-server-banner">
      <div>
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-muted);font-weight:700;">Active Server</div>
        <div style="display:flex;align-items:center;gap:10px;margin:4px 0 8px;">
          <strong style="font-size:20px;"><?= e($activeServer['name']) ?></strong>
          <?php if (!empty($activeServer['guildid'])): ?>
            <span class="rc-badge rc-badge-success">Guild <?= e($activeServer['guildid']) ?></span>
          <?php else: ?>
            <span class="rc-badge rc-badge-info">Guild ID not set</span>
          <?php endif; ?>
        </div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
          <a href="<?= e($verifyLink) ?>" target="_blank" class="rc-verify-pill"><?= e($verifyLink) ?></a>
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="RevCord.copyText(<?= e(json_encode($verifyLink)) ?>)"><i class="fas fa-copy"></i> Copy</button>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <?php if (!empty($discord_invite)): ?>
          <a href="javascript:RevCord.popup(<?= e(json_encode($discord_invite)) ?>);" class="rc-btn rc-btn-blurple rc-btn-sm"><i class="fab fa-discord"></i> Add Bot</a>
        <?php endif; ?>
        <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-modal-open="rcSwitchServerModal"><i class="fas fa-exchange-alt"></i> Switch / New</button>
        <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-modal-open="rcRenameServerModal"><i class="fas fa-pen"></i> Rename</button>
        <form method="post" style="display:inline;" onsubmit="return confirm('Delete this server and all backed-up members & blacklist entries?');">
          <?= csrf_field() ?>
          <button type="submit" name="delete_server" class="rc-btn rc-btn-danger rc-btn-sm"><i class="fas fa-trash"></i> Delete</button>
        </form>
      </div>
    </div>

    <div id="rcRenameServerModal" class="rc-modal-backdrop">
      <div class="rc-modal">
        <div class="rc-modal-header">
          <h3>Rename Server</h3>
          <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
        </div>
        <form method="post">
          <?= csrf_field() ?>
          <div class="rc-form-group">
            <label class="rc-label">New Server Slug / Name</label>
            <input type="text" name="new_server_name" class="rc-input" value="<?= e($activeServer['name']) ?>" pattern="[A-Za-z0-9_-]{2,32}" required>
            <div class="rc-help">Used in your verify link: /verify/<?= e($username) ?>/<strong>name</strong></div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button>
            <button type="submit" name="rename_server" class="rc-btn rc-btn-primary">Save Name</button>
          </div>
        </form>
      </div>
    </div>
    <?php else: ?>
    <div class="rc-card">
      <div class="rc-card-header">
        <h2 class="rc-card-title"><?= count($userServers) > 0 ? 'Select or Create a Server' : 'Create Your First Server' ?></h2>
      </div>
      <?php if (count($userServers) > 0): ?>
        <form method="post" style="margin-bottom:22px;">
          <?= csrf_field() ?>
          <div class="rc-form-group">
            <label class="rc-label">Choose an existing server</label>
            <select class="rc-select" name="taskOption">
              <?php foreach ($userServers as $srv): ?>
                <option value="<?= e($srv['name']) ?>"><?= e($srv['name']) ?><?= $srv['banned'] ? ' (Banned)' : '' ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <button type="submit" name="select_server" class="rc-btn rc-btn-primary"><i class="fas fa-arrow-right"></i> Manage Selected Server</button>
        </form>
        <hr style="border:none;border-top:1px solid var(--border-subtle);margin:20px 0;">
      <?php endif; ?>
      <form method="post">
        <?= csrf_field() ?>
        <div class="rc-form-group">
          <label class="rc-label">Create a new server profile</label>
          <input type="text" name="appname" class="rc-input" placeholder="e.g. my-community" pattern="[A-Za-z0-9_-]{2,32}" required>
          <div class="rc-help">2-32 characters: letters, numbers, hyphens, or underscores.</div>
        </div>
        <button type="submit" name="create_server" class="rc-btn rc-btn-blurple"><i class="fas fa-plus"></i> Create Server</button>
      </form>
    </div>
    <?php endif; ?>

    <!-- Switch / Create Server Modal -->
    <div id="rcSwitchServerModal" class="rc-modal-backdrop">
      <div class="rc-modal">
        <div class="rc-modal-header">
          <h3>Switch or Create Server</h3>
          <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
        </div>
        <?php if (count($userServers) > 0): ?>
          <form method="post" style="margin-bottom:18px;">
            <?= csrf_field() ?>
            <div class="rc-form-group">
              <label class="rc-label">Switch Server</label>
              <select class="rc-select" name="taskOption">
                <?php foreach ($userServers as $srv): ?>
                  <option value="<?= e($srv['name']) ?>" <?= ($activeServer && $activeServer['name'] === $srv['name']) ? 'selected' : '' ?>><?= e($srv['name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
            <button type="submit" name="select_server" class="rc-btn rc-btn-primary rc-btn-sm">Switch</button>
          </form>
          <hr style="border:none;border-top:1px solid var(--border-subtle);margin:16px 0;">
        <?php endif; ?>
        <form method="post">
          <?= csrf_field() ?>
          <div class="rc-form-group">
            <label class="rc-label">Create New Server</label>
            <input type="text" name="appname" class="rc-input" placeholder="new-server-name" pattern="[A-Za-z0-9_-]{2,32}" required>
          </div>
          <button type="submit" name="create_server" class="rc-btn rc-btn-blurple rc-btn-sm"><i class="fas fa-plus"></i> Create</button>
        </form>
      </div>
    </div>
    <?php
}

/* ---------- Shared Dashboard Layout Shell ---------- */

function render_dashboard_start(string $title, string $activeKey, array $user): void
{
    global $app_name, $discord_support, $telegram_url;
    $isAdmin = !empty($user['admin']);
    $theme = ((int) ($user['darkmode'] ?? 0) === 0) ? 'dark' : 'light';
    $flashes = flash_take();
    ?>
<!DOCTYPE html>
<html lang="en" data-theme="<?= e($theme) ?>">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title><?= e($app_name . ' - ' . $title) ?></title>
  <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
  <script src="<?= e(app_path('/assets/revcord.js')) ?>" defer></script>
</head>
<body>
<div class="rc-shell">
  <div id="rcSidebarBackdrop" class="rc-sidebar-backdrop"></div>
  <aside id="rcSidebar" class="rc-sidebar">
    <div class="rc-sidebar-header">
      <a href="<?= e(app_path('/')) ?>" class="rc-brand">
        <img src="<?= e(app_path('/assets/revcord-logo.svg')) ?>" alt="RevCord">
        <span><?= e($app_name) ?></span>
      </a>
    </div>
    <nav class="rc-sidebar-nav">
      <div class="rc-nav-section">Server</div>
      <a class="rc-nav-link <?= $activeKey === 'server-settings' ? 'active' : '' ?>" href="<?= e(app_path('/dashboard/server/settings/')) ?>"><i class="fas fa-sliders-h"></i> Settings</a>
      <a class="rc-nav-link <?= $activeKey === 'server-members' ? 'active' : '' ?>" href="<?= e(app_path('/dashboard/server/members/')) ?>"><i class="fas fa-users"></i> Members</a>
      <a class="rc-nav-link <?= $activeKey === 'server-blacklist' ? 'active' : '' ?>" href="<?= e(app_path('/dashboard/server/blacklist/')) ?>"><i class="fas fa-user-slash"></i> Blacklist</a>
      <a class="rc-nav-link <?= $activeKey === 'marketplace' ? 'active' : '' ?>" href="<?= e(app_path('/dashboard/market/')) ?>"><i class="fas fa-store"></i> Marketplace</a>
 

      <div class="rc-nav-section">Account</div>
      <a class="rc-nav-link <?= $activeKey === 'account-settings' ? 'active' : '' ?>" href="<?= e(app_path('/dashboard/account/settings/')) ?>"><i class="fas fa-user-cog"></i> Account &amp; 2FA</a>
      <a class="rc-nav-link" href="<?= e(app_path('/dashboard/account/logout/')) ?>"><i class="fas fa-sign-out-alt"></i> Logout</a>

      <?php if ($isAdmin): ?>
        <div class="rc-nav-section">Administration</div>
        <a class="rc-nav-link <?= $activeKey === 'admin' ? 'active' : '' ?>" href="<?= e(app_path('/admin/')) ?>"><i class="fas fa-user-shield"></i> Admin Panel</a>
      <?php endif; ?>
    </nav>
  </aside>

  <div class="rc-main">
    <header class="rc-topbar">
      <div class="rc-topbar-left">
        <button type="button" class="rc-mobile-toggle" data-sidebar-toggle aria-label="Menu"><i class="fas fa-bars"></i></button>
        <h1 class="rc-topbar-title"><?= e($title) ?></h1>
      </div>
      <div class="rc-topbar-right">
        <?php if (!empty($discord_support)): ?>
          <a href="<?= e($discord_support) ?>" target="_blank" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fab fa-discord"></i></a>
        <?php endif; ?>
        <?php if (!empty($telegram_url)): ?>
          <a href="<?= e($telegram_url) ?>" target="_blank" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fab fa-telegram-plane"></i></a>
        <?php endif; ?>
        <div class="rc-dropdown">
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-dropdown-toggle>
            <img src="<?= e(app_path('/assets/default-avatar.svg')) ?>" alt="User" style="width:22px;height:22px;border-radius:50%;">
            <span><?= e($user['username']) ?></span>
            <i class="fas fa-chevron-down" style="font-size:11px;"></i>
          </button>
          <div class="rc-dropdown-menu">
            <div style="padding:8px 12px;border-bottom:1px solid var(--border-subtle);margin-bottom:4px;">
              <div style="font-weight:700;font-size:13px;"><?= e($user['username']) ?></div>
              <div style="font-size:12px;color:var(--text-muted);word-break:break-all;"><?= e($user['email']) ?></div>
            </div>
            <a class="rc-dropdown-item" href="<?= e(app_path('/dashboard/account/settings/')) ?>"><i class="fas fa-cog"></i> Account Settings</a>
            <a class="rc-dropdown-item" href="<?= e(app_path('/dashboard/account/logout/')) ?>" style="color:var(--danger);"><i class="fas fa-sign-out-alt"></i> Logout</a>
          </div>
        </div>
      </div>
    </header>

    <main class="rc-content">
      <?php foreach ($flashes as $f): ?>
        <div class="rc-alert <?= $f['type'] === 'error' ? 'rc-alert-error' : 'rc-alert-success' ?>">
          <i class="fas <?= $f['type'] === 'error' ? 'fa-exclamation-triangle' : 'fa-check-circle' ?>"></i>
          <span><?= e($f['msg']) ?></span>
        </div>
      <?php endforeach; ?>
    <?php
}

function render_dashboard_end(): void
{
    global $app_name;
    ?>
    </main>
    <footer class="rc-footer">
      &copy; <?= date('Y') ?> <?= e($app_name) ?> &mdash; Discord Community Shield &amp; Member Recovery
    </footer>
  </div>
</div>
</body>
</html>
    <?php
}
