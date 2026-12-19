/**
 * Daily spend ledger and cap. Spend is tracked per calendar day in the
 * configured timezone and persisted to a small JSON file so restarts within a
 * day keep the total. On hosts with an ephemeral filesystem (Render free tier)
 * a redeploy resets the day's total; the cap still bounds each process.
 *
 * Env:
 *   MATCHQUANT_DAILY_CAP_KES   default 1500 (0 = no cap)
 *   MATCHQUANT_KES_PER_USD     default 130
 *   MATCHQUANT_TZ              default Africa/Nairobi
 *   MATCHQUANT_DATA_DIR        default server/data
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KES_PER_USD = Number(process.env.MATCHQUANT_KES_PER_USD || 130);
export const DAILY_CAP_KES = Number(process.env.MATCHQUANT_DAILY_CAP_KES ?? 1500);
export const TZ = process.env.MATCHQUANT_TZ || 'Africa/Nairobi';
const DATA_DIR = process.env.MATCHQUANT_DATA_DIR || join(dirname(fileURLToPath(import.meta.url)), 'data');
const FILE = join(DATA_DIR, 'spend.json');

/** Cost per report in USD. claude-opus-5-5 list prices plus $10 per 1k web searches. */
export const PRICES = { inputPerM: 4, outputPerM: 20, cacheReadPerM: 0.2, cacheWritePerM: 5, perSearch: 0.01 };
export function reportCostUsd(meta = {}) {
  const n = (v) => Number(v) || 0;
  return (n(meta.inputTokens) * PRICES.inputPerM + n(meta.outputTokens) * PRICES.outputPerM
    + n(meta.cacheRead) * PRICES.cacheReadPerM + n(meta.cacheWrite) * PRICES.cacheWritePerM) / 1e6
    + n(meta.searches) * PRICES.perSearch;
}
export const usdToKes = (usd) => Math.round(usd * KES_PER_USD * 100) / 100;

/** Average cost of one fixture, used to reserve budget for jobs still running. */
const RESERVE_USD = Number(process.env.MATCHQUANT_RESERVE_USD || 0.35);

export function todayKey(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

let ledger = { day: todayKey(), usd: 0, reports: 0 };
try {
  if (existsSync(FILE)) {
    const saved = JSON.parse(readFileSync(FILE, 'utf8'));
    if (saved && saved.day === todayKey()) ledger = saved;
  }
} catch { /* start fresh */ }

function save() {
  try { mkdirSync(DATA_DIR, { recursive: true }); writeFileSync(FILE, JSON.stringify(ledger)); } catch (e) { console.warn('[spend] could not persist ledger:', e.message); }
}

function rollover() {
  const day = todayKey();
  if (ledger.day !== day) { ledger = { day, usd: 0, reports: 0 }; save(); }
}

let reserved = 0;

export function spendStatus() {
  rollover();
  const todayKes = usdToKes(ledger.usd);
  return {
    day: ledger.day,
    tz: TZ,
    kesPerUsd: KES_PER_USD,
    capKes: DAILY_CAP_KES,
    todayUsd: Math.round(ledger.usd * 1000) / 1000,
    todayKes,
    remainingKes: DAILY_CAP_KES ? Math.max(0, Math.round((DAILY_CAP_KES - todayKes) * 100) / 100) : null,
    reports: ledger.reports,
    inFlightReserveKes: usdToKes(reserved),
  };
}

/** Returns null if a new job may start, else a human-readable refusal. */
export function checkCap() {
  rollover();
  if (!DAILY_CAP_KES) return null;
  const projectedKes = usdToKes(ledger.usd + reserved + RESERVE_USD);
  if (projectedKes > DAILY_CAP_KES) {
    const s = spendStatus();
    return `Daily research budget reached: KSh ${s.todayKes.toFixed(0)} spent of KSh ${DAILY_CAP_KES} (${s.reports} reports today). Resets at midnight ${TZ}.`;
  }
  return null;
}

export function reserve() { reserved += RESERVE_USD; }
export function release() { reserved = Math.max(0, reserved - RESERVE_USD); }

export function record(usd) {
  rollover();
  ledger.usd += usd;
  ledger.reports += 1;
  save();
  return spendStatus();
}
