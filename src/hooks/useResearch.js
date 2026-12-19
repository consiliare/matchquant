import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pickProvider } from '../research/providers.js';

export { apiBase } from '../research/providers.js';

/**
 * Drives per-fixture research through whichever provider fits this page
 * (the backend server on the public site; in-page Claude when the page runs
 * inside claude.ai). One request per fixture, a few in flight at a time, so
 * cards update as each report lands.
 */
export function useResearch({ settings, onReport }) {
  const [status, setStatus] = useState({}); // fixtureId -> { state: 'queued'|'running'|'done'|'error'|'idle', error? }
  const [health, setHealth] = useState(null);
  const abortRef = useRef(null);
  const backendUrl = settings?.backendUrl;
  const backendToken = settings?.backendToken;
  const provider = useMemo(() => pickProvider({ backendUrl, backendToken }), [backendUrl, backendToken]);

  const checkHealth = useCallback(async () => {
    setHealth(await provider.health());
  }, [provider]);

  useEffect(() => { checkHealth(); }, [checkHealth]);

  const running = Object.values(status).some((s) => s.state === 'running' || s.state === 'queued');

  const run = useCallback(async (jobs, concurrency = provider.concurrency) => {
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
          const report = await provider.research(job, { signal: ctrl.signal });
          onReport(job.id, report);
          setStatus((p) => ({ ...p, [job.id]: { state: 'done', at: Date.now() } }));
          if (provider.kind === 'backend') provider.health().then(setHealth).catch(() => {});
        } catch (e) {
          if (ctrl.signal.aborted || e?.code === 'cancelled') { setStatus((p) => ({ ...p, [job.id]: { state: 'idle' } })); return; }
          setStatus((p) => ({ ...p, [job.id]: { state: 'error', error: e.message } }));
          if (e?.code === 'not_granted' || e?.code === 'sampling_disabled') { ctrl.abort(); setHealth({ ok: false, kind: provider.kind, error: e.message }); return; }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, jobs.length) }, worker));
  }, [provider, onReport]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setStatus((p) => {
      const next = {};
      for (const [k, v] of Object.entries(p)) next[k] = v.state === 'running' || v.state === 'queued' ? { state: 'idle' } : v;
      return next;
    });
  }, []);

  return { status, health, running, run, cancel, checkHealth, providerKind: provider.kind };
}
