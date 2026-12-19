import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import { Plus, ClipboardPaste, Users, Trash2, Sparkles, RotateCcw, Activity, Search, MoreHorizontal, Settings as SettingsIcon, Square, Eraser } from 'lucide-react';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import FixtureCard from './components/FixtureCard.jsx';
import QuickPaste from './components/QuickPaste.jsx';
import SlateSummary from './components/SlateSummary.jsx';
import TeamManager from './components/TeamManager.jsx';
import SettingsDialog from './components/SettingsDialog.jsx';
import { Button } from './components/ui.jsx';
import { useSlate } from './hooks/useSlate.js';
import { useResearch } from './hooks/useResearch.js';
import { EUROPE_RATINGS_DATE } from './data/teams.js';
import { analyzeSlate } from './engine/model.js';
import { runMonteCarloSlate } from './engine/montecarlo.js';
import { slateToText, slateToCsv, downloadBlob, copyText } from './engine/export.js';

function useToast() {
  const [toast, setToast] = useState(null);
  const show = useCallback((msg, tone = 'ok') => setToast({ msg, tone, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);
  return [toast, show];
}

function Menu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <Button variant="ghost" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} title="More"><MoreHorizontal className="w-4 h-4" /></Button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden z-40 mq-fade-in">
          {items.map((it, i) => it === 'sep' ? <div key={i} className="h-px bg-slate-800 my-1" /> : (
            <button key={it.label} type="button" role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick(); }}
              className={`w-full px-3 py-2 text-left text-xs flex items-center gap-2 disabled:opacity-40 ${it.danger ? 'text-rose-300 hover:bg-rose-500/10' : 'text-slate-200 hover:bg-slate-800'}`}>
              <it.icon className="w-3.5 h-3.5" /> {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Shell() {
  const slate = useSlate();
  const { fixtures, teams, settings } = slate;
  const [pasteOpen, setPasteOpen] = useState(false);
  const [teamsOpen, setTeamsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, showToast] = useToast();
  const [confirmClear, setConfirmClear] = useState(false);

  const analyses = useMemo(() => analyzeSlate(fixtures, teams), [fixtures, teams]);
  const sim = useMemo(() => runMonteCarloSlate(analyses, settings.hedgeMode, settings.iterations), [analyses, settings.hedgeMode, settings.iterations]);

  const onReport = useCallback((id, report) => slate.setResearch(id, report, settings.autoApplyFlags !== false), [slate.setResearch, settings.autoApplyFlags]);
  const research = useResearch({ settings, onReport });

  // Build the job payload for a fixture from the current model baseline.
  const jobFor = useCallback((f) => {
    const a = analyses[fixtures.findIndex((x) => x.id === f.id)];
    if (!a) return null;
    return {
      id: f.id,
      home: { name: a.home.name, league: a.home.league, elo: a.home.elo },
      away: { name: a.away.name, league: a.away.league, elo: a.away.elo },
      baseline: { lambdaH: a.lambdaH.toFixed(2), lambdaA: a.lambdaA.toFixed(2), pHome: (a.pHome * 100).toFixed(0) + '%', pDraw: (a.pDraw * 100).toFixed(0) + '%', pAway: (a.pAway * 100).toFixed(0) + '%' },
    };
  }, [analyses, fixtures]);

  const runAll = useCallback((onlyMissing = false) => {
    const jobs = fixtures.filter((f) => !onlyMissing || !f.research).map(jobFor).filter(Boolean);
    if (!jobs.length) { showToast('Every fixture already has research'); return; }
    if (!research.health?.ok) { showToast('Research server not connected. Open Settings.', 'warn'); setSettingsOpen(true); return; }
    research.run(jobs);
    showToast(`Researching ${jobs.length} fixture${jobs.length === 1 ? '' : 's'}${research.health.mock ? ' (mock mode)' : ''}`);
  }, [fixtures, jobFor, research, showToast]);

  const runOne = useCallback((id) => {
    const f = fixtures.find((x) => x.id === id);
    const job = f && jobFor(f);
    if (!job) return;
    if (!research.health?.ok) { showToast('Research server not connected. Open Settings.', 'warn'); setSettingsOpen(true); return; }
    research.run([job], 1);
  }, [fixtures, jobFor, research, showToast]);

  const actions = useMemo(() => ({
    updateFixture: slate.updateFixture, setOverride: slate.setOverride, setOdds: slate.setOdds,
    removeFixture: slate.removeFixture, swapFixture: slate.swapFixture, moveFixture: slate.moveFixture,
    toggleResearchApplied: slate.toggleResearchApplied,
  }), [slate.updateFixture, slate.setOverride, slate.setOdds, slate.removeFixture, slate.swapFixture, slate.moveFixture, slate.toggleResearchApplied]);

  const researchSummary = useMemo(() => ({
    done: fixtures.filter((f) => f.research).length,
    errors: Object.values(research.status).filter((s) => s.state === 'error').length,
    running: Object.values(research.status).filter((s) => s.state === 'running' || s.state === 'queued').length,
    mock: fixtures.some((f) => f.research?.mock),
  }), [fixtures, research.status]);

  const onCopy = async () => {
    const ok = await copyText(slateToText(analyses, sim, { title: settings.title, hedgeMode: settings.hedgeMode }));
    showToast(ok ? 'Picks copied to clipboard' : 'Clipboard blocked by browser', ok ? 'ok' : 'warn');
  };
  const onCsv = () => { downloadBlob(`${settings.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'slate'}.csv`, slateToCsv(analyses, sim), 'text/csv'); showToast('CSV downloaded'); };
  const onJson = () => { downloadBlob(`matchquant-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(slate.exportState(), null, 2), 'application/json'); showToast('Backup downloaded'); };
  const onImportJson = async (file) => {
    try { slate.importState(JSON.parse(await file.text())); showToast('Backup restored'); } catch (e) { showToast(`Could not restore: ${e.message}`, 'warn'); }
  };
  const onPasteImport = (list, replace) => { if (replace) slate.clearFixtures(); slate.addFixtures(list); showToast(`${list.length} fixture${list.length === 1 ? '' : 's'} added`); };
  const onClear = () => {
    if (!confirmClear) { setConfirmClear(true); setTimeout(() => setConfirmClear(false), 3000); showToast('Press Clear again to confirm', 'warn'); return; }
    research.cancel(); slate.clearFixtures(); setConfirmClear(false); showToast('Slate cleared');
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPasteOpen(true); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runAll(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [runAll]);

  const serverTone = research.health?.ok ? (research.health.mock ? 'bg-amber-400' : 'bg-emerald-400') : 'bg-rose-400';
  const serverLabel = research.health?.ok ? (research.health.mock ? 'mock research' : `live · ${research.health.model}`) : 'research server offline';

  return (
    <div className="min-h-screen text-slate-100">
      <header className="sticky top-0 z-30 backdrop-blur bg-[#070b14]/85 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center gap-2">
          <div className="flex items-center gap-2 mr-auto min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0"><Activity className="w-4 h-4 text-emerald-300" /></div>
            <div className="min-w-0">
              <div className="text-sm font-black tracking-tight text-white leading-none truncate">MatchQuant</div>
              <button type="button" onClick={() => setSettingsOpen(true)} className="text-[10px] text-slate-500 hover:text-slate-300 inline-flex items-center gap-1 whitespace-nowrap" title="Research server status (click for settings)">
                <span className={`w-1.5 h-1.5 rounded-full ${serverTone}`} /><span className="hidden sm:inline">{serverLabel}</span>
              </button>
            </div>
          </div>
          <span className="hidden sm:block"><Button variant="ghost" onClick={() => slate.addFixture()} title="Add a fixture"><Plus className="w-4 h-4" /> Add</Button></span>
          <Button variant="ghost" onClick={() => setPasteOpen(true)} title="Paste a list (Ctrl+K)"><ClipboardPaste className="w-4 h-4" /><span className="hidden sm:inline">Paste</span></Button>
          {research.running ? (
            <Button variant="danger" onClick={research.cancel}><Square className="w-4 h-4" /><span className="whitespace-nowrap">Stop ({researchSummary.running})</span></Button>
          ) : (
            <Button variant="primary" size="md" onClick={() => runAll(false)} disabled={!fixtures.length} title="Research every fixture (Ctrl+Enter)"><Search className="w-4 h-4" /><span className="whitespace-nowrap">Run<span className="hidden sm:inline"> research</span></span></Button>
          )}
          <Menu items={[
            { icon: Search, label: 'Research missing only', onClick: () => runAll(true), disabled: !fixtures.length || research.running },
            { icon: Eraser, label: 'Clear research results', onClick: () => { slate.clearResearch(); showToast('Research cleared'); }, disabled: !researchSummary.done },
            'sep',
            { icon: Users, label: 'Team database', onClick: () => setTeamsOpen(true) },
            { icon: Sparkles, label: 'Load sample slate', onClick: () => { slate.loadSample(); showToast('Sample slate loaded'); } },
            { icon: RotateCcw, label: 'Reset manual toggles', onClick: () => { slate.resetOverrides(); showToast('Toggles reset'); }, disabled: !fixtures.length },
            { icon: SettingsIcon, label: 'Settings', onClick: () => setSettingsOpen(true) },
            'sep',
            { icon: Trash2, label: confirmClear ? 'Confirm clear slate' : 'Clear slate', onClick: onClear, disabled: !fixtures.length, danger: true },
          ]} />
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-4 items-start">
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h1 className="text-xs text-slate-400">
              <span className="text-slate-200 font-semibold">{fixtures.length}</span> fixture{fixtures.length === 1 ? '' : 's'}
              {fixtures.length > 0 && <> · <span className={researchSummary.done === fixtures.length ? 'text-emerald-300' : ''}>{researchSummary.done} researched</span></>}
              {researchSummary.running > 0 && <> · <span className="text-sky-300">{researchSummary.running} running</span></>}
            </h1>
            <div className="text-[10px] text-slate-600 hidden sm:block">Click a team to change it · ⌄ for details</div>
          </div>

          {fixtures.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center space-y-3">
              <div className="text-slate-200 font-semibold">Start with your fixtures</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">Paste a jackpot list or add matches one by one. Then press Run research and read the verdict.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => setPasteOpen(true)}><ClipboardPaste className="w-4 h-4" /> Paste a list</Button>
                <Button variant="ghost" onClick={() => slate.addFixture()}><Plus className="w-4 h-4" /> Add one</Button>
                <Button variant="ghost" onClick={slate.loadSample}><Sparkles className="w-4 h-4" /> Try the sample</Button>
              </div>
            </div>
          ) : (
            fixtures.map((f, i) => (
              <FixtureCard key={f.id} index={i} fixture={f} analysis={analyses[i]} finalPick={sim.picks[i]} teams={teams} actions={actions}
                research={{ status: research.status[f.id], runOne }} />
            ))
          )}
        </section>

        <SlateSummary sim={sim} settings={settings} onSettings={slate.updateSettings} onCopy={onCopy} onCsv={onCsv} onJson={onJson} onImportJson={onImportJson} fixtureCount={fixtures.length} researchSummary={researchSummary} />
      </main>

      <footer className="max-w-7xl mx-auto px-4 pb-8 text-[10px] text-slate-600">
        MatchQuant v1.2 · {teams.length} clubs · Elo from ClubElo ({EUROPE_RATINGS_DATE}) · Ctrl+K paste · Ctrl+Enter run
      </footer>

      <QuickPaste open={pasteOpen} onClose={() => setPasteOpen(false)} teams={teams} onImport={onPasteImport} />
      <TeamManager open={teamsOpen} onClose={() => setTeamsOpen(false)} teams={teams} teamEdits={slate.teamEdits}
        onAdd={(t) => { slate.addCustomTeam(t); showToast(`${t.name} added`); }} onUpdate={slate.updateTeam}
        onRemove={(id) => { slate.removeCustomTeam(id); showToast('Club removed'); }} onResetEdits={() => { slate.resetTeamEdits(); showToast('Seeded ratings restored'); }} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onSettings={slate.updateSettings} health={research.health} onRecheck={research.checkHealth} />

      {toast && (
        <div key={toast.id} role="status" className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-semibold shadow-2xl mq-fade-in ${toast.tone === 'warn' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'}`}>{toast.msg}</div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Shell />
    </ErrorBoundary>
  );
}
