// v3: 3-Step Guided Story + optional sandbox. A thin renderer: every rule decision
// comes from the compiled gate-engine.js via simulator.js, never from this file.
import { EVIDENCE_KINDS, LANES } from "./gate-engine.js";
import {
  EVIDENCE_PRODUCERS,
  ROLE_LABELS,
  Simulation,
  TICKET_ID,
} from "./simulator.js";

const TICKET_LABEL = "Fix billing CSV export";
const README_URL = "https://github.com/psalt21/engineering-delivery-playbook/blob/main/README.md";

const $ = (id) => document.getElementById(id);
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMotion ? Math.min(ms, 80) : ms));

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key === "html") node.innerHTML = value; // only used with our own static strings
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), onClick(value));
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}
const onClick = (fn) => (e) => fn(e);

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
// Shared state: the guided story and the sandbox drive the same ticket.
// ---------------------------------------------------------------------------
const sim = new Simulation();
let role = "human";
let busy = false;
/** Story phase: s1 | s1blocked | s1proof | s2 | s2blocked | s3 | shipped */
let phase = "s1";
let step1Block = null;
let step2Block = null;
let apiBlocks = 0; // blocks the guided story hit (sandbox attempts are not counted)
let lastOutcome = null;

// ---------------------------------------------------------------------------
// Lane track
// ---------------------------------------------------------------------------
const TRACK = [
  { lane: "In Progress", label: "In Progress" },
  { lane: "Ready for Review", label: "Ready for Review" },
  { lane: "Ready for Code Review", label: "Code Review" },
  { lane: "Ready to Deploy", label: "Ready to Deploy" },
  { lane: "Done", label: "Done" },
];
const track = $("track");
const laneEls = new Map();
const slotEls = new Map();
for (const t of TRACK) {
  const slot = el("div", { class: "lane-slot" });
  const li = el("li", { class: "step-lane", "data-lane": t.lane },
    el("div", { class: "lane-bar", "aria-hidden": "true" }),
    el("div", { class: "lane-label" }, el("span", { class: "lane-dot", "aria-hidden": "true" }), el("span", { text: t.label })),
    slot,
  );
  laneEls.set(t.lane, li);
  slotEls.set(t.lane, slot);
  track.append(li);
}
const ticketEl = el("div", { class: "ticket", id: "ticket" },
  el("div", { class: "ticket-id mono", text: TICKET_ID }),
  el("div", { class: "ticket-title", text: TICKET_LABEL }),
  el("div", { class: "ticket-proof", id: "ticket-proof" }),
);

function trackIndex(lane) {
  if (lane === "Backlog") return -1;
  if (lane === "Rework") return 0;
  return TRACK.findIndex((t) => t.lane === lane);
}

function renderTrack() {
  const idx = trackIndex(sim.lane);
  const onTrack = TRACK.some((t) => t.lane === sim.lane);
  const holder = onTrack ? sim.lane : "In Progress";
  TRACK.forEach((t, i) => {
    const li = laneEls.get(t.lane);
    li.classList.toggle("current", onTrack && t.lane === sim.lane);
    li.classList.toggle("passed", i < idx || (sim.lane === "Done" && t.lane !== "Done"));
    li.classList.toggle("shipped", sim.lane === "Done");
    if (i < idx || sim.lane === "Done") li.classList.add("passed");
  });
  const slot = slotEls.get(holder);
  if (ticketEl.parentElement !== slot) slot.append(ticketEl);
  ticketEl.classList.toggle("shipped", sim.lane === "Done");
  const proof = $("ticket-proof");
  const marks = [];
  if (sim.has("ci_passed")) marks.push("✓ CI green");
  if (sim.has("local_prove_it")) marks.push("✓ Prove-It");
  if (sim.has("human_prove_it_approved")) marks.push("✓ Human approved");
  proof.replaceChildren(...marks.map((m) => el("span", { text: m })));
  const label = TRACK.find((t) => t.lane === sim.lane);
  $("track-now").replaceChildren("Now in ", el("strong", { text: label ? label.label : sim.lane }));
  const off = $("track-off");
  off.hidden = onTrack;
  off.textContent = onTrack ? "" : TICKET_ID + " is in " + sim.lane + " (moved from the sandbox). It is shown at In Progress.";
}

