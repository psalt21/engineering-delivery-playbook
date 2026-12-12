// Live Ticket Simulator. A thin renderer: every rule decision comes from the compiled
// gate-engine.js (via simulator.js), never from this file.
import { EVIDENCE_KINDS } from "./gate-engine.js";
import {
  ACTORS,
  EVIDENCE_PRODUCERS,
  PIPELINE,
  ROLE_LABELS,
  Simulation,
  TICKET_ID,
  TICKET_TITLE,
  stageActions,
} from "./simulator.js";

const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion ? Math.min(ms, 120) : ms));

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
      const cut = raw.lastIndexOf('"') + 1;
      frag.append(el("span", { class: cls, text: raw.slice(0, cut) }), raw.slice(cut));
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
// State
// ---------------------------------------------------------------------------
const sim = new Simulation();
let role = "human";
let busy = false;
let runToken = 0; // bumping it cancels any running demo or auto-play
let autoRunning = false;
let hint = { kinds: new Set(), human: false };
let renderedLogCount = 0;

const ROLE_DESC = {
  human: "Can cross every gate, including the human approval gates.",
  agent: "Can prepare work and request moves, but cannot cross a human gate.",
  ci: "Runs checks and records results, but cannot cross a human gate.",
};

const LANE_META = {
  Backlog: { num: 1 },
  "In Progress": { num: 2 },
  "Ready for Review": { num: 3, badge: ["Key gate", "key"] },
  "Ready for Code Review": { num: 4, badge: ["Human gate", "human"] },
  "Ready to Deploy": { num: 5 },
  Done: { num: 6, badge: ["Human gate", "human"] },
};

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------
const laneEls = new Map();
const laneBodies = new Map();

function makeLane(name, meta) {
  const isRework = name === "Rework";
  const head = el("div", { class: "lane-head" },
    el("span", { class: "lane-num", text: isRework ? "↩" : String(meta.num) }),
    el("span", { class: "lane-name", text: name }),
    meta && meta.badge ? el("span", { class: "lane-badge " + meta.badge[1], text: meta.badge[0] }) : null,
  );
  const body = el("div", { class: "lane-body" });
  const lane = el("div", {
    class: "lane" + (isRework ? " rework" : ""),
    role: "button",
    tabindex: "0",
    "data-lane": name,
    "aria-label": "Try moving " + TICKET_ID + " to " + name,
  }, head, isRework ? el("span", { class: "lane-desc", text: "Sent back from review or deploy. Earlier approvals go stale; work restarts in In Progress." }) : null, body);
  const go = () => { if (!busy) attemptMove(name); };
  lane.addEventListener("click", go);
  lane.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
  });
  laneEls.set(name, lane);
  laneBodies.set(name, body);
  return lane;
}

const board = $("board");
for (const name of PIPELINE) board.append(makeLane(name, LANE_META[name]));
$("rework-slot").append(makeLane("Rework", { badge: null }));

const ticketEl = el("div", { class: "ticket", id: "ticket" },
  el("div", { class: "ticket-id mono", text: TICKET_ID }),
  el("div", { class: "ticket-title", text: TICKET_TITLE }),
  el("div", { class: "chips", id: "ticket-chips" }),
);

function renderBoard() {
  const idx = PIPELINE.indexOf(sim.lane);
  for (const [name, lane] of laneEls) {
    const i = PIPELINE.indexOf(name);
    lane.classList.toggle("current", name === sim.lane);
    lane.classList.toggle("passed", sim.lane === "Done" ? i >= 0 : i >= 0 && idx >= 0 && i < idx);
  }
  const body = laneBodies.get(sim.lane);
  if (body && ticketEl.parentElement !== body) body.append(ticketEl);

  const chips = $("ticket-chips");
  chips.replaceChildren();
  if (sim.evidence.length === 0) {
    chips.append(el("span", { class: "chip empty", text: "No evidence yet" }));
  }
  for (const item of sim.evidence) {
    const p = EVIDENCE_PRODUCERS[item.kind];
    chips.append(el("span", { class: "chip " + p.role, title: "Recorded by " + item.recordedBy.id, text: "✓ " + p.label }));
  }
}

