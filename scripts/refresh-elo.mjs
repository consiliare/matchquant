/**
 * Refresh the European team database from ClubElo (http://clubelo.com).
 *
 *   npm run refresh-elo
 *
 * Fetches each federation page, reads the embedded ratings dataset, keeps
 * top-flight clubs, derives attack / defense / draw-bias multipliers from Elo,
 * and writes src/data/europe.js. The API subdomain (api.clubelo.com) is tried
 * first because it is cleaner; the HTML pages are the fallback.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../src/data/europe.js');

const FEDERATIONS = [
  { code: 'ENG', league: 'Premier League' },
  { code: 'ESP', league: 'La Liga' },
  { code: 'GER', league: 'Bundesliga' },
  { code: 'ITA', league: 'Serie A' },
  { code: 'FRA', league: 'Ligue 1' },
  { code: 'NED', league: 'Eredivisie' },
  { code: 'POR', league: 'Primeira Liga' },
];

/** ClubElo short names -> display names. Anything not listed keeps the ClubElo name. */
const DISPLAY_NAMES = {
  'Man City': 'Manchester City',
  'Man United': 'Manchester United',
  Tottenham: 'Tottenham Hotspur',
  Forest: 'Nottingham Forest',
  Newcastle: 'Newcastle United',
  Leeds: 'Leeds United',
  Wolves: 'Wolverhampton Wanderers',
  'West Ham': 'West Ham United',
  'Atl�tico': 'Atletico Madrid',
  'Atlético': 'Atletico Madrid',
  Atletico: 'Atletico Madrid',
  Betis: 'Real Betis',
  Celta: 'Celta Vigo',
  Depor: 'Deportivo La Coruna',
  Santander: 'Racing Santander',
  'Athletic Club': 'Athletic Bilbao',
  Alaves: 'Deportivo Alaves',
  'Bayern M�nchen': 'Bayern Munich',
  'Bayern München': 'Bayern Munich',
  Dortmund: 'Borussia Dortmund',
  Leverkusen: 'Bayer Leverkusen',
  Gladbach: 'Borussia Monchengladbach',
  Frankfurt: 'Eintracht Frankfurt',
  Stuttgart: 'VfB Stuttgart',
  Werder: 'Werder Bremen',
  'K�ln': 'FC Koln',
  'Köln': 'FC Koln',
  Hamburg: 'Hamburger SV',
  'RB Leipzig': 'RB Leipzig',
  Leipzig: 'RB Leipzig',
  'St Pauli': 'St. Pauli',
  Internazionale: 'Inter Milan',
  Milan: 'AC Milan',
  Roma: 'AS Roma',
  Verona: 'Hellas Verona',
  'Paris SG': 'Paris Saint-Germain',
  Lyon: 'Olympique Lyonnais',
  Marseille: 'Olympique Marseille',
  'Sporting': 'Sporting CP',
  Porto: 'FC Porto',
  Braga: 'SC Braga',
  Guimaraes: 'Vitoria Guimaraes',
  'Vit�ria Guimar�es': 'Vitoria Guimaraes',
  PSV: 'PSV Eindhoven',
  AZ: 'AZ Alkmaar',
  Twente: 'FC Twente',
  Utrecht: 'FC Utrecht',
  Groningen: 'FC Groningen',
};

/** Keep the ids the app already used so aliases and saved slates keep working. */
const LEGACY_IDS = {
  'ENG:FOR': 'nfo',
  'ENG:MNU': 'mun',
  'ENG:BRI': 'bha',
  'GER:BMU': 'bay',
  'GER:DOR': 'bvb',
};

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

/**
 * Derive goal multipliers from Elo. z = 0 at Elo 1700 (ordinary top-flight side).
 * Strong teams score more, concede less and draw slightly less often.
 */
