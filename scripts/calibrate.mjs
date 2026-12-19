/**
 * Calibrate MatchQuant's prediction model on historical results.
 *
 *   node scripts/calibrate.mjs            # fit, backtest, write src/data/calibration.js
 *   node scripts/calibrate.mjs --dry      # fit and report only
 *
 * Data: data/raw/<DIV>_<SEASON>.csv from football-data.co.uk (results + closing odds).
 *
 * Method
 *  1. Replay every match in date order and keep a goal-difference weighted Elo per
 *     club (ClubElo conventions: K=20, 400-point base, ~60-point home edge), so that
 *     each match has the Elo both sides had *on the day*.
 *  2. Fit, by maximum likelihood on the score lines (Dixon-Coles bivariate Poisson):
 *       - per league: mean home goals (muH) and mean away goals (muA)
 *       - global: Elo slope k (lambda ratio = 10^(k * eloDiff)) and the DC rho
 *       - per club: residual attack / defence factors, time-decayed and shrunk to 1
 *  3. Hold out the newest season and score 1X2 log-loss / Brier / hit-rate for:
 *     the shipped hand-set parameters, the fitted model, Pinnacle's closing odds,
 *     and a fitted blend of model and market.
 *  4. Write the fitted numbers to src/data/calibration.js and the residual club
 *     factors into src/data/europe.js (attack/defense), keeping ClubElo ratings.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIVISIONS, FEDERATION_OF, norm, displayFromCsv, displayFromClubElo } from './club-names.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const RAW = join(here, '../data/raw');
const DRY = process.argv.includes('--dry');

const LEAGUE = DIVISIONS;
const HOLDOUT_SEASON = '2526';
const BURN_IN = new Set(['2122']); // Elo warm-up only, not used for fitting

// ---------- data ----------
function parseCsv(text) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const head = lines[0].split(',');
  return lines.slice(1).map((l) => {
    const cells = l.split(',');
    const row = {};
    head.forEach((h, i) => { row[h] = cells[i]; });
    return row;
  });
}
function parseDate(s) {
  const [d, m, y] = s.split('/').map(Number);
  return new Date(Date.UTC(y < 100 ? 2000 + y : y, m - 1, d));
}
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };

const matches = [];
for (const f of readdirSync(RAW)) {
  const m = /^([A-Z0-9]+)_(\d{4})\.csv$/.exec(f);
  if (!m) continue;
  const [, div, season] = m;
  for (const r of parseCsv(readFileSync(join(RAW, f), 'utf8'))) {
    if (!r.HomeTeam || r.FTHG === undefined || r.FTHG === '') continue;
    const odds = (h, d, a) => (num(r[h]) > 1 && num(r[d]) > 1 && num(r[a]) > 1 ? [num(r[h]), num(r[d]), num(r[a])] : null);
    matches.push({
      div, season, league: LEAGUE[div], date: parseDate(r.Date), home: r.HomeTeam.trim(), away: r.AwayTeam.trim(),
      hg: num(r.FTHG), ag: num(r.FTAG),
      market: odds('PSCH', 'PSCD', 'PSCA') || odds('PSH', 'PSD', 'PSA') || odds('B365CH', 'B365CD', 'B365CA') || odds('B365H', 'B365D', 'B365A') || odds('AvgH', 'AvgD', 'AvgA'),
    });
  }
}
matches.sort((a, b) => a.date - b.date);
console.log(`Loaded ${matches.length} matches, ${new Set(matches.map((m) => m.div + m.home)).size} club-seasons`);

// ---------- Elo replay (ClubElo-style) ----------
const K = 20, HOME_PTS = 60;
const elo = new Map(); // key div|team -> rating
const leagueMean = (div) => {
  const vals = [...elo.entries()].filter(([k]) => k.startsWith(div + '|')).map(([, v]) => v);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 1500;
};
function getElo(div, team) {
  const k = `${div}|${team}`;
  if (!elo.has(k)) elo.set(k, leagueMean(div) - 120); // promoted / unseen club starts below the league average
  return elo.get(k);
}
let lastSeason = null;
for (const m of matches) {
  if (m.season !== lastSeason) { // soft season rollover: regress a little toward the league mean
    for (const [k, v] of elo) { const mean = leagueMean(k.split('|')[0]); elo.set(k, v + (mean - v) * 0.1); }
    lastSeason = m.season;
  }
  const eh = getElo(m.div, m.home), ea = getElo(m.div, m.away);
  m.eloH = eh; m.eloA = ea; m.eloDiff = eh - ea;
  const exp = 1 / (1 + 10 ** (-(eh + HOME_PTS - ea) / 400));
  const res = m.hg > m.ag ? 1 : m.hg === m.ag ? 0.5 : 0;
  const gd = Math.abs(m.hg - m.ag);
  const mult = gd <= 1 ? 1 : gd === 2 ? 1.5 : 1.75 + (gd - 3) * 0.125;
  const delta = K * mult * (res - exp);
  elo.set(`${m.div}|${m.home}`, eh + delta);
  elo.set(`${m.div}|${m.away}`, ea - delta);
}

// ---------- model ----------
const MAXG = 8;
const fact = [1]; for (let i = 1; i <= MAXG; i++) fact[i] = fact[i - 1] * i;
const pois = (k, l) => Math.exp(-l) * l ** k / fact[k];
function tau(h, a, lh, la, rho) {
  if (h === 0 && a === 0) return 1 - lh * la * rho;
  if (h === 0 && a === 1) return 1 + lh * rho;
  if (h === 1 && a === 0) return 1 + la * rho;
  if (h === 1 && a === 1) return 1 - rho;
  return 1;
}
/** 1X2 probabilities and the probability of the observed score line. */
function outcome(lh, la, rho, hg, ag) {
  let pH = 0, pD = 0, pA = 0, pObs = 0, sum = 0;
  for (let h = 0; h <= MAXG; h++) for (let a = 0; a <= MAXG; a++) {
    const p = Math.max(1e-12, pois(h, lh) * pois(a, la) * tau(h, a, lh, la, rho));
    sum += p;
    if (h > a) pH += p; else if (h === a) pD += p; else pA += p;
    if (h === hg && a === ag) pObs = p;
  }
  return { pH: pH / sum, pD: pD / sum, pA: pA / sum, pObs: pObs / sum };
}

