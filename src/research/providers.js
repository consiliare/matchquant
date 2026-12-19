/**
 * Two ways to research a fixture:
 *  - backend: the Node server in server/ (needs an API key there)
 *  - claude:  inside a published Claude page, on the viewer's own Claude account
 * Both return the same report shape and expose { health(), research(job, {signal}), concurrency }.
 */
import { buildPrompt, normalizeReport } from './prompt.js';

export function apiBase(settings) {
  return (settings?.backendUrl || import.meta.env.VITE_DEFAULT_BACKEND_URL || '').trim().replace(/\/+$/, '');
}

export function backendProvider(settings) {
  const base = apiBase(settings);
  const token = settings?.backendToken || '';
  const headers = token ? { 'X-MatchQuant-Token': token } : {};
  return {
    kind: 'backend',
    concurrency: 3,
    async health() {
      try {
        const res = await fetch(`${base}/api/health`, { headers });
        const data = await res.json();
        if (res.ok) return { ...data, kind: 'backend' };
        if (res.status === 401) return { ok: false, kind: 'backend', code: 'password', error: token ? 'Wrong research password' : 'Research password needed' };
        return { ok: false, kind: 'backend', error: data.error || `HTTP ${res.status}` };
      } catch {
        return { ok: false, kind: 'backend', error: 'Research server not reachable' };
      }
    },
    async research(job, { signal } = {}) {
      const res = await fetch(`${base}/api/research/fixture`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ fixture: job }), signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data.report;
    },
  };
}

const COPY = {
  not_granted: 'You declined to let this page use your Claude account. Reload the page to be asked again.',
  sampling_disabled: 'Claude is not available on this account.',
  rate_limited: 'Claude usage limit reached for now. Try again a little later.',
  session_expired: 'Your Claude session expired. Sign in again and retry.',
  refused: 'Claude declined to research this fixture.',
  invalid_json: 'Claude returned an unreadable report. Try again.',
  empty_completion: 'Claude returned nothing. Try again.',
  prompt_too_large: 'The request was too large.',
  cancelled: 'Stopped.',
};

/** In-page provider for a page published on claude.ai. Resolves null outside such a page. */
export function claudeProvider() {
  let samplePromise = null;
  const getSample = () => {
    if (!samplePromise) samplePromise = (typeof window !== 'undefined' && window.claude?.use) ? window.claude.use('sample') : Promise.resolve(null);
    return samplePromise;
  };
  return {
    kind: 'claude',
    concurrency: 2,
    async health() {
      const sample = await getSample();
      if (!sample) return { ok: false, kind: 'claude', error: 'Claude is not available in this view' };
      let webSearch = true;
      try { const lim = await sample.limits(); webSearch = lim?.webSearch !== false; } catch { /* assume yes */ }
      return { ok: true, kind: 'claude', mock: false, model: 'your Claude account', webSearch };
    },
    async research(job, { signal } = {}) {
      const sample = await getSample();
      if (!sample) throw new Error('Claude is not available in this view');
      let raw;
      try {
        raw = await sample.json(buildPrompt(job), { webSearch: true, modelTier: 'complex', cache: false, signal });
      } catch (e) {
        const msg = COPY[e?.code] || e?.message || 'Research failed';
        const err = new Error(msg); err.code = e?.code; throw err;
      }
      const report = normalizeReport(raw);
      return { ...report, meta: { model: 'claude.ai', searches: report.sources.length }, mock: false, fetchedAt: new Date().toISOString() };
    },
  };
}

/** Pick the provider for this page load: in-page Claude when the page runs on claude.ai, else the backend. */
export function pickProvider(settings) {
  if (typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function') return claudeProvider();
  return backendProvider(settings);
}
