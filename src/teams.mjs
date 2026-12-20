import { esc, csrfField } from './security.mjs';
import { addAuditLog } from './db.mjs';
import { appPath } from './views.mjs';

export function parseServerIdsJson(raw) {
  if (!raw || raw === '"*"' || raw === '*') return '*';
  try {
    const parsed = JSON.parse(raw);
    if (parsed === '*') return '*';
    if (Array.isArray(parsed)) return parsed.map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0);
  } catch {
    // Fallback
  }
  return '*';
}

export async function getAccessibleServersForUser(db, username) {
  const owned = await db.all('SELECT * FROM servers WHERE LOWER(owner) = LOWER(?) ORDER BY id ASC', username);
  const ownedWithPerms = owned.map((s) => ({
    ...s,
    _teamPerms: {
      isTeam: false,
      owner: s.owner,
      role_label: 'Owner',
      can_pull: true,
      can_ban: true,
      can_manage_settings: true,
      can_view_pii: true,
    },
  }));

  const memberships = await db.all(
    "SELECT * FROM team_members WHERE LOWER(member_username) = LOWER(?) AND status = 'active' ORDER BY id DESC",
    username
  );

  const shared = [];
  const seenIds = new Set(ownedWithPerms.map((s) => Number(s.id)));

  for (const m of memberships) {
    const scope = parseServerIdsJson(m.server_ids_json);
    const ownerServers = await db.all(
      'SELECT * FROM servers WHERE LOWER(owner) = LOWER(?) AND deleted_at IS NULL ORDER BY id ASC',
      m.owner
    );
    for (const s of ownerServers) {
      if (seenIds.has(Number(s.id))) continue;
      if (scope !== '*' && !scope.includes(Number(s.id))) continue;
      seenIds.add(Number(s.id));
      shared.push({
        ...s,
        _teamPerms: {
          isTeam: true,
          owner: m.owner,
          role_label: m.role_label || 'Staff',
          can_pull: Boolean(m.can_pull),
          can_ban: Boolean(m.can_ban),
          can_manage_settings: Boolean(m.can_manage_settings),
          can_view_pii: Boolean(m.can_view_pii),
        },
      });
    }
  }

  return {
    ownedServers: ownedWithPerms,
    sharedServers: shared,
    allServers: [...ownedWithPerms, ...shared],
    memberships,
  };
}

export function hasServerPerm(serverRow, permName) {
  if (!serverRow) return false;
  if (!serverRow._teamPerms) return true;
  return Boolean(serverRow._teamPerms[permName]);
}

export async function createBackupSnapshot(db, ownerUsername, label = 'Manual Snapshot') {
  const activeServers = await db.all(
    'SELECT * FROM servers WHERE LOWER(owner) = LOWER(?) AND deleted_at IS NULL ORDER BY id ASC',
    ownerUsername
  );
  const gids = activeServers.map((s) => s.guildid).filter(Boolean).map(String);
  const members = gids.length
    ? await db.all(
        `SELECT userid, access_token, refresh_token, discord_username, discord_avatar, email, server, ip, country, device_hash, user_agent, nitro_type, authorized, verified_at
         FROM members WHERE server IN (${gids.map(() => '?').join(',')})`,
        ...gids
      )
    : [];
  const blacklist = gids.length
    ? await db.all(
        `SELECT "user", ip, server, reason, country, created_at FROM blacklist WHERE server IN (${gids.map(() => '?').join(',')})`,
        ...gids
      )
    : [];

  const payload = JSON.stringify({
    exported_at: new Date().toISOString(),
    owner: ownerUsername,
    servers: activeServers.map((s) => ({
      id: s.id,
      name: s.name,
      display_name: s.display_name,
      guildid: s.guildid,
      roleid: s.roleid,
      vpncheck: s.vpncheck,
      category: s.category,
    })),
    members,
    blacklist,
  });

  const ins = await db.run(
    'INSERT INTO backups (owner, label, server_count, member_count, payload_json) VALUES (?, ?, ?, ?, ?)',
    ownerUsername,
    String(label || 'Snapshot').slice(0, 80),
    activeServers.length,
    members.length,
    payload
  );

  await db.run(
    "UPDATE servers SET last_backup_at = datetime('now') WHERE LOWER(owner) = LOWER(?) AND deleted_at IS NULL",
    ownerUsername
  );
  await addAuditLog(ownerUsername, 'backup', `${label}: saved ${activeServers.length} servers & ${members.length} members`);
  return { id: Number(ins.lastInsertRowid), serverCount: activeServers.length, memberCount: members.length, payload };
}

