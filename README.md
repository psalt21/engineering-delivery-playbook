# Engineering Delivery Playbook

[![CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml)

### [▶ Try the 30-second guided walkthrough](https://psalt21.github.io/engineering-delivery-playbook/)

Follow a Friday-afternoon pull request in three steps and watch the API stop an AI agent from skipping Prove-It or approving its own work. Runs in your browser. Nothing to install.

**This is not theory.** It is the delivery system I run, backed by a custom API-first delivery tracker I built to enforce it in software.

**It manages people and AI tools the same way:** written specs, automated quality gates, recorded proof of behavior, and human approval at the points that matter.

**Autonomous AI assistants such as Grok Bot and cloud coding agents work as accountable individual contributors.** They are taught the tracker's API rules, and the API enforces the gates instead of hoping a prompt gets obeyed.

**The payoff is human.** Reliable gates make delivery data a given, which leaves more room than ever for what no dashboard covers: communication, alignment, and morale. [Why that matters →](#why-the-human-side-matters-more-now)

---

## The problem

AI coding tools produce more code, faster. Without a process change, that mostly produces:

- **PR bloat:** large, noisy diffs that arrive faster than anyone can read them.
- **Reviewer fatigue:** one review pass has to judge both "is this the right behavior?" and "is this sound code?"
- **Unclear intent:** with no written spec, nobody (human or AI) knows what "done" means.
- **Late discovery:** functional problems surface in review or after merge, when they cost the most.

Faster generation moves the bottleneck to specification, verification, and review. This playbook puts structure there.

## The lifecycle

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/delivery-lifecycle-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/delivery-lifecycle-light.png">
  <img alt="Six-step delivery lifecycle: Spec and Discovery, Build and Test, CI and Security Gates, Visual Prove-It, Code Review, Gated Release, with owners marked Human, AI Agent, or Automated Gate" src="docs/diagrams/delivery-lifecycle-light.png" width="100%">
</picture>

Work moves forward only when the gate in front of it passes. A failure goes back to implementation, not forward with a note.

### Why Prove-It comes before code review

Review pain usually comes from mixing two questions. Answer each one with the right evidence and the right person:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/prove-it-before-review-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/prove-it-before-review-light.png">
  <img alt="Two separate questions answered in order: first, before code review, the product owner or requester answers “Does it do what we asked?” by watching a short narrated Visual Prove-It recording; once behavior is settled, code review answers “Is it safe, maintainable, and well tested?” by a human or AI reviewer reading the code" src="docs/diagrams/prove-it-before-review-light.png" width="100%">
</picture>

- Wrong behavior is caught before anyone reads code.
- Reviewers can treat the "what" as settled and focus on the "how."
- Non-engineers can sign off on a two-minute video.
- It leaves an audit trail, and it is hard to record something that doesn't work.

A recording supplements automated tests. It does not replace them.

## Bringing the Process to Life: Custom API-First Delivery Tracker

A written process depends on people remembering it. I designed and built **a custom API-first delivery tracker** that holds each ticket's lane, linked pull request, verification artifacts, and audit trail, and exposes all of it through a REST API. People and AI agents work through the same API, so a gate is a precondition the system checks.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/tracker-agent-architecture-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/tracker-agent-architecture-light.png">
  <img alt="Architecture: humans set specs and approve; the custom API-first tracker enforces lane gates, emits typed webhooks, stores artifacts, and keeps an audit trail; AI agents pick up work via webhooks and request lane moves" src="docs/diagrams/tracker-agent-architecture-light.png" width="100%">
</picture>

**Engineering highlights**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/engineering-highlights-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/engineering-highlights-light.png">
  <img alt="Engineering highlights, four pillars: API State-Machine Gates (Enforcement): hard preconditions at the API layer block invalid lane jumps from the UI, scripts, or AI agents alike. Idempotent Webhooks (Automation): typed events trigger reviews, rework, and dev checks while actor tracking prevents bot self-trigger loops. Single-Pane Audit Trail (Observability): linked PRs, merge SHAs, CI status, captioned Prove-It videos, and transition logs live on one ticket. Owned In-House (Extensibility): every recurring delivery bottleneck turns into a new API guard, metric, or automated workflow." src="docs/diagrams/engineering-highlights-light.png" width="100%">
</picture>

The conceptual contract is in [`templates/tracker-webhook-contract.md`](templates/tracker-webhook-contract.md).

## Managing AI Tools (Like Grok Bot) as Individual Contributors

I onboard an AI agent the way I onboard a strong engineer, then hold it to the same bar.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/ai-as-ic-onboarding-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/ai-as-ic-onboarding-light.png">
  <img alt="Same bar for engineers and AI agents: five onboarding dimensions compared side by side. Explicit specs: written acceptance criteria and constraints for an engineer, the same spec linked from the ticket for an AI agent. Documented rules: team handbook and conventions, versus the tracker's API rules and operating skills taught up front. Automated checks: CI, lint, and security scans, versus the same CI, QA, and security checks on every PR. Evidence of done: demo before review, versus a mandatory recorded Prove-It attached to the ticket. Accountability: reviews and approvals, versus human approval checkpoints and an audit trail that marks bot vs. human actions." src="docs/diagrams/ai-as-ic-onboarding-light.png" width="100%">
</picture>

How the handoffs work:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/handoff-loop-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/handoff-loop-light.png">
  <img alt="Event-driven handoff loop: 1) a human moves a ticket or approves a gate; 2) the tracker API emits a typed webhook (STATUS_CHANGED, PR_LINKED, PROVE_IT_ATTACHED); 3) the AI agent re-reads the ticket via the API, opens or updates the PR, and runs QA and security checks; 4) the AI agent uploads the Prove-It video and captions, posts a comment, and requests the next lane; 5) the API gate validates preconditions: if they pass, the ticket moves to the next lane; if not, the API returns 422 PRECONDITION_FAILED and the work loops back to step 3 to fix and retry." src="docs/diagrams/handoff-loop-light.png" width="100%">
</picture>

> [!IMPORTANT]
> **The rules live in the API, not in the prompt.** A prompt can be misread or ignored. A rejected state transition cannot.

## Operating rules

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/operating-rules-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/operating-rules-light.png">
  <img alt="Operating rules across the delivery lifecycle. 01 Build, Before & during build: No spec, no build. No written acceptance criteria, no work. One spec, one small change. If a PR is hard to review, split it. Authors own AI output. Read it, run it, and be able to explain it. 02 Verify, Verification & review: Machines first. Humans review after automated gates pass. Verify behavior, then review code. Watch the proof before reading the diff. Reviews check quality, not scope. Scope changes go back to the spec. Fixes land on the same PR. Rework keeps its context and approvals. 03 Ship, Shipping & learning: Humans gate releases. Automation prepares; a person approves. Record decisions where work lives. Specs, approvals, and videos link from the ticket. Learn from escapes. When a defect gets through, tighten the gate that should have caught it." src="docs/diagrams/operating-rules-light.png" width="100%">
</picture>

## Why the human side matters more now

Once a team embraces AI-assisted development and a process that guides the flow, the gates above make metrics easier to gather and reliably a given. That moves the bottleneck.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/human-side-shift-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/human-side-shift-light.png">
  <img alt="The bottleneck moves. The gates make data a given: lead time, rework rate, and proof of behavior come from the system, not from chasing people for updates. The new bottleneck is human communication and disorganization: unclear intent, missed handoffs, and unspoken concerns, and dependable data leaves more room than ever to deal with them." src="docs/diagrams/human-side-shift-light.png" width="360">
</picture>

"Feelings" here doesn't mean being emotional. It means human signals that surface problems before dashboards do:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/human-signals-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/human-signals-light.png">
  <img alt="Four human signals. Hesitation looks like a long pause before yes, that's ready, and often means the spec has a gap nobody wants to name. Friction looks like the same handoff stalling again and again, and often means a gate, owner, or expectation is unclear. Alignment issues look like people describing done differently, and often mean acceptance criteria aren't shared yet. Morale issues look like quiet standups and shrinking questions, and often mean someone doesn't feel safe raising a risk." src="docs/diagrams/human-signals-light.png" width="360">
</picture>

Reliable data says what happened. These signals say why, and what's about to happen.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/human-side-pairing-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/human-side-pairing-light.png">
  <img alt="Reliable data shows what happened, plus human signals show why and what's next, equals better output: read the numbers alongside what you see and hear, then fix the process, not the person." src="docs/diagrams/human-side-pairing-light.png" width="360">
</picture>

Pairing the two takes software delivery effectiveness to the next level.

## Companion Engineering Showcase: RadDash

To enforce this playbook in production, I built **RadDash**, a custom API-first delivery tracker. Its production repo is private.

**[psalt21/raddash-architecture →](https://github.com/psalt21/raddash-architecture)** covers its system architecture, a sanitized UI walkthrough, and four tested TypeScript code patterns.

## Templates

| Template | Use it for |
| --- | --- |
| [`feature-spec.md`](templates/feature-spec.md) | A spec both humans and AI agents can act on |
| [`prove-it-checklist.md`](templates/prove-it-checklist.md) | Recording and approving visual verification |
| [`pr-review-gates.md`](templates/pr-review-gates.md) | Automated and human review gates for a PR |
| [`tracker-webhook-contract.md`](templates/tracker-webhook-contract.md) | Conceptual webhook payloads, handler flow, and API gate checks |

## Reference implementation

### [▶ 30-second guided walkthrough](https://psalt21.github.io/engineering-delivery-playbook/)

A 3-step guided story walks a sample ticket (`TKT-142 · Fix billing CSV export`) through a realistic Friday-afternoon pull request, one primary action at a time. The AI agent tries to skip proof and is rejected with a `422`; it tries to approve its own work and is rejected with a `403`; a human then ships it to Done. An optional collapsed sandbox at the bottom lets you act as a Human, an AI Agent, or CI, try any lane, and replay a duplicate webhook to watch idempotency suppress it. Every decision is computed in your browser by the real engine, compiled from [`examples/gate-engine/src/gate-engine.ts`](examples/gate-engine/src/gate-engine.ts).

[`examples/gate-engine/`](examples/gate-engine/) is a small TypeScript implementation of the gate rules, with unit tests run in [CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml). It covers the typed lane state machine, structured `PRECONDITION_FAILED` and `UNAUTHORIZED_ACTOR` rejections, and webhook idempotency with self-trigger loop prevention.

## Trade-offs & When to Bend the Rules

No process fits every situation. These are the exceptions I plan for, and the guardrails that keep them from becoming loopholes:

- **Non-UI & backend-only changes:** A recorded UI walkthrough isn't forced onto a pure migration, refactor, or API-only fix. The Prove-It gate accepts automated test output, API curl/diff traces, or query plans as the required evidence instead.
- **Emergency hotfixes (break-glass):** Production outages can't always wait for a full lifecycle cycle. A break-glass path lets an on-call engineer ship immediately, while the ticket is automatically flagged for mandatory post-hoc code review and regression test coverage within 24 hours.
- **Preventing AI self-grading:** The same agent session that wrote the implementation never approves its own review or QA gate. Builder, code/security reviewer, and QA roles stay separated, with human sign-off on every irreversible boundary.

## Adapting this

Small teams can merge stages. Regulated environments may add gates such as formal security sign-off. What carries over: each gate answers one question and is owned by whoever is best placed to answer it.

This repository contains the process, reusable templates, and a small, sanitized TypeScript [reference implementation of the gate engine](examples/gate-engine/) with a [live guided walkthrough](https://psalt21.github.io/engineering-delivery-playbook/). It contains no proprietary company code, tooling, or data.

## License

[MIT](LICENSE)