const fitSet = matches.filter((m) => !BURN_IN.has(m.season) && m.season !== HOLDOUT_SEASON);
const holdout = matches.filter((m) => m.season === HOLDOUT_SEASON);
console.log(`Fit on ${fitSet.length} matches (${[...new Set(fitSet.map((m) => m.season))].join(', ')}), hold out ${holdout.length} (${HOLDOUT_SEASON})`);

// League goal means from the fit set
const leagueMu = {};
for (const div of Object.keys(LEAGUE)) {
  const ms = fitSet.filter((m) => m.div === div);
  leagueMu[div] = { muH: ms.reduce((s, m) => s + m.hg, 0) / ms.length, muA: ms.reduce((s, m) => s + m.ag, 0) / ms.length, n: ms.length };
}

function lambdas(m, k, att = null, def = null) {
  const mu = leagueMu[m.div];
  const r = 10 ** (k * m.eloDiff);
  const ah = att?.get(`${m.div}|${m.home}`) ?? 1, aa = att?.get(`${m.div}|${m.away}`) ?? 1;
  const dh = def?.get(`${m.div}|${m.home}`) ?? 1, da = def?.get(`${m.div}|${m.away}`) ?? 1;
  return [mu.muH * r * ah * da, mu.muA / r * aa * dh];
}
function scoreLogLik(set, k, rho, att, def) {
  let ll = 0;
  for (const m of set) { const [lh, la] = lambdas(m, k, att, def); ll += Math.log(outcome(lh, la, rho, m.hg, m.ag).pObs); }
  return ll;
}

