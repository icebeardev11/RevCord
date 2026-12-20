<?php
include '../includes/connection.php';
include '../includes/functions.php';

$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH) ?: '';
if ($base_path !== '' && str_starts_with($requestPath, $base_path)) {
    $requestPath = substr($requestPath, strlen($base_path));
}

$trimmed = trim($requestPath, '/');
$pieces = $trimmed === '' ? [] : explode('/', $trimmed);

// Expect /verify/{owner}/{server}
$owner = isset($pieces[1]) ? sanitize(rawurldecode($pieces[1])) : null;
$server = isset($pieces[2]) ? sanitize(rawurldecode($pieces[2])) : null;

$status = null;
$statusMessage = null;
$guildid = null;
$roleid = null;
$serverpic = '/assets/default-avatar.svg';
$redirecturl = null;
$webhook = null;
$vpncheck = 0;
$bannedReason = null;

if (empty($owner) || empty($server)) {
    $status = 'invalidlink';
    $server = 'Invalid Verification Link';
} else {
    $srvRow = db_fetch_one('SELECT * FROM `servers` WHERE `owner` = ? AND `name` = ?', 'ss', $owner, $server);
    if (!$srvRow) {
        $server = 'Server Not Found';
        $status = 'noserver';
    } else {
        $guildid = $srvRow['guildid'];
        $roleid = $srvRow['roleid'];
        if (!empty($srvRow['pic']) && (is_valid_http_url($srvRow['pic']) || str_starts_with($srvRow['pic'], '/'))) {
            $serverpic = $srvRow['pic'];
        }
        $redirecturl = $srvRow['redirecturl'];
        $webhook = $srvRow['webhook'];
        $vpncheck = (int) $srvRow['vpncheck'];
        $bannedReason = $srvRow['banned'];

        if ($bannedReason === null && !empty($guildid)) {
            $bannedRow = db_fetch_one('SELECT `reason` FROM `banned` WHERE `server` = ?', 's', (string) $guildid);
            if ($bannedRow) {
                $bannedReason = $bannedRow['reason'] ?: 'Terms violation';
            }
        }

        if ($bannedReason !== null) {
            unset($_SESSION['access_token'], $_SESSION['refresh_token']);
            $status = 'banned';
        } elseif (empty($guildid)) {
            $status = 'notconfigured';
        } else {
            $_SESSION['verify_guildid'] = $guildid;
            $_SESSION['verify_owner'] = $owner;
            $_SESSION['verify_name'] = $server;
        }
    }
}

