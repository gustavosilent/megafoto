# Implementation plan

Work in reviewable slices. Estimates are planning ranges from the original discussion and must be revised after M0. The order below resolves cross-feature dependencies.

| Slice | Work and dependency | Exit evidence |
|---|---|---|
| M0 | Trace viewer, persistence, sharing, scripts and CI. Establish local fixture and baseline. | Audit with paths, reproduction, known failures and revised estimates |
| M1a | After M0 isolate existing pins from placement in feature 02. Preserve gestures. | Regression test fails before fix and passes after, or record proof already handled |
| M1b | Instrument viewer and tag events using approved existing telemetry or a local adapter. | Event payload and deduplication tests |
| M1c | Finish 02. Check storage before optional recado, use point-based sector lookup where verified. | Retry, validation, owner and position tests |
| M1d | Add 01 after verifying direct-link precedence. | Direct, return and referred journeys |
| M2a | Build 04 resolver and compatibility fixtures. | Cold links and metadata verified |
| M2b | Build 03 invitation lifecycle and privacy controls over resolver. | Atomic claim, expiry, abuse and attribution tests |
| M3 | Implement 05, then enrich public previews in 04. | Golden crops and controlled cache invalidation |
| M4 | Implement 06. Reuse M1c region definitions. | Landmark checks and dense benchmark |
| M5a | Implement 09 then 08 with verified ownership. | Cross-match and revocation tests |
| M5b | Deliver 07 and 10 separately after moderation review. | No false attendance or unauthorized reuse |

## First change in detail

1. Locate the viewer mode, pin layer, card handler and coordinate picker. Create a deterministic local match with a pinned point and nearby unmarked point.
2. Enter placement and tap the pin center. Assert no other card opens and the target remains selectable. Test a drag across the marker separately.
3. Put the guard at the existing interaction boundary. Preserve underlying canvas input and keyboard behavior. Avoid a blanket pointer-events rule on the entire viewer.
4. Cancel and retest ordinary pin activation with pins initially shown and hidden. Verify no writes occur until explicit submission.
5. Keep unrelated form, design and analytics changes outside this diff. Roll back by reverting this isolated interaction change if ordinary browsing regresses.

## Release management

Group M1 into conversion, M2–M4 into acquisition and discovery, M5 into retention. Original rough ranges were 1–2, 2–4 and 4–8 sprints respectively. No capacity or source estimate has been verified. Reuse existing flags where useful. For migrations expand first, support old readers, validate on a fixture copy and defer destructive cleanup. Preserve the resolver when rolling back new link creation. See [testing](TESTING.md).

## M7 · GREMIO360

| Slice | Implementation | Acceptance evidence |
|---|---|---|
| M7a | Nuxt tokens, Tailwind families, dev and QA gallery | Isolated build, route check |
| M7b | Fourteen G3 primitives | Component inventory in DESIGN-SYSTEM.md |
| M7c | Independent score, horizontal tools, compact stats | Chromium widths and alignment assertions |
| M7d | Supporter surfaces, search and poster dialogs | Placement, engagement, QR and sharing journeys |
| M7e | Admin actions, fields and panels | Local login and five tabs |
| M7f | Keyboard focus, motion, safe insets and landscape | Focus return and click checks |
| M7g | Local regression evidence | Active until remaining checks in PROGRESS.md pass |
