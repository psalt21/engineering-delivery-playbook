# Gate Engine Reference Implementation

## [Launch the 30-second guided walkthrough →](https://psalt21.github.io/engineering-delivery-playbook/)

A 3-step guided story follows a sample ticket (`TKT-142 · Fix billing CSV export`) through a realistic Friday-afternoon pull request: an AI agent tries to skip proof, then tries to approve its own work, and the API stops both before a human ships it. One primary action at a time, with the full sandbox and raw JSON behind an optional toggle. Nothing to install or run: the page executes the same `src/gate-engine.ts` shown here, compiled to JavaScript.

[![CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml) **[Live CI test results](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml)** · [Source: `src/gate-engine.ts`](src/gate-engine.ts)

---

A small, sanitized TypeScript implementation of the lane rules described in the [playbook](../../README.md) and the [tracker webhook contract](../../templates/tracker-webhook-contract.md). It is illustrative code written for this repository, not extracted from any production system.

## What you can try in the walkthrough

- **Step 1, the AI shortcut.** The agent tries to move the ticket to Ready for Review without CI or a Local Prove-It recording. `evaluateTransition` rejects it with `422 PRECONDITION_FAILED`. Attaching green CI and the 45-second Prove-It video lets the ticket through.
- **Step 2, the self-approval trap.** From Ready for Review, the agent (`agent:builder-bot`) tries to approve its own work and enter Code Review. The API rejects it with `403 UNAUTHORIZED_ACTOR`, because only a human can cross that gate. Stepping in as the human reviewer approves it.
- **Step 3, safe to ship.** Automated code review and security checks attach their evidence and the ticket reaches Ready to Deploy. One final human approval ships it to Done, and the page sums up what the gates prevented.
- **Optional sandbox.** A collapsed panel at the bottom opens the full sandbox: act as a Human, an AI Agent, or CI, click any lane to try moving the ticket there, attach or remove any of the seven artifacts, replay a duplicate webhook to watch `shouldDispatchWebhook` suppress it, and read the live audit feed and the exact typed object the engine returned.

## How the walkthrough is built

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
