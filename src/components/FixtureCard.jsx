import React, { useState } from 'react';
import { Trash2, ArrowLeftRight, ChevronDown, Users, Flame, CloudRain, Activity, Target } from 'lucide-react';
import TeamDropdown from './TeamDropdown.jsx';
import ResearchPanel, { ResearchDot } from './ResearchPanel.jsx';
import { Badge, Toggle, ProbBar, riskClass } from './ui.jsx';
import { PICK_OPTIONS } from '../data/teams.js';
import { pct } from '../engine/math.js';
import { verdictFor } from '../engine/verdict.js';

function Chip({ label, value, tone = 'text-slate-200' }) {
  return (
    <div className="rounded-lg bg-slate-950/70 border border-slate-800 px-2 py-1 min-w-0">
      <div className="text-[9px] uppercase tracking-wider text-slate-500 truncate">{label}</div>
      <div className={`text-xs font-semibold ${tone} truncate`}>{value}</div>
    </div>
  );
}

function OddsInput({ code, value, market, onChange }) {
  const edge = market?.edge;
  const tone = edge == null ? 'text-slate-500' : edge > 0.03 ? 'text-emerald-300' : edge < -0.03 ? 'text-rose-300' : 'text-slate-300';
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] uppercase tracking-wider text-slate-500">Odds {code}</label>
      <input type="number" inputMode="decimal" min="1.01" step="0.01" value={value ?? ''} placeholder="2.10"
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/60" />
      <div className={`text-[10px] font-mono ${tone}`}>{market ? `edge ${edge >= 0 ? '+' : ''}${(edge * 100).toFixed(1)}%` : '—'}</div>
    </div>
  );
}

