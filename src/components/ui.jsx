import React from 'react';
import { RISK } from '../engine/model.js';

export function leagueBadgeClass(league) {
  if (league === 'Premier League') return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
  if (league === 'Kenyan & African') return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
  if (league === 'Custom') return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
  return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
}

export function leagueShort(league) {
  if (league === 'Premier League') return 'PL';
  if (league === 'Kenyan & African') return 'AFR';
  if (league === 'La Liga') return 'LIGA';
  if (league === 'Bundesliga') return 'BUN';
  if (league === 'Serie A') return 'SA';
  if (league === 'Ligue 1') return 'L1';
  if (league === 'Eredivisie') return 'ERE';
  if (league === 'Primeira Liga') return 'POR';
  return String(league || '').slice(0, 3).toUpperCase();
}

export function riskClass(tag) {
  if (tag === RISK.BANKER) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
  if (tag === RISK.TIGHT) return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  if (tag === RISK.UPSET) return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  return 'bg-slate-500/15 text-slate-300 border-slate-500/30';
}

export function Badge({ className = '', children }) {
  return <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${className}`}>{children}</span>;
}

export function Button({ variant = 'ghost', size = 'sm', className = '', children, ...rest }) {
  const base = 'inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60';
  const sizes = { xs: 'text-[11px] px-2 py-1', sm: 'text-xs px-3 py-2', md: 'text-sm px-4 py-2.5' };
  const variants = {
    primary: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
    ghost: 'bg-slate-800/70 hover:bg-slate-700 text-slate-200 border border-slate-700/60',
    danger: 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30',
    subtle: 'bg-transparent hover:bg-slate-800 text-slate-300',
  };
  return (
    <button type="button" className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, icon: Icon }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition ${
        checked ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200' : 'bg-slate-900 border-slate-700/70 text-slate-400 hover:text-slate-200'
      }`}>
      <span className={`w-7 h-4 rounded-full relative transition ${checked ? 'bg-emerald-500' : 'bg-slate-700'}`}>
        <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition ${checked ? 'left-3.5' : 'left-0.5'}`} />
      </span>
      {Icon && <Icon className="w-3.5 h-3.5" />}
      <span className="truncate">{label}</span>
    </button>
  );
}

export function ProbBar({ pHome, pDraw, pAway, pick }) {
  const seg = (code, p, color) => {
    const active = pick && pick.includes(code);
    return (
      <div key={code} style={{ width: `${(p * 100).toFixed(2)}%` }}
        className={`h-full flex items-center justify-center text-[10px] font-bold transition whitespace-nowrap overflow-hidden ${color} ${active ? 'opacity-100' : 'opacity-40'}`}
        title={`${code}: ${(p * 100).toFixed(1)}%`}>
        {p > 0.12 && <><span className="hidden sm:inline">{code}&nbsp;</span>{(p * 100).toFixed(0)}%</>}
      </div>
    );
  };
  return (
    <div className="h-6 w-full rounded-lg overflow-hidden flex bg-slate-950 border border-slate-800">
      {seg('1', pHome, 'bg-emerald-500 text-slate-950')}
      {seg('X', pDraw, 'bg-amber-400 text-slate-950')}
      {seg('2', pAway, 'bg-sky-500 text-slate-950')}
    </div>
  );
}

export function Stat({ label, value, sub, tone = 'default' }) {
  const tones = {
    default: 'text-white',
    good: 'text-emerald-300',
    warn: 'text-amber-300',
    bad: 'text-rose-300',
    info: 'text-sky-300',
  };
  return (
    <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`text-lg font-bold leading-tight ${tones[tone]}`}>{value}</div>
      {sub && <div className="text-[10px] text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide = false }) {
  React.useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" className={`w-full ${wide ? 'max-w-4xl' : 'max-w-2xl'} max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl pb-safe bg-slate-900 border border-slate-700 shadow-2xl mq-fade-in`}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 sticky top-0 bg-slate-900 z-10">
          <h2 className="text-sm font-semibold text-white">{title}</h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white text-lg leading-none px-2" aria-label="Close">×</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
