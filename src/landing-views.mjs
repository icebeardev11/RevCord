import { esc } from './security.mjs';
import { appPath, pageHead } from './views.mjs';

export function renderLandingPageView(cfg, stats, currentUser) {
  const startHref = appPath(cfg, currentUser ? '/dashboard' : '/register/');
  const loginHref = appPath(cfg, currentUser ? '/dashboard' : '/login/');
  const dashHref = appPath(cfg, '/dashboard');
  const logoSrc = appPath(cfg, '/assets/revcord-logo.png');
  const shortBrand = String(cfg.appName || 'revcord').toLowerCase().replace(/\s+/g, '');
  const domainHint = `${shortBrand}.app/`;
  const year = new Date().getFullYear();

  const srvRaw = Number(stats?.servers || 0);
  const usrRaw = Number(stats?.users || 0);
  const memRaw = Number(stats?.members || 0);
  const srvCount = srvRaw.toLocaleString();
  const usrCount = usrRaw.toLocaleString();
  const memCount = memRaw.toLocaleString();

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Discord Verification, Shield & Member Recovery')}
<body class="rc-hate-body">
  <!-- Floating Glass Pill Navigation -->
  <header class="rc-lx-nav">
    <div class="rc-lx-nav-pill">
      <a href="${esc(appPath(cfg, '/'))}" class="rc-lx-brand">
        <img src="${esc(logoSrc)}" alt="${esc(cfg.appName)}" class="rc-lx-brand-avatar">
        <span>${esc(shortBrand)}</span>
      </a>
      <nav class="rc-lx-links" aria-label="Primary">
        <a href="#workflow">Workflow</a>
        <a href="#tools">Tools</a>
        <a href="#security">Security</a>
        <a href="#teams">Teams</a>
        <a href="#faq">FAQ</a>
      </nav>
      <div class="rc-lx-nav-actions">
        ${
          currentUser
            ? `<a href="${esc(dashHref)}" class="rc-lx-btn-mint">Dashboard</a>`
            : `<a href="${esc(loginHref)}" class="rc-lx-btn-ghost">Sign in</a>
               <a href="${esc(startHref)}" class="rc-lx-btn-mint">Create page</a>`
        }
      </div>
    </div>
  </header>

  <!-- Cinematic Layered Hero (animated mockups + volumetric mint beam + waves) -->
  <section class="rc-lx-hero">
    <div class="rc-lx-beam" aria-hidden="true"></div>
    <div class="rc-lx-fog-left" aria-hidden="true"></div>
    <div class="rc-lx-fog-right" aria-hidden="true"></div>

    <svg class="rc-lx-waves" viewBox="0 0 1440 260" fill="none" preserveAspectRatio="none" aria-hidden="true">
      <path class="rc-lx-wave-path w1" d="M-40 160 C 200 100, 420 220, 720 145 C 1020 70, 1240 205, 1480 120" stroke="url(#lxWave1)" stroke-width="1.3"/>
      <path class="rc-lx-wave-path w2" d="M-40 185 C 240 230, 460 110, 760 175 C 1060 240, 1260 95, 1480 165" stroke="url(#lxWave2)" stroke-width="1.1"/>
      <path class="rc-lx-wave-path w3" d="M-40 135 C 280 80, 520 190, 820 125 C 1120 60, 1300 180, 1480 110" stroke="url(#lxWave3)" stroke-width="0.9"/>
      <defs>
        <linearGradient id="lxWave1" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#86efac" stop-opacity="0"/>
          <stop offset="30%" stop-color="#86efac" stop-opacity="0.45"/>
          <stop offset="70%" stop-color="#5eead4" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="lxWave2" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#5eead4" stop-opacity="0"/>
          <stop offset="45%" stop-color="#86efac" stop-opacity="0.32"/>
          <stop offset="85%" stop-color="#86efac" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="lxWave3" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#86efac" stop-opacity="0"/>
          <stop offset="50%" stop-color="#ffffff" stop-opacity="0.20"/>
          <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
        </linearGradient>
      </defs>
    </svg>

    <div class="rc-lx-stage">
      <!-- LEFT: Animated Perspective Dashboard Mockup -->
      <div class="rc-lx-dash-mock" aria-hidden="true">
        <div class="rc-lx-dm-side">
          <div class="rc-lx-dm-brand">
            <span class="rc-lx-dm-dot"></span>
            <span>Welcome back</span>
          </div>
          <div class="rc-lx-dm-item active"><i class="fas fa-th-large"></i> account</div>
          <div class="rc-lx-dm-item"><i class="fas fa-server"></i> servers</div>
          <div class="rc-lx-dm-item"><i class="fas fa-users"></i> members</div>
          <div class="rc-lx-dm-item"><i class="fas fa-robot"></i> bots</div>
          <div class="rc-lx-dm-item"><i class="fas fa-database"></i> backups</div>
          <div class="rc-lx-dm-foot">
            <div class="rc-lx-dm-pill-btn">Join Discord</div>
            <div class="rc-lx-dm-pill-btn solid">Open Dashboard</div>
          </div>
        </div>
        <div class="rc-lx-dm-main">
          <div class="rc-lx-dm-title">Account Overview</div>
          <div class="rc-lx-dm-kpis">
            <div class="rc-lx-dm-kpi"><span>Members</span><strong>${esc(memCount)}</strong></div>
            <div class="rc-lx-dm-kpi"><span>Servers</span><strong>${esc(srvCount)}</strong></div>
            <div class="rc-lx-dm-kpi"><span>Owners</span><strong>${esc(usrCount)}</strong></div>
            <div class="rc-lx-dm-kpi"><span>Status</span><strong style="color:#86efac;">Live</strong></div>
          </div>
          <div class="rc-lx-dm-chart">
            <div class="rc-lx-dm-chart-lbl">Recovery Statistics</div>
            <svg viewBox="0 0 420 150" preserveAspectRatio="none">
              <defs>
                <linearGradient id="lxMockArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#86efac" stop-opacity="0.32"/>
                  <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <path d="M0 142 C 35 142, 60 120, 88 85 C 110 58, 128 38, 150 75 C 172 110, 190 52, 222 44 C 254 36, 270 96, 300 72 C 330 48, 360 125, 420 140 L 420 150 L 0 150 Z" fill="url(#lxMockArea)"/>
              <path class="rc-lx-mock-stroke" d="M0 142 C 35 142, 60 120, 88 85 C 110 58, 128 38, 150 75 C 172 110, 190 52, 222 44 C 254 36, 270 96, 300 72 C 330 48, 360 125, 420 140" fill="none" stroke="#86efac" stroke-width="2.2"/>
            </svg>
          </div>
        </div>
      </div>

      <!-- RIGHT: Animated Fanned 3-Card Glass Profile Stack -->
      <div class="rc-lx-cards-fan" aria-hidden="true">
        <div class="rc-lx-pcard rc-lx-pcard-1">
          <div class="rc-lx-pcard-banner"></div>
          <div class="rc-lx-pcard-body">
            <div class="rc-lx-pcard-name">alpha</div>
            <div class="rc-lx-pcard-bio">welcome to my vault</div>
            <div class="rc-lx-pcard-link"><span>My portfolio</span><span>&nearr;</span></div>
            <div class="rc-lx-pcard-foot"><span>3,914 views</span><span>${esc(domainHint)}alpha</span></div>
          </div>
        </div>

        <div class="rc-lx-pcard rc-lx-pcard-2">
          <div class="rc-lx-pcard-banner b2"></div>
          <div class="rc-lx-pcard-body">
            <div class="rc-lx-pcard-name">duke</div>
            <div class="rc-lx-pcard-bio">music, mods &amp; late nights</div>
            <div class="rc-lx-pcard-link"><span>Latest drop</span><span>&rarr;</span></div>
            <div class="rc-lx-pcard-link"><span>Book a call</span><span>&rarr;</span></div>
            <div class="rc-lx-pcard-foot"><span>1,207 views</span><span>${esc(domainHint)}duke</span></div>
          </div>
        </div>

        <div class="rc-lx-pcard rc-lx-pcard-3">
          <div class="rc-lx-pcard-banner b3">
            <div class="rc-lx-pcard-avatar-ring">
              <img src="${esc(logoSrc)}" alt="" />
            </div>
          </div>
          <div class="rc-lx-pcard-body">
            <div class="rc-lx-pcard-name">${esc(shortBrand)} <i class="fas fa-check-circle" style="color:#86efac;font-size:12px;"></i></div>
            <div class="rc-lx-pcard-handle">@${esc(shortBrand)}</div>
            <div class="rc-lx-pcard-bio">shield, oauth &amp; instant pull</div>
            <div class="rc-lx-pcard-socials">
              <span><i class="fab fa-discord"></i></span>
              <span><i class="fas fa-shield-alt"></i></span>
              <span><i class="fas fa-bolt"></i></span>
              <span><i class="fas fa-lock"></i></span>
            </div>
            <div class="rc-lx-pcard-link"><span>Verify checkpoint</span><span>&nearr;</span></div>
            <div class="rc-lx-pcard-link"><span>Live status</span><span>&nearr;</span></div>
            <div class="rc-lx-pcard-foot"><span>8,452 views</span><span>${esc(domainHint)}verify</span></div>
          </div>
        </div>
      </div>

      <!-- CENTER FOREGROUND -->
      <div class="rc-lx-center">
        <div class="rc-lx-headline-scrim" aria-hidden="true"></div>
        <h1 class="rc-lx-h1 rc-lx-enter" style="--d:0s">
          <span class="rc-lx-h1-badge"><img src="${esc(logoSrc)}" alt=""></span>
          <span>${esc(shortBrand)} is your Discord&rsquo;s</span><br>
          <span class="rc-lx-accent">identity.</span><span class="rc-lx-cursor" aria-hidden="true"></span>
        </h1>

        <div class="rc-lx-metrics rc-lx-enter" style="--d:0.12s">
          <span><strong data-count-up="${srvRaw}">${esc(srvCount)}</strong> servers</span>
          <span><strong data-count-up="${usrRaw}">${esc(usrCount)}</strong> owners</span>
          <span><strong data-count-up="${memRaw}">${esc(memCount)}</strong> members</span>
        </div>

        <div class="rc-lx-cta-row rc-lx-enter" style="--d:0.22s">
          <a href="${esc(startHref)}" class="rc-lx-cta-link">
            <span class="rc-lx-cta-ico">&nearr;</span>
            <span>${currentUser ? 'Open dashboard' : 'Create your page'}</span>
          </a>
          <a href="#workflow" class="rc-lx-cta-link muted">
            <span class="rc-lx-cta-ico">&rsaquo;_</span>
            <span>How it works</span>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- Value Bento Grid (Original Feature Section Restored) -->
  <section class="rc-land-section rc-ob-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-ob-reveal">
        <h2>Everything you need, <span class="rc-lx-accent">nothing you don&rsquo;t.</span></h2>
        <p>Built to take community owners from unexpected lockouts back to full strength without rebuilding roles, blacklists, or verification flows from scratch.</p>
      </div>

      <div class="rc-bento-2x2">
        <div class="rc-bento-card rc-ob-reveal" data-delay="1">
          <div class="rc-bento-ico"><i class="fas fa-users"></i></div>
          <h3>Zero-Friction Member Continuity</h3>
          <p>Authorized members retain valid OAuth2 refresh tokens so they can rejoin destination guilds without repeating manual invite campaigns.</p>
        </div>
        <div class="rc-bento-card rc-ob-reveal" data-delay="2">
          <div class="rc-bento-ico"><i class="fas fa-layer-group"></i></div>
          <h3>Preserve Roles, Links &amp; Logs</h3>
          <p>Store server configurations, blacklist rules, verified role bindings, and exportable JSON snapshots together in one database.</p>
        </div>
        <div class="rc-bento-card rc-ob-reveal" data-delay="3">
          <div class="rc-bento-ico"><i class="fas fa-sliders-h"></i></div>
          <h3>Branded Verification Checkpoints</h3>
          <p>Customize page title, description, accent color, custom domain path, and social links so your checkpoint feels native to your server.</p>
        </div>
        <div class="rc-bento-card rc-ob-reveal" data-delay="4">
          <div class="rc-bento-ico"><i class="fas fa-shield-alt"></i></div>
          <h3>Screen Spammers at the Gate</h3>
          <p>Combine minimum Discord account age, device/IP alt checks, proxy detection, and optional server password gates before issuing roles.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- Interactive 3-Step Workflow -->
  <section id="workflow" class="rc-land-section rc-ob-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-ob-reveal">
        <h2>How ${esc(cfg.appName)} Works</h2>
        <p>Three clean steps from connecting your bot to full cross-server recovery control.</p>
      </div>

      <div class="rc-workflow-split rc-ob-reveal">
        <div class="rc-step-list" id="rcLandingSteps">
          <button type="button" class="rc-step-item active" data-step="0">
            <div class="rc-step-head"><span>1. Add your bot &amp; link server</span><i class="fas fa-chevron-up"></i></div>
            <div class="rc-step-body">Connect your Discord Bot token and OAuth2 client secret once, assign your verified role, and publish your custom link.</div>
            <div class="rc-step-progress"><span class="rc-step-bar"></span></div>
          </button>
          <button type="button" class="rc-step-item" data-step="1">
            <div class="rc-step-head"><span>2. Members pass verification</span><i class="fas fa-chevron-down"></i></div>
            <div class="rc-step-body">Visitors clear captcha, password, geo-firewall, VPN, and alt checks before authorizing cleanly with Discord OAuth2.</div>
            <div class="rc-step-progress"><span class="rc-step-bar"></span></div>
          </button>
          <button type="button" class="rc-step-item" data-step="2">
            <div class="rc-step-head"><span>3. Restore anytime with one pull</span><i class="fas fa-chevron-down"></i></div>
            <div class="rc-step-body">Select any destination server, assign destination roles, set rate-limit join delays, and stream live restoration progress.</div>
            <div class="rc-step-progress"><span class="rc-step-bar"></span></div>
          </button>
        </div>

        <div class="rc-workflow-stage" id="rcWorkflowPreview">
          <div class="rc-wf-pane active" data-pane="0">
            <div class="rc-mini-header">
              <span class="rc-mini-badge ok"><i class="fas fa-shield-alt"></i></span>
              <div><strong>Link bot &amp; verification portal</strong><div class="rc-mini-sub">Ready in under two minutes</div></div>
            </div>
            <div class="rc-mini-rows">
              <div class="rc-mini-row"><i class="fas fa-robot"></i><div><strong>Bot Token Validation</strong><span>Live Discord API credential &amp; guild verification</span></div></div>
              <div class="rc-mini-row"><i class="fas fa-tag"></i><div><strong>Verified Role Binding</strong><span>Give or remove target roles on completion</span></div></div>
              <div class="rc-mini-row"><i class="fas fa-ban"></i><div><strong>Built-in Gate Protection</strong><span>Anti-VPN, blacklist, and age rules pre-wired</span></div></div>
            </div>
          </div>
          <div class="rc-wf-pane" data-pane="1">
            <div class="rc-mini-header">
              <span class="rc-mini-badge blue"><i class="fas fa-user-check"></i></span>
              <div><strong>Real-time OAuth2 screening</strong><div class="rc-mini-sub">Automated multi-signal gate</div></div>
            </div>
            <div class="rc-mini-rows">
              <div class="rc-mini-row"><i class="fas fa-lock"></i><div><strong>Server Password &amp; Human Check</strong><span>Blocks scripted bots before Discord redirect</span></div></div>
              <div class="rc-mini-row"><i class="fas fa-fingerprint"></i><div><strong>Device &amp; IP Alt Correlation</strong><span>Detects duplicate verification fingerprints</span></div></div>
              <div class="rc-mini-row"><i class="fas fa-check-circle"></i><div><strong>Refresh Token Vaulted</strong><span>Safely persisted in PostgreSQL for future restores</span></div></div>
            </div>
          </div>
          <div class="rc-wf-pane" data-pane="2">
            <div class="rc-mini-header">
              <span class="rc-mini-badge ok"><i class="fas fa-cloud-download-alt"></i></span>
              <div><strong>Controlled cross-server migration</strong><div class="rc-mini-sub">Live progress &amp; deauth cleanup</div></div>
            </div>
            <div class="rc-mini-rows">
              <div class="rc-mini-row"><i class="fas fa-server"></i><div><strong>Pick Any Target Guild</strong><span>Migrate backups into a fresh server instantly</span></div></div>
              <div class="rc-mini-row"><i class="fas fa-stopwatch"></i><div><strong>Configurable Join Delay</strong><span>Prevent duplicate members and pace API calls</span></div></div>
              <div class="rc-mini-row"><i class="fas fa-user-slash"></i><div><strong>Revoked Token Handling</strong><span>Automatically flags or removes deauthorized users</span></div></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Helpful Tools Showcase -->
  <section id="tools" class="rc-land-section rc-ob-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-ob-reveal">
        <h2>Helpful tools built into the panel</h2>
        <p>Every operational tool community staff need without juggling separate scripts or third-party bots.</p>
      </div>

      <div class="rc-tools-top-grid">
        <div class="rc-tool-card rc-ob-reveal" data-delay="1">
          <div class="rc-tool-stage">
            <div class="rc-mock-verify">
              <img src="${esc(logoSrc)}" alt="" class="rc-mock-logo">
              <div style="font-weight:700;font-size:15px;">${esc(cfg.appName)}</div>
              <div style="font-size:12px;color:var(--text-muted);margin:4px 0 12px;">Click below to verify in this server</div>
              <span class="rc-mock-btn">Verify Now</span>
            </div>
          </div>
          <h3>Member Checkpoints</h3>
          <p>Screen members cleanly before they reach channels so backups hold authentic community users.</p>
        </div>

        <div class="rc-tool-card rc-ob-reveal" data-delay="2">
          <div class="rc-tool-stage rc-tool-roles-stage">
            <div class="rc-mock-check"><i class="fas fa-check-square" style="color:var(--mint);"></i> Auto-assign role on join</div>
            <div class="rc-mock-profile">
              <div class="rc-mock-banner"></div>
              <div class="rc-mock-pfp"><i class="fab fa-discord"></i></div>
              <div style="font-weight:600;font-size:13.5px;margin-top:6px;">CommunityMember</div>
              <div class="rc-mock-role-chip"><span class="rc-dot-em"></span> Verified</div>
            </div>
          </div>
          <h3>Auto Roles</h3>
          <p>Give or remove configured Discord roles automatically the moment a member completes verification.</p>
        </div>
      </div>

      <div class="rc-tools-bot-grid">
        <div class="rc-tool-card rc-ob-reveal" data-delay="1">
          <div class="rc-tool-stage">
            <div class="rc-mock-cmds">
              <div class="rc-mock-cmd"><span>/verify-embed</span><small>Post panel directly in channel</small></div>
              <div class="rc-mock-cmd"><span>/pull</span><small>Restore stored members</small></div>
              <div class="rc-mock-cmd"><span>/status</span><small>Inspect vault metrics</small></div>
            </div>
          </div>
          <h3>Discord Commands</h3>
          <p>Dispatch embeds, check pool status, and trigger restores straight from Discord slash commands.</p>
        </div>

        <div class="rc-tool-card rc-ob-reveal" data-delay="2">
          <div class="rc-tool-stage">
            <div class="rc-mock-browser">
              <div class="rc-mock-browser-bar"><span></span><span></span><span></span><small>/v/community</small></div>
              <div style="padding:18px;text-align:center;">
                <div style="font-size:13px;font-weight:600;margin-bottom:8px;">Custom Branding &amp; Redirect</div>
                <span class="rc-mock-btn" style="height:30px;font-size:12px;">Verify Now</span>
              </div>
            </div>
          </div>
          <h3>Customize Behavior</h3>
          <p>Configure auto-close tabs, post-verify redirect URLs, banners, and social links per server.</p>
        </div>

        <div class="rc-tool-card rc-ob-reveal" data-delay="3">
          <div class="rc-tool-stage">
            <div class="rc-mock-backup-box">
              <div><strong>Auto Backups</strong><div style="font-size:11.5px;color:var(--text-muted);">Snapshot schedule active</div></div>
              <span class="rc-mock-toggle on"><span></span></span>
            </div>
          </div>
          <h3>Scheduled Backups</h3>
          <p>Save point-in-time server, member, and blacklist snapshots directly in your database for one-click export.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- Quality Security 4-Tab Explorer -->
  <section id="security" class="rc-land-section rc-ob-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-ob-reveal">
        <h2>Quality Security</h2>
        <p>Keep automated bots, compromised proxies, and repeat raiders out before roles are assigned.</p>
      </div>

      <div class="rc-sec-tabs rc-ob-reveal" id="rcLandingSecTabs">
        <button type="button" class="rc-sec-tab active" data-sec="0"><i class="fas fa-user-check"></i> Captcha</button>
        <button type="button" class="rc-sec-tab" data-sec="1"><i class="fas fa-lock"></i> User Security</button>
        <button type="button" class="rc-sec-tab" data-sec="2"><i class="fas fa-user-shield"></i> Block Alts &amp; VPNs</button>
        <button type="button" class="rc-sec-tab" data-sec="3"><i class="fas fa-ban"></i> Blacklist &amp; Review</button>
      </div>

      <div class="rc-sec-stage rc-ob-reveal" id="rcLandingSecStage">
        <div class="rc-sec-pane active" data-sec-pane="0">
          <div class="rc-sec-copy">
            <h3>Human checks that stop scripted bots</h3>
            <p>Enforce interactive verification checks and optional Google reCAPTCHA thresholds before issuing OAuth links.</p>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost">Configure Captcha <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
          </div>
          <div class="rc-sec-preview">
            <div class="rc-mock-browser">
              <div class="rc-mock-browser-bar"><span></span><span></span><span></span><small>Checkpoint Gate</small></div>
              <div style="padding:28px 20px;text-align:center;">
                <img src="${esc(logoSrc)}" alt="" class="rc-mock-logo">
                <div style="font-weight:700;margin:8px 0 4px;">${esc(cfg.appName)} Guard</div>
                <div style="font-size:12px;color:var(--text-muted);margin-bottom:14px;">Complete security verification to continue</div>
                <div class="rc-mock-turnstile"><span class="rc-check-box"><i class="fas fa-check"></i></span><span>Verified human session</span></div>
              </div>
            </div>
          </div>
        </div>

        <div class="rc-sec-pane" data-sec-pane="1">
          <div class="rc-sec-copy">
            <h3>Lock down server verification access</h3>
            <ul>
              <li><strong>Password Protection:</strong> Require a shared server passcode before allowing visitors into Discord OAuth.</li>
              <li><strong>Deauthorized Member Actions:</strong> Flag, strip roles from, or remove users who revoke OAuth app authorization.</li>
            </ul>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost">Open Security Settings <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
          </div>
          <div class="rc-sec-preview">
            <div class="rc-mock-card-sm">
              <div class="rc-bento-ico" style="margin:0 auto 12px;background:rgba(134,239,172,0.12);color:#86efac;border-color:rgba(134,239,172,0.28);"><i class="fas fa-lock"></i></div>
              <div style="font-weight:700;font-size:16px;text-align:center;">Password Protection</div>
              <div style="font-size:12.5px;color:var(--text-muted);text-align:center;margin:4px 0 14px;">Enter server password to continue</div>
              <div class="rc-mock-pass ok"><span>&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;</span><i class="fas fa-check-circle"></i></div>
              <div class="rc-mock-status-ok"><i class="fas fa-check"></i> Access granted &mdash; ready to verify</div>
            </div>
          </div>
        </div>

        <div class="rc-sec-pane" data-sec-pane="2">
          <div class="rc-sec-copy">
            <h3>Alt detection built for real abuse</h3>
            <ul>
              <li><strong>Minimum account age:</strong> Screen throwaway accounts using Discord Snowflake timestamps.</li>
              <li><strong>Device &amp; IP signals:</strong> Correlate IP addresses and browser device fingerprints to block multi-account abuse.</li>
              <li><strong>VPN &amp; mobile carrier filters:</strong> Real-time proxy and wireless filtering with instant Discord security alerts.</li>
            </ul>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost">Explore Protection <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
          </div>
          <div class="rc-sec-preview">
            <div class="rc-mock-discord-log">
              <div class="rc-mock-dhead"><img src="${esc(logoSrc)}" alt=""><strong>${esc(cfg.appName)}</strong><span class="rc-bot-tag">APP</span><small>Security Log</small></div>
              <div class="rc-mock-dembed danger">
                <div style="color:#f87171;font-weight:700;margin-bottom:8px;"><i class="fas fa-exclamation-triangle"></i> New Account Blocked</div>
                <div style="font-size:12px;color:var(--text-secondary);">Reason: Account created under minimum age threshold &amp; matching IP fingerprint.</div>
                <div class="rc-mock-dfields">
                  <span>Age: 4 days</span><span>Network: Flagged VPN</span><span>Browser Context: Logged</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="rc-sec-pane" data-sec-pane="3">
          <div class="rc-sec-copy">
            <h3>Blocklists you can inspect &amp; audit</h3>
            <p>Block abusive Discord IDs, IP addresses, or entire countries/locations cleanly per server while keeping full audit history.</p>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost">Manage Blacklist <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
          </div>
          <div class="rc-sec-preview">
            <div class="rc-mock-card-sm">
              <div style="font-weight:700;font-size:15px;">Add Blacklist Rule</div>
              <div style="font-size:12px;color:var(--text-muted);margin:2px 0 12px;">Block users, IPs, or countries</div>
              <div class="rc-mock-seg"><span>User ID</span><span>IP Address</span><span class="active">Location</span></div>
              <div class="rc-mock-input-faux">Blocked Country / Region...</div>
              <div class="rc-mock-btn-danger">Blacklist</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Logs on Discord or Web -->
  <section class="rc-land-section rc-ob-section">
    <div class="rc-land-container rc-split-showcase">
      <div class="rc-ob-reveal">
        <div class="rc-eyebrow"><i class="fas fa-terminal"></i> Useful logs in your format</div>
        <h2 class="rc-split-title">Logs on Discord or web</h2>
        <p class="rc-split-sub">Dispatch customized verification panels directly into Discord channels and stream rich webhook logs with user email, IP, browser, country, and Nitro tier.</p>
        <a href="${esc(dashHref)}" class="rc-btn rc-btn-ghost" style="margin-bottom:24px;">Open Dashboard <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
        <div class="rc-subfeature-row">
          <div><h4>Verification Embeds</h4><p>Customize title, description, color, and emoji per guild.</p></div>
          <div><h4>Rich Audit Webhooks</h4><p>Structured payloads sent to the channels your staff already watch.</p></div>
        </div>
      </div>

      <div class="rc-ob-reveal" data-delay="2" style="display:flex;flex-direction:column;gap:14px;">
        <div class="rc-mock-discord-log">
          <div class="rc-mock-dhead"><img src="${esc(logoSrc)}" alt=""><strong>${esc(cfg.appName)}</strong><span class="rc-bot-tag">APP</span></div>
          <div class="rc-mock-dembed info">
            <div style="font-weight:700;margin-bottom:4px;"><i class="fas fa-check-circle" style="color:var(--mint);"></i> Verification Required</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:10px;">Click the button below to authenticate your account and claim your role.</div>
            <span class="rc-mock-btn" style="height:34px;font-size:12.5px;">Verify Now</span>
          </div>
        </div>
        <div class="rc-mock-discord-log">
          <div class="rc-mock-dhead"><img src="${esc(logoSrc)}" alt=""><strong>${esc(cfg.appName)}</strong><span class="rc-bot-tag">APP</span></div>
          <div class="rc-mock-dembed ok">
            <div style="font-weight:700;color:#86efac;margin-bottom:6px;">Member Verified</div>
            <div class="rc-mock-dfields">
              <span>member@example.com</span>
              <span>Chrome &bull; Windows</span>
              <span>Location: United States</span>
              <span>Nitro Tier: Active</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- Incident Recovery & Team Access -->
  <section id="teams" class="rc-land-section rc-ob-section">
    <div class="rc-land-container">
      <div class="rc-split-showcase" style="margin-bottom:84px;">
        <div class="rc-ob-reveal" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <div class="rc-mock-card-sm">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong style="font-size:13.5px;">Termination Alert</strong>
                <span class="rc-mock-toggle on"><span></span></span>
              </div>
              <div style="font-size:12px;color:var(--text-muted);">Email &amp; webhook notifications on deletion or lockout.</div>
            </div>
            <div class="rc-mock-card-sm">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong style="font-size:13.5px;">Auto Restore</strong>
                <span class="rc-mock-toggle on"><span></span></span>
              </div>
              <div style="font-size:12px;color:var(--text-muted);">Configured fallback Guild ID ready for rapid pulls.</div>
            </div>
          </div>
          <div class="rc-mock-card-sm" style="border-color:rgba(239,68,68,0.35);">
            <div style="color:#f87171;font-weight:700;font-size:13.5px;margin-bottom:4px;"><i class="fas fa-exclamation-circle"></i> Recovery Job Active</div>
            <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Restoring authorized members cleanly into fallback guild</div>
            <div class="rc-progress-track"><div class="rc-progress-bar rc-shimmer-bar" style="width:100%;"></div></div>
          </div>
        </div>

        <div class="rc-ob-reveal" data-delay="2">
          <div class="rc-eyebrow"><i class="fas fa-history"></i> Rapid incident response</div>
          <h2 class="rc-split-title">When a server disappears</h2>
          <p class="rc-split-sub">Receive instant deletion alerts and pull your verified members into a replacement guild with preserved join pacing and duplicate checks.</p>
          <a href="${esc(dashHref)}" class="rc-btn rc-btn-ghost">Configure Alerts <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
        </div>
      </div>

      <div class="rc-section-head rc-ob-reveal">
        <h2>Team access for your staff</h2>
        <p>Invite moderators by email, restrict them to specific servers, and control Pull, Ban, Settings, and IP/Email visibility individually.</p>
      </div>
      <div class="rc-bento-3">
        <div class="rc-mock-card-sm rc-ob-reveal" data-delay="1">
          <div class="rc-team-rings"><span class="rc-team-dot">A</span><span class="rc-team-dot">M</span><span class="rc-team-dot">S</span></div>
          <h3 style="margin:14px 0 6px;font-size:16px;">Unlimited Staff Accounts</h3>
          <p style="margin:0;font-size:13.5px;color:var(--text-secondary);">Send direct invite links or automated team emails straight from the Teams panel.</p>
        </div>
        <div class="rc-mock-card-sm rc-ob-reveal" data-delay="2">
          <div class="rc-mini-rows" style="margin-bottom:14px;">
            <div class="rc-mini-row"><span>Lead Moderator</span><span class="rc-badge rc-badge-blue">Full Access</span></div>
            <div class="rc-mini-row"><span>Support Staff</span><span class="rc-badge rc-badge-neutral">View Only</span></div>
          </div>
          <h3 style="margin:0 0 6px;font-size:16px;">Server-Level Scope</h3>
          <p style="margin:0;font-size:13.5px;color:var(--text-secondary);">Assign staff across all servers or lock access down to one community guild.</p>
        </div>
        <div class="rc-mock-card-sm rc-ob-reveal" data-delay="3">
          <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
            <div class="rc-perm-line"><span>Pull members</span><span class="rc-mock-toggle on"><span></span></span></div>
            <div class="rc-perm-line"><span>Ban / Blacklist</span><span class="rc-mock-toggle"><span></span></span></div>
            <div class="rc-perm-line"><span>View IPs &amp; Emails</span><span class="rc-mock-toggle"><span></span></span></div>
          </div>
          <h3 style="margin:0 0 6px;font-size:16px;">Granular Permissions</h3>
          <p style="margin:0;font-size:13.5px;color:var(--text-secondary);">Toggle Pull, Ban, Settings, and IP/Email visibility per staff member at any time.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- FAQ Accordion -->
  <section id="faq" class="rc-land-section rc-ob-section">
    <div class="rc-land-container" style="max-width:780px;">
      <div class="rc-section-head rc-ob-reveal">
        <h2>Frequently Asked Questions</h2>
        <p>Clear answers about Discord OAuth2 verification, backups, and security checks.</p>
      </div>
      <div class="rc-faq-list rc-ob-reveal" id="rcFaqList">
        <div class="rc-faq-item">
          <button type="button" class="rc-faq-q"><span>How does ${esc(cfg.appName)} restore members into a new server?</span><i class="fas fa-chevron-down"></i></button>
          <div class="rc-faq-a"><p>During verification, members authorize the official Discord <code>guilds.join</code> OAuth2 scope for your own bot. When you run a pull, ${esc(cfg.appName)} refreshes tokens as needed and adds authorized users cleanly with your chosen roles and delay.</p></div>
        </div>
        <div class="rc-faq-item">
          <button type="button" class="rc-faq-q"><span>Does ${esc(cfg.appName)} work with PostgreSQL on Vercel and local SQLite?</span><i class="fas fa-chevron-down"></i></button>
          <div class="rc-faq-a"><p>Yes. When <code>DATABASE_URL</code> or <code>POSTGRES_URL</code> is configured, ${esc(cfg.appName)} runs automatically on PostgreSQL with connection pooling. Without it, it uses local <code>node:sqlite</code> out of the box.</p></div>
        </div>
        <div class="rc-faq-item">
          <button type="button" class="rc-faq-q"><span>Can staff members view my users&rsquo; IP addresses or emails?</span><i class="fas fa-chevron-down"></i></button>
          <div class="rc-faq-a"><p>Only if you explicitly enable <strong>View IPs &amp; Emails</strong> for that team member in Dashboard &rarr; Teams. Otherwise sensitive fields stay masked automatically.</p></div>
        </div>
        <div class="rc-faq-item">
          <button type="button" class="rc-faq-q"><span>What happens if a member revokes app access on Discord?</span><i class="fas fa-chevron-down"></i></button>
          <div class="rc-faq-a"><p>They are marked <code>Deauthorized</code>. If you enable role cleanup or <strong>Kick Deauthorized</strong> in Server Security settings, ${esc(cfg.appName)} updates their guild access automatically during checks.</p></div>
        </div>
      </div>
    </div>
  </section>

  <!-- Final CTA Frame -->
  <section class="rc-land-section rc-ob-section" style="padding-bottom:64px;">
    <div class="rc-land-container">
      <div class="rc-final-cta rc-ob-reveal">
        <div>
          <h2 style="margin:0 0 12px;font-size:clamp(26px,3vw,36px);line-height:1.15;">Build with Confidence</h2>
          <p style="margin:0 0 24px;color:var(--text-secondary);font-size:15.5px;">Launch your Discord verification checkpoint, team workspace, and encrypted member backups cleanly in minutes.</p>
          <a href="${esc(dashHref)}" class="rc-btn rc-btn-mint">${currentUser ? 'Open Dashboard' : 'Get Started Free'} &rarr;</a>
        </div>
        <div class="rc-cta-dash-shot">
          <div class="rc-cta-shot-bar"><span>Dashboard Preview</span><span>Live Metrics</span></div>
          <div class="rc-cta-shot-stats">
            <div><small>Servers</small><strong>${esc(srvCount)}</strong></div>
            <div><small>Accounts</small><strong>${esc(usrCount)}</strong></div>
            <div><small>Members</small><strong>${esc(memCount)}</strong></div>
          </div>
          <svg viewBox="0 0 360 110" class="rc-cta-spline">
            <path d="M 8 88 C 52 24, 90 92, 136 52 C 182 14, 224 72, 272 44 C 310 22, 336 28, 352 18" fill="none" stroke="#86efac" stroke-width="2.4" stroke-linecap="round"/>
          </svg>
        </div>
      </div>
    </div>
  </section>

  <!-- 4-Column Footer -->
  <footer class="rc-land-footer">
    <div class="rc-land-container rc-footer-grid">
      <div>
        <div class="rc-brand-lockup" style="margin-bottom:10px;">
          <img src="${esc(logoSrc)}" alt="${esc(cfg.appName)}" class="rc-logo-img">
          <span>${esc(cfg.appName)}</span>
        </div>
        <p style="margin:0;color:var(--text-muted);font-size:13.5px;">Discord verification, security gates, and member recovery console. &copy; ${year}</p>
      </div>
      <div>
        <h4>Platform</h4>
        <a href="#workflow">How It Works</a>
        <a href="#tools">Tools</a>
        <a href="#security">Security</a>
        <a href="${esc(dashHref)}">Dashboard</a>
      </div>
      <div>
        <h4>Utilities</h4>
        <a href="${esc(appPath(cfg, '/tools/calculator'))}">Pull Calculator</a>
        <a href="${esc(appPath(cfg, '/dashboard/developers'))}">REST API v1</a>
        <a href="${esc(appPath(cfg, '/dashboard/teams'))}">Team Access</a>
      </div>
      <div>
        <h4>Account &amp; Legal</h4>
        <a href="${esc(loginHref)}">Sign In</a>
        <a href="${esc(startHref)}">Register</a>
        <a href="${esc(appPath(cfg, '/terms/'))}">Terms &amp; Privacy</a>
      </div>
    </div>
  </footer>
</body>
</html>`;
}

export function renderPullCalculatorPage(cfg, currentUser) {
  const logoSrc = appPath(cfg, '/assets/revcord-logo.png');
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Member Pull Time Calculator')}
<body class="rc-hate-body">
  <header class="rc-lx-nav" style="position:sticky;margin-bottom:0;padding-top:16px;">
    <div class="rc-lx-nav-pill">
      <a href="${esc(appPath(cfg, '/'))}" class="rc-lx-brand">
        <img src="${esc(logoSrc)}" alt="${esc(cfg.appName)}" class="rc-lx-brand-avatar">
        <span>${esc(String(cfg.appName || 'revcord').toLowerCase())}</span>
      </a>
      <a href="${esc(appPath(cfg, currentUser ? '/dashboard' : '/login/'))}" class="rc-lx-btn-mint">${currentUser ? 'Dashboard' : 'Sign in'}</a>
    </div>
  </header>

  <main class="rc-hate-wrap" style="padding:60px 24px 90px;max-width:700px;">
    <div class="rc-card">
      <h1 class="rc-card-title" style="font-size:22px;margin-bottom:6px;">Member Pull Time Calculator</h1>
      <p class="rc-card-sub" style="margin-bottom:22px;">Estimate Discord API recovery time cleanly based on stored member count and join pacing delay.</p>
      <div class="rc-form-grid">
        <div class="rc-form-group">
          <label class="rc-label">Pullable Members</label>
          <input id="calcMembers" class="rc-input" type="number" min="1" max="500000" value="500" oninput="rcUpdateCalc()">
        </div>
        <div class="rc-form-group">
          <label class="rc-label">Join Delay (seconds per member)</label>
          <input id="calcDelay" class="rc-input" type="number" min="0" max="60" step="0.5" value="1" oninput="rcUpdateCalc()">
        </div>
      </div>
      <div class="rc-subcard" style="margin:10px 0 0;background:#050706;border:1px solid var(--border-subtle);border-radius:12px;padding:18px;">
        <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:4px;">Estimated Completion Time</div>
        <div id="calcOutput" style="font-size:28px;font-weight:800;color:var(--mint);font-variant-numeric:tabular-nums;">9m 35s</div>
        <div id="calcNote" style="font-size:12.5px;color:var(--text-secondary);margin-top:6px;">Includes ~0.15s per-request Discord REST overhead and 429 rate-limit safety margin.</div>
      </div>
    </div>
  </main>
  <script>
    function rcUpdateCalc() {
      var m = Math.max(0, Number(document.getElementById('calcMembers')?.value || 0));
      var d = Math.max(0, Number(document.getElementById('calcDelay')?.value || 0));
      var totalSec = Math.round(m * (d + 0.15));
      var h = Math.floor(totalSec / 3600);
      var min = Math.floor((totalSec % 3600) / 60);
      var sec = totalSec % 60;
      var parts = [];
      if (h > 0) parts.push(h + 'h');
      if (min > 0 || h > 0) parts.push(min + 'm');
      parts.push(sec + 's');
      document.getElementById('calcOutput').textContent = parts.join(' ');
    }
    rcUpdateCalc();
  </script>
</body>
</html>`;
}
