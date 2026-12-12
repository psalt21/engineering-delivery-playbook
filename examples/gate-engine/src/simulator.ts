/**
 * Live Ticket Simulator: the stateful layer behind the browser playground.
 *
 * Every rule decision still comes from gate-engine.ts (evaluateTransition and
 * shouldDispatchWebhook). This module only keeps a ticket, records who attached
 * what, emits webhook events, and tallies what happened. It has no DOM code, so
 * it is unit tested like the engine and the page is a thin renderer on top.
 */
import {
  EVIDENCE_KINDS,
  evaluateTransition,
  shouldDispatchWebhook,
  type Actor,
  type DispatchDecision,
  type EvidenceItem,
  type EvidenceKind,
  type Lane,
  type TicketSnapshot,
  type TransitionErrorCode,
  type TransitionResult,
  type WebhookEvent,
} from "./gate-engine.js";

export type Role = "human" | "agent" | "ci";

export const ACTORS: Readonly<Record<Role, Actor>> = {
  human: { type: "human", id: "human:reviewer" },
  agent: { type: "agent", id: "agent:builder-bot" },
  ci: { type: "ci", id: "ci:pipeline" },
};

/** A second agent, so the builder never grades its own work. */
const REVIEW_AGENT: Actor = { type: "agent", id: "agent:review-bot" };

/** The automation's own actor: events it emits must not wake it up again. */
export const BOT_ACTOR_ID = ACTORS.agent.id;

export const TICKET_ID = "TKT-142";
export const TICKET_TITLE = "Add role-based CSV export";

/** The six stages of the happy path, in order. Rework sits beside them. */
export const PIPELINE: readonly Lane[] = [
  "Backlog",
  "In Progress",
  "Ready for Review",
  "Ready for Code Review",
  "Ready to Deploy",
  "Done",
];

export interface EvidenceProducer {
  readonly actor: Actor;
  readonly role: Role;
  /** Short name of the artifact, for chips. */
  readonly label: string;
  /** Imperative button label without the actor. */
  readonly action: string;
}

/** Who normally produces each artifact. Buttons record the evidence as this actor. */
export const EVIDENCE_PRODUCERS: Readonly<Record<EvidenceKind, EvidenceProducer>> = {
  spec_approved: { actor: ACTORS.human, role: "human", label: "Spec approved", action: "Approve Spec" },
  local_prove_it: { actor: ACTORS.agent, role: "agent", label: "Local Prove-It", action: "Record & Attach Local Prove-It" },
  ci_passed: { actor: ACTORS.ci, role: "ci", label: "CI green", action: "Run CI & Security Checks" },
  human_prove_it_approved: { actor: ACTORS.human, role: "human", label: "Prove-It approved", action: "Approve Prove-It" },
  code_review_approved: { actor: ACTORS.human, role: "human", label: "Code review approved", action: "Approve Code Review" },
  security_review_passed: { actor: REVIEW_AGENT, role: "agent", label: "Security review passed", action: "Run Security Review" },
  prod_health_verified: { actor: ACTORS.ci, role: "ci", label: "Prod health verified", action: "Verify Prod Health" },
};

export const ROLE_LABELS: Readonly<Record<Role, string>> = { human: "Human", agent: "AI Agent", ci: "CI" };

const GATE_PASSED: Readonly<Partial<Record<Lane, string>>> = {
  "In Progress": "The spec is approved, so work may begin.",
  "Ready for Review": "Local Prove-It is recorded and CI is green.",
  "Ready for Code Review": "A human watched the Prove-It and approved it.",
  "Ready to Deploy": "Code review is approved and the security review passed.",
  Done: "Production health is verified and a human signed off.",
  Rework: "The ticket went back for rework, so earlier approvals no longer apply.",
};

const RUN_LABELS = { build: "build", code_review: "code-review", rework: "rework" } as const;

export type Tone = "ok" | "blocked" | "info" | "dedupe";
export type LogWho = Role | "api";
export type LogKind = "evidence" | "transition" | "blocked" | "webhook" | "dedupe" | "info";

