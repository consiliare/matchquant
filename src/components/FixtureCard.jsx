import React, { useState } from 'react';
import { Trash2, ArrowLeftRight, ChevronDown, ChevronUp, Users, Flame, CloudRain, Activity, ArrowUp, ArrowDown, Target } from 'lucide-react';
import TeamDropdown from './TeamDropdown.jsx';
import { Badge, Button, Toggle, ProbBar, riskClass } from './ui.jsx';
import { PICK_OPTIONS } from '../data/teams.js';
import { pct } from '../engine/math.js';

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
      <input type="number" inputMode="decimal" min="1.01" step="0.01" value={value ?? ''} placeholder="e.g. 2.10"
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/60" />
      <div className={`text-[10px] font-mono ${tone}`}>
        {market ? `imp ${pct(market.implied)} · edge ${edge >= 0 ? '+' : ''}${(edge * 100).toFixed(1)}%` : 'no odds'}
      </div>
    </div>
  );
}

function ScoreMatrix({ matrix, home, away }) {
  const n = matrix.length;
  const max = Math.max(...matrix.flat());
  return (
    <div className="overflow-x-auto">
      <table className="text-[10px] font-mono border-collapse">
        <thead>
          <tr>
            <th className="p-1 text-slate-500 text-left whitespace-nowrap">{home.name.slice(0, 12)} ↓ / {away.name.slice(0, 12)} →</th>
            {Array.from({ length: n }, (_, a) => <th key={a} className="p-1 text-slate-400">{a}</th>)}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, h) => (
            <tr key={h}>
              <td className="p-1 text-slate-400">{h}</td>
              {row.map((p, a) => {
                const alpha = max > 0 ? Math.min(1, p / max) : 0;
                const color = h > a ? '16,185,129' : h === a ? '251,191,36' : '14,165,233';
                return (
                  <td key={a} className="p-1 text-center text-slate-100 rounded" title={`${h}-${a}: ${pct(p, 2)}`}
                    style={{ backgroundColor: `rgba(${color},${(0.08 + alpha * 0.7).toFixed(2)})` }}>
                    {(p * 100).toFixed(1)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function FixtureCard({ index, fixture, analysis, finalPick, teams, actions, isFirst, isLast }) {
  const [expanded, setExpanded] = useState(false);
  const a = analysis;
  const ov = a.overrides;
  const pickCode = finalPick?.code ?? a.pick;
  const pickProb = finalPick?.p ?? a.pickProb;

  return (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition shadow-lg mq-fade-in">
      <div className="p-3 sm:p-4 space-y-3">
        <div className="flex items-start gap-2">
          <div className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold flex items-center justify-center shrink-0 mt-1">{index + 1}</div>
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-center min-w-0">
            <TeamDropdown label="Home" valueId={fixture.homeId} excludeId={fixture.awayId} teams={teams} onChange={(id) => actions.updateFixture(fixture.id, { homeId: id })} />
            <button type="button" onClick={() => actions.swapFixture(fixture.id)} title="Swap home / away"
              className="hidden sm:flex w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 items-center justify-center">
              <ArrowLeftRight className="w-4 h-4" />
            </button>
            <TeamDropdown label="Away" valueId={fixture.awayId} excludeId={fixture.homeId} teams={teams} onChange={(id) => actions.updateFixture(fixture.id, { awayId: id })} />
          </div>
          <div className="flex flex-col gap-1 shrink-0">
            <button type="button" onClick={() => actions.removeFixture(fixture.id)} title="Remove fixture"
              className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-slate-400 flex items-center justify-center">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" disabled={isFirst} onClick={() => actions.moveFixture(fixture.id, -1)} className="w-7 h-5 rounded bg-slate-800 text-slate-400 disabled:opacity-30 flex items-center justify-center" title="Move up"><ArrowUp className="w-3 h-3" /></button>
            <button type="button" disabled={isLast} onClick={() => actions.moveFixture(fixture.id, 1)} className="w-7 h-5 rounded bg-slate-800 text-slate-400 disabled:opacity-30 flex items-center justify-center" title="Move down"><ArrowDown className="w-3 h-3" /></button>
          </div>
        </div>

        <ProbBar pHome={a.pHome} pDraw={a.pDraw} pAway={a.pAway} pick={pickCode} />

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5">
            <Target className="w-4 h-4 text-emerald-300" />
            <span className="text-[10px] uppercase tracking-wider text-emerald-400/80">Pick</span>
            <span className="text-base font-black text-emerald-200">{pickCode}</span>
            <span className="text-xs font-mono text-emerald-300/90">{pct(pickProb)}</span>
            {finalPick?.hedged && <Badge className="bg-sky-500/15 text-sky-300 border-sky-500/30">hedged</Badge>}
            {a.forced && <Badge className="bg-purple-500/15 text-purple-300 border-purple-500/30">manual</Badge>}
          </div>
          <Badge className={riskClass(a.riskTag)}>{a.riskTag}</Badge>
          {a.bestValue && a.bestValue.edge > 0.02 && (
            <Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/30">value: {a.bestValue.code} +{(a.bestValue.edge * 100).toFixed(1)}%</Badge>
          )}
          <div className="ml-auto">
            <Button variant="subtle" size="xs" onClick={() => setExpanded((e) => !e)} aria-expanded={expanded}>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {expanded ? 'Less' : 'Details'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          <Chip label="xG" value={`${a.lambdaH.toFixed(2)} – ${a.lambdaA.toFixed(2)}`} />
          <Chip label="Over 2.5" value={pct(a.pOver25)} tone={a.pOver25 > 0.55 ? 'text-emerald-300' : 'text-slate-200'} />
          <Chip label="BTTS" value={pct(a.pBttsYes)} />
          <Chip label="DNB home" value={pct(a.dnbHome)} />
          <Chip label="Top score" value={`${a.topScorelines[0].score} (${pct(a.topScorelines[0].p)})`} />
          <Chip label="Elo gap" value={`${a.eloDiff >= 0 ? '+' : ''}${Math.round(a.eloDiff)}`} tone={a.eloDiff >= 0 ? 'text-emerald-300' : 'text-sky-300'} />
        </div>

        {expanded && (
          <div className="space-y-4 pt-2 border-t border-slate-800 mq-fade-in">
            <div className="text-[11px] text-slate-300 leading-relaxed">
              <p>{a.reasoningLine1}</p>
              <p className="text-slate-400">{a.reasoningLine2}</p>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Situational adjustments</div>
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
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                        (ov.forcePick || 'AUTO') === opt ? 'bg-emerald-500 text-slate-950 border-emerald-400' : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}>
                      {opt}{opt !== 'AUTO' && <span className="ml-1 font-mono text-[10px] opacity-70">{pct(a.probForCode(opt), 0)}</span>}
                    </button>
                  ))}
                </div>
                <div className="mt-3 text-[10px] uppercase tracking-wider text-slate-500 mb-1">Likely scorelines</div>
                <div className="flex flex-wrap gap-1">
                  {a.topScorelines.map((s) => (
                    <span key={s.score} className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-200">{s.score} <span className="text-slate-500">{pct(s.p)}</span></span>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-1.5">
                  <Chip label="Over 1.5" value={pct(a.pOver15)} />
                  <Chip label="Over 3.5" value={pct(a.pOver35)} />
                  <Chip label="Home CS" value={pct(a.pHomeCleanSheet)} />
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Bookmaker odds (optional, decimal)</div>
                <div className="grid grid-cols-3 gap-2">
                  {['1', 'X', '2'].map((c) => (
                    <OddsInput key={c} code={c} value={fixture.odds?.[c]} market={a.market[c]} onChange={(v) => actions.setOdds(fixture.id, c, v)} />
                  ))}
                </div>
                {a.overround != null && (
                  <div className="mt-2 text-[10px] text-slate-500">Book overround {(a.overround * 100).toFixed(1)}%. Edge = model probability minus implied probability.</div>
                )}
              </div>
            </div>

            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Scoreline matrix (%)</div>
              <ScoreMatrix matrix={a.matrix} home={a.home} away={a.away} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