// Fit k and rho by coordinate search on the score-line likelihood
let bestK = 0.0005, bestRho = -0.1;
for (let pass = 0; pass < 3; pass++) {
  let best = -Infinity;
  for (let k = 0.0002; k <= 0.0012; k += 0.00005) { const ll = scoreLogLik(fitSet, k, bestRho); if (ll > best) { best = ll; bestK = k; } }
  best = -Infinity;
  for (let rho = -0.2; rho <= 0.05; rho += 0.01) { const ll = scoreLogLik(fitSet, bestK, rho); if (ll > best) { best = ll; bestRho = rho; } }
}
console.log(`Fitted Elo slope k=${bestK.toFixed(5)} (lambda ratio 10^(k*diff); app eloExponent at eloScale 650 = ${(bestK * 650).toFixed(3)}), rho=${bestRho.toFixed(3)}`);

// Residual club attack/defence: time-decayed Poisson residuals, shrunk toward 1.
function fitResiduals(set, k, asOf, halfLifeDays = 240, prior = 60) {
  const att = new Map(), def = new Map();
  for (let it = 0; it < 6; it++) {
    const num = new Map(), den = new Map(), numD = new Map(), denD = new Map();
    for (const m of set) {
      const w = 0.5 ** ((asOf - m.date) / 86400000 / halfLifeDays);
      const [lh, la] = lambdas(m, k, att, def);
      const kh = `${m.div}|${m.home}`, ka = `${m.div}|${m.away}`;
      const ah = att.get(kh) ?? 1, aa = att.get(ka) ?? 1, dh = def.get(kh) ?? 1, da = def.get(ka) ?? 1;
      // attack of home: observed hg vs expected lh/ah ; defence of away: hg vs lh/da
      num.set(kh, (num.get(kh) || 0) + w * m.hg); den.set(kh, (den.get(kh) || 0) + w * lh / ah);
      num.set(ka, (num.get(ka) || 0) + w * m.ag); den.set(ka, (den.get(ka) || 0) + w * la / aa);
      numD.set(ka, (numD.get(ka) || 0) + w * m.hg); denD.set(ka, (denD.get(ka) || 0) + w * lh / da);
      numD.set(kh, (numD.get(kh) || 0) + w * m.ag); denD.set(kh, (denD.get(kh) || 0) + w * la / dh);
    }
    for (const key of num.keys()) {
      att.set(key, (num.get(key) + prior * 1) / (den.get(key) + prior)); // shrink toward 1 with `prior` pseudo-goals
      def.set(key, (numD.get(key) + prior * 1) / (denD.get(key) + prior));
    }
  }
  return { att, def };
}

// ---------- evaluation ----------
function devig(o) { const inv = o.map((x) => 1 / x); const s = inv.reduce((a, b) => a + b, 0); return inv.map((x) => x / s); }
function evaluate(name, probsFor, set) {
  let ll = 0, brier = 0, hits = 0, n = 0;
  for (const m of set) {
    const p = probsFor(m); if (!p) continue;
    const y = m.hg > m.ag ? 0 : m.hg === m.ag ? 1 : 2;
    ll -= Math.log(Math.max(1e-9, p[y]));
    brier += p.reduce((s, pi, i) => s + (pi - (i === y ? 1 : 0)) ** 2, 0);
    if (p.indexOf(Math.max(...p)) === y) hits++;
    n++;
  }
  const r = { name, n, logLoss: ll / n, brier: brier / n, hitRate: hits / n };
  console.log(`${name.padEnd(34)} n=${n}  log-loss ${r.logLoss.toFixed(4)}  Brier ${r.brier.toFixed(4)}  hit-rate ${(100 * r.hitRate).toFixed(1)}%`);
  return r;
}
const modelProbs = (k, rho, att, def) => (m) => { const [lh, la] = lambdas(m, k, att, def); const o = outcome(lh, la, rho, m.hg, m.ag); return [o.pH, o.pD, o.pA]; };
const marketProbs = (m) => (m.market ? devig(m.market) : null);

