import { INITIAL_TEAMS, DEFAULT_OVERRIDES } from '../data/teams.js';
import { safeNum, clamp, poissonPmf, dixonColesTau, impliedProb } from './math.js';
import { CALIBRATION } from '../data/calibration.js';

export const RISK = Object.freeze({
  BANKER: 'Banker',
  BALANCED: 'Balanced',
  TIGHT: 'Tight / Draw Risk',
  UPSET: 'Upset Alert',
});

/**
 * Fitted on three seasons of results across the seven leagues (scripts/calibrate.mjs):
 * expected goals come from each league's mean home/away goals, the Elo gap and the
 * clubs' residual attack/defence factors. When bookmaker odds are present the
 * market-implied expected goals are blended in with weight `marketWeight`.
 */
export const MODEL_PARAMS = Object.freeze({
  eloScale: CALIBRATION.eloScale,
  eloExponent: CALIBRATION.eloExponent,
  rho: CALIBRATION.rho,
  marketWeight: CALIBRATION.marketWeight,
  maxGoals: 6,
});

/** League mean home / away goals; cross-league fixtures take the average of both leagues. */
export function leagueGoalMeans(homeLeague, awayLeague) {
  const L = CALIBRATION.leagues;
  const h = L[homeLeague] || CALIBRATION.global;
  const a = L[awayLeague] || CALIBRATION.global;
  return { muH: (h.muH + a.muH) / 2, muA: (h.muA + a.muA) / 2 };
}

/** 1X2 from a Dixon-Coles score grid for given expected goals. */
function oneXTwo(lh, la, rho, maxGoals = 8) {
  let pH = 0, pD = 0, pA = 0;
  for (let h = 0; h <= maxGoals; h++) for (let a = 0; a <= maxGoals; a++) {
    const p = poissonPmf(h, lh) * poissonPmf(a, la) * dixonColesTau(h, a, lh, la, rho);
    if (h > a) pH += p; else if (h === a) pD += p; else pA += p;
  }
  const s = pH + pD + pA || 1;
  return [pH / s, pD / s, pA / s];
}

/** Expected goals whose Dixon-Coles 1X2 reproduces de-vigged market probabilities (Newton iterations). */
export function lambdasFromMarket(pHome, pAway, rho, startH = 1.5, startA = 1.2) {
  let lh = startH, la = startA;
  for (let i = 0; i < 25; i++) {
    const [oH, , oA] = oneXTwo(lh, la, rho);
    const eH = oH - pHome, eA = oA - pAway;
    if (Math.abs(eH) < 1e-4 && Math.abs(eA) < 1e-4) break;
    const d = 0.01;
    const [hH, , hA] = oneXTwo(lh + d, la, rho);
    const [aH, , aA] = oneXTwo(lh, la + d, rho);
    const j11 = (hH - oH) / d, j12 = (aH - oH) / d, j21 = (hA - oA) / d, j22 = (aA - oA) / d;
    const det = j11 * j22 - j12 * j21;
    if (Math.abs(det) < 1e-9) break;
    lh = clamp(lh - (j22 * eH - j12 * eA) / det, 0.15, 5);
    la = clamp(la - (-j21 * eH + j11 * eA) / det, 0.15, 5);
  }
  return [lh, la];
}

/** De-vigged market probabilities [1, X, 2] from decimal odds, or null if incomplete. */
export function marketProbabilities(odds) {
  const o = ['1', 'X', '2'].map((c) => safeNum(odds?.[c], 0));
  if (o.some((x) => x <= 1)) return null;
  const inv = o.map((x) => 1 / x);
  const s = inv[0] + inv[1] + inv[2];
  return inv.map((x) => x / s);
}

export function buildTeamIndex(teams) {
  const map = Object.create(null);
  for (const t of teams || []) if (t && t.id) map[t.id] = t;
  return map;
}

/**
 * Core per-fixture analysis.
 * Returns 1X2, totals, BTTS, DNB, top scorelines, pick, risk tag and reasoning.
 * Pure function: same inputs -> same outputs.
 */
