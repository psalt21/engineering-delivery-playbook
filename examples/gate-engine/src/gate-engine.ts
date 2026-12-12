/**
 * Gate engine: a sanitized reference implementation of the lane rules an
 * API-first delivery tracker enforces. Transition requests are evaluated here,
 * so the rules hold no matter who calls the API: a UI, a script, or an AI agent.
 */

export const LANES = [
  "Backlog",
  "In Progress",
  "Ready for Review",
  "Ready for Code Review",
  "Rework",
  "Ready to Deploy",
  "Done",
] as const;

export type Lane = (typeof LANES)[number];

export type ActorType = "human" | "agent" | "ci";

export interface Actor {
  readonly type: ActorType;
  readonly id: string;
}

/** Evidence kinds the tracker can record against a ticket. */
export const EVIDENCE_KINDS = [
  "spec_approved",
  "local_prove_it",
  "ci_passed",
  "human_prove_it_approved",
  "code_review_approved",
  "security_review_passed",
  "prod_health_verified",
] as const;

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export interface EvidenceItem {
  readonly kind: EvidenceKind;
  readonly recordedBy: Actor;
}

export interface TicketSnapshot {
  readonly id: string;
  readonly lane: Lane;
  readonly evidence: readonly EvidenceItem[];
}

export type TransitionErrorCode =
  | "INVALID_TRANSITION"
  | "PRECONDITION_FAILED"
  | "UNAUTHORIZED_ACTOR";

export type TransitionResult =
  | { readonly ok: true; readonly ticketId: string; readonly from: Lane; readonly to: Lane }
  | {
      readonly ok: false;
      readonly code: TransitionErrorCode;
      readonly missing: readonly string[];
      readonly message: string;
    };

/** Allowed edges of the lane state machine. Anything else is INVALID_TRANSITION. */
const ALLOWED_TRANSITIONS: Readonly<Record<Lane, readonly Lane[]>> = {
  Backlog: ["In Progress"],
  "In Progress": ["Ready for Review"],
  "Ready for Review": ["Ready for Code Review", "Rework"],
  "Ready for Code Review": ["Ready to Deploy", "Rework"],
  "Ready to Deploy": ["Done", "Rework"],
  Rework: ["In Progress"],
  Done: [],
};

/** Evidence required to enter each lane. */
const REQUIRED_EVIDENCE: Readonly<Partial<Record<Lane, readonly EvidenceKind[]>>> = {
  "In Progress": ["spec_approved"],
  "Ready for Review": ["local_prove_it", "ci_passed"],
  "Ready for Code Review": ["human_prove_it_approved"],
  "Ready to Deploy": ["code_review_approved", "security_review_passed"],
  Done: ["prod_health_verified"],
};

/**
 * Lanes whose entry is a human approval boundary. Agents and CI may prepare the
 * evidence, but only a human can move a ticket across these edges.
 */
const HUMAN_ONLY_TARGETS: ReadonlySet<Lane> = new Set<Lane>([
  "Ready for Code Review",
  "Done",
]);

function reject(
  code: TransitionErrorCode,
  message: string,
  missing: readonly string[] = [],
): TransitionResult {
  return { ok: false, code, missing, message };
}

function findEvidence(
  ticket: TicketSnapshot,
  kind: EvidenceKind,
): EvidenceItem | undefined {
  return ticket.evidence.find((item) => item.kind === kind);
}

/**
 * Decide whether `ticket` may move to `target` when requested by `actor`.
 * Checks run in order: edge validity, actor authorization, then evidence.
 */
export function evaluateTransition(
  ticket: TicketSnapshot,
  target: Lane,
  actor: Actor,
): TransitionResult {
  const allowed = ALLOWED_TRANSITIONS[ticket.lane];
  if (!allowed.includes(target)) {
    return reject(
      "INVALID_TRANSITION",
      `Cannot move ${ticket.id} from "${ticket.lane}" to "${target}".`,
    );
  }

  if (HUMAN_ONLY_TARGETS.has(target) && actor.type !== "human") {
    return reject(
      "UNAUTHORIZED_ACTOR",
      `Only a human can move ${ticket.id} to "${target}"; actor "${actor.id}" has type "${actor.type}".`,
    );
  }

  const required = REQUIRED_EVIDENCE[target] ?? [];
  const missing = required.filter((kind) => findEvidence(ticket, kind) === undefined);

  if (missing.length > 0) {
    return reject(
      "PRECONDITION_FAILED",
      `${ticket.id} cannot enter "${target}" until: ${missing.join(", ")}.`,
      missing,
    );
  }

  return { ok: true, ticketId: ticket.id, from: ticket.lane, to: target };
}

// ---------------------------------------------------------------------------
// Webhook dispatch
// ---------------------------------------------------------------------------

export type WebhookEventType = "STATUS_CHANGED" | "PROVE_IT_ATTACHED" | "PR_LINKED";

export interface WebhookEvent {
  readonly event_id: string;
  readonly event_type: WebhookEventType;
  readonly actor: Actor;
  readonly ticket: {
    readonly id: string;
    readonly from_lane?: Lane;
    readonly to_lane?: Lane;
  };
}

/** Lanes whose arrival should start an automation run. */
const TRIGGER_LANES: ReadonlySet<Lane> = new Set<Lane>([
  "In Progress",
  "Ready for Code Review",
  "Rework",
]);

export type DispatchDecision =
  | { readonly dispatch: true; readonly run: "build" | "code_review" | "rework" }
  | {
      readonly dispatch: false;
      readonly reason: "DUPLICATE_EVENT" | "SELF_TRIGGERED" | "NON_TRIGGERING_LANE" | "UNSUPPORTED_EVENT";
    };

function runForLane(lane: Lane): "build" | "code_review" | "rework" | undefined {
  switch (lane) {
    case "In Progress":
      return "build";
    case "Ready for Code Review":
      return "code_review";
    case "Rework":
      return "rework";
    default:
      return undefined;
  }
}

/**
 * Decide whether a webhook should start an automation run.
 *
 * Order matters: the event is claimed atomically *first*, so a retry that
 * arrives while a multi-minute run is still in flight is suppressed. Events
 * emitted by the automation's own actor are ignored to prevent loops, and
 * only arrivals in trigger lanes start work.
 */
export function shouldDispatchWebhook(
  event: WebhookEvent,
  processedEventIds: Set<string>,
  botActorId: string,
): DispatchDecision {
  // Atomic claim: check-and-insert with no await in between, the in-memory
  // equivalent of INSERT ... ON CONFLICT DO NOTHING.
  if (processedEventIds.has(event.event_id)) {
    return { dispatch: false, reason: "DUPLICATE_EVENT" };
  }
  processedEventIds.add(event.event_id);

  if (event.actor.id === botActorId) {
    return { dispatch: false, reason: "SELF_TRIGGERED" };
  }

  if (event.event_type !== "STATUS_CHANGED") {
    return { dispatch: false, reason: "UNSUPPORTED_EVENT" };
  }

  const toLane = event.ticket.to_lane;
  if (toLane === undefined || !TRIGGER_LANES.has(toLane)) {
    return { dispatch: false, reason: "NON_TRIGGERING_LANE" };
  }

  const run = runForLane(toLane);
  if (run === undefined) {
    return { dispatch: false, reason: "NON_TRIGGERING_LANE" };
  }
  return { dispatch: true, run };
}