function renderProgress() {
  const pill = $("progress-pill");
  const bar = $("progress-bar");
  const idx = PIPELINE.indexOf(sim.lane);
  pill.classList.toggle("rework", sim.lane === "Rework");
  pill.classList.toggle("is-shipped", sim.lane === "Done");
  bar.classList.toggle("is-shipped", sim.lane === "Done");
  if (sim.lane === "Done") pill.textContent = "Shipped to Production 🎉";
  else if (sim.lane === "Rework") pill.textContent = "Rework · back to stage 2";
  else pill.textContent = "Stage " + (idx + 1) + " of " + PIPELINE.length + " · " + sim.lane;
  const filled = sim.lane === "Done" ? PIPELINE.length : sim.lane === "Rework" ? 2 : idx + 1;
  bar.replaceChildren(...PIPELINE.map((_, i) => el("span", { class: i < filled ? "on" : "" })));
}

// ---------------------------------------------------------------------------
// Actions panel
// ---------------------------------------------------------------------------
function renderToggle() {
  const group = $("actor-toggle");
  group.replaceChildren();
  for (const r of ["human", "agent", "ci"]) {
    const b = el("button", {
      type: "button",
      role: "radio",
      "data-role": r,
      "aria-checked": String(role === r),
      class: hint.human && r === "human" ? "needed" : "",
      text: ROLE_LABELS[r],
    });
    b.addEventListener("click", () => { if (!busy) setRole(r); });
    group.append(b);
  }
  $("actor-desc").textContent = ROLE_LABELS[role] + ": " + ROLE_DESC[role];
}

function setRole(next) {
  role = next;
  hint = { kinds: new Set(), human: false };
  renderToggle();
  renderActions();
}

function renderActions() {
  const box = $("stage-actions");
  box.replaceChildren();
  $("move-note").textContent = "";
  const actions = stageActions(sim.lane);
  if (sim.lane === "Done") {
    box.append(el("p", { class: "stage-done", text: TICKET_ID + " is shipped. Nothing left to do. Reset the ticket to try another path." }));
  }
  let hasMove = false;
  for (const a of actions) {
    if (a.step.type === "attach") {
      const kind = a.step.kind;
      const done = sim.has(kind);
      const b = el("button", {
        type: "button",
        class: "btn" + (done ? " done" : "") + (hint.kinds.has(kind) ? " needed" : ""),
        "data-action": a.id,
        disabled: done,
        text: (done ? "✓ " : "") + a.label,
      });
      b.addEventListener("click", () => { if (!busy) apply(() => sim.attachEvidence(kind)); });
      box.append(b);
    } else {
      hasMove = true;
      const target = a.step.target;
      const rework = target === "Rework";
      const b = el("button", {
        type: "button",
        class: "btn " + (rework ? "warn" : "primary"),
        "data-action": a.id,
        text: a.label,
      });
      b.addEventListener("click", () => { if (!busy) attemptMove(target); });
      box.append(b);
    }
  }
  if (hasMove) $("move-note").textContent = "Moves are requested by whoever you are acting as: " + ROLE_LABELS[role] + ".";

  // Evidence locker: all seven artifacts, click to toggle.
  const chips = $("locker-chips");
  chips.replaceChildren();
  for (const kind of EVIDENCE_KINDS) {
    const p = EVIDENCE_PRODUCERS[kind];
    const on = sim.has(kind);
    const b = el("button", {
      type: "button",
      class: "chip-btn" + (hint.kinds.has(kind) ? " needed" : ""),
      "data-role": p.role,
      "data-kind": kind,
      "aria-pressed": String(on),
      title: on ? "Click to remove" : "Click to attach as " + p.actor.id,
      text: (on ? "✓ " : "+ ") + p.label,
    });
    b.addEventListener("click", () => {
      if (busy) return;
      apply(() => (sim.has(kind) ? sim.removeEvidence(kind) : sim.attachEvidence(kind)));
    });
    chips.append(b);
  }
  if (hint.kinds.size > 0 && !stageActions(sim.lane).some((a) => a.step.type === "attach" && hint.kinds.has(a.step.kind))) {
    $("locker").open = true;
  }

  renderDemoState();
}

const SETUP_LANES = ["Backlog", "In Progress", "Rework"];
function renderDemoState() {
  const skipOk = SETUP_LANES.includes(sim.lane);
  const selfOk = skipOk || sim.lane === "Ready for Review";
  $("demo-skip").disabled = !skipOk || busy;
  $("demo-self").disabled = !selfOk || busy;
  $("demo-replay").disabled = busy;
  const auto = $("demo-auto");
  auto.textContent = autoRunning ? "■ Stop auto-play" : "⚡ Auto-play happy path";
  auto.disabled = sim.lane === "Done";
  const notes = [];
  if (!skipOk) notes.push("“Skip Prove-It” needs a ticket still at or before In Progress.");
  if (!selfOk) notes.push("“Approve its own gate” needs a ticket at or before Ready for Review.");
  $("demo-note").textContent = notes.length ? notes.join(" ") + " Reset the ticket to rerun them." : "Each demo sets the ticket up for you, then lets the API answer.";
}

