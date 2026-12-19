import { useCallback, useEffect, useMemo } from 'react';
import { INITIAL_TEAMS, SAMPLE_13_PAIRINGS, DEFAULT_OVERRIDES, TEAM_LIMITS } from '../data/teams.js';
import { clamp } from '../engine/math.js';
import { useLocalStorage } from './useLocalStorage.js';

export function newId() {
  try { if (crypto?.randomUUID) return crypto.randomUUID(); } catch { /* ignore */ }
  return `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function makeFixture(homeId, awayId, extra = {}) {
  return { id: newId(), homeId, awayId, overrides: { ...DEFAULT_OVERRIDES }, odds: { '1': '', X: '', '2': '' }, ...extra };
}

function sampleFixtures() {
  return SAMPLE_13_PAIRINGS.map(([h, a]) => makeFixture(h, a));
}

function sanitizeTeam(t) {
  return {
    ...t,
    elo: Math.round(clamp(t.elo, TEAM_LIMITS.elo.min, TEAM_LIMITS.elo.max)),
    attack: Number(clamp(t.attack, TEAM_LIMITS.attack.min, TEAM_LIMITS.attack.max).toFixed(2)),
    defense: Number(clamp(t.defense, TEAM_LIMITS.defense.min, TEAM_LIMITS.defense.max).toFixed(2)),
    drawBias: Number(clamp(t.drawBias, TEAM_LIMITS.drawBias.min, TEAM_LIMITS.drawBias.max).toFixed(2)),
  };
}

export function useSlate() {
  const [fixtures, setFixtures] = useLocalStorage('fixtures', sampleFixtures);
  const [customTeams, setCustomTeams] = useLocalStorage('customTeams', []);
  const [teamEdits, setTeamEdits] = useLocalStorage('teamEdits', {});
  const [settings, setSettings] = useLocalStorage('settings', {
    hedgeMode: 'straight',
    iterations: 50000,
    title: 'Weekend Jackpot',
    backendUrl: '',
    backendToken: '',
    autoApplyFlags: true,
  });

  const teams = useMemo(() => {
    const seeded = INITIAL_TEAMS.map((t) => (teamEdits[t.id] ? sanitizeTeam({ ...t, ...teamEdits[t.id] }) : t));
    const custom = (customTeams || []).map(sanitizeTeam);
    return [...seeded, ...custom];
  }, [customTeams, teamEdits]);

  // Drop saved fixtures whose clubs no longer exist (e.g. after a ratings refresh).
  useEffect(() => {
    const ids = new Set(teams.map((t) => t.id));
    setFixtures((prev) => {
      const next = prev.filter((f) => ids.has(f.homeId) && ids.has(f.awayId));
      return next.length === prev.length ? prev : next;
    });
  }, [teams, setFixtures]);

  const addFixture = useCallback((homeId, awayId) => {
    setFixtures((prev) => {
      const h = homeId || teams[0]?.id;
      const a = awayId || teams.find((t) => t.id !== h)?.id;
      return [...prev, makeFixture(h, a)];
    });
  }, [setFixtures, teams]);

  const addFixtures = useCallback((list) => {
    setFixtures((prev) => [
      ...prev,
      ...list.map((f) => makeFixture(f.homeId, f.awayId, f.odds ? { odds: { '1': f.odds['1'] ?? '', X: f.odds.X ?? '', '2': f.odds['2'] ?? '' } } : {})),
    ]);
  }, [setFixtures]);

  const updateFixture = useCallback((id, patch) => {
    setFixtures((prev) => prev.map((f) => (f.id === id ? { ...f, ...(typeof patch === 'function' ? patch(f) : patch) } : f)));
  }, [setFixtures]);

  const setOverride = useCallback((id, key, value) => {
    updateFixture(id, (f) => ({ overrides: { ...DEFAULT_OVERRIDES, ...f.overrides, [key]: value } }));
  }, [updateFixture]);

  const setOdds = useCallback((id, code, value) => {
    updateFixture(id, (f) => ({ odds: { ...(f.odds || {}), [code]: value }, oddsSource: 'manual' }));
  }, [updateFixture]);

  /** Attach a research report; optionally copy its boolean flags into the fixture's overrides. */
  const setResearch = useCallback((id, report, applyFlags = true) => {
    updateFixture(id, (f) => ({
      research: report ? { ...report, applied: true } : undefined,
      // bookmaker odds found by the agent feed the model's market blend unless the user typed their own
      odds: report?.odds && !f.oddsSource?.startsWith('manual') ? { '1': report.odds.home, X: report.odds.draw, '2': report.odds.away } : f.odds,
      oddsSource: report?.odds && !f.oddsSource?.startsWith('manual') ? `research:${report.odds.bookmaker || 'web'}` : f.oddsSource,
      overrides: report && applyFlags && report.flags
        ? { ...DEFAULT_OVERRIDES, ...f.overrides, ...report.flags, forcePick: f.overrides?.forcePick || 'AUTO' }
        : f.overrides,
    }));
  }, [updateFixture]);

  const toggleResearchApplied = useCallback((id) => {
    updateFixture(id, (f) => (f.research ? { research: { ...f.research, applied: f.research.applied === false } } : {}));
  }, [updateFixture]);

  const clearResearch = useCallback(() => {
    setFixtures((prev) => prev.map((f) => ({ ...f, research: undefined })));
  }, [setFixtures]);

  const removeFixture = useCallback((id) => setFixtures((prev) => prev.filter((f) => f.id !== id)), [setFixtures]);
  const swapFixture = useCallback((id) => updateFixture(id, (f) => ({ homeId: f.awayId, awayId: f.homeId })), [updateFixture]);
  const moveFixture = useCallback((id, dir) => {
    setFixtures((prev) => {
      const i = prev.findIndex((f) => f.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }, [setFixtures]);
  const clearFixtures = useCallback(() => setFixtures([]), [setFixtures]);
  const loadSample = useCallback(() => setFixtures(sampleFixtures()), [setFixtures]);
  const resetOverrides = useCallback(() => {
    setFixtures((prev) => prev.map((f) => ({ ...f, overrides: { ...DEFAULT_OVERRIDES } })));
  }, [setFixtures]);

  const addCustomTeam = useCallback((team) => {
    const id = `c_${team.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}_${Math.random().toString(36).slice(2, 6)}`;
    const t = sanitizeTeam({ id, league: 'Custom', ...team });
    setCustomTeams((prev) => [...prev, t]);
    return t;
  }, [setCustomTeams]);

  const updateTeam = useCallback((id, patch) => {
    if (INITIAL_TEAMS.some((t) => t.id === id)) {
      setTeamEdits((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), ...patch } }));
    } else {
      setCustomTeams((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    }
  }, [setTeamEdits, setCustomTeams]);

  const removeCustomTeam = useCallback((id) => {
    setCustomTeams((prev) => prev.filter((t) => t.id !== id));
    setFixtures((prev) => prev.filter((f) => f.homeId !== id && f.awayId !== id));
  }, [setCustomTeams, setFixtures]);

  const resetTeamEdits = useCallback(() => setTeamEdits({}), [setTeamEdits]);

  const updateSettings = useCallback((patch) => setSettings((prev) => ({ ...prev, ...patch })), [setSettings]);

  const exportState = useCallback(() => ({
    version: 1,
    exportedAt: new Date().toISOString(),
    fixtures,
    customTeams,
    teamEdits,
    settings,
  }), [fixtures, customTeams, teamEdits, settings]);

  const importState = useCallback((obj) => {
    if (!obj || typeof obj !== 'object') throw new Error('Invalid file');
    if (Array.isArray(obj.fixtures)) {
      setFixtures(obj.fixtures.filter((f) => f && f.homeId && f.awayId).map((f) => ({ ...makeFixture(f.homeId, f.awayId), ...f, id: f.id || newId() })));
    }
    if (Array.isArray(obj.customTeams)) setCustomTeams(obj.customTeams.filter((t) => t && t.id && t.name));
    if (obj.teamEdits && typeof obj.teamEdits === 'object') setTeamEdits(obj.teamEdits);
    if (obj.settings && typeof obj.settings === 'object') setSettings((prev) => ({ ...prev, ...obj.settings }));
  }, [setFixtures, setCustomTeams, setTeamEdits, setSettings]);

  return {
    fixtures, teams, settings,
    addFixture, addFixtures, updateFixture, setOverride, setOdds, removeFixture, swapFixture, moveFixture,
    setResearch, toggleResearchApplied, clearResearch,
    clearFixtures, loadSample, resetOverrides,
    customTeams, addCustomTeam, updateTeam, removeCustomTeam, resetTeamEdits, teamEdits,
    updateSettings, exportState, importState,
  };
}
