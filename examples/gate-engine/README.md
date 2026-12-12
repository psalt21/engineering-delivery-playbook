# Gate Engine Reference Implementation

A small, sanitized TypeScript implementation of the lane rules described in the [playbook](../../README.md) and the [tracker webhook contract](../../templates/tracker-webhook-contract.md). It is illustrative code written for this repository, not extracted from any production system.

## What it shows

- **`evaluateTransition(ticket, targetLane, actor)`**: a typed lane state machine that checks, in order, whether the edge is allowed (`INVALID_TRANSITION`), whether the actor may cross it (`UNAUTHORIZED_ACTOR`; only a human can move a ticket into Ready for Code Review or Done), and whether the required evidence is recorded (`PRECONDITION_FAILED`, listing every missing requirement).
- **`shouldDispatchWebhook(event, processedEventIds, botActorId)`**: claims the `event_id` before anything else so duplicate deliveries are suppressed, ignores events emitted by the automation's own actor to prevent loops, and only starts a run when a ticket arrives in a triggering lane.

## Run it

Requires Node.js 22 or newer.

```bash
cd examples/gate-engine
npm ci
npm run typecheck
npm test
```

`npm test` compiles with `tsc` and runs the suite with Node's built-in `node:test` runner. The only development dependencies are `typescript` and `@types/node`.
