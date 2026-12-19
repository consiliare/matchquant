# MatchQuant

A football fixture probability engine and jackpot slate builder. It runs entirely in the browser: no backend, no accounts, no external API calls. Your slate, custom clubs and settings are saved in `localStorage`.

## What it does

- **Per-fixture model**: a Dixon-Coles corrected bivariate Poisson model turns team ratings (Elo, attack, defense, draw bias) into a full scoreline matrix. From that it derives 1X2, double chance, draw-no-bet, over/under 1.5/2.5/3.5, both-teams-to-score, clean sheets and the six most likely scorelines.
- **Situational adjustments**: toggle key striker out, heavy rotation, derby variance and rain/heavy pitch per fixture. Force any selection (1, X, 2, 1X, X2, 12) when you disagree with the model.
- **Bookmaker odds**: optionally enter decimal odds per outcome. The app shows implied probability, book overround, model edge and flags value selections.
- **Slate simulation**: a seeded 50,000-run Monte Carlo (10k to 200k selectable) over the whole slate gives expected legs correct, P(all correct), the full "legs correct" distribution and the ≥ n-1 / ≥ n-2 bonus-tier probabilities. Exact analytic figures are shown alongside.
- **Hedge policies**: Straight (single pick everywhere), Hedged (double chance on tight and upset legs) and Max cover (double chance on every non-banker). The line count (permutations) updates live.
- **Quick paste**: paste a whole jackpot list in any common format (`vs`, `v`, `-`, `@`, numbered lines, kick-off times, trailing 1 X 2 odds). Unknown clubs are reported line by line.
- **Team database**: every top-flight club in the Premier League, La Liga, Bundesliga, Serie A, Ligue 1, Eredivisie and Primeira Liga (131 clubs) with real Elo ratings from [ClubElo](http://clubelo.com), plus five Kenyan and African seeds. Edit any rating inline, add your own clubs, and reset seeded ratings at any time.
- **Ratings refresh**: `npm run refresh-elo` pulls the latest ClubElo numbers and regenerates `src/data/europe.js`. Attack, defense and draw bias for European clubs are derived from Elo by `deriveRatings` in `scripts/refresh-elo.mjs`.
- **Export**: copy the slate as text, download CSV, and back up / restore the full app state as JSON.

## Run it

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:5173.

## Build for production

```powershell
npm run build
```

The `dist/` folder is a static site. Serve it from any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, an S3 bucket, or any web server). No environment variables are needed.

To preview the production build locally:

```powershell
npm run preview
```

## Tests

```powershell
npm test
```

The suite covers the Poisson and Dixon-Coles math, probability normalisation, override effects, market edge, Monte Carlo agreement with the analytic result, hedging behaviour, the fixture parser and the export formats.

## Project layout

```
src/
  data/teams.js          seeded clubs, aliases, sample slate, limits
  engine/math.js         safe numerics, Poisson, Dixon-Coles tau, PRNG
  engine/model.js        analyzeFixture / analyzeSlate
  engine/montecarlo.js   pick policy + slate simulation
  engine/parse.js        Quick Paste parser and team name resolver
  engine/export.js       text / CSV / download / clipboard helpers
  engine/engine.test.js  vitest suite
  hooks/useLocalStorage.js
  hooks/useSlate.js      all app state and actions
  components/            UI (fixture card, dropdown, summary, dialogs)
  App.jsx                layout and wiring
```

## Model notes

Expected goals for each side are:

```
λ_home = 1.35 × attack_home × defense_away × eloRatio^0.34 × 1.12
λ_away = 1.35 × attack_away × defense_home × eloRatio^-0.34 × 0.90
eloRatio = 10^((elo_home − elo_away) / 650), clamped to [0.35, 3.0]
```

The scoreline grid (0 to 6 goals each) is the product of two Poisson distributions multiplied by the Dixon-Coles correction (ρ = −0.075), which lifts 0-0 and 1-1 and lowers 1-0 and 0-1. Draw cells are then scaled by the average draw bias of the two clubs. All probabilities are renormalised after clamping.

Risk tags: **Banker** when the top outcome is at least 55% and no derby flag is set; **Tight / Draw Risk** when the draw is at least 28% or home and away are within 9 points; **Upset Alert** when the away side is favoured below 48%; otherwise **Balanced**.

The ratings in `src/data/teams.js` are editorial seeds, not live data. Update them from the Teams dialog or edit the file directly.

## Disclaimer

Model output is a statistical estimate for decision support, not a guarantee of any result. Treat any wager as entertainment and never stake what you cannot afford to lose.

## Hosting on GitHub Pages

Every push to `main` runs `.github/workflows/deploy.yml`, which installs dependencies, runs the tests, builds with `VITE_BASE_PATH=/matchquant/` and publishes `dist/` to GitHub Pages. The live site is https://consiliare.github.io/matchquant/. Local builds keep the default `/` base path, so `npm run build` and `npm run preview` work unchanged.
