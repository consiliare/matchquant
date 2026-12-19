import React, { useState } from 'react';
import { Modal, Button } from './ui.jsx';
import { CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';

export default function SettingsDialog({ open, onClose, settings, onSettings, health, onRecheck }) {
  const [url, setUrl] = useState(settings.backendUrl || '');
  const [token, setToken] = useState(settings.backendToken || '');

  const save = () => { onSettings({ backendUrl: url.trim(), backendToken: token.trim() }); setTimeout(onRecheck, 50); };

  return (
    <Modal open={open} onClose={onClose} title="Settings">
      <div className="space-y-5">
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-3">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Research server</div>
          <p className="text-[11px] text-slate-400">The AI research agents run on a small server that holds your Claude API key. Leave the URL blank to use the built-in default (the deployed server), or the same origin when the app and server are served together. Enter a URL only to point at a different server.</p>
          <div>
            <label className="text-[10px] text-slate-500">Server URL</label>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={import.meta.env.VITE_DEFAULT_BACKEND_URL ? `${import.meta.env.VITE_DEFAULT_BACKEND_URL} (default)` : 'https://matchquant-api.example.com (blank = same origin)'}
              className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/60" />
          </div>
          <div>
            <label className="text-[10px] text-slate-500">Access token (only if the server sets MATCHQUANT_TOKEN)</label>
            <input value={token} onChange={(e) => setToken(e.target.value)} type="password" autoComplete="off"
              className="w-full bg-slate-950 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500/60" />
          </div>
          {health?.ok && health.spend && (
            <div className="text-[11px] text-slate-400">
              Daily budget: <span className="text-slate-200">KSh {Math.round(health.spend.todayKes).toLocaleString()}</span> of {health.spend.capKes ? `KSh ${health.spend.capKes.toLocaleString()}` : 'no cap'} used today ({health.spend.reports} reports, resets at midnight {health.spend.tz}). Change it with <code className="text-slate-200">MATCHQUANT_DAILY_CAP_KES</code> on the server.
            </div>
          )}
          <div className="flex items-center justify-between">
            <div className="text-[11px] flex items-center gap-1.5">
              {health?.ok ? (
                <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /><span className="text-emerald-300">Connected</span><span className="text-slate-500">· {health.mock ? 'mock mode (no API key on server)' : `live · ${health.model}`}</span></>
              ) : (
                <><AlertTriangle className="w-3.5 h-3.5 text-amber-300" /><span className="text-amber-300">{health?.error || 'Not connected'}</span></>
              )}
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" size="xs" onClick={onRecheck}><RefreshCw className="w-3 h-3" /> Check</Button>
              <Button variant="primary" size="xs" onClick={save}>Save</Button>
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Research behaviour</div>
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input type="checkbox" checked={settings.autoApplyFlags !== false} onChange={(e) => onSettings({ autoApplyFlags: e.target.checked })} />
            Let research set the situational toggles (striker out, rotation, derby, pitch)
          </label>
          <p className="text-[11px] text-slate-500">Research always adjusts expected goals and Elo for the match. The toggles can also be set by it, or left for you to control.</p>
        </div>

        <div className="text-[11px] text-slate-500 space-y-1">
          <div className="text-[10px] uppercase tracking-wider">Running the server</div>
          <pre className="bg-slate-950 border border-slate-800 rounded-lg p-2 text-[10px] text-slate-300 overflow-x-auto">{`# in the project folder
cp .env.example .env   # add ANTHROPIC_API_KEY
npm run server         # API on :8787 (dev)
npm start              # API + built app on :8787 (prod)`}</pre>
        </div>
      </div>
    </Modal>
  );
}
