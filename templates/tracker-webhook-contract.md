# Tracker Webhook Contract (Conceptual Example)

A generic sketch of how a custom API-first delivery tracker can drive AI agent automation. Names, IDs, and payloads below are illustrative. No real systems, identifiers, or URLs are used.

## Principles

- **Events say what changed; the API says what is true.** Automation re-reads ticket state through the REST API before acting.
- **Handlers are idempotent.** Each event carries a unique ID, and a handler records the IDs it has processed.
- **Actors are attributed.** Every transition records whether a human or an automation made it.
- **The tracker owns the gates.** Agents request transitions. The tracker decides whether preconditions are met.

## Event types

| Event | Emitted when | Typical automation response |
| --- | --- | --- |
| `STATUS_CHANGED` | A ticket moves between lanes | Start the work appropriate to the new lane, or do nothing |
| `PROVE_IT_ATTACHED` | A verification video (and optional captions) is attached | Notify the human approver; do not approve on their behalf |
| `PR_LINKED` | A pull request is linked to a ticket | Check CI status and readiness for the next gate |

## Example payload: `STATUS_CHANGED`

```json
{
  "event_id": "evt_000000000000",
  "event_type": "STATUS_CHANGED",
  "occurred_at": "2026-01-01T00:00:00Z",
  "ticket": {
    "id": "TICKET-000",
    "title": "Example feature",
    "from_lane": "In Progress",
    "to_lane": "Ready for Review"
  },
  "actor": {
    "type": "human",
    "id": "user_example"
  },
  "links": {
    "ticket": "/api/tickets/TICKET-000",
    "pull_request": "/api/tickets/TICKET-000/pull-request",
    "artifacts": "/api/tickets/TICKET-000/artifacts"
  }
}
```

`actor.type` is `human` or `bot`. Automation ignores events caused by its own bot actor unless a rule explicitly says otherwise.

## Handler flow

```text
receive event
  -> verify signature
  -> if event_id already processed: acknowledge and stop
  -> GET ticket from REST API
  -> if current state no longer matches the event: acknowledge and stop
  -> if actor is this automation and the rule is not re-entrant: stop
  -> dispatch the coding, review, or QA run for this lane
  -> post structured comment and attach artifacts through the API
  -> request the next transition (the tracker enforces preconditions)
  -> record event_id as processed
```

## API gate checks

Transition requests are evaluated by the tracker. An agent cannot bypass them.

| Requested lane | Preconditions checked by the API | Rejected when |
| --- | --- | --- |
| In Progress | Ticket has an approved spec | Spec missing or not approved |
| Ready for Review | Local Test Prove-It is attached; CI is green | No Prove-It, or failing checks |
| Ready for Code Review | A human approved the Prove-It | No human approval recorded |
| Ready to Deploy | Code review approved; required checks green | Open review comments or failing checks |
| Deployed | Release approved by a human | No release approval |

### Example rejection

```http
POST /api/tickets/TICKET-000/transitions
Content-Type: application/json

{ "to_lane": "Ready for Review" }
```

```json
{
  "accepted": false,
  "error": "PRECONDITION_FAILED",
  "missing": ["local_test_prove_it"],
  "message": "A Local Test Prove-It must be attached before entering Ready for Review."
}
```

The agent posts the missing requirement as a comment and does not retry the transition until the requirement is met.

## Artifacts

| Artifact | Attached by | Used for |
| --- | --- | --- |
| Prove-It video | Author or QA agent | Human behavior sign-off |
| VTT captions | Author or QA agent | Readable, searchable narration of the recording |
| Structured comment | Any agent | Findings, blockers, and links to evidence |
| PR link, merge SHA, CI status | GitHub integration | Traceability and release readiness |