export interface LogEntry {
  readonly n: number;
  readonly who: LogWho;
  readonly kind: LogKind;
  readonly summary: string;
}

export interface Stats {
  gatesPassed: number;
  blocked: number;
  webhooksReceived: number;
  runsDispatched: number;
  duplicatesSuppressed: number;
  otherSuppressed: number;
}

export type Step =
  | { readonly type: "attach"; readonly kind: EvidenceKind }
  | { readonly type: "move"; readonly target: Lane; readonly role: Role };

export interface Outcome {
  readonly tone: Tone;
  readonly headline: string;
  readonly detail: string;
  readonly code?: TransitionErrorCode;
  readonly http?: number;
  /** Evidence the API said is missing, for highlighting the buttons that supply it. */
  readonly missing: readonly EvidenceKind[];
  /** True when the rejection is about who is acting, not what is attached. */
  readonly needsHuman: boolean;
  readonly moved?: { readonly from: Lane; readonly to: Lane };
  /** Exactly what the engine returned, for the inspect drawer. */
  readonly raw: Readonly<Record<string, unknown>>;
  readonly entries: readonly LogEntry[];
}

export interface StageAction {
  readonly id: string;
  readonly label: string;
  readonly step: Step;
  /** Who the button acts as, when the button fixes the actor itself. */
  readonly role?: Role;
}

export function httpStatusFor(code: TransitionErrorCode): number {
  switch (code) {
    case "INVALID_TRANSITION":
      return 400;
    case "UNAUTHORIZED_ACTOR":
      return 403;
    case "PRECONDITION_FAILED":
      return 422;
  }
}

export function nextLaneOf(lane: Lane): Lane | undefined {
  if (lane === "Rework") return "In Progress";
  const i = PIPELINE.indexOf(lane);
  return i >= 0 ? PIPELINE[i + 1] : undefined;
}

function isEvidenceKind(value: string): value is EvidenceKind {
  return (EVIDENCE_KINDS as readonly string[]).includes(value);
}

/** The buttons a visitor sees for a stage. Moves are requested by the acting-as role. */
export function stageActions(lane: Lane): readonly StageAction[] {
  const attach = (kind: EvidenceKind): StageAction => {
    const p = EVIDENCE_PRODUCERS[kind];
    return { id: "attach:" + kind, label: p.action + " (" + ROLE_LABELS[p.role] + ")", step: { type: "attach", kind }, role: p.role };
  };
  const move = (target: Lane, label: string): StageAction => ({
    id: "move:" + target,
    label,
    step: { type: "move", target, role: "human" },
  });
  const next = nextLaneOf(lane);
  const primary = next === undefined ? [] : [move(next, "Move to " + next + " →")];
  const rework = move("Rework", "Send to Rework");
  switch (lane) {
    case "Backlog":
      return [attach("spec_approved"), ...primary];
    case "In Progress":
      return [attach("ci_passed"), attach("local_prove_it"), ...primary];
    case "Ready for Review":
      return [attach("human_prove_it_approved"), rework, ...primary];
    case "Ready for Code Review":
      return [attach("code_review_approved"), attach("security_review_passed"), rework, ...primary];
    case "Ready to Deploy":
      return [attach("prod_health_verified"), rework, ...primary];
    case "Rework":
      return primary;
    case "Done":
      return [];
  }
}

export class Simulation {
  lane: Lane = "Backlog";
  evidence: EvidenceItem[] = [];
  log: LogEntry[] = [];
  stats: Stats = emptyStats();
  lastStatusEvent: WebhookEvent | undefined;
  private processed = new Set<string>();
  private seq = 0;
  private eventSeq = 0;

  constructor() {
    this.reset();
  }

  reset(): void {
    this.lane = "Backlog";
    this.evidence = [];
    this.log = [];
    this.stats = emptyStats();
    this.lastStatusEvent = undefined;
    this.processed = new Set<string>();
    this.seq = 0;
    this.eventSeq = 0;
  }

  snapshot(): TicketSnapshot {
    return { id: TICKET_ID, lane: this.lane, evidence: [...this.evidence] };
  }

