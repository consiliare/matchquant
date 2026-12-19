import React from 'react';
import { Trophy, Layers, Copy, Download, Sparkles, Calculator, Info } from 'lucide-react';
import { Stat, Button } from './ui.jsx';
import { pct } from '../engine/math.js';

const HEDGE_MODES = [
  { id: 'straight', label: 'Straight', desc: 'Single pick on every leg' },
  { id: 'hedged', label: 'Hedged', desc: 'Double chance on tight / upset legs' },
  { id: 'maxcover', label: 'Max cover', desc: 'Double chance on every non-banker' },
];

function Distribution({ sim }) {
  if (!sim || sim.n === 0) return null;
  const max = Math.max(...sim.distribution);
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div className="text-[10px] uppercase tracking-wider text-slate-500">Legs correct distribution</div>
        <div className="text-[10px] text-slate-500">{sim.iterations.toLocaleString()} sims</div>
      </div>
      <div className="flex items-end gap-[3px] h-24 rounded-xl bg-slate-950/70 border border-slate-800 p-2">
        {sim.distribution.map((p, k) => {
          const h = max > 0 ? Math.max(2, (p / max) * 100) : 2;
          const tier = k === sim.n ? 'bg-emerald-400' : k >= sim.n - 2 ? 'bg-emerald-600/80' : 'bg-slate-600';
          return (
            <div key={k} className="flex-1 flex flex-col items-center justify-end h-full" title={`${k} correct: ${pct(p, 2)}`}>
              <div className={`w-full rounded-sm ${tier}`} style={{ height: `${h}%` }} />
              <div className="text-[9px] text-slate-500 mt-1">{k}</div>
            </div>
          );
        })}
      </div>
      <div className="grid grid-cols-3 gap-1.5 mt-2">
        {[sim.n, sim.n - 1, sim.n - 2].filter((k) => k >= 0).map((k) => (
          <div key={k} className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1">
            <div className="text-[9px] uppercase tracking-wider text-slate-500">≥ {k} / {sim.n}</div>
            <div className="text-xs font-semibold text-slate-100 font-mono">{pct(sim.atLeast[k], sim.atLeast[k] < 0.01 ? 3 : 2)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SlateSummary({ sim, settings, onSettings, onCopy, onCsv, onJson, onImportJson, fixtureCount }) {
  const fileRef = React.useRef(null);
  return (
    <aside className="space-y-4">
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-4 shadow-lg">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-300" />
          <input value={settings.title} onChange={(e) => onSettings({ title: e.target.value })} aria-label="Slate title"
            className="flex-1 bg-transparent text-sm font-semibold text-white focus:outline-none border-b border-transparent focus:border-slate-600" />
        </div>

        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5">Hedge policy</div>
          <div className="grid grid-cols-3 gap-1">
            {HEDGE_MODES.map((m) => (
              <button key={m.id} type="button" onClick={() => onSettings({ hedgeMode: m.id })} title={m.desc}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                  settings.hedgeMode === m.id ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}>{m.label}</button>
            ))}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{HEDGE_MODES.find((m) => m.id === settings.hedgeMode)?.desc}</div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Stat label="Expected correct" value={sim.n ? `${sim.exactExpected.toFixed(2)} / ${sim.n}` : '—'} sub={sim.n ? `MC ${sim.expectedHits.toFixed(2)}` : 'add fixtures'} tone="good" />
          <Stat label="P(all correct)" value={sim.n ? pct(sim.exactHitProb, sim.exactHitProb < 0.01 ? 3 : 2) : '—'} sub={sim.n ? `1 in ${Math.round(1 / Math.max(1e-9, sim.exactHitProb)).toLocaleString()}` : ''} tone="info" />
          <Stat label="Fair combined odds" value={sim.n ? sim.combinedFairOdds.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '—'} sub="no bookmaker margin" />
          <Stat label="Lines (perms)" value={sim.n ? sim.linesCount.toLocaleString() : '—'} sub={`${sim.hedgedCount} hedged leg${sim.hedgedCount === 1 ? '' : 's'}`} tone={sim.linesCount > 64 ? 'warn' : 'default'} />
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          {[
            ['Bankers', sim.bankers, 'text-emerald-300'],
            ['Balanced', sim.balanced, 'text-slate-200'],
            ['Tight', sim.drawTraps, 'text-amber-300'],
            ['Upsets', sim.upsets, 'text-rose-300'],
          ].map(([l, v, c]) => (
            <div key={l} className="rounded-lg bg-slate-950/70 border border-slate-800 py-1.5">
              <div className={`text-base font-bold ${c}`}>{v}</div>
              <div className="text-[9px] uppercase tracking-wider text-slate-500">{l}</div>
            </div>
          ))}
        </div>

        <Distribution sim={sim} />

        <div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1"><Calculator className="w-3 h-3" /> Simulation depth</div>
          <div className="grid grid-cols-3 gap-1">
            {[10000, 50000, 200000].map((n) => (
              <button key={n} type="button" onClick={() => onSettings({ iterations: n })}
                className={`px-2 py-1 rounded-lg text-[11px] font-mono border transition ${settings.iterations === n ? 'bg-slate-700 text-white border-slate-500' : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'}`}>
                {n / 1000}k
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-2 shadow-lg">
        <div className="text-[10px] uppercase tracking-wider text-slate-500 flex items-center gap-1"><Layers className="w-3 h-3" /> Export</div>
        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="ghost" onClick={onCopy} disabled={!fixtureCount}><Copy className="w-3.5 h-3.5" /> Copy slate</Button>
          <Button variant="ghost" onClick={onCsv} disabled={!fixtureCount}><Download className="w-3.5 h-3.5" /> CSV</Button>
          <Button variant="ghost" onClick={onJson}><Download className="w-3.5 h-3.5" /> Backup JSON</Button>
          <Button variant="ghost" onClick={() => fileRef.current?.click()}><Sparkles className="w-3.5 h-3.5" /> Restore JSON</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportJson(f); e.target.value = ''; }} />
        </div>
      </div>

      <div className="rounded-2xl bg-slate-900/40 border border-slate-800/60 p-3 text-[10px] text-slate-500 leading-relaxed flex gap-2">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <p>Probabilities come from a Dixon-Coles bivariate Poisson model driven by the ratings in the team database. They are estimates for decision support, not guarantees. Treat any wager as entertainment and never stake what you cannot afford to lose.</p>
      </div>
    </aside>
  );
}
