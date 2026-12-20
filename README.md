# MatchQuant

A football fixture probability engine and jackpot slate builder with live AI research. The model runs entirely in the browser and your slate, custom clubs and settings are saved in `localStorage`. Pressing **Run research** sends each fixture to a Claude agent on a small companion server that searches the web for form, injuries, lineups, motivation and conditions, then feeds numeric adjustments back into the model.

## What it does

- **Per-fixture model**: a Dixon-Coles corrected bivariate Poisson model turns team ratings (Elo, attack, defense) and each league's average goal rates into a full scoreline matrix. From that it derives 1X2, double chance, draw-no-bet, over/under 1.5/2.5/3.5, both-teams-to-score, clean sheets and the six most likely scorelines.
- **Situational adjustments**: toggle key striker out, heavy rotation, derby variance and rain/heavy pitch per fixture. Force any selection (1, X, 2, 1X, X2, 12) when you disagree with the model.
- **Bookmaker odds**: the research agents look up current 1X2 odds, or you type them in. The de-vigged market view is blended into the model's expected goals (90% market, 10% ratings, the weight the backtest chose), and the app also shows implied probability, overround, edge and value flags. Untick "use market" in a fixture's Adjust tab to go on ratings alone.
- **Slate simulation**: a seeded 50,000-run Monte Carlo (10k to 200k selectable) over the whole slate gives expected legs correct, P(all correct), the full "legs correct" distribution and the ≥ n-1 / ≥ n-2 bonus-tier probabilities. Exact analytic figures are shown alongside.
- **Hedge policies**: Straight (single pick everywhere), Hedged (double chance on tight and upset legs) and Max cover (double chance on every non-banker). The line count (permutations) updates live.
- **Quick paste**: paste a whole jackpot list in any common format (`vs`, `v`, `-`, `@`, numbered lines, kick-off times, trailing 1 X 2 odds). Unknown clubs are reported line by line.
- **Team database**: every club in this season's Premier League, La Liga, Bundesliga, Serie A, Ligue 1, Eredivisie and Primeira Liga (132 clubs) with Elo ratings from [ClubElo](http://clubelo.com) and attack/defence factors fitted from results, plus five Kenyan and African seeds. Edit any rating inline, add your own clubs, and reset seeded ratings at any time.
- **Calibrated on results**: `npm run calibrate` fits the model on three seasons of results (football-data.co.uk, in `data/raw`) and reports a holdout backtest; `npm run refresh-elo` downloads fresh results and ClubElo ratings first. See "How accurate is it" below.
- **Cost check before every run**: pressing Run shows how many fixtures will be researched, the likely cost (from your recent reports) and what is left of today's budget, and waits for you to confirm.
- **Share ticket**: one tap draws the slate as a paper betting-slip image (this slate's picks, plus the last graded slate's picks against the real results) and opens the phone's share sheet, or downloads the PNG on desktop.
- **Results log**: save a slate before the matches, enter the real results afterwards, and the log keeps hit rate, Brier score and a breakdown by risk tag and researched vs plain picks.
- **Export**: copy the slate as text, download CSV, and back up / restore the full app state as JSON.

## How accurate is it

Honest numbers from the backtest in `scripts/calibrate.mjs` (2025-26 season held out, 2,364 top-flight matches with Pinnacle odds):

| Method | Picks right | Log loss (lower is better) |
|---|---|---|
| Ratings-only model (hand-set, as first shipped) | 51.7% | 0.987 |
| Ratings-only model (fitted) | 52.2% | 0.988 |
| Bookmaker closing odds, vig removed | 53.9% | 0.969 |
| Model blended with odds (what the app does now) | 53.9% | 0.969 |

Top-league 1X2 is hard: even the closing market gets barely more than half of matches right. The model's job is to tell a banker from a coin-flip, and to get the probabilities honest so the slate simulation is believable. The research agents add news the market may not have priced yet (late injuries, rotation, motivation), but you should expect the long-run hit rate to sit in the low-to-mid 50s on single picks. Use the Results log to measure it on your own slates.

## How to use it

1. **Add fixtures**: press Paste (Ctrl+K) and drop in a jackpot list, or add matches one by one.
2. **Run research**: press the green button (Ctrl+Enter). One agent per fixture researches it in parallel; the dot on each row turns into a confidence score as reports land. Open a row and read the Research tab for the summary, absences, context and sources.
3. **Read the verdict**: the pick and its probability sit on every row; the panel on the right shows expected legs correct, the chance of a full house and the line count for the chosen hedge policy. Copy picks or download CSV.

