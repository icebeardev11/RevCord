import { esc, csrfField, isValidHttpUrl, isAdminUser } from './security.mjs';
import { renderLandingPageView } from './landing-views.mjs';

export function appPath(cfg, rel = '/') {
  const clean = '/' + String(rel || '').replace(/^\/+/, '');
  return cfg.basePath + (rel === '' ? '/' : clean);
}

export function appUrl(cfg, rel = '/') {
  if (!rel) return cfg.appUrl;
  return cfg.appUrl + '/' + String(rel).replace(/^\/+/, '');
}

export function pageHead(cfg, title, extraHead = '') {
  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)} &mdash; ${esc(cfg.appName)}</title>
  <meta name="theme-color" content="#030404">
  <link rel="icon" type="image/svg+xml" href="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&family=Outfit:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${esc(appPath(cfg, '/styles/css/all.min.css'))}">
  <link rel="stylesheet" href="${esc(appPath(cfg, '/styles/revcord.css'))}?v=20261221b">
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js" defer></script>
  <script src="${esc(appPath(cfg, '/assets/revcord.js'))}?v=20261221b" defer></script>
  ${extraHead}
</head>`;
}

function recaptchaHead(cfg, action) {
  if (!cfg.recaptchaSiteKey || !cfg.recaptchaSecretKey) return '';
  return `<script src="https://www.google.com/recaptcha/api.js?render=${esc(cfg.recaptchaSiteKey)}"></script>
  <script>
    grecaptcha.ready(function () {
      grecaptcha.execute(${JSON.stringify(cfg.recaptchaSiteKey)}, { action: ${JSON.stringify(action)} }).then(function (token) {
        var el = document.getElementById('recaptchaResponse');
        if (el) el.value = token;
      });
    });
  </script>`;
}

export function renderLandingPage(cfg, stats, currentUser) {
  return renderLandingPageView(cfg, stats, currentUser);
}

export function renderTermsPage(cfg) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Terms & Privacy')}
<body>
  <nav class="rc-public-nav"><div class="rc-container" style="height:68px;display:flex;align-items:center;justify-content:space-between;"><a href="${esc(appPath(cfg, '/'))}" class="rc-brand-lockup"><img src="${esc(appPath(cfg, '/assets/revcord-logo.png'))}" class="rc-logo-img" alt="${esc(cfg.appName)}"><span>${esc(cfg.appName)}</span></a><a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-btn rc-btn-ghost">Dashboard</a></div></nav>
  <main class="rc-container" style="padding:44px 28px;max-width:860px;">
    <div class="rc-card">
      <h1 style="margin:0 0 10px;font-size:24px;">Terms of Service &amp; Privacy Policy</h1>
      <p style="color:var(--text-secondary);font-size:15px;">By creating an account or verifying through ${esc(cfg.appName)}, you agree to comply with Discord Terms of Service and Community Guidelines.</p>
      <h3 style="font-size:16px;margin-top:20px;">Data Collected</h3>
      <ul style="color:var(--text-secondary);padding-left:20px;line-height:1.85;font-size:14.5px;">
        <li>Account data: username, email address, and scrypt-hashed password.</li>
        <li>Member verification data: Discord User ID, username, avatar, OAuth2 tokens, country/IP for blacklist &amp; anti-VPN enforcement.</li>
        <li>Members can remove their verification data anytime via the <strong>Opt Out</strong> button on the verification page.</li>
      </ul>
    </div>
  </main>
</body>
</html>`;
}

export function renderMessagePage(cfg, title, message, isError = false, backUrl = '/') {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, title)}
<body class="rc-auth-screen">
  <div class="rc-auth-box" style="text-align:center;">
    <div class="rc-alert ${isError ? 'rc-alert-error' : 'rc-alert-info'}" style="justify-content:center;">
      <i class="fas ${isError ? 'fa-exclamation-triangle' : 'fa-info-circle'}"></i>
      <span>${esc(message)}</span>
    </div>
    <a href="${esc(appPath(cfg, backUrl))}" class="rc-btn rc-btn-primary" style="width:100%;">Return</a>
  </div>
</body>
</html>`;
}

function renderAuthProvidersBlock(cfg, providers, verb = 'Continue') {
  const p = providers || {};
  const googleConfigured = Boolean(p.google?.enabled);
  const discordConfigured = Boolean(p.discord?.enabled || cfg.clientId);

  const googleSvg = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.5 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"/></svg>`;

  return `<div class="rc-oauth-stack">
    <a href="${esc(appPath(cfg, '/auth/google-login'))}" class="rc-btn rc-oauth-btn rc-oauth-google">
      <span class="rc-oauth-left">${googleSvg}<span>${esc(verb)} with Google</span></span>
      ${googleConfigured ? '<i class="fas fa-chevron-right rc-oauth-arrow"></i>' : '<span class="rc-oauth-badge">Setup</span>'}
    </a>
    <a href="${esc(appPath(cfg, '/auth/discord-login'))}" class="rc-btn rc-oauth-btn rc-oauth-discord">
      <span class="rc-oauth-left"><i class="fab fa-discord" style="font-size:17px;"></i><span>${esc(verb)} with Discord</span></span>
      ${discordConfigured ? '<i class="fas fa-chevron-right rc-oauth-arrow"></i>' : '<span class="rc-oauth-badge">Setup</span>'}
    </a>
  </div>`;
}

