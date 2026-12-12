// Gate Engine Playground. Imports the real engine, compiled from src/gate-engine.ts.
import { LANES, EVIDENCE_KINDS, evaluateTransition, shouldDispatchWebhook } from "./gate-engine.js";

// ---------------------------------------------------------------------------
// Tiny helpers
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Render JSON with light syntax colouring, using text nodes only. */
function renderJson(target, value) {
  const text = JSON.stringify(value, null, 2);
  const token = /("(?:\\.|[^"\\])*"(\s*:)?|\btrue\b|\bfalse\b|\bnull\b|-?\d+(?:\.\d+)?)/g;
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of text.matchAll(token)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    const raw = m[0];
    let cls = "j-num";
    if (raw.startsWith('"')) cls = m[2] ? "j-key" : "j-str";
    else if (raw === "true" || raw === "false" || raw === "null") cls = "j-lit";
    if (m[2]) {
      frag.append(el("span", { class: cls, text: raw.slice(0, raw.lastIndexOf('"') + 1) }), raw.slice(raw.lastIndexOf('"') + 1));
    } else {
      frag.append(el("span", { class: cls, text: raw }));
    }
    last = m.index + raw.length;
  }
  frag.append(text.slice(last));
  target.replaceChildren(frag);
}

// ---------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------
const root = document.documentElement;
const themeBtn = $("theme-toggle");
function syncThemeButton() {
  const dark = root.getAttribute("data-theme") === "dark";
  themeBtn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
}
themeBtn.addEventListener("click", () => {
  const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
  root.setAttribute("data-theme", next);
  try { localStorage.setItem("gate-playground-theme", next); } catch { /* storage unavailable */ }
  syncThemeButton();
});
syncThemeButton();

// ---------------------------------------------------------------------------
// Metadata for display (labels only; every rule comes from the engine)
// ---------------------------------------------------------------------------
const LANE_ORDER = ["Backlog", "In Progress", "Ready for Review", "Ready for Code Review", "Ready to Deploy", "Done", "Rework"];
if (LANE_ORDER.length !== LANES.length || !LANES.every((lane) => LANE_ORDER.includes(lane))) {
  throw new Error("Playground lane list is out of sync with gate-engine.ts");
}

const EVIDENCE_META = {
  spec_approved: { label: "Spec approved", by: "human" },
  local_prove_it: { label: "Local Test Prove-It", by: "agent" },
  ci_passed: { label: "CI passed", by: "ci" },
  human_prove_it_approved: { label: "Prove-It approved by a human", by: "human" },
  code_review_approved: { label: "Code review approved", by: "human" },
  security_review_passed: { label: "Security review passed", by: "ci" },
  prod_health_verified: { label: "Prod health verified", by: "human" },
};
if (!EVIDENCE_KINDS.every((kind) => kind in EVIDENCE_META)) {
  throw new Error("Playground evidence list is out of sync with gate-engine.ts");
}

const ACTORS = {
  human: { type: "human", id: "maria", label: "Human", cls: "human" },
  agent: { type: "agent", id: "build-agent", label: "AI Agent", cls: "ai" },
  ci: { type: "ci", id: "ci-runner", label: "CI", cls: "auto" },
};
const BY_PILL = { human: ["Human", "human"], agent: ["AI Agent", "ai"], ci: ["Automated", "auto"] };

const HTTP = { PRECONDITION_FAILED: 422, UNAUTHORIZED_ACTOR: 403, INVALID_TRANSITION: 400 };
const TICKET_ID = "TKT-142";

// ---------------------------------------------------------------------------
// Facts derived by asking the engine, so rules are never duplicated here
// ---------------------------------------------------------------------------
const probeTicket = (lane) => ({ id: TICKET_ID, lane, evidence: [] });
const probeHuman = { type: "human", id: "probe-human" };
const probeAgent = { type: "agent", id: "probe-agent" };

