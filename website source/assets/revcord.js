window.RevCord = (function () {
  if (document && document.documentElement) {
    document.documentElement.classList.add('rc-js-motion');
  }

  function getToastRoot() {
    let root = document.querySelector('.rc-toast-container');
    if (!root) {
      root = document.createElement('div');
      root.className = 'rc-toast-container';
      document.body.appendChild(root);
    }
    return root;
  }

  function toast(type, message) {
    const root = getToastRoot();
    const el = document.createElement('div');
    el.className = 'rc-toast ' + (type === 'error' ? 'error' : 'success');
    const icon = document.createElement('i');
    icon.className = type === 'error' ? 'fas fa-exclamation-circle' : 'fas fa-check-circle';
    const text = document.createElement('span');
    text.textContent = message;
    el.appendChild(icon);
    el.appendChild(text);
    root.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(function () { el.remove(); }, 260);
    }, 3800);
  }

  function popup(url) {
    window.open(url, 'revcordPopup', 'menubar=no,width=520,height=760,location=no,resizable=yes,scrollbars=yes,status=no');
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.add('open');
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) m.classList.remove('open');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('success', 'Copied to clipboard');
      });
    } else {
      const inp = document.createElement('input');
      inp.value = text;
      document.body.appendChild(inp);
      inp.select();
      document.execCommand('copy');
      inp.remove();
      toast('success', 'Copied to clipboard');
    }
  }

  function toggleEye(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    const ico = btn ? btn.querySelector('i') : null;
    if (ico) ico.className = isPw ? 'fas fa-eye-slash' : 'fas fa-eye';
  }

  function toggleTheme() {
    const html = document.documentElement;
    const next = html.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    html.setAttribute('data-theme', next);
    fetch('/api/ui/theme', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ darkmode: next === 'dark' ? 0 : 1 })
    }).catch(function () {});
  }

  function exportTableCsv(tableId, filename) {
    const table = document.getElementById(tableId);
    if (!table) return;
    const rows = Array.from(table.querySelectorAll('tr'));
    const csv = rows
      .filter(function (r) { return r.style.display !== 'none'; })
      .map(function (row) {
        return Array.from(row.querySelectorAll('th, td'))
          .slice(0, -1)
          .map(function (col) { return '"' + col.innerText.replace(/"/g, '""').trim() + '"'; })
          .join(',');
      })
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename || 'revcord-export.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  let pullPollTimer = null;
  let pullDefaultGuild = '';

  function cancelPullPoll() {
    if (pullPollTimer) {
      clearInterval(pullPollTimer);
      pullPollTimer = null;
    }
  }

  function getSelectedPullGuildId() {
    const sel = document.getElementById('rcPullTargetSelect');
    if (!sel) return '';
    if (sel.value === '__custom__') {
      const inp = document.getElementById('rcPullCustomGuild');
      return inp ? inp.value.trim() : '';
    }
    return String(sel.value || '').trim();
  }

  function updateRoleSelectionLabel() {
    const label = document.getElementById('rcPullRoleLabel');
    const list = document.getElementById('rcPullRoleList');
    if (!label || !list) return;
    const checked = list.querySelectorAll('input[type="checkbox"]:checked');
    if (checked.length === 0) {
      label.textContent = 'Select role(s) to give';
      label.style.color = 'var(--text-secondary)';
    } else if (checked.length === 1) {
      const txt = checked[0].parentElement ? checked[0].parentElement.textContent.trim() : '1 role';
      label.textContent = txt;
      label.style.color = 'var(--text-primary)';
    } else {
      label.textContent = checked.length + ' role(s) selected';
      label.style.color = 'var(--text-primary)';
    }
  }

  async function refreshPullRoles() {
    const serverId = document.getElementById('rcPullSourceId')?.value || '';
    const guildId = getSelectedPullGuildId();
    const list = document.getElementById('rcPullRoleList');
    const label = document.getElementById('rcPullRoleLabel');
    if (!list) return;
    if (label) {
      label.textContent = 'Select role(s) to give';
      label.style.color = 'var(--text-secondary)';
    }
    if (!/^\d{17,20}$/.test(guildId)) {
      list.innerHTML = '<div style="padding:8px 10px;color:var(--text-muted);font-size:12.5px;">Select a target server first</div>';
      return;
    }
    list.innerHTML = '<div style="padding:8px 10px;color:var(--text-muted);font-size:12.5px;"><i class="fas fa-spinner fa-spin"></i> Loading roles...</div>';
    try {
      const res = await fetch('/api/ui/guild-roles?server_id=' + encodeURIComponent(serverId) + '&guild_id=' + encodeURIComponent(guildId));
      const data = await res.json();
      list.innerHTML = '';
      if (!data.ok || !Array.isArray(data.roles) || data.roles.length === 0) {
        const msg = document.createElement('div');
        msg.style.cssText = 'padding:8px 10px;color:var(--text-muted);font-size:12.5px;';
        msg.textContent = data.error || 'No assignable roles found in this server';
        list.appendChild(msg);
        return;
      }
      data.roles.forEach(function (role) {
        const row = document.createElement('label');
        row.className = 'rc-role-opt';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = String(role.id);
        cb.addEventListener('change', updateRoleSelectionLabel);
        const dot = document.createElement('span');
        const hex = role.color ? ('#' + Number(role.color).toString(16).padStart(6, '0')) : '#8b93a7';
        dot.style.cssText = 'width:9px;height:9px;border-radius:50%;flex-shrink:0;background:' + hex + ';';
        const txt = document.createElement('span');
        txt.textContent = role.name || String(role.id);
        row.appendChild(cb);
        row.appendChild(dot);
        row.appendChild(txt);
        list.appendChild(row);
      });
    } catch (e) {
      list.innerHTML = '<div style="padding:8px 10px;color:var(--danger);font-size:12.5px;">Failed to load roles</div>';
    }
  }

  function onPullTargetChange() {
    const sel = document.getElementById('rcPullTargetSelect');
    const customWrap = document.getElementById('rcPullCustomGuildWrap');
    const roleWrap = document.getElementById('rcPullRoleWrap');
    if (roleWrap) roleWrap.classList.remove('open');
    if (sel && customWrap) {
      customWrap.style.display = sel.value === '__custom__' ? 'block' : 'none';
    }
    refreshPullRoles();
  }

  async function refreshPullServers() {
    const serverId = document.getElementById('rcPullSourceId')?.value || '';
    const sel = document.getElementById('rcPullTargetSelect');
    const inviteBtn = document.getElementById('rcPullInviteBtn');
    if (!sel) return;
    sel.innerHTML = '<option value="">Loading servers...</option>';
    try {
      const res = await fetch('/api/ui/bot-guilds?server_id=' + encodeURIComponent(serverId));
      const data = await res.json();
      if (inviteBtn) {
        if (data.inviteUrl) {
          inviteBtn.href = data.inviteUrl;
          inviteBtn.style.opacity = '1';
          inviteBtn.style.pointerEvents = 'auto';
        } else {
          inviteBtn.href = '#';
          inviteBtn.style.opacity = '0.5';
        }
      }
      const defGuild = data.defaultGuildId || pullDefaultGuild;
      sel.innerHTML = '';
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Select a server';
      sel.appendChild(placeholder);

      const seen = new Set();
      if (Array.isArray(data.guilds)) {
        data.guilds.forEach(function (g) {
          const gid = String(g.id || '');
          if (!gid) return;
          seen.add(gid);
          const opt = document.createElement('option');
          opt.value = gid;
          opt.textContent = g.name + (gid === defGuild ? ' (Current)' : '') + ' — ' + gid;
          sel.appendChild(opt);
        });
      }
      if (defGuild && !seen.has(defGuild)) {
        const opt = document.createElement('option');
        opt.value = defGuild;
        opt.textContent = 'Current Server — ' + defGuild;
        sel.appendChild(opt);
      }
      const customOpt = document.createElement('option');
      customOpt.value = '__custom__';
      customOpt.textContent = 'Enter Guild ID manually...';
      sel.appendChild(customOpt);

      if (!data.ok && data.error) {
        toast('error', data.error);
      }
      onPullTargetChange();
    } catch (e) {
      sel.innerHTML = '<option value="">Select a server</option><option value="__custom__">Enter Guild ID manually...</option>';
      toast('error', 'Failed to load bot servers');
      onPullTargetChange();
    }
  }

  function openPullModal(serverId, _serverName, defaultGuildId) {
    cancelPullPoll();
    pullDefaultGuild = String(defaultGuildId || '');
    const srcInp = document.getElementById('rcPullSourceId');
    const customWrap = document.getElementById('rcPullCustomGuildWrap');
    const customInp = document.getElementById('rcPullCustomGuild');
    const limitInp = document.getElementById('rcPullLimit');
    const delayInp = document.getElementById('rcPullDelayInput');
    const delaySlider = document.getElementById('rcPullDelaySlider');
    const dupesInp = document.getElementById('rcPullPreventDupes');
    const progBox = document.getElementById('rcPullProgressBox');
    const progBar = document.getElementById('rcPullProgressBar');
    const progPct = document.getElementById('rcPullProgressPct');
    const progText = document.getElementById('rcPullProgressText');
    const startBtn = document.getElementById('rcStartPullBtn');
    const roleWrap = document.getElementById('rcPullRoleWrap');

    if (srcInp) srcInp.value = String(serverId || '');
    if (customWrap) customWrap.style.display = 'none';
    if (customInp) customInp.value = '';
    if (limitInp) limitInp.value = '';
    if (delayInp) delayInp.value = '0';
    if (delaySlider) delaySlider.value = '0';
    if (dupesInp) dupesInp.checked = false;
    if (roleWrap) roleWrap.classList.remove('open');
    if (progBox) progBox.style.display = 'none';
    if (progBar) progBar.style.width = '0%';
    if (progPct) progPct.textContent = '0%';
    if (progText) progText.textContent = 'Starting pull...';
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.innerHTML = 'Start Pulling';
    }

    openModal('rcPullMembersModal');
    refreshPullServers();
  }

  async function startPullJob() {
    cancelPullPoll();
    const serverId = Number(document.getElementById('rcPullSourceId')?.value || 0);
    const targetGuildId = getSelectedPullGuildId();
    if (!/^\d{17,20}$/.test(targetGuildId)) {
      toast('error', 'Please select a valid destination Discord server.');
      return;
    }

    const roleIds = [];
    document.querySelectorAll('#rcPullRoleList input[type="checkbox"]:checked').forEach(function (cb) {
      if (cb.value) roleIds.push(cb.value);
    });

    const limitVal = document.getElementById('rcPullLimit')?.value || '';
    const delayVal = Number(document.getElementById('rcPullDelayInput')?.value || 0);
    const preventDuplicates = Boolean(document.getElementById('rcPullPreventDupes')?.checked);

    const startBtn = document.getElementById('rcStartPullBtn');
    const progBox = document.getElementById('rcPullProgressBox');
    const progBar = document.getElementById('rcPullProgressBar');
    const progPct = document.getElementById('rcPullProgressPct');
    const progText = document.getElementById('rcPullProgressText');

    if (startBtn) {
      startBtn.disabled = true;
      startBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Pulling...';
    }
    if (progBox) progBox.style.display = 'block';
    if (progBar) progBar.style.width = '4%';
    if (progPct) progPct.textContent = '0%';
    if (progText) progText.textContent = 'Starting pull job...';

    try {
      const res = await fetch('/api/ui/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          server_id: serverId,
          target_guild_id: targetGuildId,
          role_ids: roleIds,
          limit: limitVal ? Number(limitVal) : null,
          delay_seconds: delayVal,
          prevent_duplicates: preventDuplicates
        })
      });
      const data = await res.json();
      if (!data.ok || !data.job_id) {
        toast('error', data.error || 'Pull failed to start');
        if (progText) progText.textContent = data.error || 'Pull failed';
        if (startBtn) {
          startBtn.disabled = false;
          startBtn.innerHTML = 'Start Pulling';
        }
        return;
      }

      const jobId = data.job_id;
      // Redirect straight to dedicated full-page live pull console
      window.location.href = '/dashboard/pull/' + encodeURIComponent(jobId);
      return;
      const escHtml = function (s) {
        return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
      };
      pullPollTimer = setInterval(async function () {
        try {
          const sr = await fetch('/api/ui/pull-status?job_id=' + encodeURIComponent(jobId) + '&_t=' + Date.now(), { cache: 'no-store' });
          const st = await sr.json();
          const pct = st.total > 0 ? Math.min(100, Math.round((st.processed / st.total) * 100)) : (st.done ? 100 : 0);
          if (progBar) progBar.style.width = Math.max(4, pct) + '%';
          if (progPct) progPct.textContent = pct + '%';
          if (progText) {
            progText.textContent = 'Restored ' + (st.restored || 0) + ' / ' + (st.total || 0) + (st.skipped ? ' (' + st.skipped + ' skipped)' : '') + (st.max_guilds ? ' • ' + st.max_guilds + ' max-100' : '');
          }
          const cAdded = document.getElementById('pmAdded');
          const cSkip = document.getElementById('pmSkip');
          const cMax = document.getElementById('pmMax');
          const cDeauth = document.getElementById('pmDeauth');
          const cFail = document.getElementById('pmFail');
          if (cAdded) cAdded.textContent = st.restored || 0;
          if (cSkip) cSkip.textContent = st.skipped || 0;
          if (cMax) cMax.textContent = st.max_guilds || 0;
          if (cDeauth) cDeauth.textContent = st.deauthorized || 0;
          if (cFail) cFail.textContent = st.failed || 0;
          const con = document.getElementById('rcPullConsole');
          if (con && Array.isArray(st.logs) && st.logs.length) {
            con.innerHTML = st.logs.map(function (l) {
              const col = l.t === 'added' ? '#86efac' : l.t === 'skip' ? '#fcd34d' : l.t === 'max' ? '#fb923c' : '#f87171';
              const tag = l.t === 'added' ? 'ADDED' : l.t === 'skip' ? 'SKIP' : l.t === 'max' ? 'MAX 100' : l.t === 'deauth' ? 'DEAUTH' : 'FAIL';
              return '<div><span style="color:' + col + ';font-weight:700;">[' + tag + ']</span> <span style="color:#e5eae7;">' + escHtml(l.u) + '</span> <span style="color:#5c6861;">(' + escHtml(l.id) + ')</span> &mdash; ' + escHtml(l.msg) + '</div>';
            }).join('');
            con.scrollTop = con.scrollHeight;
          }
          if (st.done) {
            cancelPullPoll();
            if (startBtn) {
              startBtn.disabled = false;
              startBtn.innerHTML = 'Start Pulling';
            }
            if (st.ok) {
              if (progBar) progBar.style.width = '100%';
              if (progPct) progPct.textContent = '100%';
              toast('success', 'Pulled ' + st.restored + ' / ' + st.total + ' members' + (st.skipped ? ', ' + st.skipped + ' already present' : '') + (st.max_guilds ? ', ' + st.max_guilds + ' max 100 servers' : '') + (st.deauthorized ? ', ' + st.deauthorized + ' deauthorized' : ''));
            } else {
              toast('error', st.error || 'Pull finished with errors');
            }
          }
        } catch (err) {
          cancelPullPoll();
          if (startBtn) {
            startBtn.disabled = false;
            startBtn.innerHTML = 'Start Pulling';
          }
        }
      }, 900);
    } catch (e) {
      toast('error', 'Request failed');
      if (startBtn) {
        startBtn.disabled = false;
        startBtn.innerHTML = 'Start Pulling';
      }
    }
  }

  function updatePullEstimate() {
    const label = document.getElementById('rcPullEstLabel');
    if (!label) return;
    const delay = Math.max(0, Number(document.getElementById('rcPullDelayInput')?.value || 0));
    const limitVal = Number(document.getElementById('rcPullLimit')?.value || 0);
    if (delay <= 0) {
      label.textContent = limitVal > 0
        ? 'Estimated rate: instant burst for up to ' + limitVal + ' members (respects Discord API limits)'
        : 'Estimated rate: instant burst (respects Discord API limits)';
      return;
    }
    const count = limitVal > 0 ? limitVal : 100;
    const totalSec = Math.round(count * (delay + 0.15));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    const estStr = (min > 0 ? min + 'm ' : '') + sec + 's';
    label.textContent = limitVal > 0
      ? 'Estimated duration for ' + count + ' members at ' + delay + 's delay: ~' + estStr
      : 'Pacing: ' + delay + 's delay (~' + estStr + ' per 100 members)';
  }

  document.addEventListener('DOMContentLoaded', function () {
    // Sidebar collapse preference
    if (localStorage.getItem('rc_sidebar_collapsed') === '1' && window.innerWidth > 960) {
      document.body.classList.add('rc-sidebar-collapsed');
    }

    const collapseBtn = document.getElementById('rcSidebarCollapse');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', function () {
        document.body.classList.toggle('rc-sidebar-collapsed');
        const collapsed = document.body.classList.contains('rc-sidebar-collapsed');
        localStorage.setItem('rc_sidebar_collapsed', collapsed ? '1' : '0');
        const ico = collapseBtn.querySelector('i');
        if (ico) ico.className = collapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
      });
    }

    // Members accordion
    document.querySelectorAll('[data-accordion-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const target = document.getElementById(btn.getAttribute('data-accordion-toggle'));
        if (target) target.classList.toggle('open');
      });
    });

    // Dropdowns
    document.addEventListener('click', function (e) {
      const toggle = e.target.closest('[data-dropdown-toggle]');
      if (toggle) {
        e.preventDefault();
        e.stopPropagation();
        const wrap = toggle.closest('.rc-dropdown');
        document.querySelectorAll('.rc-dropdown.open').forEach(function (d) {
          if (d !== wrap) d.classList.remove('open');
        });
        if (wrap) wrap.classList.toggle('open');
        return;
      }
      if (!e.target.closest('.rc-dropdown')) {
        document.querySelectorAll('.rc-dropdown.open').forEach(function (d) {
          d.classList.remove('open');
        });
      }
      if (!e.target.closest('.rc-role-multi')) {
        document.querySelectorAll('.rc-role-multi.open').forEach(function (r) {
          r.classList.remove('open');
        });
      }
    });

    const customGuildInp = document.getElementById('rcPullCustomGuild');
    if (customGuildInp) {
      let guildDebounce = null;
      customGuildInp.addEventListener('input', function () {
        clearTimeout(guildDebounce);
        guildDebounce = setTimeout(function () {
          if (/^\d{17,20}$/.test(customGuildInp.value.trim())) {
            refreshPullRoles();
          }
        }, 400);
      });
    }

    // Modals
    document.querySelectorAll('[data-modal-open]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openModal(btn.getAttribute('data-modal-open'));
      });
    });
    document.querySelectorAll('[data-modal-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const b = btn.closest('.rc-modal-backdrop');
        if (b) b.classList.remove('open');
      });
    });
    document.querySelectorAll('.rc-modal-backdrop').forEach(function (b) {
      b.addEventListener('click', function (e) {
        if (e.target === b) b.classList.remove('open');
      });
    });

    // Command Palette (Ctrl+K / Cmd+K)
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const modal = document.getElementById('rcCommandPalette');
        if (modal) {
          modal.classList.toggle('open');
          const inp = document.getElementById('rcCmdInput');
          if (inp && modal.classList.contains('open')) {
            inp.value = '';
            inp.dispatchEvent(new Event('input'));
            setTimeout(function () { inp.focus(); }, 30);
          }
        }
      }
      if (e.key === 'Escape') {
        document.querySelectorAll('.rc-modal-backdrop.open').forEach(function (m) {
          m.classList.remove('open');
        });
      }
    });

    const cmdInp = document.getElementById('rcCmdInput');
    if (cmdInp) {
      cmdInp.addEventListener('input', function () {
        const q = cmdInp.value.toLowerCase().trim();
        document.querySelectorAll('#rcCmdList .rc-cmd-item').forEach(function (item) {
          item.style.display = item.innerText.toLowerCase().indexOf(q) !== -1 ? 'flex' : 'none';
        });
      });
    }

    // Mobile drawer
    const sidebar = document.getElementById('rcSidebar');
    const backdrop = document.getElementById('rcSidebarBackdrop');
    document.querySelectorAll('[data-sidebar-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (sidebar) sidebar.classList.toggle('open');
        if (backdrop) backdrop.classList.toggle('open');
      });
    });
    if (backdrop) {
      backdrop.addEventListener('click', function () {
        if (sidebar) sidebar.classList.remove('open');
        backdrop.classList.remove('open');
      });
    }

    const pullLimitEl = document.getElementById('rcPullLimit');
    const pullDelayEl = document.getElementById('rcPullDelayInput');
    if (pullLimitEl) pullLimitEl.addEventListener('input', updatePullEstimate);
    if (pullDelayEl) pullDelayEl.addEventListener('input', updatePullEstimate);

    // Live table search
    document.querySelectorAll('[data-table-search]').forEach(function (inp) {
      const table = document.getElementById(inp.getAttribute('data-table-search'));
      if (!table) return;
      inp.addEventListener('input', function () {
        const q = inp.value.toLowerCase().trim();
        table.querySelectorAll('tbody tr').forEach(function (row) {
          row.style.display = row.innerText.toLowerCase().indexOf(q) !== -1 ? '' : 'none';
        });
      });
    });

    // Motion & reveal observer (respects prefers-reduced-motion)
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const revealEls = document.querySelectorAll('.rc-reveal');
    function animateCountUp(el) {
      if (el.getAttribute('data-counted')) return;
      el.setAttribute('data-counted', '1');
      const target = Number(el.getAttribute('data-count-up') || 0);
      if (!Number.isFinite(target) || target <= 0 || reduceMotion) {
        el.textContent = target.toLocaleString();
        return;
      }
      const start = performance.now();
      const dur = 850;
      function frame(now) {
        const t = Math.min(1, (now - start) / dur);
        const eased = 1 - Math.pow(1 - t, 3);
        el.textContent = Math.round(target * eased).toLocaleString();
        if (t < 1) requestAnimationFrame(frame);
        else el.textContent = target.toLocaleString();
      }
      requestAnimationFrame(frame);
    }

    if (revealEls.length) {
      function showReveal(el) {
        el.classList.add('is-visible');
        el.querySelectorAll('[data-count-up]').forEach(animateCountUp);
      }
      if (reduceMotion || typeof IntersectionObserver === 'undefined') {
        revealEls.forEach(showReveal);
      } else {
        const obs = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            showReveal(entry.target);
            obs.unobserve(entry.target);
          });
        }, { threshold: 0.05 });
        revealEls.forEach(function (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top < (window.innerHeight || 900) * 1.15) showReveal(el);
          else obs.observe(el);
        });
        // Safety fallback so scrolled content never remains hidden
        setTimeout(function () {
          revealEls.forEach(function (el) {
            const rect = el.getBoundingClientRect();
            if (rect.top < (window.innerHeight || 900) * 1.3) showReveal(el);
          });
        }, 700);
      }
    }

    // Landing 3-step interactive workflow accordion
    const stepsWrap = document.getElementById('rcLandingSteps');
    const previewWrap = document.getElementById('rcWorkflowPreview');
    if (stepsWrap && previewWrap) {
      const stepBtns = Array.from(stepsWrap.querySelectorAll('.rc-step-item'));
      const panes = Array.from(previewWrap.querySelectorAll('.rc-wf-pane'));
      let curStep = 0;
      let timer = null;

      function setStep(idx) {
        curStep = idx;
        stepBtns.forEach(function (b, i) {
          const active = i === idx;
          b.classList.toggle('active', active);
          const ico = b.querySelector('.rc-step-head i');
          if (ico) ico.className = active ? 'fas fa-chevron-up' : 'fas fa-chevron-down';
          const bar = b.querySelector('.rc-step-bar');
          if (bar) {
            bar.style.animation = 'none';
            void bar.offsetWidth;
            bar.style.animation = active && !reduceMotion ? 'rcStepFill 5.5s linear forwards' : 'none';
          }
        });
        panes.forEach(function (p, i) {
          p.classList.toggle('active', i === idx);
        });
      }

      stepBtns.forEach(function (btn, idx) {
        btn.addEventListener('click', function () {
          setStep(idx);
          if (timer) clearInterval(timer);
          if (!reduceMotion) {
            timer = setInterval(function () { setStep((curStep + 1) % stepBtns.length); }, 5500);
          }
        });
      });

      setStep(0);
      if (!reduceMotion) {
        timer = setInterval(function () { setStep((curStep + 1) % stepBtns.length); }, 5500);
        stepsWrap.addEventListener('mouseenter', function () { if (timer) { clearInterval(timer); timer = null; } });
        stepsWrap.addEventListener('mouseleave', function () {
          if (!timer) timer = setInterval(function () { setStep((curStep + 1) % stepBtns.length); }, 5500);
        });
      }
    }

    // Landing 4-tab Security explorer
    const secTabs = document.getElementById('rcLandingSecTabs');
    const secStage = document.getElementById('rcLandingSecStage');
    if (secTabs && secStage) {
      const tabBtns = Array.from(secTabs.querySelectorAll('.rc-sec-tab'));
      const tabPanes = Array.from(secStage.querySelectorAll('.rc-sec-pane'));
      tabBtns.forEach(function (btn) {
        btn.addEventListener('click', function () {
          const target = btn.getAttribute('data-sec');
          tabBtns.forEach(function (b) { b.classList.toggle('active', b === btn); });
          tabPanes.forEach(function (p) { p.classList.toggle('active', p.getAttribute('data-sec-pane') === target); });
        });
      });
    }

    // Landing FAQ accordion
    const faqList = document.getElementById('rcFaqList');
    if (faqList) {
      faqList.querySelectorAll('.rc-faq-q').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const item = btn.closest('.rc-faq-item');
          const wasOpen = item.classList.contains('open');
          faqList.querySelectorAll('.rc-faq-item').forEach(function (it) { it.classList.remove('open'); });
          if (!wasOpen) item.classList.add('open');
        });
      });
    }

    // Interactive Dashboard SVG Chart Crosshair + Tooltip
    document.querySelectorAll('.rc-chart-interactive[data-chart-pts]').forEach(function (wrap) {
      let pts = [];
      try { pts = JSON.parse(wrap.getAttribute('data-chart-pts') || '[]'); } catch { pts = []; }
      const svg = wrap.querySelector('svg');
      const guide = wrap.querySelector('.rc-chart-guide');
      const dot = wrap.querySelector('.rc-chart-dot-active');
      const tip = wrap.querySelector('.rc-chart-tooltip');
      if (!svg || !pts.length || !guide || !dot || !tip) return;

      wrap.addEventListener('mousemove', function (e) {
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return;
        const vbW = 760;
        const vbH = 210;
        const mouseX = ((e.clientX - rect.left) / rect.width) * vbW;
        let closest = pts[0];
        let bestDist = Infinity;
        for (let i = 0; i < pts.length; i++) {
          const d = Math.abs(pts[i].x - mouseX);
          if (d < bestDist) {
            bestDist = d;
            closest = pts[i];
          }
        }
        guide.setAttribute('x1', String(closest.x));
        guide.setAttribute('x2', String(closest.x));
        guide.setAttribute('opacity', '1');
        dot.setAttribute('cx', String(closest.x));
        dot.setAttribute('cy', String(closest.y));
        dot.setAttribute('opacity', '1');

        const pxX = (closest.x / vbW) * rect.width;
        const pxY = (closest.y / vbH) * rect.height;
        tip.hidden = false;
        tip.textContent = closest.label + ': ' + Number(closest.count || 0).toLocaleString() + ' stored';
        tip.style.left = Math.max(44, Math.min(rect.width - 44, pxX)) + 'px';
        tip.style.top = Math.max(8, pxY - 38) + 'px';
      });

      wrap.addEventListener('mouseleave', function () {
        guide.setAttribute('opacity', '0');
        dot.setAttribute('opacity', '0');
        tip.hidden = true;
      });
    });
  });

  return {
    toast: toast,
    popup: popup,
    openModal: openModal,
    closeModal: closeModal,
    copyText: copyText,
    toggleEye: toggleEye,
    toggleTheme: toggleTheme,
    exportTableCsv: exportTableCsv,
    openPullModal: openPullModal,
    pullServer: openPullModal,
    refreshPullServers: refreshPullServers,
    refreshPullRoles: refreshPullRoles,
    onPullTargetChange: onPullTargetChange,
    updateRoleSelectionLabel: updateRoleSelectionLabel,
    updatePullEstimate: updatePullEstimate,
    startPullJob: startPullJob,
    cancelPullPoll: cancelPullPoll
  };
})();