  has(kind: EvidenceKind): boolean {
    return this.evidence.some((item) => item.kind === kind);
  }

  private push(who: LogWho, kind: LogKind, summary: string): LogEntry {
    const entry: LogEntry = { n: ++this.seq, who, kind, summary };
    this.log.push(entry);
    return entry;
  }

  /** Run an event through the real webhook handler and record what it decided. */
  private emit(event: WebhookEvent): { decision: DispatchDecision; entry: LogEntry } {
    const decision = shouldDispatchWebhook(event, this.processed, BOT_ACTOR_ID);
    this.stats.webhooksReceived++;
    const id = event.event_id;
    if (decision.dispatch) {
      this.stats.runsDispatched++;
      return {
        decision,
        entry: this.push("api", "webhook", id + " (" + event.event_type + ") accepted: started a " + RUN_LABELS[decision.run] + " run."),
      };
    }
    switch (decision.reason) {
      case "DUPLICATE_EVENT":
        this.stats.duplicatesSuppressed++;
        return {
          decision,
          entry: this.push("api", "dedupe", id + " was already processed. Duplicate delivery suppressed, so no second run starts."),
        };
      case "SELF_TRIGGERED":
        this.stats.otherSuppressed++;
        return {
          decision,
          entry: this.push("api", "dedupe", id + " came from the automation's own actor. Ignored so it cannot trigger itself in a loop."),
        };
      case "NON_TRIGGERING_LANE":
        this.stats.otherSuppressed++;
        return { decision, entry: this.push("api", "webhook", id + " received. This lane starts no automation, so nothing to run.") };
      case "UNSUPPORTED_EVENT":
        this.stats.otherSuppressed++;
        return { decision, entry: this.push("api", "webhook", id + " received. This event type starts no automation.") };
    }
  }

  private nextEventId(): string {
    return "evt_" + String(++this.eventSeq).padStart(3, "0");
  }

  /** Add a plain line to the audit trail, e.g. to announce a scripted demo. */
  note(summary: string): LogEntry {
    return this.push("api", "info", summary);
  }

  attachEvidence(kind: EvidenceKind): Outcome {
    const producer = EVIDENCE_PRODUCERS[kind];
    if (this.has(kind)) {
      return info(producer.label + " is already attached.", "Nothing changed.", {}, []);
    }
    this.evidence.push({ kind, recordedBy: producer.actor });
    const entries: LogEntry[] = [this.push(producer.role, "evidence", producer.label + " attached by " + producer.actor.id + ".")];
    const raw: Record<string, unknown> = { evidence: { kind, recordedBy: producer.actor } };
    if (kind === "local_prove_it") {
      const event: WebhookEvent = {
        event_id: this.nextEventId(),
        event_type: "PROVE_IT_ATTACHED",
        actor: producer.actor,
        ticket: { id: TICKET_ID },
      };
      const { decision, entry } = this.emit(event);
      entries.push(entry);
      raw.shouldDispatchWebhook = { event, decision };
    }
    return info(producer.label + " attached.", "Recorded by " + producer.actor.id + ". The next gate can now count it.", raw, entries);
  }

  removeEvidence(kind: EvidenceKind): Outcome {
    const producer = EVIDENCE_PRODUCERS[kind];
    if (!this.has(kind)) return info(producer.label + " is not attached.", "Nothing changed.", {}, []);
    this.evidence = this.evidence.filter((item) => item.kind !== kind);
    const entry = this.push("api", "info", producer.label + " removed from the ticket.");
    return info(producer.label + " removed.", "Gates that need it will block again.", { removed: kind }, [entry]);
  }