function edgeAllowed(from, to) {
  const r = evaluateTransition(probeTicket(from), to, probeHuman);
  return r.ok || r.code !== "INVALID_TRANSITION";
}
function requiredEvidence(from, to) {
  const r = evaluateTransition(probeTicket(from), to, probeHuman);
  if (r.ok) return [];
  return r.code === "PRECONDITION_FAILED" ? [...r.missing] : [];
}
function humanOnlyEdge(from, to) {
  if (!edgeAllowed(from, to)) return false;
  const r = evaluateTransition(probeTicket(from), to, probeAgent);
  return !r.ok && r.code === "UNAUTHORIZED_ACTOR";
}
function humanOnlyLane(lane) {
  return LANES.some((from) => humanOnlyEdge(from, lane));
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------
const tabs = [$("tab-lane"), $("tab-webhook")];
const panels = { "tab-lane": $("panel-lane"), "tab-webhook": $("panel-webhook") };
function selectTab(tab, focus = false) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    panels[t.id].hidden = !on;
  }
  if (focus) tab.focus();
  history.replaceState(null, "", tab === tabs[1] ? "#webhook" : "#lane");
}
tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      selectTab(tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length], true);
    }
  });
});
selectTab(location.hash === "#webhook" ? tabs[1] : tabs[0]);

// ---------------------------------------------------------------------------
// Tab 1: lane gate evaluator
// ---------------------------------------------------------------------------
const ALL = [...EVIDENCE_KINDS];
const laneState = { current: "In Progress", target: "Ready for Review", actor: "agent", evidence: new Set(["spec_approved"]), preset: null };

const PRESETS = [
  { id: "skip", title: "Agent skips Prove-It", out: "422 Blocked", tone: "err",
    state: { current: "In Progress", target: "Ready for Review", actor: "agent", evidence: ["spec_approved"] } },
  { id: "agent-approval", title: "Agent tries human approval", out: "403 Blocked", tone: "err",
    state: { current: "Ready for Review", target: "Ready for Code Review", actor: "agent", evidence: ["spec_approved", "local_prove_it", "ci_passed", "human_prove_it_approved"] } },
  { id: "skip-lane", title: "Human skips a lane", out: "400 Blocked", tone: "warn",
    state: { current: "In Progress", target: "Done", actor: "human", evidence: ALL } },
  { id: "approve", title: "Happy path: human approves Prove-It", out: "200 Allowed", tone: "ok",
    state: { current: "Ready for Review", target: "Ready for Code Review", actor: "human", evidence: ["spec_approved", "local_prove_it", "ci_passed", "human_prove_it_approved"] } },
  { id: "ship", title: "Happy path: ship to Done", out: "200 Allowed", tone: "ok",
    state: { current: "Ready to Deploy", target: "Done", actor: "human", evidence: ALL } },
];

function buildLaneControls() {
  const presetBox = $("lane-presets");
  for (const p of PRESETS) {
    presetBox.append(el("button", { class: "preset", type: "button", "data-preset": p.id, "aria-pressed": "false",
      onclick: () => { applyPreset(p); } },
      el("span", { class: "preset-title", text: p.title }),
      el("span", { class: "preset-out " + p.tone, text: "→ " + p.out })));
  }

  for (const select of [$("current-lane"), $("target-lane")]) {
    for (const lane of LANE_ORDER) select.append(el("option", { value: lane, text: lane }));
  }
  $("current-lane").addEventListener("change", (e) => { laneState.current = e.target.value; laneState.preset = null; renderLane(); });
  $("target-lane").addEventListener("change", (e) => { laneState.target = e.target.value; laneState.preset = null; renderLane(); });

  const seg = $("actor-seg");
  for (const [key, actor] of Object.entries(ACTORS)) {
    seg.append(el("button", { class: "seg " + actor.cls, type: "button", role: "radio", "data-actor": key, text: actor.label,
      onclick: () => { laneState.actor = key; laneState.preset = null; renderLane(); } }));
  }

  const box = $("evidence");
  for (const kind of EVIDENCE_KINDS) {
    const meta = EVIDENCE_META[kind];
    const [byLabel, byCls] = BY_PILL[meta.by];
    const input = el("input", { type: "checkbox", "data-kind": kind,
      onchange: (e) => { e.target.checked ? laneState.evidence.add(kind) : laneState.evidence.delete(kind); laneState.preset = null; renderLane(); } });
    box.append(el("label", { class: "ev", "data-kind": kind },
      input, el("span", { text: meta.label }),
      el("span", { class: "req-dot off", title: "Required for the selected move" }),
      el("span", { class: "ev-by " + byCls, text: byLabel })));
  }
}

