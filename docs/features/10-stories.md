# 10 · Histórias da arquibancada

M5 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a supporter I want to discover personal stories and choose whether mine is featured.

## Behavior

Curate explicitly opted-in messages by category. Open approved tag in the correct panorama. Offer lightweight reactions only after moderation is available.

Suggested copy — **Histórias da arquibancada**

## Acceptance tests

- [ ] A public tag alone never grants editorial reuse. Withdrawal removes an approved story.
- [ ] Untrusted text renders as text. Reports enter the existing moderation route.
- [ ] Repeated reactions are deduplicated and rate limited. No public comment thread.

## Measurement

`story_opened`, `reaction_saved`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/10-stories.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.

## Hearts

Approved, unreported stories share a heart and count between the story list and pin card. A filled heart means this browser has reacted. Each actor counts once. Positive counts also appear on individual markers. The engagement response contains no actor hashes. Reporting, editing or withdrawing removes the public heart while the story is ineligible.

## Reversible hearts and search

Tap the same heart on a story or pin card to add or remove your own reaction. The API accepts explicit react and unreact actions so retries cannot reverse a previous request. Only additions emit reaction_saved. No schema change.

Open **Histórias da arquibancada → Buscar torcedor** to search the existing match pins, including those without a story. Search stays available while the feed loads, when empty and after a load error. **Ver na foto** opens the pin card. Non-owners can report the pin there using **Denunciar marcação**. The stories list has no separate report button.
