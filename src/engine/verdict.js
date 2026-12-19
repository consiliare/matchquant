import { RISK } from './model.js';
import { pct } from './math.js';

/** Plain-words summary of a fixture analysis for readers who do not want numbers. */
export function verdictFor(a) {
  if (!a) return null;
  const home = a.home?.name || 'Home', away = a.away?.name || 'Away';
  const names = { '1': `${home} to win`, X: 'Draw', '2': `${away} to win`, '1X': `${home} or draw`, X2: `${away} or draw`, '12': 'Either side wins, no draw' };
  const headline = names[a.pick] || names[a.modelPick] || 'No call';
  const p = Math.round((a.pickProb || 0) * 100);
  const lead = Math.max(a.pHome, a.pDraw, a.pAway);
  let detail, tone;
  if (a.forced) {
    detail = `Your own selection. The model would have gone ${names[a.modelPick] || 'elsewhere'} (${Math.round((a.modelPickProb || 0) * 100)}%).`;
    tone = 'sky';
  } else if (a.riskTag === RISK.BANKER) {
    detail = `Strong favourite with a ${p}% chance. About as safe as football gets.`;
    tone = 'emerald';
  } else if (a.riskTag === RISK.TIGHT) {
    detail = a.pDraw >= 0.28
      ? `Tight match, ${p}% for the pick and a real chance of a draw. Could go any way.`
      : `Tight match, ${p}% for the pick. Could go either way.`;
    tone = 'amber';
  } else if (a.riskTag === RISK.UPSET) {
    detail = `Upset alert: the favourite is only ${Math.round(lead * 100)}% and the other side is live.`;
    tone = 'rose';
  } else {
    detail = `Reasonable pick at ${p}%, but far from certain.`;
    tone = 'slate';
  }
  const odds = `${home} ${pct(a.pHome, 0)} · Draw ${pct(a.pDraw, 0)} · ${away} ${pct(a.pAway, 0)}`;
  const research = a.research ? (a.research.applied === false ? 'Research ignored.' : 'Includes live research.') : 'Ratings and odds only, no live research yet.';
  return { headline, detail, odds, research, tone };
}
