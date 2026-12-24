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
python src/generate_elo_site.py --db datasets/tennis_tml.db   # Top 10 and ELO trends -> docs/data/*.json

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
- Pages: `/tennis/next/` (matches and odds) and `/tennis/results/` (results). Full names ("Auger-Aliassime Felix") come from the match address in the list (`nomes_do_endereco`); the match page is requested only when the address is ambiguous (about 8% of matches).
- `converter_nome` turns full names into the old TennisExplorer form, so `name_lookup.csv` keeps working.
- A day page also lists neighbouring days, so rows are filtered by `data-dt` (server time, CET).
- Live scores are filled in by JS, so a match counts as `iniciado` once its scheduled time has passed.
- Walkovers and cancelled matches are not results; retirements are.
- `BetExplorerClient` spaces requests (`PAUSA`) and retries 429/5xx/network errors after `ESPERAS`; when it gives up, later requests fail at once. BetExplorer refuses GitHub runners (429) after 1–5 requests in a row, sometimes on the first one, but answers after a wait: **keep the number of requests minimal**, never one per match.
- **Unreadable is not the same as empty.** `BetExplorerIndisponivel` means the list could not be read; an empty result means there are no matches. `engine.procurar_jogos` turns the first into `status: "unavailable"` ("Não foi possível obter os jogos…" on Telegram and on the site) and only the second into `no_matches`. Both publish an empty list, and `check_new_matches.py` fills it in if a later attempt works.

**Evaluation loop**: `compare_predictions_results.py` matches predictions to actual results by normalized player names and writes `previsoes/comparacao_previsoes_YYYY-MM-DD.csv`. Columns: `Matched`, `Correct`, odds, `Superfície`, stake and bet profit. `generate_analytics.py` merges it into the cumulative `docs/analytics/*.json`. `analytics_state.json` records which comparisons were already counted, so it doesn't double-count. It also appends one row per evaluated prediction to `docs/analytics/track_record.json` (via `src/track_record.py`, idempotent per date+players). That file feeds the "Histórico" tab: filters, KPIs, bankroll curve from the suggested stakes, calibration chart and a paginated table. Like the other analytics JSONs, its live copy is persisted on `gh-pages`.

**Frontend**: `frontend/` is a React 19 + TypeScript + Vite app compiled to static files (see `frontend/README.md`). It fetches `predicts/*.json`, `analytics/*.json` and `data/*.json` at runtime. `docs/` only holds the data, `CNAME`, `robots.txt` and `sitemap.xml`: never put page files there (`tests/test_publicacao_site.py` guards this), because everything in `docs/` is published.

```bash
cd frontend && npm ci
npm run verificar            # lint + types + unit tests
npm run build                # -> frontend/dist (git-ignored)
npm run ver -- 2026-10-20    # serve dist with a frozen day (20 matches; 2026-12-16 has 1, 2026-11-24 none)
npx playwright test          # end-to-end on the system Chrome; needs a build first
```

- `src/regras/*.ts` holds every calculation and text rule as pure functions. They must match what the previous site showed: `tests/esperado.json` was read from it on frozen real data (`tests/dados/`). Changing a JSON shape means updating `src/dados/tipos.ts`, these rules and the frozen data.
- `src/tokens.ts` is the single source of colours, fonts, sizes and breakpoints, for CSS (injected as `--cor-*`, `--espaco-*`…) and Chart.js. `tokens.test.ts` rejects raw colours and pixel values in CSS modules.
- Visual identity ("Campo dividido"): dark olive/clay palette with orange accent (`#e8985e`), Sofia Sans for text and Sofia Sans Extra Condensed for headings and numbers; Sakana only in the brand name. Below 860px the tabs become a fixed bottom bar.
- Play-style names stay in English, as in the JSON; everything else is in European Portuguese.
- Types target ES2022 (iOS 15/16): no `toSorted`, `Object.groupBy` or `findLastIndex`.
- Chart.js with `parsing: false` needs points sorted by x.
- `useRecurso` refetches JSON older than 10 minutes when the page becomes visible, gets focus or comes back online (not the 6 MB clustering file).

The site is an installable PWA (no push notifications; daily alerts go through the Telegram channel, `src/ligacoes.ts`).
- `vite/sw.ts` writes `/sw.js` from `src/pwa/sw.modelo.js` with the file list and a version derived from the content, so there is nothing to bump by hand. Shell is cache-first, `*.json` network-first.
- Keep the `/sw.js` path and the cache names `volatus-shell-*` / `volatus-data`: installed apps rely on them to clean old versions.
- Tabs are deep-linkable (`#previsoes`, `#estatisticas`, `#historico`, `#clustering`), which the manifest shortcuts use.
- Service workers don't run in the app's built-in browser pane: test the PWA with Playwright on the system Chrome (`tests/pwa.e2e.ts`).

