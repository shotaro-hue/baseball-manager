# Contributing

Thanks for considering a contribution to NPB Franchise Manager.

The project prioritizes simulation correctness, reproducible behavior, and decisions that remain understandable over many in-game seasons.

For AI-assisted work, read [AGENTS.md](./AGENTS.md) before making changes.

## Good contribution areas

- reproducible simulation bugs
- statistical / sabermetric correctness
- roster, trade, contract, draft, and progression logic
- mobile performance and browser memory usage
- accessibility and decision-oriented UI improvements
- tests, validation tools, documentation, and data-export features

## Before opening a pull request

1. Search existing issues and pull requests to avoid duplicate work.
2. For a bug, describe the smallest reproducible scenario first.
3. For a feature, explain the player decision or maintenance problem it solves.
4. Keep unrelated changes out of the same pull request.

## Local development

```bash
git clone https://github.com/shotaro-hue/baseball-manager.git
cd baseball-manager
npm ci
npm run dev
```

## Validation

The shared policy is [AGENTS.md — 検証](./AGENTS.md#検証--変更影響に応じた3段階運用):
run focused local checks, use the exact PR commit's required CI for the full gate,
and add coverage according to risk. Select relevant local commands from examples
like these; running every example in sequence is not required:

```bash
npx vitest run src/engine/__tests__/simulation.test.js
npm run test:e2e -- save-generations.spec.js --workers=1 --retries=0
```

Docs-only changes need local diff, consistency, and reference checks; required
CI still runs unchanged. For boundary scenarios and historical measurements,
consult the relevant section of [TEST_STRATEGY.md](./docs/TEST_STRATEGY.md).

## Pull request description

Please include:

- **Problem** — what is wrong or missing?
- **Change** — what does this PR do?
- **Why** — why is this approach appropriate?
- **Validation** — exact commands / scenarios tested
- **Risk** — what could regress?

## Project principles

Use [ROADMAP.md](./ROADMAP.md) for current priorities, scope, and acceptance gates.

Large features that add complexity without improving player decisions may be declined or deferred.

## Data and third-party material

Do not submit proprietary datasets, copyrighted assets, credentials, or data that you are not allowed to redistribute.

See [THIRD_PARTY.md](./THIRD_PARTY.md) for the repository's policy on external data, names, and trademarks.
