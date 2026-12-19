import { useState, useMemo, useCallback } from 'react';

const STORAGE_KEY = 'matchquant.history.v1';
const OUTCOMES = ['1', 'X', '2'];
const RESULTS = new Set(OUTCOMES);

function readSlates() {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw == null) return [];
    const parsed = JSON.parse(raw);
    return parsed && parsed.version === 1 && Array.isArray(parsed.slates) ? parsed.slates : [];
  } catch {
    return [];
  }
}

function writeSlates(slates) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, slates }));
  } catch { /* quota or privacy mode: keep working in memory */ }
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Freeze a slate's picks into a plain, serialisable record. Fixtures without an analysis are skipped. */
export function snapshotSlate(fixtures, analyses, teamsById) {
  const rows = [];
  (fixtures || []).forEach((fx, i) => {
    const a = analyses && analyses[i];
    if (!a) return;
    const home = a.home || (teamsById && teamsById[fx.homeId]) || {};
    const away = a.away || (teamsById && teamsById[fx.awayId]) || {};
    const research = fx.research || null;
    rows.push({
      home: String(home.name || fx.homeId || '?'),
      away: String(away.name || fx.awayId || '?'),
      league: String(home.league || away.league || ''),
      pick: a.pick,
      pickProb: Number(a.pickProb) || 0,
      pHome: Number(a.pHome) || 0,
      pDraw: Number(a.pDraw) || 0,
      pAway: Number(a.pAway) || 0,
      riskTag: a.riskTag || 'Unknown',
      researched: Boolean(research),
      confidence: research && Number.isFinite(research.confidence) ? research.confidence : null,
      result: null,
    });
  });
  return { id: makeId(), savedAt: new Date().toISOString(), fixtures: rows };
}

function bucket() { return { n: 0, hits: 0, hitRate: 0 }; }
function tally(b, hit) { b.n += 1; if (hit) b.hits += 1; b.hitRate = b.hits / b.n; }

/** Accuracy and calibration over every fixture that has a recorded result. Null when nothing is graded. */
export function computeStats(slates) {
  let graded = 0; let hits = 0; let brierSum = 0; let logSum = 0;
  const byRisk = {};
  const researchedVsNot = { researched: bucket(), plain: bucket() };

  for (const slate of slates || []) {
    for (const f of slate.fixtures || []) {
      if (!RESULTS.has(f.result)) continue;
      const probs = { '1': f.pHome, 'X': f.pDraw, '2': f.pAway };
      const hit = f.pick === f.result;
      graded += 1;
      if (hit) hits += 1;
      brierSum += OUTCOMES.reduce((s, o) => s + ((probs[o] || 0) - (o === f.result ? 1 : 0)) ** 2, 0);
      logSum += -Math.log(Math.max(probs[f.result] || 0, 1e-6));
      const tag = f.riskTag || 'Unknown';
      if (!byRisk[tag]) byRisk[tag] = bucket();
      tally(byRisk[tag], hit);
      tally(f.researched ? researchedVsNot.researched : researchedVsNot.plain, hit);
    }
  }
  if (graded === 0) return null;
  return {
    graded,
    hits,
    hitRate: hits / graded,
    brier: brierSum / graded,
    logLoss: logSum / graded,
    byRisk,
    researchedVsNot,
  };
}

/** Saved slates with real results, persisted to localStorage. Newest slate first. */
export function useHistory() {
  const [slates, setSlates] = useState(readSlates);

  const commit = useCallback((updater) => {
    setSlates((prev) => {
      const next = updater(prev);
      writeSlates(next);
      return next;
    });
  }, []);

  const saveSlate = useCallback((entry) => {
    if (!entry || !Array.isArray(entry.fixtures)) return;
    commit((prev) => [entry, ...prev]);
  }, [commit]);

  const setResult = useCallback((slateId, index, result) => {
    const value = RESULTS.has(result) ? result : null;
    commit((prev) => prev.map((s) => (
      s.id !== slateId ? s : {
        ...s,
        fixtures: s.fixtures.map((f, i) => (i === index ? { ...f, result: value } : f)),
      }
    )));
  }, [commit]);

  const removeSlate = useCallback((slateId) => {
    commit((prev) => prev.filter((s) => s.id !== slateId));
  }, [commit]);

  const clearAll = useCallback(() => { commit(() => []); }, [commit]);

  const stats = useMemo(() => computeStats(slates), [slates]);

  return { slates, saveSlate, setResult, removeSlate, clearAll, stats };
}
