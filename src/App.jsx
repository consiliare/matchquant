import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { Plus, ClipboardPaste, Users, Trash2, Sparkles, RotateCcw, Activity, Play } from 'lucide-react';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import FixtureCard from './components/FixtureCard.jsx';
import QuickPaste from './components/QuickPaste.jsx';
import SlateSummary from './components/SlateSummary.jsx';
import TeamManager from './components/TeamManager.jsx';
import { Button } from './components/ui.jsx';
import { useSlate } from './hooks/useSlate.js';
import { EUROPE_RATINGS_DATE } from './data/teams.js';
import { analyzeSlate } from './engine/model.js';
import { runMonteCarloSlate } from './engine/montecarlo.js';
import { slateToText, slateToCsv, downloadBlob, copyText } from './engine/export.js';

function useToast() {
  const [toast, setToast] = useState(null);
  const show = useCallback((msg, tone = 'ok') => setToast({ msg, tone, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  return [toast, show];
}

function Shell() {
  const slate = useSlate();
  const { fixtures, teams, settings } = slate;
  const [pasteOpen, setPasteOpen] = useState(false);
  const [teamsOpen, setTeamsOpen] = useState(false);
  const [toast, showToast] = useToast();
  const [confirmClear, setConfirmClear] = useState(false);

  const analyses = useMemo(() => analyzeSlate(fixtures, teams), [fixtures, teams]);
  const sim = useMemo(
    () => runMonteCarloSlate(analyses, settings.hedgeMode, settings.iterations),
    [analyses, settings.hedgeMode, settings.iterations],
  );

  const actions = useMemo(() => ({
    updateFixture: slate.updateFixture,
    setOverride: slate.setOverride,
    setOdds: slate.setOdds,
    removeFixture: slate.removeFixture,
    swapFixture: slate.swapFixture,
    moveFixture: slate.moveFixture,
  }), [slate.updateFixture, slate.setOverride, slate.setOdds, slate.removeFixture, slate.swapFixture, slate.moveFixture]);

  const onCopy = async () => {
    const ok = await copyText(slateToText(analyses, sim, { title: settings.title, hedgeMode: settings.hedgeMode }));
    showToast(ok ? 'Slate copied to clipboard' : 'Clipboard blocked by browser', ok ? 'ok' : 'warn');
  };
  const onCsv = () => {
    downloadBlob(`${settings.title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'slate'}.csv`, slateToCsv(analyses, sim), 'text/csv');
    showToast('CSV downloaded');
  };
  const onJson = () => {
    downloadBlob(`matchquant-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(slate.exportState(), null, 2), 'application/json');
    showToast('Backup downloaded');
  };
  const onImportJson = async (file) => {
    try {
      const text = await file.text();
      slate.importState(JSON.parse(text));
      showToast('Backup restored');
    } catch (e) {
      showToast(`Could not restore: ${e.message}`, 'warn');
    }
  };
  const onPasteImport = (list, replace) => {
    if (replace) slate.clearFixtures();
    slate.addFixtures(list);
    showToast(`${list.length} fixture${list.length === 1 ? '' : 's'} added`);
  };
  const onClear = () => {
    if (!confirmClear) { setConfirmClear(true); setTimeout(() => setConfirmClear(false), 3000); return; }
    slate.clearFixtures();
    setConfirmClear(false);
    showToast('Slate cleared');
  };

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPasteOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="min-h-screen text-slate-100">
      <header className="sticky top-0 z-30 backdrop-blur bg-[#070b14]/85 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 mr-auto">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center"><Activity className="w-5 h-5 text-emerald-300" /></div>
            <div>
              <div className="text-base font-black tracking-tight text-white leading-none">MatchQuant</div>
              <div className="text-[10px] text-slate-500">Dixon-Coles · Monte Carlo · jackpot slate builder</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="primary" onClick={() => slate.addFixture()}><Plus className="w-4 h-4" /> Fixture</Button>
            <Button variant="ghost" onClick={() => setPasteOpen(true)} title="Ctrl+K"><ClipboardPaste className="w-4 h-4" /> Quick paste</Button>
            <Button variant="ghost" onClick={() => setTeamsOpen(true)}><Users className="w-4 h-4" /> Teams</Button>
            <Button variant="ghost" onClick={slate.loadSample} title="Load the 13-leg sample slate"><Sparkles className="w-4 h-4" /> Sample</Button>
            <Button variant="ghost" onClick={slate.resetOverrides} disabled={!fixtures.length} title="Clear all situational toggles and forced picks"><RotateCcw className="w-4 h-4" /> Reset adj.</Button>
            <Button variant={confirmClear ? 'danger' : 'ghost'} onClick={onClear} disabled={!fixtures.length}><Trash2 className="w-4 h-4" /> {confirmClear ? 'Confirm clear' : 'Clear'}</Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-sm font-semibold text-slate-300">
              {fixtures.length} fixture{fixtures.length === 1 ? '' : 's'} <span className="text-slate-600">·</span> <span className="text-slate-500 font-normal">analysis updates live</span>
            </h1>
            <div className="text-[10px] text-slate-500 flex items-center gap-1"><Play className="w-3 h-3" /> {sim.iterations ? `${(sim.iterations / 1000).toFixed(0)}k simulations` : 'idle'}</div>
          </div>

          {fixtures.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center space-y-3">
              <div className="text-slate-300 font-semibold">No fixtures yet</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">Add fixtures one at a time, paste a whole jackpot list, or load the 13-leg sample to explore the model.</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => slate.addFixture()}><Plus className="w-4 h-4" /> Add fixture</Button>
                <Button variant="ghost" onClick={() => setPasteOpen(true)}><ClipboardPaste className="w-4 h-4" /> Quick paste</Button>
                <Button variant="ghost" onClick={slate.loadSample}><Sparkles className="w-4 h-4" /> Load sample</Button>
              </div>
            </div>
          ) : (
            fixtures.map((f, i) => (
              <FixtureCard key={f.id} index={i} fixture={f} analysis={analyses[i]} finalPick={sim.picks[i]} teams={teams} actions={actions}
                isFirst={i === 0} isLast={i === fixtures.length - 1} />
            ))
          )}
        </section>

        <SlateSummary sim={sim} settings={settings} onSettings={slate.updateSettings} onCopy={onCopy} onCsv={onCsv} onJson={onJson} onImportJson={onImportJson} fixtureCount={fixtures.length} />
      </main>

      <footer className="max-w-7xl mx-auto px-4 pb-8 text-[10px] text-slate-600">
        MatchQuant v1.1 · {teams.length} clubs · European Elo from ClubElo ({EUROPE_RATINGS_DATE}) · data stays in this browser · Ctrl+K quick paste
      </footer>

      <QuickPaste open={pasteOpen} onClose={() => setPasteOpen(false)} teams={teams} onImport={onPasteImport} />
      <TeamManager open={teamsOpen} onClose={() => setTeamsOpen(false)} teams={teams} teamEdits={slate.teamEdits}
        onAdd={(t) => { slate.addCustomTeam(t); showToast(`${t.name} added`); }} onUpdate={slate.updateTeam}
        onRemove={(id) => { slate.removeCustomTeam(id); showToast('Club removed'); }} onResetEdits={() => { slate.resetTeamEdits(); showToast('Seeded ratings restored'); }} />

      {toast && (
        <div key={toast.id} role="status" className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl text-xs font-semibold shadow-2xl mq-fade-in ${toast.tone === 'warn' ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'}`}>
          {toast.msg}
        </div>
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
