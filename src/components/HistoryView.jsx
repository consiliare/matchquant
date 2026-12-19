import React, { useState, useEffect } from 'react';
import { Trophy, Trash2, CheckCircle2 } from 'lucide-react';
import { Modal, Button, Badge, riskClass, leagueShort } from './ui.jsx';

const OUTCOMES = ['1', 'X', '2'];
const pct = (p) => `${Math.round((p || 0) * 100)}%`;

function Panel({ label, children, className = '' }) {
  return (
    <div className={`rounded-xl bg-slate-950/60 border border-slate-800 p-3 ${className}`}>
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      {children}
    </div>
  );
}

function RateLine({ name, b }) {
  if (!b || b.n === 0) return null;
  return (
    <div className="flex justify-between gap-2 text-xs text-slate-300">
      <span className="truncate">{name}</span>
      <span className="text-emerald-300 whitespace-nowrap">{pct(b.hitRate)} <span className="text-slate-500">({b.hits}/{b.n})</span></span>
    </div>
  );
}

function StatsStrip({ stats }) {
  if (!stats) {
    return (
      <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs text-slate-300 flex gap-2">
        <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
        <span>Save a slate before the matches, come back and tap the real result on each line. Scores build up here.</span>
      </div>
    );
  }
  const { graded, hits, hitRate, brier, logLoss, byRisk, researchedVsNot } = stats;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <Panel label="Graded"><div className="text-lg font-bold text-white">{graded}</div></Panel>
      <Panel label="Hit rate">
        <div className="text-lg font-bold text-emerald-300">{pct(hitRate)}</div>
        <div className="text-[10px] text-slate-500">{hits} of {graded} picks landed</div>
      </Panel>
      <Panel label="Brier (lower is better)">
        <div className="text-lg font-bold text-white">{brier.toFixed(3)}</div>
        <div className="text-[10px] text-slate-500">A flat 1/3-1/3-1/3 guess scores 0.667. Log loss {logLoss.toFixed(3)}.</div>
      </Panel>
      <Panel label="Researched vs plain">
        <RateLine name="Researched" b={researchedVsNot.researched} />
        <RateLine name="Plain" b={researchedVsNot.plain} />
      </Panel>
      <Panel label="By risk tag" className="col-span-2 sm:col-span-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
          {Object.keys(byRisk).sort().map((tag) => <RateLine key={tag} name={tag} b={byRisk[tag]} />)}
        </div>
      </Panel>
    </div>
  );
}

function ResultToggle({ value, pick, onChange }) {
  return (
    <div className="flex gap-1 shrink-0" role="group" aria-label="Real result">
      {OUTCOMES.map((o) => {
        const selected = value === o;
        const cls = !selected
          ? 'border-slate-700 text-slate-400 hover:text-white hover:border-slate-500'
          : o === pick ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'bg-rose-500 border-rose-400 text-slate-950';
        return (
          <button key={o} type="button" aria-pressed={selected} onClick={() => onChange(selected ? null : o)}
            className={`w-9 h-8 rounded-lg border text-xs font-bold transition ${cls}`}>
            {o}
          </button>
        );
      })}
    </div>
  );
}

function FixtureRow({ f, onResult }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 border-t border-slate-800 first:border-t-0">
      <div className="flex-1 min-w-[10rem]">
        <div className="text-xs text-slate-200 font-medium">{f.home} v {f.away}</div>
        <div className="text-[10px] text-slate-500">{f.league || 'League unknown'}</div>
      </div>
      <div className="flex items-center gap-1.5 text-xs text-slate-300">
        <span>Pick <span className="text-emerald-300 font-semibold">{f.pick}</span> · {pct(f.pickProb)}</span>
        <Badge className={riskClass(f.riskTag)}>{f.riskTag}</Badge>
        {f.researched && <Badge className="bg-sky-500/15 text-sky-300 border-sky-500/30">R</Badge>}
        {f.result && f.result === f.pick && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
      </div>
      <ResultToggle value={f.result} pick={f.pick} onChange={(r) => onResult(r)} />
    </div>
  );
}

function SlateCard({ slate, history }) {
  const graded = slate.fixtures.filter((f) => f.result).length;
  const leagues = [...new Set(slate.fixtures.map((f) => f.league).filter(Boolean))];
  return (
    <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <div>
          <div className="text-xs text-slate-200 font-semibold">{new Date(slate.savedAt).toLocaleString()}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            {slate.fixtures.length} fixtures · {graded} graded{leagues.length ? ` · ${leagues.map(leagueShort).join(' ')}` : ''}
          </div>
        </div>
        <Button variant="subtle" size="xs" onClick={() => history.removeSlate(slate.id)} aria-label="Remove slate">
          <Trash2 className="w-3.5 h-3.5" /> Remove
        </Button>
      </div>
      {slate.fixtures.map((f, i) => (
        <FixtureRow key={i} f={f} onResult={(r) => history.setResult(slate.id, i, r)} />
      ))}
    </div>
  );
}

function ClearAllButton({ onClear }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Button variant="danger" size="sm" onClick={() => { if (armed) { setArmed(false); onClear(); } else setArmed(true); }}>
      <Trash2 className="w-3.5 h-3.5" /> {armed ? 'Tap again to clear' : 'Clear all'}
    </Button>
  );
}

export default function HistoryView({ open, onClose, history }) {
  const slates = (history && history.slates) || [];
  return (
    <Modal open={open} onClose={onClose} title="Results log" wide>
      <div className="space-y-3">
        <StatsStrip stats={history ? history.stats : null} />
        {slates.length === 0 && (
          <div className="text-xs text-slate-500 text-center py-4">No saved slates yet.</div>
        )}
        {slates.map((s) => <SlateCard key={s.id} slate={s} history={history} />)}
        {slates.length > 0 && (
          <div className="flex justify-end pt-1">
            <ClearAllButton onClear={() => history.clearAll()} />
          </div>
        )}
      </div>
    </Modal>
  );
}
