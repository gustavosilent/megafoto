# 06 · Stadium navigation

M4 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a fan I want to jump to a familiar stand even with incomplete ticket details.

## Behavior

Map available sectors to versioned regions. Add expandable minimap, current viewport, tier and optional gate/block lookup. Cluster pins at wide zoom with accessible expansion.

Suggested copy — **Onde tu estava?**

## Acceptance tests

- [ ] Known ticket input reaches a verified landmark. No full ticket upload or retention.
- [ ] Unavailable sections are labeled. Unknown block keeps manual search available.
- [ ] Pan, zoom and rotate keep the viewport aligned. Cluster counts preserve visible totals.
- [ ] Cluster activation never intercepts placement. Compare dense marker performance with M0.

## Measurement

`sector_selected`, `zoom_threshold_reached`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/06-stadium-navigation.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
