import React from 'react';
import { Search, AlertTriangle, CheckCircle2, Loader2, ExternalLink, Ban, Clock } from 'lucide-react';
import { Button, Badge } from './ui.jsx';
import { reportCostUsd, reportCostKes, fmtUsd, fmtKes } from '../engine/cost.js';

function Side({ name, side }) {
  if (!side) return null;
  const tone = side.formScore > 0.25 ? 'text-emerald-300' : side.formScore < -0.25 ? 'text-rose-300' : 'text-slate-200';
  return (
    <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold text-white">{name}</div>
        <div className={`text-[10px] font-mono ${tone}`}>form {side.formScore > 0 ? '+' : ''}{Number(side.formScore).toFixed(2)}</div>
      </div>
      {side.form && <div className="text-[11px] text-slate-300">{side.form}</div>}
      {side.absences?.length > 0 && (
        <div>
          <div className="text-[9px] uppercase tracking-wider text-rose-400/80">Out</div>
          <ul className="text-[11px] text-slate-200 list-disc pl-4">{side.absences.map((a, i) => <li key={i}>{a}</li>)}</ul>
        </div>
      )}
      {side.doubts?.length > 0 && (
        <div>
          <div className="text-[9px] uppercase tracking-wider text-amber-400/80">Doubtful</div>
          <ul className="text-[11px] text-slate-300 list-disc pl-4">{side.doubts.map((a, i) => <li key={i}>{a}</li>)}</ul>
        </div>
      )}
      {side.lineupNotes && <div className="text-[11px] text-slate-400">{side.lineupNotes}</div>}
    </div>
  );
}

export function ResearchDot({ state, report }) {
  if (state === 'running' || state === 'queued') return <Loader2 className="w-3.5 h-3.5 text-sky-300 animate-spin" title={state} />;
  if (state === 'error') return <AlertTriangle className="w-3.5 h-3.5 text-rose-300" title="Research failed" />;
  if (report) {
    const c = Math.round((report.confidence || 0) * 100);
    const tone = report.applied === false ? 'text-slate-500' : c >= 70 ? 'text-emerald-300' : c >= 45 ? 'text-amber-300' : 'text-slate-300';
    return <span className={`inline-flex items-center gap-1 text-[10px] font-mono ${tone}`} title={report.applied === false ? 'Research found but not applied' : `Research confidence ${c}%`}><CheckCircle2 className="w-3.5 h-3.5" />{c}%</span>;
  }
  return <span className="w-2 h-2 rounded-full bg-slate-700 inline-block" title="Not researched" />;
}