function flip(first) {
  if (reduceMotion) return;
  const last = ticketEl.getBoundingClientRect();
  const dx = first.left - last.left;
  const dy = first.top - last.top;
  if (dx === 0 && dy === 0) return;
  ticketEl.animate([{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.2,.8,.2,1)" });
}

function shake() {
  ticketEl.classList.remove("blocked");
  void ticketEl.offsetWidth;
  ticketEl.classList.add("blocked");
}

// ---------------------------------------------------------------------------
// Story card pieces
// ---------------------------------------------------------------------------
function stepRow(n) {
  return el("div", { class: "step-row" },
    el("span", { class: "step-pill", text: "Step " + n + " of 3" }),
    el("span", { class: "step-dots", "aria-hidden": "true" }, [1, 2, 3].map((i) => el("i", { class: i <= n ? "on" : "" }))),
  );
}

function previewBar(text) {
  return el("div", { class: "preview-bar" },
    el("span", { class: "dots", "aria-hidden": "true" }, el("i"), el("i"), el("i")),
    el("span", { text }),
  );
}

function message(kind, who, time, text) {
  const initials = kind === "agent" ? "AI" : kind === "human" ? "You" : "⚙";
  return el("div", { class: "msg" },
    el("span", { class: "avatar " + kind, "aria-hidden": "true", text: initials }),
    el("div", { class: "bubble" },
      el("div", { class: "who" }, el("b", { text: who }), time ? el("span", { text: time }) : null),
      el("p", { text }),
    ),
  );
}

function check(state, text, tag) {
  const mark = state === "ok" ? "✓" : state === "missing" ? "✕" : "";
  return el("li", { class: state }, el("span", { class: "mark", "aria-hidden": "true", text: mark }), el("span", { text }), tag ? el("span", { class: "tag", text: tag }) : null);
}

function videoPill() {
  return el("div", { class: "video-pill" },
    el("div", { class: "video-thumb", "aria-hidden": "true" }, el("span", { class: "play" })),
    el("div", { class: "video-meta" },
      el("span", { class: "file" }, "▶ ", el("span", { class: "mono", text: "local-prove-it.mp4" }), " · 0:45"),
      el("span", { class: "sub", text: "CSV export verified" }),
    ),
    el("span", { class: "video-ok", text: "✓ Attached" }),
  );
}

function callout(kind, title, text) {
  return el("div", { class: "callout" + (kind === "ok" ? " ok" : ""), role: "status" },
    el("span", { class: "callout-icon", "aria-hidden": "true", text: kind === "ok" ? "✓" : "✕" }),
    el("div", { class: "callout-body" },
      el("p", { class: "callout-title", text: title }),
      el("p", { class: "callout-text", text }),
    ),
  );
}

function cta(label, handler, note) {
  const b = el("button", { type: "button", class: "btn primary", id: "primary-cta", text: label });
  b.addEventListener("click", () => { if (!busy) handler(); });
  return el("div", { class: "cta-row" }, b, note ? el("span", { class: "cta-note", text: note }) : null);
}

function blockedTitle(o) {
  return "Blocked by API (" + o.http + ")";
}

// ---------------------------------------------------------------------------
// Story rendering
// ---------------------------------------------------------------------------
const storyBody = $("story-body");
let lastRenderedPhase = null;

function renderStory() {
  const swap = lastRenderedPhase !== phase;
  const nodes = [];
  if (phase === "s1" || phase === "s1blocked" || phase === "s1proof") {
    nodes.push(stepRow(1),
      el("h2", { text: "4:45 PM Friday — The AI shortcut" }),
      el("p", { class: "narrative", text: "The AI agent finished coding the billing CSV export fix in 90 seconds and wants to hand it off for review immediately — without CI passing or a walkthrough recording." }),
    );
    const blocked = phase === "s1blocked";
    const proof = phase === "s1proof";
    nodes.push(el("div", { class: "preview" },
      previewBar("Pull request · " + TICKET_ID + " · Fix billing CSV export"),
      el("div", { class: "preview-body" },
        message("agent", "AI coding agent", "4:45 PM", "Done! The CSV export fix is coded. Moving it to Ready for Review so someone can look at it."),
        el("ul", { class: "checks" },
          check(proof ? "ok" : "missing", "Automated tests (CI)", proof ? "passed" : "not run"),
          check(proof ? "ok" : "missing", "Walkthrough recording (Local Prove-It)", proof ? "attached" : "missing"),
        ),
        proof ? videoPill() : null,
      ),
    ));
    if (blocked && step1Block) {
      nodes.push(callout("blocked", blockedTitle(step1Block),
        "Stopped at the API: missing green CI and a Local Prove-It recording. Result: you never waste 20 minutes reviewing a broken PR."));
      nodes.push(cta("Attach CI + 45s Prove-It video & continue →", attachProofAndContinue));
    } else if (proof) {
      nodes.push(cta("Continuing…", () => {}, null));
    } else {
      nodes.push(cta("Watch AI agent try to skip proof →", trySkipProof, "One click. The real gate engine decides."));
    }
  } else if (phase === "s2" || phase === "s2blocked") {
    nodes.push(stepRow(2),
      el("h2", { text: "The self-approval trap" }),
      el("p", { class: "narrative", html: "Now proof is attached and the ticket sits in <strong>Ready for Review</strong>. The AI agent tries to approve its own work and push straight into <strong>Code Review</strong> without waiting for a human." }),
    );
    const blocked = phase === "s2blocked";
    nodes.push(el("div", { class: "preview" },
      previewBar("Ready for Review · waiting for a human reviewer"),
      el("div", { class: "preview-body" },
        videoPill(),
        message("agent", "AI coding agent", null, "Looks good to me. I'll approve my own Prove-It and move this to Code Review."),
        el("ul", { class: "checks" },
          check("ok", "Automated tests (CI)", "passed"),
          check("ok", "Walkthrough recording (Local Prove-It)", "attached"),
          check(blocked ? "missing" : "pending", "Human sign-off on the recording", blocked ? "not given" : "waiting"),
        ),
      ),
    ));
    if (blocked && step2Block) {
      nodes.push(callout("blocked", blockedTitle(step2Block),
        "Stopped at the API: only a human can sign off on Ready for Review. An AI agent can build and prove work, never grade its own homework."));
      nodes.push(cta("Step in as Human Reviewer & approve →", humanApprove));
    } else {
      nodes.push(cta("Watch AI agent try to self-approve →", trySelfApprove));
    }
  } else if (phase === "s3") {
    nodes.push(stepRow(3),
      el("h2", { text: "Safe to ship on Friday" }),
      el("p", { class: "narrative", html: "Automated code review and security checks run and pass (real evidence attached), moving the ticket to <strong>Ready to Deploy</strong> — where one final human gate protects production." }),
    );
    nodes.push(el("div", { class: "preview" },
      previewBar("Ready to Deploy · release checklist"),
      el("div", { class: "preview-body" },
        message("auto", "Automation", null, "Code review and security checks finished. Everything required is attached; production is waiting on you."),
        el("ul", { class: "checks" },
          check("ok", "Human approved the Prove-It recording", "human:reviewer"),
          check("ok", "Code review approved", "attached"),
          check("ok", "Security review passed", "attached"),
          check("pending", "Final human approval to ship", "waiting on you"),
        ),
      ),
    ));
    nodes.push(cta("Approve & Ship to Production →", shipToProduction));
  } else if (phase === "shipped") {
    const blocks = apiBlocks;
    nodes.push(el("div", { class: "shipped-hero" },
      el("div", { class: "shipped-check", "aria-hidden": "true", text: "✓" }),
      el("h2", { text: "Shipped cleanly — zero guesswork" }),
      el("p", { class: "narrative", text: TICKET_ID + " reached production only after proof was attached and a human signed off at every gate that matters. The rules were enforced by the API, not by asking an agent nicely." }),
      el("dl", { class: "value-stats" },
        el("div", { class: "value-stat" }, el("dd", { text: "0" }), el("dt", { text: "broken PRs reviewed" })),
        el("div", { class: "value-stat" }, el("dd", { text: "0" }), el("dt", { text: "self-approved merges" })),
        el("div", { class: "value-stat" }, el("dd", { text: String(blocks) }), el("dt", { text: "API blocks enforced automatically" })),
      ),
      el("div", { class: "cta-row" },
        (() => { const b = el("button", { type: "button", class: "btn primary", id: "replay-btn", text: "Replay 30-second walkthrough" }); b.addEventListener("click", () => { resetAll(); window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }); }); return b; })(),
        (() => { const b = el("button", { type: "button", class: "btn secondary", id: "open-sandbox-btn", text: "Open full sandbox" }); b.addEventListener("click", openSandbox); return b; })(),
      ),
      el("a", { class: "readme-link", href: README_URL, text: "Read the GitHub Playbook README →" }),
    ));
  }
  storyBody.replaceChildren(...nodes);
  storyBody.classList.remove("swap");
  if (swap && lastRenderedPhase !== null) { void storyBody.offsetWidth; storyBody.classList.add("swap"); }
  lastRenderedPhase = phase;
  // While the proof animation plays, the placeholder button is disabled.
  const p = $("primary-cta");
  if (p && phase === "s1proof") p.disabled = true;
}