Research adjusts expected goals, the draw weight and a per-match Elo shift inside sensible bounds, and sets the situational toggles. You can Ignore or Re-run any fixture's research, and override any toggle in the Adjust tab.

## Run it

```powershell
npm install
```

```powershell
npm run dev
```

Open http://localhost:5173. In a second terminal start the research server:

```powershell
npm run server
```

Without Claude credentials the server runs in **mock mode** (deterministic fake reports, clearly labelled) so the whole flow can be tried offline.

## Install it on your phone

MatchQuant is a mobile-first progressive web app. Open the site on your phone and add it to the home screen: on Android Chrome use the browser menu or the **Install app** entry in MatchQuant's own menu; on iOS Safari use Share, then Add to Home Screen. It then opens full-screen like a native app, works offline for everything except live research, and shows an **Update** banner when a new version is deployed. On phones the layout is a fixture list with a sticky verdict strip, a bottom bar with Paste, Run research and Verdict, and bottom-sheet dialogs. Desktop gets the two-column layout.

Icons are generated by `npm run icons` (`scripts/make-icons.mjs`, no image library needed) and the service worker and manifest by `vite-plugin-pwa` at build time.

## Live research setup

The research agents run on the companion server in `server/`, never in the browser, so your key stays on the machine that hosts it.

1. Sign in once with the Anthropic CLI (`ant auth login`), or copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY`. Never commit `.env`.
2. `npm run server` for development (API only on port 8787, proxied by Vite), or `npm run build` then `npm start` to serve the built app and the API together on one port.
3. Optional: set `MATCHQUANT_TOKEN` on the server and enter the same value under Settings in the app to keep strangers from running research on your key.

**Cost and the daily cap.** Every report returns its exact token usage, and the server prices it at list rates (`claude-opus-5-5`: $4 per million input tokens, $20 per million output, $0.20 per million cached, plus $10 per thousand web searches). A measured fixture cost $0.32, about KSh 41, with 17 searches. The app shows the cost of every report, the slate total and today's budget. The server refuses new research once the day's spend would pass `MATCHQUANT_DAILY_CAP_KES` (default 1500; `MATCHQUANT_KES_PER_USD` default 130; day boundary `MATCHQUANT_TZ`, default Africa/Nairobi), and the ledger is kept in `server/data/spend.json`. Set a matching spend limit in the Anthropic Console too, since a redeploy on an ephemeral host resets the file.

Each fixture is one Messages API call to `claude-opus-5-5` with the server-side web search and web fetch tools and a strict JSON output schema (`server/schema.mjs`). Expect roughly 30 to 90 seconds and a few thousand output tokens per fixture; up to four fixtures run at once (`MATCHQUANT_CONCURRENCY`). Model and effort can be changed with `MATCHQUANT_MODEL` and `MATCHQUANT_EFFORT`.

### Deploying the server

The research API runs as a Cloudflare Worker (free plan, no sleeping) from `worker/index.mjs`, configured in `wrangler.toml`.

```powershell
npx wrangler login                       # one-off browser sign-in
npx wrangler kv namespace create SPEND   # paste the id into wrangler.toml
npx wrangler deploy
```

Then in the Cloudflare dashboard open the Worker, Settings, Variables and Secrets, and add `ANTHROPIC_API_KEY` as a **secret** (and optionally `MATCHQUANT_TOKEN`). Without the key the Worker answers in mock mode. The daily cap and exchange rate are plain variables in `wrangler.toml`; the day's spend lives in the SPEND KV namespace.

Point the published app at it with a repository variable, then re-run the Pages workflow:

```powershell
gh variable set MATCHQUANT_API_URL --body https://matchquant-api.<your-subdomain>.workers.dev
```

The same server also runs as a plain Node process (`npm run server`), in Docker (`Dockerfile`), or on Render (`render.yaml`).

## Hosting on GitHub Pages

Every push to `main` runs `.github/workflows/deploy.yml`, which installs dependencies, runs the tests, builds with `VITE_BASE_PATH=/matchquant/` and publishes `dist/` to GitHub Pages. The live site is https://consiliare.github.io/matchquant/. Local builds keep the default `/` base path, so `npm run build` and `npm run preview` work unchanged.
