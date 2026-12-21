import { esc, csrfField } from './security.mjs';
import { appPath, appUrl, pageHead } from './views.mjs';

export const ADMIN_LTC_ADDRESS = 'LbmwwCBoiuYuRwXqELLxx12p8SGvhvTp3V';
export const PLATFORM_FEE_RATE = 0.13;
export const MIN_SELL_MEMBERS = 100;

export const DEMO_LISTING = {
  id: 0,
  owner: 'revcord-demo',
  server_id: 0,
  server_name: 'RevCord Demo Vault',
  guildid: '000000000000000000',
  title: 'Active Gaming & Chill Community (DEMO)',
  category: 'Gaming',
  price_per_100: 1.5,
  min_qty: 100,
  auth_count: 250,
  status: 'active',
  is_demo: true,
};

export const MARKET_CATEGORIES = [
  'All',
  'Gaming',
  'Social Media',
  'Shop Members',
  'Crypto',
  'Community',
  'Other',
];

export function isValidLtcAddress(addr) {
  const s = String(addr || '').trim();
  return /^(L|M)[a-km-zA-HJ-NP-Z1-9]{25,35}$/.test(s) || /^ltc1[a-z0-9]{20,80}$/i.test(s);
}

function getNextFridayMs() {
  const now = new Date();
  const target = new Date(now);
  target.setUTCHours(18, 0, 0, 0);
  const day = target.getUTCDay(); // 5 = Friday
  let diff = (5 - day + 7) % 7;
  if (diff === 0 && target.getTime() <= now.getTime()) diff = 7;
  target.setUTCDate(target.getUTCDate() + diff);
  return target.getTime();
}

