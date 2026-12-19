import { z } from 'zod';

/**
 * What one research agent returns for one fixture.
 * Numeric bounds are enforced in normalizeReport(), not in the schema, so the
 * structured-output grammar stays simple.
 */
const SideSchema = z.object({
  form: z.string().describe('Last 5-6 competitive results with dates, e.g. "W 2-0 v X (12 Dec), L 0-1 at Y (8 Dec)"'),
  formScore: z.number().describe('-1 (terrible form) to +1 (excellent form) relative to the club\'s normal level'),
  absences: z.array(z.string()).describe('Confirmed injured or suspended players with reason; empty if none found'),
  doubts: z.array(z.string()).describe('Players doubtful or late fitness tests'),
  lineupNotes: z.string().describe('Expected lineup, rotation, manager situation, any tactical note'),
});

export const ReportSchema = z.object({
  summary: z.string().describe('Two or three sentences a bettor can read in ten seconds'),
  home: SideSchema,
  away: SideSchema,
  context: z.object({
    motivation: z.string().describe('League position, what is at stake, cup distraction, fixture congestion'),
    headToHead: z.string().describe('Recent meetings and any pattern'),
    conditions: z.string().describe('Weather, pitch, venue, kick-off time, crowd, travel'),
    other: z.string().describe('Anything else material: new manager, takeover, points deduction, postponement risk'),
  }),
  adjustments: z.object({
    homeXgMult: z.number().describe('Multiply home expected goals. 1.0 = no change. Typical range 0.8-1.2'),
    awayXgMult: z.number().describe('Multiply away expected goals. 1.0 = no change. Typical range 0.8-1.2'),
    drawMult: z.number().describe('Multiply draw probability weight. 1.0 = no change. Typical range 0.9-1.15'),
    homeEloShift: z.number().describe('Elo points to add to the home club for this match only (-80 to +80)'),
    awayEloShift: z.number().describe('Elo points to add to the away club for this match only (-80 to +80)'),
    rationale: z.string().describe('One or two sentences explaining the adjustments'),
  }),
  flags: z.object({
    homeStrikerOut: z.boolean(),
    awayStrikerOut: z.boolean(),
    homeRotation: z.boolean(),
    awayRotation: z.boolean(),
    derbyVariance: z.boolean(),
    heavyPitch: z.boolean(),
  }),
  confidence: z.number().describe('0 to 1: how much live evidence was found and how consistent it is'),
  kickoff: z.string().describe('Kick-off date and time if found, else empty string'),
  matchStatus: z.enum(['upcoming', 'in_play', 'finished', 'postponed', 'unknown']).describe('Whether the match is still to be played as of today. "finished" if reports of a final score were found.'),
  finalScore: z.string().describe('Final score if the match has already been played (e.g. "2-1"), else empty string'),
  sources: z.array(z.object({ title: z.string(), url: z.string() })).describe('Sources actually used'),
});

function clamp(v, lo, hi) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : (lo + hi) / 2;
}

/** Clamp every numeric field into the range the model engine expects. */
export function normalizeReport(r) {
  return {
    ...r,
    home: { ...r.home, formScore: clamp(r.home?.formScore, -1, 1) },
    away: { ...r.away, formScore: clamp(r.away?.formScore, -1, 1) },
    adjustments: {
      homeXgMult: clamp(r.adjustments?.homeXgMult, 0.7, 1.3),
      awayXgMult: clamp(r.adjustments?.awayXgMult, 0.7, 1.3),
      drawMult: clamp(r.adjustments?.drawMult, 0.8, 1.25),
      homeEloShift: Math.round(clamp(r.adjustments?.homeEloShift, -80, 80)),
      awayEloShift: Math.round(clamp(r.adjustments?.awayEloShift, -80, 80)),
      rationale: String(r.adjustments?.rationale || ''),
    },
    confidence: clamp(r.confidence, 0, 1),
    sources: Array.isArray(r.sources) ? r.sources.filter((s) => s && typeof s.url === 'string').slice(0, 12) : [],
  };
}