export function deriveRatings(elo) {
  const z = (elo - 1700) / 150;
  return {
    attack: Number(clamp(1.0 + 0.22 * z, 0.6, 2.0).toFixed(2)),
    defense: Number(clamp(1.0 - 0.14 * z, 0.55, 1.6).toFixed(2)),
    drawBias: Number(clamp(1.0 - 0.04 * z, 0.8, 1.2).toFixed(2)),
  };
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'matchquant-refresh' }, signal: AbortSignal.timeout(40000) });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

/** Try api.clubelo.com/<date> first: Rank,Club,Country,Level,Elo,From,To */
async function fromApi(date) {
  const csv = await fetchText(`http://api.clubelo.com/${date}`);
  const lines = csv.trim().split(/\r?\n/);
  const header = lines.shift().split(',');
  const idx = (k) => header.indexOf(k);
  const rows = lines.map((l) => l.split(','));
  const out = {};
  for (const f of FEDERATIONS) {
    out[f.code] = rows
      .filter((r) => r[idx('Country')] === f.code && Number(r[idx('Level')]) === 1)
      .map((r) => ({ name: r[idx('Club')], elo: Math.round(Number(r[idx('Elo')])), tlc: null }));
  }
  return out;
}

/** Fallback: parse the embedded Vega dataset on each federation page. */
async function fromPages() {
  const out = {};
  for (const f of FEDERATIONS) {
    const html = await fetchText(`http://clubelo.com/${f.code}`);
    const seen = new Map();
    for (const m of html.matchAll(/\{\s*"Colour"[^{}]*?\}/g)) {
      let d;
      try { d = JSON.parse(m[0]); } catch { continue; }
      if (d.FedURL !== f.code || Number(d.Level) !== 1) continue;
      seen.set(d.Name, { name: d.Name, elo: Math.round(d.Elo), tlc: d.TLC || null });
    }
    out[f.code] = [...seen.values()];
    process.stderr.write(`${f.code}: ${out[f.code].length} clubs\n`);
  }
  return out;
}

function slug(s) {
  return s.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 20);
}

function buildTeams(byFed) {
  const teams = [];
  const used = new Set();
  for (const f of FEDERATIONS) {
    const clubs = (byFed[f.code] || []).sort((a, b) => b.elo - a.elo);
    for (const c of clubs) {
      const name = DISPLAY_NAMES[c.name] || c.name.replace(/�/g, '');
      let id = LEGACY_IDS[`${f.code}:${c.tlc}`] || (c.tlc ? c.tlc.toLowerCase() : slug(name));
      if (used.has(id)) id = `${f.code.toLowerCase()}-${id}`;
      used.add(id);
      teams.push({ id, name, league: f.league, elo: c.elo, ...deriveRatings(c.elo) });
    }
  }
  return teams;
}

async function main() {
  const date = new Date().toISOString().slice(0, 10);
  let byFed;
  let source;
  try {
    byFed = await fromApi(date);
    source = `api.clubelo.com/${date}`;
  } catch (e) {
    process.stderr.write(`API unavailable (${e.message}); falling back to HTML pages\n`);
    byFed = await fromPages();
    source = 'clubelo.com federation pages';
  }
  const teams = buildTeams(byFed);
  if (teams.length < 100) throw new Error(`Only ${teams.length} clubs parsed; refusing to overwrite`);

  const header = `/**\n * GENERATED by scripts/refresh-elo.mjs on ${date} from ${source}.\n * Elo ratings are ClubElo's; attack, defense and drawBias are derived from Elo\n * (see deriveRatings in the script). Do not edit by hand: run npm run refresh-elo.\n */\n`;
  const body = `export const EUROPE_RATINGS_DATE = '${date}';\nexport const EUROPE_SOURCE = '${source}';\nexport const EUROPE_TEAMS = ${JSON.stringify(teams, null, 2)};\n`;
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, header + body, 'utf-8');
  const perLeague = FEDERATIONS.map((f) => `${f.league}: ${teams.filter((t) => t.league === f.league).length}`).join(', ');
  process.stderr.write(`Wrote ${teams.length} clubs to ${OUT}\n${perLeague}\n`);
}

main().catch((e) => { process.stderr.write(`refresh-elo failed: ${e.message}\n`); process.exit(1); });
