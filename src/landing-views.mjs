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

  const srvCount = Number(stats?.servers || 0).toLocaleString();
  const usrCount = Number(stats?.users || 0).toLocaleString();
  const memCount = Number(stats?.members || 0).toLocaleString();

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Discord Shield & Member Recovery')}
<body class="rc-hate-body">
  <!-- Floating Glass Pill Navigation (matching reference screenshot) -->
  <header class="rc-lx-nav">
    <div class="rc-lx-nav-pill">
      <a href="${esc(appPath(cfg, '/'))}" class="rc-lx-brand">
        <img src="${esc(logoSrc)}" alt="${esc(cfg.appName)}" class="rc-lx-brand-avatar">
        <span>${esc(shortBrand)}</span>
      </a>
      <nav class="rc-lx-links" aria-label="Primary">
        <a href="#features">Features</a>
        <a href="#vault">Demo</a>
        <a href="${esc(dashHref)}">Dashboard</a>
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

  <!-- Cinematic Layered Hero (exact visual composition from reference) -->
  <section class="rc-lx-hero">
    <!-- Ambient Volumetric Light Beam & Mint Fog -->
    <div class="rc-lx-beam" aria-hidden="true"></div>
    <div class="rc-lx-fog-left" aria-hidden="true"></div>
    <div class="rc-lx-fog-right" aria-hidden="true"></div>

    <!-- Horizontal Flowing Mint Wave Ribbons -->
    <svg class="rc-lx-waves" viewBox="0 0 1440 260" fill="none" preserveAspectRatio="none" aria-hidden="true">
      <path d="M-40 160 C 200 100, 420 220, 720 145 C 1020 70, 1240 205, 1480 120" stroke="url(#lxWave1)" stroke-width="1.2"/>
      <path d="M-40 185 C 240 230, 460 110, 760 175 C 1060 240, 1260 95, 1480 165" stroke="url(#lxWave2)" stroke-width="1"/>
      <path d="M-40 135 C 280 80, 520 190, 820 125 C 1120 60, 1300 180, 1480 110" stroke="url(#lxWave3)" stroke-width="0.9"/>
      <defs>
        <linearGradient id="lxWave1" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#86efac" stop-opacity="0"/>
          <stop offset="30%" stop-color="#86efac" stop-opacity="0.35"/>
          <stop offset="70%" stop-color="#5eead4" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="lxWave2" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#5eead4" stop-opacity="0"/>
          <stop offset="45%" stop-color="#86efac" stop-opacity="0.25"/>
          <stop offset="85%" stop-color="#86efac" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="lxWave3" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#86efac" stop-opacity="0"/>
          <stop offset="50%" stop-color="#ffffff" stop-opacity="0.16"/>
          <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
        </linearGradient>
      </defs>
    </svg>

    <div class="rc-lx-stage">
      <!-- LEFT LAYER: Perspective-Tilted Dashboard Mockup -->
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
                  <stop offset="0%" stop-color="#86efac" stop-opacity="0.28"/>
                  <stop offset="100%" stop-color="#86efac" stop-opacity="0"/>
                </linearGradient>
              </defs>
              <path d="M0 142 C 35 142, 60 120, 88 85 C 110 58, 128 38, 150 75 C 172 110, 190 52, 222 44 C 254 36, 270 96, 300 72 C 330 48, 360 125, 420 140 L 420 150 L 0 150 Z" fill="url(#lxMockArea)"/>
              <path d="M0 142 C 35 142, 60 120, 88 85 C 110 58, 128 38, 150 75 C 172 110, 190 52, 222 44 C 254 36, 270 96, 300 72 C 330 48, 360 125, 420 140" fill="none" stroke="#86efac" stroke-width="2"/>
            </svg>
          </div>
        </div>
      </div>

      <!-- RIGHT LAYER: 3 Fanned Glassmorphic Checkpoint Cards -->
      <div class="rc-lx-cards-fan" aria-hidden="true">
        <div class="rc-lx-pcard rc-lx-pcard-1">
          <div class="rc-lx-pcard-banner"></div>
          <div class="rc-lx-pcard-body">
            <div class="rc-lx-pcard-name">alpha</div>
            <div class="rc-lx-pcard-bio">welcome to my vault</div>
            <div class="rc-lx-pcard-link"><span>My portfolio</span><i class="fas fa-arrow-up-right-from-square"></i></div>
            <div class="rc-lx-pcard-foot"><span>3,914 views</span><span>${esc(domainHint)}alpha</span></div>
          </div>
        </div>

        <div class="rc-lx-pcard rc-lx-pcard-2">
          <div class="rc-lx-pcard-banner b2"></div>
          <div class="rc-lx-pcard-body">
            <div class="rc-lx-pcard-name">duke <span class="rc-lx-vdot"></span></div>
            <div class="rc-lx-pcard-bio">music, mods &amp; late nights</div>
            <div class="rc-lx-pcard-link"><span>Latest drop</span><i class="fas fa-arrow-right"></i></div>
            <div class="rc-lx-pcard-link"><span>Book a call</span><i class="fas fa-arrow-right"></i></div>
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

      <!-- CENTER FOREGROUND: Giant Headline + Scrim + Live Stats + Action Links -->
      <div class="rc-lx-center">
        <div class="rc-lx-headline-scrim" aria-hidden="true"></div>
        <h1 class="rc-lx-h1">
          <span class="rc-lx-h1-badge"><img src="${esc(logoSrc)}" alt=""></span>
          <span>${esc(shortBrand)} is your Discord&rsquo;s</span><br>
          <span class="rc-lx-accent">identity.</span><span class="rc-lx-cursor" aria-hidden="true"></span>
        </h1>

        <div class="rc-lx-metrics">
          <span><strong>${esc(srvCount)}</strong> servers</span>
          <span><strong>${esc(usrCount)}</strong> owners</span>
          <span><strong>${esc(memCount)}</strong> members</span>
        </div>

        <div class="rc-lx-cta-row">
          <a href="${esc(startHref)}" class="rc-lx-cta-link">
            <span class="rc-lx-cta-ico">&nearr;</span>
            <span>${currentUser ? 'Open dashboard' : 'Create your page'}</span>
          </a>
          <a href="#vault" class="rc-lx-cta-link muted">
            <span class="rc-lx-cta-ico">&rsaquo;_</span>
            <span>Live demo</span>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- Section Transition (peeking at bottom of viewport exactly like screenshot) -->
  <section id="features" class="rc-hate-section" style="padding-top:90px;">
    <div class="rc-hate-wrap" style="text-align:center;margin-bottom:58px;">
      <h2 class="rc-hate-h2" style="font-size:clamp(30px,4.5vw,48px);margin-bottom:14px;">
        Everything you need, <span style="color:#86efac;">nothing you don&rsquo;t.</span>
      </h2>
      <p class="rc-hate-copy" style="margin:0 auto;max-width:520px;">
        Official OAuth2 verification, Anti-VPN screening, alt detection, and 1-click guild recovery in one razor-fast obsidian portal.
      </p>
    </div>

    <div class="rc-hate-wrap rc-hate-split">
      <div>
        <div class="rc-hate-eyebrow">Integrations</div>
        <h2 class="rc-hate-h2">Works with the <span>protection</span> you already need.</h2>
        <p class="rc-hate-copy">
          OAuth2 verification, Anti-VPN screening, alt fingerprinting, role recovery and webhook logs — drop them straight into your Discord server.
        </p>
        <span class="rc-hate-tag-pill">
          <span style="width:7px;height:7px;border-radius:999px;background:var(--mint);display:inline-block;"></span>
          12+ security modules included
        </span>
      </div>

      <div class="rc-hate-frame">
        <div class="rc-hate-int-grid">
          <div class="rc-hate-int-tile">
            <div class="rc-hate-int-ico"><i class="fab fa-discord"></i></div>
            <div>
              <div class="rc-hate-int-title">Discord OAuth2</div>
              <div class="rc-hate-int-sub">Official member vaults</div>
            </div>
          </div>
          <div class="rc-hate-int-tile">
            <div class="rc-hate-int-ico"><i class="fas fa-shield-alt"></i></div>
            <div>
              <div class="rc-hate-int-title">Anti-VPN Gate</div>
              <div class="rc-hate-int-sub">Proxy &amp; Tor blocking</div>
            </div>
          </div>
          <div class="rc-hate-int-tile">
            <div class="rc-hate-int-ico"><i class="fas fa-fingerprint"></i></div>
            <div>
              <div class="rc-hate-int-title">Alt Detection</div>
              <div class="rc-hate-int-sub">Device &amp; IP signals</div>
            </div>
          </div>
          <div class="rc-hate-int-tile">
            <div class="rc-hate-int-ico"><i class="fas fa-cloud-download-alt"></i></div>
            <div>
              <div class="rc-hate-int-title">1-Click Pull</div>
              <div class="rc-hate-int-sub">Instant guild recovery</div>
            </div>
          </div>
          <div class="rc-hate-int-tile">
            <div class="rc-hate-int-ico"><i class="fas fa-key"></i></div>
            <div>
              <div class="rc-hate-int-title">Password Gate</div>
              <div class="rc-hate-int-sub">Private invite mode</div>
            </div>
          </div>
          <div class="rc-hate-int-tile">
            <div class="rc-hate-int-ico"><i class="fas fa-users-cog"></i></div>
            <div>
              <div class="rc-hate-int-title">Team Roles</div>
              <div class="rc-hate-int-sub">Scoped staff permissions</div>
            </div>
          </div>
        </div>
        <div class="rc-hate-int-more">
          <span>Also supports:</span>
          <span><i class="fas fa-check"></i> Webhooks</span>
          <span><i class="fas fa-check"></i> Auto-Roles</span>
          <span><i class="fas fa-check"></i> JSON Backups</span>
          <span><i class="fas fa-check"></i> REST API</span>
        </div>
      </div>
    </div>
  </section>

  <!-- Live Vault Spotlight -->
  <section id="vault" class="rc-hate-section">
    <div class="rc-hate-wrap rc-hate-split">
      <div>
        <div class="rc-hate-vault-card">
          <div class="rc-hate-vault-top">
            <div>
              <div style="font-size:16px;font-weight:700;color:#fff;letter-spacing:-0.02em;">recovery vault</div>
              <div style="font-size:12px;color:#71717a;">live sync &bull; encrypted</div>
            </div>
            <div class="rc-hate-vault-bars" aria-hidden="true">
              <span></span><span></span><span></span>
            </div>
          </div>

          <div class="rc-hate-progress"><span></span></div>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:#6b7280;font-family:'JetBrains Mono',monospace;">
            <span>SYNCED</span>
            <span>99.9%</span>
          </div>

          <div class="rc-hate-vault-play" title="Ready to pull">
            <i class="fas fa-bolt"></i>
          </div>

          <div style="text-align:center;">
            <div style="font-size:12px;color:#71717a;">checkpoint ready to restore</div>
            <div style="font-size:14px;font-weight:600;color:#f4f4f5;margin-top:4px;">every verified member protected</div>
            <div style="font-size:11.5px;color:#52525b;margin-top:3px;">roles, checkpoints &amp; blacklist preserved</div>
          </div>
        </div>
      </div>

      <div>
        <div class="rc-hate-eyebrow">Live Vault</div>
        <h2 class="rc-hate-h2">Your recovery, <span>built in.</span></h2>
        <p class="rc-hate-copy">
          Keep verified members backed up continuously behind a branded checkpoint. When a server gets termed or raided, migrate cleanly to a new guild with full rate-limit pacing.
        </p>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a href="${esc(appPath(cfg, '/tools/calculator'))}" class="rc-hate-tag-pill" style="color:#fff;">
            <i class="fas fa-calculator" style="color:var(--mint);"></i> Estimate Pull Time
          </a>
          <a href="${esc(startHref)}" class="rc-hate-tag-pill" style="color:#fff;">
            Open Dashboard <span aria-hidden="true">&rarr;</span>
          </a>
        </div>
      </div>
    </div>
  </section>

  <!-- Access Cards + Bottom CTA -->
  <section id="access" class="rc-hate-section" style="border-bottom:none;">
    <div class="rc-hate-wrap">
      <div class="rc-hate-eyebrow">Get Access</div>
      <h2 class="rc-hate-h2">Two ways in, <span>pick yours.</span></h2>
      <p class="rc-hate-copy">Start free with full verification &amp; recovery tools — or connect custom bots, teams, and automated snapshots.</p>

      <div class="rc-hate-plans">
        <div class="rc-hate-plan rc-hate-plan-dark">
          <div>
            <div class="rc-hate-plan-top">
              <div>
                <div class="rc-hate-plan-name">Starter</div>
                <div style="font-size:13px;color:#7c828d;margin-top:3px;">Everything you need to protect a server.</div>
              </div>
              <div class="rc-hate-plan-price">$0</div>
            </div>
            <ul class="rc-hate-plan-list">
              <li><i class="fas fa-check" style="color:var(--mint);"></i> Branded Verification Page</li>
              <li><i class="fas fa-check" style="color:var(--mint);"></i> Member Analytics &amp; Charting</li>
              <li><i class="fas fa-check" style="color:var(--mint);"></i> Anti-VPN &amp; Blacklist Shield</li>
              <li><i class="fas fa-check" style="color:var(--mint);"></i> Manual JSON Backups &amp; Exports</li>
            </ul>
          </div>
          <a href="${esc(startHref)}" class="rc-btn rc-btn-ghost" style="width:100%;height:42px;border-radius:11px;">Get Started</a>
        </div>

        <div class="rc-hate-plan rc-hate-plan-light">
          <div>
            <div class="rc-hate-plan-top">
              <div>
                <div class="rc-hate-plan-name">Custom Self-Host</div>
                <div style="font-size:13px;color:#5a6069;margin-top:3px;">Full ownership on your own infrastructure.</div>
              </div>
              <div class="rc-hate-plan-price">Full</div>
            </div>
            <ul class="rc-hate-plan-list">
              <li><i class="fas fa-check" style="color:#059669;"></i> Unlimited Custom Discord Bots</li>
              <li><i class="fas fa-check" style="color:#059669;"></i> Granular Team &amp; Staff Access</li>
              <li><i class="fas fa-check" style="color:#059669;"></i> REST API v1 &amp; Webhook Dispatch</li>
              <li><i class="fas fa-check" style="color:#059669;"></i> Custom Domain &amp; Zero Branding</li>
            </ul>
          </div>
          <a href="${esc(startHref)}" class="rc-btn" style="width:100%;height:42px;border-radius:11px;background:#050505;color:#ffffff;">
            Launch Dashboard &rarr;
          </a>
        </div>
      </div>

      <div class="rc-hate-cta-card">
        <h2 class="rc-hate-h2" style="margin-bottom:12px;">Everything you want, <span>right here.</span></h2>
        <p style="margin:0 auto 28px;max-width:460px;font-size:14.5px;color:#7c828d;">
          Protect your Discord community with fast OAuth2 vaults, clean analytics, and zero friction recovery.
        </p>
        <form action="${esc(startHref)}" method="get" class="rc-claim-pill" onsubmit="return rcClaimRedirect(event)">
          <span class="rc-claim-prefix">${esc(domainHint)}</span>
          <input class="rc-claim-input" type="text" placeholder="community-name" autocomplete="off">
          <button type="submit" class="rc-claim-btn">
            Claim Now <span aria-hidden="true">&rarr;</span>
          </button>
        </form>
      </div>
    </div>
  </section>

  <footer class="rc-hate-wrap">
    <div class="rc-hate-footer">
      <div>&copy; ${year} ${esc(cfg.appName)}. All rights reserved.</div>
      <div class="rc-hate-footer-links">
        <a href="${esc(dashHref)}">Dashboard</a>
        <a href="${esc(appPath(cfg, '/tools/calculator'))}">Calculator</a>
        <a href="${esc(appPath(cfg, '/dashboard/developers'))}">API</a>
        <a href="${esc(appPath(cfg, '/terms/'))}">Terms</a>
      </div>
    </div>
  </footer>

  <script>
    function rcClaimRedirect(e) {
      e.preventDefault();
      window.location.href = ${JSON.stringify(startHref)};
      return false;
    }
  </script>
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
