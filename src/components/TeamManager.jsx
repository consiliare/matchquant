import React, { useMemo, useState } from 'react';
import { Plus, Trash2, RotateCcw, Search } from 'lucide-react';
import { Modal, Button, leagueBadgeClass } from './ui.jsx';
import { LEAGUES, TEAM_LIMITS, INITIAL_TEAMS } from '../data/teams.js';

const FIELDS = [
  ['elo', 'Elo', 1, TEAM_LIMITS.elo],
  ['attack', 'Attack', 0.01, TEAM_LIMITS.attack],
  ['defense', 'Defense', 0.01, TEAM_LIMITS.defense],
  ['drawBias', 'Draw bias', 0.01, TEAM_LIMITS.drawBias],
];

function NumInput({ value, step, limits, onChange, ariaLabel }) {
  return (
    <input type="number" step={step} min={limits.min} max={limits.max} value={value} aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-1 text-xs text-white font-mono focus:outline-none focus:border-emerald-500/60" />
  );
}

export default function TeamManager({ open, onClose, teams, teamEdits, onAdd, onUpdate, onRemove, onResetEdits }) {
  const [q, setQ] = useState('');
  const [draft, setDraft] = useState({ name: '', league: 'Custom', elo: 1650, attack: 1.15, defense: 1.0, drawBias: 1.0 });
  const [err, setErr] = useState('');

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return teams.filter((t) => !s || t.name.toLowerCase().includes(s) || t.league.toLowerCase().includes(s));
  }, [teams, q]);

  const seededIds = useMemo(() => new Set(INITIAL_TEAMS.map((t) => t.id)), []);
  const editedCount = Object.keys(teamEdits || {}).length;

  const submit = () => {
    const name = draft.name.trim();
    if (name.length < 2) { setErr('Enter a club name'); return; }
    if (teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) { setErr('A club with that name already exists'); return; }
    onAdd({ ...draft, name, elo: Number(draft.elo), attack: Number(draft.attack), defense: Number(draft.defense), drawBias: Number(draft.drawBias) });
    setDraft((d) => ({ ...d, name: '' }));
    setErr('');
  };

  return (
    <Modal open={open} onClose={onClose} title="Team database" wide>
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-2">Add a club</div>
          <div className="grid grid-cols-2 md:grid-cols-7 gap-2 items-end">
            <div className="col-span-2">
              <label className="text-[10px] text-slate-500">Name</label>
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && submit()} placeholder="e.g. Kakamega Homeboyz"
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/60" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">League</label>
              <select value={draft.league} onChange={(e) => setDraft({ ...draft, league: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none">
                {LEAGUES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            {FIELDS.map(([k, label, step, limits]) => (
              <div key={k}>
                <label className="text-[10px] text-slate-500">{label}</label>
                <NumInput value={draft[k]} step={step} limits={limits} ariaLabel={`${label} for new club`} onChange={(v) => setDraft({ ...draft, [k]: v })} />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-2">
            <span className="text-[10px] text-rose-300">{err}</span>
            <Button variant="primary" size="xs" onClick={submit}><Plus className="w-3.5 h-3.5" /> Add club</Button>
          </div>
          <p className="text-[10px] text-slate-500 mt-2">
            Elo 1500 = mid-table second tier, 1750 = solid top-flight, 1900+ = elite. Attack and defense multiply expected goals (defense below 1.0 concedes less). Draw bias above 1.0 raises draw frequency.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-2">
            <Search className="w-3.5 h-3.5 text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter clubs…" className="w-full bg-transparent text-xs text-white py-1.5 focus:outline-none" />
          </div>
          <Button variant="ghost" size="xs" onClick={onResetEdits} disabled={!editedCount} title="Restore seeded ratings"><RotateCcw className="w-3.5 h-3.5" /> Reset {editedCount ? `(${editedCount})` : ''}</Button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-950 text-slate-500 text-[10px] uppercase tracking-wider">
              <tr>
                <th className="text-left p-2">Club</th>
                <th className="text-left p-2">League</th>
                {FIELDS.map(([k, label]) => <th key={k} className="text-left p-2 w-24">{label}</th>)}
                <th className="p-2 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {list.map((t) => {
                const edited = !!teamEdits?.[t.id];
                return (
                  <tr key={t.id} className="hover:bg-slate-800/30">
                    <td className="p-2 text-slate-100 font-medium whitespace-nowrap">{t.name}{edited && <span className="ml-1 text-[9px] text-amber-300">edited</span>}</td>
                    <td className="p-2"><span className={`text-[9px] px-1.5 py-0.5 rounded border ${leagueBadgeClass(t.league)}`}>{t.league}</span></td>
                    {FIELDS.map(([k, label, step, limits]) => (
                      <td key={k} className="p-1.5">
                        <NumInput value={t[k]} step={step} limits={limits} ariaLabel={`${label} for ${t.name}`} onChange={(v) => onUpdate(t.id, { [k]: v === '' ? limits.min : Number(v) })} />
                      </td>
                    ))}
                    <td className="p-1.5 text-center">
                      {!seededIds.has(t.id) && (
                        <button type="button" onClick={() => onRemove(t.id)} title="Delete custom club" className="text-slate-500 hover:text-rose-300"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