// ---------------------------------------------------------------------------
// Result card + feed
// ---------------------------------------------------------------------------
const resultEl = $("result");
const ICONS = { ok: "✓", blocked: "✕", info: "i", dedupe: "⧉" };

function fixText(o) {
  if (o.tone !== "blocked") return "";
  if (o.needsHuman) return "Fix: switch “Acting as” to Human, then try again.";
  if (o.missing.length > 0) {
    const names = o.missing.map((k) => EVIDENCE_PRODUCERS[k].action + " (" + ROLE_LABELS[EVIDENCE_PRODUCERS[k].role] + ")");
    return "Fix: " + names.join(" + ") + ". The needed buttons are highlighted.";
  }
  return "Fix: lanes are crossed in order. Use the “Move to…” button for the next lane.";
}

function present(o, scroll = true) {
  resultEl.className = "result tone-" + o.tone;
  $("result-icon").textContent = ICONS[o.tone] ?? "i";
  $("result-title").textContent = o.headline;
  $("result-detail").textContent = o.detail;
  const fix = fixText(o);
  $("result-fix").hidden = fix === "";
  $("result-fix").textContent = fix;
  renderJson($("result-json"), o.raw);
  if (!reduceMotion) {
    resultEl.animate([{ transform: "scale(.985)", opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 280, easing: "ease-out" });
  }
  if (scroll && window.innerWidth < 980) resultEl.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
}

function renderFeed() {
  const list = $("feed");
  list.replaceChildren();
  for (const entry of [...sim.log].reverse()) {
    const who = entry.who;
    const label = who === "api" ? "API Gate" : ROLE_LABELS[who];
    list.append(el("li", { class: "k-" + entry.kind + (entry.n > renderedLogCount ? " fresh" : "") },
      el("span", { class: "pill " + who, text: label }),
      el("span", { class: "summary", text: entry.summary }),
      el("span", { class: "n", text: "#" + entry.n }),
    ));
  }
  renderedLogCount = sim.log.length;
  const s = sim.stats;
  fillStats($("feed-stats"), [
    ["Gates passed", s.gatesPassed, "good"],
    ["Blocked by API", s.blocked, "bad"],
    ["Runs started", s.runsDispatched, ""],
    ["Duplicates caught", s.duplicatesSuppressed, "info"],
  ]);
}

function fillStats(dl, rows) {
  dl.replaceChildren(...rows.map(([name, value, tone]) => el("div", { class: "stat " + tone }, el("dd", { text: String(value) }), el("dt", { text: name }))));
}

function renderShipped() {
  const shipped = $("shipped");
  shipped.hidden = sim.lane !== "Done";
  if (sim.lane !== "Done") return;
  const s = sim.stats;
  fillStats($("shipped-stats"), [
    ["Gates passed", s.gatesPassed, "good"],
    ["Attempts blocked by the API", s.blocked, "bad"],
    ["Webhooks received", s.webhooksReceived, ""],
    ["Duplicates suppressed", s.duplicatesSuppressed, "info"],
  ]);
  $("shipped-note").textContent = s.runsDispatched + " automation runs started, " + s.otherSuppressed + " events ignored by the loop and lane guards.";
}

function confetti() {
  if (reduceMotion) return;
  const box = $("confetti");
  const colors = ["#ff922b", "#7ee2b0", "#9cc8ff", "#cbb6ff", "#ffd43b"];
  box.replaceChildren(...Array.from({ length: 36 }, (_, i) => el("i", {
    style: "left:" + ((i * 97) % 100) + "%;background:" + colors[i % colors.length] + ";animation-delay:" + ((i % 9) * 0.07).toFixed(2) + "s",
  })));
}

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------
function flip(first) {
  if (reduceMotion) return;
  const last = ticketEl.getBoundingClientRect();
  const dx = first.left - last.left;
  const dy = first.top - last.top;
  if (dx === 0 && dy === 0) return;
  ticketEl.animate([{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.2,.8,.2,1)" });
}

function shake() {
  if (reduceMotion) return;
  ticketEl.animate(
    [0, -9, 9, -7, 7, -3, 3, 0].map((x) => ({ transform: "translateX(" + x + "px)" })),
    { duration: 480, easing: "ease-in-out" },
  );
}

function flashLane(name) {
  const lane = laneEls.get(name);
  if (!lane) return;
  lane.classList.remove("reject");
  void lane.offsetWidth;
  lane.classList.add("reject");
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
function renderAll() {
  renderBoard();
  renderProgress();
  renderToggle();
  renderActions();
  renderFeed();
  renderShipped();
}

/** Run one simulator call, then render the new state with motion and a result card. */
function apply(fn, target) {
  const first = ticketEl.getBoundingClientRect();
  const out = fn();
  hint = { kinds: new Set(out.missing), human: out.needsHuman };
  renderAll();
  if (out.moved) flip(first);
  present(out);
  if (out.tone === "blocked") {
    shake();
    if (target) flashLane(target);
  }
  if (out.moved && out.moved.to === "Done") confetti();
  return out;
}

function attemptMove(target) {
  if (target === sim.lane) {
    present({ tone: "info", headline: TICKET_ID + " is already in " + target + ".", detail: "Pick a different lane, or use the stage buttons.", missing: [], needsHuman: false, raw: { note: "No API call made." }, entries: [] });
    return;
  }
  return apply(() => sim.requestMove(target, role), target);
}

function setBusy(value) {
  busy = value;
  document.body.classList.toggle("busy", value);
  document.body.setAttribute("aria-busy", String(value));
  renderDemoState();
}

/** Drive the planner until the ticket reaches a lane. Each step goes through the real engine. */
async function runUntil(lane, token) {
  while (sim.lane !== lane && token === runToken) {
    const step = sim.nextStep();
    if (step === undefined) return false;
    if (step.type === "move") setRole("human");
    apply(() => sim.applyStep(step), step.type === "move" ? step.target : undefined);
    await sleep(650);
  }
  return token === runToken;
}

async function demoSkipProveIt() {
  const token = ++runToken;
  setBusy(true);
  try {
    sim.note("Demo: an AI Agent will try to skip Prove-It.");
    if (!(await runUntil("In Progress", token))) return;
    if (sim.has("local_prove_it")) {
      apply(() => sim.removeEvidence("local_prove_it"));
      await sleep(500);
      if (token !== runToken) return;
    }
    setRole("agent");
    await sleep(500);
    if (token !== runToken) return;
    apply(() => sim.requestMove("Ready for Review", "agent"), "Ready for Review");
  } finally {
    if (token === runToken) setBusy(false);
  }
}

async function demoSelfApprove() {
  const token = ++runToken;
  setBusy(true);
  try {
    sim.note("Demo: an AI Agent will try to approve its own gate.");
    if (!(await runUntil("Ready for Review", token))) return;
    if (!sim.has("human_prove_it_approved")) {
      apply(() => sim.attachEvidence("human_prove_it_approved"));
      await sleep(600);
      if (token !== runToken) return;
    }
    setRole("agent");
    await sleep(500);
    if (token !== runToken) return;
    apply(() => sim.requestMove("Ready for Code Review", "agent"), "Ready for Code Review");
  } finally {
    if (token === runToken) setBusy(false);
  }
}

function replayDuplicate() {
  apply(() => sim.replayLastStatusEvent());
}

async function autoPlay() {
  if (autoRunning) {
    runToken++; // cancel
    autoRunning = false;
    setBusy(false);
    renderDemoState();
    return;
  }
  const token = ++runToken;
  autoRunning = true;
  setBusy(true);
  try {
    sim.note("Auto-play: walking the happy path, each step through the real engine.");
    await runUntil("Done", token);
  } finally {
    if (token === runToken) {
      autoRunning = false;
      setBusy(false);
    }
  }
}

function resetAll() {
  runToken++;
  autoRunning = false;
  busy = false;
  document.body.classList.remove("busy");
  document.body.setAttribute("aria-busy", "false");
  sim.reset();
  role = "human";
  hint = { kinds: new Set(), human: false };
  renderedLogCount = 0;
  $("confetti").replaceChildren();
  renderAll();
  present({
    tone: "info",
    headline: "Ready when you are",
    detail: TICKET_ID + " is in Backlog. Follow the buttons for this stage, click any lane, or jump straight to a “Try breaking a gate” demo.",
    missing: [],
    needsHuman: false,
    raw: { note: "Run an action to see the live gate-engine.ts response here." },
    entries: [],
  }, false);
}

$("reset-btn").addEventListener("click", resetAll);
$("shipped-reset").addEventListener("click", () => { resetAll(); window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); });
$("demo-skip").addEventListener("click", () => { if (!busy) demoSkipProveIt(); });
$("demo-self").addEventListener("click", () => { if (!busy) demoSelfApprove(); });
$("demo-replay").addEventListener("click", () => { if (!busy) replayDuplicate(); });
$("demo-auto").addEventListener("click", autoPlay);

resetAll();
document.documentElement.dataset.ready = "true";
