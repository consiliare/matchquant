/**
 * Prompt and normaliser shared by the in-page Claude provider. Mirrors
 * server/research.mjs + server/schema.mjs so both paths return the same shape.
 */
const clamp = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : (lo + hi) / 2; };

export const REPORT_SHAPE = `{
  "summary": "two or three sentences a bettor can read in ten seconds",
  "home": {"form": "last 5-6 results with dates", "formScore": -1 to 1, "absences": ["player (reason)"], "doubts": ["player (reason)"], "lineupNotes": "expected XI, rotation, manager"},
  "away": {"form": "...", "formScore": -1 to 1, "absences": [], "doubts": [], "lineupNotes": "..."},
  "context": {"motivation": "...", "headToHead": "...", "conditions": "weather, pitch, venue, kick-off", "other": "..."},
  "adjustments": {"homeXgMult": 0.8-1.2, "awayXgMult": 0.8-1.2, "drawMult": 0.9-1.15, "homeEloShift": -80 to 80, "awayEloShift": -80 to 80, "rationale": "one or two sentences"},
  "flags": {"homeStrikerOut": false, "awayStrikerOut": false, "homeRotation": false, "awayRotation": false, "derbyVariance": false, "heavyPitch": false},
  "confidence": 0 to 1,
  "kickoff": "date and time if found, else \\"\\"",
  "matchStatus": "upcoming" | "in_play" | "finished" | "postponed" | "unknown",
  "finalScore": "e.g. 2-1 if already played, else \\"\\"",
  "odds": {"home": decimal or 0, "draw": decimal or 0, "away": decimal or 0, "bookmaker": "name or \\"\\""},
  "sources": [{"title": "...", "url": "https://..."}]
}`;

export function buildPrompt(f, today = new Date().toISOString().slice(0, 10)) {
  const kickoff = f.kickoff ? ` Kick-off: ${f.kickoff}.` : '';
  const b = f.baseline || {};
  return `You are a football match research analyst working for a probability model. Research ONE fixture using web search and turn what you find into numeric adjustments for a Dixon-Coles expected-goals model. The model already knows long-run strength (Elo); you add only what ratings cannot know: form, injuries, suspensions, lineups, rotation, motivation, conditions and late news.

Rules:
- Search the web. Prefer official club sites, major sports outlets, injury trackers and league pages. Check dates; ignore anything older than six weeks unless still in force.
- Never invent players, results or injuries. If something cannot be found, say so and keep the related adjustment at 1.0 / 0.
- Be numerically modest: research typically moves expected goals 5-15%. Only a missing first-choice goalkeeper or several first-team absences justify more. Elo shifts are for this match only.
- Flags are model toggles: a striker flag only for a confirmed absence of a first-choice forward; rotation for likely heavy rotation; derbyVariance for a genuine derby or unusual stakes; heavyPitch for rain, snow, wind or a poor surface.
- Confidence 0.8+ only when lineups or official injury news for both sides were found within the last few days.
- Look up current 1X2 decimal odds from a major bookmaker or odds comparison site; 0 if not found.
- Say whether the match is still to be played (matchStatus), with finalScore if a result is reported; base adjustments on pre-match information only.
- Fill every field; use "" or [] where nothing applies. Include the sources you actually used as https URLs.

Today is ${today}.
Fixture: ${f.home.name} (home, ${f.home.league}) vs ${f.away.name} (away, ${f.away.league}).${kickoff}
Model baseline: ${f.home.name} Elo ${f.home.elo}, ${f.away.name} Elo ${f.away.elo}; expected goals ${b.lambdaH ?? '?'} - ${b.lambdaA ?? '?'}; home win ${b.pHome ?? '?'}, draw ${b.pDraw ?? '?'}, away win ${b.pAway ?? '?'}.

Reply with ONLY one JSON object of exactly this shape (no prose before or after):
${REPORT_SHAPE}`;
}

const FLAGS = ['homeStrikerOut', 'awayStrikerOut', 'homeRotation', 'awayRotation', 'derbyVariance', 'heavyPitch'];
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const strList = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, 12) : []);
const side = (s = {}) => ({ form: str(s.form), formScore: clamp(s.formScore, -1, 1), absences: strList(s.absences), doubts: strList(s.doubts), lineupNotes: str(s.lineupNotes) });

export function normalizeOdds(o) {
  const n = (v) => { const x = Number(v); return Number.isFinite(x) && x > 1.01 && x < 100 ? Math.round(x * 100) / 100 : 0; };
  const home = n(o?.home), draw = n(o?.draw), away = n(o?.away);
  if (!home || !draw || !away) return null;
  const sum = 1 / home + 1 / draw + 1 / away;
  if (sum < 0.95 || sum > 1.3) return null;
  return { home, draw, away, bookmaker: str(o?.bookmaker).slice(0, 40) };
}

/** Coerce and clamp a raw JSON reply into the report shape the model expects. */
export function normalizeReport(r) {
  if (!r || typeof r !== 'object') throw new Error('Research reply was not an object');
  const adj = r.adjustments || {};
  const flags = {};
  for (const k of FLAGS) flags[k] = r.flags?.[k] === true;
  const status = ['upcoming', 'in_play', 'finished', 'postponed', 'unknown'].includes(r.matchStatus) ? r.matchStatus : 'unknown';
  return {
    summary: str(r.summary) || 'No summary returned.',
    home: side(r.home), away: side(r.away),
    context: { motivation: str(r.context?.motivation), headToHead: str(r.context?.headToHead), conditions: str(r.context?.conditions), other: str(r.context?.other) },
    adjustments: {
      homeXgMult: clamp(adj.homeXgMult ?? 1, 0.7, 1.3), awayXgMult: clamp(adj.awayXgMult ?? 1, 0.7, 1.3), drawMult: clamp(adj.drawMult ?? 1, 0.8, 1.25),
      homeEloShift: Math.round(clamp(adj.homeEloShift ?? 0, -80, 80)), awayEloShift: Math.round(clamp(adj.awayEloShift ?? 0, -80, 80)), rationale: str(adj.rationale),
    },
    flags,
    confidence: clamp(r.confidence ?? 0.5, 0, 1),
    kickoff: str(r.kickoff),
    matchStatus: status,
    finalScore: str(r.finalScore),
    odds: normalizeOdds(r.odds),
    sources: Array.isArray(r.sources) ? r.sources.filter((s) => s && typeof s.url === 'string' && /^https:\/\//.test(s.url)).map((s) => ({ title: str(s.title) || s.url, url: s.url })).slice(0, 12) : [],
  };
}
