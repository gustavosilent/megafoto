# 03 · Achei um amigo

M2 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a supporter I want to send a friend a private location and let them decide whether to appear publicly.

## Behavior

Allow entry after save or from browse. Choose coordinates, preview, generate a scoped opaque expiring link and open a user-driven share chooser. Reuse the match resolver from feature 04. Show a generic unfurl. Require explicit publication after Sou eu.

Suggested copy — **Encontrar um amigo**

## Acceptance tests

- [ ] A fresh recipient opens at the chosen point without onboarding, even after match rotation.
- [ ] Link creation alone adds no public pin. Crawler GET requests never consume invitations.
- [ ] Decline and expiry expose no identity. A recipient can report, explore or leave.
- [ ] Two concurrent confirmations create at most one claim. Retry after network loss recovers the outcome.
- [ ] Confirmed recipient can start the next invitation. Never send automatically or read contacts.

## Measurement

`friend_invitation_created`, `shared_link_opened`, `referred_tag_created`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/03-friend-invitations.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
