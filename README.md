# Engineering Delivery Playbook

[![CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml/badge.svg)](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml)

This is the delivery system I run, backed by a custom API-first delivery tracker I built to enforce it in software. It manages people and AI tools the same way: written specs, automated quality gates, recorded proof of behavior, and human approval at the points that matter.

Autonomous AI assistants such as Grok Bot and cloud coding agents work as accountable individual contributors. They are taught the tracker's API rules, and the API enforces the gates. Reliable gates make delivery data a given, which leaves more room for communication.

---

## The problem

AI coding tools produce more code, faster. Without a process change, that mostly produces:

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/problem-pr-bloat-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/problem-pr-bloat-light.png"><img alt="PR bloat: large, noisy diffs that arrive faster than anyone can read them." src="docs/cards/problem-pr-bloat-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/problem-reviewer-fatigue-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/problem-reviewer-fatigue-light.png"><img alt="Reviewer fatigue: one review has to judge both “is this the right behavior?” and “is this sound code?”" src="docs/cards/problem-reviewer-fatigue-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/problem-unclear-intent-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/problem-unclear-intent-light.png"><img alt="Unclear intent: with no written spec, nobody, human or AI, knows what “done” means." src="docs/cards/problem-unclear-intent-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/problem-late-discovery-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/problem-late-discovery-light.png"><img alt="Late discovery: functional problems surface in review or after merge, when they cost the most." src="docs/cards/problem-late-discovery-light.png" width="206"></picture>
</p>

Faster generation moves the bottleneck to specification, verification, and review. This playbook puts structure there.

## The lifecycle

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/lead-01-corner-digit-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/lead-01-corner-digit-light.png"><img alt="1 Spec before code: if the acceptance criteria aren't written, the work isn't ready to start." src="docs/cards/lead-01-corner-digit-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/lead-02-corner-digit-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/lead-02-corner-digit-light.png"><img alt="2 Automated vetting: once code is written, CI, security scans and API gates check it before anyone spends review time on behavior." src="docs/cards/lead-02-corner-digit-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/lead-03-corner-digit-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/lead-03-corner-digit-light.png"><img alt="3 Prove it works: a short recorded Prove-It shows the feature doing what the spec asked, and a person approves the behavior." src="docs/cards/lead-03-corner-digit-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/lead-04-code-review-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/lead-04-code-review-light.png"><img alt="4 Code review: with behavior approved, review focuses on whether the code is secure, well built and well tested." src="docs/cards/lead-04-code-review-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/lead-05-corner-digit-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/lead-05-corner-digit-light.png"><img alt="5 Ship it: merged code is proven again on the live dev app, then released to production through the same gates." src="docs/cards/lead-05-corner-digit-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/lead-close-corner-label-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/lead-close-corner-label-light.png"><img alt="Always, close the gap: when a bug gets through, add or tighten the check that would have caught it." src="docs/cards/lead-close-corner-label-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/lead-keep-corner-label-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/lead-keep-corner-label-light.png"><img alt="Always, keep people talking: feedback early, often and from the source, in the spec, the build, the approval, from users and stakeholders." src="docs/cards/lead-keep-corner-label-light.png" width="206"></picture>
</p>

<sub>Work moves forward only when the gate in front of it passes. A failure goes back to implementation, not forward with a note.</sub>

### Why Prove-It comes before code review

Review pain usually comes from mixing two questions. Answer each one with the right evidence and the right person:

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/compare-prove-it-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/compare-prove-it-light.png"><img alt="3 Prove it works: “Does it do what we asked?” Answered by the product owner or requester, a human. Evidence: watching a short narrated recording." src="docs/cards/compare-prove-it-light.png" width="320"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/compare-code-review-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/compare-code-review-light.png"><img alt="4 Code review: “Is it safe, maintainable, and well tested?” Answered by a reviewer, a human or an AI agent. Evidence: reading the code for architecture, security, and test depth." src="docs/cards/compare-code-review-light.png" width="320"></picture>
</p>