// The shipped model, replicated: baseGoals 1.35, home 1.12, away 0.9, eloScale 650, exponent 0.34, rho -0.075,
// with attack/defence derived from Elo (refresh-elo.mjs deriveRatings) – the double count we suspected.
function shippedProbs(m) {
  const derive = (e) => { const z = (e - 1700) / 150; return { attack: Math.min(2, Math.max(0.6, 1 + 0.22 * z)), defense: Math.min(1.6, Math.max(0.55, 1 - 0.14 * z)) }; };
  // our replayed Elo is centred ~1500; shift to ClubElo's typical centre (~1700) so deriveRatings behaves as in the app
  const eh = m.eloH + 200, ea = m.eloA + 200;
  const h = derive(eh), a = derive(ea);
  const ratio = Math.min(3, Math.max(0.35, 10 ** ((eh - ea) / 650)));
  const lh = 1.35 * h.attack * a.defense * ratio ** 0.34 * 1.12;
  const la = 1.35 * a.attack * h.defense * ratio ** -0.34 * 0.9;
  const o = outcome(lh, la, -0.075, m.hg, m.ag); return [o.pH, o.pD, o.pA];
}

const asOfFit = fitSet[fitSet.length - 1].date;
const resFit = fitResiduals(fitSet, bestK, asOfFit);

console.log('\n=== Holdout season', HOLDOUT_SEASON, '===');
const withMarket = holdout.filter((m) => m.market);
evaluate('shipped hand-set model', shippedProbs, withMarket);
evaluate('fitted: league means + Elo', modelProbs(bestK, bestRho), withMarket);
evaluate('fitted + club residuals', modelProbs(bestK, bestRho, resFit.att, resFit.def), withMarket);
const mkt = evaluate('Pinnacle closing odds (de-vigged)', marketProbs, withMarket);

// Blend weight: choose on the last fit season, report on holdout
const lastFitSeason = [...new Set(fitSet.map((m) => m.season))].sort().pop();
const tune = fitSet.filter((m) => m.season === lastFitSeason && m.market);
let bestW = 0, bestLL = Infinity;
for (let w = 0; w <= 1.0001; w += 0.05) {
  const f = (m) => { const p = modelProbs(bestK, bestRho, resFit.att, resFit.def)(m), q = marketProbs(m); return p.map((pi, i) => (1 - w) * pi + w * q[i]); };
  let ll = 0, n = 0; for (const m of tune) { const p = f(m); const y = m.hg > m.ag ? 0 : m.hg === m.ag ? 1 : 2; ll -= Math.log(p[y]); n++; }
  if (ll / n < bestLL) { bestLL = ll / n; bestW = w; }
}
console.log(`\nMarket blend weight chosen on ${lastFitSeason}: w=${bestW.toFixed(2)}`);
evaluate(`blend model/market w=${bestW.toFixed(2)}`, (m) => { const p = modelProbs(bestK, bestRho, resFit.att, resFit.def)(m), q = marketProbs(m); return p.map((pi, i) => (1 - bestW) * pi + bestW * q[i]); }, withMarket);

// Per-league view of the fitted model on holdout
console.log('\nPer league (fitted + residuals vs market), holdout:');
for (const div of Object.keys(LEAGUE)) {
  const set = withMarket.filter((m) => m.div === div);
  if (!set.length) continue;
  const f = evaluate(`  ${LEAGUE[div]} model`, modelProbs(bestK, bestRho, resFit.att, resFit.def), set);
  const g = evaluate(`  ${LEAGUE[div]} market`, marketProbs, set);
}


