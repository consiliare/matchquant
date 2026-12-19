import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Drives per-fixture research against the backend. One request per fixture,
 * a few in flight at a time, so cards update as each report lands.
 */
export function apiBase(settings) {
  const b = (settings?.backendUrl || import.meta.env.VITE_DEFAULT_BACKEND_URL || '').trim().replace(/\/+$/, '');
  return b; // '' = same origin (Vite proxy in dev, --static server in prod)
}

async function postFixture(base, token, payload, signal) {
  const res = await fetch(`${base}/api/research/fixture`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { 'X-MatchQuant-Token': token } : {}) },
    body: JSON.stringify({ fixture: payload }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data.report;
}

export function useResearch({ settings, onReport }) {
  const [status, setStatus] = useState({}); // fixtureId -> { state: 'queued'|'running'|'done'|'error', error?, at? }
  const [health, setHealth] = useState(null); // { ok, mock, model } | { ok:false, error }
  const abortRef = useRef(null);
  const base = apiBase(settings);
  const token = settings?.backendToken || '';

  const checkHealth = useCallback(async () => {
    try {
      const res = await fetch(`${base}/api/health`, { headers: token ? { 'X-MatchQuant-Token': token } : {} });
      const data = await res.json();
      setHealth(res.ok ? data : { ok: false, error: data.error || `HTTP ${res.status}` });
    } catch (e) {
      setHealth({ ok: false, error: 'Research server not reachable' });
    }
  }, [base, token]);

  useEffect(() => { checkHealth(); }, [checkHealth]);

  const running = Object.values(status).some((s) => s.state === 'running' || s.state === 'queued');

  const run = useCallback(async (jobs, concurrency = 3) => {
    if (!jobs.length) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus((prev) => {
      const next = { ...prev };
      for (const j of jobs) next[j.id] = { state: 'queued' };
      return next;
    });
    let idx = 0;
    const worker = async () => {
      while (idx < jobs.length && !ctrl.signal.aborted) {
        const job = jobs[idx++];
        setStatus((p) => ({ ...p, [job.id]: { state: 'running', startedAt: Date.now() } }));
        try {
          const report = await postFixture(base, token, job, ctrl.signal);
          onReport(job.id, report);
          setStatus((p) => ({ ...p, [job.id]: { state: 'done', at: Date.now() } }));
        } catch (e) {
          if (ctrl.signal.aborted) { setStatus((p) => ({ ...p, [job.id]: { state: 'idle' } })); return; }
          setStatus((p) => ({ ...p, [job.id]: { state: 'error', error: e.message } }));
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  }, [base, token, onReport]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setStatus((p) => {
      const next = {};
      for (const [k, v] of Object.entries(p)) next[k] = v.state === 'running' || v.state === 'queued' ? { state: 'idle' } : v;
      return next;
    });
  }, []);

  return { status, health, running, run, cancel, checkHealth };
}