Code review starts only after the behavior is approved.

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/why-caught-early-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/why-caught-early-light.png"><img alt="Caught early: wrong behavior is caught before anyone reads code." src="docs/cards/why-caught-early-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/why-behavior-approved-first-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/why-behavior-approved-first-light.png"><img alt="Behavior approved first: code review starts only after the behavior is approved, so reviewers can focus on the code." src="docs/cards/why-behavior-approved-first-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/why-anyone-can-weigh-in-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/why-anyone-can-weigh-in-light.png"><img alt="Anyone can weigh in: stakeholders watch a short video, then approve it or send feedback that goes straight into rework." src="docs/cards/why-anyone-can-weigh-in-light.png" width="206"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/why-kept-on-the-ticket-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/why-kept-on-the-ticket-light.png"><img alt="Kept on the ticket: the recording stays on the ticket as a record of the behavior that was approved." src="docs/cards/why-kept-on-the-ticket-light.png" width="206"></picture>
</p>

<sub>A recording supplements automated tests. It does not replace them.</sub>

## The delivery tracker: RadDash

A written process depends on people remembering it. To enforce this playbook in production, I designed and built **RadDash**, a custom API-first delivery tracker. It holds each ticket's lane, linked pull request, verification artifacts, and audit trail, and exposes all of it through a REST API. People and AI agents work through the same API, so a gate is a precondition the system checks.

I built it for a team of four engineers including me, plus a product designer. It works anywhere from fully human-led to maximum AI automation, with the same gates either way.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/tracker-agent-architecture-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/diagrams/tracker-agent-architecture-light.png">
  <img alt="Architecture: humans set specs and approve; the custom API-first tracker enforces lane gates, emits typed webhooks, stores artifacts, and keeps an audit trail; AI agents pick up work via webhooks and request lane moves" src="docs/diagrams/tracker-agent-architecture-light.png" width="100%">
</picture>

**Engineering highlights**

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/highlight-gates-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/highlight-gates-light.png"><img alt="Enforcement, API state-machine gates: hard preconditions at the API layer block invalid lane jumps from the UI, scripts, or AI agents alike." src="docs/cards/highlight-gates-light.png" width="276"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/highlight-webhooks-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/highlight-webhooks-light.png"><img alt="Automation, idempotent webhooks: typed events trigger reviews, rework, and dev checks while actor tracking prevents bot self-trigger loops." src="docs/cards/highlight-webhooks-light.png" width="276"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/highlight-audit-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/highlight-audit-light.png"><img alt="Observability, single-pane audit trail: linked PRs, merge SHAs, CI status, captioned Prove-It videos, and transition logs live on one ticket." src="docs/cards/highlight-audit-light.png" width="276"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/highlight-in-house-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/highlight-in-house-light.png"><img alt="Extensibility, owned in-house: every recurring delivery bottleneck turns into a new API guard, metric, or automated workflow." src="docs/cards/highlight-in-house-light.png" width="276"></picture>
</p>

RadDash's production repo is private. Its architecture repo covers the system architecture, a sanitized UI walkthrough, and four tested TypeScript code patterns. <sub>The conceptual contract is in [`templates/tracker-webhook-contract.md`](templates/tracker-webhook-contract.md).</sub>

<p>
<a href="https://github.com/psalt21/raddash-architecture"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/start-raddash-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/start-raddash-light.png"><img alt="Architecture: RadDash Architecture. The API-first tracker that enforces the playbook: lane gates, captioned Prove-It videos, bot vs. human time, and webhook-driven agents. See the architecture." src="docs/cards/start-raddash-light.png" width="276"></picture></a>
</p>

