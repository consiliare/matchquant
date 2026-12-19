/**
 * Daily spend ledger for the Cloudflare Worker, kept in a KV namespace so every
 * request (and every edge location) sees the same day total. One key per day.
 */
import { reportCostUsd, makeUsdToKes, dayKey } from '../server/pricing.mjs';

export { reportCostUsd };

const RESERVE_USD = 0.35; // typical cost of one fixture, kept back so a job in flight cannot overshoot the cap

export function spendLedger(env) {
  const KES_PER_USD = Number(env.MATCHQUANT_KES_PER_USD || 130);
  const CAP = Number(env.MATCHQUANT_DAILY_CAP_KES ?? 1500);
  const TZ = env.MATCHQUANT_TZ || 'Africa/Nairobi';
  const usdToKes = makeUsdToKes(KES_PER_USD);
  const kv = env.SPEND;
  const key = () => `spend:${dayKey(TZ)}`;

  async function read() {
    if (!kv) return { usd: 0, reports: 0 };
    try { return (await kv.get(key(), 'json')) || { usd: 0, reports: 0 }; } catch { return { usd: 0, reports: 0 }; }
  }

  function status(l) {
    const todayKes = usdToKes(l.usd);
    return {
      day: dayKey(TZ), tz: TZ, kesPerUsd: KES_PER_USD, capKes: CAP,
      todayUsd: Math.round(l.usd * 1000) / 1000, todayKes,
      remainingKes: CAP ? Math.max(0, Math.round((CAP - todayKes) * 100) / 100) : null,
      reports: l.reports, inFlightReserveKes: 0, persistent: Boolean(kv),
    };
  }

  return {
    usdToKes,
    async spendStatus() { return status(await read()); },
    /** null if a new job may start, else a human-readable refusal */
    async checkCap() {
      if (!CAP) return null;
      const l = await read();
      if (usdToKes(l.usd + RESERVE_USD) > CAP) {
        return `Daily research budget reached: KSh ${usdToKes(l.usd).toFixed(0)} spent of KSh ${CAP} (${l.reports} reports today). Resets at midnight ${TZ}.`;
      }
      return null;
    },
    async record(usd) {
      const l = await read();
      l.usd += usd; l.reports += 1;
      if (kv) { try { await kv.put(key(), JSON.stringify(l), { expirationTtl: 3 * 86400 }); } catch (e) { console.warn('[spend] kv put failed', e.message); } }
      return status(l);
    },
  };
}
