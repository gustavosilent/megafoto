# 09 · Match archive

M5 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a supporter I want to revisit earlier games when the homepage changes.

## Behavior

List published matches by date with opponent, stadium and lightweight thumbnails. Reuse stable match routes and preserve list filters on back.

Suggested copy — **Jogos anteriores**

## Acceptance tests

- [ ] Two games against the same team resolve independently.
- [ ] Unpublished entries remain hidden. Missing images have readable fallbacks.
- [ ] Only the selected panorama loads. Changing featured game leaves historical links intact.

## Measurement

`archive_opened`, `panorama_opened`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/09-archive.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
