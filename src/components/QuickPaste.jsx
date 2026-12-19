import React, { useMemo, useState } from 'react';
import { ClipboardPaste, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Modal, Button } from './ui.jsx';
import { parseFixtures } from '../engine/parse.js';

const EXAMPLE = `1. Brentford vs Arsenal
2. Liverpool - Spurs
3. Man City v Chelsea  1.45 4.60 6.50
4. Gor Mahia vs AFC Leopards`;

export default function QuickPaste({ open, onClose, teams, onImport }) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState('append');
  const result = useMemo(() => (text.trim() ? parseFixtures(text, teams) : { fixtures: [], errors: [] }), [text, teams]);
  const byId = useMemo(() => Object.fromEntries(teams.map((t) => [t.id, t])), [teams]);

  const submit = () => {
    if (result.fixtures.length === 0) return;
    onImport(result.fixtures, mode === 'replace');
    setText('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Quick paste fixtures">
      <div className="space-y-3">
        <p className="text-xs text-slate-400">
          Paste one fixture per line. Separators: <code className="text-slate-200">vs</code>, <code className="text-slate-200">v</code>, <code className="text-slate-200">-</code> or <code className="text-slate-200">@</code>.
          Optional trailing decimal odds (1 X 2) are captured. Numbering and kick-off times are ignored.
        </p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={EXAMPLE} spellCheck={false}
          className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs font-mono text-white focus:outline-none focus:border-emerald-500/60" />
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="subtle" size="xs" onClick={() => setText(EXAMPLE)}>Use example</Button>
          <div className="ml-auto flex items-center gap-1 text-[11px]">
            <label className={`px-2 py-1 rounded-lg border cursor-pointer ${mode === 'append' ? 'border-emerald-500/50 text-emerald-200 bg-emerald-500/10' : 'border-slate-700 text-slate-400'}`}>
              <input type="radio" className="hidden" checked={mode === 'append'} onChange={() => setMode('append')} />Append
            </label>
            <label className={`px-2 py-1 rounded-lg border cursor-pointer ${mode === 'replace' ? 'border-emerald-500/50 text-emerald-200 bg-emerald-500/10' : 'border-slate-700 text-slate-400'}`}>
              <input type="radio" className="hidden" checked={mode === 'replace'} onChange={() => setMode('replace')} />Replace slate
            </label>
          </div>
        </div>

        {text.trim() && (
          <div className="space-y-2">
            {result.fixtures.length > 0 && (
              <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3">
                <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold mb-1"><CheckCircle2 className="w-4 h-4" /> {result.fixtures.length} fixture{result.fixtures.length === 1 ? '' : 's'} recognised</div>
                <ul className="text-[11px] text-slate-300 space-y-0.5 max-h-40 overflow-y-auto">
                  {result.fixtures.map((f, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-slate-500 w-5 text-right">{i + 1}.</span>
                      <span>{byId[f.homeId]?.name} <span className="text-slate-500">vs</span> {byId[f.awayId]?.name}</span>
                      {f.odds && <span className="text-slate-500 font-mono">{f.odds['1']} / {f.odds.X} / {f.odds['2']}</span>}
                      {f.confidence.some((c) => c === 'fuzzy' || c === 'token' || c === 'partial') && <span className="text-amber-400/80">(check)</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {result.errors.length > 0 && (
              <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3">
                <div className="flex items-center gap-2 text-amber-300 text-xs font-semibold mb-1"><AlertTriangle className="w-4 h-4" /> {result.errors.length} line{result.errors.length === 1 ? '' : 's'} skipped</div>
                <ul className="text-[11px] text-slate-400 space-y-0.5 max-h-32 overflow-y-auto">
                  {result.errors.map((e, i) => <li key={i}><span className="text-slate-500">L{e.line}:</span> {e.reason} <span className="text-slate-600">— “{e.text}”</span></li>)}
                </ul>
                <p className="text-[10px] text-slate-500 mt-2">Unknown clubs can be added under Teams, then pasted again.</p>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={result.fixtures.length === 0}>
            <ClipboardPaste className="w-4 h-4" /> {mode === 'replace' ? 'Replace with' : 'Add'} {result.fixtures.length || ''} fixture{result.fixtures.length === 1 ? '' : 's'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
