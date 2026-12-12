import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  ACTORS,
  PIPELINE,
  Simulation,
  nextLaneOf,
  stageActions,
  type Outcome,
} from "../src/simulator.js";

/** Walk a fresh simulation to Done using only the planner. */
function autoplay(sim: Simulation): Outcome[] {
  const outcomes: Outcome[] = [];
  for (let guard = 0; guard < 40; guard++) {
    const step = sim.nextStep();
    if (step === undefined) break;
    outcomes.push(sim.applyStep(step));
  }
  return outcomes;
}

function reach(sim: Simulation, lane: (typeof PIPELINE)[number]): void {
  for (let guard = 0; guard < 40 && sim.lane !== lane; guard++) {
    const step = sim.nextStep();
    assert.ok(step, "planner ran out of steps before reaching " + lane);
    sim.applyStep(step);
  }
  assert.equal(sim.lane, lane);
}

describe("Simulation: happy path", () => {
  it("walks Backlog to Done with every gate passing", () => {
    const sim = new Simulation();
    const outcomes = autoplay(sim);
    assert.equal(sim.lane, "Done");
    assert.equal(sim.stats.gatesPassed, 5);
    assert.equal(sim.stats.blocked, 0);
    assert.ok(outcomes.every((o) => o.tone !== "blocked"));
    assert.equal(sim.nextStep(), undefined);
  });

  it("reports the final move as shipped", () => {
    const sim = new Simulation();
    const outcomes = autoplay(sim);
    assert.equal(outcomes.at(-1)?.headline, "Shipped to Production");
  });

  it("emits a STATUS_CHANGED event per move and starts the right runs", () => {
    const sim = new Simulation();
    reach(sim, "Ready for Code Review");
    const runs = sim.log.filter((e) => e.kind === "webhook" && e.summary.includes("started a"));
    assert.deepEqual(
      runs.map((e) => e.summary.match(/started a ([a-z-]+) run/)?.[1]),
      ["build", "code-review"],
    );
  });
});

describe("Simulation: blocked attempts", () => {
  it("rejects an agent skipping Prove-It with 422 and names what is missing", () => {
    const sim = new Simulation();
    reach(sim, "In Progress");
    const out = sim.requestMove("Ready for Review", "agent");
    assert.equal(out.tone, "blocked");
    assert.equal(out.code, "PRECONDITION_FAILED");
    assert.equal(out.http, 422);
    assert.deepEqual([...out.missing].sort(), ["ci_passed", "local_prove_it"]);
    assert.equal(sim.lane, "In Progress");
    assert.equal(sim.stats.blocked, 1);
  });

  it("rejects an agent approving its own gate with 403 even when evidence is complete", () => {
    const sim = new Simulation();
    reach(sim, "Ready for Review");
    sim.attachEvidence("human_prove_it_approved");
    const out = sim.requestMove("Ready for Code Review", "agent");
    assert.equal(out.code, "UNAUTHORIZED_ACTOR");
    assert.equal(out.http, 403);
    assert.equal(out.needsHuman, true);
    assert.equal(sim.lane, "Ready for Review");
    assert.equal(sim.requestMove("Ready for Code Review", "human").tone, "ok");
  });

  it("rejects skipping a lane with 400", () => {
    const sim = new Simulation();
    const out = sim.requestMove("Done", "human");
    assert.equal(out.code, "INVALID_TRANSITION");
    assert.equal(out.http, 400);
    assert.equal(sim.lane, "Backlog");
  });

  it("does not move the ticket or emit a webhook when blocked", () => {
    const sim = new Simulation();
    sim.requestMove("In Progress", "human");
    assert.equal(sim.stats.webhooksReceived, 0);
    assert.equal(sim.lastStatusEvent, undefined);
  });
});

