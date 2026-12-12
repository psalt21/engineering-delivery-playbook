# Gate Engine Reference Implementation

## [Launch the Live Gate Engine Playground →](https://psalt21.github.io/engineering-delivery-playbook/)

Click through the lane rules and webhook handler in your browser. Nothing to install or run: the page executes the same `src/gate-engine.ts` shown here, compiled to JavaScript.

[![CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml) **[Live CI test results](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml)** · [Source: `src/gate-engine.ts`](src/gate-engine.ts)

---

A small, sanitized TypeScript implementation of the lane rules described in the [playbook](../../README.md) and the [tracker webhook contract](../../templates/tracker-webhook-contract.md). It is illustrative code written for this repository, not extracted from any production system.

## What you can try in the playground

- **Lane Gate Evaluator** (`evaluateTransition(ticket, targetLane, actor)`): a typed lane state machine that checks, in order, whether the edge is allowed (`INVALID_TRANSITION`), whether the actor may cross it (`UNAUTHORIZED_ACTOR`; only a human can move a ticket into Ready for Code Review or Done), and whether the required evidence is recorded (`PRECONDITION_FAILED`, listing every missing requirement). One-click presets show an agent skipping Prove-It, an agent trying a human approval, and the happy paths.
- **Webhook Idempotency & Loop Guard** (`shouldDispatchWebhook(event, processedEventIds, botActorId)`): claims the `event_id` before anything else so duplicate deliveries are suppressed, ignores events emitted by the automation's own actor to prevent loops, and only starts a run when a ticket arrives in a triggering lane. Fire duplicate and self-triggered events and watch the decision log.

## How the playground is built

- `src/gate-engine.ts` is the single source of truth. It has no runtime dependencies, so `tsc` compiles it straight to a browser ES module (`_site/gate-engine.js`). No bundler.
- `site/` holds the hand-written page (`index.html`, `app.js`, `styles.css`). The page asks the engine for every rule; it does not re-implement any of them.
- [`.github/workflows/pages.yml`](../../.github/workflows/pages.yml) typechecks, runs the tests, builds the site, and deploys it to GitHub Pages on every push to `main`.

<details>
<summary>Optional: run tests locally</summary>

Requires Node.js 22 or newer.

```bash
cd examples/gate-engine
npm ci
npm run typecheck
npm test
npm run build:site   # writes the playground to _site/
```

`npm test` compiles with `tsc` and runs the suite with Node's built-in `node:test` runner. The only development dependencies are `typescript` and `@types/node`.

</details>
