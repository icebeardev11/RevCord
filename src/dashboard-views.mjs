import { esc, csrfField, isAdminUser } from './security.mjs';
import { appPath, appUrl } from './views.mjs';

/* Smooth SVG Cubic Spline Area Chart */
function buildSmoothPath(pts) {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function buildAnalyticsSvg(series) {
  if (!Array.isArray(series) || series.length === 0) {
    return `<div style="height:210px;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:13px;">No activity data yet</div>`;
  }
  const width = 760;
  const height = 210;
  const padL = 40;
  const padR = 14;
  const padT = 16;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = series.map((p) => p.count);
  const minVal = Math.max(0, Math.min(...vals));
  const rawMax = Math.max(...vals);
  const maxVal = rawMax === minVal ? minVal + 4 : rawMax + Math.max(1, Math.ceil((rawMax - minVal) * 0.25));

  const pts = series.map((p, i) => {
    const x = padL + (series.length <= 1 ? plotW / 2 : (i / (series.length - 1)) * plotW);
    const ratio = (p.count - minVal) / (maxVal - minVal || 1);
    const y = padT + plotH - ratio * plotH;
    return { x, y, label: p.label, count: p.count };
  });

  const linePath = buildSmoothPath(pts);
  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

  const yTicks = [0, 0.33, 0.66, 1].map((t) => {
    const val = Math.round(minVal + (maxVal - minVal) * t);
    const y = padT + plotH - t * plotH;
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
      <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#71717a" font-size="11.5">${val}</text>`;
  });

  const step = Math.max(1, Math.floor(pts.length / 8));
  const xLabels = pts
    .filter((_, i) => i === 0 || i === pts.length - 1 || i % step === 0)
    .map(
      (p) => `<text x="${p.x.toFixed(1)}" y="${height - 7}" text-anchor="middle" fill="#71717a" font-size="11.5">${esc(p.label)}</text>`
    );

  return `<div class="rc-chart-interactive" data-chart-pts='${esc(JSON.stringify(pts.map((p) => ({ x: Number(p.x.toFixed(1)), y: Number(p.y.toFixed(1)), label: p.label, count: p.count }))))}'>
    <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:100%;overflow:visible;">
      <defs>
        <linearGradient id="rcChartGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#86efac" stop-opacity="0.30"/>
          <stop offset="100%" stop-color="#86efac" stop-opacity="0.00"/>
        </linearGradient>
      </defs>
      ${yTicks.join('')}
      <path d="${areaPath}" fill="url(#rcChartGrad)"/>
      <path d="${linePath}" class="rc-chart-line" fill="none" stroke="#86efac" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>
      <line class="rc-chart-guide" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="rgba(134,239,172,0.28)" stroke-dasharray="3 3" opacity="0"/>
      <circle class="rc-chart-dot-active" cx="0" cy="0" r="4.5" fill="#86efac" stroke="#030404" stroke-width="2" opacity="0"/>
      ${xLabels.join('')}
    </svg>
    <div class="rc-chart-tooltip" hidden></div>
  </div>`;
}

export function renderDashboardView(cfg, { servers, selectedServerId, weekStats, counts, rangeDays, chartSeries, totalMembers, deltaMembers, locations, recentPulls = [] }) {
  const activeServers = servers.filter((s) => !s.deleted_at);
  const focusServer = selectedServerId
    ? activeServers.find((s) => String(s.id) === String(selectedServerId)) || activeServers[0] || null
    : activeServers[0] || null;
  const filterLabel = selectedServerId && focusServer ? focusServer.name : 'All servers';

  const deltaStr = deltaMembers > 0 ? `+${deltaMembers} in the last ${rangeDays} days` : `Views over the last ${rangeDays} days`;
  const verifyUrl = focusServer ? appUrl(cfg, `/v/${encodeURIComponent(focusServer.name)}`) : appUrl(cfg, '/dashboard/servers/create');
  const serverPic = focusServer && focusServer.pic
    ? (focusServer.pic.startsWith('/') ? appPath(cfg, focusServer.pic) : focusServer.pic)
    : appPath(cfg, '/assets/default-avatar.svg');
  const chartPayload = JSON.stringify((chartSeries || []).map((p) => ({ label: p.label, count: Number(p.count || 0) })));

  return `
  <!-- Top 4 Stat Cards (matching reference dashboard) -->
  <div class="rc-ob-stats">
    <a href="${esc(appPath(cfg, selectedServerId ? `/dashboard/members/${selectedServerId}` : '/dashboard/members'))}" class="rc-ob-stat-card">
      <div class="rc-ob-stat-head">
        <span class="rc-ob-stat-label">Members</span>
        <span class="rc-ob-stat-chip"><i class="far fa-eye"></i></span>
      </div>
      <div>
        <div class="rc-ob-stat-val">${Number(counts.members || 0).toLocaleString()}</div>
        <div class="rc-ob-stat-sub">${deltaMembers > 0 ? `+${deltaMembers} recent` : `${totalMembers} verified vault`}</div>
      </div>
    </a>

    <a href="${esc(appPath(cfg, '/dashboard/servers'))}" class="rc-ob-stat-card">
      <div class="rc-ob-stat-head">
        <span class="rc-ob-stat-label">Servers</span>
        <span class="rc-ob-stat-chip"><i class="fas fa-server"></i></span>
      </div>
      <div>
        <div class="rc-ob-stat-val">
          <span>${Number(counts.servers || 0).toLocaleString()}</span>
          ${focusServer?.guildid ? `<button type="button" class="rc-ob-copy-btn" title="Copy Guild ID" onclick='event.preventDefault();event.stopPropagation();RevCord.copyText(${JSON.stringify(focusServer.guildid)})'><i class="far fa-copy" style="font-size:13px;"></i></button>` : ''}
        </div>
        <div class="rc-ob-stat-sub">${esc(filterLabel)}</div>
      </div>
    </a>

    <a href="${esc(appPath(cfg, '/dashboard/bots'))}" class="rc-ob-stat-card">
      <div class="rc-ob-stat-head">
        <span class="rc-ob-stat-label">Bots</span>
        <span class="rc-ob-stat-chip"><i class="fas fa-robot"></i></span>
      </div>
      <div>
        <div class="rc-ob-stat-val">${Number(counts.bots || 0).toLocaleString()}</div>
        <div class="rc-ob-stat-sub">${weekStats.backups} backups this week</div>
      </div>
    </a>

    <a href="${esc(appPath(cfg, '/dashboard/blacklist'))}" class="rc-ob-stat-card">
      <div class="rc-ob-stat-head">
        <span class="rc-ob-stat-label">Threats Blocked</span>
        <span class="rc-ob-stat-chip"><i class="fas fa-shield-alt"></i></span>
      </div>
      <div>
        <div class="rc-ob-stat-val">${Number(weekStats.threatsWeek || 0).toLocaleString()}</div>
        <div class="rc-ob-stat-sub">${Number(weekStats.threatsTotal || 0).toLocaleString()} blocked total</div>
      </div>
    </a>
  </div>

  <!-- Middle Grid: Smooth Mint Area Chart + Active Server/Profile Card -->
  <div class="rc-ob-mid-grid">
    <section class="rc-ob-panel">
      <div class="rc-ob-panel-head">
        <div>
          <h2 class="rc-ob-panel-title">Member Activity</h2>
          <p class="rc-ob-panel-sub">${esc(deltaStr)}</p>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          ${activeServers.length > 1 ? `
          <div class="rc-dropdown">
            <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-dropdown-toggle>
              <span>${esc(filterLabel)}</span>
              <i class="fas fa-chevron-down" style="font-size:9px;color:var(--text-muted);"></i>
            </button>
            <div class="rc-dropdown-menu">
              <a class="rc-dropdown-item" href="${esc(appPath(cfg, `/dashboard?days=${rangeDays}`))}">All servers</a>
              ${activeServers.map((s) => `<a class="rc-dropdown-item" href="${esc(appPath(cfg, `/dashboard?server=${s.id}&days=${rangeDays}`))}">${esc(s.name)}</a>`).join('')}
            </div>
          </div>` : ''}
          <div class="rc-ob-range">
            ${[7, 30, 90]
              .map(
                (d) => `<a href="${esc(appPath(cfg, `/dashboard?${selectedServerId ? `server=${selectedServerId}&` : ''}days=${d}`))}" class="${rangeDays === d ? 'active' : ''}">${d}d</a>`
              )
              .join('')}
          </div>
        </div>
      </div>
      <div class="rc-ob-chart-wrap" data-rc-chart-wrap data-chart-series='${esc(chartPayload)}'>
        <canvas id="rcDashChart"></canvas>
        <div class="rc-chart-fallback">${buildAnalyticsSvg(chartSeries)}</div>
      </div>
    </section>

    <aside class="rc-ob-panel">
      <div style="margin-bottom:14px;">
        <h2 class="rc-ob-panel-title">Your Server</h2>
        <p class="rc-ob-panel-sub">Share your checkpoint link</p>
      </div>

      <div class="rc-ob-profile-row">
        <img src="${esc(serverPic)}" alt="" class="rc-ob-profile-avatar" onerror="this.src='${esc(appPath(cfg, '/assets/default-avatar.svg'))}'">
        <div style="min-width:0;">
          <div style="font-weight:600;font-size:14.5px;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(focusServer ? focusServer.name : 'No server yet')}</div>
          <div style="font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(focusServer?.guildid ? `Guild ${focusServer.guildid}` : 'Ready to configure')}</div>
        </div>
      </div>

      <div class="rc-ob-copy-box">
        <span class="rc-ob-copy-url">${esc(verifyUrl)}</span>
        <button type="button" class="rc-ob-copy-btn" title="Copy URL" onclick='RevCord.copyText(${JSON.stringify(verifyUrl)})'>
          <i class="far fa-copy"></i>
        </button>
      </div>

      <div class="rc-ob-profile-actions">
        ${
          focusServer
            ? `<a href="${esc(verifyUrl)}" target="_blank" rel="noopener" class="rc-btn rc-btn-mint">
                <i class="fas fa-external-link-alt" style="font-size:11px;"></i> View Checkpoint
              </a>
              <a href="${esc(appPath(cfg, `/dashboard/servers/${focusServer.id}/settings`))}" class="rc-btn rc-btn-ghost">Edit</a>`
            : `<a href="${esc(appPath(cfg, '/dashboard/servers/create'))}" class="rc-btn rc-btn-mint">
                <i class="fas fa-plus" style="font-size:11px;"></i> Create Server
              </a>`
        }
      </div>

      <div class="rc-ob-mini-stats">
        <div class="rc-ob-mini-stat">
          <div class="rc-ob-mini-val">${Number(counts.members || 0)}</div>
          <div class="rc-ob-mini-lbl">Members</div>
        </div>
        <div class="rc-ob-mini-stat">
          <div class="rc-ob-mini-val">${Number(weekStats.recovered || 0)}</div>
          <div class="rc-ob-mini-lbl">Recovered</div>
        </div>
        <div class="rc-ob-mini-stat">
          <div class="rc-ob-mini-val">${Number(weekStats.backups || 0)}</div>
          <div class="rc-ob-mini-lbl">Backups</div>
        </div>
      </div>
    </aside>
  </div>

  <!-- Bottom 2-Column Grid: Recent Pulls & Members by Country -->
  <div class="rc-ob-bottom-grid">
    <section class="rc-ob-panel">
      <div class="rc-ob-panel-head" style="margin-bottom:8px;">
        <div>
          <h2 class="rc-ob-panel-title">Recent Pulls</h2>
          <p class="rc-ob-panel-sub">Latest migrations in the last ${rangeDays} days</p>
        </div>
        <a href="${esc(appPath(cfg, '/dashboard/logs?event=pull'))}" class="rc-btn rc-btn-ghost rc-btn-sm">Logs</a>
      </div>
      ${
        recentPulls.length === 0
          ? `<div class="rc-ob-empty">
              <i class="fas fa-mouse-pointer"></i>
              <span>No member pulls recorded yet</span>
            </div>`
          : `<div class="rc-table-wrap"><table class="rc-table">
              <thead><tr><th>Summary</th><th>Restored</th><th>Time</th></tr></thead>
              <tbody>${recentPulls.slice(0, 5).map((p) => `<tr><td>${esc(p.summary)}</td><td><span class="rc-badge rc-badge-blue">${Number(p.count_value || 0)}</span></td><td style="color:var(--text-muted);font-size:12px;">${esc(p.created_at)}</td></tr>`).join('')}</tbody>
            </table></div>`
      }
    </section>

    <section class="rc-ob-panel">
      <div class="rc-ob-panel-head" style="margin-bottom:8px;">
        <div>
          <h2 class="rc-ob-panel-title">Members by Country</h2>
          <p class="rc-ob-panel-sub">Top locations in the last ${rangeDays} days</p>
        </div>
      </div>
      ${
        locations.length === 0
          ? `<div class="rc-ob-empty">
              <i class="fas fa-globe"></i>
              <span>No location data yet</span>
            </div>`
          : `<div style="padding-top:4px;">
              ${locations
                .slice(0, 6)
                .map(
                  (loc) => `<div class="rc-ob-loc-row">
                    <span style="color:var(--text-primary);font-weight:500;">${esc(loc.country)}</span>
                    <div style="display:flex;align-items:center;gap:12px;">
                      <div class="rc-ob-loc-bar"><div class="rc-ob-loc-fill" style="width:${Math.min(100, Number(loc.pct || 0))}%"></div></div>
                      <span style="min-width:26px;text-align:right;font-weight:600;color:var(--text-primary);">${loc.count}</span>
                      <span style="min-width:34px;text-align:right;color:var(--text-muted);font-size:12px;">${loc.pct}%</span>
                    </div>
                  </div>`
                )
                .join('')}
            </div>`
      }
    </section>
  </div>`;
}

export function renderMembersView(cfg, sess, { servers, selectedServer, otherServers, members, stats, botHealth, query, filterStatus, perms = null }) {
  if (!selectedServer) {
    return `<div class="rc-card" style="text-align:center;padding:48px 24px;">
      <i class="fas fa-server" style="font-size:30px;color:var(--text-muted);margin-bottom:14px;"></i>
      <h2 class="rc-card-title" style="margin-bottom:6px;">No Active Servers Yet</h2>
      <p class="rc-card-sub" style="margin-bottom:20px;">Create a server first to start backing up and viewing verified members.</p>
      <a href="${esc(appPath(cfg, '/dashboard/servers/create'))}" class="rc-btn rc-btn-primary"><i class="fas fa-plus"></i> Create Server</a>
    </div>`;
  }

  const verifyUrl = appUrl(cfg, `/v/${encodeURIComponent(selectedServer.name)}`);
  const botInvite = botHealth?.clientId
    ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(botHealth.clientId)}&permissions=268435457&scope=bot%20applications.commands`
    : cfg.discordInvite;
  const effPerms = perms || selectedServer._teamPerms || { can_pull: true, can_ban: true, can_manage_settings: true, can_view_pii: true };

  let healthBanner = '';
  if (botHealth?.healthy) {
    healthBanner = `<div class="rc-health-ok">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="width:8px;height:8px;border-radius:2px;background:var(--accent-emerald);display:inline-block;"></span>
          <span><strong>Bot Connected:</strong> <code>${esc(botHealth.botUsername || 'Configured Bot')}</code> active in <strong>${esc(botHealth.guildName || selectedServer.guildid)}</strong>.</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <a href="${esc(verifyUrl)}" target="_blank" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-external-link-alt"></i> Open Verify Page</a>
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(verifyUrl)})'><i class="fas fa-copy"></i> Copy URL</button>
        </div>
      </div>`;
  } else if (botHealth?.status === 'invalid') {
    healthBanner = `<div class="rc-health-danger">
        <div class="rc-health-title"><i class="fas fa-exclamation-triangle"></i> ${esc(botHealth.headline)}</div>
        <div class="rc-health-body">
          <p style="margin:0 0 12px;">${esc(botHealth.detail)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <a href="${esc(appPath(cfg, '/dashboard/bots/add'))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-robot"></i> Connect New Bot</a>
            <a href="${esc(appPath(cfg, `/dashboard/members/${selectedServer.id}`))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-sync-alt"></i> Re-check Token</a>
          </div>
        </div>
      </div>`;
  } else if (botHealth?.status === 'not_in_guild') {
    healthBanner = `<div class="rc-info-box">
        <i class="fas fa-info-circle"></i>
        <div style="flex:1;">
          <strong style="color:var(--text-primary);">${esc(botHealth.headline)}</strong><br>
          ${esc(botHealth.detail)}
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">
            ${botInvite ? `<a href="${esc(botInvite)}" target="_blank" rel="noopener" class="rc-btn rc-btn-primary rc-btn-sm"><i class="fab fa-discord"></i> Add Bot to Server</a>` : ''}
            <a href="${esc(appPath(cfg, `/dashboard/members/${selectedServer.id}`))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-sync-alt"></i> Refresh</a>
          </div>
        </div>
      </div>`;
  } else {
    healthBanner = `<div class="rc-info-box">
        <i class="fas fa-robot"></i>
        <div style="flex:1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <span>Assign or create a Discord bot when ready to verify &amp; pull members.</span>
          <a href="${esc(appPath(cfg, '/dashboard/bots/add'))}" class="rc-btn rc-btn-primary rc-btn-sm"><i class="fas fa-plus"></i> Setup Bot</a>
        </div>
      </div>`;
  }

  return `
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
      ${effPerms.can_pull ? `<button type="button" class="rc-btn rc-btn-primary" onclick='RevCord.openPullModal(${selectedServer.id}, ${JSON.stringify(selectedServer.name)}, ${JSON.stringify(selectedServer.guildid || '')})'><i class="fas fa-cloud-download-alt"></i> Pull members</button>` : ''}
      <div class="rc-dropdown">
        <button type="button" class="rc-btn rc-btn-ghost" data-dropdown-toggle>
          <span>${esc(selectedServer.name)}</span>
          <i class="fas fa-chevron-down" style="font-size:11px;color:var(--text-muted);"></i>
        </button>
        <div class="rc-dropdown-menu">
          ${servers.filter((s) => !s.deleted_at).map((s) => `<a class="rc-dropdown-item" href="${esc(appPath(cfg, `/dashboard/members/${s.id}`))}">${esc(s.name)}</a>`).join('')}
        </div>
      </div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      ${effPerms.can_manage_settings ? `<a href="${esc(appPath(cfg, `/dashboard/servers/${selectedServer.id}/settings`))}" class="rc-btn rc-btn-ghost"><i class="fas fa-cog"></i> Server Settings</a>` : ''}
      ${effPerms.can_manage_settings ? `<button type="button" id="rcCheckDeauthBtn" class="rc-btn rc-btn-ghost" onclick="rcRunLiveDeauthCheck(${selectedServer.id})"><i class="fas fa-heartbeat" style="color:var(--mint);"></i> Check Deauth Live</button>` : ''}
      ${effPerms.can_manage_settings ? `<form method="post" style="display:inline;" onsubmit="return confirm('Delete all deauthorized members from this server?');">${csrfField(sess)}<button type="submit" name="delete_unauthorized" value="1" class="rc-btn rc-btn-danger-outline"><i class="fas fa-trash-alt"></i> Delete Unauthorized</button></form>` : ''}
      <script>
        async function rcRunLiveDeauthCheck(serverId) {
          var btn = document.getElementById('rcCheckDeauthBtn');
          if (!btn || btn.disabled) return;
          btn.disabled = true;
          btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Checking...';
          try {
            var res = await fetch('/api/ui/check-deauth', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ server_id: serverId })
            });
            var d = await res.json();
            if (d.ok) {
              RevCord.toast('success', 'Checked ' + d.checked + ': ' + d.valid + ' valid, ' + d.newlyDeauth + ' newly deauthorized');
              setTimeout(function () { window.location.reload(); }, 900);
            } else {
              RevCord.toast('error', d.error || 'Live check failed');
              btn.disabled = false;
              btn.innerHTML = '<i class="fas fa-heartbeat" style="color:var(--mint);"></i> Check Deauth Live';
            }
          } catch (e) {
            RevCord.toast('error', 'Network error');
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-heartbeat" style="color:var(--mint);"></i> Check Deauth Live';
          }
        }
      </script>
      ${effPerms.can_manage_settings ? `<button type="button" class="rc-btn rc-btn-ghost" data-modal-open="rcTransferModal"><i class="fas fa-upload"></i> Transfer members</button>` : ''}
      <button type="button" class="rc-btn rc-btn-ghost" onclick="RevCord.exportTableCsv('rcMembersTable','${esc(selectedServer.name)}-members.csv')"><i class="fas fa-download"></i> CSV</button>
    </div>
  </div>

  <!-- 3 Summary Cards -->
  <div class="rc-stat-row">
    <a href="${esc(appPath(cfg, `/dashboard/members/${selectedServer.id}`))}" class="rc-metric-card" style="color:inherit;">
      <div class="rc-metric-top"><span>Pullable</span><span class="rc-metric-ico"><i class="fas fa-user-plus"></i></span></div>
      <div class="rc-metric-num">${stats.pullable}</div>
    </a>
    <a href="${esc(appPath(cfg, `/dashboard/members/${selectedServer.id}?status=deauthorized`))}" class="rc-metric-card" style="color:inherit;">
      <div class="rc-metric-top"><span>Deauthorized</span><span class="rc-metric-ico"><i class="fas fa-user-minus"></i></span></div>
      <div class="rc-metric-num">${stats.deauthorized}</div>
      <div class="rc-metric-foot">Click to filter unauthorized</div>
    </a>
    <a href="${esc(appPath(cfg, `/dashboard/members/${selectedServer.id}`))}" class="rc-metric-card" style="color:inherit;">
      <div class="rc-metric-top"><span>Total</span><span class="rc-metric-ico"><i class="far fa-user"></i></span></div>
      <div class="rc-metric-num">${stats.total}</div>
    </a>
  </div>

  ${healthBanner}

  <form method="get" class="rc-search-bar-row">
    ${filterStatus ? `<input type="hidden" name="status" value="${esc(filterStatus)}">` : ''}
    <input class="rc-input" type="search" name="q" value="${esc(query || '')}" placeholder="Enter Discord ID, username, IP address, or email">
    <button type="submit" class="rc-btn rc-btn-primary"><i class="fas fa-search"></i> Search</button>
    ${query || filterStatus ? `<a href="${esc(appPath(cfg, `/dashboard/members/${selectedServer.id}`))}" class="rc-btn rc-btn-ghost">Reset</a>` : ''}
  </form>
  <div style="font-size:13px;color:var(--text-muted);margin-bottom:16px;">Search for a member with Discord ID/Username/IP/Email.</div>

  <div class="rc-table-wrap rc-card" style="padding:0;">
    <table id="rcMembersTable" class="rc-table">
      <thead>
        <tr>
          <th>DISCORD ID</th>
          <th>USERNAME</th>
          <th>VERIFIED</th>
          <th>IP ADDRESS</th>
          <th>EMAIL</th>
          <th style="text-align:right;">ACTIONS</th>
        </tr>
      </thead>
      <tbody>
        ${
          members.length === 0
            ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:38px 14px;">No members match your filter yet. Share verify link: <a href="${esc(verifyUrl)}" target="_blank">${esc(verifyUrl)}</a></td></tr>`
            : members
                .map(
                  (m) => `<tr>
                    <td class="rc-mono" style="font-size:13.5px;">${esc(m.userid)}</td>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px;">
                        <span>${esc(m.discord_username || 'Discord User')}</span>
                        ${m.authorized ? '' : '<span class="rc-badge rc-badge-danger">Deauthorized</span>'}
                      </div>
                    </td>
                    <td style="color:var(--text-secondary);">${esc((m.verified_at || '').slice(0, 10))}</td>
                    <td>
                      ${
                        effPerms.can_view_pii
                          ? `<div style="display:flex;flex-direction:column;gap:2px;">
                              <span class="rc-copy-inline"><span id="ip-${m.id}">${esc(m.ip || 'N/A')}</span><button type="button" onclick='RevCord.copyText(${JSON.stringify(m.ip || '')})' title="Copy IP"><i class="far fa-copy"></i></button></span>
                              <span style="font-size:11px;color:var(--text-muted);">${esc(m.country || 'Unknown')} &middot; ${esc(m.user_agent || 'Browser')}</span>
                            </div>`
                          : `<span style="color:var(--text-muted);font-size:13px;">Only for Team owner</span>`
                      }
                    </td>
                    <td style="color:var(--text-secondary);">
                      ${
                        effPerms.can_view_pii
                          ? `<div style="display:flex;flex-direction:column;gap:2px;">
                              <span>${esc(m.email || 'Not collected')}</span>
                              ${m.nitro_type && m.nitro_type !== 'None' ? `<span style="font-size:11px;color:var(--mint);">${esc(m.nitro_type)}</span>` : ''}
                            </div>`
                          : 'Only for Team owner'
                      }
                    </td>
                    <td style="text-align:right;">
                      <button type="button" class="rc-icon-btn" onclick='showMemberDetail(${JSON.stringify({ id: m.userid, username: m.discord_username || 'Discord User', ip: effPerms.can_view_pii ? (m.ip || 'N/A') : 'Restricted', email: effPerms.can_view_pii ? (m.email || 'Not collected') : 'Restricted', country: m.country || 'Unknown', browser: m.user_agent || 'Unknown', nitro: m.nitro_type || 'None', verified: m.verified_at, authorized: Boolean(m.authorized) })})' title="Inspect member"><i class="far fa-eye"></i></button>
                      <div class="rc-dropdown">
                        <button type="button" class="rc-icon-btn" data-dropdown-toggle title="More"><i class="fas fa-ellipsis-h"></i></button>
                        <div class="rc-dropdown-menu">
                          <form method="post">
                            ${csrfField(sess)}
                            ${effPerms.can_pull ? `<button type="submit" name="pull_single" value="${esc(m.userid)}" class="rc-dropdown-item"><i class="fas fa-user-plus"></i> Pull Member</button>` : ''}
                            ${effPerms.can_ban ? `<button type="submit" name="banuser" value="${esc(m.userid)}" class="rc-dropdown-item" style="color:#f87171;"><i class="fas fa-ban"></i> Blacklist ID &amp; IP</button>` : ''}
                            ${effPerms.can_manage_settings ? `<button type="submit" name="deleteuser" value="${esc(m.userid)}" class="rc-dropdown-item"><i class="fas fa-trash"></i> Remove</button>` : ''}
                          </form>
                        </div>
                      </div>
                    </td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table>
  </div>

  <div id="rcTransferModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Transfer Stored Members</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">
      ${csrfField(sess)}
      <p style="color:var(--text-secondary);font-size:14px;margin-top:0;">Copy verified member records from <strong>${esc(selectedServer.name)}</strong> to another server profile you own.</p>
      <div class="rc-form-group">
        <label class="rc-label">Target Server</label>
        <select name="target_server_id" class="rc-select" required>
          ${otherServers.length === 0 ? '<option value="">No other servers available</option>' : otherServers.map((s) => `<option value="${s.id}">${esc(s.name)} (${esc(s.guildid || 'No Guild ID')})</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button>
        <button type="submit" name="transfer_members" value="1" class="rc-btn rc-btn-primary" ${otherServers.length === 0 ? 'disabled' : ''}>Transfer</button>
      </div>
    </form>
  </div></div>

  <div id="rcMemberDetailModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Member Details</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <div id="rcMemberDetailBody" style="font-size:14.5px;line-height:1.9;"></div>
  </div></div>
  <script>
    function showMemberDetail(m) {
      var body = document.getElementById('rcMemberDetailBody');
      body.innerHTML =
        '<div><strong>Discord ID:</strong> <code>' + m.id + '</code></div>' +
        '<div><strong>Username:</strong> ' + m.username + '</div>' +
        '<div><strong>Email:</strong> ' + (m.email || 'Not collected') + '</div>' +
        '<div><strong>IP Address:</strong> <code>' + m.ip + '</code></div>' +
        '<div><strong>Location:</strong> ' + m.country + '</div>' +
        '<div><strong>Browser / Device:</strong> ' + (m.browser || 'Unknown') + '</div>' +
        '<div><strong>Discord Nitro:</strong> ' + (m.nitro || 'None') + '</div>' +
        '<div><strong>Verified At:</strong> ' + (m.verified || 'Unknown') + '</div>' +
        '<div><strong>Token Status:</strong> ' + (m.authorized ? '<span class="rc-badge rc-badge-success">Pullable</span>' : '<span class="rc-badge rc-badge-danger">Deauthorized</span>') + '</div>';
      RevCord.openModal('rcMemberDetailModal');
    }
  </script>`;
}

export function renderServersView(cfg, sess, { servers, bots, showDeleted, selectedCategory }) {
  const activeServers = servers.filter((s) => !s.deleted_at);
  const deletedServers = servers.filter((s) => s.deleted_at);
  const categories = [...new Set(activeServers.map((s) => s.category).filter(Boolean))];
  const visible = showDeleted
    ? deletedServers
    : selectedCategory
      ? activeServers.filter((s) => s.category === selectedCategory)
      : activeServers;

  return `
  <div class="rc-servers-toolbar">
    <div style="display:flex;gap:10px;flex-wrap:wrap;">
      <a href="${esc(appPath(cfg, '/dashboard/servers/create'))}" class="rc-btn rc-btn-primary"><i class="fas fa-plus"></i> Create server</a>
      <button type="button" class="rc-btn rc-btn-ghost" data-modal-open="rcCategoryModal"><i class="far fa-folder"></i> Create a folder</button>
    </div>
    <div style="display:flex;gap:8px;align-items:center;">
      ${categories.map((c) => `<a href="${esc(appPath(cfg, `/dashboard/servers?category=${encodeURIComponent(c)}`))}" class="rc-btn ${selectedCategory === c ? 'rc-btn-primary' : 'rc-btn-ghost'} rc-btn-sm">${esc(c)}</a>`).join('')}
      ${selectedCategory ? `<a href="${esc(appPath(cfg, '/dashboard/servers'))}" class="rc-btn rc-btn-ghost rc-btn-sm">All</a>` : ''}
      <a href="${esc(appPath(cfg, showDeleted ? '/dashboard/servers' : '/dashboard/servers?deleted=1'))}" class="rc-btn ${showDeleted ? 'rc-btn-primary' : 'rc-btn-danger-outline'} rc-btn-sm"><i class="far fa-trash-alt"></i> ${showDeleted ? 'Active' : `DELETED (${deletedServers.length})`}</a>
    </div>
  </div>

  ${
    !showDeleted
      ? `<div class="rc-category-drop" data-modal-open="rcCategoryModal">
          <i class="fas fa-plus-circle" style="display:block;font-size:18px;margin-bottom:4px;"></i>
          Add server category
        </div>`
      : ''
  }

  ${
    visible.length === 0
      ? `<div class="rc-card" style="text-align:center;padding:42px 20px;color:var(--text-muted);">
          ${showDeleted ? 'No deleted servers.' : 'No servers yet. Click "Create server" above to launch the setup wizard.'}
        </div>`
      : visible
          .map((s) => {
            const vUrl = appUrl(cfg, `/v/${encodeURIComponent(s.name)}`);
            const pic = s.pic && s.pic.startsWith('/') ? appPath(cfg, s.pic) : (s.pic || appPath(cfg, '/assets/default-avatar.svg'));
            return `<div class="rc-server-card">
              <div class="rc-server-card-left">
                <img class="rc-server-icon" src="${esc(pic)}" alt="" onerror="this.src='${esc(appPath(cfg, '/assets/default-avatar.svg'))}'">
                <div>
                  <div class="rc-server-name">
                    <span>${esc(s.name)}</span>
                    ${s.category ? `<span class="rc-badge rc-badge-neutral">${esc(s.category)}</span>` : ''}
                    ${s.vpncheck ? `<span class="rc-badge rc-badge-blue">Anti-VPN</span>` : ''}
                  </div>
                  <div class="rc-server-gid">${esc(s.guildid || 'Guild ID not set')}</div>
                  <a href="${esc(vUrl)}" target="_blank" class="rc-server-link"><i class="fas fa-external-link-alt" style="font-size:11px;"></i> ${esc(vUrl.replace(/^https?:\/\//, ''))}</a>
                </div>
              </div>
              <div class="rc-server-actions">
                ${
                  showDeleted
                    ? `<form method="post" style="display:inline;">${csrfField(sess)}<button type="submit" name="restore_server" value="${s.id}" class="rc-btn rc-btn-emerald rc-btn-sm">Restore</button></form>`
                    : `<a href="${esc(appPath(cfg, `/dashboard/servers/${s.id}/settings`))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-cog"></i> Settings</a>
                       <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='openCloneServer(${s.id}, ${JSON.stringify(s.name)})'><i class="far fa-clone"></i> Clone</button>
                       <a href="${esc(appPath(cfg, `/dashboard/members/${s.id}`))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-users"></i> Members</a>
                       <button type="button" class="rc-btn rc-btn-primary rc-btn-sm" onclick='RevCord.openPullModal(${s.id}, ${JSON.stringify(s.name)}, ${JSON.stringify(s.guildid || '')})'><i class="fas fa-cloud-download-alt"></i> Pull Members</button>
                       <form method="post" style="display:inline;" onsubmit="return confirm('Move ${esc(s.name)} to deleted servers?');">
                         ${csrfField(sess)}
                         <button type="submit" name="delete_server_id" value="${s.id}" class="rc-btn rc-btn-danger rc-btn-icon" title="Delete server"><i class="far fa-trash-alt"></i></button>
                       </form>`
                }
              </div>
            </div>`;
          })
          .join('')
  }

  <div id="rcEditServerModal" class="rc-modal-backdrop"><div class="rc-modal" style="max-width:580px;">
    <div class="rc-modal-head"><h3>Server Settings</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">
      ${csrfField(sess)}
      <input type="hidden" id="srvId" name="server_id">
      <div class="rc-form-grid">
        <div class="rc-form-group"><label class="rc-label">Slug Name</label><input id="srvName" class="rc-input" name="name" pattern="[A-Za-z0-9_-]{2,32}" required></div>
        <div class="rc-form-group"><label class="rc-label">Folder / Category</label><input id="srvCat" class="rc-input" name="category" placeholder="e.g. Main"></div>
        <div class="rc-form-group"><label class="rc-label">Guild ID</label><input id="srvGuild" class="rc-input" name="serv" pattern="[0-9]{17,20}" required></div>
        <div class="rc-form-group"><label class="rc-label">Verified Role ID</label><input id="srvRole" class="rc-input" name="rol" pattern="[0-9]{17,20}"></div>
        <div class="rc-form-group"><label class="rc-label">Server Icon URL</label><input id="srvPic" class="rc-input" name="ico"></div>
        <div class="rc-form-group"><label class="rc-label">Discord Embed Emoji</label><input id="srvEmoji" class="rc-input" name="custom_emoji" placeholder="🛡️ or <:emoji:id>"></div>
        <div class="rc-form-group"><label class="rc-label">Post-Verify Redirect URL</label><input id="srvRedir" class="rc-input" name="redirect" type="url" placeholder="https://discord.gg/..."></div>
        <div class="rc-form-group"><label class="rc-label">Webhook URL</label><input id="srvWh" class="rc-input" name="wh" type="url" placeholder="https://discord.com/api/webhooks/..."></div>
        <div class="rc-form-group"><label class="rc-label">Anti-VPN Check</label><select id="srvVpn" name="vpncheck" class="rc-select"><option value="0">Disabled</option><option value="1">Enabled (proxycheck.io)</option></select></div>
        <div class="rc-form-group"><label class="rc-label">Assigned Bot</label><select id="srvBot" name="bot_id" class="rc-select"><option value="">Default (.env / First Valid Bot)</option>${bots.map((b) => `<option value="${b.id}">${esc(b.name)} (${esc(b.status)})</option>`).join('')}</select></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="updatesettings" value="1" class="rc-btn rc-btn-primary">Save Settings</button></div>
    </form>
  </div></div>

  <div id="rcCloneModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Clone Server Configuration</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">
      ${csrfField(sess)}
      <input type="hidden" id="cloneSrcId" name="source_id">
      <div class="rc-form-group"><label class="rc-label">New Server Slug Name</label><input id="cloneNewName" class="rc-input" name="new_name" pattern="[A-Za-z0-9_-]{2,32}" required></div>
      <div class="rc-form-group"><label class="rc-label">Assign Bot</label><select name="bot_id" class="rc-select"><option value="">Keep current / Default</option>${bots.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="clone_server" value="1" class="rc-btn rc-btn-primary">Clone Server</button></div>
    </form>
  </div></div>

  <div id="rcCategoryModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Assign Server Category / Folder</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">
      ${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">Server</label><select name="server_id" class="rc-select" required>${activeServers.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></div>
      <div class="rc-form-group"><label class="rc-label">Folder / Category Name</label><input class="rc-input" name="category" placeholder="e.g. Gaming, Studios" required></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="set_category" value="1" class="rc-btn rc-btn-primary">Save Folder</button></div>
    </form>
  </div></div>

  <script>
    function openServerSettings(s) {
      document.getElementById('srvId').value = s.id;
      document.getElementById('srvName').value = s.name || '';
      document.getElementById('srvCat').value = s.category || '';
      document.getElementById('srvGuild').value = s.guildid || '';
      document.getElementById('srvRole').value = s.roleid || '';
      document.getElementById('srvPic').value = s.pic || '/assets/default-avatar.svg';
      document.getElementById('srvEmoji').value = s.custom_emoji || '🛡️';
      document.getElementById('srvRedir').value = s.redirecturl || '';
      document.getElementById('srvWh').value = s.webhook || '';
      document.getElementById('srvVpn').value = String(s.vpncheck ? 1 : 0);
      document.getElementById('srvBot').value = s.bot_id ? String(s.bot_id) : '';
      RevCord.openModal('rcEditServerModal');
    }
    function openCloneServer(id, name) {
      document.getElementById('cloneSrcId').value = id;
      document.getElementById('cloneNewName').value = name + '-copy';
      RevCord.openModal('rcCloneModal');
    }
  </script>`;
}

export function renderBotsView(cfg, sess, { bots, envBot }) {
  return `
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
    <p class="rc-card-sub" style="margin:0;">First create or connect a Discord Bot, then assign it when creating your server.</p>
    <a href="${esc(appPath(cfg, '/dashboard/bots/add'))}" class="rc-btn rc-btn-primary"><i class="fas fa-plus"></i> Add Bot</a>
  </div>

  ${
    envBot?.configured
      ? `<div class="rc-server-card">
          <div class="rc-server-card-left">
            <img class="rc-server-icon" src="${esc(envBot.avatarUrl || appPath(cfg, '/assets/revcord-logo.svg'))}" alt="">
            <div>
              <div class="rc-server-name"><span>${esc(envBot.username || 'Default .env Bot')}</span><span class="rc-badge ${envBot.valid ? 'rc-badge-success' : 'rc-badge-danger'}">${envBot.valid ? 'Connected (.env)' : 'Invalid (.env)'}</span></div>
              <div class="rc-server-gid">Client ID: ${esc(envBot.clientId || 'Not set')}</div>
              ${envBot.error ? `<div style="font-size:13px;color:#f87171;">${esc(envBot.error)}</div>` : ''}
            </div>
          </div>
          <div class="rc-server-actions">
            ${envBot.inviteUrl ? `<a href="${esc(envBot.inviteUrl)}" target="_blank" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fab fa-discord"></i> Invite Bot</a>` : ''}
          </div>
        </div>`
      : ''
  }

  ${
    bots.length === 0
      ? `<div class="rc-card" style="text-align:center;padding:44px 20px;">
          <i class="fas fa-robot" style="font-size:30px;color:var(--text-muted);margin-bottom:14px;"></i>
          <h3 style="margin:0 0 6px;font-size:17px;">No Discord Bots Connected Yet</h3>
          <p class="rc-card-sub" style="margin:0 0 20px;">Use our guided 3-step setup to connect your bot token, client secret, and ${esc(cfg.appName)} redirect URL.</p>
          <a href="${esc(appPath(cfg, '/dashboard/bots/add'))}" class="rc-btn rc-btn-primary"><i class="fas fa-plus"></i> Create Your First Bot</a>
        </div>`
      : bots
          .map((b) => {
            const invite = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(b.client_id)}&permissions=268435457&scope=bot%20applications.commands`;
            return `<div class="rc-server-card">
              <div class="rc-server-card-left">
                <img class="rc-server-icon" src="${esc(b.bot_avatar || appPath(cfg, '/assets/revcord-logo.svg'))}" alt="">
                <div>
                  <div class="rc-server-name">
                    <span>${esc(b.name)}</span>
                    ${b.bot_username ? `<span style="color:var(--text-muted);font-weight:400;">(${esc(b.bot_username)})</span>` : ''}
                    <span class="rc-badge ${b.status === 'valid' ? 'rc-badge-success' : b.status === 'invalid' || b.status === 'mismatch' ? 'rc-badge-danger' : 'rc-badge-neutral'}">${esc(b.status)}</span>
                  </div>
                  <div class="rc-server-gid">Client ID: ${esc(b.client_id)}</div>
                  ${b.last_error ? `<div style="font-size:13px;color:#f87171;">${esc(b.last_error)}</div>` : ''}
                </div>
              </div>
              <div class="rc-server-actions">
                <a href="${esc(appPath(cfg, `/dashboard/servers/create?bot_id=${b.id}`))}" class="rc-btn rc-btn-primary rc-btn-sm"><i class="fas fa-plus"></i> Create Server</a>
                <a href="${esc(invite)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fab fa-discord"></i> Invite Bot</a>
                <a href="${esc(appPath(cfg, `/dashboard/bots/${b.id}/leave`))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-sign-out-alt"></i> Leave Server(s)</a>
                <form method="post" style="display:inline;">
                  ${csrfField(sess)}
                  <button type="submit" name="test_bot" value="${b.id}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-plug"></i> Test API</button>
                  <button type="submit" name="delete_bot" value="${b.id}" class="rc-btn rc-btn-danger rc-btn-icon" onclick="return confirm('Delete this bot?');" title="Delete bot"><i class="far fa-trash-alt"></i></button>
                </form>
              </div>
            </div>`;
          })
          .join('')
  }`;
}

export function renderSettingsView(cfg, sess, user, { apiKeys, showEnableQr, showDisable2fa, newRawKey, emailStatus, oauthStatus }) {
  const maskedEmail = (() => {
    const [u, dom] = String(user.email || '').split('@');
    if (!dom) return user.email;
    return u.slice(0, 2) + '••••@' + dom;
  })();
  const es = emailStatus || { configured: false, activeProvider: 'none', preferred: 'auto', smtpHost: '', smtpPort: 587, smtpSecure: false, smtpUser: '', fromEmail: '', fromName: cfg.appName };
  const os = oauthStatus || {
    discord: { enabled: false, clientId: '', hasSecret: false, redirectUri: cfg.redirectUri },
    google: { enabled: false, clientId: '', hasSecret: false, redirectUri: `${cfg.appUrl}/auth/google/callback` },
    apple: { enabled: false, clientId: '', teamId: '', keyId: '', hasPrivateKey: false, redirectUri: `${cfg.appUrl}/auth/apple/callback` },
  };

  return `
  <p class="rc-card-sub" style="margin:0 0 16px;">Manage your account security, API keys, email delivery, and notification preferences.</p>

  <div style="margin-bottom:18px;">
    <button type="button" class="rc-btn rc-btn-primary" data-modal-open="rcCreateKeyModal"><i class="fas fa-key"></i> Create API Key</button>
  </div>

  ${
    newRawKey
      ? `<div class="rc-alert rc-alert-success">
          <i class="fas fa-key"></i>
          <div style="flex:1;">
            <strong>New API Key Created (copy now &mdash; shown once):</strong><br>
            <code style="word-break:break-all;">${esc(newRawKey)}</code>
          </div>
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(newRawKey)})'>Copy</button>
        </div>`
      : ''
  }

  <div class="rc-card">
    <h2 class="rc-card-title">Account Details</h2>
    <p class="rc-card-sub" style="margin-bottom:14px;">Quick account identifiers for support and integrations.</p>
    <div class="rc-terminal">
      <div class="rc-terminal-bar">
        <span class="rc-dot rc-dot-red"></span>
        <span class="rc-dot rc-dot-yellow"></span>
        <span class="rc-dot rc-dot-green"></span>
        <span style="margin-left:6px;">Terminal</span>
      </div>
      <div class="rc-terminal-body">
        <div><span class="rc-term-prompt">account:~$</span> ${esc(user.username)} (#${user.id}) <span class="rc-term-pill">Safe to share</span></div>
        <div>
          <span class="rc-term-prompt">email:~$</span>
          <span id="rcMaskedEmail" data-real="${esc(user.email)}" data-masked="${esc(maskedEmail)}">${esc(maskedEmail)}</span>
          <button type="button" class="rc-term-pill" style="border:none;cursor:pointer;" onclick="var el=document.getElementById('rcMaskedEmail');var show=el.textContent===el.dataset.masked;el.textContent=show?el.dataset.real:el.dataset.masked;"><i class="far fa-eye"></i> Toggle</button>
        </div>
      </div>
    </div>
  </div>

  <div class="rc-card">
    <div class="rc-action-stack">
      <button type="button" class="rc-action-row" data-modal-open="rcChangePwModal">Change Password</button>
      <button type="button" class="rc-action-row" data-modal-open="rcChangeEmailModal">Change Email</button>
      <button type="button" class="rc-action-row" data-modal-open="rcChangeUnModal">Change Username</button>
      <form method="post" style="margin:0;">
        ${csrfField(sess)}
        ${
          user.twofactor === 0
            ? `<button type="submit" name="method_2factor" value="1" class="rc-action-row"><i class="fas fa-lock" style="color:var(--text-muted);"></i> Enable Two-Factor Authentication (2FA)</button>`
            : `<button type="submit" name="method_2factor_disable" value="1" class="rc-action-row"><i class="fas fa-unlock" style="color:#34d399;"></i> Disable Two-Factor Authentication (2FA Active)</button>`
        }
      </form>
      <button type="button" class="rc-action-row" data-modal-open="rcRecoveryModal"><i class="fas fa-key" style="color:var(--text-muted);"></i> Recovery Key</button>
      <button type="button" class="rc-action-row danger" data-modal-open="rcDeleteAccModal">Delete Account</button>
    </div>
  </div>

  <div class="rc-card">
    <div class="rc-card-head">
      <div>
        <h2 class="rc-card-title">Connected Sign-In Methods</h2>
        <p class="rc-card-sub">Link Google, Apple, Discord, or use your ${esc(cfg.appName)} account credentials interchangeably.</p>
      </div>
    </div>
    <div class="rc-provider-grid">
      <div class="rc-subcard" style="margin:0;display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <div style="font-weight:600;">${esc(cfg.appName)} Account</div>
          <div style="font-size:12.5px;color:var(--text-muted);">${esc(maskedEmail)}</div>
        </div>
        <span class="rc-badge rc-badge-success">Active</span>
      </div>
      ${[
        { key: 'google', name: 'Google', linked: Boolean(user.google_id), icon: 'fab fa-google', linkHref: appPath(cfg, '/auth/google-login?link=1') },
        { key: 'apple', name: 'Apple', linked: Boolean(user.apple_id), icon: 'fab fa-apple', linkHref: appPath(cfg, '/auth/apple-login?link=1') },
        { key: 'discord', name: 'Discord', linked: Boolean(user.discord_id), icon: 'fab fa-discord', linkHref: appPath(cfg, '/auth/discord-login?link=1') },
      ]
        .map(
          (pr) => `<div class="rc-subcard" style="margin:0;display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i class="${pr.icon}" style="font-size:16px;color:var(--text-secondary);"></i>
              <div>
                <div style="font-weight:600;">${pr.name}</div>
                <div style="font-size:12px;color:var(--text-muted);">${pr.linked ? 'Connected' : 'Not connected'}</div>
              </div>
            </div>
            ${
              pr.linked
                ? `<form method="post" style="margin:0;">${csrfField(sess)}<button type="submit" name="unlink_provider" value="${pr.key}" class="rc-btn rc-btn-ghost rc-btn-sm">Disconnect</button></form>`
                : `<a href="${esc(pr.linkHref)}" class="rc-btn rc-btn-ghost rc-btn-sm">Connect</a>`
            }
          </div>`
        )
        .join('')}
    </div>
  </div>

  ${
    isAdminUser(user)
      ? `<div class="rc-card">
          <div class="rc-card-head">
            <div>
              <h2 class="rc-card-title">Login Providers (Google, Apple, Discord)</h2>
              <p class="rc-card-sub">Configure OAuth2 credentials so users can sign in or register using Google, Apple, or Discord (stored securely alongside env vars).</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <span class="rc-badge ${os.google.enabled ? 'rc-badge-success' : 'rc-badge-neutral'}">Google: ${os.google.enabled ? 'Ready' : 'Unset'}</span>
              <span class="rc-badge ${os.apple.enabled ? 'rc-badge-success' : 'rc-badge-neutral'}">Apple: ${os.apple.enabled ? 'Ready' : 'Unset'}</span>
              <span class="rc-badge ${os.discord.enabled ? 'rc-badge-success' : 'rc-badge-neutral'}">Discord: ${os.discord.enabled ? 'Ready' : 'Unset'}</span>
            </div>
          </div>
          <form method="post">
            ${csrfField(sess)}
            <div class="rc-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <strong><i class="fab fa-google" style="margin-right:6px;"></i>Google OAuth 2.0</strong>
                <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(os.google.redirectUri)})'>Copy Redirect URI</button>
              </div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Authorized redirect URI: <code>${esc(os.google.redirectUri)}</code></div>
              <div class="rc-form-grid">
                <div class="rc-form-group" style="margin-bottom:0;"><label class="rc-label">Google Client ID</label><input class="rc-input" name="google_client_id" value="${esc(os.google.clientId || '')}" placeholder="xxxx.apps.googleusercontent.com"></div>
                <div class="rc-form-group" style="margin-bottom:0;"><label class="rc-label">Google Client Secret</label><input class="rc-input rc-mono" type="password" name="google_client_secret" placeholder="${os.google.hasSecret ? '•••••••••••• (leave blank to keep)' : 'GOCSPX-...'}"></div>
              </div>
            </div>

            <div class="rc-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <strong><i class="fab fa-apple" style="margin-right:6px;"></i>Sign in with Apple</strong>
                <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(os.apple.redirectUri)})'>Copy Return URL</button>
              </div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Return URL: <code>${esc(os.apple.redirectUri)}</code></div>
              <div class="rc-form-grid">
                <div class="rc-form-group"><label class="rc-label">Services ID (Client ID)</label><input class="rc-input" name="apple_client_id" value="${esc(os.apple.clientId || '')}" placeholder="com.revcord.auth"></div>
                <div class="rc-form-group"><label class="rc-label">Team ID</label><input class="rc-input" name="apple_team_id" value="${esc(os.apple.teamId || '')}" placeholder="ABCDE12345"></div>
                <div class="rc-form-group"><label class="rc-label">Key ID</label><input class="rc-input" name="apple_key_id" value="${esc(os.apple.keyId || '')}" placeholder="XYZ1234567"></div>
                <div class="rc-form-group"><label class="rc-label">Private Key (.p8 PEM)</label><textarea class="rc-textarea rc-mono" style="min-height:44px;height:68px;" name="apple_private_key" placeholder="${os.apple.hasPrivateKey ? '-----BEGIN PRIVATE KEY----- (saved, paste to replace)' : '-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----'}"></textarea></div>
              </div>
            </div>

            <div class="rc-subcard" style="margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <strong><i class="fab fa-discord" style="margin-right:6px;"></i>Discord Login OAuth2</strong>
                <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(os.discord.redirectUri)})'>Copy Redirect URI</button>
              </div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:10px;">Redirect URI: <code>${esc(os.discord.redirectUri)}</code></div>
              <div class="rc-form-grid">
                <div class="rc-form-group" style="margin-bottom:0;"><label class="rc-label">Discord Client ID</label><input class="rc-input" name="discord_client_id" value="${esc(os.discord.clientId || '')}" placeholder="18-20 digit Application ID"></div>
                <div class="rc-form-group" style="margin-bottom:0;"><label class="rc-label">Discord Client Secret</label><input class="rc-input rc-mono" type="password" name="discord_client_secret" placeholder="${os.discord.hasSecret ? '•••••••••••• (leave blank to keep)' : 'Discord OAuth2 secret'}"></div>
              </div>
            </div>

            <button type="submit" name="save_oauth_settings" value="1" class="rc-btn rc-btn-primary">Save Login Providers</button>
          </form>
        </div>`
      : ''
  }

  <div class="rc-card">
    <div class="rc-card-head">
      <div>
        <h2 class="rc-card-title">Email Delivery</h2>
        <p class="rc-card-sub">Configure SMTP (Gmail App Password, Brevo, Outlook), Resend, or Mailjet for password resets and alerts.</p>
      </div>
      <span class="rc-badge ${es.configured ? 'rc-badge-success' : 'rc-badge-neutral'}">
        ${es.configured ? `${es.activeProvider.toUpperCase()} Connected` : 'Not Configured'}
      </span>
    </div>

    ${
      isAdminUser(user)
        ? `<div class="rc-info-box" style="margin-bottom:16px;">
            <i class="fas fa-info-circle"></i>
            <div>
              <strong>Gmail SMTP Tip:</strong> Host <code>smtp.gmail.com</code>, Port <code>465</code> (SSL ON) or <code>587</code> (SSL OFF), Username = your Gmail address, Password = 16-character Google App Password.
            </div>
          </div>
          <form method="post">
            ${csrfField(sess)}
            <div class="rc-form-grid">
              <div class="rc-form-group">
                <label class="rc-label">Provider</label>
                <select name="email_provider" class="rc-select">
                  <option value="auto" ${es.preferred === 'auto' ? 'selected' : ''}>Auto (SMTP / Resend / Mailjet)</option>
                  <option value="smtp" ${es.preferred === 'smtp' ? 'selected' : ''}>SMTP</option>
                  <option value="resend" ${es.preferred === 'resend' ? 'selected' : ''}>Resend API</option>
                  <option value="mailjet" ${es.preferred === 'mailjet' ? 'selected' : ''}>Mailjet API</option>
                </select>
              </div>
              <div class="rc-form-group"><label class="rc-label">From Name</label><input class="rc-input" name="mail_from_name" value="${esc(es.fromName || cfg.appName)}" placeholder="RevCord"></div>
              <div class="rc-form-group"><label class="rc-label">SMTP Host</label><input class="rc-input" name="smtp_host" value="${esc(es.smtpHost || '')}" placeholder="smtp.gmail.com"></div>
              <div class="rc-form-group"><label class="rc-label">SMTP Port</label><input class="rc-input" type="number" name="smtp_port" value="${esc(es.smtpPort || 587)}" placeholder="465 or 587"></div>
              <div class="rc-form-group"><label class="rc-label">SMTP Username</label><input class="rc-input" name="smtp_user" value="${esc(es.smtpUser || '')}" placeholder="you@gmail.com"></div>
              <div class="rc-form-group"><label class="rc-label">SMTP Password / App Password</label><input class="rc-input rc-mono" type="password" name="smtp_pass" placeholder="${es.hasSmtpPass ? '•••••••••••• (leave blank to keep)' : 'Enter SMTP password'}"></div>
              <div class="rc-form-group"><label class="rc-label">From Email</label><input class="rc-input" type="email" name="mail_from_email" value="${esc(es.fromEmail || '')}" placeholder="noreply@yourdomain.com"></div>
              <div class="rc-form-group"><label class="rc-label">Resend API Key <span style="color:var(--text-muted);font-weight:400;">(optional)</span></label><input class="rc-input rc-mono" type="password" name="resend_api_key" placeholder="${es.hasResendKey ? '•••••••••••• (saved)' : 're_xxxxxxxxx'}"></div>
            </div>
            <label class="rc-switch-row" style="margin-top:4px;">
              <span class="rc-switch"><input type="checkbox" name="smtp_secure" value="1" ${es.smtpSecure ? 'checked' : ''}><span class="rc-switch-slider"></span></span>
              <span>Use SSL/TLS (enable for Port 465)</span>
            </label>
            <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
              <button type="submit" name="save_email_settings" value="1" class="rc-btn rc-btn-primary">Save Email Config</button>
              <button type="submit" name="send_test_email" value="1" class="rc-btn rc-btn-ghost"><i class="fas fa-paper-plane"></i> Send Test Email</button>
            </div>
          </form>`
        : `<form method="post" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
            ${csrfField(sess)}
            <span style="color:var(--text-secondary);font-size:14px;">Send a test email to <strong>${esc(user.email)}</strong>.</span>
            <button type="submit" name="send_test_email" value="1" class="rc-btn rc-btn-primary rc-btn-sm"><i class="fas fa-paper-plane"></i> Send Test Email</button>
          </form>`
    }
  </div>

  ${
    showEnableQr
      ? `<div class="rc-card">
          <h2 class="rc-card-title" style="margin-bottom:12px;">Complete 2FA Setup</h2>
          <div style="display:flex;flex-wrap:wrap;gap:22px;align-items:center;">
            <img src="${esc(showEnableQr.qr)}" alt="2FA QR" style="width:175px;height:175px;border-radius:6px;background:#fff;padding:6px;" onerror="this.style.display='none'">
            <div style="flex:1;min-width:240px;">
              <p class="rc-card-sub" style="margin-bottom:10px;">Scan QR in Google Authenticator / Authy or copy secret key:</p>
              <div style="display:flex;gap:8px;align-items:center;margin-bottom:14px;">
                <code style="background:var(--bg-canvas);padding:7px 11px;border-radius:6px;border:1px solid var(--border-subtle);">${esc(showEnableQr.secret)}</code>
                <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(showEnableQr.secret)})'>Copy</button>
              </div>
              <form method="post" style="display:flex;gap:10px;">
                ${csrfField(sess)}
                <input class="rc-input" style="max-width:200px;" name="scan_code" maxlength="6" placeholder="6-digit code" required>
                <button type="submit" name="submit_code" value="1" class="rc-btn rc-btn-primary">Activate 2FA</button>
              </form>
            </div>
          </div>
        </div>`
      : ''
  }

  ${
    showDisable2fa
      ? `<div class="rc-card">
          <h2 class="rc-card-title" style="margin-bottom:12px;">Confirm Disable 2FA</h2>
          <form method="post" style="display:flex;gap:10px;">
            ${csrfField(sess)}
            <input class="rc-input" style="max-width:220px;" name="scan_code" maxlength="6" placeholder="Current 6-digit code" required>
            <button type="submit" name="submit_code_disable" value="1" class="rc-btn rc-btn-danger">Disable 2FA</button>
          </form>
        </div>`
      : ''
  }

  <div class="rc-card">
    <h2 class="rc-card-title">Notification Preferences</h2>
    <p class="rc-card-sub" style="margin-bottom:14px;">Control which events trigger audit webhooks and alerts.</p>
    <form method="post">
      ${csrfField(sess)}
      <div class="rc-pref-grid">
        <label class="rc-pref-item"><input type="checkbox" name="notify_account" value="1" ${user.notify_account ? 'checked' : ''}><div><div style="font-weight:600;font-size:14px;">Account Changes</div><div style="font-size:12.5px;color:var(--text-muted);">Password, email, and login alerts.</div></div></label>
        <label class="rc-pref-item"><input type="checkbox" name="notify_verify" value="1" ${user.notify_verify ? 'checked' : ''}><div><div style="font-weight:600;font-size:14px;">Verify Logs</div><div style="font-size:12.5px;color:var(--text-muted);">Member verification &amp; opt-out webhooks.</div></div></label>
        <label class="rc-pref-item"><input type="checkbox" name="notify_security" value="1" ${user.notify_security ? 'checked' : ''}><div><div style="font-weight:600;font-size:14px;">Security Alerts</div><div style="font-size:12.5px;color:var(--text-muted);">VPN blocks and blacklist triggers.</div></div></label>
      </div>
      <div style="margin-top:14px;"><button type="submit" name="save_prefs" value="1" class="rc-btn rc-btn-primary rc-btn-sm">Save Preferences</button></div>
    </form>
  </div>

  <div id="rcCreateKeyModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Create API Key</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">Key Label</label><input class="rc-input" name="key_name" placeholder="e.g. Automation Script" required></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="create_api_key" value="1" class="rc-btn rc-btn-primary">Generate Key</button></div>
    </form>
  </div></div>

  <div id="rcChangePwModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Change Password</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">New Password</label><input class="rc-input" type="password" name="pw" minlength="6" required></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="change_pw" value="1" class="rc-btn rc-btn-primary">Update Password</button></div>
    </form>
  </div></div>

  <div id="rcChangeEmailModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Change Email</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">New Email</label><input class="rc-input" type="email" name="email" value="${esc(user.email)}" required></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="change_email" value="1" class="rc-btn rc-btn-primary">Update Email</button></div>
    </form>
  </div></div>

  <div id="rcChangeUnModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Change Username</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">New Username</label><input class="rc-input" name="username" pattern="[A-Za-z0-9_-]{3,32}" value="${esc(user.username)}" required><div class="rc-help">Updates your verification URLs (/verify/username/server).</div></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="change_un" value="1" class="rc-btn rc-btn-primary">Update Username</button></div>
    </form>
  </div></div>

  <div id="rcRecoveryModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Account Recovery Key</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <p class="rc-card-sub" style="margin-bottom:12px;">Generate or view your emergency recovery key.</p>
    <div style="margin-bottom:14px;"><code>${esc(user.recovery_key || 'No recovery key generated yet')}</code></div>
    <form method="post">${csrfField(sess)}<button type="submit" name="regen_recovery" value="1" class="rc-btn rc-btn-primary">Generate New Recovery Key</button></form>
  </div></div>

  <div id="rcDeleteAccModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3 style="color:#f87171;">Delete Account</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <p class="rc-card-sub" style="margin-bottom:14px;">This permanently deletes your account, servers, members, and API keys.</p>
    <form method="post">${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">Type your username (<strong>${esc(user.username)}</strong>) to confirm</label><input class="rc-input" name="confirm_username" required></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="delete_account" value="1" class="rc-btn rc-btn-danger">Delete Permanently</button></div>
    </form>
  </div></div>`;
}

export function renderBackupsView(cfg, sess, { servers, history, snapshots = [], autoBackup = { enabled: false, interval: 'daily', lastBackupAt: null } }) {
  return `
  <div class="rc-card">
    <div class="rc-card-head">
      <div><h2 class="rc-card-title">Backup &amp; Snapshot Vault</h2><p class="rc-card-sub">Save persistent database snapshots or download JSON backups of your servers, members, and blacklists.</p></div>
      <form method="post" style="display:flex;gap:8px;flex-wrap:wrap;">
        ${csrfField(sess)}
        <button type="submit" name="save_snapshot" value="1" class="rc-btn rc-btn-ghost"><i class="fas fa-camera"></i> Save DB Snapshot</button>
        <button type="submit" name="download_json" value="1" class="rc-btn rc-btn-primary"><i class="fas fa-download"></i> Download JSON</button>
      </form>
    </div>

    <form method="post" class="rc-subcard" style="margin-top:12px;margin-bottom:14px;">
      ${csrfField(sess)}
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;">
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
          <label class="rc-switch-row" style="margin:0;">
            <span class="rc-switch"><input type="checkbox" name="auto_backup_enabled" value="1" ${autoBackup.enabled ? 'checked' : ''}><span class="rc-switch-slider"></span></span>
            <span><strong>Auto Backups Schedule</strong>${autoBackup.lastBackupAt ? ` <small style="color:var(--text-muted);">(Last: ${esc(autoBackup.lastBackupAt)})</small>` : ''}</span>
          </label>
          <select name="auto_backup_interval" class="rc-select" style="width:140px;height:36px;">
            <option value="hourly" ${autoBackup.interval === 'hourly' ? 'selected' : ''}>Every hour</option>
            <option value="daily" ${autoBackup.interval === 'daily' ? 'selected' : ''}>Every 24h</option>
            <option value="weekly" ${autoBackup.interval === 'weekly' ? 'selected' : ''}>Weekly</option>
          </select>
        </div>
        <button type="submit" name="save_auto_backup" value="1" class="rc-btn rc-btn-ghost rc-btn-sm">Save Schedule</button>
      </div>
    </form>

    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;">
      ${servers.map((s) => `<a href="${esc(appPath(cfg, `/dashboard/members/${s.id}`))}" class="rc-btn rc-btn-ghost rc-btn-sm">${esc(s.name)} (${s.member_count || 0} members)</a>`).join('')}
    </div>
  </div>

  <div class="rc-card">
    <h2 class="rc-card-title" style="margin-bottom:12px;">Saved Database Snapshots (${snapshots.length})</h2>
    <div class="rc-table-wrap"><table class="rc-table">
      <thead><tr><th>Label</th><th>Servers</th><th>Members</th><th>Created</th><th style="text-align:right;">Actions</th></tr></thead>
      <tbody>
        ${
          snapshots.length === 0
            ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No saved DB snapshots yet. Click Save DB Snapshot above to create one.</td></tr>'
            : snapshots
                .map(
                  (sp) => `<tr>
                    <td><strong>${esc(sp.label)}</strong></td>
                    <td>${sp.server_count}</td>
                    <td>${sp.member_count}</td>
                    <td style="color:var(--text-secondary);">${esc(sp.created_at)}</td>
                    <td style="text-align:right;">
                      <form method="post" style="display:inline-flex;gap:6px;">
                        ${csrfField(sess)}
                        <button type="submit" name="download_snapshot" value="${sp.id}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-download"></i> Download</button>
                        <button type="submit" name="restore_snapshot" value="${sp.id}" class="rc-btn rc-btn-emerald rc-btn-sm" onclick="return confirm('Restore missing member & blacklist records from this snapshot?');"><i class="fas fa-undo"></i> Restore</button>
                      </form>
                    </td>
                  </tr>`
                )
                .join('')
        }
      </tbody>
    </table></div>
  </div>

  <div class="rc-card">
    <h2 class="rc-card-title" style="margin-bottom:12px;">Backup &amp; Recovery History</h2>
    <div class="rc-table-wrap"><table class="rc-table">
      <thead><tr><th>Event</th><th>Summary</th><th>Timestamp</th></tr></thead>
      <tbody>
        ${history.length === 0 ? '<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:24px;">No backup or pull activity recorded yet.</td></tr>' : history.map((h) => `<tr><td><span class="rc-badge ${h.event_type === 'pull' ? 'rc-badge-blue' : 'rc-badge-success'}">${esc(h.event_type)}</span></td><td>${esc(h.summary)}</td><td style="color:var(--text-secondary);">${esc(h.created_at)}</td></tr>`).join('')}
      </tbody>
    </table></div>
  </div>`;
}

export function renderLogsView(cfg, { logs, errors, eventFilter }) {
  return `
  <div class="rc-card">
    <div class="rc-card-head">
      <div><h2 class="rc-card-title">Activity &amp; Security Logs</h2><p class="rc-card-sub">Live audit trail across verifications, emails, VPN blocks, pulls, and auth.</p></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${['', 'verify', 'pull', 'email', 'vpn_blocked', 'blacklist_blocked', 'backup', 'auth'].map((ev) => `<a href="${esc(appPath(cfg, ev ? `/dashboard/logs?event=${ev}` : '/dashboard/logs'))}" class="rc-btn ${eventFilter === ev ? 'rc-btn-primary' : 'rc-btn-ghost'} rc-btn-sm">${ev || 'All'}</a>`).join('')}
      </div>
    </div>
    <div class="rc-table-wrap"><table class="rc-table">
      <thead><tr><th>Event</th><th>Details</th><th>Guild ID</th><th>Time</th></tr></thead>
      <tbody>
        ${logs.length === 0 ? '<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px;">No activity logs yet.</td></tr>' : logs.map((l) => `<tr><td><span class="rc-badge ${l.event_type.includes('block') || l.event_type.includes('fail') ? 'rc-badge-danger' : l.event_type === 'pull' || l.event_type === 'email' ? 'rc-badge-blue' : 'rc-badge-neutral'}">${esc(l.event_type)}</span></td><td>${esc(l.summary)}</td><td class="rc-mono">${esc(l.guildid || '—')}</td><td style="color:var(--text-secondary);">${esc(l.created_at)}</td></tr>`).join('')}
      </tbody>
    </table></div>
  </div>

  ${
    errors.length > 0
      ? `<div class="rc-card"><h2 class="rc-card-title" style="margin-bottom:12px;">System Errors</h2><div class="rc-table-wrap"><table class="rc-table">
          <thead><tr><th>Source</th><th>Reason</th><th>Time</th></tr></thead>
          <tbody>${errors.map((e) => `<tr><td>${esc(e.Name)}</td><td style="color:#fca5a5;">${esc(e.Reason)}</td><td style="color:var(--text-muted);">${esc(e.ErrorTime)}</td></tr>`).join('')}</tbody>
        </table></div></div>`
      : ''
  }`;
}

export function renderBlacklistView(cfg, sess, { servers, entries }) {
  return `
  <div class="rc-card">
    <div class="rc-card-head">
      <div><h2 class="rc-card-title">Blacklisted Users, IPs &amp; Locations (${entries.length})</h2><p class="rc-card-sub">Blocked Discord IDs, IP addresses, and countries are automatically rejected during Discord verification.</p></div>
      <button type="button" class="rc-btn rc-btn-primary" data-modal-open="rcAddBlacklistModal" ${servers.length === 0 ? 'disabled' : ''}><i class="fas fa-plus"></i> Add Blacklist Rule</button>
    </div>
    <div class="rc-table-wrap"><table class="rc-table">
      <thead><tr><th>Server</th><th>User ID</th><th>IP Address</th><th>Location / Country</th><th>Reason</th><th style="text-align:right;">Action</th></tr></thead>
      <tbody>
        ${
          entries.length === 0
            ? '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:26px;">No blacklist rules configured.</td></tr>'
            : entries
                .map(
                  (e) => `<tr><td>${esc(e.server_name || e.server)}</td><td class="rc-mono">${esc(e.user)}</td><td>${esc(e.ip)}</td><td>${esc(e.country || '—')}</td><td style="color:var(--text-secondary);">${esc(e.reason || '—')}</td>
                    <td style="text-align:right;"><form method="post" style="display:inline;">${csrfField(sess)}<button type="submit" name="deleteblack" value="${e.id}" class="rc-btn rc-btn-danger-outline rc-btn-sm">Remove</button></form></td></tr>`
                )
                .join('')
        }
      </tbody>
    </table></div>
  </div>

  <div id="rcAddBlacklistModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Add Blacklist Rule</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">Server</label><select name="guildid" class="rc-select" required>${servers.filter((s) => s.guildid).map((s) => `<option value="${esc(s.guildid)}">${esc(s.name)} (${esc(s.guildid)})</option>`).join('')}</select></div>
      <div class="rc-form-group"><label class="rc-label">Discord User ID</label><input class="rc-input" name="black_user" placeholder="0 or Discord ID"></div>
      <div class="rc-form-group"><label class="rc-label">IP Address</label><input class="rc-input" name="black_ip" placeholder="203.0.113.5"></div>
      <div class="rc-form-group"><label class="rc-label">Location / Country <span style="color:var(--text-muted);font-weight:400;">(optional)</span></label><input class="rc-input" name="black_country" placeholder="e.g. United States, India"></div>
      <div class="rc-form-group"><label class="rc-label">Reason</label><input class="rc-input" name="black_reason" placeholder="Raider / Alt / Region block"></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="addblack" value="1" class="rc-btn rc-btn-danger">Add Rule</button></div>
    </form>
  </div></div>`;
}

export function renderDevelopersView(cfg, sess, { apiKeys, newRawKey }) {
  return `
  ${
    newRawKey
      ? `<div class="rc-alert rc-alert-success"><i class="fas fa-key"></i><div style="flex:1;"><strong>API Key Created (copy now):</strong> <code>${esc(newRawKey)}</code></div><button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(newRawKey)})'>Copy</button></div>`
      : ''
  }

  <div class="rc-card">
    <div class="rc-card-head">
      <div><h2 class="rc-card-title">API Keys</h2><p class="rc-card-sub">Authenticate requests with <code>Authorization: Bearer rc_live_...</code></p></div>
      <button type="button" class="rc-btn rc-btn-primary" data-modal-open="rcDevKeyModal"><i class="fas fa-plus"></i> Create API Key</button>
    </div>
    <div class="rc-table-wrap"><table class="rc-table">
      <thead><tr><th>Label</th><th>Prefix</th><th>Last Used</th><th>Created</th><th style="text-align:right;">Revoke</th></tr></thead>
      <tbody>
        ${apiKeys.length === 0 ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No API keys created yet.</td></tr>' : apiKeys.map((k) => `<tr><td>${esc(k.name)}</td><td class="rc-mono">${esc(k.key_prefix)}...</td><td style="color:var(--text-secondary);">${esc(k.last_used_at || 'Never')}</td><td style="color:var(--text-secondary);">${esc(k.created_at)}</td><td style="text-align:right;"><form method="post" style="display:inline;">${csrfField(sess)}<button type="submit" name="revoke_key" value="${k.id}" class="rc-btn rc-btn-danger-outline rc-btn-sm">Revoke</button></form></td></tr>`).join('')}
      </tbody>
    </table></div>
  </div>

  <div class="rc-card">
    <h2 class="rc-card-title" style="margin-bottom:12px;">REST API Endpoints</h2>
    <div class="rc-terminal">
      <div class="rc-terminal-bar"><span class="rc-dot rc-dot-red"></span><span class="rc-dot rc-dot-yellow"></span><span class="rc-dot rc-dot-green"></span><span style="margin-left:6px;">API v1 Reference</span></div>
      <div class="rc-terminal-body">
        <div><span class="rc-term-prompt">GET</span>  ${esc(cfg.appUrl)}/api/v1/servers</div>
        <div><span class="rc-term-prompt">GET</span>  ${esc(cfg.appUrl)}/api/v1/members?server_id=&lt;id&gt;</div>
        <div><span class="rc-term-prompt">POST</span> ${esc(cfg.appUrl)}/api/v1/servers/&lt;id&gt;/pull</div>
        <div><span class="rc-term-prompt">GET</span>  ${esc(cfg.appUrl)}/api/v1/blacklist</div>
        <div><span class="rc-term-prompt">POST</span> ${esc(cfg.appUrl)}/api/v1/blacklist</div>
      </div>
    </div>
  </div>

  <div id="rcDevKeyModal" class="rc-modal-backdrop"><div class="rc-modal">
    <div class="rc-modal-head"><h3>Create API Key</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">${csrfField(sess)}
      <div class="rc-form-group"><label class="rc-label">Key Label</label><input class="rc-input" name="key_name" placeholder="e.g. Discord Sync Bot" required></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;"><button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button><button type="submit" name="create_api_key" value="1" class="rc-btn rc-btn-primary">Generate</button></div>
    </form>
  </div></div>`;
}


export function renderPullJobPageView(cfg, job, serverName = '') {
  const pct = job.total > 0 ? Math.min(100, Math.round((job.processed / job.total) * 100)) : (job.done ? 100 : 0);
  let initialLogs = [];
  try {
    initialLogs = JSON.parse(job.log_json || '[]');
  } catch {
    initialLogs = [];
  }

  return `
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px;">
    <div>
      <a href="${esc(appPath(cfg, job.server_id ? `/dashboard/members/${job.server_id}` : '/dashboard/members'))}" class="rc-btn rc-btn-ghost rc-btn-sm">&larr; Back to Members</a>
    </div>
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <span id="pjStatusPill" class="rc-badge ${job.done ? (job.ok ? 'rc-badge-blue' : 'rc-badge-danger') : 'rc-badge-neutral'}">
        ${job.done ? (job.aborted ? 'Stopped' : job.ok ? 'Completed' : 'Finished with errors') : 'Pulling Live...'}
      </span>
      <button type="button" id="pjStopBtn" class="rc-btn rc-btn-danger-outline rc-btn-sm" style="${job.done ? 'display:none;' : ''}" onclick="pjStopPull()">
        <i class="fas fa-stop"></i> Stop Pull
      </button>
    </div>
  </div>

  <!-- 4 Live Stat Cards (authorized members only — deauth excluded) -->
  <div class="rc-ob-stats" style="margin-bottom:16px;">
    <div class="rc-ob-stat-card" style="min-height:106px;">
      <div class="rc-ob-stat-head"><span class="rc-ob-stat-label">Added</span><span class="rc-ob-stat-chip"><i class="fas fa-user-check"></i></span></div>
      <div id="pjAdded" class="rc-ob-stat-val" style="color:var(--mint);margin-top:10px;">${Number(job.restored || 0)}</div>
    </div>
    <div class="rc-ob-stat-card" style="min-height:106px;">
      <div class="rc-ob-stat-head"><span class="rc-ob-stat-label">Already In (Skip)</span><span class="rc-ob-stat-chip"><i class="fas fa-forward"></i></span></div>
      <div id="pjSkip" class="rc-ob-stat-val" style="color:#fcd34d;margin-top:10px;">${Number(job.skipped || 0)}</div>
    </div>
    <div class="rc-ob-stat-card" style="min-height:106px;">
      <div class="rc-ob-stat-head"><span class="rc-ob-stat-label">Max 100 Servers</span><span class="rc-ob-stat-chip"><i class="fas fa-layer-group"></i></span></div>
      <div id="pjMax" class="rc-ob-stat-val" style="color:#fb923c;margin-top:10px;">${Number(job.max_guilds || 0)}</div>
    </div>
    <div class="rc-ob-stat-card" style="min-height:106px;">
      <div class="rc-ob-stat-head"><span class="rc-ob-stat-label">Failed</span><span class="rc-ob-stat-chip"><i class="fas fa-exclamation-triangle"></i></span></div>
      <div id="pjFail" class="rc-ob-stat-val" style="color:#f87171;margin-top:10px;">${Number(job.failed || 0)}</div>
    </div>
  </div>

  <!-- Progress Bar -->
  <div class="rc-card" style="margin-bottom:16px;">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;font-size:13.5px;">
      <span><strong>${esc(serverName || `Server #${job.server_id}`)}</strong> &middot; <span class="rc-mono" style="color:var(--text-muted);font-size:12px;">Job ${esc(job.id)}</span></span>
      <strong id="pjPctText" style="color:var(--mint);">${Number(job.processed || 0)} / ${Number(job.total || 0)} (${pct}%)</strong>
    </div>
    <div class="rc-progress-track" style="height:10px;border-radius:999px;">
      <div id="pjBar" class="rc-progress-bar ${job.done ? '' : 'rc-shimmer-bar'}" style="width:${pct}%;border-radius:999px;"></div>
    </div>
  </div>

  <!-- Full-Page Live Terminal Console -->
  <div class="rc-card" style="padding:0;overflow:hidden;">
    <div style="padding:13px 18px;border-bottom:1px solid var(--border-subtle);background:#060807;display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;">
        <span style="width:8px;height:8px;border-radius:999px;background:var(--mint);display:inline-block;"></span>
        <span>Live Pull Console</span>
      </div>
      <span style="font-size:11.5px;color:var(--text-muted);">Authorized members only (deauthorized skipped automatically)</span>
    </div>
    <div id="pjConsole" style="height:420px;overflow-y:auto;padding:16px 18px;background:#020403;font-family:'JetBrains Mono',monospace;font-size:12.5px;line-height:1.65;color:#a7b2ac;">
      ${
        initialLogs.length === 0
          ? `<div style="color:#5c6861;">&gt; Connected to live pull stream. Waiting for member events...</div>`
          : initialLogs
              .map((l) => {
                const col = l.t === 'added' ? '#86efac' : l.t === 'skip' ? '#fcd34d' : l.t === 'max' ? '#fb923c' : '#f87171';
                const tag = l.t === 'added' ? 'ADDED' : l.t === 'skip' ? 'SKIP' : l.t === 'max' ? 'MAX 100' : l.t === 'deauth' ? 'DEAUTH' : 'FAIL';
                return `<div><span style="color:${col};font-weight:700;">[${tag}]</span> <span style="color:#f1f5f2;">${esc(l.u)}</span> <span style="color:#5c6861;">(${esc(l.id)})</span> &mdash; ${esc(l.msg)}</div>`;
              })
              .join('')
      }
    </div>
  </div>

  <script>
    (function(){
      var jobId = ${JSON.stringify(job.id)};
      var isDone = ${job.done ? 'true' : 'false'};
      var timer = null;
      function escHtml(s){ return String(s||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
      function renderLogs(logs){
        var con = document.getElementById('pjConsole');
        if (!con || !Array.isArray(logs) || !logs.length) return;
        con.innerHTML = logs.map(function(l){
          var col = l.t==='added'?'#86efac':l.t==='skip'?'#fcd34d':l.t==='max'?'#fb923c':'#f87171';
          var tag = l.t==='added'?'ADDED':l.t==='skip'?'SKIP':l.t==='max'?'MAX 100':l.t==='deauth'?'DEAUTH':'FAIL';
          return '<div><span style="color:'+col+';font-weight:700;">['+tag+']</span> <span style="color:#f1f5f2;">'+escHtml(l.u)+'</span> <span style="color:#5c6861;">('+escHtml(l.id)+')</span> &mdash; '+escHtml(l.msg)+'</div>';
        }).join('');
        con.scrollTop = con.scrollHeight;
      }
      async function poll(){
        try {
          var res = await fetch('/api/ui/pull-status?job_id='+encodeURIComponent(jobId)+'&_t='+Date.now(), { cache:'no-store' });
          var d = await res.json();
          if (!d || (!d.job_id && d.error)) return;
          document.getElementById('pjAdded').textContent = d.restored || 0;
          document.getElementById('pjSkip').textContent = d.skipped || 0;
          document.getElementById('pjMax').textContent = d.max_guilds || 0;
          document.getElementById('pjFail').textContent = d.failed || 0;
          var pct = d.total > 0 ? Math.min(100, Math.round((d.processed / d.total) * 100)) : (d.done ? 100 : 0);
          document.getElementById('pjPctText').textContent = (d.processed || 0) + ' / ' + (d.total || 0) + ' (' + pct + '%)';
          var bar = document.getElementById('pjBar');
          if (bar) {
            bar.style.width = pct + '%';
            if (d.done) bar.classList.remove('rc-shimmer-bar');
          }
          renderLogs(d.logs || []);
          if (d.done) {
            if (timer) { clearInterval(timer); timer = null; }
            var stopBtn = document.getElementById('pjStopBtn');
            if (stopBtn) stopBtn.style.display = 'none';
            var pill = document.getElementById('pjStatusPill');
            if (pill) {
              pill.textContent = d.aborted ? 'Stopped' : d.ok ? 'Completed' : 'Finished with errors';
              pill.className = 'rc-badge ' + (d.ok ? 'rc-badge-blue' : 'rc-badge-danger');
            }
          }
        } catch (e) {}
      }
      window.pjStopPull = async function(){
        await fetch('/api/ui/pull-cancel', {
          method:'POST',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ job_id: jobId })
        });
        RevCord.toast('success', 'Stop signal sent');
      };
      if (!isDone) {
        poll();
        timer = setInterval(poll, 900);
      }
    })();
  </script>`;
}