function ScoreMatrix({ matrix, home, away }) {
  const n = matrix.length;
  const max = Math.max(...matrix.flat());
  return (
    <div className="overflow-x-auto">
      <table className="text-[10px] font-mono border-collapse">
        <thead><tr><th className="p-1 text-slate-500 text-left whitespace-nowrap">{home.name.slice(0, 12)} ↓ / {away.name.slice(0, 12)} →</th>{Array.from({ length: n }, (_, a) => <th key={a} className="p-1 text-slate-400">{a}</th>)}</tr></thead>
        <tbody>
          {matrix.map((row, h) => (
            <tr key={h}><td className="p-1 text-slate-400">{h}</td>
              {row.map((p, a) => {
                const alpha = max > 0 ? Math.min(1, p / max) : 0;
                const color = h > a ? '16,185,129' : h === a ? '251,191,36' : '14,165,233';
                return <td key={a} className="p-1 text-center text-slate-100" title={`${h}-${a}: ${pct(p, 2)}`} style={{ backgroundColor: `rgba(${color},${(0.08 + alpha * 0.7).toFixed(2)})` }}>{(p * 100).toFixed(1)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TABS = [['research', 'Research'], ['model', 'Model'], ['adjust', 'Adjust']];

const VERDICT_TONES = {
  emerald: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200',
  amber: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  rose: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
  sky: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  slate: 'border-slate-600 bg-slate-800/60 text-slate-200',
};

/** One-glance call for readers who do not want the numbers. */
function Verdict({ a }) {
  const v = verdictFor(a);
  if (!v) return null;
  return (
    <div className={`rounded-xl border px-4 py-3 ${VERDICT_TONES[v.tone] || VERDICT_TONES.slate}`}>
      <div className="text-[10px] uppercase tracking-wider opacity-70">Verdict</div>
      <div className="text-xl sm:text-2xl font-bold text-white leading-tight">{v.headline}</div>
      <div className="text-sm mt-1">{v.detail}</div>
      <div className="text-[11px] mt-1 opacity-80">{v.odds} · {v.research}</div>
    </div>
  );
}

export default function FixtureCard({ index, fixture, analysis, finalPick, teams, actions, research }) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState('research');
  const a = analysis;
  const ov = a.overrides;
  const pickCode = finalPick?.code ?? a.pick;
  const pickProb = finalPick?.p ?? a.pickProb;
  const rs = research?.status || {};

  return (
    <div className={`rounded-2xl bg-slate-900/80 border transition shadow-lg mq-fade-in ${expanded ? 'border-slate-600' : 'border-slate-800 hover:border-slate-700'}`}>
      {/* Compact row */}
      <div className="p-3 flex flex-col xl:flex-row xl:items-center gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="w-6 h-6 rounded-md bg-slate-800 text-slate-400 text-[11px] font-bold flex items-center justify-center shrink-0">{index + 1}</div>
          <div className="flex-1 grid grid-cols-[1fr_auto_1fr] gap-1.5 items-center min-w-0">
            <TeamDropdown label="Home" valueId={fixture.homeId} excludeId={fixture.awayId} teams={teams} onChange={(id) => actions.updateFixture(fixture.id, { homeId: id })} />
            <button type="button" onClick={() => actions.swapFixture(fixture.id)} title="Swap home / away" className="w-9 h-9 xl:w-7 xl:h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 flex items-center justify-center"><ArrowLeftRight className="w-3.5 h-3.5" /></button>
            <TeamDropdown label="Away" valueId={fixture.awayId} excludeId={fixture.homeId} teams={teams} onChange={(id) => actions.updateFixture(fixture.id, { awayId: id })} />
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 xl:w-[400px] shrink-0 sm:pl-8 xl:pl-0">
          <div className="flex-1 min-w-[110px]"><ProbBar pHome={a.pHome} pDraw={a.pDraw} pAway={a.pAway} pick={pickCode} /></div>
          <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2 py-1 shrink-0" title="Recommended pick and its probability">
            <Target className="w-3.5 h-3.5 text-emerald-300" />
            <span className="text-sm font-black text-emerald-200">{pickCode}</span>
            <span className="text-[11px] font-mono text-emerald-300/90">{pct(pickProb, 0)}</span>
          </div>
          <Badge className={`${riskClass(a.riskTag)} hidden sm:inline`}>{a.riskTag.split(' ')[0]}</Badge>
          <div className="w-10 flex justify-center"><ResearchDot state={rs.state} report={fixture.research} /></div>
          <button type="button" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded} title="Details" className="w-9 h-9 xl:w-7 xl:h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center">
            <ChevronDown className={`w-4 h-4 transition ${expanded ? 'rotate-180' : ''}`} />
          </button>
          <button type="button" onClick={() => actions.removeFixture(fixture.id)} title="Remove" className="w-9 h-9 xl:w-7 xl:h-7 rounded-lg bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-slate-500 flex items-center justify-center"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-800 p-3 sm:p-4 space-y-3 mq-fade-in">
          <Verdict a={a} />
          <div className="flex items-center gap-1">
            {TABS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => setTab(id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition ${tab === id ? 'bg-slate-700 text-white border-slate-500' : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200'}`}>{label}</button>
            ))}
            <div className="ml-auto text-[11px] text-slate-500 hidden sm:block">{a.reasoningLine1}</div>
          </div>

          {tab === 'research' && (
            <ResearchPanel analysis={a} report={fixture.research} state={rs.state} error={rs.error}
              onRun={() => research.runOne(fixture.id)} onToggleApplied={() => actions.toggleResearchApplied(fixture.id)} />
          )}

          {tab === 'model' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                <Chip label="Home / Draw / Away" value={`${pct(a.pHome, 0)} / ${pct(a.pDraw, 0)} / ${pct(a.pAway, 0)}`} />
                <Chip label="xG" value={`${a.lambdaH.toFixed(2)} – ${a.lambdaA.toFixed(2)}`} />
                <Chip label="Over 2.5" value={pct(a.pOver25)} tone={a.pOver25 > 0.55 ? 'text-emerald-300' : 'text-slate-200'} />
                <Chip label="BTTS" value={pct(a.pBttsYes)} />
                <Chip label="DNB home" value={pct(a.dnbHome)} />
                <Chip label="Elo gap" value={`${a.eloDiff >= 0 ? '+' : ''}${Math.round(a.eloDiff)}`} tone={a.eloDiff >= 0 ? 'text-emerald-300' : 'text-sky-300'} />
              </div>
              <div className="text-[11px] text-slate-300"><Badge className={riskClass(a.riskTag)}>{a.riskTag}</Badge> <span className="ml-2 text-slate-400">{a.reasoningLine2}</span></div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1">Likely scorelines</div>
                <div className="flex flex-wrap gap-1">{a.topScorelines.map((s) => <span key={s.score} className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-200">{s.score} <span className="text-slate-500">{pct(s.p)}</span></span>)}</div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <Chip label="Over 1.5" value={pct(a.pOver15)} /><Chip label="Over 3.5" value={pct(a.pOver35)} /><Chip label="Home clean sheet" value={pct(a.pHomeCleanSheet)} />
              </div>
              <details className="text-[11px]">
                <summary className="cursor-pointer text-slate-400 hover:text-slate-200">Full scoreline matrix</summary>
                <div className="mt-2"><ScoreMatrix matrix={a.matrix} home={a.home} away={a.away} /></div>
              </details>
            </div>
          )}

          {tab === 'adjust' && (
            <div className="space-y-4">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Situational toggles {fixture.research && <span className="normal-case text-slate-600">(research sets these; you can override)</span>}</div>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-1.5">
                  <Toggle checked={ov.homeStrikerOut} onChange={(v) => actions.setOverride(fixture.id, 'homeStrikerOut', v)} label={`${a.home.name} striker out`} icon={Activity} />
                  <Toggle checked={ov.awayStrikerOut} onChange={(v) => actions.setOverride(fixture.id, 'awayStrikerOut', v)} label={`${a.away.name} striker out`} icon={Activity} />
                  <Toggle checked={ov.homeRotation} onChange={(v) => actions.setOverride(fixture.id, 'homeRotation', v)} label={`${a.home.name} rotation`} icon={Users} />
                  <Toggle checked={ov.awayRotation} onChange={(v) => actions.setOverride(fixture.id, 'awayRotation', v)} label={`${a.away.name} rotation`} icon={Users} />
                  <Toggle checked={ov.derbyVariance} onChange={(v) => actions.setOverride(fixture.id, 'derbyVariance', v)} label="Derby / high variance" icon={Flame} />
                  <Toggle checked={ov.heavyPitch} onChange={(v) => actions.setOverride(fixture.id, 'heavyPitch', v)} label="Rain / heavy pitch" icon={CloudRain} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Force selection</div>
                  <div className="flex flex-wrap gap-1">
                    {PICK_OPTIONS.map((opt) => (
                      <button key={opt} type="button" onClick={() => actions.setOverride(fixture.id, 'forcePick', opt)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${(ov.forcePick || 'AUTO') === opt ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'}`}>
                        {opt}{opt !== 'AUTO' && <span className="ml-1 font-mono text-[10px] opacity-70">{pct(a.probForCode(opt), 0)}</span>}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Bookmaker odds {fixture.oddsSource?.startsWith('research') && <span className="normal-case text-slate-600">(found by research{fixture.oddsSource.length > 9 ? `: ${fixture.oddsSource.slice(9)}` : ''})</span>}</div>
                  <div className="grid grid-cols-3 gap-2">{['1', 'X', '2'].map((c) => <OddsInput key={c} code={c} value={fixture.odds?.[c]} market={a.market[c]} onChange={(v) => actions.setOdds(fixture.id, c, v)} />)}</div>
                  {a.overround != null && <div className="mt-1 text-[10px] text-slate-500">Book overround {(a.overround * 100).toFixed(1)}%{a.marketBlended ? ' · blended into the model' : ''}</div>}
                  {a.overround != null && <div className="mt-2"><Toggle checked={ov.useMarket !== false} onChange={(v) => actions.setOverride(fixture.id, 'useMarket', v)} label="Use these odds in the model" icon={Target} /></div>}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