// Handle OAuth completion after /auth/ redirect
if ($status === null && !empty($_SESSION['access_token'])) {
    $accessToken = (string) $_SESSION['access_token'];
    $refreshToken = (string) ($_SESSION['refresh_token'] ?? '');
    unset($_SESSION['access_token'], $_SESSION['refresh_token']);

    $userRes = apiRequest('https://discord.com/api/v10/users/@me', false, [
        'Authorization: Bearer ' . $accessToken,
    ]);
    $discordUser = $userRes['body'];

    if (!is_object($discordUser) || empty($discordUser->id) || !ctype_digit((string) $discordUser->id)) {
        $status = 'authfailed';
    } else {
        $discordUserId = (string) $discordUser->id;
        $ip = get_client_ip();

        $blacklisted = db_fetch_one(
            'SELECT `id` FROM `blacklist` WHERE (`user` = ? OR `ip` = ?) AND `server` = ?',
            'sss',
            $discordUserId,
            $ip,
            (string) $guildid
        );

        if ($blacklisted) {
            $status = 'blacklisted';
        } else {
            $vpnDetected = false;
            if ($vpncheck === 1 && $ip !== '127.0.0.1' && $ip !== '::1' && $ip !== '0.0.0.0') {
                $pcUrl = 'https://proxycheck.io/v2/' . rawurlencode($ip) . '?vpn=1';
                if (!empty($proxycheck_key)) {
                    $pcUrl .= '&key=' . rawurlencode($proxycheck_key);
                }
                $pcRes = apiRequest($pcUrl);
                $pcJson = $pcRes['body'];
                if (is_object($pcJson) && isset($pcJson->$ip) && ($pcJson->$ip->proxy ?? 'no') === 'yes') {
                    $vpnDetected = true;
                    $status = 'vpndetect';
                    wh_log($webhook, '', $app_name . ' Security', [[
                        'title' => 'Failed VPN Check',
                        'type' => 'rich',
                        'timestamp' => date('c'),
                        'color' => hexdec('ef4444'),
                        'fields' => [
                            ['name' => 'User ID', 'value' => '`' . $discordUserId . '`', 'inline' => true],
                            ['name' => 'Client IP', 'value' => '`' . $ip . '`', 'inline' => true],
                        ],
                    ]]);
                }
            }

            if (!$vpnDetected) {
                if (empty($BotToken)) {
                    $status = 'nobot';
                } else {
                    $_SESSION['userid'] = $discordUserId;
                    $botHeaders = [
                        'Content-Type: application/json',
                        'Authorization: Bot ' . $BotToken,
                    ];

                    $joinPayload = json_encode(['access_token' => $accessToken]);
                    $joinRes = apiRequest(
                        "https://discord.com/api/v10/guilds/{$guildid}/members/{$discordUserId}",
                        $joinPayload,
                        $botHeaders,
                        'PUT'
                    );

                    if ($joinRes['status'] >= 200 && $joinRes['status'] < 300) {
                        if (!empty($roleid)) {
                            apiRequest(
                                "https://discord.com/api/v10/guilds/{$guildid}/members/{$discordUserId}/roles/{$roleid}",
                                '{}',
                                $botHeaders,
                                'PUT'
                            );
                        }

                        db_execute(
                            'INSERT INTO `members` (`userid`, `access_token`, `refresh_token`, `server`, `ip`)
                             VALUES (?, ?, ?, ?, ?)
                             ON DUPLICATE KEY UPDATE `access_token` = VALUES(`access_token`), `refresh_token` = VALUES(`refresh_token`), `ip` = VALUES(`ip`)',
                            'sssss',
                            $discordUserId,
                            $accessToken,
                            $refreshToken,
                            (string) $guildid,
                            $ip
                        );

                        wh_log($webhook, '', $app_name . ' Verify', [[
                            'title' => 'Successfully Verified',
                            'type' => 'rich',
                            'timestamp' => date('c'),
                            'color' => hexdec('10b981'),
                            'fields' => [
                                ['name' => 'User ID', 'value' => '`' . $discordUserId . '`', 'inline' => true],
                                ['name' => 'Client IP', 'value' => '`' . $ip . '`', 'inline' => true],
                            ],
                        ]]);

                        $status = 'added';
                    } else {
                        $status = 'joinfailed';
                    }
                }
            }
        }
    }
}

// Handle Opt-Out
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['optout'])) {
    if (!verify_csrf()) {
        $status = 'csrf';
    } elseif (empty($_SESSION['userid'])) {
        $status = 'notauthed';
    } elseif (!empty($guildid)) {
        $uid = (string) $_SESSION['userid'];
        $deleted = db_execute('DELETE FROM `members` WHERE `userid` = ? AND `server` = ?', 'ss', $uid, (string) $guildid);
        if ($deleted > 0) {
            if (!empty($roleid) && !empty($BotToken)) {
                apiRequest(
                    "https://discord.com/api/v10/guilds/{$guildid}/members/{$uid}/roles/{$roleid}",
                    false,
                    ['Content-Type: application/json', 'Authorization: Bot ' . $BotToken],
                    'DELETE'
                );
            }
            wh_log($webhook, '', $app_name . ' Verify', [[
                'title' => 'User Opted Out',
                'type' => 'rich',
                'timestamp' => date('c'),
                'color' => hexdec('f59e0b'),
                'fields' => [
                    ['name' => 'User ID', 'value' => '`' . $uid . '`', 'inline' => true],
                    ['name' => 'Client IP', 'value' => '`' . get_client_ip() . '`', 'inline' => true],
                ],
            ]]);
            $status = 'optedout';
        } else {
            $status = 'neveroptedin';
        }
    }
}

// Prepare OAuth2 link if ready
$oauthReady = ($status === null || $status === 'added' || $status === 'optedout' || $status === 'notauthed' || $status === 'neveroptedin')
    && !empty($guildid)
    && !empty($client_id);

$discordOAuthUrl = null;
if ($oauthReady) {
    if (empty($_SESSION['oauth_state'])) {
        $_SESSION['oauth_state'] = bin2hex(random_bytes(16));
    }
    $discordOAuthUrl = 'https://discord.com/oauth2/authorize?' . http_build_query([
        'client_id' => $client_id,
        'redirect_uri' => $redirect_uri,
        'response_type' => 'code',
        'scope' => 'identify guilds.join',
        'state' => $_SESSION['oauth_state'],
    ]);
}
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= e($app_name) ?> &mdash; Verify in <?= e($server) ?></title>
  <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
  <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
  <?php if ($status === 'added' && is_valid_http_url($redirecturl)): ?>
    <meta http-equiv="refresh" content="3;url=<?= e($redirecturl) ?>">
  <?php endif; ?>
