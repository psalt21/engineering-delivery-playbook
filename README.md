# Engineering Delivery Playbook

A spec-driven, AI-assisted software delivery workflow with automated QA and security gates, visual "Prove-It" verification, and explicit human approval points.

This is a process document with reusable templates. It contains no company code, tooling, or data.

---

## The problem

Teams adopt AI coding tools and get more code, faster. What they often don't get is more *shipped, working software*, because the process around the code didn't change:

- **PR bloat.** Larger, noisier diffs arrive faster than anyone can read them.
- **Reviewer fatigue.** Reviewers are asked to judge "does it do the right thing?" and "is the code sound?" in the same pass, on code they didn't write and the author may not fully have read.
- **Unclear intent.** Without a written spec, neither the AI nor the reviewer knows what "done" means, so review turns into a debate about requirements.
- **Late discovery.** Functional problems surface during code review or after merge, when they are most expensive to fix.

Faster generation moves the bottleneck to specification, verification, and review. This playbook is a way to put structure there.

## Workflow

```mermaid
flowchart LR
    A["Spec & Discovery"] --> B["AI-Assisted Implementation"]
    B --> C["Automated CI + QA/Security Gates"]
    C --> D["Visual Prove-It Verification<br/>(before code review)"]
    D --> E["Human Code Review"]
    E --> F["Gated Release"]

    D -. "behavior wrong" .-> B
    E -. "changes requested" .-> B
    C -. "checks fail" .-> B
```

Work only moves forward when the gate in front of it passes. Failures loop back to implementation, not forward with a note.

## Stages

### 1. Spec & Discovery
Write down what will be delivered before anyone (human or AI) writes code: the problem, the users, acceptance criteria, edge cases, and what is explicitly out of scope. A good spec is readable by a person and unambiguous enough for an AI agent to implement against.

- Template: [`templates/feature-spec.md`](templates/feature-spec.md)
- **Exit gate:** a human has approved the spec, and acceptance criteria are testable.

### 2. AI-Assisted Implementation
An AI agent (or an engineer using one) implements against the spec in a small, focused branch. The spec is the input; the pull request is linked back to it.

- Keep each change small and scoped to one spec.
- The author is responsible for the output. "The AI wrote it" is not a review exemption.
- **Exit gate:** the change builds, runs locally, and the author has read the diff.

### 3. Automated CI + QA/Security Gates
Everything a machine can check should be checked by a machine before a person spends time.

- Build, lint, type-check, and unit/integration tests.
- Dependency and secret scanning; static security analysis.
- Coverage expectations for changed code.
- **Exit gate:** all required checks are green. No manual overrides without a written reason.

### 4. Visual "Prove-It" Verification (before code review)
The author records a short screen capture of the change working against the acceptance criteria, then attaches it to the ticket or PR. The product owner or requester watches it and signs off on *behavior*.

- Checklist: [`templates/prove-it-checklist.md`](templates/prove-it-checklist.md)
- **Exit gate:** a human has confirmed the behavior matches the spec.

### 5. Human Code Review
With behavior already approved, the reviewer's job is narrower and easier: security, code quality, maintainability, test thoroughness, and team standards. They do not re-litigate requirements.

- Checklist: [`templates/pr-review-gates.md`](templates/pr-review-gates.md)
- **Exit gate:** at least one approving review; all comments resolved.

### 6. Gated Release
Release only when everything intended for the release has passed the earlier gates.

- Ship the full approved set together rather than cherry-picking partially verified work.
- Keep a documented rollback path.
- Confirm the change in the target environment after deploy.

## Why Prove-It comes before code review

Most review pain comes from mixing two different questions:

| Question | Who is best placed to answer | Best evidence |
| --- | --- | --- |
| Does it do what we asked? | Product owner / requester | Watching it work |
| Is it safe, maintainable, and well tested? | Engineer / reviewer | Reading the code |

Putting behavior sign-off first has practical benefits:

- **Wrong behavior is caught before anyone reads code.** If the feature is wrong, the code review would have been wasted.
- **Reviewers get to assume the "what" is settled.** They can focus on the "how" and don't need to reverse-engineer intent from a diff.
- **Non-engineers can participate.** A two-minute video is reviewable by someone who never opens the repository.
- **It leaves an audit trail.** There is a durable record of what was shown and who approved it.
- **It keeps authors honest.** It is hard to record a video of something that doesn't work.

A recording supplements automated tests; it does not replace them.

## Operating rules

1. **No spec, no build.** Work without written acceptance criteria doesn't start.
2. **One spec, one small change.** If a PR is hard to review, split it.
3. **Machines first.** Humans review only after automated gates pass.
4. **Verify behavior, then review code.** Don't ask for code review on something nobody has seen work.
5. **Authors own AI output.** Read it, run it, and be able to explain it.
6. **Reviews check quality, not scope.** Scope changes go back to the spec, not into PR comments.
7. **Fixes land on the same PR.** Rework stays attached to its original context and approvals.
8. **Release is gated by humans.** Automation prepares the release; a person approves it.
9. **Record decisions where the work lives.** Specs, approvals, and videos are linked from the ticket or PR.
10. **Improve the process from failures.** When a defect escapes, ask which gate should have caught it and tighten that gate.

## Templates

| Template | Use it for |
| --- | --- |
| [`templates/feature-spec.md`](templates/feature-spec.md) | Writing a spec that humans and AI agents can both act on |
| [`templates/prove-it-checklist.md`](templates/prove-it-checklist.md) | Recording and approving visual verification |
| [`templates/pr-review-gates.md`](templates/pr-review-gates.md) | Automated and human review gates for a PR |

## Adapting this

Treat it as a starting point. Small teams can merge stages; regulated environments may add gates (for example, formal security sign-off or change-approval records). The principle that carries over is that each gate should answer exactly one question and be owned by whoever is best placed to answer it.

## License

[MIT](LICENSE)
