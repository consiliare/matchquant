import { mulberry32 } from './math.js';
import { RISK } from './model.js';

export const DOUBLE_CHANCE = ['1X', 'X2', '12'];

export function bestDoubleChance(a) {
  return [
    { code: '1X', p: a.pHome + a.pDraw },
    { code: 'X2', p: a.pDraw + a.pAway },
    { code: '12', p: a.pHome + a.pAway },
  ].sort((x, y) => y.p - x.p)[0];
}

/**
 * Decide the final selection per leg under a hedge policy.
 *  - 'straight': always the single model pick (or the forced pick)
 *  - 'hedged': double-chance on Tight / Upset legs, single pick elsewhere
 *  - 'maxcover': double-chance on every leg that is not a Banker
 */
export function buildPicks(analyses, hedgeMode = 'straight') {
  return analyses.map((a) => {
    const alreadyDC = DOUBLE_CHANCE.includes(a.pick);
    if (a.forced || alreadyDC) return { code: a.pick, p: a.pickProb, hedged: alreadyDC, forced: a.forced };
    const risky = a.riskTag === RISK.TIGHT || a.riskTag === RISK.UPSET;
    const shouldHedge =
      (hedgeMode === 'hedged' && risky) ||
      (hedgeMode === 'maxcover' && a.riskTag !== RISK.BANKER);
    if (shouldHedge) {
      const dc = bestDoubleChance(a);
      return { code: dc.code, p: dc.p, hedged: true, forced: false };
    }
    return { code: a.pick, p: a.pickProb, hedged: false, forced: false };
  });
}

/**
 * Monte Carlo simulation over the slate plus exact analytic figures.
 * Returns the distribution of "legs correct" which the UI uses for bonus-tier odds.
 */
export function runMonteCarloSlate(analyses, hedgeMode = 'straight', iterations = 50000, seed = 20261219) {
  const n = analyses.length;
  const empty = {
    n: 0, expectedHits: 0, hitProb: 0, exactHitProb: 0, combinedFairOdds: 0,
    linesCount: 1, hedgedCount: 0, picks: [], bankers: 0, drawTraps: 0, upsets: 0, balanced: 0,
    distribution: [1], atLeast: [1], iterations: 0,
  };
  if (n === 0) return empty;

  let bankers = 0, drawTraps = 0, upsets = 0, balanced = 0;
  for (const a of analyses) {
    if (a.riskTag === RISK.BANKER) bankers++;
    else if (a.riskTag === RISK.TIGHT) drawTraps++;
    else if (a.riskTag === RISK.UPSET) upsets++;
    else balanced++;
  }

  const picks = buildPicks(analyses, hedgeMode);
  const hedgedCount = picks.filter((p) => p.hedged).length;
  const linesCount = Math.pow(2, hedgedCount);
  const combinedFairOdds = picks.reduce((acc, p) => acc * (1 / Math.max(0.05, p.p)), 1);
  const exactHitProb = picks.reduce((acc, p) => acc * p.p, 1);
  const exactExpected = picks.reduce((acc, p) => acc + p.p, 0);

  const iters = Math.max(1000, Math.min(500000, Math.floor(iterations)));
  const rng = mulberry32(seed + n * 131);
  const counts = new Array(n + 1).fill(0);
  const cumH = analyses.map((a) => a.pHome);
  const cumHD = analyses.map((a) => a.pHome + a.pDraw);
  const codes = picks.map((p) => p.code);

  let totalHits = 0;
  for (let s = 0; s < iters; s++) {
    let correct = 0;
    for (let i = 0; i < n; i++) {
      const r = rng();
      const out = r < cumH[i] ? '1' : r < cumHD[i] ? 'X' : '2';
      if (codes[i].indexOf(out) !== -1) correct++;
    }
    counts[correct]++;
    totalHits += correct;
  }

  const distribution = counts.map((c) => c / iters);
  const atLeast = new Array(n + 1).fill(0);
  let acc = 0;
  for (let k = n; k >= 0; k--) { acc += distribution[k]; atLeast[k] = acc; }

  return {
    n,
    expectedHits: totalHits / iters,
    exactExpected,
    hitProb: counts[n] / iters,
    exactHitProb,
    combinedFairOdds,
    linesCount,
    hedgedCount,
    picks,
    bankers,
    drawTraps,
    upsets,
    balanced,
    distribution,
    atLeast,
    iterations: iters,
  };
}