</head>
<body class="rc-ambient rc-center-page">
  <div class="rc-auth-card" style="text-align:center;max-width:450px;">
    <?php
    $alerts = [
        'added' => ['rc-alert-success', 'fa-check-circle', 'Successfully verified! Your backup is active.'],
        'optedout' => ['rc-alert-success', 'fa-check-circle', 'You have successfully opted out from this server.'],
        'invalidlink' => ['rc-alert-error', 'fa-exclamation-triangle', 'Invalid link format. Expected /verify/{owner}/{server}.'],
        'noserver' => ['rc-alert-error', 'fa-exclamation-triangle', 'No matching server found.'],
        'notconfigured' => ['rc-alert-info', 'fa-info-circle', 'The server owner has not configured the Guild ID yet.'],
        'nobot' => ['rc-alert-error', 'fa-exclamation-triangle', 'Discord Bot Token is not configured on this instance.'],
        'authfailed' => ['rc-alert-error', 'fa-exclamation-triangle', 'Discord authentication failed. Please try verifying again.'],
        'joinfailed' => ['rc-alert-error', 'fa-exclamation-triangle', 'Bot could not verify or add your account to the guild. Check bot permissions/role hierarchy.'],
        'blacklisted' => ['rc-alert-error', 'fa-ban', 'Your account or IP is blacklisted on this server.'],
        'banned' => ['rc-alert-error', 'fa-ban', 'This server has been banned: ' . $bannedReason],
        'vpndetect' => ['rc-alert-error', 'fa-shield-alt', 'VPN/Proxy detected. Disable your VPN and try again.'],
        'notauthed' => ['rc-alert-error', 'fa-exclamation-triangle', 'Verify with Discord first before opting out.'],
        'neveroptedin' => ['rc-alert-info', 'fa-info-circle', 'You are not currently opted into this server.'],
        'csrf' => ['rc-alert-error', 'fa-exclamation-triangle', 'Security token expired. Please refresh and try again.'],
    ];
    if ($status !== null && isset($alerts[$status])):
        [$cls, $ico, $msg] = $alerts[$status];
    ?>
      <div class="rc-alert <?= e($cls) ?>" style="text-align:left;">
        <i class="fas <?= e($ico) ?>"></i>
        <span><?= e($msg) ?></span>
      </div>
    <?php endif; ?>

    <img class="rc-verify-avatar" src="<?= e(str_starts_with($serverpic, '/') ? app_path($serverpic) : $serverpic) ?>" alt="Server Icon" onerror="this.src='<?= e(app_path('/assets/default-avatar.svg')) ?>'">
    <h1 style="margin:0 0 8px;font-size:24px;"><?= e($server) ?></h1>
    <p style="color:var(--text-secondary);font-size:14px;margin:0 0 22px;">
      Verify with Discord so you can be automatically restored if this community is ever raided or lost.
    </p>

    <?php if ($status !== 'noserver' && $status !== 'invalidlink' && $status !== 'banned'): ?>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <?php if ($discordOAuthUrl): ?>
          <a class="rc-btn rc-btn-blurple rc-btn-lg" href="<?= e($discordOAuthUrl) ?>">
            <i class="fab fa-discord"></i> Verify with Discord
          </a>
        <?php else: ?>
          <button class="rc-btn rc-btn-ghost" disabled>
            <i class="fab fa-discord"></i> <?= empty($client_id) ? 'Set DISCORD_CLIENT_ID in .env to enable OAuth' : 'Verification Unavailable' ?>
          </button>
        <?php endif; ?>

        <form method="post">
          <?= csrf_field() ?>
          <button type="submit" name="optout" class="rc-btn rc-btn-danger" style="width:100%;">
            <i class="fas fa-user-times"></i> Opt Out
          </button>
        </form>
      </div>
    <?php endif; ?>

    <div style="margin-top:22px;font-size:12px;color:var(--text-muted);">
      Protected by <a href="<?= e(app_path('/')) ?>"><?= e($app_name) ?></a> &bull; <a href="<?= e(app_path('/terms/')) ?>">Privacy &amp; Terms</a>
    </div>
  </div>
</body>
</html>
