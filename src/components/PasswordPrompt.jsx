import React, { useEffect, useState } from 'react';
import { Modal, Button } from './ui.jsx';
import { Lock } from 'lucide-react';

/** Asks for the shared research password when the server answers 401. */
export default function PasswordPrompt({ open, onClose, current, wrong, onSave }) {
  const [value, setValue] = useState(current || '');
  useEffect(() => { if (open) setValue(current || ''); }, [open, current]);

  const submit = (e) => { e?.preventDefault(); if (value.trim()) onSave(value.trim()); };

  return (
    <Modal open={open} onClose={onClose} title="Research password">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs text-slate-400">Live research runs on a private server. Enter the password you were given to use it. Everything else works without it.</p>
        <div>
          <label htmlFor="mq-password" className="text-[10px] text-slate-500">Password</label>
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            <input id="mq-password" value={value} onChange={(e) => setValue(e.target.value)} type="password" autoComplete="off" autoFocus
              className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/60" />
          </div>
          {wrong && <div className="text-[11px] text-rose-300 mt-1">That password was not accepted.</div>}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>Not now</Button>
          <Button type="submit" variant="primary" size="sm" disabled={!value.trim()}>Unlock research</Button>
        </div>
      </form>
    </Modal>
  );
}