export function renderSellerMarketView(cfg, sess, user, { servers, listings, sales, payouts }) {
  const balance = Number(user.market_balance || 0);
  const payoutAddr = String(user.ltc_payout_address || '').trim();
  const nextFridayMs = getNextFridayMs();
  const eligibleServers = (servers || []).filter((s) => Number(s.auth_count || 0) >= MIN_SELL_MEMBERS);

  return `
  <!-- How It Works -->
  <div class="rc-card" style="margin-bottom:14px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;">
      <div>
        <h2 class="rc-card-title" style="margin-bottom:6px;">How Member Marketplace Works</h2>
        <p class="rc-card-sub" style="margin:0 0 8px;">List servers with at least <strong style="color:var(--mint);">${MIN_SELL_MEMBERS}+ authorized members</strong>. Buyers pay directly in LTC to the platform escrow wallet. After order approval, <strong style="color:var(--mint);">87%</strong> is credited to your balance (<strong style="color:var(--text-primary);">13%</strong> platform fee).</p>
        <p class="rc-card-sub" style="margin:0;">Weekly LTC payouts are sent every <strong>Friday</strong> to your saved Litecoin address.</p>
      </div>
      <a href="${esc(appPath(cfg, '/market'))}" target="_blank" class="rc-btn rc-btn-ghost rc-btn-sm">
        <i class="fas fa-store"></i> View Live Marketplace
      </a>
    </div>
  </div>

  <!-- Balance + Next Payout Countdown -->
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-bottom:16px;">
    <div class="rc-ob-panel">
      <div class="rc-ob-panel-title" style="margin-bottom:10px;">Your Market Balance</div>
      <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:8px;">
        <i class="fas fa-coins" style="color:var(--mint);font-size:20px;"></i>
        <span style="font-size:32px;font-weight:800;letter-spacing:-0.03em;color:var(--text-primary);">$${balance.toFixed(2)}</span>
      </div>
      <div style="font-size:12px;color:var(--text-muted);">
        Payout wallet: ${
          payoutAddr
            ? `<code style="color:var(--mint);">${esc(payoutAddr.slice(0, 10))}...${esc(payoutAddr.slice(-6))}</code>`
            : `<span style="color:#fbbf24;">Not set yet — click Set Payout Address</span>`
        }
      </div>
    </div>

    <div class="rc-ob-panel">
      <div class="rc-ob-panel-title" style="margin-bottom:10px;">Next Payout In</div>
      <div id="rcPayoutTimer" data-target="${nextFridayMs}" style="font-size:28px;font-weight:800;letter-spacing:-0.03em;color:var(--mint);font-family:'JetBrains Mono',monospace;text-align:center;padding:4px 0 10px;">
        Calculating...
      </div>
      <div style="padding:10px 12px;border-radius:10px;border:1px dashed rgba(251,191,36,0.45);background:rgba(251,191,36,0.06);font-size:12px;color:#fcd34d;">
        Payouts are processed weekly in LTC every Friday after admin verification. Keep your Litecoin address accurate.
      </div>
    </div>
  </div>

  <!-- Action Bar -->
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:16px;">
    <div style="display:flex;gap:10px;flex-wrap:wrap;">
      <button type="button" class="rc-btn rc-btn-mint" data-modal-open="rcSellMembersModal">
        <i class="fas fa-tag"></i> Sell Members
      </button>
      <button type="button" class="rc-btn rc-btn-ghost" data-modal-open="rcPayoutAddrModal">
        <i class="fas fa-wallet"></i> Set payout address
      </button>
      <a href="${esc(appPath(cfg, '/dashboard/market/ledger'))}" class="rc-btn rc-btn-ghost">
        <i class="fas fa-book"></i> Sales &amp; Payout Ledger
      </a>
    </div>
    <div style="font-size:12.5px;color:var(--text-muted);">
      Eligible servers (&ge;${MIN_SELL_MEMBERS} auth): <strong style="color:var(--text-primary);">${eligibleServers.length}</strong> &middot; Fee: <strong style="color:var(--mint);">13%</strong>
    </div>
  </div>

  <!-- Listings Table -->
  <div class="rc-card" style="padding:0;margin-bottom:16px;">
    <div style="padding:16px 20px;border-bottom:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center;">
      <strong style="font-size:14.5px;">Your Marketplace Listings</strong>
      <span style="font-size:12px;color:var(--text-muted);">${listings.length} total</span>
    </div>
    <div class="rc-table-wrap">
      <table class="rc-table">
        <thead>
          <tr>
            <th>Product Title</th>
            <th>Category</th>
            <th>Price / 100</th>
            <th>Stock</th>
            <th>Status</th>
            <th>Checkout Link</th>
            <th style="text-align:right;">Action</th>
          </tr>
        </thead>
        <tbody>
          ${
            listings.length === 0
              ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:34px 14px;">No listings yet. You need at least <strong>${MIN_SELL_MEMBERS} authorized members</strong> in a server to list on the marketplace.</td></tr>`
              : listings
                  .map((l) => {
                    const checkoutUrl = appUrl(cfg, `/market/checkout/${l.id}`);
                    return `<tr>
                      <td><strong>${esc(l.title)}</strong><div style="font-size:11.5px;color:var(--text-muted);">${esc(l.server_name || 'Server #' + l.server_id)}</div></td>
                      <td><span class="rc-badge rc-badge-neutral">${esc(l.category)}</span></td>
                      <td><strong style="color:var(--mint);">$${Number(l.price_per_100).toFixed(2)}</strong></td>
                      <td>${Number(l.auth_count || 0)} auth</td>
                      <td><span class="rc-badge ${l.status === 'active' ? 'rc-badge-blue' : 'rc-badge-neutral'}">${esc(l.status)}</span></td>
                      <td>
                        <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick='RevCord.copyText(${JSON.stringify(checkoutUrl)})'>
                          <i class="far fa-copy"></i> Copy Link
                        </button>
                      </td>
                      <td style="text-align:right;">
                        <form method="post" style="display:inline-flex;gap:6px;">
                          ${csrfField(sess)}
                          <button type="submit" name="toggle_listing" value="${l.id}" class="rc-btn rc-btn-ghost rc-btn-sm">${l.status === 'active' ? 'Pause' : 'Resume'}</button>
                          <button type="submit" name="delete_listing" value="${l.id}" class="rc-btn rc-btn-danger-outline rc-btn-sm" onclick="return confirm('Remove this listing?')">Delete</button>
                        </form>
                      </td>
                    </tr>`;
                  })
                  .join('')
          }
        </tbody>
      </table>
    </div>
  </div>

  <!-- Clean Ledger CTA Card (replaces cramped inline tables) -->
  <div class="rc-card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;padding:20px 22px;">
    <div style="display:flex;align-items:center;gap:14px;">
      <span class="rc-ob-stat-chip" style="width:40px;height:40px;font-size:16px;"><i class="fas fa-book"></i></span>
      <div>
        <div style="font-size:15px;font-weight:600;color:var(--text-primary);">Recent Sales &amp; Payout History</div>
        <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
          ${sales.length} sale${sales.length === 1 ? '' : 's'} &middot; ${payouts.length} payout${payouts.length === 1 ? '' : 's'} &mdash; view your full immutable ledger copy &amp; export CSV.
        </div>
      </div>
    </div>
    <a href="${esc(appPath(cfg, '/dashboard/market/ledger'))}" class="rc-btn rc-btn-mint">
      Open Ledger &rarr;
    </a>
  </div>

  <!-- Sell Members Modal -->
  <div id="rcSellMembersModal" class="rc-modal-backdrop">
    <div class="rc-modal" style="max-width:480px;">
      <div class="rc-modal-head">
        <h3>Sell Members</h3>
        <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
      </div>
      <div style="padding:12px 14px;border-radius:10px;border:1px dashed rgba(251,191,36,0.45);background:rgba(251,191,36,0.06);font-size:12.5px;color:#fcd34d;margin-bottom:16px;">
        <strong>Rules:</strong> Minimum <strong>${MIN_SELL_MEMBERS} authorized members</strong> required to list. NSFW/18+ servers are strictly prohibited. Platform takes a <strong>13% fee</strong>; you keep <strong>87%</strong>.
      </div>
      <form method="post">
        ${csrfField(sess)}
        <div class="rc-form-group">
          <label class="rc-label">Select Server</label>
          <select name="server_id" class="rc-select" required>
            <option value="">Select a server...</option>
            ${(servers || [])
              .map((s) => {
                const cnt = Number(s.auth_count || 0);
                const ok = cnt >= MIN_SELL_MEMBERS;
                return `<option value="${s.id}" ${ok ? '' : 'disabled'}>${esc(s.name)} (${cnt} authorized${ok ? '' : ` — need ${MIN_SELL_MEMBERS}+`})</option>`;
              })
              .join('')}
          </select>
        </div>
        <div class="rc-form-group">
          <label class="rc-label">Category</label>
          <select name="category" class="rc-select">
            ${MARKET_CATEGORIES.filter((c) => c !== 'All').map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="rc-form-group">
          <label class="rc-label">Product Title</label>
          <input class="rc-input" name="title" placeholder="e.g. Active Gaming Community (Fresh Members)" maxlength="90" required>
        </div>
        <div class="rc-form-group">
          <label class="rc-label">Price per 100 members (USD)</label>
          <input id="rcSellPrice" class="rc-input" type="number" name="price_per_100" step="0.05" min="0.10" max="500" value="1.50" required oninput="var p=Number(this.value||0);document.getElementById('rcSellNetPreview').textContent='$'+(p*0.87).toFixed(2);">
          <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">You earn <strong id="rcSellNetPreview" style="color:var(--mint);">$1.31</strong> per 100 members after 13% fee.</div>
        </div>
        <button type="submit" name="create_listing" value="1" class="rc-btn rc-btn-mint" style="width:100%;">Submit Listing</button>
      </form>
    </div>
  </div>

  <!-- Payout Address Modal -->
  <div id="rcPayoutAddrModal" class="rc-modal-backdrop">
    <div class="rc-modal" style="max-width:440px;">
      <div class="rc-modal-head">
        <h3>Set LTC Payout Address</h3>
        <button type="button" class="rc-modal-close" data-modal-close>&times;</button>
      </div>
      <form method="post">
        ${csrfField(sess)}
        <div class="rc-form-group">
          <label class="rc-label">Litecoin (LTC) Wallet Address</label>
          <input class="rc-input rc-mono" name="ltc_payout_address" value="${esc(payoutAddr)}" placeholder="L... / M... / ltc1..." required>
          <div style="font-size:12px;color:var(--text-muted);margin-top:6px;">Weekly Friday payouts are sent to this address. Double-check before saving.</div>
        </div>
        <button type="submit" name="save_payout_address" value="1" class="rc-btn rc-btn-mint" style="width:100%;">Save Address</button>
      </form>
    </div>
  </div>

  <script>
    (function(){
      var el = document.getElementById('rcPayoutTimer');
      if (!el) return;
      var target = Number(el.getAttribute('data-target') || 0);
      function tick(){
        var diff = Math.max(0, target - Date.now());
        var d = Math.floor(diff / 86400000);
        var h = Math.floor((diff % 86400000) / 3600000);
        var m = Math.floor((diff % 3600000) / 60000);
        var s = Math.floor((diff % 60000) / 1000);
        el.textContent = d + 'd ' + h + 'h ' + m + 'm ' + s + 's';
      }
      tick();
      setInterval(tick, 1000);
    })();
  </script>`;
}

export function renderMarketLedgerView(cfg, user, { sales, payouts, filter = 'all' }) {
  const balance = Number(user.market_balance || 0);
  const totalEarned = (sales || [])
    .filter((o) => o.status === 'approved')
    .reduce((sum, o) => sum + Number(o.seller_net_usd || 0), 0);
  const totalPaid = (payouts || []).reduce((sum, p) => sum + Number(p.amount_usd || 0), 0);

  const saleEntries = (sales || []).map((o) => ({
    ts: String(o.approved_at || o.created_at || ''),
    kind: 'sale',
    ref: `Order #${o.id}`,
    detail: `${Number(o.quantity || 0)} members • Gross $${Number(o.gross_usd || 0).toFixed(2)} • Fee $${Number(o.fee_usd || 0).toFixed(2)}`,
    amount: Number(o.seller_net_usd || 0),
    sign: '+',
    status: o.status,
    tx: String(o.tx_hash || ''),
  }));

  const payoutEntries = (payouts || []).map((p) => ({
    ts: String(p.paid_at || ''),
    kind: 'payout',
    ref: `Payout #${p.id}`,
    detail: `Sent to ${String(p.ltc_address || '').slice(0, 10)}...${String(p.ltc_address || '').slice(-6)}`,
    amount: Number(p.amount_usd || 0),
    sign: '-',
    status: 'paid',
    tx: String(p.tx_hash || ''),
  }));

  let rows = [...saleEntries, ...payoutEntries].sort((a, b) => b.ts.localeCompare(a.ts));
  if (filter === 'sales') rows = rows.filter((r) => r.kind === 'sale');
  else if (filter === 'payouts') rows = rows.filter((r) => r.kind === 'payout');

  return `
  <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
    <a href="${esc(appPath(cfg, '/dashboard/market'))}" class="rc-btn rc-btn-ghost rc-btn-sm">&larr; Back to Sell Members</a>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <a href="${esc(appPath(cfg, '/dashboard/market/ledger?filter=all'))}" class="rc-btn rc-btn-sm ${filter === 'all' ? 'rc-btn-mint' : 'rc-btn-ghost'}" style="border-radius:999px;">All (${saleEntries.length + payoutEntries.length})</a>
      <a href="${esc(appPath(cfg, '/dashboard/market/ledger?filter=sales'))}" class="rc-btn rc-btn-sm ${filter === 'sales' ? 'rc-btn-mint' : 'rc-btn-ghost'}" style="border-radius:999px;">Sales (${saleEntries.length})</a>
      <a href="${esc(appPath(cfg, '/dashboard/market/ledger?filter=payouts'))}" class="rc-btn rc-btn-sm ${filter === 'payouts' ? 'rc-btn-mint' : 'rc-btn-ghost'}" style="border-radius:999px;">Payouts (${payoutEntries.length})</a>
      <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="RevCord.exportTableCsv('rcLedgerTable','revcord-ledger.csv')"><i class="fas fa-download"></i> CSV</button>
    </div>
  </div>

  <!-- 3 Ledger Summary Cards -->
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px;margin-bottom:16px;">
    <div class="rc-ob-stat-card" style="min-height:106px;">
      <div class="rc-ob-stat-head"><span class="rc-ob-stat-label">Total Earned (87% Net)</span><span class="rc-ob-stat-chip"><i class="fas fa-arrow-down"></i></span></div>
      <div class="rc-ob-stat-val" style="color:var(--mint);margin-top:10px;">$${totalEarned.toFixed(2)}</div>
    </div>
    <div class="rc-ob-stat-card" style="min-height:106px;">
      <div class="rc-ob-stat-head"><span class="rc-ob-stat-label">Total Paid Out</span><span class="rc-ob-stat-chip"><i class="fas fa-paper-plane"></i></span></div>
      <div class="rc-ob-stat-val" style="margin-top:10px;">$${totalPaid.toFixed(2)}</div>
    </div>
    <div class="rc-ob-stat-card" style="min-height:106px;">
      <div class="rc-ob-stat-head"><span class="rc-ob-stat-label">Available Balance</span><span class="rc-ob-stat-chip"><i class="fas fa-wallet"></i></span></div>
      <div class="rc-ob-stat-val" style="margin-top:10px;">$${balance.toFixed(2)}</div>
    </div>
  </div>

  <!-- Read-Only Ledger Copy Table -->
  <div class="rc-card" style="padding:0;">
    <div style="padding:16px 20px;border-bottom:1px solid var(--border-subtle);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <div>
        <strong style="font-size:15px;">Account Ledger</strong>
        <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">Read-only verified record scoped to your account (<strong>${esc(user.username)}</strong>).</div>
      </div>
      <span class="rc-badge rc-badge-blue"><i class="fas fa-lock" style="margin-right:4px;"></i> Verified Ledger</span>
    </div>
    <div class="rc-table-wrap">
      <table id="rcLedgerTable" class="rc-table">
        <thead>
          <tr>
            <th>Date (UTC)</th>
            <th>Type</th>
            <th>Reference</th>
            <th>Details</th>
            <th>Amount</th>
            <th>Status</th>
            <th style="text-align:right;">TXID</th>
          </tr>
        </thead>
        <tbody>
          ${
            rows.length === 0
              ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:44px 16px;">No ledger entries yet. Completed sales and weekly Friday LTC payouts appear here automatically.</td></tr>`
              : rows
                  .map(
                    (r) => `<tr>
                      <td class="rc-mono" style="font-size:12px;color:var(--text-secondary);white-space:nowrap;">${esc(r.ts.slice(0, 16) || '—')}</td>
                      <td>
                        <span class="rc-badge ${r.kind === 'sale' ? 'rc-badge-blue' : 'rc-badge-neutral'}">
                          ${r.kind === 'sale' ? 'SALE' : 'PAYOUT'}
                        </span>
                      </td>
                      <td><strong>${esc(r.ref)}</strong></td>
                      <td style="font-size:12.5px;color:var(--text-secondary);">${esc(r.detail)}</td>
                      <td style="font-family:'JetBrains Mono',monospace;font-weight:700;white-space:nowrap;color:${r.kind === 'sale' ? 'var(--mint)' : '#f87171'};">
                        ${r.sign}$${r.amount.toFixed(2)}
                      </td>
                      <td><span class="rc-badge ${r.status === 'approved' || r.status === 'paid' ? 'rc-badge-blue' : r.status === 'rejected' ? 'rc-badge-danger' : 'rc-badge-neutral'}">${esc(r.status)}</span></td>
                      <td style="text-align:right;">
                        ${
                          r.tx
                            ? `<button type="button" class="rc-btn rc-btn-ghost rc-btn-sm rc-mono" style="height:26px;font-size:11px;" onclick='RevCord.copyText(${JSON.stringify(r.tx)})'>${esc(r.tx.slice(0, 8))}... <i class="far fa-copy"></i></button>`
                            : '<span style="color:var(--text-muted);font-size:12px;">—</span>'
                        }
                      </td>
                    </tr>`
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>
  </div>`;
}

export function renderPublicMarketPage(cfg, currentUser, { listings, category, sort, query }) {
  const shortBrand = String(cfg.appName || 'revcord').toLowerCase().replace(/\s+/g, '');
  const logoSrc = appPath(cfg, '/assets/revcord-logo.png');
  const activeCat = category || 'All';

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Marketplace')}
<body style="margin:0;background:#070808;color:#eceeed;font-family:'Inter',-apple-system,sans-serif;font-feature-settings:'cv02','cv03','cv04','cv11';">
  <!-- Minimal Top Bar -->
  <header style="position:sticky;top:0;z-index:40;background:rgba(7,8,8,0.88);backdrop-filter:blur(12px);border-bottom:1px solid #1b1e1d;">
    <div style="max-width:1120px;margin:0 auto;padding:0 24px;height:56px;display:flex;align-items:center;justify-content:space-between;gap:16px;">
      <div style="display:flex;align-items:center;gap:28px;">
        <a href="${esc(appPath(cfg, '/'))}" style="display:inline-flex;align-items:center;gap:8px;color:#fff;font-weight:700;font-size:15px;letter-spacing:-0.03em;text-decoration:none;">
          <img src="${esc(logoSrc)}" alt="" style="width:22px;height:22px;border-radius:5px;">
          <span>${esc(shortBrand)}</span>
        </a>
        <nav style="display:flex;align-items:center;gap:20px;font-size:13px;">
          <a href="${esc(appPath(cfg, '/market'))}" style="color:#fff;font-weight:500;">Marketplace</a>
          <a href="${esc(appPath(cfg, '/dashboard/market'))}" style="color:#858d89;">Sell</a>
          <a href="${esc(appPath(cfg, '/dashboard/market/ledger'))}" style="color:#858d89;">Ledger</a>
        </nav>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        ${
          currentUser
            ? `<a href="${esc(appPath(cfg, '/dashboard'))}" style="height:32px;padding:0 13px;border-radius:7px;border:1px solid #262b29;background:#111413;color:#eceeed;font-size:12.5px;font-weight:500;display:inline-flex;align-items:center;">Dashboard</a>`
            : `<a href="${esc(appPath(cfg, '/login/'))}" style="height:32px;padding:0 12px;color:#9aa29e;font-size:12.5px;font-weight:500;display:inline-flex;align-items:center;">Sign in</a>
               <a href="${esc(appPath(cfg, '/register/'))}" style="height:32px;padding:0 14px;border-radius:7px;background:#f4f4f5;color:#09090b;font-size:12.5px;font-weight:600;display:inline-flex;align-items:center;">Get started</a>`
        }
      </div>
    </div>
  </header>

  <main style="max-width:1120px;margin:0 auto;padding:36px 24px 80px;">
    <!-- Header Row -->
    <div style="display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:16px;margin-bottom:24px;">
      <div>
        <h1 style="margin:0 0 6px;font-size:26px;font-weight:700;letter-spacing:-0.03em;color:#f5f7f6;">Member Marketplace</h1>
        <p style="margin:0;font-size:13.5px;color:#858d89;">Buy verified Discord members via LTC. Orders confirm automatically after 3 network confirmations.</p>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <span style="font-size:12.5px;color:#6c7470;font-variant-numeric:tabular-nums;">${listings.length} listing${listings.length === 1 ? '' : 's'}</span>
        <a href="${esc(appPath(cfg, '/dashboard/market'))}" style="height:34px;padding:0 14px;border-radius:7px;background:#f4f4f5;color:#09090b;font-size:13px;font-weight:600;display:inline-flex;align-items:center;gap:6px;">
          List server
        </a>
      </div>
    </div>

    <!-- Underline Category Tabs -->
    <div style="display:flex;gap:22px;overflow-x:auto;border-bottom:1px solid #1b1e1d;margin-bottom:18px;">
      ${MARKET_CATEGORIES.map((c) => {
        const active = activeCat === c;
        return `<a href="${esc(appPath(cfg, `/market?category=${encodeURIComponent(c)}&sort=${encodeURIComponent(sort || 'newest')}&q=${encodeURIComponent(query || '')}`))}" style="padding:0 2px 11px;font-size:13px;font-weight:${active ? '600' : '500'};color:${active ? '#f5f7f6' : '#78807c'};border-bottom:2px solid ${active ? '#f5f7f6' : 'transparent'};white-space:nowrap;text-decoration:none;margin-bottom:-1px;">${esc(c)}</a>`;
      }).join('')}
    </div>

    <!-- Compact Filter Toolbar -->
    <form method="get" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:18px;">
      <input type="hidden" name="category" value="${esc(activeCat)}">
      <div style="position:relative;flex:1;min-width:220px;">
        <i class="fas fa-search" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);font-size:12px;color:#5f6763;pointer-events:none;"></i>
        <input type="search" name="q" value="${esc(query || '')}" placeholder="Search by title or seller..." style="width:100%;height:36px;padding:0 12px 0 34px;border-radius:7px;border:1px solid #222624;background:#0d0f0e;color:#f4f4f5;font-size:13px;outline:none;">
      </div>
      <select name="sort" onchange="this.form.submit()" style="height:36px;padding:0 12px;border-radius:7px;border:1px solid #222624;background:#0d0f0e;color:#d4dad7;font-size:13px;outline:none;cursor:pointer;">
        <option value="newest" ${sort === 'newest' ? 'selected' : ''}>Newest</option>
        <option value="price_asc" ${sort === 'price_asc' ? 'selected' : ''}>Price: Low → High</option>
        <option value="price_desc" ${sort === 'price_desc' ? 'selected' : ''}>Price: High → Low</option>
        <option value="stock_desc" ${sort === 'stock_desc' ? 'selected' : ''}>Most stock</option>
      </select>
      <button type="submit" style="height:36px;padding:0 14px;border-radius:7px;border:1px solid #262b29;background:#111413;color:#eceeed;font-size:13px;font-weight:500;cursor:pointer;">Filter</button>
    </form>

    <!-- Sharp Table-Style Marketplace List -->
    <div style="border:1px solid #1d211f;border-radius:10px;background:#0b0d0c;overflow:hidden;">
      <div style="display:grid;grid-template-columns:104px minmax(0,1fr) 120px 104px 206px;gap:14px;padding:10px 18px;border-bottom:1px solid #191d1b;background:#080a09;font-size:11px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:#626a66;">
        <span>Price / 100</span>
        <span>Listing</span>
        <span>Category</span>
        <span style="text-align:right;">Stock</span>
        <span style="text-align:right;">Order</span>
      </div>
      ${
        listings.length === 0
          ? `<div style="padding:52px 24px;text-align:center;">
              <div style="font-size:14.5px;font-weight:600;color:#d4dad7;margin-bottom:4px;">No listings match your filter</div>
              <div style="font-size:13px;color:#6c7470;margin-bottom:16px;">Need 100+ authorized members to publish a listing.</div>
              <a href="${esc(appPath(cfg, '/dashboard/market'))}" style="height:34px;padding:0 14px;border-radius:7px;background:#f4f4f5;color:#09090b;font-size:13px;font-weight:600;display:inline-flex;align-items:center;">Sell Members</a>
            </div>`
          : listings
              .map(
                (l) => `<div style="display:grid;grid-template-columns:104px minmax(0,1fr) 120px 104px 206px;gap:14px;padding:14px 18px;align-items:center;border-bottom:1px solid #151817;transition:background 0.12s ease;" onmouseover="this.style.background='#101312'" onmouseout="this.style.background='transparent'">
                  <div style="font-variant-numeric:tabular-nums;">
                    <div style="font-size:16px;font-weight:700;color:#f5f7f6;">$${Number(l.price_per_100).toFixed(2)}</div>
                    <div style="font-size:11px;color:#666e6a;">USD / 100</div>
                  </div>
                  <div style="min-width:0;">
                    <div style="font-size:14px;font-weight:600;color:#f1f3f2;display:flex;align-items:center;gap:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      <span style="overflow:hidden;text-overflow:ellipsis;">${esc(l.title)}</span>
                      ${l.is_demo ? `<span style="font-size:10px;font-weight:600;padding:1px 6px;border-radius:4px;background:#1f2422;color:#b2bbb7;border:1px solid #2e3532;flex-shrink:0;">DEMO</span>` : ''}
                    </div>
                    <div style="font-size:12px;color:#737c78;margin-top:2px;">by <span style="color:#a9b2ae;">${esc(l.owner)}</span></div>
                  </div>
                  <div>
                    <span style="font-size:12px;color:#a0a8a4;padding:3px 8px;border-radius:5px;background:#131715;border:1px solid #1f2422;">${esc(l.category)}</span>
                  </div>
                  <div style="text-align:right;font-variant-numeric:tabular-nums;">
                    <div style="font-size:13.5px;font-weight:600;color:#86efac;">${Number(l.auth_count || 0)}</div>
                    <div style="font-size:11px;color:#666e6a;">verified</div>
                  </div>
                  <form method="get" action="${esc(appPath(cfg, `/market/checkout/${l.id}`))}" style="display:flex;align-items:center;justify-content:flex-end;gap:7px;">
                    <div style="display:inline-flex;align-items:center;border:1px solid #252a28;border-radius:6px;background:#070908;height:32px;">
                      <button type="button" onclick="var i=this.nextElementSibling;i.value=Math.max(100,Number(i.value||100)-100);" style="width:26px;height:30px;border:none;background:transparent;color:#9aa29e;cursor:pointer;font-size:13px;">&minus;</button>
                      <input type="number" name="qty" value="100" min="100" max="${Math.max(100, Number(l.auth_count || 100))}" step="100" style="width:46px;height:30px;border:none;background:transparent;color:#f5f7f6;text-align:center;font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums;outline:none;">
                      <button type="button" onclick="var i=this.previousElementSibling;i.value=Math.min(${Math.max(100, Number(l.auth_count || 100))},Number(i.value||100)+100);" style="width:26px;height:30px;border:none;background:transparent;color:#9aa29e;cursor:pointer;font-size:13px;">+</button>
                    </div>
                    <button type="submit" style="height:32px;padding:0 14px;border-radius:6px;border:none;background:#f4f4f5;color:#09090b;font-size:12.5px;font-weight:600;cursor:pointer;white-space:nowrap;">Buy</button>
                  </form>
                </div>`
              )
              .join('')
      }
    </div>
    <style>
      @media (max-width: 820px) {
        main > div:nth-of-type(3) > div:first-child { display: none !important; }
        main > div:nth-of-type(3) > div:not(:first-child) { grid-template-columns: 1fr auto !important; row-gap: 10px !important; }
      }
    </style>
  </main>
</body>
</html>`;
}

