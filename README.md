# SIGNAL — Token launch radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![Rank](https://make.fun/badge/token-radar-01/mumuAP/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![Reward](https://make.fun/badge/token-radar-01/mumuAP/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Offline protocol research desk built for Node 22.18+, using only standard libraries. The 758 sealed records comprise 193 candidates and 565 references. All 40 watchlist records qualify; their actual ranks span 1–63, with 29 in the top 40. No watchlist boost is applied. Search, category filters, candidate/reference separation, sorting and protocol details work offline.

## Run

```powershell
node main.ts --input ..\token-radar-01-kit\input\snapshot.json --output out-a
node verify.mjs
```

Open `out-a/dashboard/index.html`. Default production paths are `/input/snapshot.json` and `/output`; `MAKEFUN_OUTPUT_DIR` overrides output. The sealed input is never committed.

## Model

Eligibility precedes valuation. A nonempty symbol, gecko_id or mcap_usd (including numeric zero) excludes a record, as do CEX, Bridge, Canonical Bridge and Cross Chain Bridge. WBTC is explicitly an asset reference. Outside the official watchlist, liquid staking/restaking, Restaked BTC, Stablecoin Wrapper and Staking Pool categories, whole-word wrapped/staked/staking names, exchange-prefixed names and versioned products are screened out. The official watchlist resolves ambiguous protocol-versus-asset classifications: Saturn, Reti Pooling and b14g remain candidates. It cannot override token fields, CEX or bridge exclusions. The snapshot omits parentProtocol, so expanded candidates remain a research screen rather than a claim of verified independence.

Non-candidates retain `implied_value_usd: 1` solely as a positive sorting placeholder and sort behind this snapshot's candidates. **1 is not a dollar valuation.** Reference scenario bounds are null. The positive-market-cap peer calibration pool is unchanged, including reference records. Eligible values retain the original formula below.

Implied circulating market-cap proxy = TVL × peer median market-cap/TVL × bounded growth adjustment × tracking-maturity adjustment. Category groups require five usable peers; otherwise the global median applies. Ratios are clipped to 0.05–3. Growth is capped at ±50% and scaled by 1/200. Tracking maturity ranges from 0.8 to 1 over two years. Missing growth is neutral; missing age uses 0.85. A 0.5–1.8 scenario range is illustrative, not a confidence interval.

This is not FDV, a launch probability or an airdrop estimate. No token recorded does not prove no token exists. Research plans are conditional category workflows with explicit time and fee budgets; current interfaces, eligibility and safety require independent verification. Tracking age does not establish time without a token.

Screenshots are actual headless Chrome renders at 1440×1000. Vendor dossier helper is supplied by the official kit. No framework or runtime dependencies.

See HANDOFF.md for validation, local source commit and remaining human-only actions.

## Implementation and exact field semantics

`src/score.ts` validates the sealed input and exposes independently testable peer, growth, tracking-age and maturity functions. The median uses the **upper middle** observation for an even sample, preserving the original ranking. Peer ratios are clipped before taking that median. An empty global peer set uses 0.4. The multiplication order is preserved before rounding to whole dollars.

Rows retain all ten original snapshot fields, then add `rank`, `implied_value_usd`, `watch`, `recorded`, `candidate`, `reason`, `days`, `base`, `growth`, `maturity`, `peer_count`, `low`, `high`, and exactly four `farm_steps`. `peer_count` counts usable category peers even when the global fallback is selected. `recorded` means symbol, gecko_id or market cap is nonempty, including zero cap; it does not independently confirm trading. `low` and `high` are rounded candidate scenarios and null for references.

With the sibling official kit available, `node main.ts` writes `output/`. Mounted `/input/snapshot.json` retains the official `/output` default. Explicit `--input`, `--output`, and `MAKEFUN_OUTPUT_DIR` still work. Generated directories and sealed snapshots are excluded from Git.

The test suite checks eligible values against the original `out-baseline/board.json` formula results, references against the sentinel 1, every output file against `out-b`, canonical dossier bytes and vendor provenance. It exercises missing-data, clipping, duplicate-input, hard eligibility overrides and invalid-number boundaries. It does not claim live protocol eligibility or official scoring.

`node verify.mjs` also runs `tests/regression.mjs`: table-driven scoring boundaries, an independent valuation oracle over every snapshot row, and the actual dashboard script inside a Node VM with a minimal DOM. The DOM harness dispatches installed search, category, mode, sorting, click and keyboard handlers, checks the detail and model dialogs, and verifies HTML escaping of malicious record text. It is a logic test, not a substitute for browser layout inspection.

Integration regressions launch separate Node processes in two fresh output directories under ignored `preview/`, compare complete file sets and SHA256 hashes, rebuild the dossier, then run a modified snapshot in a third directory. Source-tree hashes and original snapshot bytes must remain unchanged. Artifacts are retained for inspection; no user files are removed.
