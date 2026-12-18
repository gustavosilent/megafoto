# Implementation plan

Work in reviewable slices. See [M0 evidence](TECHNICAL-AUDIT.md) before changing contracts. The order below resolves cross-feature dependencies.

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

Group M1 into conversion, M2–M4 into acquisition and discovery, M5 into retention. M0 estimates in engineering days, excluding approvals and physical QA, assume one engineer. Allow 1 for M1a (isolate UserTag and delayed focus), 2–4 for M1b (sanitize existing GA paths before adding events), 5–9 for M1c (owner uniqueness, editable sector and comment validation), 2–3 for M1d (reuse splash). Allow 4–7 for M2a (resolve legacy root links beyond the first 500), 8–15 for M2b (new atomic lifecycle), 6–10 for M3 (reuse poster renderer), 5–10 for M4 (needs surveyed regions and uncapped profiling), 10–20 for M5a (existing archive, new identity) and 10–20 for M5b (moderation and consent design outstanding). Reuse existing flags where useful. For migrations expand first, support old readers, validate on a fixture copy and defer destructive cleanup. Preserve the resolver when rolling back new link creation. See [testing](TESTING.md).

## M6 · Approved product refinement before release

1. M6a — Audit each new feature against its specification. Trace supporter and admin workflows, document lifecycle and permissions, reproduce gaps with fixtures and prioritize findings.
2. M6b — Improve Passaporte saving, sign-in, recovery and collection usability. Preserve existing links and private access.
3. M6c — Support multiple challenges per match, visual target selection, clues, preview, publication, ordering and per-challenge progress. Preserve legacy targets.
4. M6d — Review typography, controls, responsive layouts and accessibility across new features.
5. M6e — Run end-to-end regression and release validation, recording outstanding device checks separately.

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
