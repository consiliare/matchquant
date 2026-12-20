import React, { useState } from 'react';
import { Trophy, Copy, Download, Upload, ChevronDown, Search, Info, BookmarkPlus, Share2 } from 'lucide-react';
import { Button } from './ui.jsx';
import { pct } from '../engine/math.js';
import { fmtUsd, fmtKes } from '../engine/cost.js';

const HEDGE_MODES = [
  { id: 'straight', label: 'Straight', desc: 'One pick per match. Fewest lines, lowest hit rate.' },
  { id: 'hedged', label: 'Hedged', desc: 'Double chance on the risky matches only.' },
  { id: 'maxcover', label: 'Max cover', desc: 'Double chance everywhere except bankers. Most lines.' },
];

function Big({ label, value, sub, tone = 'text-white' }) {
  return (
    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`text-xl font-black leading-tight ${tone}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}

function Distribution({ sim }) {
  if (!sim || sim.n === 0) return null;
  const max = Math.max(...sim.distribution);
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">How many you'd get right ({sim.iterations.toLocaleString()} simulations)</div>
      <div className="flex items-end gap-[3px] h-20 rounded-xl bg-slate-950/70 border border-slate-800 p-2">
        {sim.distribution.map((p, k) => (
          <div key={k} className="flex-1 flex flex-col items-center justify-end h-full" title={`${k} correct: ${pct(p, 2)}`}>
            <div className={`w-full rounded-sm ${k === sim.n ? 'bg-emerald-400' : k >= sim.n - 2 ? 'bg-emerald-600/80' : 'bg-slate-600'}`} style={{ height: `${max > 0 ? Math.max(2, (p / max) * 100) : 2}%` }} />
            <div className="text-[9px] text-slate-500 mt-1">{k}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SlateSummary({ onSave, onShareTicket, sim, settings, onSettings, onCopy, onCsv, onJson, onImportJson, fixtureCount, researchSummary }) {
  const fileRef = React.useRef(null);
  const [advanced, setAdvanced] = useState(false);
  const n = sim.n;
  const pAll = sim.exactHitProb;
  return (
    <aside className="space-y-3 lg:sticky lg:top-[72px] pb-2">
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 space-y-4 shadow-lg">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-amber-300 shrink-0" />
          <input value={settings.title} onChange={(e) => onSettings({ title: e.target.value })} aria-label="Slate title"
            className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-white focus:outline-none border-b border-transparent focus:border-slate-600" />
        </div>

        {n === 0 ? (
          <div className="text-xs text-slate-500">Add fixtures to see the verdict.</div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Big label="Expected right" value={sim.exactExpected.toFixed(1)} sub={`of ${n}`} tone="text-emerald-300" />
            <Big label={`All ${n} right`} value={pct(pAll, pAll < 0.01 ? 2 : 1)} sub={`1 in ${Math.round(1 / Math.max(1e-9, pAll)).toLocaleString()}`} tone="text-sky-300" />
            <Big label="Lines" value={sim.linesCount.toLocaleString()} sub={`${sim.hedgedCount} hedged`} tone={sim.linesCount > 64 ? 'text-amber-300' : 'text-white'} />
          </div>
        )}

        <div>
          <div className="grid grid-cols-3 gap-1">
            {HEDGE_MODES.map((m) => (
              <button key={m.id} type="button" onClick={() => onSettings({ hedgeMode: m.id })} title={m.desc}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold border transition ${settings.hedgeMode === m.id ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'}`}>{m.label}</button>
            ))}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{HEDGE_MODES.find((m) => m.id === settings.hedgeMode)?.desc}</div>
        </div>

        {researchSummary && n > 0 && (
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-slate-500 mb-1.5">
              <span className="inline-flex items-center gap-1"><Search className="w-3 h-3" /> Live research</span>
              <span className="normal-case text-slate-400">{researchSummary.done}/{n} researched{researchSummary.mock ? ' · mock' : ''}</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(researchSummary.done / Math.max(1, n)) * 100}%` }} />
            </div>
            {researchSummary.cost?.reports > 0 && (
              <div className="text-[10px] text-slate-300 mt-1.5 font-mono">
                This slate: {fmtKes(researchSummary.cost.kes)} ({fmtUsd(researchSummary.cost.usd)}) · {fmtKes(researchSummary.cost.kes / researchSummary.cost.reports)} per fixture
              </div>
            )}
            {researchSummary.spend && researchSummary.spend.capKes > 0 && (
              <div className="mt-1.5">
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Today's budget</span>
                  <span className={researchSummary.spend.remainingKes <= 0 ? 'text-rose-300' : 'text-slate-300'}>{fmtKes(researchSummary.spend.todayKes)} / {fmtKes(researchSummary.spend.capKes)}</span>
                </div>
                <div className="h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
                  <div className={`h-full transition-all ${researchSummary.spend.todayKes / researchSummary.spend.capKes > 0.85 ? 'bg-rose-400' : 'bg-sky-400'}`} style={{ width: `${Math.min(100, (researchSummary.spend.todayKes / researchSummary.spend.capKes) * 100)}%` }} />
                </div>
              </div>
            )}
            {researchSummary.errors > 0 && <div className="text-[10px] text-rose-300 mt-1">{researchSummary.errors} failed</div>}
            {researchSummary.done === 0 && <div className="text-[10px] text-slate-500 mt-1">Ratings only. Press Run research for live form, injuries and news.</div>}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <Button variant="ghost" size="xs" onClick={onCopy} disabled={!fixtureCount}><Copy className="w-3.5 h-3.5" /> Copy picks</Button>
          {onSave && <Button variant="ghost" size="xs" onClick={onSave} disabled={!fixtureCount} title="Save these picks so you can grade them later"><BookmarkPlus className="w-3.5 h-3.5" /> Save slate</Button>}
          {onShareTicket && <Button variant="primary" size="xs" onClick={onShareTicket} disabled={!fixtureCount} title="Make a ticket image to share"><Share2 className="w-3.5 h-3.5" /> Share ticket</Button>}
          <Button variant="ghost" size="xs" onClick={onCsv} disabled={!fixtureCount}><Download className="w-3.5 h-3.5" /> CSV</Button>
        </div>

        <button type="button" onClick={() => setAdvanced((v) => !v)} className="w-full flex items-center justify-between text-[11px] text-slate-400 hover:text-slate-200">
          <span>Advanced</span><ChevronDown className={`w-3.5 h-3.5 transition ${advanced ? 'rotate-180' : ''}`} />
        </button>

        {advanced && (
          <div className="space-y-3 mq-fade-in">
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {[['Bankers', sim.bankers, 'text-emerald-300'], ['Balanced', sim.balanced, 'text-slate-200'], ['Tight', sim.drawTraps, 'text-amber-300'], ['Upsets', sim.upsets, 'text-rose-300']].map(([l, v, c]) => (
                <div key={l} className="rounded-lg bg-slate-950/70 border border-slate-800 py-1.5"><div className={`text-base font-bold ${c}`}>{v}</div><div className="text-[9px] uppercase tracking-wider text-slate-500">{l}</div></div>
              ))}
            </div>
            <Distribution sim={sim} />
            {n > 0 && (
              <div className="grid grid-cols-3 gap-1.5">
                {[n, n - 1, n - 2].filter((k) => k >= 0).map((k) => (
                  <div key={k} className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1"><div className="text-[9px] uppercase tracking-wider text-slate-500">≥ {k} / {n}</div><div className="text-xs font-semibold text-slate-100 font-mono">{pct(sim.atLeast[k], sim.atLeast[k] < 0.01 ? 3 : 2)}</div></div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1"><div className="text-slate-500 uppercase tracking-wider">Fair combined odds</div><div className="text-slate-100 font-mono">{n ? sim.combinedFairOdds.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '—'}</div></div>
              <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1"><div className="text-slate-500 uppercase tracking-wider">Simulations</div>
                <div className="flex gap-1 mt-0.5">{[10000, 50000, 200000].map((k) => <button key={k} type="button" onClick={() => onSettings({ iterations: k })} className={`px-1.5 rounded font-mono ${settings.iterations === k ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>{k / 1000}k</button>)}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Button variant="ghost" size="xs" onClick={onJson}><Download className="w-3.5 h-3.5" /> Backup</Button>
              <Button variant="ghost" size="xs" onClick={() => fileRef.current?.click()}><Upload className="w-3.5 h-3.5" /> Restore</Button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportJson(f); e.target.value = ''; }} />
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-slate-900/40 border border-slate-800/60 p-3 text-[10px] text-slate-500 leading-relaxed flex gap-2">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <p>Estimates, not guarantees. Ratings come from ClubElo; research comes from AI agents reading the web and can be wrong. Never stake what you cannot afford to lose.</p>
      </div>
    </aside>
  );
}