function applyPreset(p) {
  laneState.current = p.state.current;
  laneState.target = p.state.target;
  laneState.actor = p.state.actor;
  laneState.evidence = new Set(p.state.evidence);
  laneState.preset = p.id;
  renderLane();
}

function buildTicket() {
  const actorFor = { human: ACTORS.human, agent: ACTORS.agent, ci: ACTORS.ci };
  const evidence = EVIDENCE_KINDS.filter((k) => laneState.evidence.has(k)).map((kind) => {
    const by = actorFor[EVIDENCE_META[kind].by];
    return { kind, recordedBy: { type: by.type, id: by.id } };
  });
  return { id: TICKET_ID, lane: laneState.current, evidence };
}

function renderLane() {
  const { current, target, actor: actorKey } = laneState;
  const actor = { type: ACTORS[actorKey].type, id: ACTORS[actorKey].id };
  const ticket = buildTicket();
  const result = evaluateTransition(ticket, target, actor);
  const required = new Set(requiredEvidence(current, target));

  // controls
  $("current-lane").value = current;
  $("target-lane").value = target;
  for (const btn of $("actor-seg").children) btn.setAttribute("aria-checked", String(btn.dataset.actor === actorKey));
  for (const row of $("evidence").children) {
    const kind = row.dataset.kind;
    const on = laneState.evidence.has(kind);
    row.firstElementChild.checked = on;
    row.classList.toggle("is-on", on);
    row.querySelector(".req-dot").classList.toggle("off", !required.has(kind));
  }
  for (const btn of $("lane-presets").children) btn.setAttribute("aria-pressed", String(btn.dataset.preset === laneState.preset));

  // pipeline
  const pipe = $("pipeline");
  pipe.replaceChildren();
  LANE_ORDER.forEach((lane, i) => {
    const isCurrent = lane === current;
    const isTarget = lane === target;
    const reachable = edgeAllowed(current, lane);
    const tags = [];
    if (isCurrent) tags.push(el("span", { class: "tag current", text: "Current" }));
    if (isTarget) tags.push(el("span", { class: "tag target", text: "Target" }));
    if (humanOnlyLane(lane)) tags.push(el("span", { class: "tag gate", text: "Human gate" }));
    pipe.append(el("button", {
      type: "button",
      class: ["lane", lane === "Rework" ? "rework" : "", isCurrent ? "is-current" : "", isTarget ? "is-target" : "",
        reachable ? "reachable" : "", !reachable && !isCurrent && !isTarget ? "unreachable" : ""].filter(Boolean).join(" "),
      "aria-pressed": String(isTarget),
      title: reachable ? "Allowed next lane from " + current : "Not an allowed edge from " + current,
      onclick: () => { laneState.target = lane; laneState.preset = null; renderLane(); },
    }, el("span", { class: "num", text: lane === "Rework" ? "↺" : String(i + 1) }),
       el("span", { class: "lane-name", text: lane }),
       el("span", { class: "lane-tags" }, tags)));
  });

  // result
  const status = $("lane-status");
  const missingBox = $("lane-missing");
  missingBox.replaceChildren();
  let tone, headline, sub;
  if (result.ok) {
    tone = "ok"; headline = "200 OK"; sub = "Transition allowed";
  } else {
    tone = result.code === "INVALID_TRANSITION" ? "warn" : "err";
    headline = HTTP[result.code] + " " + result.code;
    sub = result.code === "PRECONDITION_FAILED" ? "Missing requirements" : result.code === "UNAUTHORIZED_ACTOR" ? "Wrong actor" : "Not an allowed edge";
  }
  status.className = "status " + tone;
  status.replaceChildren(el("span", { class: "dot" }), el("span", { text: headline }), el("span", { class: "sub", text: "· " + sub }));
  $("lane-message").textContent = result.ok
    ? ticket.id + " moves from \"" + result.from + "\" to \"" + result.to + "\". Every gate on this edge passed."
    : result.message;
  if (!result.ok && result.missing.length > 0) {
    missingBox.append(el("div", { class: "missing" },
      el("span", { class: "field-label", text: "Missing requirements (" + result.missing.length + ")" }),
      el("ul", {}, result.missing.map((kind) => el("li", {}, EVIDENCE_META[kind].label, el("code", { text: kind }))))));
  }
  renderJson($("lane-request"), { ticket, target, actor });
  renderJson($("lane-response"), result);
}

