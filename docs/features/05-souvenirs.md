# 05 · Match souvenirs

M3 · [Delivery order](../IMPLEMENTATION-PLAN.md)

As a tagged supporter I want a photograph worth keeping and sharing.

## Behavior

Offer clean crop and branded card. Render from appropriate source tiles with bounded memory. Include match, date, opt-in display name and a public link QR only where authorized. Reuse current assets and sponsor permissions.

Suggested copy — **Baixar minha foto**

## Acceptance tests

- [ ] Export Story 1080×1920, feed 1080×1350, square 1080×1080, preview 1200×630 and optional wallpaper 1440×2560.
- [ ] Test corners, wrap seam, long accented names and duplicate requests. Keep faces clear of overlays.
- [ ] Failure retains ordinary sharing. On removal stop serving controlled derivatives and purge caches.
- [ ] Verify QR destination, export dimensions and actual downloaded image on a phone.

## Measurement

`souvenir_generated`, `souvenir_downloaded`. Follow [event rules](../ANALYTICS.md) and [test matrix](../TESTING.md).

## Codex execution prompt

Read AGENTS.md, docs/PROGRESS.md and docs/features/05-souvenirs.md. Verify dependencies in the implementation plan. Implement the next unfinished slice of this feature only. Cover its acceptance cases with local fixtures, run relevant checks and record evidence and remaining cases. Preserve existing behavior outside the slice.
