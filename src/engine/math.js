/** Numeric helpers shared across the engine. Every function tolerates bad input. */

export function safeNum(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, safeNum(val, min)));
}

const FACTORIALS = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800];

export function factorial(n) {
  const k = Math.max(0, Math.floor(safeNum(n, 0)));
  if (k < FACTORIALS.length) return FACTORIALS[k];
  let r = FACTORIALS[FACTORIALS.length - 1];
  for (let i = FACTORIALS.length; i <= k; i++) r *= i;
  return r;
}

export function poissonPmf(k, lambda) {
  const l = clamp(lambda, 0.05, 8);
  const kk = Math.max(0, Math.floor(safeNum(k, 0)));
  const p = (Math.pow(l, kk) * Math.exp(-l)) / factorial(kk);
  return Number.isFinite(p) ? p : 0;
}

/**
 * Dixon-Coles low-score correction. rho < 0 raises 0-0 and 1-1, lowers 1-0 and 0-1.
 */
export function dixonColesTau(h, a, lambdaH, lambdaA, rho = -0.075) {
  const lH = Math.max(0.05, safeNum(lambdaH, 1.2));
  const lA = Math.max(0.05, safeNum(lambdaA, 1.0));
  if (h === 0 && a === 0) return clamp(1 - lH * lA * rho, 0.4, 1.6);
  if (h === 0 && a === 1) return clamp(1 + lH * rho, 0.4, 1.6);
  if (h === 1 && a === 0) return clamp(1 + lA * rho, 0.4, 1.6);
  if (h === 1 && a === 1) return clamp(1 - rho, 0.4, 1.6);
  return 1.0;
}

/** Deterministic 32-bit PRNG (mulberry32). Returns a function producing [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Decimal odds -> implied probability (no margin removal). */
export function impliedProb(decimalOdds) {
  const o = safeNum(decimalOdds, 0);
  if (o <= 1) return null;
  return 1 / o;
}

/** Fair decimal odds for a probability. */
export function fairOdds(p) {
  const pp = clamp(p, 0.001, 0.999);
  return 1 / pp;
}

export function pct(p, digits = 1) {
  return `${(safeNum(p, 0) * 100).toFixed(digits)}%`;
}
