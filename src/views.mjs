import { esc, csrfField, isValidHttpUrl } from './security.mjs';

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
  <meta name="theme-color" content="#4f46e5">
  <link rel="icon" type="image/svg+xml" href="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}">
  <link rel="stylesheet" href="${esc(appPath(cfg, '/styles/css/all.min.css'))}">
  <link rel="stylesheet" href="${esc(appPath(cfg, '/styles/revcord.css'))}">
  <script src="${esc(appPath(cfg, '/assets/revcord.js'))}" defer></script>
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
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Discord Community Shield & Member Recovery')}
<body>
  <nav class="rc-public-nav">
    <div class="rc-container" style="height:68px;display:flex;align-items:center;justify-content:space-between;gap:16px;">
      <a href="${esc(appPath(cfg, '/'))}" class="rc-brand-lockup">
        <img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" alt="${esc(cfg.appName)}" class="rc-logo-mark">
        <span>${esc(cfg.appName)}</span>
      </a>
      <div style="display:flex;align-items:center;gap:18px;font-size:14.5px;">
        <a href="#features" style="color:var(--text-secondary);">Features</a>
        <a href="${esc(appPath(cfg, '/terms/'))}" style="color:var(--text-secondary);">Terms &amp; Privacy</a>
        ${
          currentUser
            ? `<a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-btn rc-btn-primary">Open Dashboard</a>`
            : `<a href="${esc(appPath(cfg, '/login/'))}" class="rc-btn rc-btn-ghost">Sign In</a>
               <a href="${esc(appPath(cfg, '/register/'))}" class="rc-btn rc-btn-primary">Get Started</a>`
        }
      </div>
    </div>
  </nav>

  <main class="rc-container" style="padding:72px 28px 84px;">
    <section style="text-align:center;max-width:760px;margin:0 auto 60px;">
      <h1 style="font-size:clamp(34px,5vw,54px);font-weight:800;letter-spacing:-0.03em;line-height:1.1;margin:0 0 18px;">
        Verify, Protect &amp; Restore Your Discord Server
      </h1>
      <p style="color:var(--text-secondary);font-size:17px;margin:0 0 30px;">
        Back up verified Discord members via official OAuth2, block VPNs and raiders in real time, and restore your community with one click or <code>/pull</code>.
      </p>
      <div style="display:flex;justify-content:center;flex-wrap:wrap;gap:12px;">
        <a href="${esc(appPath(cfg, currentUser ? '/dashboard' : '/register/'))}" class="rc-btn rc-btn-primary rc-btn-lg">${currentUser ? 'Open Dashboard' : 'Get Started'}</a>
        ${cfg.discordInvite ? `<a href="${esc(cfg.discordInvite)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost rc-btn-lg"><i class="fab fa-discord"></i> Add Bot</a>` : ''}
        <a href="${esc(appPath(cfg, '/login/'))}" class="rc-btn rc-btn-ghost rc-btn-lg">Sign In</a>
      </div>
    </section>

    <section class="rc-stat-row" style="margin-bottom:28px;">
      <div class="rc-metric-card"><div class="rc-metric-top"><span>Protected Servers</span><span class="rc-metric-ico"><i class="fas fa-server"></i></span></div><div class="rc-metric-num">${stats.servers.toLocaleString()}</div></div>
      <div class="rc-metric-card"><div class="rc-metric-top"><span>Registered Owners</span><span class="rc-metric-ico"><i class="fas fa-user-shield"></i></span></div><div class="rc-metric-num">${stats.users.toLocaleString()}</div></div>
      <div class="rc-metric-card"><div class="rc-metric-top"><span>Stored Members</span><span class="rc-metric-ico"><i class="fas fa-users"></i></span></div><div class="rc-metric-num">${stats.members.toLocaleString()}</div></div>
    </section>

    <section id="features" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px;">
      <div class="rc-card"><h3 style="margin:0 0 8px;font-size:16px;"><i class="fas fa-key" style="color:var(--accent-blue);margin-right:8px;"></i>OAuth2 Member Vault</h3><p style="margin:0;color:var(--text-secondary);font-size:14px;">Automatically stores and refreshes <code>guilds.join</code> tokens with cross-server migration.</p></div>
      <div class="rc-card"><h3 style="margin:0 0 8px;font-size:16px;"><i class="fas fa-shield-alt" style="color:var(--accent-emerald);margin-right:8px;"></i>Anti-VPN &amp; Blacklist</h3><p style="margin:0;color:var(--text-secondary);font-size:14px;">Detect VPN/proxy users and enforce per-server Discord ID &amp; IP blacklists automatically.</p></div>
      <div class="rc-card"><h3 style="margin:0 0 8px;font-size:16px;"><i class="fas fa-robot" style="color:#818cf8;margin-right:8px;"></i>Multi-Bot Health Checks</h3><p style="margin:0;color:var(--text-secondary);font-size:14px;">Bind bots per server, test live Discord API connectivity, and run <code>/pull</code> or <code>/status</code>.</p></div>
      <div class="rc-card"><h3 style="margin:0 0 8px;font-size:16px;"><i class="fas fa-envelope" style="color:#a5b4fc;margin-right:8px;"></i>Email Alerts &amp; REST API</h3><p style="margin:0;color:var(--text-secondary);font-size:14px;">Configure SMTP, Resend, or Mailjet emails alongside scoped API keys and TOTP 2FA.</p></div>
    </section>
  </main>

  <footer style="border-top:1px solid var(--border-subtle);padding:22px 28px;text-align:center;color:var(--text-muted);font-size:13.5px;">
    &copy; ${new Date().getFullYear()} ${esc(cfg.appName)} &bull; <a href="${esc(appPath(cfg, '/terms/'))}">Terms &amp; Privacy</a>
  </footer>