`data/top10_by_surface.json` and `data/elo_trends.json` come from `src/generate_elo_site.py` (TML DB).

**Clustering**: `clustering/style_clustering/` is a self-contained package (config → data_loader → feature_engineering → preprocessing → clustering (KMeans/HDBSCAN + stability) → visualization), driven by `main.py`, `streamlit_app.py` and `scripts/export_clustering_json.py`.

## CI (`.github/workflows/`)

- `update_tml.yml` runs before the daily pipeline (cron-job.org → `repository_dispatch` type `update-tml-db`, ~21:00 UTC; also `workflow_dispatch` with a `forcar_treino` input). It downloads `tennis_tml.db` from the release `dados-tml` and the model from `modelo-producao` (TML CSVs cached with `actions/cache`), runs `check_finished_games.py --model-dir models/tml`, and re-uploads the DB and/or the model (`--clobber`) when they changed. A retrained model always replaces the previous one. Same `concurrency: site-deploy` group as the site workflows, so the model never changes mid-prediction. Releases are public, like the repo.
- `predictions.yml` is the live pipeline. It runs on `repository_dispatch` type `run-daily-predictions` (triggered externally, not by cron), on Python 3.10. Cumulative state is **not** stored in `main`: the job checks out the `gh-pages` branch, restores `analytics/*.json` and `predicts/history/` from it, runs compare → engine → generate_predictions → generate_analytics, snapshots `docs/predicts/history/predictions_<date>.json` with `src/snapshot_previsoes.py` (input for the next day's compare; `<date>` is the predicted day from `status.json`, and an empty list never overwrites a snapshot that has predictions), refreshes the ELO data (`generate_elo_site.py`, from the `dados-tml` release; `--repor` first keeps whichever of the published and committed data is newer), builds `frontend/` into `docs/`, and deploys `./docs` to `gh-pages` with `keep_files: true`. The ELO and site steps are `continue-on-error`: if they fail, a warning is shown, the data is still published and the previous site stays up. If the `gh-pages` checkout fails, `docs/analytics` and `docs/data` are removed before deploying, so the stale committed copies never overwrite the live history. `tests/test_publicacao_site.py` parses the workflows: run it after touching any `.yml`, an invalid file stops the daily predictions. Before the engine it downloads the model from the `modelo-producao` release (warning + committed `models/` fallback if missing); `check_new_matches.yml` does the same. Locally committed `docs/analytics` / `docs/predicts` files are not the source of truth.
- `check_new_matches.yml` runs ~6h after the main one (cron-job.org → `repository_dispatch` type `check-new-matches`, ~04:50 UTC; also `workflow_dispatch`). `src/check_new_matches.py --site-dir <gh-pages checkout>` scrapes the date in the published `predicts/status.json`, keeps matches with odds that haven't started (`Jogo.iniciado`, from filled `result`/`score` cells) and aren't in `predictions.json` (player pair, any order), predicts only those, appends them to `predictions.json` and `predicts/history/predictions_<date>.json`, and sends a Telegram message with just the new games. It commits only `predicts/` to `gh-pages`. Use `--dry-run` locally (no writes, no Telegram). Both workflows share `concurrency: site-deploy`.
- `testes_site.yml` runs the frontend checks, size limit and Playwright tests on pull requests that touch `frontend/`.
- `predictions_latest.yml` is disabled (`on: {}`). It is a planned DB-based pipeline: pytest → `daily_update.py` → `train_model.py` → `predict_today.py` → `generate_predictions.py`, with `PYTHONPATH=src`. It references `src/bot_telegram_git.py`, which does not exist.

Env vars/secrets used: `TOKEN_BOT`, `CHAT_ID`, `MODEL_PATH`, `PREVISOES_PATH`, `NAME_LOOKUP`, `PREDICTIONS_JSON_URL`, `DB_PATH`. Locally they come from `.env` via python-dotenv.

## Gotchas

- `.gitignore` ignores `notebooks/*`, `/data/`, `/datasets/`, `*.db`, `models/tml/` and all `models/*.pkl` except the two canonical ones, but `notebooks/name_lookup.csv` is tracked and used in production (the notebooks themselves were removed from git; any `.ipynb` there is local only). DBs stay out of git (the TML DB lives in the `dados-tml` release).
- Imports are inconsistent: some modules use `from db import ...` (needs `src/` on the path), and others fall back to `from src.db import ...`. Running `python src/<script>.py` from the root works; importing across modules from elsewhere may need `PYTHONPATH=src`.
- Several scripts (`generate_predictions.py`, `generate_analytics.py`) run their logic at module top level instead of inside `main()`, so importing them has side effects.