describe("Simulation: webhooks", () => {
  it("suppresses a replayed STATUS_CHANGED as a duplicate", () => {
    const sim = new Simulation();
    sim.attachEvidence("spec_approved");
    sim.requestMove("In Progress", "human");
    const first = sim.stats.runsDispatched;
    const replay = sim.replayLastStatusEvent();
    assert.equal(replay.tone, "dedupe");
    assert.equal(sim.stats.runsDispatched, first);
    assert.equal(sim.stats.duplicatesSuppressed, 1);
  });

  it("says so when there is nothing to replay", () => {
    assert.equal(new Simulation().replayLastStatusEvent().tone, "info");
  });

  it("ignores events from the automation's own actor", () => {
    const sim = new Simulation();
    reach(sim, "Ready for Review");
    const out = sim.requestMove("Rework", "agent");
    assert.equal(out.tone, "ok");
    assert.equal(sim.stats.otherSuppressed >= 1, true);
    assert.ok(sim.log.some((e) => e.summary.includes("automation's own actor")));
  });

  it("treats the builder's Prove-It upload as a self-triggered event", () => {
    const sim = new Simulation();
    sim.attachEvidence("local_prove_it");
    assert.equal(sim.stats.webhooksReceived, 1);
    assert.equal(sim.stats.otherSuppressed, 1);
    assert.equal(sim.stats.runsDispatched, 0);
  });
});

describe("Simulation: rework, evidence and reset", () => {
  it("clears approvals on rework but keeps the spec, then lets work restart", () => {
    const sim = new Simulation();
    reach(sim, "Ready for Review");
    sim.requestMove("Rework", "human");
    assert.equal(sim.lane, "Rework");
    assert.deepEqual(sim.evidence.map((e) => e.kind), ["spec_approved"]);
    assert.equal(sim.requestMove("In Progress", "human").tone, "ok");
    assert.equal(sim.stats.gatesPassed, 3);
  });

  it("records who attached each artifact", () => {
    const sim = new Simulation();
    sim.attachEvidence("local_prove_it");
    sim.attachEvidence("ci_passed");
    assert.equal(sim.evidence[0]?.recordedBy.type, "agent");
    assert.equal(sim.evidence[1]?.recordedBy.type, "ci");
  });

  it("attaching twice and removing a missing item are harmless", () => {
    const sim = new Simulation();
    sim.attachEvidence("ci_passed");
    assert.equal(sim.attachEvidence("ci_passed").tone, "info");
    assert.equal(sim.evidence.length, 1);
    assert.equal(sim.removeEvidence("ci_passed").tone, "info");
    assert.equal(sim.removeEvidence("ci_passed").entries.length, 0);
  });

  it("reset returns to a clean Backlog ticket and forgets processed events", () => {
    const sim = new Simulation();
    autoplay(sim);
    sim.reset();
    assert.equal(sim.lane, "Backlog");
    assert.equal(sim.evidence.length, 0);
    assert.equal(sim.log.length, 0);
    assert.equal(sim.stats.webhooksReceived, 0);
    sim.attachEvidence("spec_approved");
    sim.requestMove("In Progress", "human");
    assert.equal(sim.stats.runsDispatched, 1);
  });
});

describe("Stage helpers", () => {
  it("orders the lanes and routes Rework back to In Progress", () => {
    assert.equal(nextLaneOf("Backlog"), "In Progress");
    assert.equal(nextLaneOf("Ready to Deploy"), "Done");
    assert.equal(nextLaneOf("Done"), undefined);
    assert.equal(nextLaneOf("Rework"), "In Progress");
  });

  it("offers a primary move for every stage except Done", () => {
    for (const lane of PIPELINE) {
      const moves = stageActions(lane).filter((a) => a.step.type === "move");
      assert.equal(moves.length > 0, lane !== "Done", lane);
    }
    assert.equal(stageActions("Rework").length, 1);
  });

  it("exposes distinct actors", () => {
    assert.equal(new Set(Object.values(ACTORS).map((a) => a.id)).size, 3);
  });
});
