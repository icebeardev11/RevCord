<?php
include '../../../includes/connection.php';
include '../../../includes/functions.php';

$user = require_auth();
$username = $user['username'];

handle_server_actions($username);
$activeServer = get_active_server($username);

/* ==========================================================================
   MARKETPLACE TABLES INITIALIZATION
   ========================================================================== */
function ensure_marketplace_tables() {
    db_execute("
        CREATE TABLE IF NOT EXISTS `marketplace_wallets` (
            `username` VARCHAR(64) NOT NULL PRIMARY KEY,
            `seller_balance` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            `market_balance` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            `payout_address` VARCHAR(255) DEFAULT NULL,
            `last_payout` DATE DEFAULT NULL,
            `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ", '');

    db_execute("
        CREATE TABLE IF NOT EXISTS `marketplace_promotions` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `username` VARCHAR(64) NOT NULL,
            `guildid` VARCHAR(64) NOT NULL,
            `listing_title` VARCHAR(255) NOT NULL,
            `boost_type` VARCHAR(32) NOT NULL,
            `sections` VARCHAR(255) NOT NULL,
            `duration_days` INT NOT NULL DEFAULT 7,
            `expires_at` DATETIME NOT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX `idx_user_guild` (`username`, `guildid`),
            INDEX `idx_boost` (`boost_type`, `expires_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ", '');

    db_execute("
        CREATE TABLE IF NOT EXISTS `marketplace_transactions` (
            `id` INT AUTO_INCREMENT PRIMARY KEY,
            `username` VARCHAR(64) NOT NULL,
            `wallet_type` VARCHAR(16) NOT NULL DEFAULT 'market',
            `type` VARCHAR(32) NOT NULL,
            `amount` DECIMAL(10,2) NOT NULL,
            `description` VARCHAR(255) NOT NULL,
            `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX `idx_user` (`username`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    ", '');
}

ensure_marketplace_tables();

/* ==========================================================================
   PRICING CONFIGURATION
   ========================================================================== */
$boostPrices = [
    'sticky'      => 0.50,
    'sales_tag'   => 0.25,
    'title_style' => 0.20,
    'card_border' => 0.35,
];

$sectionPrices = [
    'all'       => 0.40,
    'exploits'  => 0.30,
    'gaming'    => 0.25,
    'community' => 0.20,
    'trading'   => 0.20,
];

$durationMultipliers = [
    7   => 1.00,
    14  => 1.75,
    30  => 3.00,
    90  => 7.50,
    180 => 13.00,
    365 => 22.00,
];

/* ==========================================================================
   ENSURE WALLET ROW EXISTS
   ========================================================================== */
$wallet = db_fetch_one('SELECT * FROM `marketplace_wallets` WHERE `username` = ?', 's', $username);
if (!$wallet) {
    db_execute('INSERT INTO `marketplace_wallets` (`username`, `seller_balance`, `market_balance`) VALUES (?, 0.00, 0.00)', 's', $username);
    $wallet = db_fetch_one('SELECT * FROM `marketplace_wallets` WHERE `username` = ?', 's', $username);
}

/* ==========================================================================
   HANDLE MARKETPLACE POST ACTIONS
   ========================================================================== */
if ($_SERVER['REQUEST_METHOD'] === 'POST') {

    // 1. Add / Fill Up Market Balance (Hook payment gateway here later)
    if (isset($_POST['market_add_balance'])) {
        if (!verify_csrf()) {
            flash_set('error', 'Invalid security token.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }

        $amount = round((float) ($_POST['amount'] ?? 0), 2);
        if ($amount <= 0 || $amount > 500) {
            flash_set('error', 'Enter a valid credit amount between $0.01 and $500.00.');
        } else {
            db_execute(
                'UPDATE `marketplace_wallets` SET `market_balance` = `market_balance` + ? WHERE `username` = ?',
                'ds',
                $amount,
                $username
            );
            db_execute(
                'INSERT INTO `marketplace_transactions` (`username`, `wallet_type`, `type`, `amount`, `description`) VALUES (?, ?, ?, ?, ?)',
                'sssds',
                $username,
                'market',
                'credit',
                $amount,
                'Added marketplace credits (Fill up balance)'
            );
            flash_set('success', 'Added $' . number_format($amount, 2) . ' to your market balance.');
        }

        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    // 2. Transfer Seller Balance to Market Balance
    if (isset($_POST['market_transfer_seller'])) {
        if (!verify_csrf()) {
            flash_set('error', 'Invalid security token.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }

        $amount = round((float) ($_POST['amount'] ?? 0), 2);
        $freshWallet = db_fetch_one('SELECT * FROM `marketplace_wallets` WHERE `username` = ?', 's', $username);

        if ($amount <= 0) {
            flash_set('error', 'Enter a valid transfer amount.');
        } elseif ((float) $freshWallet['seller_balance'] < $amount) {
            flash_set('error', 'Insufficient seller balance.');
        } else {
            db_execute(
                'UPDATE `marketplace_wallets` SET `seller_balance` = `seller_balance` - ?, `market_balance` = `market_balance` + ? WHERE `username` = ?',
                'dds',
                $amount,
                $amount,
                $username
            );
            db_execute(
                'INSERT INTO `marketplace_transactions` (`username`, `wallet_type`, `type`, `amount`, `description`) VALUES (?, ?, ?, ?, ?)',
                'sssds',
                $username,
                'market',
                'transfer',
                $amount,
                'Moved seller balance to market balance'
            );
            flash_set('success', 'Moved $' . number_format($amount, 2) . ' to your market balance.');
        }

        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    // 3. Set Payout Address
    if (isset($_POST['market_set_payout'])) {
        if (!verify_csrf()) {
            flash_set('error', 'Invalid security token.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }

        $address = trim((string) ($_POST['payout_address'] ?? ''));
        if (strlen($address) < 10) {
            flash_set('error', 'Please enter a valid crypto payout address.');
        } else {
            db_execute('UPDATE `marketplace_wallets` SET `payout_address` = ? WHERE `username` = ?', 'ss', $address, $username);
            flash_set('success', 'Payout address updated.');
        }

        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    // 4. Buy / Extend Listing Boost (Sticky / Sales Tag / Title Style / Card Border)
    if (isset($_POST['market_buy_boost'])) {
        if (!verify_csrf()) {
            flash_set('error', 'Invalid security token.');
            header('Location: ' . $_SERVER['REQUEST_URI']);
            exit();
        }

        $duration = (int) ($_POST['duration'] ?? 7);
        $boosts   = array_values(array_intersect((array) ($_POST['boosts'] ?? []), array_keys($boostPrices)));
        $sections = array_values(array_intersect((array) ($_POST['sections'] ?? []), array_keys($sectionPrices)));
        $guildid  = trim((string) ($_POST['boost_guildid'] ?? ($activeServer['guildid'] ?? '')));
        $listingTitle = trim((string) ($_POST['listing_title'] ?? ''));

        if (!isset($durationMultipliers[$duration])) {
            flash_set('error', 'Invalid boost duration selected.');
        } elseif (empty($boosts)) {
            flash_set('error', 'Pick at least one promotion type (Sticky, Sales tag, Title style, or Card border).');
        } elseif (empty($sections)) {
            flash_set('error', 'Pick at least one section to pin your listing in.');
        } elseif (empty($guildid)) {
            flash_set('error', 'Select a valid server/listing first.');
        } else {
            // Calculate cost
            $base = 0.00;
            foreach ($boosts as $b) {
                $base += $boostPrices[$b];
            }
            foreach ($sections as $s) {
                $base += $sectionPrices[$s];
            }
            $totalCost = round($base * $durationMultipliers[$duration], 2);

            $freshWallet = db_fetch_one('SELECT * FROM `marketplace_wallets` WHERE `username` = ?', 's', $username);

            if ((float) $freshWallet['market_balance'] < $totalCost) {
                flash_set('error', 'Insufficient market balance. You need $' . number_format($totalCost, 2) . ' but only have $' . number_format((float) $freshWallet['market_balance'], 2) . '.');
            } else {
                // Deduct balance
                db_execute(
                    'UPDATE `marketplace_wallets` SET `market_balance` = `market_balance` - ? WHERE `username` = ?',
                    'ds',
                    $totalCost,
                    $username
                );

                $sectionsStr = implode(',', $sections);
                $nowTs = time();

                foreach ($boosts as $boostType) {
                    // Sticky logic:
                    // Buying the same thing again adds the days to what you have left.
                    // A different sales tag / title style / card border replaces the current one, starting now.
                    $existing = db_fetch_one(
                        'SELECT * FROM `marketplace_promotions` WHERE `username` = ? AND `guildid` = ? AND `boost_type` = ? AND `expires_at` > NOW() ORDER BY `id` DESC LIMIT 1',
                        'sss',
                        $username,
                        $guildid,
                        $boostType
                    );

                    if ($existing) {
                        $currentExpiresTs = strtotime($existing['expires_at']);
                        $newExpiresTs = max($nowTs, $currentExpiresTs) + ($duration * 86400);
                        $newDuration = (int) $existing['duration_days'] + $duration;

                        db_execute(
                            'UPDATE `marketplace_promotions` SET `sections` = ?, `duration_days` = ?, `expires_at` = ? WHERE `id` = ?',
                            'sisi',
                            $sectionsStr,
                            $newDuration,
                            date('Y-m-d H:i:s', $newExpiresTs),
                            $existing['id']
                        );
                    } else {
                        db_execute(
                            'INSERT INTO `marketplace_promotions` (`username`, `guildid`, `listing_title`, `boost_type`, `sections`, `duration_days`, `expires_at`) VALUES (?, ?, ?, ?, ?, ?, ?)',
                            'sssssis',
                            $username,
                            $guildid,
                            $listingTitle ?: ('#' . $guildid . ' members'),
                            $boostType,
                            $sectionsStr,
                            $duration,
                            date('Y-m-d H:i:s', $nowTs + ($duration * 86400))
                        );
                    }
                }

                db_execute(
                    'INSERT INTO `marketplace_transactions` (`username`, `wallet_type`, `type`, `amount`, `description`) VALUES (?, ?, ?, ?, ?)',
                    'sssds',
                    $username,
                    'market',
                    'boost',
                    $totalCost,
                    'Purchased ' . implode(', ', $boosts) . ' for ' . $duration . ' days'
                );

                flash_set('success', 'Boost activated! $' . number_format($totalCost, 2) . ' deducted from your market balance.');
            }
        }

        header('Location: ' . $_SERVER['REQUEST_URI']);
        exit();
    }

    // 5. Existing Member Actions (Delete / Ban)
    if ($activeServer && !empty($activeServer['guildid'])) {
        if (isset($_POST['deleteuser']) || isset($_POST['banuser'])) {
            if (!verify_csrf()) {
                flash_set('error', 'Invalid security token.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
            $guildid = (string) $activeServer['guildid'];

            if (isset($_POST['deleteuser'])) {
                $targetId = trim((string) $_POST['deleteuser']);
                $affected = db_execute('DELETE FROM `members` WHERE `userid` = ? AND `server` = ?', 'ss', $targetId, $guildid);
                flash_set($affected > 0 ? 'success' : 'error', $affected > 0 ? 'Member removed from backup.' : 'Member not found.');
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }

            if (isset($_POST['banuser'])) {
                $targetId = trim((string) $_POST['banuser']);
                $member = db_fetch_one('SELECT `ip` FROM `members` WHERE `userid` = ? AND `server` = ?', 'ss', $targetId, $guildid);
                if (!$member) {
                    flash_set('error', 'Member not found.');
                } else {
                    $ip = !empty($member['ip']) ? $member['ip'] : '0.0.0.0';
                    db_execute('INSERT INTO `blacklist` (`user`, `ip`, `server`, `reason`) VALUES (?, ?, ?, ?)', 'ssss', $targetId, $ip, $guildid, 'Banned from dashboard');
                    db_execute('DELETE FROM `members` WHERE `userid` = ? AND `server` = ?', 'ss', $targetId, $guildid);
                    flash_set('success', 'User and IP added to blacklist.');
                }
                header('Location: ' . $_SERVER['REQUEST_URI']);
                exit();
            }
        }
    }
}

/* ==========================================================================
   FETCH DATA FOR DISPLAY
   ========================================================================== */
$wallet = db_fetch_one('SELECT * FROM `marketplace_wallets` WHERE `username` = ?', 's', $username);
$marketBalance = (float) ($wallet['market_balance'] ?? 0.00);
$sellerBalance = (float) ($wallet['seller_balance'] ?? 0.00);
$payoutAddress = $wallet['payout_address'] ?? '';
$lastPayout    = $wallet['last_payout'] ?: date('Y-m-d');

$guildid = $activeServer['guildid'] ?? '';
$serverName = $activeServer['name'] ?? $activeServer['servername'] ?? 'Delta Dynamics™';

$members = !empty($guildid)
    ? db_fetch_all('SELECT `userid`, `ip`, `verified_at` FROM `members` WHERE `server` = ? ORDER BY `id` DESC', 's', (string) $guildid)
    : [];

$memberCount = count($members);

// Active promotions for this user/server
$activePromotions = !empty($guildid)
    ? db_fetch_all(
        'SELECT * FROM `marketplace_promotions` WHERE `username` = ? AND `guildid` = ? AND `expires_at` > NOW() ORDER BY `expires_at` DESC',
        'ss',
        $username,
        (string) $guildid
    )
    : [];

$activeBoostMap = [];
foreach ($activePromotions as $promo) {
    $activeBoostMap[$promo['boost_type']] = $promo;
}

$transactions = db_fetch_all(
    'SELECT * FROM `marketplace_transactions` WHERE `username` = ? ORDER BY `id` DESC LIMIT 10',
    's',
    $username
);

render_dashboard_start('Member Marketplace', 'server-members', $user);
render_server_banner($username, $activeServer);
?>

<style>
.vc-market-wrap { display: flex; flex-direction: column; gap: 18px; }
.vc-balance-card {
  background: linear-gradient(145deg, #101420, #0b0e17);
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 14px;
  padding: 20px 22px;
}
.vc-balance-label { font-size: 15px; color: var(--text-secondary, #b7bfd1); margin-bottom: 8px; }
.vc-balance-amount { font-size: 32px; font-weight: 700; color: #fff; display: flex; align-items: center; gap: 8px; }
.vc-payout-card {
  background: #0d1019;
  border: 1px solid rgba(255,255,255,0.07);
  border-radius: 14px;
  padding: 22px;
  text-align: center;
}
.vc-payout-date { font-size: 30px; font-weight: 700; color: #fff; margin: 8px 0; }
.vc-payout-sub { font-size: 12.5px; color: #8b93a7; line-height: 1.5; }
.vc-btn-primary-blue {
  background: #3b66f5;
  color: #fff;
  border: none;
  border-radius: 10px;
  padding: 12px 18px;
  font-weight: 600;
  width: 100%;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: background 0.15s;
}
.vc-btn-primary-blue:hover { background: #2f56d6; }
.vc-btn-outline-dark {
  background: #0b0e16;
  color: #e5e9f2;
  border: 1px solid rgba(255,255,255,0.09);
  border-radius: 10px;
  padding: 12px 16px;
  font-weight: 500;
  width: 100%;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.vc-btn-outline-dark:hover { background: #131826; }
.vc-warn-box {
  border: 2px dashed #d9a520;
  background: rgba(217, 165, 32, 0.07);
  border-radius: 12px;
  padding: 16px;
  color: #d7dce8;
  font-size: 13.5px;
  line-height: 1.55;
}
.vc-warn-box a { color: #5b8cff; text-decoration: underline; }
.vc-duration-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
.vc-pill-btn {
  background: #0d111b;
  border: 1px solid rgba(255,255,255,0.1);
  color: #fff;
  padding: 9px 16px;
  border-radius: 9px;
  font-size: 13.5px;
  cursor: pointer;
  transition: 0.15s;
}
.vc-pill-btn.active, .vc-pill-btn:hover {
  background: #3b66f5;
  border-color: #3b66f5;
}
.vc-boost-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  background: #0b0f18;
  padding: 8px;
  border-radius: 12px;
  border: 1px solid rgba(255,255,255,0.07);
}
.vc-boost-option {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 11px 10px;
  border-radius: 8px;
  background: transparent;
  border: 1px solid transparent;
  color: #cfd5e6;
  cursor: pointer;
  font-size: 13.5px;
  font-weight: 500;
}
.vc-boost-option input { display: none; }
.vc-boost-option.active {
  background: #090c12;
  border-color: rgba(255,255,255,0.14);
  color: #fff;
  font-weight: 600;
}
.vc-section-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}
</style>

<div class="vc-market-wrap">

  <!-- ================= SELLER / BALANCE OVERVIEW ================= -->
  <div class="rc-card">
    <div class="rc-card-header">
      <h2 class="rc-card-title"><i class="fas fa-store"></i> Member Marketplace</h2>
      <div style="display:flex;align-items:center;gap:6px;font-size:13px;color:#a9b1c6;">
        <span>★★★★☆</span> <span>3.5</span>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin-top:12px;">
      <!-- Your Balance -->
      <div class="vc-balance-card">
        <div class="vc-balance-label">Your Balance (Seller)</div>
        <div class="vc-balance-amount">
          <i class="fas fa-coins" style="color:#3b66f5;font-size:24px;"></i>
          $<?= number_format($sellerBalance, 2) ?>
        </div>
        <div style="margin-top:8px;font-size:13px;color:#8b93a7;">
          Market Boost Balance: <strong style="color:#5b8cff;">$<?= number_format($marketBalance, 2) ?></strong>
        </div>
      </div>

      <!-- You got paid -->
      <div class="vc-payout-card">
        <div class="vc-balance-label" style="text-align:left;margin-bottom:2px;">You got paid</div>
        <div class="vc-payout-date"><?= e($lastPayout) ?></div>
        <div class="vc-payout-sub">
          Check your email from <strong>noreply@vaultcord.com</strong><br>
          Check all folders (Promotions, Social, Spam)
        </div>
      </div>
    </div>

    <!-- Action Buttons (Screenshot 1 & 2) -->
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:16px;">
      <a href="#membersTableCard" class="vc-btn-primary-blue" style="text-decoration:none;">
        <i class="fas fa-cloud-upload-alt"></i> Sell Members
      </a>

      <button type="button" class="vc-btn-outline-dark" data-toggle-modal="payoutModal">
        <i class="fas fa-credit-card"></i> Set payout address
      </button>

      <button type="button" class="vc-btn-outline-dark" data-toggle-modal="redeemModal">
        <i class="fas fa-ticket-alt"></i> Redeem balance for Subscription
      </button>

      <button type="button" class="vc-btn-outline-dark" data-toggle-modal="historyModal">
        <i class="fas fa-file-invoice"></i> Transaction History (<?= count($transactions) ?>)
      </button>

      <button type="button" class="vc-btn-outline-dark" data-toggle-modal="addMarketModal">
        <i class="fas fa-wallet"></i> Add market balance
      </button>

      <a href="<?= e(app_path('/dashboard/support/')) ?>" class="vc-btn-outline-dark" style="text-decoration:none;">
        <i class="fas fa-paper-plane"></i> Ask Question
      </a>
    </div>
  </div>

  <!-- ================= HOW IT WORKS ================= -->
  <div class="rc-card">
    <h3 class="rc-card-title" style="margin-bottom:8px;">How It Works</h3>
    <p style="color:var(--text-secondary,#aeb6c9);font-size:13.5px;line-height:1.6;margin:0 0 10px;">
      Let others pay to pull members to their server with a one-time transfer. Your members stay in your backup after every order.
      Crypto payouts are instant with Premium. Card payments are paid weekly in LTC every Friday.
    </p>
    <a href="#promoteSection" style="color:#5b8cff;text-decoration:underline;font-size:13.5px;">Watch tutorial video / Promote listing</a>
  </div>

  <!-- ================= PROMOTE YOUR LISTING & STICKY LOGIC ================= -->
  <div class="rc-card" id="promoteSection">
    <h3 class="rc-card-title" style="margin-bottom:6px;">Promote your listing</h3>
    <p style="color:var(--text-secondary,#aeb6c9);font-size:13.5px;line-height:1.55;margin:0 0 10px;">
      Pin your listing to the top of a section, add a sales tag, style its title, or light up its whole card on the marketplace. Paid with your market balance only.
    </p>
    <div style="font-size:13.5px;color:#aeb6c9;margin-bottom:12px;">
      Market balance: <strong style="color:#fff;">$<?= number_format($marketBalance, 2) ?></strong>
    </div>

    <?php if ($marketBalance <= 0): ?>
      <div class="vc-warn-box" style="margin-bottom:16px;">
        <strong>You have no market balance yet</strong><br>
        Boosts can only be paid with market balance. To get some:
        <ul style="margin:8px 0 10px 18px;padding:0;">
          <li>Add credits using the <strong>"Add market balance"</strong> button below.</li>
          <li>Or, if you sell members, move your seller balance to your Member Marketplace balance.</li>
        </ul>
        <button type="button" class="vc-btn-primary-blue" style="width:auto;padding:9px 18px;" data-toggle-modal="addMarketModal">
          Add market balance
        </button>
      </div>
    <?php endif; ?>

    <form method="post" id="boostForm">
      <?= csrf_field() ?>
      <input type="hidden" name="market_buy_boost" value="1">
      <input type="hidden" name="boost_guildid" value="<?= e($guildid) ?>">
      <input type="hidden" name="listing_title" value="#<?= e($guildid) ?> <?= e($serverName) ?> members">

      <!-- Listing selector -->
      <div style="margin-bottom:14px;">
        <label style="display:block;font-size:13.5px;font-weight:600;margin-bottom:6px;">Listing</label>
        <select class="rc-input" style="width:100%;">
          <option value="<?= e($guildid) ?>">
            #<?= e($guildid ?: '0000') ?> <?= e($serverName) ?> members (<?= $memberCount ?> backed up)
          </option>
        </select>
      </div>

      <!-- Duration -->
      <div style="margin-bottom:14px;">
        <label style="display:block;font-size:13.5px;font-weight:600;margin-bottom:6px;">Duration</label>
        <div class="vc-duration-grid" id="durationButtons">
          <?php foreach ($durationMultipliers as $days => $mult): ?>
            <button type="button"
                    class="vc-pill-btn <?= $days === 7 ? 'active' : '' ?>"
                    data-duration="<?= $days ?>"
                    data-mult="<?= $mult ?>">
              <?= $days ?> days
            </button>
          <?php endforeach; ?>
        </div>
        <input type="hidden" name="duration" id="selectedDuration" value="7">
      </div>

      <!-- Active on this listing -->
      <div class="rc-card" style="background:#0b0e17;padding:14px;margin-bottom:14px;border:1px solid rgba(255,255,255,0.08);">
        <div style="font-weight:600;margin-bottom:6px;">Active on this listing</div>
        <?php if (empty($activePromotions)): ?>
          <div style="color:#8b93a7;font-size:13px;">Nothing yet. The listing shows normally.</div>
        <?php else: ?>
          <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px;">
            <?php foreach ($activePromotions as $promo): ?>
              <?php
                $remaining = max(0, strtotime($promo['expires_at']) - time());
                $remDays = ceil($remaining / 86400);
              ?>
              <div style="font-size:13px;color:#5b8cff;">
                <strong><?= e(ucwords(str_replace('_', ' ', $promo['boost_type']))) ?></strong>
                — Pinned in: <?= e($promo['sections']) ?> (<?= (int) $remDays ?> days left, expires <?= e($promo['expires_at']) ?>)
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
        <div style="color:#8b93a7;font-size:12.5px;line-height:1.5;">
          Buying the same thing again adds the days to what you have left. A different sales tag, title style or card border replaces the current one, starting now. When time runs out the listing goes back to normal. Time keeps running if you edit or delete the listing; list the same server again and what is left shows again.
        </div>
      </div>

      <!-- Boost Type Selector (Sticky / Sales tag / Title style / Card border) -->
      <div style="margin-bottom:14px;">
        <div class="vc-boost-grid" id="boostTypeGrid">
          <label class="vc-boost-option active" data-boost="sticky">
            <input type="checkbox" name="boosts[]" value="sticky" checked>
            <i class="fas fa-thumbtack"></i> Sticky ($<?= number_format($boostPrices['sticky'], 2) ?>)
          </label>
          <label class="vc-boost-option" data-boost="sales_tag">
            <input type="checkbox" name="boosts[]" value="sales_tag">
            <i class="fas fa-tag"></i> Sales tag ($<?= number_format($boostPrices['sales_tag'], 2) ?>)
          </label>
          <label class="vc-boost-option" data-boost="title_style">
            <input type="checkbox" name="boosts[]" value="title_style">
            <i class="fas fa-font"></i> Title style ($<?= number_format($boostPrices['title_style'], 2) ?>)
          </label>
          <label class="vc-boost-option" data-boost="card_border">
            <input type="checkbox" name="boosts[]" value="card_border">
            <i class="fas fa-border-all"></i> Card border ($<?= number_format($boostPrices['card_border'], 2) ?>)
          </label>
        </div>
      </div>

      <!-- Sections -->
      <div style="margin-bottom:14px;">
        <label style="display:block;font-size:13.5px;font-weight:600;margin-bottom:4px;">Sections to pin in</label>
        <div style="color:#8b93a7;font-size:12.5px;margin-bottom:6px;">
          Pick one or more sections. Your listing is pinned at the top of each section you pick, and only there: All means the All listings page, not every category. Each section has its own price.
        </div>
        <div class="vc-section-grid" id="sectionGrid">
          <?php foreach ($sectionPrices as $secKey => $secPrice): ?>
            <label class="vc-pill-btn <?= $secKey === 'all' ? 'active' : '' ?>" style="display:inline-flex;align-items:center;gap:6px;">
              <input type="checkbox" name="sections[]" value="<?= e($secKey) ?>" <?= $secKey === 'all' ? 'checked' : '' ?> style="accent-color:#3b66f5;">
              <?= e(ucfirst($secKey)) ?> (+$<?= number_format($secPrice, 2) ?>)
            </label>
          <?php endforeach; ?>
        </div>
      </div>

      <!-- Total & Submit -->
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);">
        <div>
          <div style="font-size:12px;color:#8b93a7;">Total Cost</div>
          <div style="font-size:22px;font-weight:700;color:#fff;" id="boostTotalDisplay">$0.90</div>
        </div>
        <button type="submit" class="vc-btn-primary-blue" style="width:auto;min-width:200px;">
          <i class="fas fa-bolt"></i> Activate Boost
        </button>
      </div>
    </form>
  </div>

  <!-- ================= PRODUCT LISTING TABLE (Screenshot 1 bottom) ================= -->
  <div class="rc-card">
    <div class="rc-table-wrap">
      <table class="rc-table">
        <thead>
          <tr>
            <th>PRODUCT TITLE</th>
            <th>PRODUCT PRICE</th>
            <th>SERVER</th>
            <th>CHECKOUT LINK</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><?= e($serverName) ?> members</td>
            <td>$0.1 USD</td>
            <td><?= e($serverName) ?> (<?= e($guildid ?: '140436') ?>)</td>
            <td><a href="#" style="color:#5b8cff;text-decoration:underline;">https://vaultcord.co/checkout/<?= e($guildid) ?></a></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <!-- ================= BACKED-UP MEMBERS (Original Card) ================= -->
  <div class="rc-card" id="membersTableCard">
    <div class="rc-card-header">
      <h2 class="rc-card-title">Verified Members (<?= count($members) ?>)</h2>
    </div>

    <?php if (empty($guildid)): ?>
      <div class="rc-alert rc-alert-info">
        <i class="fas fa-info-circle"></i>
        <span>Configure a Guild ID in <a href="<?= e(app_path('/dashboard/server/settings/')) ?>">Server Settings</a> first to start backing up members.</span>
      </div>
    <?php else: ?>
      <div class="rc-table-tools">
        <input type="search" class="rc-input" style="max-width:280px;" placeholder="Search by User ID or IP..." data-table-search="rcMembersTable">
        <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" onclick="RevCord.exportTableCsv('rcMembersTable', 'revcord-members.csv')">
          <i class="fas fa-download"></i> Export CSV
        </button>
      </div>

      <div class="rc-table-wrap">
        <table id="rcMembersTable" class="rc-table">
          <thead>
            <tr>
              <th>Discord User ID</th>
              <th>Last IP</th>
              <th>Verified At</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            <?php if (empty($members)): ?>
              <tr>
                <td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px;">
                  No verified members yet. Share your verify link above to back up members!
                </td>
              </tr>
            <?php else: ?>
              <?php foreach ($members as $m): ?>
                <tr>
                  <td><code><?= e($m['userid']) ?></code></td>
                  <td><?= e($m['ip'] ?? 'N/A') ?></td>
                  <td style="color:var(--text-secondary);"><?= e($m['verified_at'] ?? '') ?></td>
                  <td style="text-align:right;">
                    <div class="rc-dropdown">
                      <button type="button" class="rc-btn rc-btn-ghost rc-btn-sm" data-dropdown-toggle>
                        Manage <i class="fas fa-chevron-down" style="font-size:11px;"></i>
                      </button>
                      <div class="rc-dropdown-menu">
                        <form method="post">
                          <?= csrf_field() ?>
                          <button type="submit" name="deleteuser" value="<?= e($m['userid']) ?>" class="rc-dropdown-item">
                            <i class="fas fa-trash"></i> Remove Member
                          </button>
                          <button type="submit" name="banuser" value="<?= e($m['userid']) ?>" class="rc-dropdown-item" style="color:var(--danger);">
                            <i class="fas fa-ban"></i> Blacklist User &amp; IP
                          </button>
                        </form>
                      </div>
                    </div>
                  </td>
                </tr>
              <?php endforeach; ?>
            <?php endif; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
</div>

<!-- ================= MODALS ================= -->

<!-- Add Market Balance Modal -->
<div id="addMarketModal" class="rc-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:9999;align-items:center;justify-content:center;padding:16px;">
  <div class="rc-card" style="max-width:420px;width:100%;background:#0e121d;border:1px solid rgba(255,255,255,0.12);">
    <div class="rc-card-header">
      <h3 class="rc-card-title">Add Market Balance</h3>
      <button type="button" data-close-modal style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">&times;</button>
    </div>
    <form method="post" style="display:flex;flex-direction:column;gap:12px;margin-top:10px;">
      <?= csrf_field() ?>
      <div>
        <label style="font-size:13px;color:#aeb6c9;display:block;margin-bottom:4px;">Amount (USD Credits)</label>
        <input type="number" step="0.01" min="0.01" max="500" name="amount" class="rc-input" placeholder="5.00" required>
      </div>
      <button type="submit" name="market_add_balance" class="vc-btn-primary-blue">
        <i class="fas fa-plus-circle"></i> Fill up balance
      </button>
    </form>

    <hr style="border-color:rgba(255,255,255,0.08);margin:16px 0;">

    <form method="post" style="display:flex;flex-direction:column;gap:10px;">
      <?= csrf_field() ?>
      <div style="font-size:12.5px;color:#aeb6c9;">
        Or move from Seller Balance ($<?= number_format($sellerBalance, 2) ?>) to Market Balance:
      </div>
      <input type="number" step="0.01" min="0.01" max="<?= number_format($sellerBalance, 2, '.', '') ?>" name="amount" class="rc-input" placeholder="Amount to move" required>
      <button type="submit" name="market_transfer_seller" class="vc-btn-outline-dark">
        <i class="fas fa-exchange-alt"></i> Move Seller Balance
      </button>
    </form>
  </div>
</div>

<!-- Set Payout Modal -->
<div id="payoutModal" class="rc-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:9999;align-items:center;justify-content:center;padding:16px;">
  <div class="rc-card" style="max-width:420px;width:100%;background:#0e121d;">
    <div class="rc-card-header">
      <h3 class="rc-card-title">Set Payout Address</h3>
      <button type="button" data-close-modal style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">&times;</button>
    </div>
    <form method="post" style="display:flex;flex-direction:column;gap:12px;margin-top:10px;">
      <?= csrf_field() ?>
      <input type="text" name="payout_address" class="rc-input" value="<?= e($payoutAddress) ?>" placeholder="LTC / Crypto wallet address" required>
      <button type="submit" name="market_set_payout" class="vc-btn-primary-blue">Save Payout Address</button>
    </form>
  </div>
</div>

<!-- Transaction History Modal -->
<div id="historyModal" class="rc-modal" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:9999;align-items:center;justify-content:center;padding:16px;">
  <div class="rc-card" style="max-width:520px;width:100%;background:#0e121d;">
    <div class="rc-card-header">
      <h3 class="rc-card-title">Transaction History</h3>
      <button type="button" data-close-modal style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;">&times;</button>
    </div>
    <?php if (empty($transactions)): ?>
      <p style="color:#8b93a7;font-size:13.5px;">No transactions yet.</p>
    <?php else: ?>
      <div class="rc-table-wrap">
        <table class="rc-table">
          <thead>
            <tr><th>Type</th><th>Amount</th><th>Description</th><th>Date</th></tr>
          </thead>
          <tbody>
            <?php foreach ($transactions as $tx): ?>
              <tr>
                <td><?= e(ucfirst($tx['type'])) ?></td>
                <td>$<?= number_format((float) $tx['amount'], 2) ?></td>
                <td><?= e($tx['description']) ?></td>
                <td><?= e($tx['created_at']) ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
</div>

<script>
(function() {
  const boostPrices = <?= json_encode($boostPrices) ?>;
  const sectionPrices = <?= json_encode($sectionPrices) ?>;

  // Duration buttons
  const durationBtns = document.querySelectorAll('#durationButtons .vc-pill-btn');
  const durationInput = document.getElementById('selectedDuration');

  // Boost options
  const boostLabels = document.querySelectorAll('#boostTypeGrid .vc-boost-option');

  // Sections
  const sectionInputs = document.querySelectorAll('#sectionGrid input[type="checkbox"]');

  const totalDisplay = document.getElementById('boostTotalDisplay');

  function calculateTotal() {
    const durationBtn = document.querySelector('#durationButtons .vc-pill-btn.active');
    const mult = parseFloat(durationBtn?.dataset.mult || '1');

    let base = 0;

    document.querySelectorAll('#boostTypeGrid input[type="checkbox"]:checked').forEach(cb => {
      base += boostPrices[cb.value] || 0;
    });

    document.querySelectorAll('#sectionGrid input[type="checkbox"]:checked').forEach(cb => {
      base += sectionPrices[cb.value] || 0;
    });

    const total = (base * mult).toFixed(2);
    totalDisplay.textContent = '$' + total;
  }

  durationBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      durationBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      durationInput.value = btn.dataset.duration;
      saveSelections();
      calculateTotal();
    });
  });

  boostLabels.forEach(label => {
    const cb = label.querySelector('input[type="checkbox"]');
    label.addEventListener('click', (e) => {
      if (e.target.tagName !== 'INPUT') {
        cb.checked = !cb.checked;
      }
      label.classList.toggle('active', cb.checked);
      saveSelections();
      calculateTotal();
    });
  });

  sectionInputs.forEach(cb => {
    cb.addEventListener('change', () => {
      cb.closest('label').classList.toggle('active', cb.checked);
      saveSelections();
      calculateTotal();
    });
  });

  // Persist selections in browser ("What you picked stays saved in this browser")
  function saveSelections() {
    const state = {
      duration: durationInput.value,
      boosts: Array.from(document.querySelectorAll('#boostTypeGrid input:checked')).map(i => i.value),
      sections: Array.from(document.querySelectorAll('#sectionGrid input:checked')).map(i => i.value)
    };
    localStorage.setItem('vc_boost_selection', JSON.stringify(state));
  }

  function loadSelections() {
    try {
      const saved = JSON.parse(localStorage.getItem('vc_boost_selection') || 'null');
      if (!saved) return;

      if (saved.duration) {
        durationBtns.forEach(b => {
          const match = b.dataset.duration == saved.duration;
          b.classList.toggle('active', match);
          if (match) durationInput.value = saved.duration;
        });
      }

      if (Array.isArray(saved.boosts)) {
        boostLabels.forEach(label => {
          const cb = label.querySelector('input');
          cb.checked = saved.boosts.includes(cb.value);
          label.classList.toggle('active', cb.checked);
        });
      }

      if (Array.isArray(saved.sections)) {
        sectionInputs.forEach(cb => {
          cb.checked = saved.sections.includes(cb.value);
          cb.closest('label').classList.toggle('active', cb.checked);
        });
      }
    } catch (e) {}
  }

  loadSelections();
  calculateTotal();

  // Simple modal toggles
  document.querySelectorAll('[data-toggle-modal]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = document.getElementById(btn.dataset.toggleModal);
      if (modal) modal.style.display = 'flex';
    });
  });

  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.closest('.rc-modal').style.display = 'none';
    });
  });
})();
</script>

<?php
render_dashboard_end();
