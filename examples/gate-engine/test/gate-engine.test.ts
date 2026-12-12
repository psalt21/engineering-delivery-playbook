import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  evaluateTransition,
  shouldDispatchWebhook,
  type Actor,
  type EvidenceItem,
  type EvidenceKind,
  type Lane,
  type TicketSnapshot,
  type WebhookEvent,
} from "../src/gate-engine.js";

const human: Actor = { type: "human", id: "user_reviewer" };
const agent: Actor = { type: "agent", id: "agent_builder" };
const BOT_ID = "agent_builder";

function evidence(...kinds: EvidenceKind[]): EvidenceItem[] {
  return kinds.map((kind) => ({ kind, recordedBy: agent }));
}

function ticket(lane: Lane, ...kinds: EvidenceKind[]): TicketSnapshot {
  return { id: "TICKET-000", lane, evidence: evidence(...kinds) };
}

function statusChanged(
  eventId: string,
  to: Lane,
  actor: Actor = human,
): WebhookEvent {
  return {
    event_id: eventId,
    event_type: "STATUS_CHANGED",
    actor,
    ticket: { id: "TICKET-000", to_lane: to },
  };
}

describe("evaluateTransition", () => {
  it("allows the happy path from Backlog to Done when every gate is satisfied", () => {
    const steps: Array<[TicketSnapshot, Lane, Actor]> = [
      [ticket("Backlog", "spec_approved"), "In Progress", human],
      [ticket("In Progress", "local_prove_it", "ci_passed"), "Ready for Review", agent],
      [ticket("Ready for Review", "human_prove_it_approved"), "Ready for Code Review", human],
      [
        ticket("Ready for Code Review", "code_review_approved", "security_review_passed"),
        "Ready to Deploy",
        agent,
      ],
      [ticket("Ready to Deploy", "prod_health_verified"), "Done", human],
    ];

    for (const [snapshot, target, actor] of steps) {
      const result = evaluateTransition(snapshot, target, actor);
      assert.deepEqual(result, {
        ok: true,
        ticketId: "TICKET-000",
        from: snapshot.lane,
        to: target,
      });
    }
  });

  it("rejects Ready for Review without a Local Test Prove-It (PRECONDITION_FAILED)", () => {
    const result = evaluateTransition(ticket("In Progress", "ci_passed"), "Ready for Review", agent);

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "PRECONDITION_FAILED");
    assert.deepEqual(result.missing, ["local_prove_it"]);
    assert.match(result.message, /local_prove_it/);
  });

  it("lists every missing requirement, not just the first", () => {
    const result = evaluateTransition(ticket("In Progress"), "Ready for Review", agent);

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "PRECONDITION_FAILED");
    assert.deepEqual(result.missing, ["local_prove_it", "ci_passed"]);
  });

  it("rejects an agent trying to bypass human Prove-It approval (UNAUTHORIZED_ACTOR)", () => {
    const snapshot = ticket("Ready for Review", "human_prove_it_approved");
    const result = evaluateTransition(snapshot, "Ready for Code Review", agent);

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "UNAUTHORIZED_ACTOR");
    assert.deepEqual(result.missing, []);
  });

  it("rejects CI trying to approve the human gate as well", () => {
    const ci: Actor = { type: "ci", id: "ci_pipeline" };
    const result = evaluateTransition(
      ticket("Ready for Review", "human_prove_it_approved"),
      "Ready for Code Review",
      ci,
    );

    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "UNAUTHORIZED_ACTOR");
  });

  it("rejects a human approval when the approval evidence was never recorded", () => {
    const result = evaluateTransition(ticket("Ready for Review"), "Ready for Code Review", human);

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "PRECONDITION_FAILED");
    assert.deepEqual(result.missing, ["human_prove_it_approved"]);
  });

  it("rejects Ready to Deploy until code review and security review pass", () => {
    const result = evaluateTransition(
      ticket("Ready for Code Review", "code_review_approved"),
      "Ready to Deploy",
      human,
    );

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "PRECONDITION_FAILED");
    assert.deepEqual(result.missing, ["security_review_passed"]);
  });

  it("rejects Done until production health is verified, and only by a human", () => {
    const noHealth = evaluateTransition(ticket("Ready to Deploy"), "Done", human);
    assert.equal(noHealth.ok, false);
    if (!noHealth.ok) {
      assert.equal(noHealth.code, "PRECONDITION_FAILED");
      assert.deepEqual(noHealth.missing, ["prod_health_verified"]);
    }

    const byAgent = evaluateTransition(ticket("Ready to Deploy", "prod_health_verified"), "Done", agent);
    assert.equal(byAgent.ok, false);
    if (!byAgent.ok) assert.equal(byAgent.code, "UNAUTHORIZED_ACTOR");
  });

  it("rejects an invalid lane jump (INVALID_TRANSITION)", () => {
    const result = evaluateTransition(
      ticket("In Progress", "local_prove_it", "ci_passed", "code_review_approved"),
      "Ready to Deploy",
      human,
    );

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, "INVALID_TRANSITION");
  });

  it("treats a no-op move to the current lane as invalid", () => {
    const result = evaluateTransition(ticket("In Progress"), "In Progress", human);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "INVALID_TRANSITION");
  });

  it("allows rework to return to In Progress once the spec is still approved", () => {
    const toRework = evaluateTransition(ticket("Ready for Review"), "Rework", human);
    assert.equal(toRework.ok, true);

    const backToWork = evaluateTransition(ticket("Rework", "spec_approved"), "In Progress", agent);
    assert.equal(backToWork.ok, true);
  });

  it("never lets anything leave Done", () => {
    const result = evaluateTransition(ticket("Done"), "Rework", human);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "INVALID_TRANSITION");
  });
});