export function analyzeFixture(fixture, teamsById, params = MODEL_PARAMS) {
  const map = teamsById || buildTeamIndex(INITIAL_TEAMS);
  const home = map[fixture?.homeId] || INITIAL_TEAMS[0];
  const away = map[fixture?.awayId] || INITIAL_TEAMS[1];
  const ov = { ...DEFAULT_OVERRIDES, ...(fixture?.overrides || {}) };
  const P = { ...MODEL_PARAMS, ...(params || {}) };

  // Live research adjustments (from the research agents), applied only when present and not dismissed.
  const research = fixture?.research && fixture.research.applied !== false ? fixture.research : null;
  const adj = research?.adjustments || {};
  const homeEloShift = clamp(adj.homeEloShift, -80, 80) || 0;
  const awayEloShift = clamp(adj.awayEloShift, -80, 80) || 0;

  const eloDiff = (safeNum(home.elo, 1750) + homeEloShift) - (safeNum(away.elo, 1750) + awayEloShift);
  const eloRatio = clamp(Math.pow(10, eloDiff / P.eloScale), 0.35, 3.0);

  const { muH, muA } = leagueGoalMeans(home.league, away.league);
  let lambdaH = muH * clamp(safeNum(home.attack, 1), 0.5, 2.5) * clamp(safeNum(away.defense, 1), 0.5, 2.2) * Math.pow(eloRatio, P.eloExponent);
  let lambdaA = muA * clamp(safeNum(away.attack, 1), 0.5, 2.5) * clamp(safeNum(home.defense, 1), 0.5, 2.2) * Math.pow(eloRatio, -P.eloExponent);

  const drivers = [];

  // Bookmaker odds, when present, are the strongest public signal: blend their implied
  // expected goals with the model's (geometric mean, market weight from calibration).
  const marketProbs = ov.useMarket === false ? null : marketProbabilities(fixture?.odds);
  let marketBlended = false;
  if (marketProbs) {
    const [mh, ma] = lambdasFromMarket(marketProbs[0], marketProbs[2], P.rho, lambdaH, lambdaA);
    const w = clamp(safeNum(P.marketWeight, 0.9), 0, 1);
    lambdaH = Math.pow(lambdaH, 1 - w) * Math.pow(mh, w);
    lambdaA = Math.pow(lambdaA, 1 - w) * Math.pow(ma, w);
    marketBlended = true;
    drivers.push(`Bookmaker odds blended (${Math.round(w * 100)}%)`);
  }

  if (ov.homeStrikerOut) { lambdaH *= 0.8; drivers.push(`${home.name} key striker out`); }
  if (ov.awayStrikerOut) { lambdaA *= 0.8; drivers.push(`${away.name} key striker out`); }
  if (ov.homeRotation) { lambdaH *= 0.88; lambdaA *= 1.06; drivers.push(`${home.name} heavy rotation`); }
  if (ov.awayRotation) { lambdaA *= 0.88; lambdaH *= 1.06; drivers.push(`${away.name} heavy rotation`); }
  if (ov.heavyPitch) { lambdaH *= 0.84; lambdaA *= 0.84; drivers.push('Rain / heavy pitch dampens goals'); }

  if (research) {
    const hx = adj.homeXgMult != null ? clamp(adj.homeXgMult, 0.7, 1.3) : 1;
    const ax = adj.awayXgMult != null ? clamp(adj.awayXgMult, 0.7, 1.3) : 1;
    lambdaH *= hx;
    lambdaA *= ax;
    const bits = [];
    if (Math.abs(hx - 1) >= 0.02) bits.push(`${home.name} xG ×${hx.toFixed(2)}`);
    if (Math.abs(ax - 1) >= 0.02) bits.push(`${away.name} xG ×${ax.toFixed(2)}`);
    if (homeEloShift) bits.push(`${home.name} Elo ${homeEloShift > 0 ? '+' : ''}${homeEloShift}`);
    if (awayEloShift) bits.push(`${away.name} Elo ${awayEloShift > 0 ? '+' : ''}${awayEloShift}`);
    drivers.push(`Research: ${bits.length ? bits.join(', ') : 'no material change'}`);
  }

  let drawMultiplier = (clamp(home.drawBias, 0.7, 1.35) + clamp(away.drawBias, 0.7, 1.35)) / 2;
  if (research && adj.drawMult != null) drawMultiplier *= clamp(adj.drawMult, 0.8, 1.25);
  if (ov.derbyVariance) {
    drawMultiplier *= 1.22;
    lambdaH *= 0.95;
    lambdaA *= 0.95;
    drivers.push('Derby / high variance boosts draw risk');
  }

  lambdaH = clamp(lambdaH, 0.2, 4.8);
  lambdaA = clamp(lambdaA, 0.2, 4.8);

  // Score matrix
  const maxGoals = P.maxGoals;
  const cells = [];
  let sumP = 0;
  for (let h = 0; h <= maxGoals; h++) {
    for (let a = 0; a <= maxGoals; a++) {
      let p = poissonPmf(h, lambdaH) * poissonPmf(a, lambdaA) * dixonColesTau(h, a, lambdaH, lambdaA, P.rho);
      if (h === a) p *= drawMultiplier;
      p = Math.max(0, safeNum(p, 0));
      cells.push({ h, a, p });
      sumP += p;
    }
  }
  const normBase = sumP > 1e-12 ? sumP : 1;

  let pHome = 0, pDraw = 0, pAway = 0;
  let pOver15 = 0, pOver25 = 0, pOver35 = 0, pBttsYes = 0;
  let pHomeCleanSheet = 0, pAwayCleanSheet = 0;
  const scorelines = [];
  const matrix = [];
  for (let h = 0; h <= maxGoals; h++) matrix.push(new Array(maxGoals + 1).fill(0));

  for (const c of cells) {
    const p = c.p / normBase;
    matrix[c.h][c.a] = p;
    if (c.h > c.a) pHome += p;
    else if (c.h === c.a) pDraw += p;
    else pAway += p;
    const total = c.h + c.a;
    if (total >= 2) pOver15 += p;
    if (total >= 3) pOver25 += p;
    if (total >= 4) pOver35 += p;
    if (c.h >= 1 && c.a >= 1) pBttsYes += p;
    if (c.a === 0) pHomeCleanSheet += p;
    if (c.h === 0) pAwayCleanSheet += p;
    scorelines.push({ score: `${c.h}-${c.a}`, h: c.h, a: c.a, p });
  }

  const total1X2 = pHome + pDraw + pAway || 1;
  pHome = clamp(pHome / total1X2, 0.01, 0.98);
  pDraw = clamp(pDraw / total1X2, 0.01, 0.98);
  pAway = clamp(pAway / total1X2, 0.01, 0.98);
  const re = pHome + pDraw + pAway;
  pHome /= re; pDraw /= re; pAway /= re;

  const dnbBase = pHome + pAway || 1;
  const dnbHome = clamp(pHome / dnbBase, 0.01, 0.99);
  const dnbAway = 1 - dnbHome;

  const topScorelines = [...scorelines].sort((x, y) => y.p - x.p).slice(0, 6);

  const outcomes = [
    { code: '1', p: pHome },
    { code: 'X', p: pDraw },
    { code: '2', p: pAway },
  ].sort((x, y) => y.p - x.p);

  const probForCode = (code) => {
    switch (code) {
      case '1': return pHome;
      case 'X': return pDraw;
      case '2': return pAway;
      case '1X': return pHome + pDraw;
      case 'X2': return pDraw + pAway;
      case '12': return pHome + pAway;
      default: return outcomes[0].p;
    }
  };

  let pick = outcomes[0].code;
  let pickProb = outcomes[0].p;
  let forced = false;
  if (ov.forcePick && ov.forcePick !== 'AUTO') {
    pick = ov.forcePick;
    pickProb = probForCode(pick);
    forced = true;
  }
  const modelPick = outcomes[0].code;
  const modelPickProb = outcomes[0].p;

  let riskTag = RISK.BALANCED;
  if (modelPickProb >= 0.55 && !ov.derbyVariance) riskTag = RISK.BANKER;
  else if (pDraw >= 0.28 || Math.abs(pHome - pAway) < 0.09) riskTag = RISK.TIGHT;
  else if (modelPick === '2' && pAway < 0.48) riskTag = RISK.UPSET;

  // Optional bookmaker odds -> edge
  const odds = fixture?.odds || {};
  const market = {};
  for (const code of ['1', 'X', '2']) {
    const o = safeNum(odds[code], 0);
    const imp = impliedProb(o);
    market[code] = o > 1 && imp ? { odds: o, implied: imp, edge: probForCode(code) - imp, ev: probForCode(code) * o - 1 } : null;
  }
  const overround = ['1', 'X', '2'].every((c) => market[c])
    ? market['1'].implied + market['X'].implied + market['2'].implied - 1
    : null;
  const bestValue = ['1', 'X', '2']
    .filter((c) => market[c])
    .map((c) => ({ code: c, ...market[c] }))
    .sort((x, y) => y.edge - x.edge)[0] || null;

  const sign = eloDiff >= 0 ? '+' : '';
  const reasoningLine1 = `Model projects ${home.name} ${lambdaH.toFixed(2)} – ${lambdaA.toFixed(2)} ${away.name} xG (Elo gap ${sign}${Math.round(eloDiff)}).`;
  const reasoningLine2 =
    drivers.length > 0
      ? `Active adjustments: ${drivers.join(' · ')}.`
      : riskTag === RISK.BANKER
        ? `Strong baseline edge favors ${modelPick === '1' ? home.name : modelPick === '2' ? away.name : 'the draw'} with lower draw dispersion.`
        : `Tight matchup variance — consider double-chance coverage in jackpot portfolios.`;

  return {
    fixtureId: fixture?.id ?? null,
    home,
    away,
    eloDiff,
    lambdaH,
    lambdaA,
    pHome,
    pDraw,
    pAway,
    pOver15: clamp(pOver15, 0.02, 0.99),
    pOver25: clamp(pOver25, 0.02, 0.99),
    pOver35: clamp(pOver35, 0.01, 0.99),
    pBttsYes: clamp(pBttsYes, 0.02, 0.99),
    pHomeCleanSheet,
    pAwayCleanSheet,
    dnbHome,
    dnbAway,
    topScorelines,
    matrix,
    pick,
    pickProb,
    forced,
    modelPick,
    modelPickProb,
    riskTag,
    drivers,
    market,
    marketBlended,
    overround,
    bestValue,
    reasoningLine1,
    reasoningLine2,
    overrides: ov,
    research,
    probForCode,
  };
}

export function analyzeSlate(fixtures, teams, params) {
  const index = buildTeamIndex(teams);
  return (fixtures || []).map((f) => analyzeFixture(f, index, params));
}
