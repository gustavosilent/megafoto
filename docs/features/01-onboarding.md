# 01 · First visit

M1 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a first-time visitor I want to understand the panorama without losing control of it.

## Behavior

Show one dismissible hint after the viewer is usable. Offer sector selection and free exploration. Remember dismissal locally per version where available.

Suggested copy — **Me encontrar**

## Acceptance tests

- [ ] Cold direct entry offers help once. Returning visits skip it.
- [ ] Invitation and public tag links always take precedence over intro camera motion.
- [ ] With storage disabled or reduced motion enabled the viewer still opens and accepts input.

## Measurement

`panorama_ready`, `intro_skipped`, `first_interaction`, `sector_selected`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/01-onboarding.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
