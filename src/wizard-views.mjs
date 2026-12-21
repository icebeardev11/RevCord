import { esc, csrfField } from './security.mjs';
import { appPath, appUrl } from './views.mjs';

export function renderCreateBotWizard(cfg, sess, { step, draft, errMsg }) {
  const s = Number(step) || 1;
  const inviteClientId = draft?.client_id || '';
  const botInvite = inviteClientId
    ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(inviteClientId)}&permissions=268435457&scope=bot%20applications.commands`
    : '';

  return `
  <div class="rc-wizard-card rc-wizard-card-wide">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:22px;">
      <div>
        <h2 style="margin:0 0 4px;font-size:21px;font-weight:700;">Create Your Bot</h2>
        <p class="rc-card-sub" style="margin:0;">Follow the steps below to set up your Discord bot with ${esc(cfg.appName)}</p>
      </div>
      <a href="${esc(appPath(cfg, '/dashboard/bots'))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-arrow-left"></i> All Bots</a>
    </div>

    <div class="rc-stepper" style="margin-bottom:26px;">
      <div class="rc-step ${s === 1 ? 'active' : s > 1 ? 'done' : ''}">
        <div class="rc-step-circle">${s > 1 ? '<i class="fas fa-check"></i>' : '1'}</div>
        <div class="rc-step-label">Bot Token</div>
      </div>
      <div class="rc-step-line ${s > 1 ? 'done' : ''}"></div>
      <div class="rc-step ${s === 2 ? 'active' : s > 2 ? 'done' : ''}">
        <div class="rc-step-circle">${s > 2 ? '<i class="fas fa-check"></i>' : '2'}</div>
        <div class="rc-step-label">Client Secret</div>
      </div>
      <div class="rc-step-line ${s > 2 ? 'done' : ''}"></div>
      <div class="rc-step ${s === 3 ? 'active' : ''}">
        <div class="rc-step-circle">3</div>
        <div class="rc-step-label">Redirect URI</div>
      </div>
    </div>

    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}

    ${
      s === 1
        ? `<div>
            <h3 style="margin:0 0 10px;font-size:16.5px;">Bot Setup Instructions</h3>
            <ol style="margin:0 0 14px;padding-left:20px;color:var(--text-secondary);font-size:14.5px;line-height:1.85;">
              <li>Go to the <a href="https://discord.com/developers/applications" target="_blank" rel="noopener">Discord Developer Portal</a> and click <strong>New Application</strong>.</li>
              <li>Open <strong>Bot</strong> settings, enable <strong>Public Bot</strong> if needed, and click <strong>Reset Token</strong>. Paste the Token below and click <strong>Proceed</strong>.</li>
            </ol>

            <div class="rc-guide-grid">
              <div class="rc-guide-shot">
                <div style="font-weight:600;color:var(--text-primary);margin-bottom:8px;"><span class="rc-guide-step-badge">1</span>Developer Portal &rarr; Bot</div>
                <div>Open your Application's left sidebar and select <strong>Bot</strong>.</div>
                <div class="rc-guide-highlight"><i class="fas fa-robot"></i> Bot</div>
              </div>
              <div class="rc-guide-shot">
                <div style="font-weight:600;color:var(--text-primary);margin-bottom:8px;"><span class="rc-guide-step-badge">2</span>Token &rarr; Reset Token</div>
                <div>Click <strong>Reset Token</strong> and copy the newly generated token.</div>
                <div class="rc-guide-highlight">Reset Token</div>
              </div>
            </div>

            <form method="post">
              ${csrfField(sess)}
              <input type="hidden" name="wizard_step" value="1">
              <div class="rc-form-group">
                <label class="rc-label">Bot token</label>
                <input class="rc-input rc-mono" type="password" name="bot_token" placeholder="Enter your Discord bot token (example: MTE3MDE1Mzg0MDgw...)" required>
                <div class="rc-help">We validate your token against Discord API v10 and automatically fetch your Application / Client ID and bot username.</div>
              </div>
              <div style="display:flex;justify-content:flex-end;gap:10px;">
                <a href="${esc(appPath(cfg, '/dashboard/bots'))}" class="rc-btn rc-btn-ghost">Back</a>
                <button type="submit" class="rc-btn rc-btn-primary">Proceed <i class="fas fa-chevron-right"></i></button>
              </div>
            </form>
          </div>`
        : s === 2
          ? `<div>
              <div class="rc-info-box">
                <i class="fas fa-robot"></i>
                <div>
                  <strong style="color:var(--text-primary);">Detected Bot: ${esc(draft.bot_username || 'Discord Bot')}</strong><br>
                  Application / Client ID: <code>${esc(draft.client_id)}</code>
                </div>
              </div>

              <h3 style="margin:0 0 10px;font-size:16.5px;">Client Secret Setup</h3>
              <ol style="margin:0 0 14px;padding-left:20px;color:var(--text-secondary);font-size:14.5px;line-height:1.85;">
                <li>Go to <a href="https://discord.com/developers/applications/${esc(draft.client_id)}/oauth2/general" target="_blank" rel="noopener">OAuth2 settings (click here)</a> in Discord Developer Portal.</li>
                <li>Click <strong>Reset Secret</strong>. Paste the Client Secret below and click <strong>Proceed</strong>.</li>
              </ol>

              <div class="rc-guide-grid">
                <div class="rc-guide-shot">
                  <div style="font-weight:600;color:var(--text-primary);margin-bottom:8px;"><span class="rc-guide-step-badge">1</span>Settings &rarr; OAuth2</div>
                  <div>Select <strong>OAuth2</strong> from the left navigation menu.</div>
                  <div class="rc-guide-highlight"><i class="fas fa-wrench"></i> OAuth2</div>
                </div>
                <div class="rc-guide-shot">
                  <div style="font-weight:600;color:var(--text-primary);margin-bottom:8px;"><span class="rc-guide-step-badge">2</span>Client Secret &rarr; Reset Secret</div>
                  <div>Click <strong>Reset Secret</strong> and copy the generated secret.</div>
                  <div class="rc-guide-highlight">Reset Secret</div>
                </div>
              </div>

              <form method="post">
                ${csrfField(sess)}
                <input type="hidden" name="wizard_step" value="2">
                <div class="rc-form-group">
                  <label class="rc-label">Client secret</label>
                  <input class="rc-input rc-mono" type="password" name="client_secret" placeholder="Enter your Discord bot client secret" required>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;">
                  <a href="${esc(appPath(cfg, '/dashboard/bots/add?step=1'))}" class="rc-btn rc-btn-ghost">Back</a>
                  <button type="submit" class="rc-btn rc-btn-primary">Proceed <i class="fas fa-chevron-right"></i></button>
                </div>
              </form>
            </div>`
          : `<div>
              <h3 style="margin:0 0 10px;font-size:16.5px;">Add ${esc(cfg.appName)} Redirect URL</h3>
              <p style="color:var(--text-secondary);font-size:14.5px;margin:0 0 14px;">
                Copy this Redirect URL and add it under <strong>OAuth2 &rarr; Redirects</strong> in your Discord Developer Portal so Discord sends OAuth verifications through ${esc(cfg.appName)}.
              </p>

              <div class="rc-form-group">
                <label class="rc-label">Your ${esc(cfg.appName)} Redirect / Auth URL</label>
                <div style="display:flex;gap:10px;">
                  <input class="rc-input rc-mono" type="text" value="${esc(cfg.redirectUri)}" readonly>
                  <button type="button" class="rc-btn rc-btn-ghost" onclick='RevCord.copyText(${JSON.stringify(cfg.redirectUri)})'><i class="fas fa-copy"></i> Copy URL</button>
                </div>
              </div>

              <div class="rc-info-box">
                <i class="fas fa-external-link-alt"></i>
                <div>
                  1. Open <a href="https://discord.com/developers/applications/${esc(draft.client_id)}/oauth2/general" target="_blank" rel="noopener">OAuth2 Redirects</a><br>
                  2. Click <strong>Add Redirect</strong> &rarr; paste <code>${esc(cfg.redirectUri)}</code> &rarr; click <strong>Save Changes</strong><br>
                  ${botInvite ? `3. Optional: <a href="${esc(botInvite)}" target="_blank" rel="noopener">Add Bot to your Discord Server now</a>` : ''}
                </div>
              </div>

              <form method="post">
                ${csrfField(sess)}
                <input type="hidden" name="wizard_step" value="3">
                <div class="rc-form-group">
                  <label class="rc-label">Bot Name (Optional)</label>
                  <input class="rc-input" type="text" name="bot_name" value="${esc(draft.appName || draft.bot_username || 'AuthBot')}" required>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;">
                  <a href="${esc(appPath(cfg, '/dashboard/bots/add?step=2'))}" class="rc-btn rc-btn-ghost">Back</a>
                  <button type="submit" class="rc-btn rc-btn-primary">Finish &amp; Activate Bot <i class="fas fa-check"></i></button>
                </div>
              </form>
            </div>`
    }
  </div>`;
}

export function renderCreateServerWizard(cfg, sess, { step, bots, draft, guilds, roles, createdServer, errMsg }) {
  const s = Number(step) || 1;
  const selectedBot = bots.find((b) => String(b.id) === String(draft?.bot_id || '')) || bots[0] || null;
  const botInviteUrl = selectedBot
    ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(selectedBot.client_id)}&permissions=268435457&scope=bot%20applications.commands`
    : '';

  return `
  <div class="rc-stepper">
    <div class="rc-step ${s === 1 ? 'active' : s > 1 ? 'done' : ''}">
      <div class="rc-step-circle">${s > 1 ? '<i class="fas fa-check"></i>' : '1'}</div>
      <div class="rc-step-label">Select Bot</div>
    </div>
    <div class="rc-step-line ${s > 1 ? 'done' : ''}"></div>
    <div class="rc-step ${s === 2 ? 'active' : s > 2 ? 'done' : ''}">
      <div class="rc-step-circle">${s > 2 ? '<i class="fas fa-check"></i>' : '2'}</div>
      <div class="rc-step-label">Choose Server</div>
    </div>
    <div class="rc-step-line ${s > 2 ? 'done' : ''}"></div>
    <div class="rc-step ${s === 3 ? 'active' : s > 3 ? 'done' : ''}">
      <div class="rc-step-circle">${s > 3 ? '<i class="fas fa-check"></i>' : '3'}</div>
      <div class="rc-step-label">Pick a URL</div>
    </div>
    <div class="rc-step-line ${s > 3 ? 'done' : ''}"></div>
    <div class="rc-step ${s === 4 ? 'active' : ''}">
      <div class="rc-step-circle">4</div>
      <div class="rc-step-label">Complete</div>
    </div>
  </div>

  ${errMsg ? `<div class="rc-wizard-card" style="padding:14px 18px;margin-bottom:14px;border-color:var(--danger-border);background:var(--danger-soft);color:#fca5a5;"><i class="fas fa-exclamation-triangle" style="margin-right:8px;"></i>${esc(errMsg)}</div>` : ''}

  ${
    s === 1
      ? `<div class="rc-wizard-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:18px;">
            <div>
              <h2 style="margin:0 0 4px;font-size:19px;font-weight:700;">Select Your Bot</h2>
              <p class="rc-card-sub" style="margin:0;">Select the Discord bot you want to invite &amp; connect</p>
            </div>
            <a href="${esc(appPath(cfg, '/dashboard/bots/add'))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-plus"></i> New Bot</a>
          </div>

          ${
            bots.length === 0
              ? `<div class="rc-info-box">
                  <i class="fas fa-robot"></i>
                  <div>
                    <strong style="color:var(--text-primary);">No Discord bot configured yet</strong><br>
                    First create your Discord bot in ${esc(cfg.appName)} (takes ~30 seconds), then select it here to pick your server.
                  </div>
                </div>
                <a href="${esc(appPath(cfg, '/dashboard/bots/add'))}" class="rc-btn rc-btn-primary" style="width:100%;">Create Your First Bot <i class="fas fa-arrow-right"></i></a>`
              : `<form method="post">
                  ${csrfField(sess)}
                  <input type="hidden" name="wizard_step" value="1">
                  <div class="rc-form-group">
                    <label class="rc-label">Select a bot</label>
                    <select id="rcWizBotSelect" name="bot_id" class="rc-select" onchange="updateBotInviteLink()" required>
                      ${bots.map((b) => `<option value="${b.id}" data-cid="${esc(b.client_id)}" ${selectedBot && b.id === selectedBot.id ? 'selected' : ''}>${esc(b.name)}${b.bot_username ? ` (${esc(b.bot_username)})` : ''}</option>`).join('')}
                    </select>
                  </div>

                  <div class="rc-info-box" style="margin-bottom:20px;">
                    <i class="fab fa-discord"></i>
                    <div style="flex:1;">
                      <strong style="color:var(--text-primary);">Invite Bot to Your Discord Server</strong><br>
                      Make sure this bot is added to your Discord server before choosing it in Step 2.<br>
                      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                        <a id="rcWizInviteBtn" href="${esc(botInviteUrl)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fab fa-discord"></i> Add Bot to Server</a>
                        <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="RevCord.copyText(document.getElementById('rcWizInviteBtn').href)"><i class="fas fa-copy"></i> Copy Invite Link</button>
                      </div>
                    </div>
                  </div>

                  <div style="display:flex;justify-content:space-between;gap:10px;">
                    <a href="${esc(appPath(cfg, '/dashboard/servers'))}" class="rc-btn rc-btn-ghost">Cancel</a>
                    <button type="submit" class="rc-btn rc-btn-primary">Continue <i class="fas fa-arrow-right"></i></button>
                  </div>
                </form>
                <script>
                  function updateBotInviteLink() {
                    var sel = document.getElementById('rcWizBotSelect');
                    var opt = sel.options[sel.selectedIndex];
                    var cid = opt ? opt.getAttribute('data-cid') : '';
                    var url = 'https://discord.com/oauth2/authorize?client_id=' + encodeURIComponent(cid) + '&permissions=268435457&scope=bot%20applications.commands';
                    var btn = document.getElementById('rcWizInviteBtn');
                    if (btn) btn.href = url;
                  }
                </script>`
          }
        </div>`
      : s === 2
        ? `<div class="rc-wizard-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px;">
              <div>
                <h2 style="margin:0 0 4px;font-size:19px;font-weight:700;">Choose Discord Server</h2>
                <p class="rc-card-sub" style="margin:0;">Choose which Discord server to set up verification for</p>
              </div>
              <a href="${esc(appPath(cfg, '/dashboard/servers/create?step=2'))}" class="rc-btn rc-btn-ghost rc-btn-sm" title="Refresh server list"><i class="fas fa-sync-alt"></i> Refresh</a>
            </div>

            <div class="rc-info-box">
              <i class="fas fa-exclamation-circle"></i>
              <div>
                <strong style="color:var(--text-primary);">Heads up!</strong><br>
                If your bot is in too many servers, go to <a href="${esc(appPath(cfg, '/dashboard/bots'))}">Bots tab</a> and click <strong>Leave Server(s)</strong>.
                ${botInviteUrl ? `<br>Don't see your server? <a href="${esc(botInviteUrl)}" target="_blank" rel="noopener">Invite the bot to your server</a> then click Refresh.` : ''}
              </div>
            </div>

            <form method="post">
              ${csrfField(sess)}
              <input type="hidden" name="wizard_step" value="2">

              ${
                guilds && guilds.length > 0
                  ? `<div class="rc-form-group">
                      <label class="rc-label">Choose Discord server</label>
                      <select id="rcWizGuildSelect" name="guildid" class="rc-select" onchange="loadGuildRolesForWizard()" required>
                        ${guilds.map((g) => `<option value="${esc(g.id)}" ${draft?.guildid === g.id ? 'selected' : ''}>${esc(g.name)} (${esc(g.id)})</option>`).join('')}
                      </select>
                    </div>`
                  : `<div class="rc-form-group">
                      <label class="rc-label">Discord Guild ID <span style="color:var(--text-muted);font-weight:400;">(Bot not detected in any guilds yet)</span></label>
                      <input id="rcWizGuildInput" class="rc-input" name="guildid" pattern="[0-9]{17,20}" value="${esc(draft?.guildid || '')}" placeholder="Enter 18-digit Guild ID or invite bot above &amp; Refresh" required>
                    </div>`
              }

              <label class="rc-switch-row">
                <span class="rc-switch">
                  <input id="rcGiveRoleToggle" type="checkbox" name="give_role" value="1" ${draft?.roleid ? 'checked' : ''} onchange="toggleRoleSelect()">
                  <span class="rc-switch-slider"></span>
                </span>
                <span>Give role upon verification</span>
              </label>

              <div id="rcRolePickWrap" class="rc-form-group" style="display:${draft?.roleid ? 'block' : 'none'};">
                <label class="rc-label">Verified Role</label>
                <select id="rcWizRoleSelect" name="roleid" class="rc-select">
                  <option value="">Select a role...</option>
                  ${(roles || []).map((r) => `<option value="${esc(r.id)}" ${draft?.roleid === r.id ? 'selected' : ''}>${esc(r.name)} (${esc(r.id)})</option>`).join('')}
                </select>
                <div class="rc-help">Ensure the bot's own role is placed <strong>above</strong> the selected verified role in Discord Server Settings.</div>
              </div>

              <div style="display:flex;justify-content:space-between;gap:10px;margin-top:20px;">
                <a href="${esc(appPath(cfg, '/dashboard/servers/create?step=1'))}" class="rc-btn rc-btn-ghost">Back</a>
                <button type="submit" class="rc-btn rc-btn-primary">Continue <i class="fas fa-arrow-right"></i></button>
              </div>
            </form>
            <script>
              function toggleRoleSelect() {
                var on = document.getElementById('rcGiveRoleToggle').checked;
                document.getElementById('rcRolePickWrap').style.display = on ? 'block' : 'none';
                if (on) loadGuildRolesForWizard();
              }
              async function loadGuildRolesForWizard() {
                var on = document.getElementById('rcGiveRoleToggle').checked;
                if (!on) return;
                var sel = document.getElementById('rcWizGuildSelect');
                var inp = document.getElementById('rcWizGuildInput');
                var gid = sel ? sel.value : (inp ? inp.value : '');
                if (!gid) return;
                var roleSel = document.getElementById('rcWizRoleSelect');
                roleSel.innerHTML = '<option value="">Loading roles...</option>';
                try {
                  var res = await fetch('/api/ui/guild-roles?bot_id=${encodeURIComponent(selectedBot ? selectedBot.id : '')}&guild_id=' + encodeURIComponent(gid) + '&_t=' + Date.now(), { cache: 'no-store' });
                  var data = await res.json();
                  if (data.ok && data.roles.length) {
                    roleSel.innerHTML = '<option value="">Select a verified role...</option>' +
                      data.roles.map(function(r){ return '<option value="' + r.id + '">' + r.name + ' (' + r.id + ')</option>'; }).join('');
                  } else {
                    roleSel.innerHTML = '<option value="">No assignable roles found (check bot permissions)</option>';
                  }
                } catch(e) {
                  roleSel.innerHTML = '<option value="">Could not load roles</option>';
                }
              }
            </script>
          </div>`
        : s === 3
          ? `<div class="rc-wizard-card">
              <div style="margin-bottom:18px;">
                <h2 style="margin:0 0 4px;font-size:19px;font-weight:700;">Pick a URL</h2>
                <p class="rc-card-sub" style="margin:0;">Create a custom verification URL for your server</p>
              </div>

              <div class="rc-info-box">
                <i class="fas fa-exclamation-circle"></i>
                <div>The link for your verification page. You can customize it to match your server's branding. This URL can be anything you want — and you can change it later in settings.</div>
              </div>

              <form method="post">
                ${csrfField(sess)}
                <input type="hidden" name="wizard_step" value="3">
                <div class="rc-form-group">
                  <label class="rc-label">Verification Link</label>
                  <div class="rc-url-group">
                    <span class="rc-url-prefix">${esc(cfg.appUrl)}/v/</span>
                    <input class="rc-url-input" type="text" name="slug" pattern="[A-Za-z0-9_-]{2,32}" value="${esc(draft?.slug || '')}" placeholder="mylink" required>
                  </div>
                  <div class="rc-help">2-32 characters: letters, numbers, hyphens, or underscores.</div>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px;">
                  <a href="${esc(appPath(cfg, '/dashboard/servers/create?step=2'))}" class="rc-btn rc-btn-ghost">Back</a>
                  <button type="submit" class="rc-btn rc-btn-primary">Continue <i class="fas fa-arrow-right"></i></button>
                </div>
              </form>
            </div>`
          : `<div class="rc-wizard-card" style="text-align:center;">
              <h2 style="margin:0 0 4px;font-size:19px;font-weight:700;text-align:left;">Setup Complete</h2>
              <p class="rc-card-sub" style="margin:0 0 26px;text-align:left;">Your verification server is ready</p>

              <div style="width:54px;height:54px;border-radius:6px;background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.4);color:#34d399;display:inline-flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:16px;">
                <i class="fas fa-check"></i>
              </div>
              <h3 style="margin:0 0 6px;font-size:20px;">Server Created Successfully!</h3>
              <p class="rc-card-sub" style="margin:0 0 18px;">Your verification server is now ready to use.</p>

              ${
                createdServer
                  ? `<div style="display:flex;justify-content:center;gap:8px;align-items:center;margin-bottom:22px;flex-wrap:wrap;">
                      <code style="background:var(--bg-canvas);border:1px solid var(--border-subtle);padding:8px 12px;border-radius:6px;color:#818cf8;">${esc(appUrl(cfg, '/v/' + encodeURIComponent(createdServer.name)))}</code>
                      <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(appUrl(cfg, '/v/' + encodeURIComponent(createdServer.name)))})'><i class="fas fa-copy"></i> Copy</button>
                    </div>`
                  : ''
              }

              <div style="display:flex;flex-direction:column;gap:10px;">
                <a href="${esc(appPath(cfg, createdServer ? '/dashboard/members/' + createdServer.id : '/dashboard/servers'))}" class="rc-btn rc-btn-primary" style="width:100%;"><i class="fas fa-server"></i> View Server</a>
                <a href="${esc(appPath(cfg, '/dashboard'))}" class="rc-btn rc-btn-ghost" style="width:100%;"><i class="fas fa-home"></i> Return to Dashboard</a>
              </div>
            </div>`
  }`;
}