/* Chart.js Smooth Mint Area Chart for Obsidian Dashboard */
(function () {
  function initMintChart() {
    var wrap = document.querySelector('[data-rc-chart-wrap]');
    if (!wrap) return;
    var canvas = document.getElementById('rcDashChart');
    var fallback = wrap.querySelector('.rc-chart-fallback');
    if (!canvas || typeof window.Chart === 'undefined') {
      if (canvas) canvas.style.display = 'none';
      return;
    }

    var rawSeries = [];
    try {
      rawSeries = JSON.parse(wrap.getAttribute('data-chart-series') || '[]');
    } catch (e) {
      rawSeries = [];
    }
    if (!rawSeries.length) {
      canvas.style.display = 'none';
      return;
    }

    if (fallback) fallback.style.display = 'none';
    canvas.style.display = 'block';

    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    var mintStroke = isLight ? '#10b981' : '#86efac';
    var tickColor = isLight ? '#64748b' : '#5e6862';

    var ctx = canvas.getContext('2d');
    var grad = ctx.createLinearGradient(0, 0, 0, 240);
    grad.addColorStop(0, isLight ? 'rgba(16, 185, 129, 0.28)' : 'rgba(134, 239, 172, 0.32)');
    grad.addColorStop(1, isLight ? 'rgba(16, 185, 129, 0.00)' : 'rgba(134, 239, 172, 0.00)');

    new window.Chart(ctx, {
      type: 'line',
      data: {
        labels: rawSeries.map(function (p) { return p.label; }),
        datasets: [{
          label: 'Members',
          data: rawSeries.map(function (p) { return Number(p.count || 0); }),
          borderColor: mintStroke,
          backgroundColor: grad,
          borderWidth: 2,
          fill: true,
          tension: 0.42,
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: mintStroke,
          pointHoverBorderColor: isLight ? '#ffffff' : '#030404',
          pointHoverBorderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isLight ? '#ffffff' : '#0c100e',
            titleColor: isLight ? '#0f172a' : '#f5f7f6',
            bodyColor: mintStroke,
            borderColor: isLight ? 'rgba(15,23,42,0.12)' : '#222b26',
            borderWidth: 1,
            padding: 10,
            cornerRadius: 9,
            displayColors: false
          }
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: tickColor,
              font: { size: 11, family: 'Inter, sans-serif' },
              maxRotation: 0,
              autoSkipPadding: 22
            }
          },
          y: {
            beginAtZero: true,
            grid: {
              color: isLight ? 'rgba(15,23,42,0.05)' : 'rgba(255,255,255,0.03)',
              drawTicks: false
            },
            border: { display: false },
            ticks: {
              color: tickColor,
              font: { size: 11, family: 'Inter, sans-serif' },
              precision: 0,
              padding: 8
            }
          }
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMintChart);
  } else {
    initMintChart();
  }
})();


/* Obsidian Scroll Reveal (safe progressive enhancement) */
(function () {
  function initObsidianMotion() {
    var nodes = document.querySelectorAll('.rc-ob-reveal');
    if (!nodes.length) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach(function (n) { n.classList.add('is-visible'); });
      return;
    }
    if (typeof IntersectionObserver === 'undefined') {
      nodes.forEach(function (n) { n.classList.add('is-visible'); });
      return;
    }

    document.documentElement.classList.add('rc-js-anim');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -32px 0px' });

    nodes.forEach(function (n) {
      var rect = n.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        n.classList.add('is-visible');
      } else {
        io.observe(n);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initObsidianMotion);
  } else {
    initObsidianMotion();
  }
})();
