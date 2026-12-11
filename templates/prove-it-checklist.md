# Prove-It Checklist

A Prove-It is a short screen recording showing a change working against its spec. It exists so a person can approve *behavior* before anyone reviews *code*.

## Before recording

- [ ] The spec and its acceptance criteria are linked.
- [ ] Automated checks are green on the branch.
- [ ] The change runs in a realistic environment (not a mock-only setup).
- [ ] Test data is prepared and contains no real customer or personal data.
- [ ] Notifications, tokens, and unrelated tabs are closed; no secrets are visible on screen.

## What the recording must show

- [ ] Each acceptance criterion, in order, with the starting state visible.
- [ ] The result of each action (not only the click).
- [ ] At least one relevant error or edge case from the spec.
- [ ] Permissions behavior, if the change touches access.
- [ ] The result persisting after a reload or revisit, where data is saved.
- [ ] Any layout the spec calls out (for example, mobile and desktop).

## Recording standards

- [ ] Short: ideally under five minutes; one recording per spec.
- [ ] Readable: full window visible, captions or narration naming what is being shown.
- [ ] Honest: no cuts that hide failures or waiting on a broken step.
- [ ] Environment is identified on screen or in the caption (local, dev, staging).

## Attaching and approving

- [ ] The recording is attached to the ticket or PR.
- [ ] Links to the exact pages, endpoints, or screens shown are included under the video.
- [ ] A short written summary lists which criteria were demonstrated.
- [ ] The approver (product owner or requester) responds with approve or rework, and the decision is recorded.

## Outcomes

| Result | Next step |
| --- | --- |
| Approved | Move to human code review |
| Rework needed | Return to implementation; record again after changes |
| Spec was wrong | Update the spec, get it re-approved, then re-implement |

## Not a substitute for

Automated tests, security review, or code review. It confirms the behavior is right; it doesn't prove the code is safe or maintainable.