## Managing AI tools like engineers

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

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/rules-build-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/rules-build-light.png"><img alt="Build, before and during the build: No spec, no build. No written acceptance criteria, no work. One spec, one small change. If a PR is hard to review, split it. Authors own AI output. Read it, run it, and be able to explain it." src="docs/cards/rules-build-light.png" width="300"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/rules-verify-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/rules-verify-light.png"><img alt="Verify, verification and review: Automated checks first. Humans review after the automated gates pass. Verify behavior, then review code. Watch the proof before reading the diff. Reviews check quality, not scope. Scope changes go back to the spec. Fixes land on the same PR. Rework keeps its context and approvals." src="docs/cards/rules-verify-light.png" width="300"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/rules-ship-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/rules-ship-light.png"><img alt="Ship, shipping and learning: Humans gate releases. Automation prepares; a person approves. Record decisions where work lives. Specs, approvals, and videos link from the ticket. Close the gap. When a bug gets through, add or tighten the check that would have caught it." src="docs/cards/rules-ship-light.png" width="300"></picture>
</p>

## Why the human side matters more now

With AI-assisted development and a gated process, metrics are easy to get, so the bottleneck moves to communication. Lead time, rework rate, and proof of behavior come from the system instead of from chasing people for updates. That leaves more room than ever to deal with unclear intent, missed handoffs, and unspoken concerns.

## Templates

<p>
<a href="templates/feature-spec.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/template-feature-spec-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/template-feature-spec-light.png"><img alt="Template: Feature spec. A spec both humans and AI agents can act on. Open template." src="docs/cards/template-feature-spec-light.png" width="206"></picture></a>
<a href="templates/prove-it-checklist.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/template-prove-it-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/template-prove-it-light.png"><img alt="Template: Prove-It checklist. Recording and approving visual verification. Open template." src="docs/cards/template-prove-it-light.png" width="206"></picture></a>
<a href="templates/pr-review-gates.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/template-review-gates-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/template-review-gates-light.png"><img alt="Template: PR review gates. Automated and human review gates for a PR. Open template." src="docs/cards/template-review-gates-light.png" width="206"></picture></a>
<a href="templates/tracker-webhook-contract.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/template-webhook-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/template-webhook-light.png"><img alt="Template: Webhook contract. Webhook payloads, handler flow, and API gate checks. Open template." src="docs/cards/template-webhook-light.png" width="206"></picture></a>
</p>

## Reference implementation

[`examples/gate-engine/`](examples/gate-engine/) is a small TypeScript implementation of the gate rules, with unit tests run in [CI](https://github.com/psalt21/engineering-delivery-playbook/actions/workflows/ci.yml). It covers the typed lane state machine, structured `PRECONDITION_FAILED` and `UNAUTHORIZED_ACTOR` rejections, and webhook idempotency with self-trigger loop prevention.

## When to bend the rules

No process fits every situation. These are the exceptions I plan for, and the guardrails that keep them from becoming loopholes:

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/tradeoff-backend-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/tradeoff-backend-light.png"><img alt="Backend-only changes, evidence that fits the change: a pure migration, refactor, or API-only fix doesn't need a recorded UI walkthrough. The Prove-It gate accepts automated test output, API traces, or query plans as evidence instead." src="docs/cards/tradeoff-backend-light.png" width="276"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/tradeoff-hotfix-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/tradeoff-hotfix-light.png"><img alt="Emergency hotfixes, break-glass path: an outage can't always wait for the full lifecycle. An on-call engineer can ship right away, and the ticket is flagged for mandatory code review and regression tests within 24 hours." src="docs/cards/tradeoff-hotfix-light.png" width="276"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/cards/tradeoff-self-grading-dark.png"><source media="(prefers-color-scheme: light)" srcset="docs/cards/tradeoff-self-grading-light.png"><img alt="AI self-grading, separate builder and approver: the agent session that wrote the code never approves its own review or QA gate. Builder, reviewer, and QA roles stay separate, with human sign-off at every irreversible step." src="docs/cards/tradeoff-self-grading-light.png" width="276"></picture>
</p>

## Adapting this

Small teams can merge stages. Regulated environments may add gates such as formal security sign-off. What carries over: each gate answers one question and is owned by whoever is best placed to answer it.

<sub>This repository contains the process, reusable templates, and a small, sanitized TypeScript [reference implementation of the gate engine](examples/gate-engine/). It contains no proprietary company code, tooling, or data.</sub>

## License

[MIT](LICENSE)