export function renderLoginPage(cfg, sess, errMsg = null, prefillUser = '', providers = null, okMsg = null) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Sign In')}
<body class="rc-auth-screen">
  <div class="rc-auth-box">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.png'))}" class="rc-logo-img" alt="${esc(cfg.appName)}">
      <span style="font-size:18px;font-weight:700;">${esc(cfg.appName)}</span>
    </div>
    <h1 class="rc-auth-title">Sign In to ${esc(cfg.appName)}</h1>
    <p class="rc-auth-sub">New here? <a href="${esc(appPath(cfg, '/register/'))}">Create a ${esc(cfg.appName)} account</a>.</p>

    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}
    ${okMsg ? `<div class="rc-alert rc-alert-success"><i class="fas fa-check-circle"></i><span>${esc(okMsg)}</span></div>` : ''}

    ${renderAuthProvidersBlock(cfg, providers, 'Continue')}

    <div class="rc-divider">OR SIGN IN WITH ${esc(cfg.appName.toUpperCase())} ACCOUNT</div>

    <form method="post">
      ${csrfField(sess)}
      <div class="rc-form-group">
        <label class="rc-label">Username or Email</label>
        <input class="rc-input" type="text" name="username" value="${esc(prefillUser)}" placeholder="name@example.com or username" required>
      </div>
      <div class="rc-form-group">
        <div class="rc-label-row">
          <label class="rc-label">Password</label>
          <span style="font-size:13px;"><a href="${esc(appPath(cfg, '/forgot/'))}">Forgot password?</a></span>
        </div>
        <div class="rc-input-wrap">
          <input id="rcLoginPw" class="rc-input" style="padding-right:40px;" type="password" name="password" placeholder="Enter your password" required>
          <button type="button" class="rc-input-eye" onclick="RevCord.toggleEye('rcLoginPw', this)" aria-label="Show password"><i class="fas fa-eye"></i></button>
        </div>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">2FA Code <span style="color:var(--text-muted);font-weight:400;">(if enabled)</span></label>
        <input class="rc-input" type="text" name="twofactor" maxlength="6" placeholder="6-digit code" autocomplete="one-time-code">
      </div>
      <button type="submit" name="login" value="1" class="rc-btn rc-btn-primary" style="width:100%;">
        <img src="${esc(appPath(cfg, '/assets/revcord-logo.png'))}" class="rc-logo-img" style="width:16px;height:16px;" alt="">
        <span>Sign In with ${esc(cfg.appName)}</span>
      </button>
    </form>

    <details class="rc-magic-box">
      <summary><i class="fas fa-envelope-open-text"></i> Passwordless: Email Sign-In Link</summary>
      <form method="post" style="margin-top:12px;">
        ${csrfField(sess)}
        <div style="display:flex;gap:8px;">
          <input class="rc-input" type="email" name="magic_email" placeholder="Enter your account email" required style="height:40px;">
          <button type="submit" name="send_magic_link" value="1" class="rc-btn rc-btn-ghost rc-btn-sm" style="height:40px;">Send Link</button>
        </div>
      </form>
    </details>
  </div>
  <div style="position:fixed;bottom:18px;font-size:13px;color:var(--text-muted);">
    <a href="${esc(appPath(cfg, '/'))}" style="color:var(--text-secondary);background:var(--bg-card);border:1px solid var(--border-subtle);padding:8px 14px;border-radius:6px;display:inline-flex;align-items:center;gap:8px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.png'))}" class="rc-logo-img" style="width:16px;height:16px;" alt="">
      <span>${esc(cfg.appName)} &mdash; Home</span>
    </a>
  </div>
</body>
</html>`;
}

export function renderRegisterPage(cfg, sess, errMsg = null, prefill = {}, isFirstUser = false, providers = null) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Create Account', recaptchaHead(cfg, 'register'))}
<body class="rc-auth-screen">
  <div class="rc-auth-box">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.png'))}" class="rc-logo-img" alt="${esc(cfg.appName)}">
      <span style="font-size:18px;font-weight:700;">${esc(cfg.appName)}</span>
    </div>
    <h1 class="rc-auth-title">Create ${esc(cfg.appName)} Account</h1>
    <p class="rc-auth-sub">Already have an account? <a href="${esc(appPath(cfg, '/login/'))}">Sign in</a>.</p>

    ${isFirstUser ? `<div class="rc-alert rc-alert-info"><i class="fas fa-crown"></i><span>First registered account automatically receives <strong>Admin</strong> access.</span></div>` : ''}
    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}

    ${renderAuthProvidersBlock(cfg, providers, 'Sign up')}

    <div class="rc-divider">OR REGISTER WITH EMAIL &amp; PASSWORD</div>

    <form method="post">
      ${csrfField(sess)}
      <input type="hidden" name="recaptcha_response" id="recaptchaResponse">
      <div class="rc-form-group"><label class="rc-label">Username</label><input class="rc-input" type="text" name="username" minlength="3" maxlength="32" pattern="[A-Za-z0-9_-]+" value="${esc(prefill.username || '')}" placeholder="e.g. alex_admin" required><div class="rc-help">Used in your verify links (letters, numbers, - or _).</div></div>
      <div class="rc-form-group"><label class="rc-label">Email</label><input class="rc-input" type="email" name="email" value="${esc(prefill.email || '')}" placeholder="name@example.com" required></div>
      <div class="rc-form-group">
        <label class="rc-label">Password</label>
        <div class="rc-input-wrap">
          <input id="rcRegPw" class="rc-input" style="padding-right:40px;" type="password" name="password" minlength="6" placeholder="Minimum 6 characters" required>
          <button type="button" class="rc-input-eye" onclick="RevCord.toggleEye('rcRegPw', this)"><i class="fas fa-eye"></i></button>
        </div>
      </div>
      <p style="font-size:13px;color:var(--text-muted);margin:0 0 18px;">By registering you agree to our <a href="${esc(appPath(cfg, '/terms/'))}" target="_blank">Terms &amp; Privacy</a>.</p>
      <button type="submit" name="register" value="1" class="rc-btn rc-btn-primary" style="width:100%;">Create ${esc(cfg.appName)} Account</button>
    </form>
  </div>
</body>
</html>`;
}

