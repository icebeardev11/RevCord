import { esc } from './security.mjs';
import { appPath, pageHead } from './views.mjs';

export function renderLandingPageView(cfg, stats, currentUser) {
  const dashHref = appPath(cfg, currentUser ? '/dashboard' : '/login/');
  const startHref = appPath(cfg, currentUser ? '/dashboard' : '/register/');
  const logoSrc = appPath(cfg, '/assets/revcord-logo.png');

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Discord Verification, Shield & Member Recovery')}
<body class="rc-landing-body">
  <!-- Minimal Top Navigation -->
  <header class="rc-land-nav">
    <div class="rc-land-container rc-land-nav-inner">
      <a href="${esc(appPath(cfg, '/'))}" class="rc-brand-lockup">
        <img src="${esc(logoSrc)}" alt="${esc(cfg.appName)}" class="rc-logo-img">
        <span>${esc(cfg.appName)}</span>
      </a>
      <nav class="rc-land-links">
        <a href="#workflow">Workflow</a>
        <a href="#tools">Tools</a>
        <a href="#security">Security</a>
        <a href="#teams">Teams</a>
        <a href="${esc(appPath(cfg, '/tools/calculator'))}">Pull Calculator</a>
        <a href="#faq">FAQ</a>
      </nav>
      <div style="display:flex;align-items:center;gap:10px;">
        ${
          currentUser
            ? `<a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-btn rc-btn-pill">Dashboard</a>`
            : `<a href="${esc(appPath(cfg, '/login/'))}" class="rc-land-signin">Sign In</a>
               <a href="${esc(appPath(cfg, '/register/'))}" class="rc-btn rc-btn-pill">Get Started</a>`
        }
      </div>
    </div>
  </header>

  <!-- Hero Stage -->
  <section class="rc-hero-stage">
    <div class="rc-hero-grid-bg" aria-hidden="true"></div>
    <div class="rc-hero-beam" aria-hidden="true"></div>
    <div class="rc-land-container rc-hero-inner">
      <div class="rc-hero-pills rc-reveal">
        <a href="#security" class="rc-anno-pill">
          <span class="rc-anno-tag">New</span>
          <span>Server Password Gate &amp; Alt Signals</span>
          <i class="fas fa-arrow-right"></i>
        </a>
        <a href="#teams" class="rc-anno-pill">
          <span class="rc-anno-tag">New</span>
          <span>Granular Staff Team Access</span>
          <i class="fas fa-arrow-right"></i>
        </a>
      </div>

      <h1 class="rc-hero-title rc-reveal" data-delay="1">
        Skip the Rebuild:<br>Restore Your Discord cleanly
      </h1>
      <p class="rc-hero-sub rc-reveal" data-delay="2">
        Protect verified Discord memberships using official OAuth2 vaults, screen throwaway alts and VPNs at the gate, and restore your entire audience in one controlled pull.
      </p>

      <div class="rc-hero-actions rc-reveal" data-delay="3">
        <a href="${esc(startHref)}" class="rc-btn rc-btn-white">${currentUser ? 'Open Dashboard' : 'Dashboard'} <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
        <a href="#workflow" class="rc-btn rc-btn-ghost-clean">See how recovery works <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
      </div>
      <div class="rc-hero-caption rc-reveal" data-delay="3">Free to self-host &bull; Members + roles + checkpoints</div>

      <!-- Live Database Counters -->
      <div class="rc-hero-metrics rc-reveal" data-delay="4">
        <div class="rc-hero-metric">
          <div class="rc-hero-metric-val" data-count-up="${Number(stats.servers || 0)}">${Number(stats.servers || 0).toLocaleString()}</div>
          <div class="rc-hero-metric-label">Active Servers</div>
        </div>
        <div class="rc-hero-metric">
          <div class="rc-hero-metric-val" data-count-up="${Number(stats.users || 0)}">${Number(stats.users || 0).toLocaleString()}</div>
          <div class="rc-hero-metric-label">Owner Accounts</div>
        </div>
        <div class="rc-hero-metric">
          <div class="rc-hero-metric-val" data-count-up="${Number(stats.members || 0)}">${Number(stats.members || 0).toLocaleString()}</div>
          <div class="rc-hero-metric-label">Verified Members</div>
        </div>
      </div>
    </div>
  </section>

  <!-- Value Bento Grid -->
  <section class="rc-land-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-reveal">
        <h2>Save time with predictable recovery</h2>
        <p>Built to take community owners from unexpected lockouts back to full strength without rebuilding roles, blacklists, or verification flows from scratch.</p>
      </div>

      <div class="rc-bento-2x2">
        <div class="rc-bento-card rc-reveal" data-delay="1">
          <div class="rc-bento-ico"><i class="fas fa-users"></i></div>
          <h3>Zero-Friction Member Continuity</h3>
          <p>Authorized members retain valid OAuth2 refresh tokens so they can rejoin destination guilds without repeating manual invite campaigns.</p>
        </div>
        <div class="rc-bento-card rc-reveal" data-delay="2">
          <div class="rc-bento-ico"><i class="fas fa-layer-group"></i></div>
          <h3>Preserve Roles, Links &amp; Logs</h3>
          <p>Store server configurations, blacklist rules, verified role bindings, and exportable JSON snapshots together in one database.</p>
        </div>
        <div class="rc-bento-card rc-reveal" data-delay="3">
          <div class="rc-bento-ico"><i class="fas fa-sliders-h"></i></div>
          <h3>Branded Verification Checkpoints</h3>
          <p>Customize page title, description, accent color, custom domain path, and social links so your checkpoint feels native to your server.</p>
        </div>
        <div class="rc-bento-card rc-reveal" data-delay="4">
          <div class="rc-bento-ico"><i class="fas fa-shield-alt"></i></div>
          <h3>Screen Spammers at the Gate</h3>
          <p>Combine minimum Discord account age, device/IP alt checks, proxy detection, and optional server password gates before issuing roles.</p>
        </div>
      </div>
    </div>
  </section>

  <!-- Interactive 3-Step Workflow -->
  <section id="workflow" class="rc-land-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-reveal">
        <h2>How ${esc(cfg.appName)} Works</h2>
        <p>Three clean steps from connecting your bot to full cross-server recovery control.</p>
      </div>

      <div class="rc-workflow-split rc-reveal">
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
  <section id="tools" class="rc-land-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-reveal">
        <h2>Helpful tools built into the panel</h2>
        <p>Every operational tool community staff need without juggling separate scripts or third-party bots.</p>
      </div>

      <div class="rc-tools-top-grid">
        <div class="rc-tool-card rc-reveal" data-delay="1">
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

        <div class="rc-tool-card rc-reveal" data-delay="2">
          <div class="rc-tool-stage rc-tool-roles-stage">
            <div class="rc-mock-check"><i class="fas fa-check-square" style="color:#5865f2;"></i> Auto-assign role on join</div>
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
        <div class="rc-tool-card rc-reveal" data-delay="1">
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

        <div class="rc-tool-card rc-reveal" data-delay="2">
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

        <div class="rc-tool-card rc-reveal" data-delay="3">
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
  <section id="security" class="rc-land-section">
    <div class="rc-land-container">
      <div class="rc-section-head rc-reveal">
        <h2>Quality Security</h2>
        <p>Keep automated bots, compromised proxies, and repeat raiders out before roles are assigned.</p>
      </div>

      <div class="rc-sec-tabs rc-reveal" id="rcLandingSecTabs">
        <button type="button" class="rc-sec-tab active" data-sec="0"><i class="fas fa-user-check"></i> Captcha</button>
        <button type="button" class="rc-sec-tab" data-sec="1"><i class="fas fa-lock"></i> User Security</button>
        <button type="button" class="rc-sec-tab" data-sec="2"><i class="fas fa-user-shield"></i> Block Alts &amp; VPNs</button>
        <button type="button" class="rc-sec-tab" data-sec="3"><i class="fas fa-ban"></i> Blacklist &amp; Review</button>
      </div>

      <div class="rc-sec-stage rc-reveal" id="rcLandingSecStage">
        <!-- Tab 0 -->
        <div class="rc-sec-pane active" data-sec-pane="0">
          <div class="rc-sec-copy">
            <h3>Human checks that stop scripted bots</h3>
            <p>Enforce interactive verification checks and optional Google reCAPTCHA thresholds before issuing OAuth links.</p>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost-clean">Configure Captcha <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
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

        <!-- Tab 1 -->
        <div class="rc-sec-pane" data-sec-pane="1">
          <div class="rc-sec-copy">
            <h3>Lock down server verification access</h3>
            <ul>
              <li><strong>Password Protection:</strong> Require a shared server passcode before allowing visitors into Discord OAuth.</li>
              <li><strong>Deauthorized Member Actions:</strong> Flag, strip roles from, or remove users who revoke OAuth app authorization.</li>
            </ul>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost-clean">Open Security Settings <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
          </div>
          <div class="rc-sec-preview">
            <div class="rc-mock-card-sm">
              <div class="rc-bento-ico" style="margin:0 auto 12px;background:rgba(16,185,129,0.12);color:#34d399;border-color:rgba(16,185,129,0.28);"><i class="fas fa-lock"></i></div>
              <div style="font-weight:700;font-size:16px;text-align:center;">Password Protection</div>
              <div style="font-size:12.5px;color:var(--text-muted);text-align:center;margin:4px 0 14px;">Enter server password to continue</div>
              <div class="rc-mock-pass ok"><span>&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;</span><i class="fas fa-check-circle"></i></div>
              <div class="rc-mock-status-ok"><i class="fas fa-check"></i> Access granted &mdash; ready to verify</div>
            </div>
          </div>
        </div>

        <!-- Tab 2 -->
        <div class="rc-sec-pane" data-sec-pane="2">
          <div class="rc-sec-copy">
            <h3>Alt detection built for real abuse</h3>
            <ul>
              <li><strong>Minimum account age:</strong> Screen throwaway accounts using Discord Snowflake timestamps.</li>
              <li><strong>Device &amp; IP signals:</strong> Correlate IP addresses and browser device fingerprints to block multi-account abuse.</li>
              <li><strong>VPN &amp; mobile carrier filters:</strong> Real-time proxy and wireless filtering with instant Discord security alerts.</li>
            </ul>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost-clean">Explore Protection <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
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

        <!-- Tab 3 -->
        <div class="rc-sec-pane" data-sec-pane="3">
          <div class="rc-sec-copy">
            <h3>Blocklists you can inspect &amp; audit</h3>
            <p>Block abusive Discord IDs, IP addresses, or entire countries/locations cleanly per server while keeping full audit history.</p>
            <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost-clean">Manage Blacklist <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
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

  <!-- Convenient Management & Verification Logs Showcase -->
  <section class="rc-land-section">
    <div class="rc-land-container rc-split-showcase">
      <div class="rc-reveal">
        <div class="rc-eyebrow"><i class="fas fa-terminal"></i> Useful logs in your format</div>
        <h2 class="rc-split-title">Logs on Discord or web</h2>
        <p class="rc-split-sub">Dispatch customized verification panels directly into Discord channels and stream rich webhook logs with user email, IP, browser, country, and Nitro tier.</p>
        <a href="${esc(dashHref)}" class="rc-btn rc-btn-ghost-clean" style="margin-bottom:24px;">Open Dashboard <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
        <div class="rc-subfeature-row">
          <div><h4>Verification Embeds</h4><p>Customize title, description, color, and emoji per guild.</p></div>
          <div><h4>Rich Audit Webhooks</h4><p>Structured payloads sent to the channels your staff already watch.</p></div>
        </div>
      </div>

      <div class="rc-reveal" data-delay="2" style="display:flex;flex-direction:column;gap:14px;">
        <div class="rc-mock-discord-log">
          <div class="rc-mock-dhead"><img src="${esc(logoSrc)}" alt=""><strong>${esc(cfg.appName)}</strong><span class="rc-bot-tag">APP</span></div>
          <div class="rc-mock-dembed info">
            <div style="font-weight:700;margin-bottom:4px;"><i class="fas fa-check-circle" style="color:#5865f2;"></i> Verification Required</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:10px;">Click the button below to authenticate your account and claim your role.</div>
            <span class="rc-mock-btn" style="height:34px;font-size:12.5px;">Verify Now</span>
          </div>
        </div>
        <div class="rc-mock-discord-log">
          <div class="rc-mock-dhead"><img src="${esc(logoSrc)}" alt=""><strong>${esc(cfg.appName)}</strong><span class="rc-bot-tag">APP</span></div>
          <div class="rc-mock-dembed ok">
            <div style="font-weight:700;color:#34d399;margin-bottom:6px;">Member Verified</div>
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

  <!-- Incident Recovery + Team Access Showcase -->
  <section id="teams" class="rc-land-section">
    <div class="rc-land-container">
      <div class="rc-split-showcase" style="margin-bottom:84px;">
        <div class="rc-reveal" style="display:flex;flex-direction:column;gap:12px;">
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
            <div class="rc-progress-track"><div class="rc-progress-bar" style="width:100%;"></div></div>
          </div>
        </div>

        <div class="rc-reveal" data-delay="2">
          <div class="rc-eyebrow"><i class="fas fa-history"></i> Rapid incident response</div>
          <h2 class="rc-split-title">When a server disappears</h2>
          <p class="rc-split-sub">Receive instant deletion alerts and pull your verified members into a replacement guild with preserved join pacing and duplicate checks.</p>
          <a href="${esc(dashHref)}" class="rc-btn rc-btn-ghost-clean">Configure Alerts <i class="fas fa-chevron-right" style="font-size:11px;"></i></a>
        </div>
      </div>

      <!-- Team Access Section -->
      <div class="rc-section-head rc-reveal">
        <h2>Team access for your staff</h2>
        <p>Invite moderators by email, restrict them to specific servers, and control Pull, Ban, Settings, and IP/Email visibility individually.</p>
      </div>
      <div class="rc-bento-3">
        <div class="rc-mock-card-sm rc-reveal" data-delay="1">
          <div class="rc-team-rings"><span class="rc-team-dot">A</span><span class="rc-team-dot">M</span><span class="rc-team-dot">S</span></div>
          <h3 style="margin:14px 0 6px;font-size:16px;">Unlimited Staff Accounts</h3>
          <p style="margin:0;font-size:13.5px;color:var(--text-secondary);">Send direct invite links or automated team emails straight from the Teams panel.</p>
        </div>
        <div class="rc-mock-card-sm rc-reveal" data-delay="2">
          <div class="rc-mini-rows" style="margin-bottom:14px;">
            <div class="rc-mini-row"><span>Lead Moderator</span><span class="rc-badge rc-badge-success">Full Access</span></div>
            <div class="rc-mini-row"><span>Support Staff</span><span class="rc-badge rc-badge-neutral">View Only</span></div>
          </div>
          <h3 style="margin:0 0 6px;font-size:16px;">Server-Level Scope</h3>
          <p style="margin:0;font-size:13.5px;color:var(--text-secondary);">Assign staff across all servers or lock access down to one community guild.</p>
        </div>
        <div class="rc-mock-card-sm rc-reveal" data-delay="3">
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

  <!-- FAQ Section -->
  <section id="faq" class="rc-land-section">
    <div class="rc-land-container" style="max-width:780px;">
      <div class="rc-section-head rc-reveal">
        <h2>Frequently Asked Questions</h2>
        <p>Clear answers about Discord OAuth2 verification, backups, and security checks.</p>
      </div>
      <div class="rc-faq-list rc-reveal" id="rcFaqList">
        <div class="rc-faq-item">
          <button type="button" class="rc-faq-q"><span>How does ${esc(cfg.appName)} restore members into a new server?</span><i class="fas fa-chevron-down"></i></button>
          <div class="rc-faq-a"><p>During verification, members authorize the official Discord <code>guilds.join</code> OAuth2 scope for your own bot. When you run a pull, ${esc(cfg.appName)} refreshes tokens as needed and adds authorized users cleanly with your chosen roles and delay.</p></div>
        </div>
        <div class="rc-faq-item">
          <button type="button" class="rc-faq-q"><span>Does ${esc(cfg.appName)} work with PostgreSQL on Vercel and local SQLite?</span><i class="fas fa-chevron-down"></i></button>
          <div class="rc-faq-a"><p>Yes. When <code>DATABASE_URL</code> or <code>POSTGRES_URL</code> is configured, ${esc(cfg.appName)} runs automatically on PostgreSQL with connection pooling. Without it, it uses local <code>node:sqlite</code> out of the box.</p></div>
        </div>
        <div class="rc-faq-item">
          <button type="button" class="rc-faq-q"><span>Can staff members view my users' IP addresses or emails?</span><i class="fas fa-chevron-down"></i></button>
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
  <section class="rc-land-section" style="padding-bottom:64px;">
    <div class="rc-land-container">
      <div class="rc-final-cta rc-reveal">
        <div>
          <h2 style="margin:0 0 12px;font-size:clamp(26px,3vw,36px);line-height:1.15;">Build with Confidence</h2>
          <p style="margin:0 0 24px;color:var(--text-secondary);font-size:15.5px;">Launch your Discord verification checkpoint, team workspace, and encrypted member backups cleanly in minutes.</p>
          <a href="${esc(dashHref)}" class="rc-btn rc-btn-white">${currentUser ? 'Open Dashboard' : 'Get Started Free'}</a>
        </div>
        <div class="rc-cta-dash-shot">
          <div class="rc-cta-shot-bar"><span>Dashboard Preview</span><span>Live Metrics</span></div>
          <div class="rc-cta-shot-stats">
            <div><small>Servers</small><strong>${Number(stats.servers || 0).toLocaleString()}</strong></div>
            <div><small>Accounts</small><strong>${Number(stats.users || 0).toLocaleString()}</strong></div>
            <div><small>Members</small><strong>${Number(stats.members || 0).toLocaleString()}</strong></div>
          </div>
          <svg viewBox="0 0 360 110" class="rc-cta-spline">
            <path d="M 8 88 C 52 24, 90 92, 136 52 C 182 14, 224 72, 272 44 C 310 22, 336 28, 352 18" fill="none" stroke="#818cf8" stroke-width="2.4" stroke-linecap="round"/>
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
        <p style="margin:0;color:var(--text-muted);font-size:13.5px;">Discord verification, security gates, and member recovery console.</p>
      </div>
      <div>
        <h4>Platform</h4>
        <a href="#workflow">How It Works</a>
        <a href="#tools">Tools</a>
        <a href="#security">Security</a>
        <a href="${esc(appPath(cfg, '/dashboard'))}">Dashboard</a>
      </div>
      <div>
        <h4>Utilities</h4>
        <a href="${esc(appPath(cfg, '/tools/calculator'))}">Pull Calculator</a>
        <a href="${esc(appPath(cfg, '/dashboard/developers'))}">REST API v1</a>
        <a href="${esc(appPath(cfg, '/dashboard/teams'))}">Team Access</a>
      </div>
      <div>
        <h4>Account &amp; Legal</h4>
        <a href="${esc(appPath(cfg, '/login/'))}">Sign In</a>
        <a href="${esc(appPath(cfg, '/register/'))}">Register</a>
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
<body class="rc-landing-body">
  <header class="rc-land-nav">
    <div class="rc-land-container rc-land-nav-inner">
      <a href="${esc(appPath(cfg, '/'))}" class="rc-brand-lockup">
        <img src="${esc(logoSrc)}" alt="${esc(cfg.appName)}" class="rc-logo-img">
        <span>${esc(cfg.appName)}</span>
      </a>
      <a href="${esc(appPath(cfg, currentUser ? '/dashboard' : '/login/'))}" class="rc-btn rc-btn-pill">${currentUser ? 'Dashboard' : 'Sign In'}</a>
    </div>
  </header>

  <main class="rc-land-container" style="padding:56px 24px 80px;max-width:720px;">
    <div class="rc-card">
      <h1 class="rc-card-title" style="font-size:24px;margin-bottom:6px;">Member Pull Time Calculator</h1>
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
      <div class="rc-subcard" style="margin:8px 0 0;">
        <div style="font-size:13px;color:var(--text-muted);margin-bottom:4px;">Estimated Completion Time</div>
        <div id="calcOutput" style="font-size:28px;font-weight:800;font-variant-numeric:tabular-nums;">9m 35s</div>
        <div id="calcNote" style="font-size:13px;color:var(--text-secondary);margin-top:6px;">Includes ~0.15s per-request Discord REST overhead and 429 rate-limit safety margin.</div>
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