export function renderMarketCheckoutPage(cfg, sess, currentUser, { listing, qty, ltcPriceUsd = null, errMsg = null, okOrder = null }) {
  const safeQty = Math.max(100, Math.floor(Number(qty || 100) / 100) * 100);
  const gross = Number(((safeQty / 100) * Number(listing.price_per_100)).toFixed(2));
  const fee = Number((gross * PLATFORM_FEE_RATE).toFixed(2));
  const sellerNet = Number((gross - fee).toFixed(2));
  const expectedLtc = ltcPriceUsd && ltcPriceUsd > 1 ? Number((gross / ltcPriceUsd).toFixed(6)) : null;

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, 'Checkout — ' + listing.title)}
<body class="rc-vf-body">
  <div class="rc-vf-grid" aria-hidden="true"></div>
  <div class="rc-vf-beam" aria-hidden="true"></div>

  <main class="rc-vf-wrap">
    <div class="rc-vf-card-shell" style="max-width:520px;">
      <div class="rc-vf-card" style="text-align:left;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
          <a href="${esc(appPath(cfg, '/market'))}" style="font-size:13px;color:var(--text-secondary);">&larr; Back to Marketplace</a>
          <span class="rc-vf-pill" style="margin:0;"><span class="rc-vf-pill-dot"></span> LTC CHECKOUT</span>
        </div>

        ${listing.is_demo ? `<div class="rc-alert rc-alert-info"><i class="fas fa-flask"></i><span><strong>Demo Listing:</strong> Test the live LTC conversion, copy wallet, and strict 64-hex TXID verification flow here.</span></div>` : ''}
        ${errMsg ? `<div class="rc-alert rc-alert-error"><i class="fas fa-exclamation-triangle"></i><span>${esc(errMsg)}</span></div>` : ''}

        ${
          okOrder
            ? `<div style="text-align:center;padding:18px 0;">
                <div class="rc-vf-success-ring" style="margin:0 auto 16px;"><i class="fas ${okOrder.status === 'approved' ? 'fa-check' : 'fa-hourglass-half'}"></i></div>
                <h1 class="rc-vf-title" style="font-size:24px;">Order #${okOrder.id} ${okOrder.status === 'approved' ? 'Confirmed!' : 'Submitted!'}</h1>
                <p class="rc-vf-bio">${
                  okOrder.status === 'approved'
                    ? `Payment verified with <strong>${Number(okOrder.confirmations || 3)}/3+ confirmations</strong>! Your <strong>${okOrder.quantity}</strong> members are queued for Guild <code>${esc(okOrder.target_guild_id)}</code>.`
                    : `Track live on-chain confirmation status. Your order unlocks automatically after <strong>3 Litecoin confirmations</strong> with the exact amount received.`
                }</p>
                <a href="${esc(appPath(cfg, `/market/order/${okOrder.id}`))}" class="rc-vf-cta" style="margin-top:12px;">Track 3-Confirmation Status &rarr;</a>
              </div>`
            : `<h1 style="margin:0 0 6px;font-family:'Outfit','Inter',sans-serif;font-size:24px;">${esc(listing.title)}</h1>
              <p style="margin:0 0 18px;font-size:13px;color:var(--text-secondary);">Seller: <strong>${esc(listing.owner)}</strong> &middot; ${Number(listing.auth_count || 0)} verified members available</p>

              <div style="padding:14px 16px;border-radius:12px;background:#050706;border:1px solid var(--border-subtle);margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;">
                <div>
                  <div style="font-size:12px;color:var(--text-muted);">Order Summary (${safeQty} members)</div>
                  <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">Requires <strong>3 LTC confirmations</strong> &middot; 13% escrow fee ($${fee.toFixed(2)})</div>
                </div>
                <div style="text-align:right;">
                  <div style="font-size:24px;font-weight:800;color:var(--mint);">$${gross.toFixed(2)}</div>
                  ${expectedLtc ? `<div style="font-size:11.5px;color:#d4dad6;font-family:'JetBrains Mono',monospace;">&approx; ${expectedLtc.toFixed(6)} LTC</div>` : ''}
                </div>
              </div>

              <div style="padding:14px 16px;border-radius:12px;background:rgba(134,239,172,0.06);border:1px solid rgba(134,239,172,0.28);margin-bottom:18px;">
                <div style="font-size:11.5px;font-weight:600;color:var(--mint);margin-bottom:6px;">
                  SEND ${expectedLtc ? `EXACT ${expectedLtc.toFixed(6)} LTC` : `$${gross.toFixed(2)} USD IN LTC`} TO:
                </div>
                <div class="rc-ob-copy-box" style="margin:0;">
                  <span class="rc-ob-copy-url" style="color:#fff;">${esc(ADMIN_LTC_ADDRESS)}</span>
                  <button type="button" class="rc-ob-copy-btn" onclick='RevCord.copyText(${JSON.stringify(ADMIN_LTC_ADDRESS)})' title="Copy LTC Address"><i class="far fa-copy"></i></button>
                </div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:6px;">2% price slippage tolerance &bull; Auto-verifies after <strong>3 confirmations</strong> on Litecoin mainnet.</div>
              </div>

              <form method="post">
                ${csrfField(sess)}
                <input type="hidden" name="qty" value="${safeQty}">
                <input type="hidden" name="expected_ltc" value="${expectedLtc || 0}">
                <div class="rc-form-group">
                  <label class="rc-label">Your Target Discord Guild ID</label>
                  <input class="rc-input rc-mono" name="target_guild_id" placeholder="18-digit Discord Server ID" required>
                </div>
                <div class="rc-form-group">
                  <label class="rc-label">Contact Email</label>
                  <input class="rc-input" type="email" name="buyer_email" value="${esc(currentUser?.email || '')}" placeholder="you@example.com" required>
                </div>
                <div class="rc-form-group">
                  <label class="rc-label">LTC Transaction Hash (TXID — 64 hex chars)</label>
                  <input class="rc-input rc-mono" name="tx_hash" placeholder="Paste your Litecoin transaction hash" minlength="64" maxlength="64" pattern="[0-9a-fA-F]{64}" required>
                </div>
                <button type="submit" name="place_order" value="1" class="rc-vf-cta">
                  <span class="rc-vf-sheen" aria-hidden="true"></span>
                  <span>Verify Payment &amp; Submit Order &rarr;</span>
                </button>
              </form>`
        }
      </div>
    </div>
  </main>
