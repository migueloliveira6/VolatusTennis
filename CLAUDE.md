# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

VolatusTennis (formerly NeuroTennis): daily ATP/Challenger match predictions from an XGBoost model on surface-specific ELO features. It scrapes upcoming matches, predicts winners, compares yesterday's predictions to real results, and publishes static JSON to a GitHub Pages site (`docs/`, served at volatustennis.me). It can also send Telegram notifications. Code, comments, logs and data column names are mostly in **Portuguese** (e.g. `previsoes`, `Jogador 1`, `Vencedor Previsto`, `Confiança (%)`, `Superfície`). Keep that convention.

## Commands

```bash
pip install -r requirements.txt

# Tests (conftest.py puts src/ on sys.path, so modules are imported as `from db import ...`)
pytest -q
pytest tests/test_compare.py -q
pytest tests/test_db.py::test_name -q

# Daily pipeline, in the order the workflow runs it
python src/compare_predictions_results.py --pred-json-file <predictions_YYYY-MM-DD.json> --results-date YYYY-MM-DD
python src/engine.py                 # scrape tomorrow's matches + predict -> previsoes/previsoes_tenis_*.csv, Telegram
python src/generate_predictions.py   # latest previsoes CSV -> docs/predicts/predictions.json
python src/generate_analytics.py     # latest comparacao_previsoes_*.csv -> docs/analytics/*.json (incremental)

# Training (loads from --history-start-year 2012; 2012-2013 only warm up the state, training rows start at --start-year 2014)
python src/train_model.py                       # the only training entrypoint: canonical + versioned pkl, models/manifest.json, logs/training_*.json
python src/train_model.py --start-year 2022 --trials 5 --model-dir <tmp>   # quick smoke run that doesn't touch models/
python src/model_elo_xgboost.py                 # load-only: prints a summary of the production model

# DB maintenance
python src/build_tml_db.py --dry-run   # TennisMyLife → datasets/tennis_tml.db (2012–today, ATP + Challenger + quali); --offline uses datasets/tml/ cache
python src/check_finished_games.py --dry-run   # what changed on TML; without --dry-run: merge new games into the TML DB, retrain into models/tml/ when ≥ --min-novos (50) new training games
gh release download dados-tml --dir datasets --clobber   # production DB from the release instead of rebuilding
python src/update_from_csv.py --dry-run   # legacy (Sackmann/TennisAbstract path, no longer used)
python src/daily_update.py           # legacy
python src/recompute_elo.py --source-db datasets/tennis_data_2026.db --output-db datasets/tennis_data_2026_v2.db   # recompute ELO on a copy with match_policy

# Player-style clustering (separate subsystem)
python main.py --db-path datasets/tennis_data.db --output-dir outputs
streamlit run streamlit_app.py
python scripts/export_clustering_json.py   # -> docs/analytics/clustering_*.json
```

Run scripts from the repo root. Many paths (`docs/`, `datasets/`, `previsoes/`, `notebooks/name_lookup.csv`) are relative to the current working directory.

## Architecture

**Data store**: SQLite at `DB_PATH` (default `datasets/tennis_data.db`; the local `.env` points at `datasets/tennis_tml.db`). Production uses the TennisMyLife DB, promoted on 2026-12-19; the old Sackmann `tennis_data_2026_v4.db` is only a local fallback copy.

