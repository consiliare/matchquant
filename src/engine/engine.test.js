import { describe, it, expect } from 'vitest';
import { INITIAL_TEAMS, SAMPLE_13_PAIRINGS } from '../data/teams.js';
import { poissonPmf, dixonColesTau, mulberry32, clamp, impliedProb } from './math.js';
import { analyzeFixture, analyzeSlate, buildTeamIndex, RISK, lambdasFromMarket, marketProbabilities, leagueGoalMeans } from './model.js';
import { CALIBRATION } from '../data/calibration.js';
import { verdictFor } from './verdict.js';
import { ticketData } from './ticket.js';
import { runMonteCarloSlate, buildPicks } from './montecarlo.js';
import { parseFixtures, resolveTeam } from './parse.js';
import { slateToCsv, slateToText } from './export.js';

const index = buildTeamIndex(INITIAL_TEAMS);

describe('math', () => {
  it('poisson pmf sums to ~1 over a wide range', () => {
    let s = 0;
    for (let k = 0; k <= 25; k++) s += poissonPmf(k, 1.7);
    expect(s).toBeCloseTo(1, 6);
  });
  it('poisson tolerates garbage', () => {
    expect(poissonPmf('x', NaN)).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(poissonPmf(3, Infinity))).toBe(true);
  });
  it('dixon-coles raises 0-0 and 1-1 with negative rho', () => {
    expect(dixonColesTau(0, 0, 1.5, 1.2)).toBeGreaterThan(1);
    expect(dixonColesTau(1, 1, 1.5, 1.2)).toBeGreaterThan(1);
    expect(dixonColesTau(1, 0, 1.5, 1.2)).toBeLessThan(1);
    expect(dixonColesTau(2, 2, 1.5, 1.2)).toBe(1);
  });
  it('prng is deterministic', () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 5; i++) expect(a()).toBe(b());
  });
  it('clamp handles NaN', () => {
    expect(clamp(NaN, 0, 1)).toBe(0);
    expect(impliedProb(2)).toBeCloseTo(0.5);
    expect(impliedProb(0.5)).toBeNull();
  });
});