  requestMove(target: Lane, role: Role): Outcome {
    const actor = ACTORS[role];
    const from = this.lane;
    const result: TransitionResult = evaluateTransition(this.snapshot(), target, actor);
    const who = ROLE_LABELS[role];

    if (!result.ok) {
      this.stats.blocked++;
      const http = httpStatusFor(result.code);
      const missing = result.missing.filter(isEvidenceKind);
      const entry = this.push(role, "blocked", who + " tried " + from + " → " + target + ". Blocked by API (" + http + " " + result.code + ").");
      let detail = result.message;
      if (result.code === "UNAUTHORIZED_ACTOR") {
        detail += " Agents and CI can prepare evidence, but crossing this gate takes a human.";
      } else if (result.code === "PRECONDITION_FAILED") {
        detail = TICKET_ID + " cannot enter " + target + " yet. Missing: " + missing.map((k) => EVIDENCE_PRODUCERS[k].label).join(", ") + ".";
      } else {
        detail += " That is not an edge in the lane state machine.";
      }
      return {
        tone: "blocked",
        headline: "Blocked by API (" + http + " " + result.code + ")",
        detail,
        code: result.code,
        http,
        missing,
        needsHuman: result.code === "UNAUTHORIZED_ACTOR",
        raw: { evaluateTransition: result },
        entries: [entry],
      };
    }

    this.lane = target;
    const entries: LogEntry[] = [];
    if (target === "Rework") {
      // Simulator convention, not an engine rule: new commits make old approvals stale.
      this.evidence = this.evidence.filter((item) => item.kind === "spec_approved");
      entries.push(this.push(role, "transition", who + " moved " + from + " → Rework."));
      entries.push(this.push("api", "info", "Earlier evidence cleared. Only the approved spec carries over."));
    } else {
      this.stats.gatesPassed++;
      entries.push(this.push(role, "transition", who + " moved " + from + " → " + target + ". Gate passed."));
    }
    const event: WebhookEvent = {
      event_id: this.nextEventId(),
      event_type: "STATUS_CHANGED",
      actor,
      ticket: { id: TICKET_ID, from_lane: from, to_lane: target },
    };
    this.lastStatusEvent = event;
    const { decision, entry } = this.emit(event);
    entries.push(entry);
    return {
      tone: "ok",
      headline: target === "Done" ? "Shipped to Production" : "Gate passed: " + from + " → " + target,
      detail: GATE_PASSED[target] ?? "Transition allowed.",
      missing: [],
      needsHuman: false,
      moved: { from, to: target },
      raw: { evaluateTransition: result, shouldDispatchWebhook: { event, decision } },
      entries,
    };
  }

  /** Re-deliver the last STATUS_CHANGED event, the way a flaky network would. */
  replayLastStatusEvent(): Outcome {
    const event = this.lastStatusEvent;
    if (event === undefined) {
      return info("Nothing to replay yet.", "Move the ticket once so there is a webhook to re-deliver.", {}, []);
    }
    const { decision, entry } = this.emit(event);
    return {
      tone: decision.dispatch ? "ok" : "dedupe",
      headline: decision.dispatch ? "Event accepted" : "Duplicate suppressed: no second run",
      detail: decision.dispatch
        ? event.event_id + " was accepted."
        : event.event_id + " was delivered again. The API had already claimed it, so the retry changed nothing.",
      missing: [],
      needsHuman: false,
      raw: { shouldDispatchWebhook: { event, decision } },
      entries: [entry],
    };
  }

  /** The next action that moves the ticket forward. Missing evidence is read from the engine, not guessed. */
  nextStep(): Step | undefined {
    const target = nextLaneOf(this.lane);
    if (target === undefined) return undefined;
    const probe = evaluateTransition(this.snapshot(), target, ACTORS.human);
    if (probe.ok) return { type: "move", target, role: "human" };
    if (probe.code === "PRECONDITION_FAILED") {
      const kind = probe.missing.find(isEvidenceKind);
      if (kind !== undefined) return { type: "attach", kind };
    }
    return undefined;
  }

  applyStep(step: Step): Outcome {
    return step.type === "attach" ? this.attachEvidence(step.kind) : this.requestMove(step.target, step.role);
  }
}

function emptyStats(): Stats {
  return { gatesPassed: 0, blocked: 0, webhooksReceived: 0, runsDispatched: 0, duplicatesSuppressed: 0, otherSuppressed: 0 };
}

function info(headline: string, detail: string, raw: Record<string, unknown>, entries: readonly LogEntry[]): Outcome {
  return { tone: "info", headline, detail, missing: [], needsHuman: false, raw, entries };
}
