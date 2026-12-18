# M0 technical audit · 5ba9ffe

See [architecture](ARCHITECTURE.md) for source paths and contracts. Existing handoff changes were present on feat/product-evolution. Node v25.9.0, npm 11.12.1, package-lock v3, installed node_modules. No runtime pin, checked-in CI, test runner, lint or test script found. Baseline `npm run typecheck` and `npm run build` passed (Nuxt 3.21.11, Nitro node-server). dev, preview and generate are serving or output tasks. No DB scripts or deployment run.

## Findings in priority order

| Risk and source | Reproduction and outcome | Smallest correction, test and rollback |
|---|---|---|
| High, confirmed M1a · components/GigapixelViewer.vue:91–106, UserTag.vue:264–272 | Close fixture card, select Marcar minha presença and tap button center (708,438 at 1440×900). pointer-events-auto and click.stop opened one card and zero forms. The OSD quick-click handler never gets the tap. MatchExperience.vue:254–270 can also focus after entry via timer. | Suspend only marker input and cancel pending focus on entry. Test the same point, adjacent point, drag, keyboard and both visibility states. Revert viewer changes if browse fails. |
| High, confirmed M2a · shared/growth.ts:32–40, MatchExperience:254, server/api/tags/index.get.ts:47–50 | With B featured, cold /?tag=test-200-0 returned 200 without A's card. /test-200?tag=test-200-0 opened A. Draft /test-1 returned 404. Missing IDs can fall through to an unrelated first tag. GET defaults to 500, max 2000. | Resolve public IDs across matches before default selection and emit slug links. Test removed and older IDs plus initial HTML. Keep legacy reader on rollback. |
| High before measurement · plugins/gtag.client.ts:34–50, composables/useAnalytics.ts:9–30, useGigapixel:401 | With GA enabled page views include full location and tag form events include coordinates. No consent gate or event ID dedup found in these paths. server/api/stats/visit.post.ts:19–48 uses a 30-minute cookie, no referral attribution or human verification. | M1b allowlist and redact before enabling events. Test retries, query stripping and disabled telemetry. Disable measurement ID on rollback. |
| High potential duplicate · server/api/tags/create.post.ts:52–80, server/database/schema.ts:69–76 | Concurrent requests could pass separate owner checks. Index is nonunique. Sequential duplicates have a 409 path. Race untested. | M1c test parallel requests and lost responses, review existing duplicates before adding atomic enforcement. Keep compatible reads and revert writer first. |
| Medium · components/TagForm.vue:35–78, MatchExperience:122–161, shared/growth.ts:7–27 | Pan without using sector arrows. Central is a navigation waypoint, form infers nearest wrapped x or defaults to first label, submitted text persists. Exact walkthrough point unknown. | M1c verify regions, prompt on ambiguity, test seam and manual retry. Revert suggestions independently. |
| Medium · TagForm:95–106, server/utils/validators.ts create/update, tags/create.post:33–38, schema:69 | Blank recado fails client, Zod and sanitized checks. Column requires non-null text. Owner removal exists (tags/[id].delete.ts:15–39), no public report flow found. | M1c test empty string through old/new readers, edit, moderation and non-owner denial. Relax server before UI, roll UI back first. |

## Local evidence and limits

Temporary scripts `node /private/tmp/g360-pw/base.mjs` (expected assertion failure before fix) and `node /private/tmp/g360-pw/audit.mjs > /private/tmp/m0-perf.log` ran built Nitro on loopback with fresh temporary cwd, no DB credentials, external requests blocked. POST /api/tags/create returned 201, a separate GET by match found the same ID as non-owner. Audit used same-opponent synthetic matches, hidden match and synthetic tile responses. h3 warned about long statusMessage on missing route. No external messages or analytics sent.

Headless Chromium 159 on local Mac arm64, touch emulation 390×844, unthrottled, session splash skipped. Five fresh contexts per density with same-page warm navigation each. Medians (min–max). Ready proxy is navigation to OSD canvas and first completed tile request. Action measures Playwright CTA click through visible cancel. CDP encoded bytes through action. No tile HTTP errors or animation frame intervals above 50 ms observed in that window.

| Stored / rendered | Cold or warm | Ready ms | Action ms | Bytes |
|---|---|---|---|---|
| 0 / 0 | cold | 75 (74–76) | 37 (36–42) | 800357 (800357–800359) |
| 0 / 0 | warm | 46 (44–60) | 36 (35–36) | 46856 (46854–46856) |
| 200 / 200 | cold | 80 (79–86) | 34 (32–45) | 835797 (835791–836235) |
| 200 / 200 | warm | 53 (52–55) | 35 (34–37) | 82291 (82284–82294) |
| 2000 / 500 | cold | 105 (104–107) | 45 (43–48) | 890333 (890321–890337) |
| 2000 / 500 | warm | 75 (74–96) | 36 (34–48) | 136387 (136371–136387) |

Tiny placeholder tiles understate transfer and decode costs. Full 2000 visible markers, real photographic readiness, sustained gesture performance, landmark round trips, physical devices, real DB concurrency, removed-tag and expired-invite fixtures remain unverified. No invitation model yet.
