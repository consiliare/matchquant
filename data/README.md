# data/

- `raw/<DIV>_<SEASON>.csv` – match results and closing odds from football-data.co.uk (divisions E0, SP1, D1, I1, F1, N1, P1; seasons 2021-22 onwards). ~5.5 MB in total.
- `cache/clubelo.json` – current ClubElo ratings per federation page.

Both are inputs to `npm run calibrate` (scripts/calibrate.mjs), which fits the model and regenerates `src/data/calibration.js` and `src/data/europe.js`. Refresh them with `npm run refresh-elo` (scripts/refresh-data.mjs).
