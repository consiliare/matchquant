/**
 * MatchQuant research API as a Cloudflare Worker. Same routes as server/index.mjs:
 *   GET  /api/health
 *   POST /api/research/fixture   { fixture: { id, home:{name,league,elo}, away:{...}, baseline } }
 *
 * Bindings (wrangler.toml): SPEND (KV) for the daily ledger; vars MATCHQUANT_MODEL,
 * MATCHQUANT_EFFORT, MATCHQUANT_DAILY_CAP_KES, MATCHQUANT_KES_PER_USD, MATCHQUANT_TZ.
 * Secrets: ANTHROPIC_API_KEY (required for live research), MATCHQUANT_TOKEN (optional).
 */
import { researchFixture } from '../server/research.mjs';
import { mockReport } from '../server/mock.mjs';
import { spendLedger, reportCostUsd } from './spend.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, X-MatchQuant-Token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

function validateFixture(f) {
  const side = (s) => s && typeof s.name === 'string' && s.name.length < 80 && typeof s.league === 'string';
  return f && typeof f.id === 'string' && side(f.home) && side(f.away);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (!url.pathname.startsWith('/api/')) return json(404, { error: 'MatchQuant research API. Routes: /api/health, /api/research/fixture' });

    const TOKEN = env.MATCHQUANT_TOKEN || '';
    if (TOKEN && request.headers.get('x-matchquant-token') !== TOKEN) return json(401, { error: 'Bad token' });

    const MOCK = env.MATCHQUANT_MOCK === '1' || !env.ANTHROPIC_API_KEY;
    const MODEL = env.MATCHQUANT_MODEL || 'claude-opus-5-5';
    const ledger = spendLedger(env);

    if (url.pathname === '/api/health') {
      return json(200, { ok: true, mock: MOCK, model: MOCK ? 'mock' : MODEL, inFlight: 0, version: '1.4', host: 'cloudflare', spend: await ledger.spendStatus() });
    }

    if (url.pathname === '/api/research/fixture' && request.method === 'POST') {
      let body;
      try { body = await request.json(); } catch (e) { return json(400, { error: `Invalid JSON: ${e.message}` }); }
      const f = body?.fixture;
      if (!validateFixture(f)) return json(400, { error: 'fixture must have id, home{name,league}, away{name,league}' });
      if (!MOCK) {
        const refusal = await ledger.checkCap();
        if (refusal) return json(429, { error: refusal, code: 'daily_cap', spend: await ledger.spendStatus() });
      }
      const started = Date.now();
      try {
        const report = MOCK
          ? await mockReport(f)
          : await researchFixture(f, { apiKey: env.ANTHROPIC_API_KEY, model: MODEL, effort: env.MATCHQUANT_EFFORT || 'high', log: (m) => console.log(`[research ${f.home.name} v ${f.away.name}] ${m}`) });
        const usd = MOCK ? 0 : reportCostUsd(report.meta);
        const spend = MOCK ? await ledger.spendStatus() : await ledger.record(usd);
        console.log(`[research] ${f.home.name} v ${f.away.name} done in ${((Date.now() - started) / 1000).toFixed(1)}s${MOCK ? ' (mock)' : ` cost $${usd.toFixed(3)}`}`);
        return json(200, { fixtureId: f.id, report: { ...report, mock: MOCK, fetchedAt: new Date().toISOString(), cost: { usd: Math.round(usd * 1000) / 1000, kes: ledger.usdToKes(usd) } }, spend });
      } catch (e) {
        console.error(`[research] ${f.home.name} v ${f.away.name} failed: ${e.message}`);
        const status = e?.status === 429 ? 429 : e?.status === 401 ? 401 : 502;
        return json(status, { error: e.message || 'Research failed' });
      }
    }
    return json(404, { error: 'Not found' });
  },
};
