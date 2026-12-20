<?php
include '../includes/connection.php';
include '../includes/functions.php';

$code = get('code');
$state = get('state');
$oauthError = get('error');

function render_auth_error(string $message): void
{
    global $app_name;
    http_response_code(400);
    ?>
    <!DOCTYPE html>
    <html lang="en" data-theme="dark">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title><?= e($app_name) ?> &mdash; Authorization Error</title>
      <link rel="icon" type="image/svg+xml" href="<?= e(app_path('/assets/revcord-logo.svg')) ?>">
      <link rel="stylesheet" href="<?= e(app_path('/styles/css/all.min.css')) ?>">
      <link rel="stylesheet" href="<?= e(app_path('/styles/revcord.css')) ?>">
    </head>
    <body class="rc-ambient rc-center-page">
      <div class="rc-auth-card" style="text-align:center;">
        <div class="rc-alert rc-alert-error" style="justify-content:center;"><i class="fas fa-exclamation-triangle"></i><span><?= e($message) ?></span></div>
        <a href="<?= e(app_path('/')) ?>" class="rc-btn rc-btn-primary">Return Home</a>
      </div>
    </body>
    </html>
    <?php
    exit();
}

if (!empty($oauthError)) {
    render_auth_error('Discord authorization was cancelled or denied (' . $oauthError . ').');
}

if (empty($code) || !is_string($code)) {
    render_auth_error('Invalid OAuth2 request. Please retry the verification process.');
}

// Validate state against session or fallback guildid lookup
$validState = !empty($_SESSION['oauth_state']) && is_string($state) && hash_equals($_SESSION['oauth_state'], $state);

if (!$validState && !empty($state) && ctype_digit((string) $state)) {
    $srv = db_fetch_one('SELECT `owner`, `name`, `guildid` FROM `servers` WHERE `guildid` = ? AND `banned` IS NULL', 's', (string) $state);
    if ($srv) {
        $_SESSION['verify_owner'] = $srv['owner'];
        $_SESSION['verify_name'] = $srv['name'];
        $_SESSION['verify_guildid'] = $srv['guildid'];
        $validState = true;
    }
}

if (!$validState || empty($_SESSION['verify_owner']) || empty($_SESSION['verify_name'])) {
    render_auth_error('Verification session expired or invalid OAuth state. Please reopen the verification link.');
}

unset($_SESSION['oauth_state']);

if (empty($client_id) || empty($client_secret)) {
    render_auth_error('Discord OAuth2 credentials are not configured in .env.');
}

$tokenRes = apiRequest('https://discord.com/api/v10/oauth2/token', [
    'grant_type' => 'authorization_code',
    'client_id' => $client_id,
    'client_secret' => $client_secret,
    'redirect_uri' => $redirect_uri,
    'code' => $code,
]);

$token = $tokenRes['body'];
if (!is_object($token) || empty($token->access_token) || empty($token->refresh_token)) {
    $detail = is_object($token) && !empty($token->error_description) ? $token->error_description : 'Could not exchange Discord authorization code.';
    render_auth_error($detail);
}

$_SESSION['access_token'] = $token->access_token;
$_SESSION['refresh_token'] = $token->refresh_token;

$target = $verify_uri . rawurlencode($_SESSION['verify_owner']) . '/' . rawurlencode($_SESSION['verify_name']);
header('Location: ' . $target);
exit();