export function renderLeaveBotGuildsView(cfg, sess, { bot, guilds, errMsg }) {
  return `
  <div class="rc-wizard-card rc-wizard-card-wide">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
      <div>
        <h2 style="margin:0 0 4px;font-size:19px;font-weight:700;">Leave Server(s) &mdash; ${esc(bot.name)}</h2>
        <p class="rc-card-sub" style="margin:0;">Bot is currently in ${guilds.length} Discord server(s).</p>
      </div>
      <a href="${esc(appPath(cfg, '/dashboard/bots'))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-arrow-left"></i> Back to Bots</a>
    </div>

    ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}

    ${
      guilds.length === 0
        ? '<div style="text-align:center;padding:28px;color:var(--text-muted);">This bot is not in any Discord servers right now.</div>'
        : `<div class="rc-table-wrap"><table class="rc-table">
            <thead><tr><th>Discord Server</th><th>Guild ID</th><th style="text-align:right;">Action</th></tr></thead>
            <tbody>
              ${guilds
                .map(
                  (g) => `<tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px;">
                        <img src="${esc(g.iconUrl || appPath(cfg, '/assets/default-avatar.svg'))}" style="width:28px;height:28px;border-radius:5px;" alt="">
                        <strong>${esc(g.name)}</strong>
                      </div>
                    </td>
                    <td class="rc-mono">${esc(g.id)}</td>
                    <td style="text-align:right;">
                      <form method="post" style="display:inline;" onsubmit="return confirm('Make bot leave ${esc(g.name)}?');">
                        ${csrfField(sess)}
                        <button type="submit" name="leave_guild_id" value="${esc(g.id)}" class="rc-btn rc-btn-danger-outline rc-btn-sm">Leave Server</button>
                      </form>
                    </td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table></div>`
    }
  </div>`;
}