export function renderForgotPage(cfg, sess, errMsg = null, okMsg = null) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Reset Password', recaptchaHead(cfg, 'forgot'))}
<body class="rc-auth-screen">
  <div class="rc-auth-box">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.png'))}" class="rc-logo-img" alt="${esc(cfg.appName)}">
      <span style="font-size:18px;font-weight:700;">${esc(cfg.appName)}</span>
    </div>
    <h1 class="rc-auth-title">Reset Password</h1>
    <p class="rc-auth-sub">Remembered it? <a href="${esc(appPath(cfg, '/login/'))}">Sign in</a>.</p>
    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}
    ${okMsg ? `<div class="rc-alert rc-alert-success"><i class="fas fa-check-circle"></i><span>${esc(okMsg)}</span></div>` : ''}
    <form method="post">
      ${csrfField(sess)}
      <input type="hidden" name="recaptcha_response" id="recaptchaResponse">
      <div class="rc-form-group"><label class="rc-label">Account Email</label><input class="rc-input" type="email" name="email" placeholder="name@example.com" required></div>
      <button type="submit" name="reset" value="1" class="rc-btn rc-btn-primary" style="width:100%;">Send Reset Email</button>
    </form>
  </div>
</body>
</html>`;
}

export function renderResetPasswordPage(cfg, sess, { token, valid, errMsg = null, okMsg = null }) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Set New Password')}
<body class="rc-auth-screen">
  <div class="rc-auth-box">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.png'))}" class="rc-logo-img" alt="${esc(cfg.appName)}">
      <span style="font-size:18px;font-weight:700;">${esc(cfg.appName)}</span>
    </div>
    <h1 class="rc-auth-title">Set New Password</h1>
    <p class="rc-auth-sub">Choose a new password for your account.</p>
    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}
    ${okMsg ? `<div class="rc-alert rc-alert-success"><i class="fas fa-check-circle"></i><span>${esc(okMsg)}</span></div>` : ''}
    ${
      valid && !okMsg
        ? `<form method="post">
            ${csrfField(sess)}
            <input type="hidden" name="token" value="${esc(token)}">
            <div class="rc-form-group">
              <label class="rc-label">New Password</label>
              <input class="rc-input" type="password" name="password" minlength="6" placeholder="Minimum 6 characters" required>
            </div>
            <div class="rc-form-group">
              <label class="rc-label">Confirm New Password</label>
              <input class="rc-input" type="password" name="confirm_password" minlength="6" placeholder="Re-enter password" required>
            </div>
            <button type="submit" name="do_reset" value="1" class="rc-btn rc-btn-primary" style="width:100%;">Update Password</button>
          </form>`
        : `<a href="${esc(appPath(cfg, '/login/'))}" class="rc-btn rc-btn-primary" style="width:100%;">Go to Sign In</a>`
    }
  </div>
</body>
</html>`;
}

