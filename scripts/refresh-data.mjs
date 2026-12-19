/**
 * Refresh everything the model is built from, then re-run the calibration:
 *   - this season's and recent seasons' results + closing odds (football-data.co.uk) -> data/raw/
 *   - current ClubElo ratings for the seven federations (clubelo.com pages)          -> data/cache/clubelo.json
 *
 *   npm run refresh-elo
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIVISIONS, FEDERATION_OF } from './club-names.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const RAW = join(here, '../data/raw');
const CACHE = join(here, '../data/cache');
const SEASONS = ['2122', '2223', '2324', '2425', '2526'];

async function fetchText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'matchquant-refresh' }, signal: AbortSignal.timeout(60000), redirect: 'follow' });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

mkdirSync(RAW, { recursive: true });
mkdirSync(CACHE, { recursive: true });

for (const season of SEASONS) {
  for (const div of Object.keys(DIVISIONS)) {
    const csv = await fetchText(`https://www.football-data.co.uk/mmz4281/${season}/${div}.csv`);
    writeFileSync(join(RAW, `${div}_${season}.csv`), csv);
  }
  console.log(`results ${season}: ${Object.keys(DIVISIONS).length} leagues`);
}

const byFed = {};
for (const fed of new Set(Object.values(FEDERATION_OF))) {
  try {
    const html = await fetchText(`http://clubelo.com/${fed}`);
    const seen = new Map();
    for (const m of html.matchAll(/\{\s*"Colour"[^{}]*?\}/g)) {
      let d;
      try { d = JSON.parse(m[0]); } catch { continue; }
      if (d.FedURL !== fed) continue;
      seen.set(d.Name, { name: d.Name, elo: Math.round(d.Elo), level: Number(d.Level), tlc: d.TLC || null });
    }
    byFed[fed] = [...seen.values()];
    console.log(`clubelo ${fed}: ${byFed[fed].length} clubs`);
  } catch (e) {
    console.warn(`clubelo ${fed} failed (${e.message}); keeping the cached ratings`);
  }
}
if (Object.keys(byFed).length) {
  let prev = {};
  try { prev = JSON.parse(await import('node:fs').then((fs) => fs.readFileSync(join(CACHE, 'clubelo.json'), 'utf8'))); } catch { /* none */ }
  writeFileSync(join(CACHE, 'clubelo.json'), JSON.stringify({ ...prev, ...byFed }));
}

await import('./calibrate.mjs');
