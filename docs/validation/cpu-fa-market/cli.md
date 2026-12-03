# CPU market CLI evidence

The existing played-season path now continues after `cpu-contracts-and-market`
through `market-turn-1` … `market-turn-37`. Each stage calls the ordinary
`advanceOffseasonTurn(world, offseasonTurnRequest(world))` API. It does not
create an alternative market simulator or join accepted players early.

```sh
node scripts/validate-annual-played.mjs --out /tmp/gm01-direct --seed 20261129
node scripts/validate-annual-played.mjs --out /tmp/gm01-resumed --seed 20261129 --stop-after market-turn-1
node scripts/validate-annual-played.mjs --out /tmp/gm01-resumed --seed 20261129 --resume /tmp/gm01-resumed/20261129.checkpoint.json
python3 scripts/annual-played/compare-market-runs.py --direct /tmp/gm01-direct/20261129.json --resumed /tmp/gm01-resumed/20261129.json --resume-from market-turn-1 --output /tmp/gm01-resume-evidence.json
python3 scripts/annual-played/summarize-market.py --input /tmp/gm01-direct --seeds 20261129 --output /tmp/gm01-market-summary.json
```

The comparison checks all 56 recorded boundaries: continuation fingerprints,
full career-generation hashes, cold round trips, unchanged rejected stale turn
requests, identical official stage observations, and the complete final report.
The stage comparison excludes exactly `marketEvaluation`, team `needs`, and team
`reinforcement`: these are transient producer input diagnostics added while the
initial smoke was running. All stage offers/contracts, budgets, current/future
rosters, and other domain observations remain compared. Original histories are
retained. The resume import must also
match the stopped boundary's strict hash, continuation hash, and career hash.
Checkpoint imports verify both recorded world fingerprints **before** publishing
a new save. Edited domain data cannot replace the evidence that would expose it.

Market captures contain cumulative formal offers and each terminal/pending
outcome, cross-club competed player IDs, canonical accepted contracts and terms,
offered/accepted salary distributions, all-year spending rows, current and next
roster summaries, and pending compensation. The producer's transient evaluation
report supplies candidate counts, constraints, needs, and planned terms without
re-running the producer for reporting. `marketEvaluation.source` distinguishes
that report from independent read-only evaluations at market formation/turn37
and turns with no evaluation. Unevaluated team needs are `null`, not a measured
zero. Capture time is recorded separately from command time.

The final supply report retains CPU contract outcomes and departure rows even
when the market is empty. A zero-supply result is therefore traceable to the
actual renewal/departure receipts. The new summary helper compares with the
earlier played baseline without overwriting it; the older summary scripts and
published baseline remain intact.

`report.test.js` uses explicitly synthetic inputs to verify aggregation,
including every outcome and empty supply. `cli.test.js` uses a synthetic
checkpoint only to verify subprocess rejection and file preservation. Neither
is actual played-seed evidence. Real seed outputs/checkpoints stay outside Git;
completed run results are reported separately. Continuous year transitions
remain zero; human decisions, compensation settlement, rookies, spring joining,
and next-season games are outside this CLI extension.