export function renderVerifyPage(
  cfg,
  sess,
  {
    serverTitle,
    serverPic,
    serverEmoji,
    bannerUrl,
    verifyBio,
    accentColor,
    buttonText,
    socialLinks,
    requireCaptcha,
    closeOnComplete,
    status,
    bannedReason,
    redirectUrl,
    discordOAuthUrl,
    allowActions,
    hasClientId,
    passwordRequired = false,
    passwordError = null,
    joinError = null,
  }
) {
  const alerts = {
    added: ['rc-alert-success', 'fa-check-circle', 'Successfully verified! Your membership backup is active.'],
    optedout: ['rc-alert-success', 'fa-check-circle', 'You have opted out and your verification record was deleted.'],
    invalidlink: ['rc-alert-error', 'fa-exclamation-triangle', 'Invalid verification link. Expected /verify/{owner}/{server}.'],
    noserver: ['rc-alert-error', 'fa-exclamation-triangle', 'No matching server found.'],
    notconfigured: ['rc-alert-info', 'fa-info-circle', 'The server owner has not configured the Guild ID yet.'],
    nobot: ['rc-alert-error', 'fa-exclamation-triangle', 'Bot token is not configured for this server yet.'],
    authfailed: ['rc-alert-error', 'fa-exclamation-triangle', 'Discord authentication failed. Please retry.'],
    joinfailed: ['rc-alert-error', 'fa-exclamation-triangle', joinError ? `Verification failed (${joinError}). Check bot role hierarchy & OAuth Client ID/Secret.` : 'Bot could not verify or add your account. Ensure the bot is in the server with Manage Roles / Invite permissions.'],
    blacklisted: ['rc-alert-error', 'fa-ban', 'Your account, IP, or location is blacklisted on this server.'],
    banned: ['rc-alert-error', 'fa-ban', 'This server has been suspended: ' + (bannedReason || 'Policy violation')],
    vpndetect: ['rc-alert-error', 'fa-shield-alt', 'VPN or Proxy detected. Please disable your VPN and try again.'],
    mobile_blocked: ['rc-alert-error', 'fa-wifi', 'Mobile carrier / wireless networks are blocked on this server.'],
    account_too_young: ['rc-alert-error', 'fa-clock', 'Your Discord account does not meet the minimum account age requirement for this server.'],
    alt_blocked: ['rc-alert-error', 'fa-user-shield', 'Alternate / duplicate IP or device verification is blocked on this server.'],
    country_blocked: ['rc-alert-error', 'fa-globe', 'Verification is restricted in your country by server firewall rules.'],
    password_wrong: ['rc-alert-error', 'fa-lock', passwordError || 'Incorrect server password. Please try again.'],
    notauthed: ['rc-alert-error', 'fa-exclamation-triangle', 'Verify with Discord first before opting out.'],
    neveroptedin: ['rc-alert-info', 'fa-info-circle', 'You are not currently opted into this server.'],
    csrf: ['rc-alert-error', 'fa-exclamation-triangle', 'Security token expired. Refresh and try again.'],
  };

  const alertHtml = status && alerts[status]
    ? `<div class="rc-alert ${alerts[status][0]}" style="text-align:left;"><i class="fas ${alerts[status][1]}"></i><span>${esc(alerts[status][2])}</span></div>`
    : '';
  const refreshMeta = status === 'added' && isValidHttpUrl(redirectUrl)
    ? `<meta http-equiv="refresh" content="3;url=${esc(redirectUrl)}">`
    : '';
  const picSrc = serverPic && serverPic.startsWith('/') ? appPath(cfg, serverPic) : (serverPic || appPath(cfg, '/assets/default-avatar.svg'));
  const hasCustomAccent = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || '')) && !/^#(4f46e5|5865f2|6366f1)$/i.test(String(accentColor || ''));
  const btnBg = hasCustomAccent ? accentColor : '#86efac';
  const btnTextColor = hasCustomAccent ? '#ffffff' : '#03150d';
  const btnLabel = buttonText || 'Verify with Discord';
  const safeBanner = bannerUrl && isValidHttpUrl(bannerUrl) ? bannerUrl : '';
  const bodyBgStyle = safeBanner
    ? ` style="--vf-accent:${esc(btnBg)};--vf-ink:${btnTextColor};background-image:linear-gradient(rgba(2,3,3,0.78),rgba(2,3,3,0.92)),url('${esc(safeBanner)}');background-size:cover;background-position:center;background-attachment:fixed;"`
    : ` style="--vf-accent:${esc(btnBg)};--vf-ink:${btnTextColor};"`;
  const parsedSocials = Array.isArray(socialLinks) ? socialLinks.filter((l) => l && l.label && isValidHttpUrl(l.url)) : [];
  const isSuccess = status === 'added';
  const isError = status && alerts[status] && alerts[status][0] === 'rc-alert-error';
  const pillLabel = isSuccess ? 'VERIFIED' : isError ? 'ACTION REQUIRED' : 'ENCRYPTED GATE';
  const pillClass = isSuccess ? 'ok' : isError ? 'err' : '';

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Verify in ' + serverTitle, refreshMeta)}
<body class="rc-vf-body"${bodyBgStyle}>
  <!-- Animated Volumetric Backdrop -->
  <div class="rc-vf-grid" aria-hidden="true"></div>
  <div class="rc-vf-beam" aria-hidden="true"></div>
  <div class="rc-vf-orb a" aria-hidden="true"></div>
  <div class="rc-vf-orb b" aria-hidden="true"></div>
  <svg class="rc-vf-waves" viewBox="0 0 1440 240" fill="none" preserveAspectRatio="none" aria-hidden="true">
    <path class="rc-lx-wave-path w1" d="M-40 150 C 260 60, 520 220, 820 120 C 1100 30, 1280 180, 1480 110" stroke="url(#vfWave1)" stroke-width="1.3"/>
    <path class="rc-lx-wave-path w2" d="M-40 180 C 300 220, 540 80, 860 150 C 1140 210, 1300 70, 1480 140" stroke="url(#vfWave2)" stroke-width="1"/>
    <defs>
      <linearGradient id="vfWave1" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#86efac" stop-opacity="0"/>
        <stop offset="35%" stop-color="#86efac" stop-opacity="0.45"/>
        <stop offset="70%" stop-color="#5eead4" stop-opacity="0.3"/>
        <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
      </linearGradient>
      <linearGradient id="vfWave2" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#5eead4" stop-opacity="0"/>
        <stop offset="50%" stop-color="#86efac" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
      </linearGradient>
    </defs>
  </svg>

  <main class="rc-vf-wrap">
    <div class="rc-vf-card-shell">
      <div class="rc-vf-card-ring" aria-hidden="true"></div>
      <div class="rc-vf-card">
        <div class="rc-vf-pill ${pillClass}">
          <span class="rc-vf-pill-dot"></span>
          <span>${pillLabel}</span>
        </div>

        ${alertHtml ? `<div class="rc-vf-alert-wrap">${alertHtml}</div>` : ''}

        <!-- Orbital Animated Server Avatar -->
        <div class="rc-vf-avatar-stage">
          <div class="rc-vf-orbit-outer" aria-hidden="true"></div>
          <div class="rc-vf-orbit-inner" aria-hidden="true"></div>
          <div class="rc-vf-avatar-glow" aria-hidden="true"></div>
          ${
            isSuccess
              ? `<div class="rc-vf-success-ring"><i class="fas fa-check"></i></div>`
              : `<img class="rc-vf-avatar" src="${esc(picSrc)}" alt="Server Icon" onerror="this.src='${esc(appPath(cfg, '/assets/default-avatar.svg'))}'">`
          }
        </div>

        <h1 class="rc-vf-title">
          ${serverEmoji && !serverEmoji.startsWith('<') ? `<span class="rc-vf-emoji">${esc(serverEmoji)}</span>` : ''}${esc(serverTitle)}
        </h1>
        <p class="rc-vf-bio">${esc(verifyBio || 'Authorize with Discord so your membership & role can be safely restored if this community is lost or migrated.')}</p>

        <div class="rc-vf-badges" aria-hidden="true">
          <span><i class="fab fa-discord"></i> OAuth2</span>
          <span><i class="fas fa-shield-alt"></i> Anti-VPN</span>
          <span><i class="fas fa-lock"></i> Encrypted</span>
        </div>

        ${
          allowActions && passwordRequired
            ? `<form method="post" class="rc-vf-form">
                ${csrfField(sess)}
                <div class="rc-form-group" style="text-align:left;margin-bottom:14px;">
                  <label class="rc-label"><i class="fas fa-lock" style="margin-right:6px;color:var(--vf-accent);"></i>Server Password</label>
                  <input class="rc-input rc-vf-input" type="password" name="verify_password_input" placeholder="Enter server password to continue" required autofocus>
                </div>
                <button type="submit" name="unlock_verify" value="1" class="rc-vf-cta">
                  <span class="rc-vf-sheen" aria-hidden="true"></span>
                  <i class="fas fa-unlock"></i>
                  <span>Unlock Verification</span>
                </button>
              </form>`
            : allowActions
              ? `<div class="rc-vf-actions">
                  ${
                    requireCaptcha && discordOAuthUrl
                      ? `<button type="button" id="rcTurnstileBtn" class="rc-vf-turnstile" aria-label="Verify you are human" onclick="rcRunTurnstile(this)">
                          <span class="rc-vf-ts-box" aria-hidden="true">
                            <span class="rc-vf-ts-idle"></span>
                            <span class="rc-vf-ts-spin"></span>
                            <i class="fas fa-check rc-vf-ts-check"></i>
                          </span>
                          <span class="rc-vf-ts-label">Verify you are human</span>
                          <span class="rc-vf-ts-brand">
                            <i class="fas fa-shield-alt"></i>
                            <small>Shield</small>
                          </span>
                        </button>
                        <script>
                          function rcRunTurnstile(el){
                            if(el.classList.contains('is-checking')||el.classList.contains('is-done'))return;
                            el.classList.add('is-checking');
                            var lbl=el.querySelector('.rc-vf-ts-label');
                            if(lbl)lbl.textContent='Verifying session...';
                            setTimeout(function(){
                              el.classList.remove('is-checking');
                              el.classList.add('is-done');
                              if(lbl)lbl.textContent='Verified human';
                              var btn=document.getElementById('rcVerifyAuthBtn');
                              if(btn)btn.classList.remove('is-locked');
                            },750);
                          }
                        </script>`
                      : ''
                  }
                  ${
                    discordOAuthUrl
                      ? `<a id="rcVerifyAuthBtn" class="rc-vf-cta ${requireCaptcha ? 'is-locked' : ''}" href="${esc(discordOAuthUrl)}">
                          <span class="rc-vf-sheen" aria-hidden="true"></span>
                          <i class="fab fa-discord" style="font-size:18px;"></i>
                          <span>${esc(btnLabel)}</span>
                          <span class="rc-vf-arrow" aria-hidden="true">&rarr;</span>
                        </a>`
                      : `<button class="rc-vf-cta is-locked" disabled>
                          <i class="fab fa-discord" style="font-size:18px;"></i>
                          <span>${esc(btnLabel)}</span>
                        </button>
                        <div class="rc-vf-note">${!hasClientId ? 'Configure a Discord Bot in Dashboard &rarr; Bots to activate live OAuth.' : 'Verification currently unavailable.'}</div>`
                  }
                </div>`
              : ''
        }

        ${
          isSuccess && isValidHttpUrl(redirectUrl)
            ? `<div class="rc-vf-redirect-bar"><div class="rc-vf-redirect-fill"></div></div>
               <div class="rc-vf-note">Redirecting you back in 3 seconds...</div>`
            : ''
        }

        ${
          parsedSocials.length > 0
            ? `<div class="rc-vf-socials">
                ${parsedSocials.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener" class="rc-vf-social-pill">${esc(l.label)} <span>&nearr;</span></a>`).join('')}
              </div>`
            : ''
        }

        <div class="rc-vf-foot">
          <i class="fas fa-shield-alt" style="color:var(--vf-accent);font-size:10px;"></i>
          <span>Secured by <a href="${esc(appPath(cfg, '/'))}">${esc(cfg.appName)}</a></span>
          <span>&middot;</span>
          <a href="${esc(appPath(cfg, '/terms/'))}">Privacy</a>
        </div>
      </div>
    </div>
  </main>
  ${status === 'added' && closeOnComplete ? `<script>setTimeout(function(){window.close();}, 2000);</script>` : ''}
</body>
</html>`;
}