// ---------- market-implied expected goals and the blend ----------
/** Solve (lambdaH, lambdaA) whose Dixon-Coles 1X2 matches de-vigged market probabilities. */
export function lambdasFromMarket(pH, pA, rho, muH = 1.5, muA = 1.2) {
  let lh = muH, la = muA;
  for (let i = 0; i < 25; i++) {
    const o = outcome(lh, la, rho, -1, -1);
    const eH = o.pH - pH, eA = o.pA - pA;
    if (Math.abs(eH) < 1e-4 && Math.abs(eA) < 1e-4) break;
    const d = 0.01;
    const oh = outcome(lh + d, la, rho, -1, -1), oa = outcome(lh, la + d, rho, -1, -1);
    const j11 = (oh.pH - o.pH) / d, j12 = (oa.pH - o.pH) / d, j21 = (oh.pA - o.pA) / d, j22 = (oa.pA - o.pA) / d;
    const det = j11 * j22 - j12 * j21;
    if (Math.abs(det) < 1e-9) break;
    lh = Math.min(5, Math.max(0.15, lh - (j22 * eH - j12 * eA) / det));
    la = Math.min(5, Math.max(0.15, la - (-j21 * eH + j11 * eA) / det));
  }
  return [lh, la];
}
const blendProbs = (w, k, rho, att, def) => (m) => {
  if (!m.market) return null;
  const [mh, ma] = lambdas(m, k, att, def);
  const q = devig(m.market);
  const mu = leagueMu[m.div];
  const [bh, ba] = lambdasFromMarket(q[0], q[2], rho, mu.muH, mu.muA);
  const lh = mh ** (1 - w) * bh ** w, la = ma ** (1 - w) * ba ** w;
  const o = outcome(lh, la, rho, m.hg, m.ag);
  return [o.pH, o.pD, o.pA];
};
console.log('\nBlend in expected-goals space (model^(1-w) * market^w), tuned on', lastFitSeason + ':');
let bestWx = 0, bestLLx = Infinity;
for (let w = 0; w <= 1.0001; w += 0.1) {
  let ll = 0, n = 0;
  for (const m of tune) { const p = blendProbs(w, bestK, bestRho, resFit.att, resFit.def)(m); const y = m.hg > m.ag ? 0 : m.hg === m.ag ? 1 : 2; ll -= Math.log(p[y]); n++; }
  console.log(`  w=${w.toFixed(1)} log-loss ${(ll / n).toFixed(4)}`);
  if (ll / n < bestLLx) { bestLLx = ll / n; bestWx = w; }
}
const W = Math.min(bestWx, 0.9); // keep at least a tenth of the model so research adjustments still move the number
const blendRes = evaluate(`xG blend w=${W.toFixed(1)} (holdout)`, blendProbs(W, bestK, bestRho, resFit.att, resFit.def), withMarket);
const mktLambdaCheck = evaluate('market-implied xG alone (holdout)', blendProbs(1, bestK, bestRho, resFit.att, resFit.def), withMarket);

// ---------- team database: this season's members, ClubElo ratings, residual factors ----------
const { EUROPE_TEAMS } = await import('../src/data/europe.js');
const clubelo = JSON.parse(readFileSync(join(here, '../data/cache/clubelo.json'), 'utf8'));
const byDisplayElo = new Map();
for (const [fed, clubs] of Object.entries(clubelo)) for (const c of clubs) byDisplayElo.set(`${fed}|${norm(displayFromClubElo(c.name))}`, c);
const existingByName = new Map(EUROPE_TEAMS.map((t) => [`${t.league}|${norm(t.name)}`, t]));
const usedIds = new Set();
const resNow = fitResiduals(matches.filter((m) => !BURN_IN.has(m.season)), bestK, matches[matches.length - 1].date);
const teams = [];
const notes = [];
for (const div of Object.keys(LEAGUE)) {
  const members = [...new Set(matches.filter((m) => m.season === HOLDOUT_SEASON && m.div === div).flatMap((m) => [m.home, m.away]))];
  // per-league linear map from replayed Elo to ClubElo scale, fitted on clubs present in both
  const pairs = members.map((csv) => { const c = byDisplayElo.get(`${FEDERATION_OF[div]}|${norm(displayFromCsv(csv))}`); return c ? [elo.get(`${div}|${csv}`), c.elo] : null; }).filter(Boolean);
  const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length, my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
  const slope = pairs.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pairs.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  for (const csv of members.sort()) {
    const name = displayFromCsv(csv);
    const c = byDisplayElo.get(`${FEDERATION_OF[div]}|${norm(name)}`);
    const eloValue = c ? c.elo : Math.round(my + slope * (elo.get(`${div}|${csv}`) - mx));
    if (!c) notes.push(`${LEAGUE[div]}: ${name} not on clubelo page, estimated ${eloValue} from results`);
    const prev = existingByName.get(`${LEAGUE[div]}|${norm(name)}`);
    let id = prev?.id || (c?.tlc ? c.tlc.toLowerCase() : norm(name).slice(0, 12));
    if (usedIds.has(id)) id = `${FEDERATION_OF[div].toLowerCase()}-${id}`;
    usedIds.add(id);
    const key = `${div}|${csv}`;
    teams.push({ id, name, league: LEAGUE[div], elo: eloValue, attack: Number((resNow.att.get(key) ?? 1).toFixed(3)), defense: Number((resNow.def.get(key) ?? 1).toFixed(3)), drawBias: 1 });
  }
}
console.log(`\nTeam database: ${teams.length} clubs across ${Object.keys(LEAGUE).length} leagues (this season's members).`);
for (const n of notes) console.log('  ' + n);
const dropped = EUROPE_TEAMS.filter((t) => !teams.some((x) => x.id === t.id)).map((t) => `${t.name} (${t.league})`);
if (dropped.length) console.log('  Dropped (not in the league this season): ' + dropped.join(', '));