// ---------------------------------------------------------------------------
// Tab 2: webhook idempotency and loop guard
// ---------------------------------------------------------------------------
const BOT_ID = "automation-bot";
const hook = { processed: new Set(), log: [], last: null };
const RUN_LABEL = { build: "build run", code_review: "code review run", rework: "rework run" };
const REASON = {
  DUPLICATE_EVENT: { code: 200, label: "ignored: duplicate", tone: "warn",
    why: "This event_id was already claimed, so a retried delivery cannot start a second run." },
  SELF_TRIGGERED: { code: 200, label: "ignored: self-actor loop", tone: "warn",
    why: "The event was emitted by the automation's own actor. Reacting to it would loop forever." },
  NON_TRIGGERING_LANE: { code: 200, label: "ignored: non-triggering lane", tone: "warn",
    why: "Only arrivals in In Progress, Ready for Code Review or Rework start work." },
  UNSUPPORTED_EVENT: { code: 200, label: "ignored: unsupported event", tone: "warn",
    why: "Only STATUS_CHANGED events can start a run." },
};

const hf = {
  id: $("hook-event-id"), type: $("hook-event-type"), actorType: $("hook-actor-type"), actorId: $("hook-actor-id"),
  from: $("hook-from"), to: $("hook-to"), bot: $("hook-bot-id"),
};
const nextEventId = () => { let n = 1; while (hook.processed.has(fmtId(n))) n += 1; return fmtId(n); };
const freshId = () => (hf.id.value.trim() && !hook.processed.has(hf.id.value.trim()) ? hf.id.value.trim() : nextEventId());
const fmtId = (n) => "evt_" + String(n).padStart(3, "0");

function setHookForm(f) {
  if (f.event_id !== undefined) hf.id.value = f.event_id;
  if (f.event_type !== undefined) hf.type.value = f.event_type;
  if (f.actor_type !== undefined) hf.actorType.value = f.actor_type;
  if (f.actor_id !== undefined) hf.actorId.value = f.actor_id;
  if (f.from !== undefined) hf.from.value = f.from;
  if (f.to !== undefined) hf.to.value = f.to;
}

function readHookEvent() {
  return {
    event_id: hf.id.value.trim() || nextEventId(),
    event_type: hf.type.value,
    actor: { type: hf.actorType.value, id: hf.actorId.value.trim() || "unknown" },
    ticket: { id: TICKET_ID, from_lane: hf.from.value, to_lane: hf.to.value },
  };
}

function fire(event, label) {
  const botId = hf.bot.value.trim() || BOT_ID;
  const decision = shouldDispatchWebhook(event, hook.processed, botId);
  let tone, headline, sub, why;
  if (decision.dispatch) {
    tone = "ok"; headline = "202 Accepted"; sub = "dispatch: " + RUN_LABEL[decision.run];
    why = "New event, human-initiated, arrived in a triggering lane. The id is claimed and the run starts asynchronously.";
  } else {
    const r = REASON[decision.reason];
    tone = r.tone; headline = r.code + " OK"; sub = r.label; why = r.why;
  }
  hook.log.unshift({ event, decision, tone, headline, sub, why, label });
  hook.last = event;
  $("hook-status").className = "status " + tone;
  $("hook-status").replaceChildren(el("span", { class: "dot" }), el("span", { text: headline }), el("span", { class: "sub", text: "· " + sub }));
  $("hook-message").textContent = why;
  renderJson($("hook-response"), decision);
  // advance the form to a fresh id so the next click is a new delivery
  if (hook.processed.has(hf.id.value.trim())) hf.id.value = nextEventId();
  renderHookLog();
}