export default function ResearchPanel({ analysis, report, state, error, onRun, onToggleApplied }) {
  const a = analysis;
  if (state === 'running' || state === 'queued') {
    return (
      <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 flex items-center gap-3 text-sm text-sky-200">
        <Loader2 className="w-5 h-5 animate-spin" />
        <div>
          <div className="font-semibold">{state === 'queued' ? 'Queued' : 'Researching live data…'}</div>
          <div className="text-[11px] text-sky-300/80">Form, injuries, lineups, motivation, conditions and news for {a.home.name} v {a.away.name}.</div>
        </div>
      </div>
    );
  }
  if (state === 'error') {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-2">
        <div className="flex items-center gap-2 text-rose-300 text-sm font-semibold"><AlertTriangle className="w-4 h-4" /> Research failed</div>
        <div className="text-[11px] text-rose-200/80 font-mono break-words">{error}</div>
        <Button variant="ghost" size="xs" onClick={onRun}><Search className="w-3.5 h-3.5" /> Retry</Button>
      </div>
    );
  }
  if (!report) {
    return (
      <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center space-y-2">
        <div className="text-sm text-slate-300">No live research yet</div>
        <div className="text-[11px] text-slate-500">The model is using ratings only. Run research to pull in form, injuries, lineups and news.</div>
        <Button variant="primary" size="xs" onClick={onRun}><Search className="w-3.5 h-3.5" /> Research this fixture</Button>
      </div>
    );
  }
  const conf = Math.round((report.confidence || 0) * 100);
  const adj = report.adjustments || {};
  const when = report.fetchedAt ? new Date(report.fetchedAt) : null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {report.mock && <Badge className="bg-amber-500/15 text-amber-300 border-amber-500/30">MOCK DATA</Badge>}
        {report.matchStatus === 'finished' && <Badge className="bg-rose-500/15 text-rose-300 border-rose-500/30">Already played{report.finalScore ? ` · ${report.finalScore}` : ''}</Badge>}
        {report.matchStatus === 'in_play' && <Badge className="bg-rose-500/15 text-rose-300 border-rose-500/30">In play</Badge>}
        {report.matchStatus === 'postponed' && <Badge className="bg-rose-500/15 text-rose-300 border-rose-500/30">Postponed</Badge>}
        {report.odds && <Badge className="bg-sky-500/15 text-sky-300 border-sky-500/30" title={report.odds.bookmaker ? `Odds from ${report.odds.bookmaker}` : 'Odds found on the web'}>odds {report.odds.home} · {report.odds.draw} · {report.odds.away}</Badge>}
        <Badge className={conf >= 70 ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : conf >= 45 ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-slate-500/15 text-slate-300 border-slate-500/30'}>confidence {conf}%</Badge>
        {when && <span className="text-[10px] text-slate-500 inline-flex items-center gap-1"><Clock className="w-3 h-3" />{when.toLocaleString()}</span>}
        {report.meta && !report.mock && (
          <span className="text-[10px] text-slate-400 font-mono" title={`${report.meta.inputTokens ?? 0} in / ${report.meta.outputTokens ?? 0} out / ${report.meta.cacheRead ?? 0} cached tokens`}>
            {report.meta.searches ?? 0} searches · cost {fmtKes(reportCostKes(report))} ({fmtUsd(reportCostUsd(report))})
          </span>
        )}
        <div className="ml-auto flex gap-1">
          <Button variant={report.applied === false ? 'primary' : 'ghost'} size="xs" onClick={onToggleApplied}>
            {report.applied === false ? <><CheckCircle2 className="w-3.5 h-3.5" /> Apply</> : <><Ban className="w-3.5 h-3.5" /> Ignore</>}
          </Button>
          <Button variant="ghost" size="xs" onClick={onRun}><Search className="w-3.5 h-3.5" /> Re-run</Button>
        </div>
      </div>

      <p className="text-sm text-slate-100 leading-relaxed">{report.summary}</p>

      <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3">
        <div className="text-[9px] uppercase tracking-wider text-emerald-400/80 mb-1">Model adjustments {report.applied === false && '(not applied)'}</div>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-mono text-slate-200">
          <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">{a.home.name} xG ×{Number(adj.homeXgMult ?? 1).toFixed(2)}</span>
          <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">{a.away.name} xG ×{Number(adj.awayXgMult ?? 1).toFixed(2)}</span>
          <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">draw ×{Number(adj.drawMult ?? 1).toFixed(2)}</span>
          <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">Elo {adj.homeEloShift >= 0 ? '+' : ''}{adj.homeEloShift ?? 0} / {adj.awayEloShift >= 0 ? '+' : ''}{adj.awayEloShift ?? 0}</span>
        </div>
        {adj.rationale && <div className="text-[11px] text-slate-400 mt-1.5">{adj.rationale}</div>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <Side name={a.home.name} side={report.home} />
        <Side name={a.away.name} side={report.away} />
      </div>

      {report.context && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
          {[['Motivation', report.context.motivation], ['Head to head', report.context.headToHead], ['Conditions', report.context.conditions], ['Other', report.context.other]]
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="rounded-lg bg-slate-950/60 border border-slate-800 p-2">
                <div className="text-[9px] uppercase tracking-wider text-slate-500">{k}</div>
                <div className="text-slate-300">{v}</div>
              </div>
            ))}
        </div>
      )}

      {report.sources?.length > 0 && (
        <div>
          <div className="text-[9px] uppercase tracking-wider text-slate-500 mb-1">Sources</div>
          <ul className="space-y-0.5">
            {report.sources.map((s, i) => (
              <li key={i} className="text-[11px] truncate">
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-sky-300 hover:underline inline-flex items-center gap-1"><ExternalLink className="w-3 h-3 shrink-0" />{s.title || s.url}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