// ---------------------------------------------------------------------------
// Story actions — each goes through the real simulator / engine.
// ---------------------------------------------------------------------------
function setBusy(v) { busy = v; document.body.setAttribute("aria-busy", String(v)); }

async function trySkipProof() {
  setBusy(true);
  const out = sim.requestMove("Ready for Review", "agent");
  lastOutcome = out;
  renderAll();
  if (out.tone === "blocked") {
    step1Block = out;
    apiBlocks++;
    phase = "s1blocked";
    shake();
  }
  renderStory();
  renderSandbox();
  setBusy(false);
}

async function attachProofAndContinue() {
  setBusy(true);
  sim.attachEvidence("ci_passed");
  sim.attachEvidence("local_prove_it");
  phase = "s1proof";
  renderTrack();
  renderStory();
  renderSandbox();
  await sleep(1100);
  const first = ticketEl.getBoundingClientRect();
  const out = sim.requestMove("Ready for Review", "agent");
  lastOutcome = out;
  renderTrack();
  if (out.moved) flip(first);
  await sleep(700);
  phase = "s2";
  renderAll();
  setBusy(false);
}

async function trySelfApprove() {
  setBusy(true);
  const out = sim.requestMove("Ready for Code Review", "agent");
  lastOutcome = out;
  renderAll();
  if (out.tone === "blocked") {
    step2Block = out;
    apiBlocks++;
    phase = "s2blocked";
    shake();
  }
  renderStory();
  renderSandbox();
  setBusy(false);
}

