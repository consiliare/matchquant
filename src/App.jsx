import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import { Plus, ClipboardPaste, Users, Trash2, Sparkles, RotateCcw, Activity, Search, MoreHorizontal, Settings as SettingsIcon, Square, Eraser, Trophy, ListOrdered, Download, RefreshCw, BookmarkPlus, History, Share2 } from 'lucide-react';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import FixtureCard from './components/FixtureCard.jsx';
import QuickPaste from './components/QuickPaste.jsx';
import SlateSummary from './components/SlateSummary.jsx';
import TeamManager from './components/TeamManager.jsx';
import SettingsDialog from './components/SettingsDialog.jsx';
import PasswordPrompt from './components/PasswordPrompt.jsx';
import RunConfirm from './components/RunConfirm.jsx';
import HistoryView from './components/HistoryView.jsx';
import { useHistory, snapshotSlate } from './hooks/useHistory.js';
import { drawTicket, ticketData, shareTicket } from './engine/ticket.js';
import { Button } from './components/ui.jsx';
import { useSlate } from './hooks/useSlate.js';
import { useResearch } from './hooks/useResearch.js';
import { usePwa } from './hooks/usePwa.js';
import { EUROPE_RATINGS_DATE } from './data/teams.js';
import { analyzeSlate, buildTeamIndex } from './engine/model.js';
import { runMonteCarloSlate } from './engine/montecarlo.js';
import { slateToText, slateToCsv, downloadBlob, copyText } from './engine/export.js';
import { pct } from './engine/math.js';
import { slateCost } from './engine/cost.js';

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
    document.addEventListener('touchstart', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} title="More"
        className="w-10 h-10 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 border border-slate-700/60 flex items-center justify-center"><MoreHorizontal className="w-5 h-5" /></button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-60 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden z-40 mq-fade-in">
          {items.filter(Boolean).map((it, i) => it === 'sep' ? <div key={i} className="h-px bg-slate-800 my-1" /> : (
            <button key={it.label} type="button" role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick(); }}
              className={`w-full px-3 py-2.5 text-left text-sm flex items-center gap-2.5 disabled:opacity-40 ${it.danger ? 'text-rose-300 hover:bg-rose-500/10' : 'text-slate-200 hover:bg-slate-800'}`}>
              <it.icon className="w-4 h-4" /> {it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Phone-only strip under the header with the three headline numbers. Tapping opens the verdict view. */
function VerdictStrip({ sim, onOpen, hedgeMode }) {
  if (!sim.n) return null;
  const pAll = sim.exactHitProb;
  return (
    <button type="button" onClick={onOpen} className="lg:hidden w-full rounded-xl bg-slate-900/80 border border-slate-800 px-3 py-2 flex items-center gap-3 text-left active:bg-slate-800">
      <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
      <div className="flex-1 grid grid-cols-3 gap-2">
        <div><div className="text-[9px] uppercase tracking-wider text-slate-500">Expected</div><div className="text-sm font-black text-emerald-300 leading-tight">{sim.exactExpected.toFixed(1)}<span className="text-[10px] text-slate-500 font-normal"> / {sim.n}</span></div></div>
        <div><div className="text-[9px] uppercase tracking-wider text-slate-500">All right</div><div className="text-sm font-black text-sky-300 leading-tight">{pct(pAll, pAll < 0.01 ? 2 : 1)}</div></div>
        <div><div className="text-[9px] uppercase tracking-wider text-slate-500">Lines</div><div className="text-sm font-black text-white leading-tight">{sim.linesCount.toLocaleString()}<span className="text-[10px] text-slate-500 font-normal"> {hedgeMode}</span></div></div>
      </div>
      <span className="text-[10px] text-slate-500">Verdict ›</span>
    </button>
  );
}

function Shell() {
  const slate = useSlate();
  const { fixtures, teams, settings } = slate;
  const [pasteOpen, setPasteOpen] = useState(false);
  const [teamsOpen, setTeamsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const history = useHistory();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileView, setMobileView] = useState('fixtures'); // phones only: 'fixtures' | 'verdict'
  const [toast, showToast] = useToast();
  const [confirmClear, setConfirmClear] = useState(false);
  const pwa = usePwa();

  const analyses = useMemo(() => analyzeSlate(fixtures, teams), [fixtures, teams]);
  const sim = useMemo(() => runMonteCarloSlate(analyses, settings.hedgeMode, settings.iterations), [analyses, settings.hedgeMode, settings.iterations]);

  const onReport = useCallback((id, report) => slate.setResearch(id, report, settings.autoApplyFlags !== false), [slate.setResearch, settings.autoApplyFlags]);
  const research = useResearch({ settings, onReport });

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

  const needsPassword = research.health?.code === 'password';
  const [passwordOpen, setPasswordOpen] = useState(false);
  const askedRef = useRef(false);
  useEffect(() => {
    if (needsPassword && !settings.backendToken && !askedRef.current) { askedRef.current = true; setPasswordOpen(true); }
  }, [needsPassword, settings.backendToken]);
  const savePassword = useCallback((pw) => {
    slate.updateSettings({ backendToken: pw });
    setPasswordOpen(false);
    showToast('Checking password…');
  }, [slate, showToast]);
  const connectOrAsk = useCallback(() => {
    if (needsPassword) { setPasswordOpen(true); return false; }
    if (!research.health?.ok) { showToast('Research server not connected. Open Settings.', 'warn'); setSettingsOpen(true); return false; }
    return true;
  }, [needsPassword, research.health, showToast]);

  // Every run goes through a confirmation that shows the fixture count and the likely cost.
  const [pendingRun, setPendingRun] = useState(null); // { jobs, concurrency }
  const requestRun = useCallback((jobs, concurrency) => {
    if (!connectOrAsk()) return;
    setPendingRun({ jobs, concurrency });
  }, [connectOrAsk]);
  const confirmRun = useCallback(() => {
    if (!pendingRun) return;
    const { jobs, concurrency } = pendingRun;
    setPendingRun(null);
    research.run(jobs, concurrency);
    setMobileView('fixtures');
    showToast(`Researching ${jobs.length} fixture${jobs.length === 1 ? '' : 's'}${research.health?.mock ? ' (mock mode)' : ''}`);
  }, [pendingRun, research, showToast]);

  const runAll = useCallback((onlyMissing = false) => {
    const jobs = fixtures.filter((f) => !onlyMissing || !f.research).map(jobFor).filter(Boolean);
    if (!jobs.length) { showToast(fixtures.length ? 'Every fixture already has research' : 'Add fixtures first', 'warn'); return; }
    requestRun(jobs);
  }, [fixtures, jobFor, requestRun, showToast]);

  const runOne = useCallback((id) => {
    const f = fixtures.find((x) => x.id === id);
    const job = f && jobFor(f);
    if (!job) return;
    requestRun([job], 1);
  }, [fixtures, jobFor, requestRun]);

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
    cost: slateCost(fixtures, research.health?.spend?.kesPerUsd),
    spend: research.health?.spend || null,
  }), [fixtures, research.status, research.health]);

  const onCopy = async () => {
    const ok = await copyText(slateToText(analyses, sim, { title: settings.title, hedgeMode: settings.hedgeMode }));
    showToast(ok ? 'Picks copied to clipboard' : 'Clipboard blocked by browser', ok ? 'ok' : 'warn');
  };
  const onCsv = () => { downloadBlob(`${settings.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'slate'}.csv`, slateToCsv(analyses, sim), 'text/csv'); showToast('CSV downloaded'); };
  const onJson = () => { downloadBlob(`matchquant-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(slate.exportState(), null, 2), 'application/json'); showToast('Backup downloaded'); };
  const onImportJson = async (file) => {
    try { slate.importState(JSON.parse(await file.text())); showToast('Backup restored'); } catch (e) { showToast(`Could not restore: ${e.message}`, 'warn'); }
  };
  const onPasteImport = (list, replace) => { if (replace) slate.clearFixtures(); slate.addFixtures(list); setMobileView('fixtures'); showToast(`${list.length} fixture${list.length === 1 ? '' : 's'} added`); };
  const onClear = () => {
    if (!confirmClear) { setConfirmClear(true); setTimeout(() => setConfirmClear(false), 3000); showToast('Press Clear again to confirm', 'warn'); return; }
    research.cancel(); slate.clearFixtures(); setConfirmClear(false); showToast('Slate cleared');
  };
  const onInstall = async () => { const ok = await pwa.install(); showToast(ok ? 'MatchQuant installed' : 'Install dismissed', ok ? 'ok' : 'warn'); };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPasteOpen(true); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runAll(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [runAll]);

  useEffect(() => { if (pwa.offlineReady) { showToast('Ready to work offline'); pwa.dismissOffline(); } }, [pwa.offlineReady, pwa.dismissOffline, showToast]);

  const serverTone = research.health?.ok ? (research.health.mock ? 'bg-amber-400' : 'bg-emerald-400') : needsPassword ? 'bg-amber-400' : 'bg-rose-400';
  const serverLabel = research.health?.ok ? (research.health.mock ? 'mock research' : `live · ${research.health.model}`) : needsPassword ? 'enter password' : 'research server offline';

  const runButton = research.running ? (
    <Button variant="danger" size="md" onClick={research.cancel} className="whitespace-nowrap"><Square className="w-4 h-4" /> Stop ({researchSummary.running})</Button>
  ) : (
    <Button variant="primary" size="md" onClick={() => runAll(false)} disabled={!fixtures.length} title="Research every fixture (Ctrl+Enter)" className="whitespace-nowrap"><Search className="w-4 h-4" /> Run research</Button>
  );

  const onSaveSlate = useCallback(() => {
    const entry = snapshotSlate(fixtures, analyses, buildTeamIndex(teams));
    if (!entry.fixtures.length) { showToast('Nothing to save', 'warn'); return; }
    history.saveSlate(entry);
    showToast(`Saved ${entry.fixtures.length} picks. Enter results in the Results log after the matches.`);
  }, [fixtures, analyses, teams, history, showToast]);

  // Ticket image in the paper-slip style: this slate's picks plus the last graded slate from the results log.
  const onShareTicket = useCallback(async () => {
    if (!analyses.length) { showToast('Add fixtures first', 'warn'); return; }
    const lastGraded = history.slates.find((s) => s.fixtures.some((f) => f.result));
    const graded = lastGraded ? lastGraded.fixtures.filter((f) => f.result) : [];
    const data = ticketData({ title: settings.title || 'Jackpot', analyses, picks: sim.picks, graded, lines: sim.linesCount });
    try {
      const outcome = await shareTicket(drawTicket(data), `${(settings.title || 'ticket').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-ticket.png`);
      if (outcome === 'downloaded') showToast('Ticket image saved to your downloads');
      else if (outcome === 'shared') showToast('Ticket shared');
    } catch (e) { showToast(e.message || 'Could not make the ticket', 'warn'); }
  }, [analyses, sim, settings.title, history.slates, showToast]);

  const menuItems = [
    { icon: Search, label: 'Research missing only', onClick: () => runAll(true), disabled: !fixtures.length || research.running },
    { icon: Eraser, label: 'Clear research results', onClick: () => { slate.clearResearch(); showToast('Research cleared'); }, disabled: !researchSummary.done },
    'sep',
    { icon: BookmarkPlus, label: 'Save slate to results log', onClick: onSaveSlate, disabled: !fixtures.length },
    { icon: Share2, label: 'Share ticket image', onClick: onShareTicket, disabled: !fixtures.length },
    { icon: History, label: `Results log${history.stats ? ` · ${Math.round(history.stats.hitRate * 100)}% hit rate` : ''}`, onClick: () => setHistoryOpen(true) },
    'sep',
    { icon: Plus, label: 'Add a fixture', onClick: () => { slate.addFixture(); setMobileView('fixtures'); } },
    { icon: Users, label: 'Team database', onClick: () => setTeamsOpen(true) },
    { icon: Sparkles, label: 'Load sample slate', onClick: () => { slate.loadSample(); setMobileView('fixtures'); showToast('Sample slate loaded'); } },
    { icon: RotateCcw, label: 'Reset manual toggles', onClick: () => { slate.resetOverrides(); showToast('Toggles reset'); }, disabled: !fixtures.length },
    { icon: SettingsIcon, label: 'Settings', onClick: () => setSettingsOpen(true) },
    pwa.canInstall && !pwa.installed ? { icon: Download, label: 'Install app', onClick: onInstall } : null,
    'sep',
    { icon: Trash2, label: confirmClear ? 'Confirm clear slate' : 'Clear slate', onClick: onClear, disabled: !fixtures.length, danger: true },
  ];

  return (
    <div className="min-h-screen text-slate-100">
      <header className="sticky top-0 z-30 backdrop-blur bg-[#070b14]/85 border-b border-slate-800 pt-safe">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 flex items-center gap-2">
          <div className="flex items-center gap-2 mr-auto min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0"><Activity className="w-4 h-4 text-emerald-300" /></div>
            <div className="min-w-0">
              <div className="text-sm font-black tracking-tight text-white leading-none truncate">MatchQuant</div>
              <button type="button" onClick={() => (needsPassword ? setPasswordOpen(true) : setSettingsOpen(true))} className="text-[10px] text-slate-500 hover:text-slate-300 inline-flex items-center gap-1 whitespace-nowrap" title="Research server status (tap for settings)">
                <span className={`w-1.5 h-1.5 rounded-full ${serverTone}`} /><span>{serverLabel}</span>
              </button>
            </div>
          </div>
          <div className="hidden lg:flex items-center gap-2">
            <Button variant="ghost" onClick={() => slate.addFixture()} title="Add a fixture"><Plus className="w-4 h-4" /> Add</Button>
            <Button variant="ghost" onClick={() => setPasteOpen(true)} title="Paste a list (Ctrl+K)"><ClipboardPaste className="w-4 h-4" /> Paste</Button>
            {runButton}
          </div>
          <Menu items={menuItems} />
        </div>
      </header>

      {pwa.needRefresh && (
        <div className="max-w-7xl mx-auto px-3 sm:px-4 pt-3">
          <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-3 py-2 flex items-center gap-2 text-xs text-sky-200">
            <RefreshCw className="w-4 h-4 shrink-0" /><span className="flex-1">A new version of MatchQuant is ready.</span>
            <Button variant="primary" size="xs" onClick={pwa.update}>Update</Button>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4 pb-28 lg:pb-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-3 sm:gap-4 items-start">
        <section className={`space-y-2 ${mobileView === 'verdict' ? 'hidden lg:block' : ''}`}>
          <VerdictStrip sim={sim} hedgeMode={settings.hedgeMode} onOpen={() => setMobileView('verdict')} />
          <div className="flex items-center justify-between px-1">
            <h1 className="text-xs text-slate-400">
              <span className="text-slate-200 font-semibold">{fixtures.length}</span> fixture{fixtures.length === 1 ? '' : 's'}
              {fixtures.length > 0 && <> · <span className={researchSummary.done === fixtures.length ? 'text-emerald-300' : ''}>{researchSummary.done} researched</span></>}
              {researchSummary.running > 0 && <> · <span className="text-sky-300">{researchSummary.running} running</span></>}
            </h1>
            <div className="text-[10px] text-slate-600 hidden sm:block">Tap a team to change it · ⌄ for details</div>
          </div>

          {fixtures.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 p-8 sm:p-10 text-center space-y-3">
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
          {fixtures.length > 0 && (
            <div className="lg:hidden pt-1">
              <Button variant="ghost" className="w-full" onClick={() => slate.addFixture()}><Plus className="w-4 h-4" /> Add a fixture</Button>
            </div>
          )}
        </section>

        <div className={mobileView === 'fixtures' ? 'hidden lg:block' : ''}>
          <SlateSummary onSave={onSaveSlate} onShareTicket={onShareTicket} sim={sim} settings={settings} onSettings={slate.updateSettings} onCopy={onCopy} onCsv={onCsv} onJson={onJson} onImportJson={onImportJson} fixtureCount={fixtures.length} researchSummary={researchSummary} />
        </div>
      </main>

      <footer className="hidden lg:block max-w-7xl mx-auto px-4 pb-8 text-[10px] text-slate-600">
        MatchQuant v1.3 · {teams.length} clubs · Elo from ClubElo ({EUROPE_RATINGS_DATE}) · Ctrl+K paste · Ctrl+Enter run
      </footer>

      {/* Phone action bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#070b14]/95 backdrop-blur border-t border-slate-800 pb-safe">
        <div className="px-3 pt-2 flex items-center gap-2">
          <button type="button" onClick={() => setPasteOpen(true)} className="flex flex-col items-center justify-center w-16 h-12 rounded-xl text-slate-300 active:bg-slate-800">
            <ClipboardPaste className="w-5 h-5" /><span className="text-[10px] mt-0.5">Paste</span>
          </button>
          <div className="flex-1">
            {research.running ? (
              <button type="button" onClick={research.cancel} className="w-full h-12 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 font-semibold text-sm flex items-center justify-center gap-2"><Square className="w-4 h-4" /> Stop ({researchSummary.running} running)</button>
            ) : (
              <button type="button" onClick={() => runAll(false)} disabled={!fixtures.length} className="w-full h-12 rounded-xl bg-emerald-500 active:bg-emerald-400 disabled:opacity-40 text-slate-950 font-bold text-sm flex items-center justify-center gap-2"><Search className="w-4 h-4" /> Run research</button>
            )}
          </div>
          <button type="button" onClick={() => setMobileView((v) => (v === 'verdict' ? 'fixtures' : 'verdict'))} className={`flex flex-col items-center justify-center w-16 h-12 rounded-xl active:bg-slate-800 ${mobileView === 'verdict' ? 'text-emerald-300' : 'text-slate-300'}`}>
            {mobileView === 'verdict' ? <ListOrdered className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
            <span className="text-[10px] mt-0.5">{mobileView === 'verdict' ? 'Fixtures' : 'Verdict'}</span>
          </button>
        </div>
      </nav>

      <QuickPaste open={pasteOpen} onClose={() => setPasteOpen(false)} teams={teams} onImport={onPasteImport} />
      <TeamManager open={teamsOpen} onClose={() => setTeamsOpen(false)} teams={teams} teamEdits={slate.teamEdits}
        onAdd={(t) => { slate.addCustomTeam(t); showToast(`${t.name} added`); }} onUpdate={slate.updateTeam}
        onRemove={(id) => { slate.removeCustomTeam(id); showToast('Club removed'); }} onResetEdits={() => { slate.resetTeamEdits(); showToast('Seeded ratings restored'); }} />
      <HistoryView open={historyOpen} onClose={() => setHistoryOpen(false)} history={history} />
      <RunConfirm open={Boolean(pendingRun)} onClose={() => setPendingRun(null)} onConfirm={confirmRun} count={pendingRun?.jobs.length || 0}
        perFixtureKes={researchSummary.cost.reports ? researchSummary.cost.kes / researchSummary.cost.reports : 0} spend={research.health?.spend} mock={Boolean(research.health?.mock)} />
      <PasswordPrompt open={passwordOpen} onClose={() => setPasswordOpen(false)} current={settings.backendToken} wrong={Boolean(settings.backendToken) && needsPassword} onSave={savePassword} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onSettings={slate.updateSettings} health={research.health} onRecheck={research.checkHealth} />

      {toast && (
        <div key={toast.id} role="status" className={`fixed bottom-24 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-semibold shadow-2xl mq-fade-in whitespace-nowrap ${toast.tone === 'warn' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'}`}>{toast.msg}</div>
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
