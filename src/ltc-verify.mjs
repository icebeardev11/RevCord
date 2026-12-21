import { ADMIN_LTC_ADDRESS } from './marketplace.mjs';

export const MIN_CONFIRMATIONS = 3;
export const LTC_SLIPPAGE_TOLERANCE = 0.02; // 2% tolerance for price movement during confirmation

let cachedLtcPrice = null;
let cachedLtcPriceAt = 0;
const LTC_PRICE_TTL_MS = 60 * 1000; // 60s in-memory cache for instant checkout loads

/**
 * Fetch live LTC/USD spot price using public APIs (cached for 60s, no API key needed).
 */
export async function fetchLtcPriceUsd() {
  if (cachedLtcPrice && Date.now() - cachedLtcPriceAt < LTC_PRICE_TTL_MS) {
    return cachedLtcPrice;
  }
  // 1. CoinGecko
  try {
    const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=litecoin&vs_currencies=usd', {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      const price = Number(data?.litecoin?.usd || 0);
      if (Number.isFinite(price) && price > 1) {
        cachedLtcPrice = price;
        cachedLtcPriceAt = Date.now();
        return price;
      }
    }
  } catch {
    // fallback below
  }

  // 2. Coinbase Spot
  try {
    const res = await fetch('https://api.coinbase.com/v2/prices/LTC-USD/spot', {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      const price = Number(data?.data?.amount || 0);
      if (Number.isFinite(price) && price > 1) {
        cachedLtcPrice = price;
        cachedLtcPriceAt = Date.now();
        return price;
      }
    }
  } catch {
    // unavailable
  }

  return cachedLtcPrice || null;
}

/**
 * Verify a Litecoin mainnet transaction on-chain:
 * - Confirms the transaction pays ADMIN_LTC_ADDRESS
 * - Confirms received amount >= expectedLtc * (1 - tolerance)
 * - Confirms confirmations >= MIN_CONFIRMATIONS (3)
 *
 * Uses LitecoinSpace (primary) and BlockCypher (fallback).
 */
export async function verifyLtcTransaction(txHash, expectedLtc, targetAddress = ADMIN_LTC_ADDRESS) {
  const cleanHash = String(txHash || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanHash)) {
    return {
      ok: false,
      verified: false,
      confirmations: 0,
      receivedLtc: 0,
      expectedLtc: Number(expectedLtc || 0),
      error: 'Invalid Litecoin TXID format (expected 64 hex characters).',
    };
  }

  const target = String(targetAddress || ADMIN_LTC_ADDRESS).trim();
  const minAcceptedLtc = Number(expectedLtc || 0) * (1 - LTC_SLIPPAGE_TOLERANCE);

  // 1. Try LitecoinSpace (mempool.space fork for Litecoin — fast & generous limits)
  try {
    const [txRes, tipRes] = await Promise.all([
      fetch(`https://litecoinspace.org/api/tx/${cleanHash}`, { signal: AbortSignal.timeout(10000) }),
      fetch('https://litecoinspace.org/api/blocks/tip/height', { signal: AbortSignal.timeout(8000) }),
    ]);

    if (txRes.ok) {
      const tx = await txRes.json();
      const tipHeight = tipRes.ok ? Number(await tipRes.text()) : 0;
      const confirmed = Boolean(tx?.status?.confirmed);
      const blockHeight = Number(tx?.status?.block_height || 0);
      const confirmations = confirmed && tipHeight >= blockHeight && blockHeight > 0
        ? tipHeight - blockHeight + 1
        : 0;

      let litoshis = 0;
      for (const out of tx?.vout || []) {
        if (String(out?.scriptpubkey_address || '').trim() === target) {
          litoshis += Number(out?.value || 0);
        }
      }
      const receivedLtc = Number((litoshis / 1e8).toFixed(8));
      const paidAddress = litoshis > 0;
      const paidEnough = paidAddress && (expectedLtc > 0 ? receivedLtc >= minAcceptedLtc : receivedLtc > 0);
      const verified = paidEnough && confirmations >= MIN_CONFIRMATIONS;

      return {
        ok: true,
        source: 'litecoinspace',
        verified,
        confirmations,
        receivedLtc,
        expectedLtc: Number(expectedLtc || 0),
        paidAddress,
        paidEnough,
        reason: !paidAddress
          ? `Transaction does not pay ${target}.`
          : !paidEnough
            ? `Underpaid: received ${receivedLtc.toFixed(6)} LTC, expected ~${Number(expectedLtc).toFixed(6)} LTC.`
            : confirmations < MIN_CONFIRMATIONS
              ? `Waiting for confirmations (${confirmations}/${MIN_CONFIRMATIONS}).`
              : 'Payment confirmed with 3+ confirmations.',
      };
    }
  } catch {
    // Fallback to BlockCypher below
  }

  // 2. Fallback: BlockCypher LTC mainnet
  try {
    const res = await fetch(`https://api.blockcypher.com/v1/ltc/main/txs/${cleanHash}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const tx = await res.json();
      const confirmations = Number(tx?.confirmations || 0);
      let litoshis = 0;
      for (const out of tx?.outputs || []) {
        const addrs = Array.isArray(out?.addresses) ? out.addresses : [];
        if (addrs.some((a) => String(a).trim() === target)) {
          litoshis += Number(out?.value || 0);
        }
      }
      const receivedLtc = Number((litoshis / 1e8).toFixed(8));
      const paidAddress = litoshis > 0;
      const paidEnough = paidAddress && (expectedLtc > 0 ? receivedLtc >= minAcceptedLtc : receivedLtc > 0);
      const verified = paidEnough && confirmations >= MIN_CONFIRMATIONS;

      return {
        ok: true,
        source: 'blockcypher',
        verified,
        confirmations,
        receivedLtc,
        expectedLtc: Number(expectedLtc || 0),
        paidAddress,
        paidEnough,
        reason: !paidAddress
          ? `Transaction does not pay ${target}.`
          : !paidEnough
            ? `Underpaid: received ${receivedLtc.toFixed(6)} LTC, expected ~${Number(expectedLtc).toFixed(6)} LTC.`
            : confirmations < MIN_CONFIRMATIONS
              ? `Waiting for confirmations (${confirmations}/${MIN_CONFIRMATIONS}).`
              : 'Payment confirmed with 3+ confirmations.',
      };
    }
    if (res.status === 404) {
      return {
        ok: false,
        verified: false,
        confirmations: 0,
        receivedLtc: 0,
        expectedLtc: Number(expectedLtc || 0),
        error: 'Transaction not found on Litecoin mainnet yet. Wait a minute and retry.',
      };
    }
  } catch {
    // network error
  }

  return {
    ok: false,
    verified: false,
    confirmations: 0,
    receivedLtc: 0,
    expectedLtc: Number(expectedLtc || 0),
    error: 'Could not reach Litecoin explorers right now. Please try again shortly.',
  };
}