export function renderAppShell(cfg, user, servers, activeServer, flashes, title, activeKey, bodyHtml) {
  const isAdmin = isAdminUser(user);
  const theme = Number(user.darkmode) === 0 ? 'dark' : 'light';
  const activeServers = (servers || []).filter((s) => !s.deleted_at);
  const isMembersArea = activeKey.startsWith('members');
  const firstServer = activeServer || activeServers[0] || null;
  const userInitial = String(user.username || 'U').charAt(0).toUpperCase();
  const shortBrand = String(cfg.appName || 'revcord').toLowerCase().replace(/\s+/g, '');

  const titleIconMap = {
    dashboard: 'fa-th-large',
    servers: 'fa-server',
    bots: 'fa-robot',
    backups: 'fa-database',
    logs: 'fa-file-alt',
    blacklist: 'fa-ban',
    market: 'fa-tag',
    teams: 'fa-users-cog',
    settings: 'fa-cog',
    developers: 'fa-code',
    admin: 'fa-user-shield',
  };
  const topIcon = isMembersArea ? 'fa-users' : (titleIconMap[activeKey] || 'fa-th-large');

  const flashHtml = (flashes || [])
    .map(
      (f) => `<div class="rc-alert ${f.type === 'error' ? 'rc-alert-error' : 'rc-alert-success'}">
        <i class="fas ${f.type === 'error' ? 'fa-exclamation-triangle' : 'fa-check-circle'}"></i>
        <span>${esc(f.msg)}</span>
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
${pageHead(cfg, title, '<meta name="robots" content="noindex,nofollow">')}
<body>
<div class="rc-app">
  <div id="rcSidebarBackdrop" class="rc-sidebar-backdrop"></div>

  <aside id="rcSidebar" class="rc-sidebar">
    <button type="button" id="rcSidebarCollapse" class="rc-sidebar-collapse-btn" title="Collapse sidebar"><i class="fas fa-chevron-left"></i></button>

    <div class="rc-sidebar-brand-row">
      <a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-brand-wordmark" title="${esc(cfg.appName)}">
        <span>${esc(shortBrand)}</span><span class="rc-brand-dot">.</span>
      </a>
      <button type="button" class="rc-icon-btn rc-hide-collapsed" data-modal-open="rcCommandPalette" title="Quick Search (Ctrl+K)" style="width:28px;height:28px;font-size:12px;">
        <i class="fas fa-search"></i>
      </button>
    </div>

    <nav class="rc-sidebar-nav">
      <div class="rc-nav-group-label rc-hide-collapsed">Overview</div>
      <a class="rc-nav-link ${activeKey === 'dashboard' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard'))}"><i class="fas fa-th-large rc-nav-ico"></i><span class="rc-hide-collapsed">Dashboard</span></a>

      <div class="rc-nav-group-label rc-hide-collapsed">Manage</div>
      <a class="rc-nav-link ${activeKey === 'servers' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/servers'))}"><i class="fas fa-server rc-nav-ico"></i><span class="rc-hide-collapsed">Servers</span></a>

      <button type="button" class="rc-nav-link ${isMembersArea ? 'active' : ''}" data-accordion-toggle="rcMembersAccordion">
        <i class="fas fa-users rc-nav-ico"></i>
        <span class="rc-hide-collapsed" style="flex:1;">Members</span>
        <i class="fas fa-chevron-down rc-hide-collapsed" style="font-size:10px;color:var(--text-muted);"></i>
      </button>
      <div id="rcMembersAccordion" class="rc-nav-sublist rc-hide-collapsed ${isMembersArea || activeServers.length <= 3 ? 'open' : ''}">
        ${
          activeServers.length === 0
            ? `<a href="${esc(appPath(cfg, '/dashboard/servers/create'))}" class="rc-nav-subitem" style="color:var(--text-muted);"><i class="fas fa-plus"></i><span>Create server</span></a>`
            : activeServers
                .map(
                  (s) => `<a class="rc-nav-subitem ${activeKey === 'members-' + s.id ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/members/' + s.id))}">
                    <img src="${esc(s.pic && s.pic.startsWith('/') ? appPath(cfg, s.pic) : (s.pic || appPath(cfg, '/assets/default-avatar.svg')))}" alt="" onerror="this.src='${esc(appPath(cfg, '/assets/default-avatar.svg'))}'">
                    <span>${esc(s.name)}</span>
                  </a>`
                )
                .join('')
        }
      </div>

      <a class="rc-nav-link ${activeKey === 'bots' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/bots'))}"><i class="fas fa-robot rc-nav-ico"></i><span class="rc-hide-collapsed">Bots</span></a>
      <a class="rc-nav-link ${activeKey === 'market' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/market'))}"><i class="fas fa-tag rc-nav-ico"></i><span class="rc-hide-collapsed">Sell Members</span></a>
      <a class="rc-nav-link ${activeKey === 'backups' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/backups'))}"><i class="fas fa-database rc-nav-ico"></i><span class="rc-hide-collapsed">Backups</span></a>

      <div class="rc-nav-group-label rc-hide-collapsed">Security</div>
      <a class="rc-nav-link ${activeKey === 'blacklist' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/blacklist'))}"><i class="fas fa-ban rc-nav-ico"></i><span class="rc-hide-collapsed">Blacklist</span></a>
      <a class="rc-nav-link ${activeKey === 'teams' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/teams'))}"><i class="fas fa-users-cog rc-nav-ico"></i><span class="rc-hide-collapsed">Teams</span></a>
      <a class="rc-nav-link ${activeKey === 'settings' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/settings'))}"><i class="fas fa-cog rc-nav-ico"></i><span class="rc-hide-collapsed">Settings</span></a>

      <div class="rc-nav-group-label rc-hide-collapsed">Resources</div>
      <a class="rc-nav-link ${activeKey === 'logs' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/logs'))}"><i class="fas fa-chart-bar rc-nav-ico"></i><span class="rc-hide-collapsed">Logs &amp; Activity</span></a>
      <a class="rc-nav-link" href="${esc(appPath(cfg, '/market'))}"><i class="fas fa-store rc-nav-ico"></i><span class="rc-hide-collapsed">Marketplace</span></a>
      <a class="rc-nav-link ${activeKey === 'developers' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/developers'))}"><i class="fas fa-code rc-nav-ico"></i><span class="rc-hide-collapsed">Developers</span></a>
      ${isAdmin ? `<a class="rc-nav-link ${activeKey === 'admin' ? 'active' : ''}" href="${esc(appPath(cfg, '/admin/'))}"><i class="fas fa-user-shield rc-nav-ico"></i><span class="rc-hide-collapsed">Admin Panel</span></a>` : ''}
    </nav>

    <div class="rc-sidebar-bottom rc-hide-collapsed">
      ${
        firstServer
          ? `<a href="${esc(appUrl(cfg, '/v/' + encodeURIComponent(firstServer.name)))}" target="_blank" rel="noopener" class="rc-sidebar-quick-btn">
              <i class="fas fa-external-link-alt" style="font-size:11px;color:var(--mint);"></i>
              <span>View Verify Page</span>
            </a>`
          : `<a href="${esc(appPath(cfg, '/dashboard/servers/create'))}" class="rc-sidebar-quick-btn">
              <i class="fas fa-plus" style="font-size:11px;color:var(--mint);"></i>
              <span>Create First Server</span>
            </a>`
      }
      <div class="rc-sidebar-user-card">
        <div class="rc-sidebar-user-avatar">${esc(userInitial)}</div>
        <div class="rc-sidebar-user-info">
          <div class="rc-sidebar-user-name">${esc(user.username)}</div>
          <div class="rc-sidebar-user-meta">ID ${esc(user.id || '—')}</div>
        </div>
        <a href="${esc(appPath(cfg, '/dashboard/account/logout/'))}" class="rc-sidebar-logout-ico" title="Sign Out">
          <i class="fas fa-sign-out-alt" style="font-size:12px;"></i>
        </a>
      </div>
    </div>
  </aside>

  <div class="rc-main">
    <header class="rc-topbar">
      <div class="rc-topbar-left">
        <button type="button" class="rc-icon-btn rc-mobile-toggle" data-sidebar-toggle aria-label="Menu"><i class="fas fa-bars"></i></button>
        <h1 class="rc-page-title">
          <span class="rc-topbar-title-chip"><i class="fas ${topIcon}"></i></span>
          <span>${esc(title)}</span>
        </h1>
      </div>
      <div class="rc-topbar-right" style="gap:8px;">
        <button type="button" class="rc-icon-btn" onclick="RevCord.toggleTheme()" title="Toggle theme"><i class="fas fa-adjust"></i></button>
        <button type="button" class="rc-icon-btn" data-modal-open="rcCommandPalette" title="Quick Commands (Ctrl+K)"><i class="fas fa-terminal"></i></button>
        ${firstServer ? `<a href="${esc(appUrl(cfg, '/v/' + encodeURIComponent(firstServer.name)))}" target="_blank" rel="noopener" class="rc-icon-btn" title="Open Verify Page"><i class="fas fa-external-link-alt" style="font-size:13px;"></i></a>` : ''}
        <a href="${esc(appPath(cfg, '/dashboard/servers/create'))}" class="rc-btn rc-btn-mint rc-btn-sm" style="margin-left:4px;">
          <i class="fas fa-plus" style="font-size:11px;"></i> Add Server
        </a>
      </div>
    </header>

    <main class="rc-content">
      ${flashHtml}
      ${bodyHtml}
    </main>
  </div>
</div>

<!-- Quick Search FAB -->
<button type="button" class="rc-fab" data-modal-open="rcCommandPalette" title="Quick Search (Ctrl+K)">
  <i class="fas fa-search"></i>
</button>

<!-- Pull Members Modal -->
<div id="rcPullMembersModal" class="rc-modal-backdrop">
  <div class="rc-modal" style="max-width:500px;">
    <div class="rc-modal-head">
      <h3>Pull Members</h3>
      <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
    </div>
    <p style="margin:0 0 16px;font-size:14px;color:var(--text-secondary);">
      <a href="${esc(appPath(cfg, '/dashboard/bots'))}" style="text-decoration:underline;">Check Bot &amp; Invite setup</a>
    </p>

    <input type="hidden" id="rcPullSourceId">

    <div class="rc-form-group">
      <select id="rcPullTargetSelect" class="rc-select" onchange="RevCord.onPullTargetChange()">
        <option value="">Loading servers...</option>
      </select>
    </div>

    <div id="rcPullCustomGuildWrap" class="rc-form-group" style="display:none;">
      <input id="rcPullCustomGuild" class="rc-input rc-mono" placeholder="Enter destination Discord Guild ID (18 digits)">
    </div>

    <div class="rc-form-group rc-role-multi" id="rcPullRoleWrap">
      <button type="button" id="rcPullRoleBtn" class="rc-select" style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;text-align:left;" onclick="document.getElementById('rcPullRoleWrap').classList.toggle('open')">
        <span id="rcPullRoleLabel" style="color:var(--text-secondary);">Select role(s) to give</span>
        <i class="fas fa-chevron-down" style="font-size:11px;color:var(--text-muted);"></i>
      </button>
      <div id="rcPullRoleList" class="rc-role-list">
        <div style="padding:10px 12px;color:var(--text-muted);font-size:13.5px;">Select a target server first</div>
      </div>
    </div>

    <div class="rc-form-group">
      <input id="rcPullLimit" class="rc-input" type="number" min="1" placeholder="Number of members (Leave blank = all)">
    </div>

    <div class="rc-form-group">
      <label class="rc-label" style="display:flex;align-items:center;gap:6px;">
        <span>Join Delay</span>
        <i class="far fa-question-circle" style="color:var(--text-muted);" title="Wait between member joins to prevent Discord rate limits"></i>
      </label>
      <div style="display:flex;align-items:center;gap:12px;">
        <input id="rcPullDelayInput" class="rc-input" type="number" min="0" max="60" step="0.5" value="0" style="max-width:130px;text-align:center;" oninput="document.getElementById('rcPullDelaySlider').value=this.value">
        <span style="color:var(--text-secondary);font-size:14.5px;">seconds</span>
      </div>
      <input id="rcPullDelaySlider" class="rc-slider" type="range" min="0" max="30" step="0.5" value="0" oninput="document.getElementById('rcPullDelayInput').value=this.value;RevCord.updatePullEstimate()">
    </div>
    <div id="rcPullEstLabel" style="font-size:12.5px;color:var(--text-muted);margin:-6px 0 12px;">Estimated rate: instant burst (respects Discord API limits)</div>

    <div style="display:flex;flex-direction:column;gap:10px;margin:16px 0;">
      <a id="rcPullInviteBtn" href="#" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost" style="width:100%;">
        <i class="fab fa-discord"></i> Invite Discord bot
      </a>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <button type="button" class="rc-btn rc-btn-ghost" onclick="RevCord.refreshPullServers()"><i class="fas fa-sync-alt"></i> Refresh servers</button>
        <button type="button" class="rc-btn rc-btn-ghost" onclick="RevCord.refreshPullRoles()"><i class="fas fa-sync-alt"></i> Refresh roles</button>
      </div>
    </div>

    <label style="display:flex;align-items:center;gap:10px;font-size:14.5px;cursor:pointer;margin-bottom:18px;">
      <input id="rcPullPreventDupes" type="checkbox" style="width:17px;height:17px;accent-color:var(--accent-blue);">
      <span>Prevent duplicate members</span>
    </label>

    <div id="rcPullProgressBox" style="display:none;margin-bottom:16px;padding:12px 14px;border-radius:11px;background:#050706;border:1px solid var(--border-subtle);">
      <div style="display:flex;justify-content:space-between;font-size:13px;color:var(--text-secondary);">
        <span id="rcPullProgressText">Starting pull...</span>
        <span id="rcPullProgressPct">0%</span>
      </div>
      <div class="rc-progress-track" style="margin:8px 0 10px;"><div id="rcPullProgressBar" class="rc-progress-bar"></div></div>
      <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;margin-bottom:8px;text-align:center;">
        <div style="padding:5px 2px;border-radius:7px;background:#090c0b;border:1px solid var(--border-subtle);"><div id="pmAdded" style="font-size:13px;font-weight:700;color:#86efac;">0</div><div style="font-size:9.5px;color:var(--text-muted);">Added</div></div>
        <div style="padding:5px 2px;border-radius:7px;background:#090c0b;border:1px solid var(--border-subtle);"><div id="pmSkip" style="font-size:13px;font-weight:700;color:#fcd34d;">0</div><div style="font-size:9.5px;color:var(--text-muted);">Skip</div></div>
        <div style="padding:5px 2px;border-radius:7px;background:#090c0b;border:1px solid var(--border-subtle);"><div id="pmMax" style="font-size:13px;font-weight:700;color:#fb923c;">0</div><div style="font-size:9.5px;color:var(--text-muted);">Max 100</div></div>
        <div style="padding:5px 2px;border-radius:7px;background:#090c0b;border:1px solid var(--border-subtle);"><div id="pmDeauth" style="font-size:13px;font-weight:700;color:#f87171;">0</div><div style="font-size:9.5px;color:var(--text-muted);">Deauth</div></div>
        <div style="padding:5px 2px;border-radius:7px;background:#090c0b;border:1px solid var(--border-subtle);"><div id="pmFail" style="font-size:13px;font-weight:700;color:#ef4444;">0</div><div style="font-size:9.5px;color:var(--text-muted);">Fail</div></div>
      </div>
      <div id="rcPullConsole" style="height:150px;overflow-y:auto;padding:8px 10px;border-radius:8px;background:#020403;border:1px solid #1b221e;font-family:'JetBrains Mono',monospace;font-size:11px;line-height:1.5;color:#9ea8a2;">
        <div style="color:#5c6861;">&gt; Waiting for pull output...</div>
      </div>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:10px;">
      <button type="button" class="rc-btn rc-btn-ghost" data-modal-close onclick="RevCord.cancelPullPoll()">Close</button>
      <button type="button" id="rcStartPullBtn" class="rc-btn rc-btn-primary" onclick="RevCord.startPullJob()">Start Pulling</button>
    </div>
  </div>
</div>

<!-- Command Palette -->
<div id="rcCommandPalette" class="rc-modal-backdrop">
  <div class="rc-modal" style="max-width:540px;padding:18px;">
    <div style="display:flex;align-items:center;gap:10px;padding-bottom:12px;border-bottom:1px solid var(--border-subtle);margin-bottom:10px;">
      <i class="fas fa-search" style="color:var(--text-muted);"></i>
      <input id="rcCmdInput" type="text" placeholder="Jump to server, members, bots, email settings, or logs..." style="flex:1;background:transparent;border:none;outline:none;color:var(--text-primary);font-size:14.5px;">
      <span class="rc-kbd">ESC</span>
    </div>
    <div id="rcCmdList" style="display:flex;flex-direction:column;gap:4px;max-height:340px;overflow-y:auto;">
      <a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-chart-line"></i> Dashboard</a>
      <a href="${esc(appPath(cfg, '/dashboard/servers'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-server"></i> Manage Servers</a>
      <a href="${esc(appPath(cfg, '/dashboard/bots'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-robot"></i> Discord Bots</a>
      <a href="${esc(appPath(cfg, '/dashboard/backups'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-database"></i> Backups</a>
      <a href="${esc(appPath(cfg, '/dashboard/logs'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-file-alt"></i> Logs</a>
      <a href="${esc(appPath(cfg, '/dashboard/blacklist'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-ban"></i> Blacklist</a>
      <a href="${esc(appPath(cfg, '/dashboard/teams'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-users-cog"></i> Team Access &amp; Staff</a>
      <a href="${esc(appPath(cfg, '/tools/calculator'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-calculator"></i> Pull Time Calculator</a>
      <a href="${esc(appPath(cfg, '/dashboard/settings'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-cog"></i> Settings &amp; Email</a>
      <a href="${esc(appPath(cfg, '/dashboard/developers'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-code"></i> Developers</a>
      ${activeServers.map((s) => `<a href="${esc(appPath(cfg, '/dashboard/members/' + s.id))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-users"></i> Members: ${esc(s.name)}</a>`).join('')}
    </div>
  </div>
</div>
</body>
</html>`;
}
