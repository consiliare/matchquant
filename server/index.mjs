/**
 * MatchQuant research server.
 *
 *   npm run server          dev: API only on :8787 (Vite proxies /api to it)
 *   npm start               prod: API + static dist/ on $PORT
 *
 * Env:
 *   ANTHROPIC_API_KEY       enables live research (or `ant auth login`)
 *   MATCHQUANT_MOCK=1       force mock research even with a key
 *   MATCHQUANT_MODEL        default claude-opus-5-5
 *   MATCHQUANT_EFFORT       low|medium|high|xhigh|max (default high)
 *   MATCHQUANT_TOKEN        optional shared secret; clients send X-MatchQuant-Token
 *   PORT                    default 8787
 */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockReport } from './mock.mjs';
import { spendStatus, checkCap, reserve, release, record, reportCostUsd, usdToKes } from './spend.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(here, '../dist');
const PORT = Number(process.env.PORT || 8787);
const SERVE_STATIC = process.argv.includes('--static') || process.env.MATCHQUANT_STATIC === '1';
const TOKEN = process.env.MATCHQUANT_TOKEN || '';

function hasCredentials() {
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return true;
  const home = process.env.HOME || process.env.USERPROFILE || '';
  return existsSync(join(home, '.config', 'anthropic'));
}
const MOCK = process.env.MATCHQUANT_MOCK === '1' || !hasCredentials();

let research = null;
async function getResearch() {
  if (MOCK) return mockReport;
  if (!research) research = (await import('./research.mjs')).researchFixture;
  return research;
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };

function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json' : headers['Content-Type'] || 'text/plain',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, X-MatchQuant-Token',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    ...headers,
  });
  res.end(data);
}

function readJson(req, limit = 64 * 1024) {
  return new Promise((resolvePromise, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolvePromise(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

function validateFixture(f) {
  const side = (s) => s && typeof s.name === 'string' && s.name.length < 80 && typeof s.league === 'string';
  return f && typeof f.id === 'string' && side(f.home) && side(f.away);
}

let inFlight = 0;
const MAX_INFLIGHT = Number(process.env.MATCHQUANT_CONCURRENCY || 4);

async function handleApi(req, res, url) {
  if (TOKEN && req.headers['x-matchquant-token'] !== TOKEN) return send(res, 401, { error: 'Bad token' });

  if (url.pathname === '/api/health') {
    return send(res, 200, { ok: true, mock: MOCK, model: MOCK ? 'mock' : (process.env.MATCHQUANT_MODEL || 'claude-opus-5-5'), inFlight, version: '1.4', spend: spendStatus() });
  }

  if (url.pathname === '/api/research/fixture' && req.method === 'POST') {
    if (inFlight >= MAX_INFLIGHT) return send(res, 429, { error: 'Too many concurrent research jobs; retry shortly' });
    let body;
    try { body = await readJson(req); } catch (e) { return send(res, 400, { error: `Invalid JSON: ${e.message}` }); }
    const f = body.fixture;
    if (!validateFixture(f)) return send(res, 400, { error: 'fixture must have id, home{name,league}, away{name,league}' });
    if (!MOCK) {
      const refusal = checkCap();
      if (refusal) return send(res, 429, { error: refusal, code: 'daily_cap', spend: spendStatus() });
      reserve();
    }
    inFlight++;
    const started = Date.now();
    try {
      const fn = await getResearch();
      const report = await fn(f, { log: (m) => console.log(`[research ${f.home.name} v ${f.away.name}] ${m}`) });
      const usd = MOCK ? 0 : reportCostUsd(report.meta);
      const spend = MOCK ? spendStatus() : record(usd);
      console.log(`[research] ${f.home.name} v ${f.away.name} done in ${((Date.now() - started) / 1000).toFixed(1)}s${MOCK ? ' (mock)' : ` cost $${usd.toFixed(3)} (KSh ${usdToKes(usd)}), today KSh ${spend.todayKes}`}`);
      return send(res, 200, { fixtureId: f.id, report: { ...report, mock: MOCK, fetchedAt: new Date().toISOString(), cost: { usd: Math.round(usd * 1000) / 1000, kes: usdToKes(usd) } }, spend });
    } catch (e) {
      console.error(`[research] ${f.home.name} v ${f.away.name} failed: ${e.message}`);
      const status = e?.status === 429 ? 429 : e?.status === 401 ? 401 : 502;
      return send(res, status, { error: e.message || 'Research failed' });
    } finally {
      inFlight--;
      if (!MOCK) release();
    }
  }
  return send(res, 404, { error: 'Not found' });
}

async function serveStatic(req, res, url) {
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path === '/' || path === '\\') path = '/index.html';
  let file = join(DIST, path);
  if (!file.startsWith(DIST)) return send(res, 403, 'Forbidden');
  try {
    const s = await stat(file);
    if (s.isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(DIST, 'index.html'); // SPA fallback
  }
  try {
    const data = await readFile(file);
    return send(res, 200, data, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': file.includes('assets') ? 'public, max-age=31536000, immutable' : 'no-cache' });
  } catch {
    return send(res, 404, 'Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') return send(res, 204, '');
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    if (SERVE_STATIC) return await serveStatic(req, res, url);
    return send(res, 404, { error: 'API only. Run with --static to serve dist/' });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: 'Internal error' });
  }
});

server.listen(PORT, () => {
  console.log(`MatchQuant research server on http://localhost:${PORT} ${MOCK ? '(MOCK mode: no Claude credentials found)' : `(live: ${process.env.MATCHQUANT_MODEL || 'claude-opus-5-5'})`}${SERVE_STATIC ? ' serving dist/' : ''}`);
});
