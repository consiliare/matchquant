import React, { useState, useMemo, useEffect, useRef } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { leagueBadgeClass, leagueShort } from './ui.jsx';

export default function TeamDropdown({ label, valueId, excludeId, teams, onChange }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const ref = useRef(null);
  const inputRef = useRef(null);

  const selected = teams.find((t) => t.id === valueId) || teams[0];

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    const t = setTimeout(() => inputRef.current?.focus(), 0);
    return () => { document.removeEventListener('mousedown', close); clearTimeout(t); };
  }, [open]);

  const [league, setLeague] = useState('All');
  const leagues = useMemo(() => ['All', ...Array.from(new Set(teams.map((t) => t.league)))], [teams]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return teams.filter((t) => {
      if (t.id === excludeId) return false;
      if (league !== 'All' && t.league !== league) return false;
      if (!s) return true;
      return t.name.toLowerCase().includes(s) || t.league.toLowerCase().includes(s);
    });
  }, [teams, excludeId, q, league]);

  useEffect(() => { setCursor(0); }, [q, open]);

  const choose = (t) => { onChange(t.id); setOpen(false); setQ(''); };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(list.length - 1, c + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (list[cursor]) choose(list[cursor]); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  return (
    <div ref={ref} className="relative min-w-0">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="w-full px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-900 border border-slate-700/80 text-left flex items-center justify-between gap-2 transition">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
          <div className="text-sm font-semibold text-white truncate">{selected?.name || 'Select team'}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border hidden xl:inline ${leagueBadgeClass(selected?.league)}`}>
            {leagueShort(selected?.league)}
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">{selected?.elo}</span>
          <ChevronDown className={`w-4 h-4 text-slate-400 transition ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open && (
        <div className="absolute z-40 mt-2 w-full min-w-[260px] rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden mq-fade-in">
          <div className="p-2 border-b border-slate-800 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input ref={inputRef} type="text" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
              placeholder="Search club or league…" className="w-full bg-transparent text-xs text-white focus:outline-none" />
          </div>
          <div className="px-2 py-1.5 border-b border-slate-800 flex flex-wrap gap-1">
            {leagues.map((l) => (
              <button key={l} type="button" onClick={() => setLeague(l)}
                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border transition ${
                  league === l ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200' : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}>
                {l === 'All' ? 'All' : leagueShort(l)}
              </button>
            ))}
          </div>
          <div role="listbox" className="max-h-64 overflow-y-auto divide-y divide-slate-800/60">
            {list.length === 0 ? (
              <div className="p-3 text-xs text-slate-500 text-center">No matching clubs</div>
            ) : (
              list.map((t, i) => (
                <button key={t.id} type="button" role="option" aria-selected={t.id === valueId} onClick={() => choose(t)}
                  onMouseEnter={() => setCursor(i)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition ${i === cursor ? 'bg-emerald-500/15' : 'hover:bg-slate-800'}`}>
                  <span className="text-xs font-medium text-slate-100 truncate">{t.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`text-[9px] px-1.5 py-0.5 rounded border ${leagueBadgeClass(t.league)}`}>{t.league}</span>
                    <span className="text-[10px] font-mono text-slate-400">{t.elo}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
