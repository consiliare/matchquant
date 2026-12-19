import { TEAM_ALIASES } from '../data/teams.js';

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\bfc\b|\bcf\b|\bsc\b|\bafc\b(?!\s+leopards)/g, '')
    .replace(/[^\p{L}\p{N}&' -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Resolve a free-text team name to a team id.
 * Order: exact alias -> exact name -> name startsWith -> name includes -> alias includes.
 * Returns { id, confidence } or null.
 */
export function resolveTeam(raw, teams) {
  const q = norm(raw);
  if (!q) return null;
  const byName = teams.map((t) => ({ t, n: norm(t.name) }));

  if (TEAM_ALIASES[q]) {
    const hit = teams.find((t) => t.id === TEAM_ALIASES[q]);
    if (hit) return { id: hit.id, confidence: 'alias' };
  }
  const exact = byName.find((x) => x.n === q);
  if (exact) return { id: exact.t.id, confidence: 'exact' };

  const starts = byName.filter((x) => x.n.startsWith(q) || q.startsWith(x.n));
  if (starts.length === 1) return { id: starts[0].t.id, confidence: 'prefix' };

  const includes = byName.filter((x) => x.n.includes(q) || q.includes(x.n));
  if (includes.length === 1) return { id: includes[0].t.id, confidence: 'partial' };

  const qWords = q.split(' ');
  const aliasHit = Object.keys(TEAM_ALIASES)
    .filter((k) => k.length >= 4)
    .find((k) => {
      const kw = k.split(' ');
      // alias must appear as a whole-word sequence inside the query, or vice versa
      const within = (needle, hay) => hay.some((_, i) => needle.every((w, j) => hay[i + j] === w));
      return within(kw, qWords) || within(qWords, kw);
    });
  if (aliasHit) {
    const hit = teams.find((t) => t.id === TEAM_ALIASES[aliasHit]);
    if (hit) return { id: hit.id, confidence: 'fuzzy' };
  }
  // Last resort: first token match
  const first = q.split(' ')[0];
  if (first.length >= 4) {
    const tok = byName.filter((x) => x.n.split(' ').includes(first));
    if (tok.length === 1) return { id: tok[0].t.id, confidence: 'token' };
  }
  return null;
}

const SEPARATORS = [/\s+vs?\.?\s+/i, /\s+-\s+/, /\s+–\s+/, /\s+—\s+/, /\s*@\s*/, /\s+v\s+/i, /\t+/, /\s{2,}/];

/**
 * Parse pasted fixture text. Accepts lines like:
 *   Arsenal vs Chelsea
 *   1. Brentford - Liverpool
 *   Gor Mahia v AFC Leopards   2.10 3.20 3.40
 * Returns { fixtures: [{homeId, awayId, odds?}], errors: [{line, text, reason}] }.
 */
export function parseFixtures(text, teams) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const fixtures = [];
  const errors = [];

  lines.forEach((rawLine, idx) => {
    let line = rawLine.replace(/^\s*(\d+[.):-]|[-*•])\s*/, '').trim();
    // Pull trailing odds (three decimals at end)
    let odds = null;
    const oddsMatch = line.match(/(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s*$/);
    if (oddsMatch) {
      odds = { '1': Number(oddsMatch[1]), X: Number(oddsMatch[2]), '2': Number(oddsMatch[3]) };
      line = line.slice(0, oddsMatch.index).trim();
    }
    // Strip trailing times / dates like "15:00" or "(Sat)"
    line = line.replace(/\s+\d{1,2}:\d{2}.*$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();

    let parts = null;
    for (const sep of SEPARATORS) {
      const split = line.split(sep);
      if (split.length === 2 && split[0].trim() && split[1].trim()) { parts = split.map((s) => s.trim()); break; }
    }
    if (!parts) { errors.push({ line: idx + 1, text: rawLine, reason: 'No separator found (use "vs", "-", or "v")' }); return; }

    const home = resolveTeam(parts[0], teams);
    const away = resolveTeam(parts[1], teams);
    if (!home || !away) {
      errors.push({
        line: idx + 1,
        text: rawLine,
        reason: `Unknown team: ${[!home && parts[0], !away && parts[1]].filter(Boolean).join(', ')}`,
      });
      return;
    }
    if (home.id === away.id) { errors.push({ line: idx + 1, text: rawLine, reason: 'Home and away resolve to the same team' }); return; }
    fixtures.push({ homeId: home.id, awayId: away.id, odds, confidence: [home.confidence, away.confidence] });
  });

  return { fixtures, errors };
}