describe("shouldDispatchWebhook", () => {
  it("dispatches a build run when a human moves a ticket to In Progress", () => {
    const processed = new Set<string>();
    const decision = shouldDispatchWebhook(statusChanged("evt_1", "In Progress"), processed, BOT_ID);

    assert.deepEqual(decision, { dispatch: true, run: "build" });
    assert.equal(processed.has("evt_1"), true);
  });

  it("dispatches a code review run when a human approves the Prove-It", () => {
    const event: WebhookEvent = {
      event_id: "evt_2",
      event_type: "STATUS_CHANGED",
      actor: human,
      ticket: { id: "TICKET-000", from_lane: "Ready for Review", to_lane: "Ready for Code Review" },
    };
    assert.deepEqual(shouldDispatchWebhook(event, new Set(), BOT_ID), {
      dispatch: true,
      run: "code_review",
    });
  });

  it("suppresses a duplicate webhook delivery of the same event_id", () => {
    const processed = new Set<string>();
    const event = statusChanged("evt_retry", "In Progress");

    assert.equal(shouldDispatchWebhook(event, processed, BOT_ID).dispatch, true);
    assert.deepEqual(shouldDispatchWebhook(event, processed, BOT_ID), {
      dispatch: false,
      reason: "DUPLICATE_EVENT",
    });
    assert.equal(processed.size, 1);
  });

  it("suppresses a retry even when the first delivery was ignored", () => {
    const processed = new Set<string>();
    const event = statusChanged("evt_ignored", "In Progress", agent);

    assert.deepEqual(shouldDispatchWebhook(event, processed, BOT_ID), {
      dispatch: false,
      reason: "SELF_TRIGGERED",
    });
    assert.deepEqual(shouldDispatchWebhook(event, processed, BOT_ID), {
      dispatch: false,
      reason: "DUPLICATE_EVENT",
    });
  });

  it("ignores events emitted by the automation's own actor (loop prevention)", () => {
    const decision = shouldDispatchWebhook(
      statusChanged("evt_self", "Rework", agent),
      new Set(),
      BOT_ID,
    );
    assert.deepEqual(decision, { dispatch: false, reason: "SELF_TRIGGERED" });
  });

  it("ignores arrivals in non-triggering lanes", () => {
    const decision = shouldDispatchWebhook(
      statusChanged("evt_review", "Ready for Review"),
      new Set(),
      BOT_ID,
    );
    assert.deepEqual(decision, { dispatch: false, reason: "NON_TRIGGERING_LANE" });
  });

  it("ignores event types that do not start a run", () => {
    // Attached by a different agent, so it is not self-triggered, but it still
    // must not start a run.
    const event: WebhookEvent = {
      event_id: "evt_prove_it",
      event_type: "PROVE_IT_ATTACHED",
      actor: { type: "agent", id: "agent_qa" },
      ticket: { id: "TICKET-000" },
    };
    assert.deepEqual(shouldDispatchWebhook(event, new Set(), BOT_ID), {
      dispatch: false,
      reason: "UNSUPPORTED_EVENT",
    });
  });
});