</body>
</html>`;
}

export function renderTermsPage(cfg) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Terms & Privacy')}
<body>
  <nav class="rc-public-nav"><div class="rc-container" style="height:68px;display:flex;align-items:center;justify-content:space-between;"><a href="${esc(appPath(cfg, '/'))}" class="rc-brand-lockup"><img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" class="rc-logo-mark" alt="${esc(cfg.appName)}"><span>${esc(cfg.appName)}</span></a><a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-btn rc-btn-ghost">Dashboard</a></div></nav>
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

export function renderLoginPage(cfg, sess, errMsg = null, prefillUser = '') {
  const discordLoginUrl = cfg.clientId ? appPath(cfg, '/auth/discord-login') : null;
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Sign In')}
<body class="rc-auth-screen">
  <div class="rc-auth-box">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" class="rc-logo-mark" alt="${esc(cfg.appName)}">
      <span style="font-size:18px;font-weight:700;">${esc(cfg.appName)}</span>
    </div>
    <h1 class="rc-auth-title">Sign In</h1>
    <p class="rc-auth-sub">New to ${esc(cfg.appName)}? <a href="${esc(appPath(cfg, '/register/'))}">Create new account</a>.</p>

    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}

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
      <button type="submit" name="login" value="1" class="rc-btn rc-btn-primary" style="width:100%;">Sign In</button>
    </form>

    <div class="rc-divider">OR CONTINUE WITH</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
      ${
        discordLoginUrl
          ? `<a href="${esc(discordLoginUrl)}" class="rc-btn rc-btn-primary" style="background:#5865f2;"><i class="fab fa-discord"></i> Discord</a>`
          : `<button type="button" class="rc-btn rc-btn-ghost" disabled title="Configure DISCORD_CLIENT_ID in .env"><i class="fab fa-discord"></i> Discord</button>`
      }
      <a href="${esc(appPath(cfg, '/register/'))}" class="rc-btn rc-btn-ghost"><i class="fas fa-user-plus"></i> Register</a>
    </div>
  </div>
  <div style="position:fixed;bottom:18px;font-size:13px;color:var(--text-muted);">
    <a href="${esc(appPath(cfg, '/'))}" style="color:var(--text-secondary);background:var(--bg-card);border:1px solid var(--border-subtle);padding:8px 14px;border-radius:6px;display:inline-flex;align-items:center;gap:8px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" style="width:16px;height:16px;border-radius:4px;" alt="">
      <span>${esc(cfg.appName)} &mdash; Home</span>
    </a>
  </div>
</body>
</html>`;
}

