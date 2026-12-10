# SIGNAL — Token launch radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/mumuAP/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/mumuAP/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Offline token research desk, upgraded from c4e9195. Local acceptance is documented in UPGRADE.md; fresh transcript packaging and official check belong to the parent workflow.

Run `node main.ts` to generate output, or use `--input <snapshot.json> --output <directory>`. Production defaults remain /input/snapshot.json and /output. Run `node verify.mjs` or `node tests/regression.mjs` for acceptance. `node capture.mjs` renders the output in an independent installed Chrome instance.

The dashboard shares the exact model implementation with main.ts. Huber log market-cap regression estimates a scale curve; recorded-token logistic classification is converted to an explicitly assumed 12-month scenario. It is not a prediction of token issuance. Fixed-seed refits, leave-one-out comparisons, cohort-order comparisons and exploratory residual coverage are disclosed on the model page. The board contains only 193 candidates, including all 40 official watchlist entries, and has no reference sentinels.

Farm results assume capital, gas, allocation and opportunity rates; they are not live quotes or guaranteed rewards. Interface actions are conditional category research workflows. All estimates are this project's own calculations.

MIT license retained. Three original badges retained. Vendor dossier helper and official kit unchanged.

Run `node main.ts` followed by `node tests/chrome.mjs` for the standalone real Chrome integration suite. It uses Node standard-library CDP, an isolated temporary Chrome profile and local output files. Set `CHROME_PATH` if Chrome is installed elsewhere. It checks tabs, accounting, all board rows, details, combined filters, sort order, actual export Blobs, spreadsheet-formula neutralization, HTML escaping and a deliberately corrupted startup check. It neither uploads nor changes browser accounts. Use `node tests/regression.mjs` for the deterministic artifact, statistical, farm and PNG tests.

`HANDOFF.md` is historical: its old desktop paths, sentinel values and earlier model descriptions are not current operating instructions. The current workspace is Documents/make.fun-token-radar/token-radar, with token-radar-01-kit alongside it. Current methodology and acceptance evidence are in `UPGRADE.md`; historical entries remain for provenance.