</body>
</html>`;
}

export function renderMarketOrderStatusPage(cfg, order, verification = null, { botInviteUrl = null, pullJob = null } = {}) {
  const conf = Number(verification?.confirmations ?? order.confirmations ?? 0);
  const pct = Math.min(100, Math.round((conf / 3) * 100));
  const isApproved = order.status === 'approved';
  const isRejected = order.status === 'rejected';
  const statusMsg = verification?.reason || verification?.error || (isApproved ? 'Payment verified with 3+ confirmations! Add the bot below and start your live member pull.' : 'Waiting for 3 Litecoin confirmations...');

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
${pageHead(cfg, `Order #${order.id} Status`, !isApproved && !isRejected ? '<meta http-equiv="refresh" content="30">' : '')}
<body class="rc-vf-body">
  <div class="rc-vf-grid" aria-hidden="true"></div>
  <div class="rc-vf-beam" aria-hidden="true"></div>

  <main class="rc-vf-wrap">
    <div class="rc-vf-card-shell" style="max-width:${isApproved ? '660px' : '520px'};">
      <div class="rc-vf-card" style="text-align:center;">
        <span class="rc-vf-pill ${isApproved ? '' : isRejected ? 'err' : ''}">
          <span class="rc-vf-pill-dot"></span>
          ${isApproved ? 'CONFIRMED (3+)' : isRejected ? 'REJECTED' : `CONFIRMING ${Math.min(conf, 3)}/3`}
        </span>

        <h1 class="rc-vf-title" style="font-size:26px;">Order #${order.id}</h1>
        <p class="rc-vf-bio" style="max-width:500px;">${esc(statusMsg)}</p>

        ${
          !isApproved
            ? `<div style="margin:18px 0 8px;display:flex;justify-content:space-between;font-size:12px;color:var(--text-secondary);">
                <span>Confirmations</span>
                <strong style="color:var(--mint);">${conf} / 3 required</strong>
              </div>
              <div class="rc-progress-track" style="height:8px;border-radius:999px;margin-bottom:18px;">
                <div class="rc-progress-bar ${!isRejected ? 'rc-shimmer-bar' : ''}" style="width:${pct}%;border-radius:999px;"></div>
              </div>`
            : ''
        }

        <div style="text-align:left;padding:14px 16px;border-radius:12px;background:#050706;border:1px solid var(--border-subtle);font-size:12.5px;display:grid;gap:8px;margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Amount Due</span><strong style="color:#fff;">$${Number(order.gross_usd).toFixed(2)} ${Number(order.expected_ltc || 0) > 0 ? `(${Number(order.expected_ltc).toFixed(6)} LTC)` : ''}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Received On-Chain</span><strong style="color:var(--mint);">${Number(verification?.receivedLtc ?? order.received_ltc ?? 0).toFixed(6)} LTC</strong></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Quantity</span><strong>${order.quantity} members</strong></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:var(--text-muted);">Target Guild</span><code class="rc-mono">${esc(order.target_guild_id)}</code></div>
          <div style="display:flex;justify-content:space-between;gap:8px;"><span style="color:var(--text-muted);">TXID</span><code class="rc-mono" style="font-size:11px;overflow:hidden;text-overflow:ellipsis;">${esc(order.tx_hash)}</code></div>
        </div>

        ${
          isApproved
            ? `<div style="text-align:left;padding:16px;border-radius:14px;background:rgba(134,239,172,0.05);border:1px solid rgba(134,239,172,0.25);margin-bottom:16px;">
                <div style="font-size:13px;font-weight:700;color:var(--mint);margin-bottom:10px;"><i class="fas fa-bolt" style="margin-right:6px;"></i>Delivery Steps</div>
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
                  ${
                    botInviteUrl
                      ? `<a href="${esc(botInviteUrl)}" target="_blank" rel="noopener" class="rc-btn rc-btn-ghost" style="flex:1;min-width:190px;"><i class="fab fa-discord"></i> 1. Add Bot to Server</a>`
                      : `<span class="rc-btn rc-btn-ghost" style="flex:1;opacity:0.6;pointer-events:none;">Bot invite pending seller setup</span>`
                  }
                  <button type="button" id="rcOrderStartPullBtn" class="rc-btn rc-btn-mint" style="flex:1;min-width:190px;" onclick="rcStartOrderPull(${order.id})">
                    <i class="fas fa-play"></i> 2. ${pullJob ? 'Pull Running / Watch' : 'Start Live Pull'}
                  </button>
                </div>

                <!-- Live Counters -->
                <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px;margin-bottom:10px;text-align:center;">
                  <div style="padding:8px 4px;border-radius:8px;background:#050706;border:1px solid var(--border-subtle);"><div id="opAdded" style="font-size:16px;font-weight:700;color:#86efac;">${Number(pullJob?.restored || 0)}</div><div style="font-size:10px;color:var(--text-muted);">Added</div></div>
                  <div style="padding:8px 4px;border-radius:8px;background:#050706;border:1px solid var(--border-subtle);"><div id="opSkip" style="font-size:16px;font-weight:700;color:#fcd34d;">${Number(pullJob?.skipped || 0)}</div><div style="font-size:10px;color:var(--text-muted);">Skipped</div></div>
                  <div style="padding:8px 4px;border-radius:8px;background:#050706;border:1px solid var(--border-subtle);"><div id="opMax" style="font-size:16px;font-weight:700;color:#fb923c;">${Number(pullJob?.max_guilds || 0)}</div><div style="font-size:10px;color:var(--text-muted);">Max 100</div></div>
                  <div style="padding:8px 4px;border-radius:8px;background:#050706;border:1px solid var(--border-subtle);"><div id="opDeauth" style="font-size:16px;font-weight:700;color:#f87171;">${Number(pullJob?.deauthorized || 0)}</div><div style="font-size:10px;color:var(--text-muted);">Deauth</div></div>
                  <div style="padding:8px 4px;border-radius:8px;background:#050706;border:1px solid var(--border-subtle);"><div id="opFail" style="font-size:16px;font-weight:700;color:#ef4444;">${Number(pullJob?.failed || 0)}</div><div style="font-size:10px;color:var(--text-muted);">Failed</div></div>
                </div>

                <div class="rc-progress-track" style="height:6px;border-radius:999px;margin-bottom:10px;">
                  <div id="opBar" class="rc-progress-bar" style="width:${pullJob?.total ? Math.round((pullJob.processed / pullJob.total) * 100) : 0}%;border-radius:999px;"></div>
                </div>

                <!-- Live Terminal Console -->
                <div id="opConsole" style="height:210px;overflow-y:auto;padding:10px 12px;border-radius:10px;background:#020403;border:1px solid #1b221e;font-family:'JetBrains Mono',monospace;font-size:11.5px;line-height:1.55;color:#9ea8a2;">
                  <div style="color:#5c6861;">&gt; Ready. Click "2. Start Live Pull" after inviting the bot to Guild ${esc(order.target_guild_id)}.</div>
                </div>
              </div>
              <script>
                (function(){
                  var activeJob = ${JSON.stringify(order.pull_job_id || '')};
                  var pollTimer = null;
                  function escHtml(s){ return String(s||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
                  function renderLogs(logs){
                    var box = document.getElementById('opConsole');
                    if (!box || !Array.isArray(logs) || !logs.length) return;
                    box.innerHTML = logs.map(function(l){
                      var col = l.t==='added'?'#86efac':l.t==='skip'?'#fcd34d':l.t==='max'?'#fb923c':'#f87171';
                      var tag = l.t==='added'?'ADDED':l.t==='skip'?'SKIP':l.t==='max'?'MAX 100':l.t==='deauth'?'DEAUTH':'FAIL';
                      return '<div><span style="color:'+col+';font-weight:700;">['+tag+']</span> <span style="color:#e5eae7;">'+escHtml(l.u)+'</span> <span style="color:#5c6861;">('+escHtml(l.id)+')</span> &mdash; '+escHtml(l.msg)+'</div>';
                    }).join('');
                    box.scrollTop = box.scrollHeight;
                  }
                  async function poll(){
                    if (!activeJob) return;
                    try {
                      var res = await fetch('/api/market/order-pull-status?order_id=${order.id}&job_id='+encodeURIComponent(activeJob)+'&_t='+Date.now(), { cache:'no-store' });
                      var d = await res.json();
                      if (!d || d.error && !d.done) return;
                      document.getElementById('opAdded').textContent = d.restored || 0;
                      document.getElementById('opSkip').textContent = d.skipped || 0;
                      document.getElementById('opMax').textContent = d.max_guilds || 0;
                      document.getElementById('opDeauth').textContent = d.deauthorized || 0;
                      document.getElementById('opFail').textContent = d.failed || 0;
                      var pct = d.total ? Math.min(100, Math.round((d.processed / d.total) * 100)) : 0;
                      document.getElementById('opBar').style.width = pct + '%';
                      renderLogs(d.logs || []);
                      if (d.done && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
                    } catch (e) {}
                  }
                  window.rcStartOrderPull = async function(oid){
                    var btn = document.getElementById('rcOrderStartPullBtn');
                    if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Starting...'; }
                    try {
                      var res = await fetch('/market/order/' + oid + '/pull', { method:'POST' });
                      var d = await res.json();
                      if (d.ok && d.job_id) {
                        activeJob = d.job_id;
                        document.getElementById('opConsole').innerHTML = '<div style="color:#86efac;">&gt; Live pull started (Job '+escHtml(d.job_id)+'). Streaming members...</div>';
                        if (pollTimer) clearInterval(pollTimer);
                        poll();
                        pollTimer = setInterval(poll, 1200);
                        if (btn) btn.innerHTML = '<i class="fas fa-sync-alt fa-spin"></i> Pulling Live...';
                      } else {
                        document.getElementById('opConsole').innerHTML = '<div style="color:#f87171;">[ERROR] '+escHtml(d.error||'Could not start pull')+'</div>';
                        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-play"></i> Retry Start Pull'; }
                      }
                    } catch (e) {
                      if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fas fa-play"></i> Retry Start Pull'; }
                    }
                  };
                  if (activeJob) { poll(); pollTimer = setInterval(poll, 1200); }
                })();
              </script>`
            : ''
        }

        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          ${!isApproved && !isRejected ? `<a href="${esc(appPath(cfg, `/market/order/${order.id}`))}" class="rc-btn rc-btn-mint"><i class="fas fa-sync-alt"></i> Check On-Chain Now</a>` : ''}
          <a href="${esc(appPath(cfg, '/market'))}" class="rc-btn rc-btn-ghost">Back to Marketplace</a>
        </div>
        ${!isApproved && !isRejected ? `<div class="rc-vf-note" style="margin-top:14px;">Auto-checking every 30 seconds until 3 confirmations arrive.</div>` : ''}
      </div>
    </div>
  </main>