function renderHookLog() {
  const chips = $("hook-processed");
  chips.replaceChildren();
  if (hook.processed.size === 0) chips.append(el("span", { class: "chip empty", text: "nothing claimed yet" }));
  for (const id of hook.processed) chips.append(el("span", { class: "chip", text: id }));
  $("hook-count").textContent = "(" + hook.processed.size + ")";

  const list = $("hook-log");
  list.replaceChildren();
  if (hook.log.length === 0) {
    list.append(el("li", { class: "empty", text: "Fire an event to see how the handler responds." }));
    return;
  }
  for (const entry of hook.log) {
    const e = entry.event;
    list.append(el("li", {},
      el("div", { class: "row1" },
        el("span", { class: "badge " + entry.tone, text: entry.headline + " (" + entry.sub + ")" }),
        el("span", { class: "eid", text: e.event_id })),
      el("div", { class: "meta", text: e.event_type + " · " + e.actor.type + " \"" + e.actor.id + "\" · " + (e.ticket.from_lane ?? "?") + " → " + (e.ticket.to_lane ?? "?") })));
  }
}

function buildHookControls() {
  for (const lane of LANE_ORDER) {
    hf.from.append(el("option", { value: lane, text: lane }));
    hf.to.append(el("option", { value: lane, text: lane }));
  }
  hf.bot.value = BOT_ID;
  setHookForm({ event_id: nextEventId(), event_type: "STATUS_CHANGED", actor_type: "human", actor_id: "maria", from: "Ready for Review", to: "Ready for Code Review" });

  const presets = $("hook-presets");
  const add = (title, out, tone, fn) => presets.append(el("button", { class: "preset", type: "button", onclick: fn },
    el("span", { class: "preset-title", text: title }), el("span", { class: "preset-out " + tone, text: "→ " + out })));

  add("Fire new event", "202 Accepted (dispatch)", "ok", () => {
    setHookForm({ event_id: freshId(), event_type: "STATUS_CHANGED", actor_type: "human", actor_id: "maria", from: "Ready for Review", to: "Ready for Code Review" });
    fire(readHookEvent());
  });
  add("Fire Duplicate Event", "200 OK (ignored: duplicate)", "warn", () => {
    if (!hook.last) {
      setHookForm({ event_id: freshId(), event_type: "STATUS_CHANGED", actor_type: "human", actor_id: "maria", from: "Ready for Review", to: "Ready for Code Review" });
      fire(readHookEvent());
    }
    const original = hook.last;
    setHookForm({ event_id: original.event_id, event_type: original.event_type, actor_type: original.actor.type, actor_id: original.actor.id,
      from: original.ticket.from_lane, to: original.ticket.to_lane });
    fire(structuredClone(original)); // same payload, redelivered
  });
  add("Fire Self-Triggered Bot Event", "200 OK (ignored: self-actor loop)", "warn", () => {
    setHookForm({ event_id: freshId(), event_type: "STATUS_CHANGED", actor_type: "agent", actor_id: hf.bot.value.trim() || BOT_ID, from: "Rework", to: "In Progress" });
    fire(readHookEvent());
  });
  add("Fire to a non-triggering lane", "200 OK (ignored)", "warn", () => {
    setHookForm({ event_id: freshId(), event_type: "STATUS_CHANGED", actor_type: "human", actor_id: "maria", from: "Ready to Deploy", to: "Done" });
    fire(readHookEvent());
  });

  $("hook-form").addEventListener("submit", (e) => { e.preventDefault(); fire(readHookEvent()); });
  $("hook-reset").addEventListener("click", () => {
    hook.processed.clear(); hook.log = []; hook.last = null;
    setHookForm({ event_id: nextEventId() });
    $("hook-status").className = "status";
    $("hook-status").replaceChildren(el("span", { class: "sub muted", text: "Fire an event to see the decision" }));
    $("hook-message").textContent = "";
    $("hook-response").replaceChildren();
    renderHookLog();
  });
  $("hook-status").replaceChildren(el("span", { class: "sub muted", text: "Fire an event to see the decision" }));
  renderHookLog();
}

// ---------------------------------------------------------------------------
buildLaneControls();
applyPreset(PRESETS[0]);
buildHookControls();
document.documentElement.setAttribute("data-ready", "true");