export function renderRegisterPage(cfg, sess, errMsg = null, prefill = {}, isFirstUser = false) {
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Create Account', recaptchaHead(cfg, 'register'))}
<body class="rc-auth-screen">
  <div class="rc-auth-box">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" class="rc-logo-mark" alt="${esc(cfg.appName)}">
      <span style="font-size:18px;font-weight:700;">${esc(cfg.appName)}</span>
    </div>
    <h1 class="rc-auth-title">Create Account</h1>
    <p class="rc-auth-sub">Already have an account? <a href="${esc(appPath(cfg, '/login/'))}">Sign in</a>.</p>

    ${isFirstUser ? `<div class="rc-alert rc-alert-info"><i class="fas fa-crown"></i><span>First registered account automatically receives <strong>Admin</strong> access.</span></div>` : ''}
    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}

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
      <button type="submit" name="register" value="1" class="rc-btn rc-btn-primary" style="width:100%;">Create Account</button>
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
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" class="rc-logo-mark" alt="${esc(cfg.appName)}">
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
      <img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" class="rc-logo-mark" alt="${esc(cfg.appName)}">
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
    joinfailed: ['rc-alert-error', 'fa-exclamation-triangle', 'Bot could not verify or add your account. Ensure the bot is in the server with Manage Roles / Invite permissions.'],
    blacklisted: ['rc-alert-error', 'fa-ban', 'Your account or IP is blacklisted on this server.'],
    banned: ['rc-alert-error', 'fa-ban', 'This server has been suspended: ' + (bannedReason || 'Policy violation')],
    vpndetect: ['rc-alert-error', 'fa-shield-alt', 'VPN or Proxy detected. Please disable your VPN and try again.'],
    mobile_blocked: ['rc-alert-error', 'fa-wifi', 'Mobile carrier / wireless networks are blocked on this server.'],
    account_too_young: ['rc-alert-error', 'fa-clock', 'Your Discord account does not meet the minimum account age requirement for this server.'],
    alt_blocked: ['rc-alert-error', 'fa-user-shield', 'Alternate / duplicate IP verification is blocked on this server.'],
    country_blocked: ['rc-alert-error', 'fa-globe', 'Verification is restricted in your country by server firewall rules.'],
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
  const btnBg = /^#[0-9a-fA-F]{6}$/.test(String(accentColor || '')) ? accentColor : '#5865f2';
  const btnLabel = buttonText || 'Verify with Discord';
  const safeBanner = bannerUrl && isValidHttpUrl(bannerUrl) ? bannerUrl : '';
  const bodyBgStyle = safeBanner
    ? ` style="background:linear-gradient(rgba(9,9,13,0.74),rgba(9,9,13,0.88)),url('${esc(safeBanner)}') center/cover no-repeat fixed;"`
    : '';
  const parsedSocials = Array.isArray(socialLinks) ? socialLinks.filter((l) => l && l.label && isValidHttpUrl(l.url)) : [];

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Verify in ' + serverTitle, refreshMeta)}
<body class="rc-auth-screen"${bodyBgStyle}>
  <div class="rc-auth-box" style="max-width:450px;text-align:center;">
    ${alertHtml}
    <img class="rc-verify-avatar" src="${esc(picSrc)}" alt="Server Icon" onerror="this.src='${esc(appPath(cfg, '/assets/default-avatar.svg'))}'">
    <h1 style="margin:0 0 8px;font-size:24px;font-weight:700;">${serverEmoji && !serverEmoji.startsWith('<') ? `${esc(serverEmoji)} ` : ''}${esc(serverTitle)}</h1>
    <p style="color:var(--text-secondary);font-size:14.5px;margin:0 0 22px;">${esc(verifyBio || 'Authorize with Discord so your membership & role can be safely restored if this community is lost or migrated.')}</p>
    ${
      allowActions
        ? `<div style="display:flex;flex-direction:column;gap:10px;">
            ${
              requireCaptcha && discordOAuthUrl
                ? `<label style="display:flex;align-items:center;justify-content:center;gap:10px;padding:12px 14px;border:1px solid var(--border-subtle);border-radius:6px;background:var(--bg-canvas);cursor:pointer;font-size:14px;">
                    <input id="rcHumanCheck" type="checkbox" style="width:17px;height:17px;accent-color:${esc(btnBg)};" onchange="var btn=document.getElementById('rcVerifyAuthBtn');if(btn){btn.style.pointerEvents=this.checked?'auto':'none';btn.style.opacity=this.checked?'1':'0.45';}">
                    <span>I confirm I am human (required)</span>
                  </label>`
                : ''
            }
            ${
              discordOAuthUrl
                ? `<a id="rcVerifyAuthBtn" class="rc-btn rc-btn-primary rc-btn-lg" style="background:${esc(btnBg)};width:100%;${requireCaptcha ? 'pointer-events:none;opacity:0.45;' : ''}" href="${esc(discordOAuthUrl)}"><i class="fab fa-discord"></i> ${esc(btnLabel)}</a>`
                : `<button class="rc-btn rc-btn-primary rc-btn-lg" style="background:${esc(btnBg)};width:100%;opacity:0.55;" disabled><i class="fab fa-discord"></i> ${esc(btnLabel)}</button>
                   <div style="font-size:12.5px;color:var(--text-muted);">${!hasClientId ? 'Configure a Discord Bot in Dashboard -> Bots to activate live OAuth.' : 'Verification currently unavailable.'}</div>`
            }
            <form method="post">${csrfField(sess)}<button type="submit" name="optout" value="1" class="rc-btn rc-btn-danger-outline" style="width:100%;">Opt Out</button></form>
          </div>`
        : ''
    }
    ${
      parsedSocials.length > 0
        ? `<div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-top:18px;">
            ${parsedSocials.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost rc-btn-sm">${esc(l.label)}</a>`).join('')}
          </div>`
        : ''
    }
    <div style="margin-top:20px;font-size:13px;color:var(--text-muted);">Secured by <a href="${esc(appPath(cfg, '/'))}">${esc(cfg.appName)}</a> &bull; <a href="${esc(appPath(cfg, '/terms/'))}">Privacy</a></div>
  </div>
  ${status === 'added' && closeOnComplete ? `<script>setTimeout(function(){window.close();}, 2000);</script>` : ''}
</body>
</html>`;
}