async function humanApprove() {
  setBusy(true);
  sim.attachEvidence("human_prove_it_approved");
  let first = ticketEl.getBoundingClientRect();
  let out = sim.requestMove("Ready for Code Review", "human");
  lastOutcome = out;
  renderTrack();
  if (out.moved) flip(first);
  renderSandbox();
  await sleep(900);
  // Automated code review + security checks run and pass, then automation moves it on.
  sim.attachEvidence("code_review_approved");
  sim.attachEvidence("security_review_passed");
  renderTrack();
  renderSandbox();
  await sleep(700);
  first = ticketEl.getBoundingClientRect();
  out = sim.requestMove("Ready to Deploy", "agent");
  lastOutcome = out;
  renderTrack();
  if (out.moved) flip(first);
  await sleep(650);
  phase = "s3";
  renderAll();
  setBusy(false);
}

async function shipToProduction() {
  setBusy(true);
  sim.attachEvidence("prod_health_verified");
  const first = ticketEl.getBoundingClientRect();
  const out = sim.requestMove("Done", "human");
  lastOutcome = out;
  renderTrack();
  if (out.moved) flip(first);
  await sleep(650);
  phase = out.moved ? "shipped" : phase;
  renderAll();
  setBusy(false);
}

function openSandbox() {
  const sb = $("sandbox");
  sb.open = true;
  sb.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

// ---------------------------------------------------------------------------
// Sandbox
// ---------------------------------------------------------------------------
const ROLE_DESC = {
  human: "Can cross every gate, including the human approval gates.",
  agent: "Can prepare work and request moves, but cannot cross a human gate.",
  ci: "Runs checks and records results, but cannot cross a human gate.",
};

function renderToggle() {
  const group = $("actor-toggle");
  group.replaceChildren();
  for (const r of ["human", "agent", "ci"]) {
    const b = el("button", { type: "button", role: "radio", "data-role": r, "aria-checked": String(role === r), text: ROLE_LABELS[r] });
    b.addEventListener("click", () => { role = r; renderToggle(); renderSandboxLanes(); });
    group.append(b);
  }
  $("actor-desc").textContent = ROLE_LABELS[role] + ": " + ROLE_DESC[role];
}

function renderSandboxLanes() {
  const box = $("sb-lanes");
  box.replaceChildren();
  for (const lane of LANES) {
    const here = lane === sim.lane;
    const b = el("button", { type: "button", class: "lane-btn" + (here ? " here" : ""), "data-lane": lane, text: lane, "aria-current": here ? "true" : null });
    if (!here) b.addEventListener("click", () => { if (!busy) sandboxApply(() => sim.requestMove(lane, role)); });
    box.append(b);
  }
  $("sb-move-note").textContent = "Moves are requested as " + ROLE_LABELS[role] + ".";

  const chips = $("locker-chips");
  chips.replaceChildren();
  for (const kind of EVIDENCE_KINDS) {
    const p = EVIDENCE_PRODUCERS[kind];
    const on = sim.has(kind);
    const b = el("button", {
      type: "button", class: "chip-btn", "data-kind": kind, "aria-pressed": String(on),
      title: on ? "Click to remove" : "Click to attach as " + p.actor.id,
      text: (on ? "✓ " : "+ ") + p.label,
    });
    b.addEventListener("click", () => {
      if (busy) return;
      sandboxApply(() => (sim.has(kind) ? sim.removeEvidence(kind) : sim.attachEvidence(kind)));
    });
    chips.append(b);
  }
  $("demo-replay").disabled = sim.lastStatusEvent === undefined;
}

function presentSandbox(o) {
  $("result").className = "result tone-" + o.tone;
  $("result-title").textContent = o.headline;
  $("result-detail").textContent = o.detail;
  renderJson($("result-json"), o.raw);
}

function renderFeed() {
  const list = $("feed");
  list.replaceChildren();
  for (const entry of [...sim.log].reverse()) {
    const who = entry.who;
    const label = who === "api" ? "API Gate" : ROLE_LABELS[who];
    list.append(el("li", { class: "k-" + entry.kind },
      el("span", { class: "pill " + who, text: label }),
      el("span", { class: "summary", text: entry.summary }),
      el("span", { class: "n", text: "#" + entry.n }),
    ));
  }
  const s = sim.stats;
  $("feed-stats").replaceChildren(...[
    ["Gates passed", s.gatesPassed],
    ["Blocked by API", s.blocked],
    ["Runs started", s.runsDispatched],
    ["Duplicates caught", s.duplicatesSuppressed],
  ].map(([name, value]) => el("div", { class: "stat" }, el("dd", { text: String(value) }), el("dt", { text: name }))));
}

function renderSandbox() {
  renderToggle();
  renderSandboxLanes();
  renderFeed();
  if (lastOutcome) presentSandbox(lastOutcome);
  else {
    $("result").className = "result tone-info";
    $("result-title").textContent = "No request yet";
    $("result-detail").textContent = "Run any action to see the live result.";
    renderJson($("result-json"), { note: "Run an action to see the live gate-engine.ts response here." });
  }
}

/** Sandbox actions update the shared ticket and track; the story card keeps its place. */
function sandboxApply(fn) {
  const first = ticketEl.getBoundingClientRect();
  const out = fn();
  lastOutcome = out;
  renderTrack();
  if (out.moved) flip(first);
  if (out.tone === "blocked" && out.code) shake();
  renderSandbox();
  return out;
}

$("demo-skip").addEventListener("click", () => { if (!busy) sandboxApply(() => sim.requestMove("Ready for Review", "agent")); });
$("demo-self").addEventListener("click", () => { if (!busy) sandboxApply(() => sim.requestMove("Ready for Code Review", "agent")); });
$("demo-replay").addEventListener("click", () => { if (!busy) sandboxApply(() => sim.replayLastStatusEvent()); });
$("sb-reset").addEventListener("click", () => resetAll());

// ---------------------------------------------------------------------------
// Boot / reset
// ---------------------------------------------------------------------------
function renderAll() {
  renderTrack();
  renderStory();
  renderSandbox();
}

function resetAll() {
  busy = false;
  sim.reset();
  // Story starts on Friday afternoon: the spec was approved and work is under way.
  sim.attachEvidence("spec_approved");
  sim.requestMove("In Progress", "human");
  sim.log = [];
  sim.stats = { gatesPassed: 0, blocked: 0, webhooksReceived: 0, runsDispatched: 0, duplicatesSuppressed: 0, otherSuppressed: 0 };
  role = "human";
  phase = "s1";
  step1Block = null;
  step2Block = null;
  apiBlocks = 0;
  lastOutcome = null;
  lastRenderedPhase = null;
  ticketEl.classList.remove("blocked");
  renderAll();
}

resetAll();
document.documentElement.dataset.ready = "true";
