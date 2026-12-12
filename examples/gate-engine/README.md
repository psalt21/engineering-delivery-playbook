# Gate Engine Reference Implementation

## [Launch the Live Ticket Simulator →](https://psalt21.github.io/engineering-delivery-playbook/)

Move a sample ticket (`TKT-142 · Add role-based CSV export`) from Backlog to Done and try to break the gates. Nothing to install or run: the page executes the same `src/gate-engine.ts` shown here, compiled to JavaScript.

[![CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml) **[Live CI test results](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml)** · [Source: `src/gate-engine.ts`](src/gate-engine.ts)

---

A small, sanitized TypeScript implementation of the lane rules described in the [playbook](../../README.md) and the [tracker webhook contract](../../templates/tracker-webhook-contract.md). It is illustrative code written for this repository, not extracted from any production system.

## What you can try in the simulator

- **Walk the ticket through six lanes** (Backlog, In Progress, Ready for Review, Ready for Code Review, Ready to Deploy, Done, plus Rework). Attach evidence and request moves as a Human, an AI Agent, or CI; each move runs through `evaluateTransition(ticket, targetLane, actor)`, which checks, in order, whether the edge is allowed (`400 INVALID_TRANSITION`), whether the actor may cross it (`403 UNAUTHORIZED_ACTOR`; only a human can move a ticket into Ready for Code Review or Done), and whether the required evidence is recorded (`422 PRECONDITION_FAILED`, listing everything missing).
- **Watch an AI Agent try to cheat.** One click makes the agent skip Prove-It, or approve its own gate even with every artifact attached, and the API refuses both.
- **See webhooks decided live.** Every allowed move emits a `STATUS_CHANGED` event through `shouldDispatchWebhook(event, processedEventIds, botActorId)`: it claims the `event_id` first so duplicate deliveries are suppressed, ignores events from the automation's own actor to prevent loops, and starts a run only when a ticket arrives in a triggering lane. "Replay duplicate webhook" re-delivers the last event so you can watch it get suppressed.
- **Audit trail and raw JSON.** A color-coded feed records who did what and what the API decided; the exact typed object the engine returned is one click away.

## How the simulator is built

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
npm run build:site   # writes the simulator to _site/
```

`npm test` compiles with `tsc` and runs the suite with Node's built-in `node:test` runner. The only development dependencies are `typescript` and `@types/node`.

</details>