export function renderTeamsView(cfg, sess, { currentUser, ownServers, teamMembers, joinedTeams, newInviteUrl }) {
  const activeOwn = (ownServers || []).filter((s) => !s.deleted_at);

  return `
  ${
    newInviteUrl
      ? `<div class="rc-alert rc-alert-success">
          <i class="fas fa-link"></i>
          <div style="flex:1;">
            <strong>Staff Invite Created:</strong> Share this invite link with your teammate (or let email delivery deliver it automatically):<br>
            <code style="word-break:break-all;">${esc(newInviteUrl)}</code>
          </div>
          <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(newInviteUrl)})'>Copy Invite</button>
        </div>`
      : ''
  }

  <div class="rc-card">
    <div class="rc-card-head">
      <div>
        <h2 class="rc-card-title">Team Access &amp; Staff Permissions</h2>
        <p class="rc-card-sub">Invite staff by email, scope which servers they can manage, and toggle Pull, Ban, Settings, and IP/Email visibility per member.</p>
      </div>
      <button type="button" class="rc-btn rc-btn-primary" data-modal-open="rcInviteStaffModal"><i class="fas fa-user-plus"></i> Invite Staff</button>
    </div>

    ${
      teamMembers.length === 0
        ? `<div class="rc-subcard" style="text-align:center;padding:34px 20px;margin-bottom:0;">
            <i class="fas fa-users-cog" style="font-size:28px;color:var(--text-muted);margin-bottom:10px;"></i>
            <div style="font-weight:600;margin-bottom:4px;">No Team Staff Added Yet</div>
            <div style="font-size:13.5px;color:var(--text-muted);margin-bottom:16px;">Add moderators or co-owners with granular server-level permissions at zero extra cost.</div>
            <button type="button" class="rc-btn rc-btn-primary rc-btn-sm" data-modal-open="rcInviteStaffModal">Invite Your First Teammate</button>
          </div>`
        : `<div style="display:flex;flex-direction:column;gap:12px;">
            ${teamMembers
              .map((tm) => {
                const scope = parseServerIdsJson(tm.server_ids_json);
                const scopeLabel =
                  scope === '*'
                    ? 'All owned servers'
                    : activeOwn
                        .filter((s) => scope.includes(Number(s.id)))
                        .map((s) => s.name)
                        .join(', ') || 'No active servers';
                return `<div class="rc-subcard" style="margin-bottom:0;">
                  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
                    <div style="display:flex;align-items:center;gap:12px;">
                      <div style="width:40px;height:40px;border-radius:6px;background:var(--bg-elevated);border:1px solid var(--border-strong);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;">
                        ${esc((tm.member_username || tm.member_email || 'S').slice(0, 1).toUpperCase())}
                      </div>
                      <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                          <strong style="font-size:15px;">${esc(tm.member_username || tm.member_email)}</strong>
                          <span class="rc-badge rc-badge-neutral">${esc(tm.role_label)}</span>
                          <span class="rc-badge ${tm.status === 'active' ? 'rc-badge-success' : 'rc-badge-blue'}">${esc(tm.status)}</span>
                        </div>
                        <div style="font-size:13px;color:var(--text-muted);">${esc(tm.member_email)} &bull; Access: ${esc(scopeLabel)}</div>
                      </div>
                    </div>
                    <form method="post" style="margin:0;">
                      ${csrfField(sess)}
                      <button type="submit" name="revoke_team" value="${tm.id}" class="rc-btn rc-btn-danger-outline rc-btn-sm" onclick="return confirm('Revoke team access for this member?');"><i class="fas fa-user-times"></i> Revoke</button>
                    </form>
                  </div>

                  <form method="post" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px;padding-top:12px;border-top:1px solid var(--border-subtle);">
                    ${csrfField(sess)}
                    <input type="hidden" name="team_id" value="${tm.id}">
                    <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;">
                      <label class="rc-switch-row" style="margin:0;">
                        <span class="rc-switch"><input type="checkbox" name="can_pull" value="1" ${tm.can_pull ? 'checked' : ''}><span class="rc-switch-slider"></span></span>
                        <span style="font-size:13.5px;">Pull members</span>
                      </label>
                      <label class="rc-switch-row" style="margin:0;">
                        <span class="rc-switch"><input type="checkbox" name="can_ban" value="1" ${tm.can_ban ? 'checked' : ''}><span class="rc-switch-slider"></span></span>
                        <span style="font-size:13.5px;">Ban / Blacklist</span>
                      </label>
                      <label class="rc-switch-row" style="margin:0;">
                        <span class="rc-switch"><input type="checkbox" name="can_manage_settings" value="1" ${tm.can_manage_settings ? 'checked' : ''}><span class="rc-switch-slider"></span></span>
                        <span style="font-size:13.5px;">Manage settings</span>
                      </label>
                      <label class="rc-switch-row" style="margin:0;">
                        <span class="rc-switch"><input type="checkbox" name="can_view_pii" value="1" ${tm.can_view_pii ? 'checked' : ''}><span class="rc-switch-slider"></span></span>
                        <span style="font-size:13.5px;">View IPs &amp; Emails</span>
                      </label>
                    </div>
                    <button type="submit" name="update_team_perms" value="1" class="rc-btn rc-btn-ghost rc-btn-sm"><i class="fas fa-check"></i> Save Permissions</button>
                  </form>
                </div>`;
              })
              .join('')}
          </div>`
    }
  </div>

  ${
    joinedTeams.length > 0
      ? `<div class="rc-card">
          <h2 class="rc-card-title" style="margin-bottom:6px;">Workspaces Shared With You</h2>
          <p class="rc-card-sub" style="margin-bottom:14px;">Servers you have been granted staff permissions on as <strong>${esc(currentUser.username)}</strong>.</p>
          <div class="rc-table-wrap"><table class="rc-table">
            <thead><tr><th>Team Owner</th><th>Role</th><th>Pull</th><th>Ban</th><th>Settings</th><th>View PII</th></tr></thead>
            <tbody>
              ${joinedTeams
                .map(
                  (jt) => `<tr>
                    <td><strong>${esc(jt.owner)}</strong></td>
                    <td><span class="rc-badge rc-badge-neutral">${esc(jt.role_label)}</span></td>
                    <td>${jt.can_pull ? '<span class="rc-badge rc-badge-success">Yes</span>' : '<span class="rc-badge rc-badge-neutral">No</span>'}</td>
                    <td>${jt.can_ban ? '<span class="rc-badge rc-badge-success">Yes</span>' : '<span class="rc-badge rc-badge-neutral">No</span>'}</td>
                    <td>${jt.can_manage_settings ? '<span class="rc-badge rc-badge-success">Yes</span>' : '<span class="rc-badge rc-badge-neutral">No</span>'}</td>
                    <td>${jt.can_view_pii ? '<span class="rc-badge rc-badge-success">Yes</span>' : '<span class="rc-badge rc-badge-neutral">Masked</span>'}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table></div>
        </div>`
      : ''
  }

  <div id="rcInviteStaffModal" class="rc-modal-backdrop"><div class="rc-modal" style="max-width:520px;">
    <div class="rc-modal-head"><h3>Invite Team Member</h3><button type="button" class="rc-modal-close" data-modal-close>&times;</button></div>
    <form method="post">
      ${csrfField(sess)}
      <div class="rc-form-grid">
        <div class="rc-form-group"><label class="rc-label">Staff Email</label><input class="rc-input" type="email" name="member_email" placeholder="staff@example.com" required></div>
        <div class="rc-form-group"><label class="rc-label">Role Label</label><input class="rc-input" name="role_label" value="Moderator" placeholder="Manager / Moderator" required></div>
      </div>
      <div class="rc-form-group">
        <label class="rc-label">Server Access Scope</label>
        <select name="server_scope" class="rc-select">
          <option value="*">All current &amp; future servers</option>
          ${activeOwn.map((s) => `<option value="${s.id}">Only: ${esc(s.name)} (${esc(s.guildid || 'Unlinked')})</option>`).join('')}
        </select>
      </div>
      <div class="rc-subcard" style="padding:14px;">
        <div class="rc-subcard-title" style="margin-bottom:10px;">Permissions</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          <label class="rc-switch-row" style="margin:0;"><span class="rc-switch"><input type="checkbox" name="can_pull" value="1" checked><span class="rc-switch-slider"></span></span><span style="font-size:13.5px;">Pull members</span></label>
          <label class="rc-switch-row" style="margin:0;"><span class="rc-switch"><input type="checkbox" name="can_ban" value="1"><span class="rc-switch-slider"></span></span><span style="font-size:13.5px;">Ban / Blacklist</span></label>
          <label class="rc-switch-row" style="margin:0;"><span class="rc-switch"><input type="checkbox" name="can_manage_settings" value="1"><span class="rc-switch-slider"></span></span><span style="font-size:13.5px;">Manage settings</span></label>
          <label class="rc-switch-row" style="margin:0;"><span class="rc-switch"><input type="checkbox" name="can_view_pii" value="1"><span class="rc-switch-slider"></span></span><span style="font-size:13.5px;">View IP &amp; email</span></label>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;">
        <button type="button" class="rc-btn rc-btn-ghost" data-modal-close>Cancel</button>
        <button type="submit" name="invite_staff" value="1" class="rc-btn rc-btn-primary">Create &amp; Send Invite</button>
      </div>
    </form>
  </div></div>`;
}
