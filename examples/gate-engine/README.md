# Gate Engine Reference Implementation

[![CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml) **[Live CI test results](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml)** · [Source: `src/gate-engine.ts`](src/gate-engine.ts)

---

A small, sanitized TypeScript implementation of the lane rules described in the [playbook](../../README.md) and the [tracker webhook contract](../../templates/tracker-webhook-contract.md). It is illustrative code written for this repository, not extracted from any production system.

## How the browser build works

- `src/gate-engine.ts` is the single source of truth for every rule. It has no runtime dependencies, so `tsc` compiles it straight to a browser ES module. No bundler.
- `src/simulator.ts` is a small stateful layer (the ticket, who attached which evidence, webhook event IDs, counters). It calls the engine for every decision and has its own unit tests.
- `site/` holds the hand-written page (`index.html`, `app.js`, `styles.css`), which only renders what the simulator returns.
- [`.github/workflows/pages.yml`](../../.github/workflows/pages.yml) typechecks, runs the tests, builds the site, and deploys it to GitHub Pages on every push to `main`.

<details>
<summary>Optional: run tests locally</summary>

Requires Node.js 22 or newer.

```bash
cd examples/gate-engine
npm ci
npm run typecheck
npm test
npm run build:site   # writes the walkthrough to _site/
```

`npm test` compiles with `tsc` and runs the suite with Node's built-in `node:test` runner. The only development dependencies are `typescript` and `@types/node`.

</details>
