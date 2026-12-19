/**
 * Deterministic fake research used when no Claude credentials are configured
 * (or MATCHQUANT_MOCK=1). Lets the whole UI flow be exercised offline.
 */
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Plausible 1X2 prices from the Elo gap (so mock mode does not distort the model's blend). */
function mockOdds(fixture) {
  const d = (Number(fixture.home?.elo) || 1700) - (Number(fixture.away?.elo) || 1700) + 60;
  const pH = 1 / (1 + 10 ** (-d / 400));
  const pD = 0.26 - Math.abs(d) / 4000;
  const h = pH * (1 - pD), a = (1 - pH) * (1 - pD);
  const price = (p) => Math.round((0.95 / Math.max(0.03, p)) * 100) / 100;
  return { home: price(h), draw: price(pD), away: price(a), bookmaker: 'Mock odds' };
}

export async function mockReport(fixture) {
  const seed = hash(`${fixture.home.name}|${fixture.away.name}`);
  const r = (k, lo, hi) => lo + (((seed >>> (k * 3)) % 1000) / 1000) * (hi - lo);
  await new Promise((res) => setTimeout(res, 800 + (seed % 1200)));
  const homeForm = r(1, -0.6, 0.8);
  const awayForm = r(2, -0.7, 0.7);
  const homeOut = r(3, 0, 1) > 0.75;
  const awayOut = r(4, 0, 1) > 0.8;
  return {
    summary: `[MOCK] ${fixture.home.name} come into this in ${homeForm > 0.2 ? 'good' : homeForm < -0.2 ? 'poor' : 'mixed'} form while ${fixture.away.name} are ${awayForm > 0.2 ? 'flying' : awayForm < -0.2 ? 'struggling' : 'inconsistent'}. ${homeOut ? `${fixture.home.name} are missing a key forward. ` : ''}No real web research was performed: configure ANTHROPIC_API_KEY to enable live agents.`,
    home: { form: 'W 2-1, D 1-1, L 0-2, W 3-0, W 1-0 (mock)', formScore: Number(homeForm.toFixed(2)), absences: homeOut ? ['First-choice striker (hamstring, mock)'] : [], doubts: [], lineupNotes: 'Mock data. Expected strongest XI.' },
    away: { form: 'L 0-1, W 2-0, D 2-2, L 1-3, W 1-0 (mock)', formScore: Number(awayForm.toFixed(2)), absences: awayOut ? ['Centre-back (suspended, mock)'] : [], doubts: ['Winger (knock, mock)'], lineupNotes: 'Mock data. Possible rotation after midweek.' },
    context: { motivation: 'Mock: both sides mid-table with little at stake.', headToHead: 'Mock: last four meetings split 2-2.', conditions: 'Mock: dry, mild, evening kick-off.', other: '' },
    adjustments: {
      homeXgMult: Number((1 + homeForm * 0.12 - (homeOut ? 0.1 : 0)).toFixed(2)),
      awayXgMult: Number((1 + awayForm * 0.12 - (awayOut ? 0.05 : 0)).toFixed(2)),
      drawMult: Number(r(5, 0.95, 1.1).toFixed(2)),
      homeEloShift: Math.round(homeForm * 40),
      awayEloShift: Math.round(awayForm * 40),
      rationale: 'Mock adjustments derived from a deterministic hash of the team names.',
    },
    flags: { homeStrikerOut: homeOut, awayStrikerOut: awayOut, homeRotation: false, awayRotation: r(6, 0, 1) > 0.7, derbyVariance: false, heavyPitch: false },
    confidence: Number(r(7, 0.35, 0.7).toFixed(2)),
    kickoff: '',
    matchStatus: 'unknown',
    finalScore: '',
    odds: mockOdds(fixture),
    sources: [{ title: 'Mock source: no live research performed', url: 'https://example.com/mock' }],
  };
}