export function renderAppShell(cfg, user, servers, activeServer, flashes, title, activeKey, bodyHtml) {
  const isAdmin = Boolean(user.admin);
  const theme = Number(user.darkmode) === 0 ? 'dark' : 'light';
  const activeServers = (servers || []).filter((s) => !s.deleted_at);
  const isMembersArea = activeKey.startsWith('members');
  const headerServerLabel = activeServer ? activeServer.name : 'Select server';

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

    <div class="rc-sidebar-top">
      <a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-brand-lockup" title="${esc(cfg.appName)}">
        <img src="${esc(appPath(cfg, '/assets/revcord-logo.svg'))}" class="rc-logo-mark" alt="${esc(cfg.appName)}">
        <span class="rc-hide-collapsed">${esc(cfg.appName)}</span>
      </a>
      <span class="rc-slash-sep rc-hide-collapsed">/</span>
      <div class="rc-dropdown rc-hide-collapsed" style="flex:1;min-width:0;">
        <button type="button" class="rc-server-switcher" data-dropdown-toggle>
          <span>${esc(headerServerLabel)}</span>
          <i class="fas fa-sort" style="font-size:11px;color:var(--text-muted);"></i>
        </button>
        <div class="rc-dropdown-menu" style="left:0;right:auto;width:225px;">
          <a class="rc-dropdown-item" href="${esc(appPath(cfg, '/dashboard'))}"><i class="fas fa-layer-group"></i> All servers</a>
          ${activeServers
            .map(
              (s) => `<a class="rc-dropdown-item" href="${esc(appPath(cfg, '/dashboard/members/' + s.id))}">
                <img src="${esc(s.pic && s.pic.startsWith('/') ? appPath(cfg, s.pic) : (s.pic || appPath(cfg, '/assets/default-avatar.svg')))}" style="width:18px;height:18px;border-radius:4px;object-fit:cover;" alt="">
                <span style="overflow:hidden;text-overflow:ellipsis;">${esc(s.name)}</span>
              </a>`
            )
            .join('')}
          <div style="border-top:1px solid var(--border-subtle);margin:5px 0;"></div>
          <a class="rc-dropdown-item" href="${esc(appPath(cfg, '/dashboard/servers'))}" style="color:#818cf8;"><i class="fas fa-plus"></i> Manage servers</a>
        </div>
      </div>
    </div>

    <div class="rc-sidebar-search-wrap rc-hide-collapsed">
      <button type="button" class="rc-search-trigger" data-modal-open="rcCommandPalette">
        <span><i class="fas fa-search" style="margin-right:7px;"></i>Search...</span>
        <span class="rc-kbd">Ctrl+K</span>
      </button>
    </div>

    <nav class="rc-sidebar-nav">
      <a class="rc-nav-link ${activeKey === 'dashboard' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard'))}"><i class="fas fa-chart-line rc-nav-ico"></i><span class="rc-hide-collapsed">Dashboard</span></a>

      <button type="button" class="rc-nav-link ${isMembersArea ? 'active' : ''}" data-accordion-toggle="rcMembersAccordion">
        <i class="fas fa-users rc-nav-ico"></i>
        <span class="rc-hide-collapsed" style="flex:1;">Members</span>
        <i class="fas fa-chevron-down rc-hide-collapsed" style="font-size:11px;color:var(--text-muted);"></i>
      </button>
      <div id="rcMembersAccordion" class="rc-nav-sublist rc-hide-collapsed ${isMembersArea || activeServers.length <= 4 ? 'open' : ''}">
        ${
          activeServers.length === 0
            ? `<a href="${esc(appPath(cfg, '/dashboard/servers'))}" class="rc-nav-subitem" style="color:var(--text-muted);"><i class="fas fa-plus-circle"></i><span>Create a server</span></a>`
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

      <a class="rc-nav-link ${activeKey === 'servers' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/servers'))}"><i class="fas fa-server rc-nav-ico"></i><span class="rc-hide-collapsed">Servers</span></a>
      <a class="rc-nav-link ${activeKey === 'bots' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/bots'))}"><i class="fas fa-robot rc-nav-ico"></i><span class="rc-hide-collapsed">Bots</span></a>
      <a class="rc-nav-link ${activeKey === 'backups' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/backups'))}"><i class="fas fa-database rc-nav-ico"></i><span class="rc-hide-collapsed">Backups</span></a>
      <a class="rc-nav-link ${activeKey === 'logs' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/logs'))}"><i class="fas fa-file-alt rc-nav-ico"></i><span class="rc-hide-collapsed">Logs</span></a>
      <a class="rc-nav-link ${activeKey === 'blacklist' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/blacklist'))}"><i class="fas fa-ban rc-nav-ico"></i><span class="rc-hide-collapsed">Blacklist</span></a>
      <a class="rc-nav-link ${activeKey === 'settings' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/settings'))}"><i class="fas fa-cog rc-nav-ico"></i><span class="rc-hide-collapsed">Settings</span></a>
      <a class="rc-nav-link ${activeKey === 'developers' ? 'active' : ''}" href="${esc(appPath(cfg, '/dashboard/developers'))}"><i class="fas fa-code rc-nav-ico"></i><span class="rc-hide-collapsed">Developers</span></a>
      ${isAdmin ? `<a class="rc-nav-link ${activeKey === 'admin' ? 'active' : ''}" href="${esc(appPath(cfg, '/admin/'))}"><i class="fas fa-user-shield rc-nav-ico"></i><span class="rc-hide-collapsed">Admin Panel</span></a>` : ''}
    </nav>

    <div class="rc-sidebar-footer rc-hide-collapsed">
      ${cfg.discordSupport ? `<a href="${esc(cfg.discordSupport)}" target="_blank" rel="noopener" class="rc-sidebar-footer-link"><i class="far fa-comment-dots"></i> Support Server</a>` : ''}
      <a href="${esc(appPath(cfg, '/dashboard/developers'))}" class="rc-sidebar-footer-link"><i class="fas fa-book-open"></i> Documentation</a>
      <div class="rc-sidebar-meta">
        <a href="${esc(appPath(cfg, '/terms/'))}">Privacy</a><span>&middot;</span>
        <a href="${esc(appPath(cfg, '/terms/'))}">Terms</a><span>&middot;</span>
        <span>${esc(cfg.appName)}</span>
      </div>
    </div>
  </aside>

  <div class="rc-main">
    <header class="rc-topbar">
      <div class="rc-topbar-left">
        <button type="button" class="rc-icon-btn rc-mobile-toggle" data-sidebar-toggle aria-label="Menu"><i class="fas fa-bars"></i></button>
        <h1 class="rc-page-title">${esc(title)}</h1>
      </div>
      <div class="rc-topbar-right">
        <a href="${esc(appPath(cfg, '/dashboard/developers'))}" class="rc-icon-btn" title="API & Developers"><i class="fas fa-globe"></i></a>
        <button type="button" class="rc-icon-btn" onclick="RevCord.toggleTheme()" title="Toggle dark/light theme"><i class="fas fa-adjust"></i></button>
        <button type="button" class="rc-icon-btn" data-modal-open="rcCommandPalette" title="Quick Commands (Ctrl+K)"><i class="fas fa-terminal"></i></button>
        <div class="rc-dropdown">
          <button type="button" class="rc-icon-btn" data-dropdown-toggle title="Account">
            <i class="far fa-user-circle" style="font-size:18px;"></i>
          </button>
          <div class="rc-dropdown-menu">
            <div style="padding:8px 10px;border-bottom:1px solid var(--border-subtle);margin-bottom:4px;">
              <div style="font-weight:600;font-size:14px;">${esc(user.username)}</div>
              <div style="font-size:12px;color:var(--text-muted);word-break:break-all;">${esc(user.email)}</div>
            </div>
            <a class="rc-dropdown-item" href="${esc(appPath(cfg, '/dashboard/settings'))}"><i class="fas fa-cog"></i> Settings &amp; Email</a>
            <a class="rc-dropdown-item" href="${esc(appPath(cfg, '/dashboard/bots'))}"><i class="fas fa-robot"></i> Manage Bots</a>
            <a class="rc-dropdown-item" href="${esc(appPath(cfg, '/dashboard/account/logout/'))}" style="color:#f87171;"><i class="fas fa-sign-out-alt"></i> Sign Out</a>
          </div>
        </div>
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
      <input id="rcPullDelaySlider" class="rc-slider" type="range" min="0" max="30" step="0.5" value="0" oninput="document.getElementById('rcPullDelayInput').value=this.value">
    </div>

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

    <div id="rcPullProgressBox" style="display:none;margin-bottom:16px;padding:12px 14px;border-radius:6px;background:var(--bg-canvas);border:1px solid var(--border-subtle);">
      <div style="display:flex;justify-content:space-between;font-size:13.5px;color:var(--text-secondary);">
        <span id="rcPullProgressText">Starting pull...</span>
        <span id="rcPullProgressPct">0%</span>
      </div>
      <div class="rc-progress-track"><div id="rcPullProgressBar" class="rc-progress-bar"></div></div>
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
      <a href="${esc(appPath(cfg, '/dashboard/settings'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-cog"></i> Settings &amp; Email</a>
      <a href="${esc(appPath(cfg, '/dashboard/developers'))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-code"></i> Developers</a>
      ${activeServers.map((s) => `<a href="${esc(appPath(cfg, '/dashboard/members/' + s.id))}" class="rc-dropdown-item rc-cmd-item"><i class="fas fa-users"></i> Members: ${esc(s.name)}</a>`).join('')}
    </div>
  </div>
</div>
</body>
</html>`;
}