const calibration = {
  fittedOn: new Date().toISOString().slice(0, 10),
  seasons: [...new Set(fitSet.map((m) => m.season))],
  holdout: { season: HOLDOUT_SEASON, matches: withMarket.length },
  eloScale: 650,
  eloExponent: Number((bestK * 650 / 0.9).toFixed(3)), // replayed-Elo slope converted to ClubElo's slightly narrower scale
  rho: Number(bestRho.toFixed(3)),
  marketWeight: Number(W.toFixed(2)),
  leagues: Object.fromEntries(Object.entries(leagueMu).map(([div, mu]) => [LEAGUE[div], { muH: Number(mu.muH.toFixed(3)), muA: Number(mu.muA.toFixed(3)) }])),
  global: { muH: Number((fitSet.reduce((s, m) => s + m.hg, 0) / fitSet.length).toFixed(3)), muA: Number((fitSet.reduce((s, m) => s + m.ag, 0) / fitSet.length).toFixed(3)) },
  holdoutScores: {
    model: { logLoss: Number(blendProbs ? evaluate('fitted model (holdout, for record)', modelProbs(bestK, bestRho, resFit.att, resFit.def), withMarket).logLoss.toFixed(4) : 0) },
    market: { logLoss: Number(mkt.logLoss.toFixed(4)), hitRate: Number(mkt.hitRate.toFixed(3)) },
    blend: { logLoss: Number(blendRes.logLoss.toFixed(4)), hitRate: Number(blendRes.hitRate.toFixed(3)) },
  },
};
if (DRY) { console.log('\n(dry run: nothing written)'); process.exit(0); }
writeFileSync(join(here, '../src/data/calibration.js'), `/**\n * GENERATED by scripts/calibrate.mjs on ${calibration.fittedOn} from football-data.co.uk results\n * (seasons ${calibration.seasons.join(', ')}; holdout ${HOLDOUT_SEASON}). Do not edit by hand: run npm run calibrate.\n */\nexport const CALIBRATION = ${JSON.stringify(calibration, null, 2)};\n`);
writeFileSync(join(here, '../src/data/europe.js'), `/**\n * GENERATED by scripts/calibrate.mjs on ${calibration.fittedOn}.\n * Members: this season's clubs per league (football-data.co.uk). Elo: clubelo.com (data/cache/clubelo.json,\n * refreshed by npm run refresh-elo). attack / defense: residual club factors fitted on results (1 = league average).\n * Do not edit by hand.\n */\nexport const EUROPE_RATINGS_DATE = '${calibration.fittedOn}';\nexport const EUROPE_SOURCE = 'clubelo.com ratings, calibrated on football-data.co.uk results';\nexport const EUROPE_TEAMS = ${JSON.stringify(teams, null, 2)};\n`);
console.log('\nWrote src/data/calibration.js and src/data/europe.js');
