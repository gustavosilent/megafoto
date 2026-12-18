# 02 · Accurate self-tagging

M1 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a fan near another pin I want to select my own spot and correct it before publishing.

## Behavior

Start with placement interception only. Then add adjustable preview, optional message, validated name or nickname and sector suggestion from the selected point. Check server validation and storage before relaxing fields. Keep sector editable.

Suggested copy — **Ajustar posição**

## Acceptance tests

- [ ] A tap over a marker during placement never opens the other card. In browse mode it still opens.
- [ ] Drag, pinch, keyboard and cancel leave no accidental tag. Restore the original pin toggle after exit.
- [ ] Unknown sector prompts selection without silently assigning Norte. A manual correction survives retry.
- [ ] A blank recado saves once. Failed requests preserve the draft. Double submit creates one tag.
- [ ] Show public visibility before save and provide owner removal and reporting.

## Measurement

`tag_started`, `tag_position_selected`, `tag_submitted`, `tag_abandoned`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/02-tagging.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
