import { esc, csrfField } from './security.mjs';
import { appPath, appUrl } from './views.mjs';

export function renderServerSettingsView(
  cfg,
  sess,
  { server, bots, assignedBot, botHealth, guilds, roles, channels, blacklistEntries, activeTab }
) {
  const tab = ['general', 'customize', 'security', 'firewall', 'messages', 'extra'].includes(activeTab)
    ? activeTab
    : 'general';
  const verifyAction = server.verify_action === 'remove' ? 'remove' : 'give';
  const pic = server.pic && server.pic.startsWith('/') ? appPath(cfg, server.pic) : (server.pic || appPath(cfg, '/assets/default-avatar.svg'));
  const inviteClientId = assignedBot?.client_id || cfg.clientId || '';
  const botInviteUrl = inviteClientId
    ? `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(inviteClientId)}&permissions=268435457&scope=bot%20applications.commands`
    : '';

  let socialLinks = [];
  try {
    if (server.social_links_json) socialLinks = JSON.parse(server.social_links_json);
  } catch {
    socialLinks = [];
  }
  const socialText = Array.isArray(socialLinks)
    ? socialLinks.map((l) => `${l.label || ''}|${l.url || ''}`).filter((x) => x !== '|').join('\n')
    : '';

  const ageDays = Number(server.min_account_age_days || 0);
  const remSec = Number(server.reminder_seconds || 0);
  const verifyUrl = appUrl(cfg, `/v/${encodeURIComponent(server.name)}`);
  const hasGuildInList = Array.isArray(guilds) && guilds.some((g) => String(g.id) === String(server.guildid || ''));

  return `
  <!-- Header Actions -->
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
    <div style="display:flex;align-items:center;gap:12px;">
      <a href="${esc(appPath(cfg, '/dashboard/servers'))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-arrow-left"></i> Back to Servers</a>
      <div>
        <div style="font-size:16px;font-weight:600;">${esc(server.display_name || server.name)}</div>
        <div style="font-size:12.5px;color:var(--text-muted);" class="rc-mono">Guild ID: ${esc(server.guildid || 'Not set')}</div>
      </div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;">
      <a href="${esc(appPath(cfg, `/dashboard/members/${server.id}`))}" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-users"></i> Members</a>
      <button type="button" class="rc-btn rc-btn-primary rc-btn-sm" onclick='RevCord.openPullModal(${server.id}, ${JSON.stringify(server.name)}, ${JSON.stringify(server.guildid || '')})'><i class="fas fa-cloud-download-alt"></i> Pull Members</button>
    </div>
  </div>

  <!-- 6-Tab Server Settings Bar (Matches Reference Screenshots) -->
  <div class="rc-tab-bar" role="tablist">
    <button type="button" class="rc-tab-btn ${tab === 'general' ? 'active' : ''}" data-tab-btn="general" onclick="rcSwitchTab('general')"><i class="fas fa-cog"></i><span>General</span></button>
    <button type="button" class="rc-tab-btn ${tab === 'customize' ? 'active' : ''}" data-tab-btn="customize" onclick="rcSwitchTab('customize')"><i class="fas fa-paint-brush"></i><span>Customize</span></button>
    <button type="button" class="rc-tab-btn ${tab === 'security' ? 'active' : ''}" data-tab-btn="security" onclick="rcSwitchTab('security')"><i class="fas fa-shield-alt"></i><span>Security</span></button>
    <button type="button" class="rc-tab-btn ${tab === 'firewall' ? 'active' : ''}" data-tab-btn="firewall" onclick="rcSwitchTab('firewall')"><i class="fas fa-lock"></i><span>Firewall</span></button>
    <button type="button" class="rc-tab-btn ${tab === 'messages' ? 'active' : ''}" data-tab-btn="messages" onclick="rcSwitchTab('messages')"><i class="far fa-comment-alt"></i><span>Messages</span></button>
    <button type="button" class="rc-tab-btn ${tab === 'extra' ? 'active' : ''}" data-tab-btn="extra" onclick="rcSwitchTab('extra')"><i class="fas fa-gamepad"></i><span>Extra</span></button>
  </div>

  <!-- TAB 1: GENERAL -->
  <div id="rcTab-general" class="rc-tab-panel ${tab === 'general' ? 'active' : ''}">
    <div class="rc-card">
      <h2 class="rc-card-title" style="margin-bottom:18px;">General</h2>
      <form method="post">
        ${csrfField(sess)}
        <input type="hidden" name="active_tab" value="general">

        <div class="rc-form-group">
          <div class="rc-label-row">
            <label class="rc-label">Verification Link</label>
            <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(verifyUrl)})'><i class="fas fa-copy"></i> Copy Link</button>
          </div>
          <div class="rc-url-group">
            <span class="rc-url-prefix">${esc(cfg.appUrl)}/v/</span>
            <input class="rc-url-input" name="name" pattern="[A-Za-z0-9_-]{2,32}" value="${esc(server.name)}" required>
          </div>
        </div>

        <div class="rc-form-grid">
          <div class="rc-form-group">
            <label class="rc-label">Server name</label>
            <input class="rc-input" name="display_name" value="${esc(server.display_name || server.name)}" placeholder="e.g. RevCord Community" required>
          </div>
          <div class="rc-form-group">
            <label class="rc-label">Assigned Bot</label>
            <select id="gsBotId" name="bot_id" class="rc-select">
              <option value="">Default (.env / First Valid Bot)</option>
              ${bots.map((b) => `<option value="${b.id}" ${Number(server.bot_id) === b.id ? 'selected' : ''}>${esc(b.name)}${b.bot_username ? ` (${esc(b.bot_username)})` : ''}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="rc-form-group">
          <div class="rc-label-row">
            <label class="rc-label">Discord Server</label>
            <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="rcRefreshGeneralGuilds()"><i class="fas fa-sync-alt"></i> Refresh</button>
          </div>
          <select id="gsGuildSelect" class="rc-select" onchange="rcOnGeneralGuildChange()">
            ${
              guilds && guilds.length > 0
                ? `<option value="">Select a Discord server...</option>
                   ${guilds.map((g) => `<option value="${esc(g.id)}" ${String(g.id) === String(server.guildid || '') ? 'selected' : ''}>${esc(g.name)} (${esc(g.id)})</option>`).join('')}
                   <option value="__manual__" ${!hasGuildInList && server.guildid ? 'selected' : ''}>Enter Guild ID manually...</option>`
                : `<option value="__manual__" selected>No Discord server found (Enter Guild ID manually)</option>`
            }
          </select>
        </div>

        <div id="gsManualGuildWrap" class="rc-form-group" style="display:${hasGuildInList ? 'none' : 'block'};">
          <label class="rc-label">Discord Guild ID</label>
          <input id="gsGuildInput" class="rc-input rc-mono" name="guildid" pattern="[0-9]{17,20}" value="${esc(server.guildid || '')}" placeholder="Enter 18-digit Discord Guild ID" required>
        </div>

        <div class="rc-subcard">
          <div class="rc-subcard-title">On Verify Action</div>
          <div class="rc-subcard-sub">Choose what happens when a member verifies.</div>
          <input type="hidden" id="gsVerifyAction" name="verify_action" value="${esc(verifyAction)}">
          <div class="rc-seg-group">
            <button type="button" id="gsSegGive" class="rc-seg-btn ${verifyAction === 'give' ? 'active' : ''}" onclick="rcSetVerifyAction('give')">Give Role</button>
            <button type="button" id="gsSegRemove" class="rc-seg-btn ${verifyAction === 'remove' ? 'active' : ''}" onclick="rcSetVerifyAction('remove')">Remove Role</button>
          </div>

          <div class="rc-form-group" style="margin-bottom:8px;">
            <div class="rc-label-row">
              <label class="rc-label">Verified Role</label>
              <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="rcRefreshGeneralRoles()"><i class="fas fa-sync-alt"></i> Refresh</button>
            </div>
            <select id="gsRoleSelect" name="roleid" class="rc-select">
              <option value="">${roles && roles.length ? 'Select verified role...' : 'Invite the bot or enter Role ID below'}</option>
              ${(roles || []).map((r) => `<option value="${esc(r.id)}" ${String(r.id) === String(server.roleid || '') ? 'selected' : ''}>${esc(r.name)} (${esc(r.id)})</option>`).join('')}
              ${server.roleid && !(roles || []).some((r) => String(r.id) === String(server.roleid)) ? `<option value="${esc(server.roleid)}" selected>Current Role ID: ${esc(server.roleid)}</option>` : ''}
            </select>
          </div>
          <div class="rc-help">NOTE: Roles above the bot or other bot roles will NOT show. You must put bot ABOVE your verified role in Discord settings.</div>
        </div>

        <button type="submit" name="save_general" value="1" class="rc-btn rc-btn-primary" style="width:100%;">Save Changes</button>
      </form>
    </div>
  </div>

  <!-- TAB 2: CUSTOMIZE -->
  <div id="rcTab-customize" class="rc-tab-panel ${tab === 'customize' ? 'active' : ''}">
    <form method="post">
      ${csrfField(sess)}
      <input type="hidden" name="active_tab" value="customize">
      <div class="rc-card">
        <div class="rc-card-head" style="margin-bottom:14px;">
          <div>
            <h2 class="rc-card-title">Customize Verification Portal</h2>
            <p class="rc-card-sub">Design how your public verification page looks and publish live changes.</p>
          </div>
          <div style="display:flex;gap:10px;align-items:center;">
            <a href="${esc(verifyUrl)}" target="_blank" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-external-link-alt"></i> Open Live Page</a>
            <button type="submit" name="save_customize" value="1" class="rc-btn rc-btn-primary rc-btn-sm"><i class="fas fa-cloud-upload-alt"></i> Publish Changes</button>
          </div>
        </div>

        <!-- Style Presets Strip -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid var(--border-subtle);">
          <span style="font-size:13px;color:var(--text-muted);margin-right:4px;">Templates:</span>
          <button type="button" class="rc-btn rc-btn-mint rc-btn-sm" onclick="rcApplyPreset('#86efac', 'Verify with Discord')">Obsidian Mint</button>
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="rcApplyPreset('#5865f2', 'Authenticate Discord')">Discord Blurple</button>
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="rcApplyPreset('#10b981', 'Complete Verification')">Emerald Guard</button>
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="rcApplyPreset('#e11d48', 'Verify Access')">Crimson Vault</button>
        </div>

        <div class="rc-customize-grid">
          <!-- Left Editor Blocks -->
          <div>
            <div class="rc-form-group">
              <label class="rc-label">Page Title</label>
              <input id="custTitle" class="rc-input" name="display_name" value="${esc(server.display_name || server.name)}" oninput="rcUpdateCustPreview()">
            </div>
            <div class="rc-form-group">
              <label class="rc-label">Bio / Description</label>
              <textarea id="custBio" class="rc-textarea" name="verify_bio" rows="3" oninput="rcUpdateCustPreview()" placeholder="Authorize with Discord so your membership & role can be safely restored.">${esc(server.verify_bio || '')}</textarea>
            </div>
            <div class="rc-form-group">
              <label class="rc-label">Avatar / Server Icon URL</label>
              <input id="custAvatar" class="rc-input" name="pic" value="${esc(server.pic || '/assets/default-avatar.svg')}" oninput="rcUpdateCustPreview()">
            </div>
            <div class="rc-form-group">
              <label class="rc-label">Banner Background URL <span style="color:var(--text-muted);font-weight:400;">(optional)</span></label>
              <input id="custBanner" class="rc-input" name="banner_url" value="${esc(server.banner_url || '')}" placeholder="https://..." oninput="rcUpdateCustPreview()">
            </div>
            <div class="rc-form-grid">
              <div class="rc-form-group">
                <label class="rc-label">Verify Button Text</label>
                <input id="custBtnText" class="rc-input" name="button_text" value="${esc(server.button_text || 'Verify with Discord')}" oninput="rcUpdateCustPreview()">
              </div>
              <div class="rc-form-group">
                <label class="rc-label">Accent Color</label>
                <input id="custColor" class="rc-input" type="color" name="accent_color" value="${esc(server.accent_color || '#4f46e5')}" style="padding:4px;cursor:pointer;" oninput="rcUpdateCustPreview()">
              </div>
            </div>
            <div class="rc-form-group" style="margin-bottom:0;">
              <label class="rc-label">Social Links <span style="color:var(--text-muted);font-weight:400;">(one per line: Label|https://url)</span></label>
              <textarea class="rc-textarea" name="social_links" rows="2" placeholder="Discord|https://discord.gg/example">${esc(socialText)}</textarea>
            </div>
          </div>

          <!-- Right Live Browser Preview (mirrors real animated /v/:server page) -->
          <div class="rc-preview-browser" style="background:#020303;border-color:#1a211d;overflow:hidden;">
            <div class="rc-preview-bar" style="background:#070a09;border-bottom:1px solid #181f1b;">
              <span><i class="fas fa-lock" style="margin-right:6px;color:var(--mint);"></i>${esc(verifyUrl.replace(/^https?:\/\//, ''))}</span>
              <span style="font-size:11.5px;color:var(--mint);font-weight:600;">Live Preview</span>
            </div>
            <div id="custPreviewCanvas" class="rc-preview-canvas" style="position:relative;overflow:hidden;padding:34px 20px;background-color:#020303;background-image:${server.banner_url ? `linear-gradient(rgba(2,3,3,0.78),rgba(2,3,3,0.92)),url('${esc(server.banner_url)}')` : 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)'};background-size:${server.banner_url ? 'cover' : '24px 24px'};background-position:center;--vf-accent:${esc((server.accent_color && !/^#(4f46e5|5865f2|6366f1)$/i.test(server.accent_color)) ? server.accent_color : '#86efac')};--vf-ink:${esc((server.accent_color && !/^#(4f46e5|5865f2|6366f1)$/i.test(server.accent_color)) ? '#ffffff' : '#03150d')};">
              <div class="rc-vf-card-shell" style="max-width:360px;margin:0 auto;">
                <div class="rc-vf-card" style="padding:26px 22px 20px;">
                  <div class="rc-vf-pill" style="margin-bottom:14px;">
                    <span class="rc-vf-pill-dot"></span>
                    <span>ENCRYPTED GATE</span>
                  </div>
                  <div class="rc-vf-avatar-stage" style="width:108px;height:108px;margin:0 auto 14px;">
                    <div class="rc-vf-orbit-outer" style="width:106px;height:106px;"></div>
                    <div class="rc-vf-orbit-inner" style="width:86px;height:86px;"></div>
                    <div class="rc-vf-avatar-glow"></div>
                    <img id="custPrevAvatar" class="rc-vf-avatar" style="width:70px;height:70px;" src="${esc(pic)}" onerror="this.src='${esc(appPath(cfg, '/assets/default-avatar.svg'))}'" alt="">
                  </div>
                  <h3 id="custPrevTitle" class="rc-vf-title" style="font-size:24px;margin-bottom:6px;">${esc(server.display_name || server.name)}</h3>
                  <p id="custPrevBio" class="rc-vf-bio" style="font-size:12.5px;margin-bottom:14px;">${esc(server.verify_bio || 'Authorize with Discord so your membership & role can be safely restored if this community is lost or migrated.')}</p>
                  <div class="rc-vf-badges" style="margin-bottom:16px;">
                    <span><i class="fab fa-discord"></i> OAuth2</span>
                    <span><i class="fas fa-shield-alt"></i> Anti-VPN</span>
                    <span><i class="fas fa-lock"></i> Encrypted</span>
                  </div>
                  <div id="custPrevBtn" class="rc-vf-cta" style="height:44px;font-size:13.5px;">
                    <span class="rc-vf-sheen" aria-hidden="true"></span>
                    <i class="fab fa-discord" style="font-size:16px;"></i>
                    <span id="custPrevBtnText">${esc(server.button_text || 'Verify with Discord')}</span>
                    <span class="rc-vf-arrow">&rarr;</span>
                  </div>
                  <div class="rc-vf-foot" style="margin-top:16px;padding-top:12px;">
                    <i class="fas fa-shield-alt" style="color:var(--vf-accent);font-size:10px;"></i>
                    <span>Secured by ${esc(cfg.appName)} &middot; Privacy</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  </div>

  <!-- TAB 3: SECURITY -->
  <div id="rcTab-security" class="rc-tab-panel ${tab === 'security' ? 'active' : ''}">
    <div class="rc-card">
      <h2 class="rc-card-title" style="margin-bottom:16px;">Security</h2>
      <form method="post">
        ${csrfField(sess)}
        <input type="hidden" name="active_tab" value="security">

        <div class="rc-subcard">
          <div class="rc-subcard-title">Account Requirements</div>
          <div class="rc-subcard-sub">Enforce minimum Discord account age using Snowflake creation timestamp.</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:8px;">
            <span style="font-size:14.5px;font-weight:500;">Minimum account age</span>
            <div style="display:flex;align-items:center;gap:8px;">
              <input id="secAgeInput" type="number" name="min_account_age_days" min="0" max="3650" value="${ageDays}" class="rc-input" style="width:96px;text-align:center;" oninput="document.getElementById('secAgeSlider').value=Math.min(365,this.value);document.getElementById('secAgeReadout').textContent=this.value+' day(s)';">
              <span style="color:var(--text-secondary);font-size:14px;">day(s)</span>
            </div>
          </div>
          <input id="secAgeSlider" type="range" class="rc-slider" min="0" max="365" value="${Math.min(365, ageDays)}" oninput="document.getElementById('secAgeInput').value=this.value;document.getElementById('secAgeReadout').textContent=this.value+' day(s)';">
          <div id="secAgeReadout" style="text-align:right;font-size:12.5px;color:var(--text-muted);">${ageDays} day(s)</div>
        </div>

        <div class="rc-subcard">
          <div class="rc-subcard-title">User Experience</div>
          <div class="rc-subcard-sub">Verification flow options for your members.</div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Require members complete a captcha to verify</div><div class="rc-setting-row-sub">Enforces human check challenge on verification submit.</div></div>
            <label class="rc-switch"><input type="checkbox" name="require_captcha" value="1" ${server.require_captcha ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Close verification page when complete</div><div class="rc-setting-row-sub">Automatically closes popup/tab 2 seconds after verification succeeds.</div></div>
            <label class="rc-switch"><input type="checkbox" name="close_on_complete" value="1" ${server.close_on_complete ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Collect verified Discord email</div><div class="rc-setting-row-sub">Requests <code>email</code> scope during OAuth to display member email in Verify Logs &amp; Members list.</div></div>
            <label class="rc-switch"><input type="checkbox" name="collect_email" value="1" ${server.collect_email ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-form-group" style="margin-top:12px;margin-bottom:0;">
            <label class="rc-label">Server Password Protection <span style="color:var(--text-muted);font-weight:400;">(optional checkpoint password)</span></label>
            <input class="rc-input" type="text" name="verify_password" value="${esc(server.verify_password || '')}" placeholder="Leave empty to allow open verification">
          </div>
        </div>

        <div class="rc-subcard">
          <div class="rc-subcard-title">Protection</div>
          <div class="rc-subcard-sub">Real-time VPN, mobile carrier, alt-account, and blacklist screening.</div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Block VPN networks</div><div class="rc-setting-row-sub">Reject VPN, Tor, and proxy connections via proxycheck.io.</div></div>
            <label class="rc-switch"><input type="checkbox" name="vpncheck" value="1" ${server.vpncheck ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Block Wireless mobile networks (LTE, 5G, 6G)</div><div class="rc-setting-row-sub">Reject carrier mobile data IPs detected as Wireless networks.</div></div>
            <label class="rc-switch"><input type="checkbox" name="block_mobile" value="1" ${server.block_mobile ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Remove role from unauthorized members</div><div class="rc-setting-row-sub">Clean up verified role if member authorization is flagged revoked.</div></div>
            <label class="rc-switch"><input type="checkbox" name="remove_unauth_role" value="1" ${server.remove_unauth_role ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Auto-kick deauthorized members</div><div class="rc-setting-row-sub">Automatically remove members from the Discord guild when OAuth authorization is revoked.</div></div>
            <label class="rc-switch"><input type="checkbox" name="kick_deauthorized" value="1" ${server.kick_deauthorized ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Block blacklisted &amp; flagged scammers from verification</div><div class="rc-setting-row-sub">Enforce Discord ID &amp; IP blacklist screening during OAuth2 verify.</div></div>
            <label class="rc-switch"><input type="checkbox" name="block_scammers" value="1" ${server.block_scammers !== 0 ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row">
            <div><div class="rc-setting-row-title">Alt account detection</div><div class="rc-setting-row-sub">Detect when another Discord account attempts verification from an already verified IP.</div></div>
            <label class="rc-switch"><input type="checkbox" name="alt_detect" value="1" ${server.alt_detect ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
          <div class="rc-setting-row" style="margin-bottom:0;">
            <div><div class="rc-setting-row-title">Don't give role to alts</div><div class="rc-setting-row-sub">Store alt account safely without assigning the verified Discord role.</div></div>
            <label class="rc-switch"><input type="checkbox" name="no_role_alts" value="1" ${server.no_role_alts ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>
        </div>

        <button type="submit" name="save_security" value="1" class="rc-btn rc-btn-primary" style="width:100%;">Save Security Changes</button>
      </form>
    </div>
  </div>

  <!-- TAB 4: FIREWALL -->
  <div id="rcTab-firewall" class="rc-tab-panel ${tab === 'firewall' ? 'active' : ''}">
    <div class="rc-card">
      <h2 class="rc-card-title">Firewall &amp; Country Rules</h2>
      <p class="rc-card-sub" style="margin-bottom:18px;">Control country geo-filtering and manage blocked users/IPs for this server.</p>

      <form method="post" class="rc-subcard">
        ${csrfField(sess)}
        <input type="hidden" name="active_tab" value="firewall">
        <div class="rc-form-grid">
          <div class="rc-form-group">
            <label class="rc-label">Geo-Firewall Mode</label>
            <select name="firewall_mode" class="rc-select">
              <option value="off" ${server.firewall_mode === 'off' ? 'selected' : ''}>Disabled (Allow all countries)</option>
              <option value="block" ${server.firewall_mode === 'block' ? 'selected' : ''}>Block listed countries</option>
              <option value="allow" ${server.firewall_mode === 'allow' ? 'selected' : ''}>Allow ONLY listed countries</option>
            </select>
          </div>
          <div class="rc-form-group">
            <label class="rc-label">Countries (comma-separated)</label>
            <input class="rc-input" name="firewall_countries" value="${esc(server.firewall_countries || '')}" placeholder="e.g. United States, Canada, India">
          </div>
        </div>
        <button type="submit" name="save_firewall" value="1" class="rc-btn rc-btn-primary">Save Geo-Firewall</button>
      </form>

      <div class="rc-subcard" style="margin-bottom:0;">
        <div class="rc-card-head" style="margin-bottom:12px;">
          <div>
            <div class="rc-subcard-title">Server Blacklist (${blacklistEntries.length})</div>
            <div class="rc-subcard-sub" style="margin:0;">Block specific Discord User IDs or IP addresses on ${esc(server.name)}.</div>
          </div>
        </div>
        <form method="post" style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr auto;gap:10px;margin-bottom:16px;">
          ${csrfField(sess)}
          <input type="hidden" name="active_tab" value="firewall">
          <input class="rc-input" name="fw_user" placeholder="Discord User ID (or 0)">
          <input class="rc-input" name="fw_ip" placeholder="IP Address">
          <input class="rc-input" name="fw_country" placeholder="Country (optional)">
          <input class="rc-input" name="fw_reason" placeholder="Reason">
          <button type="submit" name="fw_add_rule" value="1" class="rc-btn rc-btn-danger">Block</button>
        </form>

        <div class="rc-table-wrap"><table class="rc-table">
          <thead><tr><th>User ID</th><th>IP Address</th><th>Location / Country</th><th>Reason</th><th style="text-align:right;">Action</th></tr></thead>
          <tbody>
            ${
              blacklistEntries.length === 0
                ? '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:20px;">No blacklist rules for this server.</td></tr>'
                : blacklistEntries.map((b) => `<tr><td class="rc-mono">${esc(b.user)}</td><td>${esc(b.ip)}</td><td>${esc(b.country || '—')}</td><td>${esc(b.reason || '—')}</td><td style="text-align:right;"><form method="post" style="display:inline;">${csrfField(sess)}<input type="hidden" name="active_tab" value="firewall"><button type="submit" name="fw_del_rule" value="${b.id}" class="rc-btn rc-btn-danger-outline rc-btn-sm">Remove</button></form></td></tr>`).join('')
            }
          </tbody>
        </table></div>
      </div>
    </div>
  </div>

  <!-- TAB 5: MESSAGES -->
  <div id="rcTab-messages" class="rc-tab-panel ${tab === 'messages' ? 'active' : ''}">
    <div class="rc-card">
      <h2 class="rc-card-title">Messages</h2>
      <p class="rc-card-sub" style="margin-bottom:18px;">Make custom Verify embeds for Discord channels and customize Verify Log messages.</p>

      ${
        !botHealth?.healthy || !channels || channels.length === 0
          ? `<div class="rc-subcard" style="text-align:center;padding:34px 20px;">
              <div style="font-size:16px;font-weight:600;margin-bottom:6px;">Discord Server not Connected</div>
              <div style="font-size:13.5px;color:var(--text-muted);margin-bottom:18px;">${esc(botHealth?.detail || 'Invite your Discord bot to this server first to post embeds directly to a channel.')}</div>
              <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
                <button type="button" class="rc-btn rc-btn-primary" onclick="rcSwitchTab('general')"><i class="fab fa-discord"></i> Change Discord Server</button>
                ${botInviteUrl ? `<a href="${esc(botInviteUrl)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost">Invite Bot</a>` : ''}
              </div>
            </div>`
          : ''
      }

      <form method="post" style="display:flex;flex-direction:column;gap:14px;">
        ${csrfField(sess)}
        <input type="hidden" name="active_tab" value="messages">

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;align-items:start;">
          <!-- Left: CV2 Panel Builder Form -->
          <div class="rc-subcard" style="margin:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;">
              <div>
                <div class="rc-subcard-title" style="margin:0;">Components V2 Verify Panel</div>
                <div class="rc-subcard-sub" style="margin:2px 0 0;">Sent via Discord Webhook using your bot&rsquo;s profile.</div>
              </div>
              <span class="rc-badge rc-badge-blue">CV2</span>
            </div>

            <div class="rc-form-grid">
              <div class="rc-form-group" style="margin-bottom:12px;">
                <label class="rc-label">Panel Title</label>
                <input id="cv2TitleInp" class="rc-input" name="verify_panel_title" value="${esc(server.verify_panel_title || `Verify in ${server.display_name || server.name}`)}" required oninput="rcUpdateCv2Preview()">
              </div>
              <div class="rc-form-group" style="margin-bottom:12px;">
                <label class="rc-label">Accent Color &amp; Emoji</label>
                <div style="display:flex;gap:8px;">
                  <input id="cv2ColorInp" class="rc-input" type="color" name="verify_panel_color" value="${esc(server.verify_panel_color || '#86efac')}" style="width:62px;padding:4px;" oninput="rcUpdateCv2Preview()">
                  <input id="cv2EmojiInp" class="rc-input" name="custom_emoji" value="${esc(server.custom_emoji || '🛡️')}" placeholder="🛡️" oninput="rcUpdateCv2Preview()">
                </div>
              </div>
            </div>

            <div class="rc-form-group" style="margin-bottom:12px;">
              <label class="rc-label">Description</label>
              <textarea id="cv2DescInp" class="rc-textarea" name="verify_panel_desc" rows="3" oninput="rcUpdateCv2Preview()">${esc(server.verify_panel_desc || 'Click the Verify button below to authenticate your Discord account and receive your server role.')}</textarea>
            </div>

            <div class="rc-form-group" style="margin-bottom:0;">
              <label class="rc-label">Target Discord Channel</label>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <select name="panel_channel_id" class="rc-select" style="flex:1;min-width:180px;" ${channels && channels.length ? '' : 'disabled'}>
                  ${
                    channels && channels.length
                      ? channels.map((c) => `<option value="${esc(c.id)}">#${esc(c.name)}</option>`).join('')
                      : '<option value="">Invite bot to load channels</option>'
                  }
                </select>
                <button type="submit" name="send_verify_panel" value="1" class="rc-btn rc-btn-mint" ${channels && channels.length ? '' : 'disabled'}>
                  <i class="fas fa-paper-plane"></i> Send CV2 Panel
                </button>
              </div>
            </div>
          </div>

          <!-- Right: Live Discord CV2 Preview -->
          <div class="rc-subcard" style="margin:0;background:#111214;border-color:#26282e;">
            <div style="font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#80848e;margin-bottom:12px;">Live Discord CV2 Preview</div>
            <div style="display:flex;gap:11px;align-items:flex-start;">
              <img src="${esc(assignedBot?.bot_avatar || appPath(cfg, '/assets/revcord-logo.svg'))}" alt="" style="width:36px;height:36px;border-radius:999px;object-fit:cover;flex-shrink:0;background:#1e1f22;">
              <div style="flex:1;min-width:0;">
                <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px;">
                  <strong style="font-size:14px;color:#f2f3f5;">${esc(assignedBot?.name || cfg.appName)}</strong>
                  <span style="font-size:9.5px;font-weight:700;padding:1px 5px;border-radius:4px;background:#5865f2;color:#fff;">APP</span>
                  <span style="font-size:11px;color:#72767d;">Today</span>
                </div>
                <div id="cv2PreviewCard" style="border-radius:8px;background:#2b2d31;border-left:4px solid ${esc(server.verify_panel_color || '#86efac')};padding:14px;">
                  <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;">
                    <div style="min-width:0;">
                      <div id="cv2PrevTitle" style="font-size:15.5px;font-weight:700;color:#f2f3f5;margin-bottom:5px;">${esc((server.custom_emoji && !server.custom_emoji.startsWith('<') ? server.custom_emoji + ' ' : '') + (server.verify_panel_title || `Verify in ${server.display_name || server.name}`))}</div>
                      <div id="cv2PrevDesc" style="font-size:13px;color:#dbdee1;line-height:1.45;white-space:pre-wrap;">${esc(server.verify_panel_desc || 'Click the Verify button below to authenticate your Discord account and receive your server role.')}</div>
                    </div>
                    <img src="${esc(server.pic && server.pic.startsWith('/') ? appPath(cfg, server.pic) : (server.pic || assignedBot?.bot_avatar || appPath(cfg, '/assets/revcord-logo.svg')))}" alt="" style="width:46px;height:46px;border-radius:8px;object-fit:cover;flex-shrink:0;">
                  </div>
                  <div style="height:1px;background:rgba(255,255,255,0.08);margin:12px 0;"></div>
                  <div style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:5px;background:#4e5058;color:#f2f3f5;font-size:12.5px;font-weight:600;">
                    <span>${esc(server.button_text || 'Verify with Discord')}</span>
                    <i class="fas fa-external-link-alt" style="font-size:10px;opacity:0.8;"></i>
                  </div>
                  <div style="font-size:11px;color:#949ba4;margin-top:10px;">Secured by ${esc(cfg.appName)} &bull; Encrypted OAuth2 Verification</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Custom Verify Log Template -->
        <div class="rc-subcard" style="margin:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <div>
              <div class="rc-subcard-title" style="margin:0;">Custom Verify Log Message</div>
              <div class="rc-subcard-sub" style="margin:2px 0 0;">Click a chip to insert a placeholder into your webhook log message.</div>
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              ${['{user}', '{userid}', '{server}', '{country}', '{ip}'].map((tag) => `<button type="button" class="rc-btn rc-btn-ghost rc-btn-sm rc-mono" style="height:26px;padding:0 8px;font-size:11px;" onclick="var el=document.getElementById('cv2LogTpl');if(el){el.value=(el.value?el.value+' ':'')+'${tag}';el.focus();}">${tag}</button>`).join('')}
            </div>
          </div>
          <input id="cv2LogTpl" class="rc-input" name="verify_log_template" value="${esc(server.verify_log_template || '')}" placeholder="e.g. Verified {user} ({country}) in {server}">
        </div>

        <button type="submit" name="save_messages" value="1" class="rc-btn rc-btn-mint" style="width:100%;">Save Message Templates</button>
      </form>
      <script>
        function rcUpdateCv2Preview(){
          var t=document.getElementById('cv2TitleInp')?.value||'Verify';
          var e=(document.getElementById('cv2EmojiInp')?.value||'').trim();
          var d=document.getElementById('cv2DescInp')?.value||'';
          var c=document.getElementById('cv2ColorInp')?.value||'#86efac';
          var pt=document.getElementById('cv2PrevTitle');
          var pd=document.getElementById('cv2PrevDesc');
          var pc=document.getElementById('cv2PreviewCard');
          if(pt)pt.textContent=(e&&!e.startsWith('<')?e+' ':'')+t;
          if(pd)pd.textContent=d;
          if(pc)pc.style.borderLeftColor=c;
        }
      </script>
    </div>
  </div>

  <!-- TAB 6: EXTRA (Clean, Simple & Clear Obsidian & Mint Layout) -->
  <div id="rcTab-extra" class="rc-tab-panel ${tab === 'extra' ? 'active' : ''}">
    <div class="rc-card">
      <div class="rc-card-head" style="margin-bottom:18px;">
        <div>
          <h2 class="rc-card-title">Extra Settings</h2>
          <p class="rc-card-sub">Logs, role pings, post-verify redirect, and backup alerts — all in one simple place.</p>
        </div>
        <span class="rc-badge ${server.webhook ? 'rc-badge-blue' : 'rc-badge-neutral'}">
          ${server.webhook ? 'Webhook Active' : 'No Webhook Yet'}
        </span>
      </div>

      <form method="post" style="display:flex;flex-direction:column;gap:14px;">
        ${csrfField(sess)}
        <input type="hidden" name="active_tab" value="extra">

        <!-- 1. Logs & Role Pings -->
        <div class="rc-subcard" style="margin:0;">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
            <span class="rc-ob-stat-chip"><i class="fab fa-discord"></i></span>
            <div>
              <div class="rc-subcard-title" style="margin:0;">1. Log Channel &amp; Role Pings</div>
              <div class="rc-subcard-sub" style="margin:2px 0 0;">Send verification logs to Discord and optionally ping staff roles.</div>
            </div>
          </div>

          <div class="rc-form-grid">
            <div class="rc-form-group" style="margin-bottom:12px;">
              <label class="rc-label">Quick Connect Channel</label>
              <div style="display:flex;gap:8px;">
                <select name="webhook_channel_id" class="rc-select" ${channels && channels.length ? '' : 'disabled'}>
                  ${
                    channels && channels.length
                      ? channels.map((c) => `<option value="${esc(c.id)}">#${esc(c.name)}</option>`).join('')
                      : '<option value="">Invite bot to load channels</option>'
                  }
                </select>
                <button type="submit" name="connect_webhook_channel" value="1" class="rc-btn rc-btn-mint rc-btn-sm" ${channels && channels.length ? '' : 'disabled'}>Connect</button>
              </div>
            </div>
            <div class="rc-form-group" style="margin-bottom:12px;">
              <label class="rc-label">Or Paste Webhook URL</label>
              <input class="rc-input" type="url" name="webhook" value="${esc(server.webhook || '')}" placeholder="https://discord.com/api/webhooks/...">
            </div>
          </div>

          <div class="rc-form-grid">
            <div class="rc-form-group" style="margin-bottom:0;">
              <label class="rc-label">Ping on Verified Member</label>
              <select name="notify_verify_role_id" class="rc-select">
                <option value="">No ping</option>
                ${(roles || []).map((r) => `<option value="${esc(r.id)}" ${String(r.id) === String(server.notify_verify_role_id || '') ? 'selected' : ''}>@${esc(r.name)}</option>`).join('')}
              </select>
            </div>
            <div class="rc-form-group" style="margin-bottom:0;">
              <label class="rc-label">Ping on Blocked / Flagged</label>
              <select name="notify_block_role_id" class="rc-select">
                <option value="">No ping</option>
                ${(roles || []).map((r) => `<option value="${esc(r.id)}" ${String(r.id) === String(server.notify_block_role_id || '') ? 'selected' : ''}>@${esc(r.name)}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <!-- 2. Redirect & Extra Servers -->
        <div class="rc-subcard" style="margin:0;">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
            <span class="rc-ob-stat-chip"><i class="fas fa-route"></i></span>
            <div>
              <div class="rc-subcard-title" style="margin:0;">2. Redirect &amp; Backup Server</div>
              <div class="rc-subcard-sub" style="margin:2px 0 0;">Optional links &amp; destination servers after a member verifies.</div>
            </div>
          </div>

          <div class="rc-form-group" style="margin-bottom:12px;">
            <label class="rc-label">Redirect URL after verification</label>
            <input class="rc-input" type="url" name="redirecturl" value="${esc(server.redirecturl || '')}" placeholder="https://your-site.com (optional)">
          </div>

          <div class="rc-form-grid">
            <div class="rc-form-group" style="margin-bottom:0;">
              <label class="rc-label">Second (Gateway) Server ID</label>
              <input class="rc-input rc-mono" name="gateway_guild_id" pattern="([0-9]{17,20})?" value="${esc(server.gateway_guild_id || '')}" placeholder="Optional 18-digit Guild ID">
              <div class="rc-help">Auto-adds verified members to this extra server too.</div>
            </div>
            <div class="rc-form-group" style="margin-bottom:0;">
              <label class="rc-label">Fallback Backup Server ID</label>
              <div style="display:flex;gap:8px;">
                <input class="rc-input rc-mono" name="auto_pull_guild_id" pattern="([0-9]{17,20})?" value="${esc(server.auto_pull_guild_id || '')}" placeholder="Optional 18-digit Guild ID">
                <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.openPullModal(${server.id}, ${JSON.stringify(server.name)}, ${JSON.stringify(server.auto_pull_guild_id || server.guildid || '')})'>Pull</button>
              </div>
              <div class="rc-help">Quick target if your main server is ever lost.</div>
            </div>
          </div>
        </div>

        <!-- 3. Alerts & Reminders -->
        <div class="rc-subcard" style="margin:0;">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
            <span class="rc-ob-stat-chip"><i class="fas fa-bell"></i></span>
            <div>
              <div class="rc-subcard-title" style="margin:0;">3. Alerts &amp; Reminder</div>
              <div class="rc-subcard-sub" style="margin:2px 0 0;">Keep staff informed and remind new joins to verify.</div>
            </div>
          </div>

          <div class="rc-setting-row">
            <div>
              <div class="rc-setting-row-title">Server Deletion Alerts</div>
              <div class="rc-setting-row-sub">Email alert if this server profile is deleted or suspended.</div>
            </div>
            <label class="rc-switch"><input type="checkbox" name="deletion_alert" value="1" ${server.deletion_alert ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>

          <div class="rc-setting-row">
            <div>
              <div class="rc-setting-row-title">Welcome Verification Reminder</div>
              <div class="rc-setting-row-sub">Remind new joins to complete verification.</div>
            </div>
            <label class="rc-switch"><input type="checkbox" name="welcome_dm" value="1" ${server.welcome_dm ? 'checked' : ''}><span class="rc-switch-slider"></span></label>
          </div>

          <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border-subtle);">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
              <span style="font-size:13.5px;font-weight:500;">Reminder Delay</span>
              <div style="display:flex;align-items:center;gap:8px;">
                <input id="extRemInput" type="number" name="reminder_seconds" min="0" max="3600" value="${remSec}" class="rc-input" style="width:84px;height:32px;text-align:center;" oninput="document.getElementById('extRemSlider').value=Math.min(600,this.value)">
                <span style="font-size:12.5px;color:var(--text-muted);">sec</span>
              </div>
            </div>
            <input id="extRemSlider" type="range" class="rc-slider" min="0" max="600" value="${Math.min(600, remSec)}" oninput="document.getElementById('extRemInput').value=this.value">
          </div>
        </div>

        <!-- Bottom Action Bar -->
        <div style="display:grid;grid-template-columns:${botInviteUrl ? 'auto 1fr' : '1fr'};gap:10px;margin-top:4px;">
          ${botInviteUrl ? `<a href="${esc(botInviteUrl)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost"><i class="fab fa-discord"></i> Invite Bot</a>` : ''}
          <button type="submit" name="save_extra" value="1" class="rc-btn rc-btn-mint" style="width:100%;">Save Changes</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Bot Footer Bar -->
  <div class="rc-bot-footer-bar">
    <div style="display:flex;align-items:center;gap:12px;">
      <img src="${esc(assignedBot?.bot_avatar || appPath(cfg, '/assets/revcord-logo.svg'))}" style="width:36px;height:36px;border-radius:6px;object-fit:cover;" alt="">
      <div>
        <div style="font-weight:600;font-size:14.5px;">${esc(assignedBot?.name || 'Default .env Bot')}</div>
        <div style="font-size:12.5px;color:var(--text-muted);">Discord Bot${assignedBot?.status ? ` &bull; ${esc(assignedBot.status)}` : ''}</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;">
      <a href="${esc(appPath(cfg, '/dashboard/bots'))}" class="rc-btn rc-btn-ghost rc-btn-sm">View Bot</a>
      ${botInviteUrl ? `<a href="${esc(botInviteUrl)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fab fa-discord"></i> Invite</a>` : ''}
    </div>
  </div>

  <script>
    function rcSwitchTab(name) {
      document.querySelectorAll('.rc-tab-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-tab-btn') === name);
      });
      document.querySelectorAll('.rc-tab-panel').forEach(function (p) {
        p.classList.toggle('active', p.id === 'rcTab-' + name);
      });
      if (window.history && window.history.replaceState) {
        var u = new URL(window.location.href);
        u.searchParams.set('tab', name);
        window.history.replaceState(null, '', u.toString());
      }
    }
    function rcSetVerifyAction(act) {
      document.getElementById('gsVerifyAction').value = act;
      document.getElementById('gsSegGive').classList.toggle('active', act === 'give');
      document.getElementById('gsSegRemove').classList.toggle('active', act === 'remove');
    }
    function rcOnGeneralGuildChange() {
      var sel = document.getElementById('gsGuildSelect');
      var wrap = document.getElementById('gsManualGuildWrap');
      var inp = document.getElementById('gsGuildInput');
      if (!sel || !wrap || !inp) return;
      if (sel.value === '__manual__' || !sel.value) {
        wrap.style.display = 'block';
      } else {
        inp.value = sel.value;
        wrap.style.display = 'none';
        rcRefreshGeneralRoles();
      }
    }
    async function rcRefreshGeneralGuilds() {
      var sel = document.getElementById('gsGuildSelect');
      if (!sel) return;
      sel.innerHTML = '<option value="">Loading Discord servers...</option>';
      try {
        var res = await fetch('/api/ui/bot-guilds?server_id=${server.id}');
        var data = await res.json();
        sel.innerHTML = '';
        if (data.ok && Array.isArray(data.guilds) && data.guilds.length) {
          var ph = document.createElement('option');
          ph.value = '';
          ph.textContent = 'Select a Discord server...';
          sel.appendChild(ph);
          data.guilds.forEach(function (g) {
            var opt = document.createElement('option');
            opt.value = g.id;
            opt.textContent = g.name + ' (' + g.id + ')';
            if (g.id === document.getElementById('gsGuildInput')?.value) opt.selected = true;
            sel.appendChild(opt);
          });
        }
        var man = document.createElement('option');
        man.value = '__manual__';
        man.textContent = 'Enter Guild ID manually...';
        sel.appendChild(man);
        rcOnGeneralGuildChange();
      } catch (e) {
        RevCord.toast('error', 'Could not fetch servers from Discord');
      }
    }
    async function rcRefreshGeneralRoles() {
      var gid = document.getElementById('gsGuildInput')?.value?.trim() || '';
      var rSel = document.getElementById('gsRoleSelect');
      if (!rSel || !/^\d{17,20}$/.test(gid)) return;
      var prevVal = rSel.value || ${JSON.stringify(String(server.roleid || ''))};
      rSel.innerHTML = '<option value="">Loading fresh roles...</option>';
      try {
        var res = await fetch('/api/ui/guild-roles?server_id=${server.id}&guild_id=' + encodeURIComponent(gid) + '&_t=' + Date.now(), { cache: 'no-store' });
        var data = await res.json();
        rSel.innerHTML = '<option value="">Select verified role...</option>';
        if (data.ok && Array.isArray(data.roles)) {
          data.roles.forEach(function (r) {
            var opt = document.createElement('option');
            opt.value = r.id;
            opt.textContent = r.name + ' (' + r.id + ')';
            if (String(r.id) === String(prevVal)) opt.selected = true;
            rSel.appendChild(opt);
          });
          // Keep notify role dropdowns in sync with freshly fetched roles too
          ['notify_verify_role_id', 'notify_block_role_id'].forEach(function (name) {
            var el = document.querySelector('select[name="' + name + '"]');
            if (!el) return;
            var cur = el.value;
            el.innerHTML = '<option value="">No ping</option>';
            data.roles.forEach(function (r) {
              var opt = document.createElement('option');
              opt.value = r.id;
              opt.textContent = '@' + r.name;
              if (String(r.id) === String(cur)) opt.selected = true;
              el.appendChild(opt);
            });
          });
          if (typeof RevCord !== 'undefined' && RevCord.toast) {
            RevCord.toast('success', 'Synced ' + data.roles.length + ' roles from Discord');
          }
        } else {
          if (typeof RevCord !== 'undefined' && RevCord.toast) {
            RevCord.toast('error', data.error || 'Could not load roles');
          }
        }
      } catch (e) {
        rSel.innerHTML = '<option value="">Could not load roles</option>';
      }
    }
    function rcUpdateCustPreview() {
      var t = document.getElementById('custTitle')?.value || ${JSON.stringify(server.name)};
      var b = document.getElementById('custBio')?.value || 'Authorize with Discord so your membership & role can be safely restored if this community is lost or migrated.';
      var av = document.getElementById('custAvatar')?.value || '/assets/default-avatar.svg';
      var bn = document.getElementById('custBanner')?.value || '';
      var bt = document.getElementById('custBtnText')?.value || 'Verify with Discord';
      var col = document.getElementById('custColor')?.value || '#86efac';

      // Auto-pick crisp button text contrast based on accent luminance
      var ink = '#03150d';
      if (/^#[0-9a-fA-F]{6}$/.test(col)) {
        var r = parseInt(col.slice(1, 3), 16);
        var g = parseInt(col.slice(3, 5), 16);
        var bl = parseInt(col.slice(5, 7), 16);
        ink = (0.299 * r + 0.587 * g + 0.114 * bl) > 155 ? '#03150d' : '#ffffff';
      }

      document.getElementById('custPrevTitle').textContent = t;
      document.getElementById('custPrevBio').textContent = b;
      document.getElementById('custPrevBtnText').textContent = bt;
      document.getElementById('custPrevAvatar').src = av;
      var cvs = document.getElementById('custPreviewCanvas');
      if (cvs) {
        cvs.style.setProperty('--vf-accent', col);
        cvs.style.setProperty('--vf-ink', ink);
        if (bn) {
          cvs.style.backgroundImage = "linear-gradient(rgba(2,3,3,0.78),rgba(2,3,3,0.92)),url('" + bn.replace(/'/g, '') + "')";
          cvs.style.backgroundSize = 'cover';
        } else {
          cvs.style.backgroundImage = 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)';
          cvs.style.backgroundSize = '24px 24px';
        }
      }
    }
    function rcApplyPreset(color, btnText) {
      document.getElementById('custColor').value = color;
      document.getElementById('custBtnText').value = btnText;
      rcUpdateCustPreview();
      RevCord.toast('success', 'Applied template! Click Publish Changes to save.');
    }
  </script>`;
}
