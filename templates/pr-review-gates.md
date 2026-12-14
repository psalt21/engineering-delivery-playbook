# PR Review Gates

Gates run in order. Do not request human review until the automated gates pass and behavior has been approved.

## Gate 0: PR hygiene (author)

- [ ] Linked to an approved spec or ticket.
- [ ] Small and focused; unrelated changes are split out.
- [ ] Description explains what changed and why, and how to test it.
- [ ] Author has read the full diff, including AI-generated code.

## Gate 1: Automated checks (required)

- [ ] Build succeeds.
- [ ] Lint and type-check pass.
- [ ] Unit and integration tests pass.
- [ ] Tests added or updated for changed behavior and nearby untested code in touched files.
- [ ] Dependency vulnerability scan has no new high-severity findings.
- [ ] Secret scan is clean.
- [ ] Static security analysis has no new high-severity findings.
- [ ] Migrations apply cleanly forward (and have a rollback plan).

## Gate 2: Behavior sign-off

- [ ] Prove-It recording attached (see [`prove-it-checklist.md`](prove-it-checklist.md)).
- [ ] Product owner or requester approved the behavior.

## Gate 3: Human code review

Behavior is already approved. Do not re-open requirements here.

**Security**
- [ ] Input is validated and output is encoded where needed.
- [ ] Authentication and authorization are enforced on every new path.
- [ ] No secrets, tokens, or personal data in code, logs, or fixtures.
- [ ] Queries are parameterized; no injection surfaces.
- [ ] New dependencies are justified and trustworthy.

**Quality**
- [ ] Code is readable and follows team conventions.
- [ ] No dead code, unexplained complexity, or copy-pasted blocks.
- [ ] Errors are handled and surfaced appropriately.
- [ ] Performance risks (N+1 queries, unbounded loops, large payloads) considered.
- [ ] Logging and observability are adequate.

**Tests**
- [ ] Tests assert behavior, not implementation details.
- [ ] Edge cases from the spec are covered.
- [ ] Failure paths are tested.

## Gate 4: Merge and release

- [ ] All review comments resolved; required approvals present.
- [ ] Fixes were made on this PR, not deferred to a follow-up without a ticket.
- [ ] Release includes only changes that have cleared every gate.
- [ ] Rollback path is documented.
- [ ] After merge to dev, the change is proven again on the live dev app.
- [ ] Post-deploy check completed in the target environment.

## Reviewer notes

- Comment on code, not on scope. Scope changes go back to the spec.
- Prefer concrete suggestions over open-ended objections.
- Mark each comment as blocking or non-blocking.