`src/build_tml_db.py` builds `datasets/tennis_tml.db` from scratch from [TennisMyLife](https://stats.tennismylife.org/) (non-commercial licence; credited in README and site):
- `src/tml_data.py` downloads `<y>.csv`, `<y>_challenger.csv`, `atp_quali/<y>_atp_quali.csv` and the two `ongoing` files (only those whose mtime in `/api/data-files` changed; cache + `manifest.json` in `datasets/tml/`), maps `250`/`500` → `A`, challengers → `C`/`CHALLENGER`, quali → main level with type `CHALLENGER`, and dedupes by (tourney_id, round, winner_tml_id, loser_tml_id).
- Players are identified by the ATP id (`matches.winner_tml_id`/`loser_tml_id`, `players.tml_id`); the name is the latest TML name for that id, and an older id with a clashing name becomes "Nome (ID)", because the model keys players by name.
- The whole DB is rewritten to `<db>.tmp` and ELO is computed with `recompute_elo.recalcular_elo(conn)` (same policy as below) before replacing the file. Table `tml_ficheiros` keeps the TML mtime of each file used.
- `src/check_finished_games.py` (run by `update_tml.yml`, see CI) compares `/api/data-files` mtimes with `tml_ficheiros` (one request when nothing changed), rebuilds the DB when something did (so late games still get the right ELO order), prints the new games per tournament, and runs `train_model.py --db <tml db> --model-dir models/tml` when there is no model there yet or at least `--min-novos` (50) new training games since the last run (`models/tml/treino_tml.json`). `models/tml/` is gitignored. Exposes `bd_atualizada`/`treinou` via `GITHUB_OUTPUT` and writes a step summary. In-progress tournaments (`ongoing` files) carry the tournament start date.
- `src/player_names.py`: `chave_nome` (accents, case, punctuation, spaces and word order ignored) and `ResolvedorNomes`. `TennisPredicaoAnalyzer` resolves BetExplorer names to model names before `predict_match`; the comparator and `check_new_matches` compare names with `chave_nome`.

The old Sackmann path (`update_from_csv.py`, `daily_update.py`, `tennis_scraper_2025.py`, `rebuild_atp_db.py`, `atp_data_migration.py`) is legacy and no longer feeds production; `tennis_scraper_2026.py` and its links file were removed. `src/db.py` is the access layer: `load_matches_for_training`, `load_todays_matches`, `save_predictions`. It renames DB columns to what the model expects (`winner_surface_elo`, `loser_surface_elo`, ...). Historical source data is Jeff Sackmann's `tennis_atp` (`data/tennis_atp`). `src/rebuild_atp_db.py`, `atp_data_migration.py` and `migrate_csv_to_sqlite_FULL.py` build the DB.

**ELO**: `src/elo_calculator.py`. The current scheme is `update_elo_dynamic`: K = 250/(n+5)^0.4 per player (n = previous matches), a level multiplier (G 1.1, C/qualifying 0.85) and no calendar-year decay. The old `update_elo`/`REFERENCE_YEAR` functions remain only for legacy scripts. Matches are ordered by date → tourney_id → round (`match_policy.ROUND_ORDER`) → match_num, because the Sackmann `match_num`/`match_id` do not follow rounds. `daily_update.py` and `recompute_elo.py` use the same scheme. Special matches follow `src/match_policy.py` everywhere (ELO rebuild, `daily_update`, training):
- W/O and the Laver Cup (exhibition) are out of ELO and training.
- RET/DEF/abandoned matches update ELO with K×0.5 and count in history, but are not training examples.
- Davis Cup, Olympics, United/ATP Cup and qualifying count normally.

`recompute_elo.py` reapplies this to a copy of an existing DB. It keeps the scraped Jun–Oct 2026 rows that aren't in the Sackmann CSVs, which is why `atp_data_migration.py` (CSV rebuild) is not used for that.

**Model**: `TennisPredictor` in `src/model_elo_xgboost.py` is the central class.
- `load_data()` reads the DB.
- `preprocess_data()` makes one chronological pass with `features.FeatureBuilder`. For each match it computes features from the state *before* the match, then updates the state. The state holds:
  - global and surface ELO, computed in-model (the DB ELO columns are not used for training);
  - form, H2H, EWMA serve/return stats (opponent-adjusted);
  - ELO momentum and fatigue.
- Each match gives one training row with a random perspective, plus the mirrored row kept in `swap_features`.
- `train_model()` uses XGBoost + Optuna with `TimeSeriesSplit`, or `fixed_params`. It evaluates with symmetric predictions, mean of p(A,B) and 1−p(B,A), on the most recent 15%. It then refits on 100%. `exclude_features` (CLI `--exclude-groups`, groups in `features.FEATURE_GROUPS`) supports ablation.
- `predict_match(p1, p2, surface, date, tourney_level)` is symmetric too. `best_of` defaults to 5 for level G.
Probabilities are calibrated (Platt or isotonic, chosen on a temporal calibration block in `src/evaluation.py`, stored as `calibrator` in the data pkl and applied in `predict_match`). Each training run reports baselines (ELO-only, rank points, higher-ranked) and ATP-only metrics on the same holdout. Bet sizing in `engine.calcular_stake_kelly` is fractional Kelly (`KELLY_FRACTION`, `MIN_EDGE`, `MAX_STAKE` env, defaults 0.25 / 0.02 / 0.05). Training and prediction share `FeatureBuilder.features()` and `_to_model_matrix()` (one-hot of `surface` + `tourney_level`); `tests/test_predict_alignment.py` guards this. The `_data` pkl stores `feature_state` (`state_version` 2); older pkls are rejected and need retraining. Artifacts live in `MODEL_PATH` (default `models/`) as `tennis_surface_elo_{model,data}_xgboost.pkl`. `engine.py` only loads the model and exits with an error if it is missing; training is `src/train_model.py`. In CI the production model comes from the GitHub release `modelo-producao` (downloaded into `MODEL_PATH` before predicting); the committed `models/*.pkl` is only a fallback. **Never run `engine.py` to test changes**: it scrapes and sends Telegram messages. Other `model_elo_*.py` / `train_model3.py` / `first_model.py` files are experiments or variants (WTA, random forest, ensemble), not the production path.

**Scraping & orchestration**: `src/engine.py` is the production entrypoint. It has `NeuroTennis` (BetExplorer scraper for ATP singles, grouped by tournament; the parsing lives in `src/betexplorer.py`), `SuperficieDetector` (infers surface), `TennisPredicaoAnalyzer` (runs predictions, EV/ROI from odds), Telegram helpers, and `salvar_status_site`. When there are no matches it writes `docs/predicts/status.json` with `status: "no_matches"`, and `generate_predictions.py` then publishes an empty list. `scraper_results.py` scrapes finished results from the same site.

`src/betexplorer.py` reads BetExplorer (TennisExplorer closes on 16/12/2026):
- Pages: `/tennis/next/` (matches and odds), `/tennis/results/` (results) and each match page, which gives the full names, e.g. "Auger-Aliassime Felix".
- `converter_nome` turns full names into the old TennisExplorer form, so `name_lookup.csv` keeps working.
- A day page also lists neighbouring days, so rows are filtered by `data-dt` (server time, CET).
- Live scores are filled in by JS, so a match counts as `iniciado` once its scheduled time has passed.
- Walkovers and cancelled matches are not results; retirements are.

**Evaluation loop**: `compare_predictions_results.py` matches predictions to actual results by normalized player names and writes `previsoes/comparacao_previsoes_YYYY-MM-DD.csv`. Columns: `Matched`, `Correct`, odds, `Superfície`, stake and bet profit. `generate_analytics.py` merges it into the cumulative `docs/analytics/*.json`. `analytics_state.json` records which comparisons were already counted, so it doesn't double-count. It also appends one row per evaluated prediction to `docs/analytics/track_record.json` (via `src/track_record.py`, idempotent per date+players). That file feeds the "Histórico" tab: filters, KPIs, bankroll curve from the suggested stakes, calibration chart and a paginated table. Like the other analytics JSONs, its live copy is persisted on `gh-pages`.

**Frontend**: `docs/index.html` is a single static page (Chart.js) whose styles are in `docs/css/styles.css` and logic in `docs/js/app.js`. It fetches `predicts/*.json`, `analytics/*.json` and `data/*.json` (the last from `src/extract_features_v3.py`, `src/DR_top10.py`). Changing a JSON shape means updating the matching `getJSON(...)` consumer in `app.js`.

The site is an installable PWA (no push notifications; daily alerts go through the Telegram channel, `TELEGRAM_INVITE_URL` in `app.js`).
- `docs/sw.js` caches the shell cache-first and fetches `*.json` network-first, so predictions are never served stale when online.
- **When changing `styles.css` or `app.js`, bump the `?v=` query in `index.html` and in `SHELL` in `sw.js`, and bump `VERSION` in `sw.js`.** The page then shows a "Há uma versão nova" toast.
- Tabs are deep-linkable (`#previsoes`, `#historico`, …), which the manifest shortcuts use.
- Service workers don't run in the app's built-in browser pane: test the PWA with Playwright on the system Chrome (`channel="chrome"`).

Visual identity: dark theme with purple accent (`#a78bfa`); Sakana is the UI font, while player names, the history table and long notes use the system font (`--font-read`) so they stay readable. Colours live in `:root` in `styles.css` and are mirrored in `THEME` at the top of `app.js` (Chart.js defaults and series colours), so change both together. Below 860px the nav tabs become a fixed bottom bar; `.app-header` must not get `backdrop-filter` there, or it becomes the containing block of the fixed bar.

Shared helpers in `app.js`:
- `getJSON(url)` checks `response.ok`.
- `setTabStatus(panelId, 'loading'|'error'|'ok', msg, retry)` drives the per-tab loading/error box.
- `setupTabList(tabs, onSelect)` implements WAI-ARIA tabs for the nav and surface tabs.

Icons, logo and the Open Graph image live in `docs/img/` (generated from `Volatustennis.png`). Also in `docs/`: `favicon.ico`, `site.webmanifest`, `robots.txt`. Chart.js comes from cdnjs with an SRI hash; changing its version means updating `integrity`.

**Clustering**: `clustering/style_clustering/` is a self-contained package (config → data_loader → feature_engineering → preprocessing → clustering (KMeans/HDBSCAN + stability) → visualization), driven by `main.py`, `streamlit_app.py` and `scripts/export_clustering_json.py`.

## CI (`.github/workflows/`)

- `update_tml.yml` runs before the daily pipeline (cron-job.org → `repository_dispatch` type `update-tml-db`, ~21:00 UTC; also `workflow_dispatch` with a `forcar_treino` input). It downloads `tennis_tml.db` from the release `dados-tml` and the model from `modelo-producao` (TML CSVs cached with `actions/cache`), runs `check_finished_games.py --model-dir models/tml`, and re-uploads the DB and/or the model (`--clobber`) when they changed. A retrained model always replaces the previous one. Same `concurrency: site-deploy` group as the site workflows, so the model never changes mid-prediction. Releases are public, like the repo.
- `predictions.yml` is the live pipeline. It runs on `repository_dispatch` type `run-daily-predictions` (triggered externally, not by cron), on Python 3.10. Cumulative state is **not** stored in `main`: the job checks out the `gh-pages` branch, restores `analytics/*.json` and `predicts/history/` from it, runs compare → engine → generate_predictions → generate_analytics, snapshots `docs/predicts/history/predictions_<date>.json` with `src/snapshot_previsoes.py` (input for the next day's compare; `<date>` is the predicted day from `status.json`, and an empty list never overwrites a snapshot that has predictions), and deploys `./docs` to `gh-pages`. Before the engine it downloads the model from the `modelo-producao` release (warning + committed `models/` fallback if missing); `check_new_matches.yml` does the same. Locally committed `docs/analytics` / `docs/predicts` files are not the source of truth.
- `check_new_matches.yml` runs ~6h after the main one (cron-job.org → `repository_dispatch` type `check-new-matches`, ~04:50 UTC; also `workflow_dispatch`). `src/check_new_matches.py --site-dir <gh-pages checkout>` scrapes the date in the published `predicts/status.json`, keeps matches with odds that haven't started (`Jogo.iniciado`, from filled `result`/`score` cells) and aren't in `predictions.json` (player pair, any order), predicts only those, appends them to `predictions.json` and `predicts/history/predictions_<date>.json`, and sends a Telegram message with just the new games. It commits only `predicts/` to `gh-pages`. Use `--dry-run` locally (no writes, no Telegram). Both workflows share `concurrency: site-deploy`.
- `predictions_latest.yml` is disabled (`on: {}`). It is a planned DB-based pipeline: pytest → `daily_update.py` → `train_model.py` → `predict_today.py` → `generate_predictions.py`, with `PYTHONPATH=src`. It references `src/bot_telegram_git.py`, which does not exist.

Env vars/secrets used: `TOKEN_BOT`, `CHAT_ID`, `MODEL_PATH`, `PREVISOES_PATH`, `NAME_LOOKUP`, `PREDICTIONS_JSON_URL`, `DB_PATH`. Locally they come from `.env` via python-dotenv.

## Gotchas

- `.gitignore` ignores `notebooks/*`, `/data/`, `/datasets/`, `*.db`, `models/tml/` and all `models/*.pkl` except the two canonical ones, yet some notebooks are already tracked. DBs stay out of git (the TML DB lives in the `dados-tml` release).
- Imports are inconsistent: some modules use `from db import ...` (needs `src/` on the path), and others fall back to `from src.db import ...`. Running `python src/<script>.py` from the root works; importing across modules from elsewhere may need `PYTHONPATH=src`.
- Several scripts (`generate_predictions.py`, `generate_analytics.py`, `extract_features_v3.py`) run their logic at module top level instead of inside `main()`, so importing them has side effects.