describe('analyzeFixture', () => {
  it('produces normalised 1X2 probabilities', () => {
    const a = analyzeFixture({ homeId: 'ars', awayId: 'cry' }, index);
    expect(a.pHome + a.pDraw + a.pAway).toBeCloseTo(1, 9);
    expect(a.pHome).toBeGreaterThan(a.pAway);
    expect(a.pick).toBe('1');
    expect(a.riskTag).toBe(RISK.BANKER);
  });
  it('is symmetric in strength: reversing a mismatch flips the favourite', () => {
    const a = analyzeFixture({ homeId: 'ars', awayId: 'cry' }, index);
    const b = analyzeFixture({ homeId: 'cry', awayId: 'ars' }, index);
    expect(b.pAway).toBeGreaterThan(b.pHome);
    expect(a.pHome).toBeGreaterThan(b.pAway); // home advantage
  });
  it('honours forced picks and double chance', () => {
    const a = analyzeFixture({ homeId: 'ars', awayId: 'cry', overrides: { forcePick: 'X2' } }, index);
    expect(a.pick).toBe('X2');
    expect(a.forced).toBe(true);
    expect(a.pickProb).toBeCloseTo(a.pDraw + a.pAway, 9);
  });
  it('striker out reduces that side xG', () => {
    const base = analyzeFixture({ homeId: 'liv', awayId: 'tot' }, index);
    const out = analyzeFixture({ homeId: 'liv', awayId: 'tot', overrides: { homeStrikerOut: true } }, index);
    expect(out.lambdaH).toBeLessThan(base.lambdaH);
    expect(out.drivers.length).toBe(1);
  });
  it('derby variance raises draw probability', () => {
    const base = analyzeFixture({ homeId: 'mun', awayId: 'mci' }, index);
    const derby = analyzeFixture({ homeId: 'mun', awayId: 'mci', overrides: { derbyVariance: true } }, index);
    expect(derby.pDraw).toBeGreaterThan(base.pDraw);
  });
  it('computes market edge when odds provided', () => {
    const a = analyzeFixture({ homeId: 'ars', awayId: 'cry', odds: { '1': 1.5, X: 4.5, '2': 7 } }, index);
    expect(a.market['1'].implied).toBeCloseTo(1 / 1.5);
    expect(a.overround).toBeGreaterThan(0);
    expect(a.bestValue).not.toBeNull();
  });
  it('blends bookmaker odds into the probabilities', () => {
    const plain = analyzeFixture({ homeId: 'ars', awayId: 'cry' }, index);
    const strongAway = analyzeFixture({ homeId: 'ars', awayId: 'cry', odds: { '1': 4.5, X: 3.8, '2': 1.75 } }, index);
    expect(plain.marketBlended).toBe(false);
    expect(strongAway.marketBlended).toBe(true);
    expect(strongAway.pAway).toBeGreaterThan(plain.pAway + 0.2);
    expect(strongAway.drivers.join(' ')).toMatch(/Bookmaker odds/);
    const ignored = analyzeFixture({ homeId: 'ars', awayId: 'cry', odds: { '1': 4.5, X: 3.8, '2': 1.75 }, overrides: { useMarket: false } }, index);
    expect(ignored.marketBlended).toBe(false);
  });
  it('ignores incomplete or absurd odds', () => {
    expect(marketProbabilities({ '1': 1.5, X: 0, '2': 7 })).toBeNull();
    expect(marketProbabilities({ '1': 2, X: 3.4, '2': 3.6 }).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });
  it('solves market lambdas that reproduce the target 1X2', () => {
    const [lh, la] = lambdasFromMarket(0.6, 0.18, CALIBRATION.rho);
    expect(lh).toBeGreaterThan(la);
    const a = analyzeFixture({ homeId: 'ars', awayId: 'cry', odds: { '1': 1 / 0.6, X: 1 / 0.22, '2': 1 / 0.18 } }, index);
    expect(a.pHome).toBeGreaterThan(0.55);
    expect(a.pHome).toBeLessThan(0.66);
  });
  it('uses per-league goal means and averages them across leagues', () => {
    const pl = leagueGoalMeans('Premier League', 'Premier League');
    expect(pl.muH).toBeCloseTo(CALIBRATION.leagues['Premier League'].muH, 9);
    const mixed = leagueGoalMeans('Premier League', 'La Liga');
    expect(mixed.muH).toBeCloseTo((CALIBRATION.leagues['Premier League'].muH + CALIBRATION.leagues['La Liga'].muH) / 2, 9);
    expect(leagueGoalMeans('Nope', 'Nah').muA).toBeCloseTo(CALIBRATION.global.muA, 9);
  });
  it('falls back safely on unknown ids', () => {
    const a = analyzeFixture({ homeId: 'nope', awayId: 'nah' }, index);
    expect(a.pHome + a.pDraw + a.pAway).toBeCloseTo(1, 9);
  });
  it('score matrix sums to 1', () => {
    const a = analyzeFixture({ homeId: 'bay', awayId: 'bvb' }, index);
    const s = a.matrix.flat().reduce((x, y) => x + y, 0);
    expect(s).toBeCloseTo(1, 9);
    expect(a.topScorelines[0].p).toBeGreaterThanOrEqual(a.topScorelines[1].p);
  });
});

describe('monte carlo', () => {
  const fixtures = SAMPLE_13_PAIRINGS.map(([h, a], i) => ({ id: `f${i}`, homeId: h, awayId: a }));
  const analyses = analyzeSlate(fixtures, INITIAL_TEAMS);

  it('agrees with analytic hit probability within noise', () => {
    const sim = runMonteCarloSlate(analyses, 'straight', 60000);
    expect(sim.n).toBe(13);
    expect(Math.abs(sim.expectedHits - sim.exactExpected)).toBeLessThan(0.05);
    expect(sim.distribution.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(sim.atLeast[0]).toBeCloseTo(1, 9);
    expect(sim.hitProb).toBeGreaterThanOrEqual(0);
  });
  it('hedging raises expected hits and line count', () => {
    const s = runMonteCarloSlate(analyses, 'straight', 20000);
    const h = runMonteCarloSlate(analyses, 'hedged', 20000);
    const m = runMonteCarloSlate(analyses, 'maxcover', 20000);
    expect(h.exactExpected).toBeGreaterThanOrEqual(s.exactExpected);
    expect(m.exactExpected).toBeGreaterThanOrEqual(h.exactExpected);
    expect(m.linesCount).toBeGreaterThanOrEqual(h.linesCount);
    expect(h.linesCount).toBe(Math.pow(2, h.hedgedCount));
  });
  it('is deterministic for a given seed', () => {
    const a = runMonteCarloSlate(analyses, 'straight', 10000, 7);
    const b = runMonteCarloSlate(analyses, 'straight', 10000, 7);
    expect(a.hitProb).toBe(b.hitProb);
  });
  it('handles empty slate', () => {
    const e = runMonteCarloSlate([], 'straight');
    expect(e.n).toBe(0);
    expect(e.picks).toEqual([]);
  });
  it('buildPicks never hedges forced picks', () => {
    const forced = analyzeFixture({ homeId: 'eve', awayId: 'ful', overrides: { forcePick: '2' } }, index);
    const picks = buildPicks([forced], 'maxcover');
    expect(picks[0].code).toBe('2');
  });
});

describe('parser', () => {
  it('resolves aliases, exact names, and partials', () => {
    expect(resolveTeam('Spurs', INITIAL_TEAMS).id).toBe('tot');
    expect(resolveTeam('Man City', INITIAL_TEAMS).id).toBe('mci');
    expect(resolveTeam('Arsenal FC', INITIAL_TEAMS).id).toBe('ars');
    expect(resolveTeam('Brentford', INITIAL_TEAMS).id).toBe('bre');
    expect(resolveTeam('Gor Mahia', INITIAL_TEAMS).id).toBe('gor');
    expect(resolveTeam('AFC Leopards', INITIAL_TEAMS).id).toBe('afc');
    expect(resolveTeam('Nonexistent United FC', INITIAL_TEAMS)).toBeNull();
  });
  it('parses mixed-format lines with odds', () => {
    const text = `1. Arsenal vs Chelsea
Brentford - Liverpool  2.10 3.40 3.20
Gor Mahia v AFC Leopards 15:00
Spurs @ Man Utd
Bad line without separator
Arsenal vs Arsenal`;
    const { fixtures, errors } = parseFixtures(text, INITIAL_TEAMS);
    expect(fixtures.length).toBe(4);
    expect(fixtures[0]).toMatchObject({ homeId: 'ars', awayId: 'che' });
    expect(fixtures[1].odds).toEqual({ '1': 2.1, X: 3.4, '2': 3.2 });
    expect(fixtures[2]).toMatchObject({ homeId: 'gor', awayId: 'afc' });
    expect(fixtures[3]).toMatchObject({ homeId: 'tot', awayId: 'mun' });
    expect(errors.length).toBe(2);
  });
});

describe('export', () => {
  it('renders csv and text', () => {
    const fixtures = [{ id: 'a', homeId: 'ars', awayId: 'che' }];
    const analyses = analyzeSlate(fixtures, INITIAL_TEAMS);
    const sim = runMonteCarloSlate(analyses, 'straight', 1000);
    const csv = slateToCsv(analyses, sim);
    expect(csv.split('\n').length).toBe(2);
    expect(csv).toContain('Arsenal');
    const txt = slateToText(analyses, sim, { title: 'Test' });
    expect(txt).toContain('Arsenal vs Chelsea');
  });
});

describe('research adjustments', () => {
  it('applies xG multipliers and elo shifts when research is attached', () => {
    const base = analyzeFixture({ homeId: 'liv', awayId: 'tot' }, index);
    const withResearch = analyzeFixture({
      homeId: 'liv', awayId: 'tot',
      research: { applied: true, adjustments: { homeXgMult: 0.85, awayXgMult: 1.1, drawMult: 1.0, homeEloShift: -40, awayEloShift: 20 } },
    }, index);
    expect(withResearch.lambdaH).toBeLessThan(base.lambdaH);
    expect(withResearch.pHome).toBeLessThan(base.pHome);
    expect(withResearch.drivers.some((d) => d.startsWith('Research'))).toBe(true);
    expect(withResearch.pHome + withResearch.pDraw + withResearch.pAway).toBeCloseTo(1, 9);
  });
  it('ignores research when applied is false and clamps extreme values', () => {
    const base = analyzeFixture({ homeId: 'liv', awayId: 'tot' }, index);
    const off = analyzeFixture({ homeId: 'liv', awayId: 'tot', research: { applied: false, adjustments: { homeXgMult: 0.5 } } }, index);
    expect(off.lambdaH).toBeCloseTo(base.lambdaH, 9);
    const extreme = analyzeFixture({ homeId: 'liv', awayId: 'tot', research: { applied: true, adjustments: { homeXgMult: 9, homeEloShift: 500 } } }, index);
    expect(extreme.lambdaH / base.lambdaH).toBeLessThan(1.8);
  });
});

describe('verdict', () => {
  it('names the pick in plain words', () => {
    const a = analyzeFixture({ homeId: 'ars', awayId: 'cry' }, index);
    const v = verdictFor(a);
    expect(v.headline).toMatch(/Arsenal to win|Arsenal or draw|Draw|Crystal Palace/);
    expect(v.detail.length).toBeGreaterThan(10);
    expect(v.odds).toMatch(/Draw \d+%/);
  });
  it('explains a forced pick', () => {
    const a = analyzeFixture({ homeId: 'ars', awayId: 'cry', overrides: { forcePick: 'X' } }, index);
    const v = verdictFor(a);
    expect(v.headline).toBe('Draw');
    expect(v.detail).toMatch(/Your own selection/);
  });
});

describe('ticket', () => {
  it('builds rows from the slate and graded history', () => {
    const analyses = analyzeSlate([{ homeId: 'ars', awayId: 'cry' }, { homeId: 'bay', awayId: 'bvb' }], INITIAL_TEAMS);
    const picks = buildPicks(analyses, 'hedged');
    const d = ticketData({ title: 'Test', analyses, picks, graded: [{ home: 'A', away: 'B', pick: '1', result: 'X' }, { home: 'C', away: 'D', pick: '2', result: '2' }], lines: 4 });
    expect(d.picks).toHaveLength(2);
    expect(d.picks[0].match).toBe('Arsenal v Crystal Palace');
    expect(d.graded.map((g) => g.hit)).toEqual([false, true]);
    expect(d.subtitle).toMatch(/2 games · 4 lines/);
  });
});
