# 04 · Stable sharing destinations

M2 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a recipient I want the correct match and fan to appear immediately.

## Behavior

Trace old URLs first. Resolve stable game and public presence before choosing the homepage default. Render metadata in initial HTML. Keep copy and WhatsApp fallbacks, using an explicit click.

Suggested copy — **Também estava no jogo**

## Acceptance tests

- [ ] A cold link resolves after changing the default game. Old formats remain valid.
- [ ] Removed content falls back to safe match context. Private links reveal no coordinates or name in metadata.
- [ ] Canceling native share shows no success. Clipboard rejection exposes selectable text.
- [ ] Inspect the actual copied URL and open in a clean session. A crawler does not count as a referral.

## Measurement

`share_clicked`, `shared_link_opened`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/04-sharing.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