</body>
</html>`;
}

export function renderAdminMarketSection(cfg, sess, { pendingOrders, payoutQueue, recentPayouts, totalFeeEarned }) {
  return `
  <div class="rc-card" style="margin-top:18px;">
    <div class="rc-card-head">
      <div>
        <h2 class="rc-card-title"><i class="fas fa-store" style="color:var(--mint);margin-right:8px;"></i>Marketplace Orders &amp; Weekly Seller Payouts</h2>
        <p class="rc-card-sub">Payments go to your LTC wallet (<code>${esc(ADMIN_LTC_ADDRESS)}</code>). Approving an order credits <strong>87%</strong> to the seller and retains <strong>13%</strong> platform fee.</p>
      </div>
      <div style="text-align:right;">
        <div style="font-size:11px;color:var(--text-muted);">13% Platform Revenue</div>
        <div style="font-size:22px;font-weight:800;color:var(--mint);">$${Number(totalFeeEarned || 0).toFixed(2)}</div>
      </div>
    </div>

    <h3 style="font-size:14px;margin:14px 0 8px;">Pending Buyer Orders (${pendingOrders.length})</h3>
    <div class="rc-table-wrap" style="margin-bottom:20px;">
      <table class="rc-table">
        <thead>
          <tr><th>Order</th><th>Seller</th><th>Guild</th><th>Qty</th><th>USD / LTC</th><th>Conf</th><th>TXID</th><th style="text-align:right;">Actions</th></tr>
        </thead>
        <tbody>
          ${
            pendingOrders.length === 0
              ? `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:20px;">No pending marketplace orders.</td></tr>`
              : pendingOrders
                  .map(
                    (o) => `<tr>
                      <td>#${o.id}</td>
                      <td><strong>${esc(o.seller)}</strong><div style="font-size:11px;color:var(--text-muted);">Net $${Number(o.seller_net_usd).toFixed(2)}</div></td>
                      <td class="rc-mono" style="font-size:11.5px;">${esc(o.target_guild_id)}</td>
                      <td>${o.quantity}</td>
                      <td><strong>$${Number(o.gross_usd).toFixed(2)}</strong><div style="font-size:10.5px;color:var(--text-muted);font-family:'JetBrains Mono',monospace;">${Number(o.received_ltc || 0).toFixed(4)}/${Number(o.expected_ltc || 0).toFixed(4)}</div></td>
                      <td><span class="rc-badge ${Number(o.confirmations || 0) >= 3 ? 'rc-badge-blue' : 'rc-badge-neutral'}">${Number(o.confirmations || 0)}/3</span></td>
                      <td><button type="button" class="rc-btn rc-btn-ghost rc-btn-sm rc-mono" onclick='RevCord.copyText(${JSON.stringify(o.tx_hash)})'>${esc(o.tx_hash.slice(0, 8))}...</button></td>
                      <td style="text-align:right;">
                        <form method="post" style="display:inline-flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
                          ${csrfField(sess)}
                          <button type="submit" name="verify_market_order_ltc" value="${o.id}" class="rc-btn rc-btn-ghost rc-btn-sm" title="Check Litecoin on-chain">Check LTC</button>
                          <button type="submit" name="approve_market_order" value="${o.id}" class="rc-btn rc-btn-mint rc-btn-sm">Approve</button>
                          <button type="submit" name="reject_market_order" value="${o.id}" class="rc-btn rc-btn-danger-outline rc-btn-sm">Reject</button>
                        </form>
                      </td>
                    </tr>`
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>

    <h3 style="font-size:14px;margin:14px 0 8px;">Weekly Seller Payout Queue (${payoutQueue.length})</h3>
    <div class="rc-table-wrap" style="margin-bottom:20px;">
      <table class="rc-table">
        <thead>
          <tr><th>Seller</th><th>Amount Owed</th><th>LTC Payout Address</th><th style="text-align:right;">Mark Paid</th></tr>
        </thead>
        <tbody>
          ${
            payoutQueue.length === 0
              ? `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:20px;">All sellers paid out — $0.00 owed.</td></tr>`
              : payoutQueue
                  .map(
                    (s) => `<tr>
                      <td><strong>${esc(s.username)}</strong><div style="font-size:11px;color:var(--text-muted);">${esc(s.email || '')}</div></td>
                      <td><strong style="color:var(--mint);font-size:15px;">$${Number(s.market_balance || 0).toFixed(2)}</strong></td>
                      <td>
                        ${
                          s.ltc_payout_address
                            ? `<span class="rc-copy-inline"><code style="font-size:12px;">${esc(s.ltc_payout_address)}</code><button type="button" onclick='RevCord.copyText(${JSON.stringify(s.ltc_payout_address)})'><i class="far fa-copy"></i></button></span>`
                            : `<span style="color:#fbbf24;font-size:12px;">No address set yet</span>`
                        }
                      </td>
                      <td style="text-align:right;">
                        <form method="post" style="display:inline-flex;gap:6px;align-items:center;">
                          ${csrfField(sess)}
                          <input class="rc-input rc-mono" name="payout_tx_hash" placeholder="TXID (optional)" style="width:140px;height:32px;font-size:11.5px;">
                          <button type="submit" name="mark_seller_paid" value="${esc(s.username)}" class="rc-btn rc-btn-mint rc-btn-sm" ${s.ltc_payout_address ? '' : 'disabled'}>Mark Paid</button>
                        </form>
                      </td>
                    </tr>`
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>

    ${
      recentPayouts.length > 0
        ? `<h3 style="font-size:14px;margin:14px 0 8px;">Recent Completed Payouts</h3>
           <div class="rc-table-wrap"><table class="rc-table">
             <thead><tr><th>Seller</th><th>Amount</th><th>LTC Address</th><th>Paid At</th></tr></thead>
             <tbody>${recentPayouts.map((p) => `<tr><td>${esc(p.seller)}</td><td style="color:var(--mint);">$${Number(p.amount_usd).toFixed(2)}</td><td class="rc-mono" style="font-size:12px;">${esc(p.ltc_address)}</td><td style="color:var(--text-muted);font-size:12px;">${esc(p.paid_at)}</td></tr>`).join('')}</tbody>
           </table></div>`
        : ''
    }
  </div>`;
}
