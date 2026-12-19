import React from 'react';
import { Modal, Button } from './ui.jsx';
import { Search, Wallet } from 'lucide-react';
import { fmtKes } from '../engine/cost.js';

/** Typical cost of one fixture when nothing has been measured yet (KSh). */
export const DEFAULT_COST_PER_FIXTURE_KES = 60;

/**
 * Confirms a research run: how many fixtures, what it will probably cost and what
 * is left of today's budget. `estimatePerFixtureKes` comes from this device's
 * recent reports when available.
 */
export default function RunConfirm({ open, onClose, onConfirm, count, perFixtureKes, spend, mock }) {
  if (!open) return null;
  const per = perFixtureKes > 0 ? perFixtureKes : DEFAULT_COST_PER_FIXTURE_KES;
  const estimate = count * per;
  const remaining = spend?.remainingKes ?? null;
  const overBudget = !mock && remaining != null && estimate > remaining;
  const measured = perFixtureKes > 0;
  return (
    <Modal open={open} onClose={onClose} title="Run research?">
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 grid grid-cols-2 gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Fixtures</div>
            <div className="text-2xl font-bold text-white">{count}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500">Estimated cost</div>
            <div className="text-2xl font-bold text-emerald-300">{mock ? 'free' : fmtKes(estimate)}</div>
            {!mock && <div className="text-[10px] text-slate-500">about {fmtKes(per)} per fixture{measured ? ', from your recent runs' : ', typical'}</div>}
          </div>
        </div>
        {!mock && spend && (
          <div className={`text-xs flex items-start gap-2 ${overBudget ? 'text-amber-300' : 'text-slate-400'}`}>
            <Wallet className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Today's budget: {fmtKes(spend.todayKes || 0)} used of {spend.capKes ? fmtKes(spend.capKes) : 'no cap'}
              {remaining != null && <>, {fmtKes(remaining)} left</>}.
              {overBudget && ' This run may not finish before the daily cap stops it.'}
            </span>
          </div>
        )}
        {mock && <p className="text-xs text-amber-300">The server is in mock mode, so this run is free and the reports are fake.</p>}
        <p className="text-[11px] text-slate-500">Each fixture takes one to two minutes. Fixtures that already have research are re-researched and charged again.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
          <Button variant="primary" size="sm" onClick={onConfirm} autoFocus><Search className="w-4 h-4" /> Run {count === 1 ? 'it' : `all ${count}`}</Button>
        </div>
      </div>
    </Modal>
  );
}
