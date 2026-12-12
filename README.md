# SIGNAL — Token launch radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/mumuAP/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/mumuAP/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Offline token research desk. The active interface loads page.js, app.js, charts.js, style.css and v3.css. Shared modules provide reconciliation, export escaping, fitted scale plots and the top-fifteen bootstrap forest.

Run `node main.ts --input <snapshot.json> --output <directory>`. Production input/output paths and MAKEFUN_OUTPUT_DIR remain supported. Run `node tests/regression.mjs` for deterministic output, board, farm and dossier checks. Run `node capture-v3.mjs` after generating output for real Chrome captures and browser recomputation; restricted environments may require local process permission.

The dashboard shares model.js and odds.js with main.ts. On 518 comparable protocols, v4 ten-fold Brier is 0.155029 and AUC 0.848842 (v3: 0.1490 / 0.8630); forward Brier is 0.193524 and AUC 0.727972. Training-rate baseline Brier is 0.242558 / 0.305285 respectively. These are non-nested cross-sectional diagnostics, not future launch validation. Forward validation excludes missing dates. Missing ages use training category medians (at least five dated observations), otherwise the global training median; no missingness coefficient remains. Hazard, bootstrap and sensitivity use the same fitted exposure. All seven imputed-date counterfactual differences are zero. Kava Mint still exceeds its dated category P75 by 38.76 percentage points; this persists with an explicit imputed date and is not a missingness reward. Four categories have no dated candidate comparator. No probability cap was imposed to improve the audit.

The snapshot produces 196 candidates and covers all 40 watchlist entries. LOO median value error remains 3.920x versus flat 5.092x; forward median remains 2.745x versus flat 5.047x. Nominal 50%/80% coverage is 34.6%/80.8%. Fixed-seed 200 bootstrap refits are reproducible. At assumed $5,000 and 7% allocation, v4 has 3 FARM, 16 THIN and 177 SKIP (v3: 7/16/173). Snapshot metrics are saved in model-v3-results.json. Retained classifier groups: TVL, age, growth, category, version, family; chains and noise are rejected. Expanded gas assumptions, category transaction counts, funding costs and summed manual time explain farm decisions. Detail peers use positive snapshot market caps, category priority and log TVL distance, with their median ratio displayed.

Farm results assume capital, gas, allocation and opportunity rates; they are not live quotes or guaranteed rewards. Interface actions are conditional category research workflows. All estimates are this project's own calculations.

MIT license retained. Three original badges retained. Vendor dossier helper and official kit unchanged.

Run `node main.ts --input <snapshot.json> --output output` followed by `node tests/chrome.mjs` for real Chrome acceptance. The 110-second deadline bounds the test. Assertions cover browser/model agreement, comparison corruption detection, category/chain/watchlist filters, numeric column sorting, changed capital, actual JSON/CSV Blobs, formula escaping, fifteen forest intervals, the fitted detail curve and ten visible cover rows. The test captures four JPEGs. It does not claim exhaustive interaction or startup-corruption coverage.

The linked offline method reference explains fields, populations, validation, bootstrap interpretation and farm assumptions. Old historical handoff documents have been removed. Run `node verify.mjs` for deterministic output, board/farm contracts, source budget, JPEG size and canonical dossier checks.
