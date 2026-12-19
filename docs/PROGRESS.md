# Implementation tracker

Validation here means local fixture evidence. No slice is released. Update after each slice. Values are queued, active, blocked, validated and released. Validated requires evidence. Released requires actual deployment confirmation.

| Slice | State | Branch or PR | Checks and evidence | Remaining work |
|---|---|---|---|---|
| M0 | validated | feat/product-evolution | [Audit at 5ba9ffe](TECHNICAL-AUDIT.md), baseline typecheck/build, local API and Chromium | Density retested in M4. Physical QA outstanding. |
| M1a | validated | feat/product-evolution | tests/placement.mjs failed on 5ba9ffe, passed locally after fix | Physical devices and Safari outstanding. No release. |
| M1b | validated | feat/product-evolution | Local adapter and payload tests below | External consent integration and scale calibration pending. |
| M1c | validated | feat/product-evolution | Local form and API fixtures below | Review owner index before rollout. |
| M1d | validated | feat/product-evolution | tests/onboarding.mjs | Physical device QA pending. |
| M2a | validated | feat/product-evolution | tests/links.mjs | Keep legacy resolver on rollback. |
| M2b | validated | feat/product-evolution | Local invitation tests below | Independent Neon sessions and abuse review before release. |
| M3 | validated | feat/product-evolution | Synthetic crops, browser download and QR decode below | Verify real photo and physical device. |
| M4 | validated | feat/product-evolution | Synthetic sector boundaries, cluster totals and benchmark below | Verified stadium data and device profiling outstanding. |
| M5a | validated | feat/product-evolution | Local two-match ownership and deletion tests | Review recovery UX and code custody before rollout. |
| M5b | validated | feat/product-evolution | Separate hunt and editorial regressions | Operational moderation review pending. |
| M6a | validated | local | [All ten workflows](M6-AUDIT.md) | Review operational gaps before release. |
| M6b | validated | local | Passport owner, login, recovery, offline and conflict journeys | Code custody and staging. |
| M6c | validated | local | Editor drawing, draft isolation, ordered targets and reload | Approved stadium targets. |
| M6d | validated | local | Chromium layout and local photo review | Physical screens and online fonts. |
| M6e | validated | local | Local regression suite below | External release checks pending. |

## M1a · local verification

GigapixelViewer makes the marker layer inert and dim during guided placement and while pendingPoint exists. Chromium emitted a click on the pin after pointerup had already opened the form when isolation ended too early. Keeping the draft protected prevents this. MatchExperience cancels delayed automatic focus on placement entry. Pin preference, camera math, APIs and public URLs are unchanged. Revert these two component edits together for rollback.

- Baseline and final `npm run typecheck` and `npm run build` passed. `node --check tests/placement.mjs` and `git diff --check` passed.
- Browser tooling is optional and isolated because the project has no runner. The offline package-name install missed cache metadata and sandbox cache writes failed. Used `npm install --prefix /private/tmp/g360-pw --offline https://registry.npmjs.org/playwright-core/-/playwright-core-1.65.1.tgz` with cached Chromium revision 1255. No app dependency or lockfile change. With a fresh build and port 41267 free, run `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs`. Elsewhere install playwright-core 1.65.1 in a temporary prefix and its matching Chromium, then adjust NODE_PATH.
- Before fix, marker-center touch opened one card instead of zero. The first placement-only guard failed on the follow-up click. During test development a role count included inert buttons and a paused clock prevented marker projection. The test now checks actual focus and waits for canvas initialization before advancing time.
- Passed at 1440×900 in headless Chromium with touch emulation. Checked center within one CSS pixel, adjacent point, drag pan, pinch zoom, touch cancellation, focus exclusion, Enter, Escape, visible and hidden pin cancellation, delayed focus and zero browser tag writes. Only fixture setup creates a local tag. See [audit](TECHNICAL-AUDIT.md) for baseline performance and limitations. No standalone lint or project test script. No physical device or Safari run.
- Next is M1b. Review consent, remove sensitive event parameters and full query URLs, then test allowlisting and deduplication locally before enabling instrumentation.

## M1b · local adapter

Baseline forwarded location, coordinates and arbitrary strings. The new unit test initially failed with a missing adapter. Passed `node --test tests/analytics.mjs`, `npm run typecheck`, `npm run build`, `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` and `git diff --check`. Chromium verified one open, ready and first action, matched cancellations and no tag ID leakage. Unit tests cover revisions, duplicate confirmations and consumer failure. No external service exercised.

## M1c · local verification

The blank comment fixture returned 400 before the change and 201 afterward. The existing camera waypoints are unverified as sector boundaries, so unknown points require deliberate selection. Adjustment reuses the visible target and live panorama. Reports are private flags prioritized in admin. The owner cookie is forwarded on the SSR tags request. See [schema preparation](ROLLOUT.md) before any deployment.

Passed `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` including tests/tagging.mjs for invalid name, optional comment, duplicate conflict, owner denial and removal, reporting, manual sector across adjustment, 503 retry and double submission. No database migration or live Neon race test. Unacknowledged first writes without a retained cookie remain a risk.

## M1d · first visit

Baseline timed out waiting for Explorar livremente. The versioned hint waits for canvas tiles and controls and yields to incoming links. Reduced motion skips the intro timeline. Passed `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` with direct, repeat, referred, Escape and inaccessible storage journeys in Chromium. Revert hint and intro changes together if navigation regresses.

## M2a · links

M0 reproduced root-link misrouting. Direct lookup now resolves published targets independently of the 500-row list and slug links work after rotation. Missing targets stay in match context. The first typecheck exposed an inferred empty object, fixed with an explicit nullable FanTag response. Passed `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` with SSR metadata, rotated root, copied link, cleared cookies, clipboard denial and missing target. Native share cancellation still needs device verification.

## M2b · local invitations

The original API returned 404. Added seven-day fragment secrets, digests at rest, private resolve, revoke, decline, report and explicit confirmation through moderated creation. The stored invitation links sender digest to confirmed record only on success. Local writes use the existing single-process snapshot. SQL uses a locking CTE. No native PostgreSQL binaries were available. See final PGlite results below. See [rollout](ROLLOUT.md).

Passed `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` with competing owners, repeated resolve, self-claim denial, replay, decline, unauthorized revoke and a fresh browser recipient who starts another invitation. A cold navigation timed out once then passed on rerun. No external sends. Sender recognition depends on cookies. Distributed rate limiting and report operations need review.

## M3 · local exports

Baseline lacked Foto sem moldura. Reused the tile renderer with opt-in owner identity, fresh published-tag checks, one active object URL and cleanup on close. Match art remains the public SSR image, with contextual public title. No derivative store was introduced. Already downloaded files cannot be revoked. Passed `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` for clean Story, feed, square and preview dimensions plus branded output. Placeholder tiles do not establish photographic quality. Keep legacy destinations when rolling back.

## M4 · navigation

The first navigation test had no region/cluster module. Added optional region data in existing sector JSON. Revision is the tile base without query plus width and height joined with vertical bars. Rotate the base when replacing tiles. No guessed landmarks. Use left greater than right for wrapped regions. Ambiguity stays editable. Roll back by hiding map and groups and restoring the 500-tag request. Keep region data.

Passed `node --test tests/navigation.mjs`, `npm run typecheck`, `npm run build`, `git diff --check` and Chromium journeys. Repeated `node /private/tmp/g360-pw/audit.mjs > /private/tmp/m4-perf.log` under M0 conditions. The initial cutoff missed mobile home zoom. At 2,000 loaded tags the revised grouping reduced cold median ready from 240 to 153 ms (148–162) and action from 156 to 58 ms (45–60). Warm 119 ms (116–129) and 36 ms (35–51). No tile HTTP errors. Two warm runs had a stall. Cold bytes about 1.18 MB versus M0 0.89 MB with 500 tags. Limit remains 2,000 per match. Verify real stadium regions, sustained pan and low-memory phones before release.

## M5a · archive and optional passport

Existing archive had no filters, thumbnails or venue/date and passport API returned 404. Slug cards use published summaries and preserve filter in Nuxt state. No identity provider exists. Chose a private account with a generated recovery code, HTTP-only cookie and digest on explicitly linked tags. Re-enter a saved code to access another browser. A lost code cannot be recovered. Passed `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` including two same-opponent matches, repeated link, denial by public ID, login, signed-out list and deletion. Schema guidance in [rollout](ROLLOUT.md).

## M5b · feature 07

Baseline target test failed with missing hitTarget. Passed `node --test tests/navigation.mjs`, `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` for stale revision, outside hint, center confirmation, no form, archive venue filter and existing journeys. Configure an approved challenge on a sector with id, clue, hint, revision and target bounds. First matching revision wins. Omit configuration to disable. No real stadium targets were invented.

## M5b · feature 10

Existing owner removal and blocked words did not establish editorial consent. Added explicit offer and withdrawal to the owner controls, pending-only category approval in admin and separate reactions. Reports suppress visibility. Edits clear consent. The fixture started with 404, then passed `npm run typecheck`, `npm run build`, `git diff --check` and `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/placement.mjs` including denial without opt-in, pending exclusion, approval, repeat reaction and withdrawal. Local synthetic records only. Review moderation staffing, privacy and rate limits before release.

## Final integration · 2026-12-18

All planned slices have local implementations. The latest evidence supersedes earlier pending local checks. Nothing was deployed. No production data was accessed or migrated. The installed application dependency tree and lockfile were left unchanged.

- The 320 px fixture exposed collisions with the scoreboard and stats. Moved the passport controls and collapsed mobile stats. Chromium trial clicks reached the main placement, passport and map controls at widths 320, 390, 768 and 1440. Usar centro now provides a keyboard path into placement. Reduced motion skips extra form and export transitions.
- Clean crop probes passed at corners and centers in four dimensions. Golden coordinates cover the partially filled seam column. Generated a branded PNG and decoded its QR with jsQR, checked its local SSR destination, simulated native share cancellation and verified a separate browser download. Only four tile jobs run concurrently. No external message sent.
- Added local invite, sharing, export, archive, passport, hunt, story and reaction metrics. No persistent recipient or session tracking. Cross-session deduplication, idle reconciliation and return-visit analysis require a consent-backed collector. No live telemetry was exercised.
- Temporary npm access initially failed with ENOTFOUND inside the sandbox. Approved retry installed test tools outside the repo with `npm install --prefix /private/tmp/g360-checks --cache /private/tmp/g360-checks/cache --ignore-scripts --fetch-retries=0 --no-audit --no-fund @electric-sql/pglite jsqr`. A bare `node --test tests/*.mjs` lacked Playwright in the module path. Use the two explicit suites in [testing](TESTING.md).
- Final passing checks were `npm run typecheck`, `npm run build`, `NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{analytics,crops,database,navigation}.mjs` (8 passed), `CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs` and `git diff --check`. The PGlite fixture exercised additive SQL, owner uniqueness, expiry at the boundary, self-referral denial, claim, replay, conflict without consumption and deletion. The browser suite passed repeatedly after one intermittent cold-link timeout. No lint script exists.
- Next work is release validation. Run [rollout](ROLLOUT.md) against a disposable database with independent concurrent connections. Verify physical Safari and Android, real tile origin and sponsor assets, calibrated landmarks, QR scanning, and low-memory performance. Review recovery credentials, moderation and consent with the responsible teams. No real invitations, destructive migrations or deployment were attempted.

## Follow-up · manual QA environment

The normal dev command reads a configured DATABASE_URL. No remote schema inspection or update was performed. The default local fixtures lacked approved stories and used points outside the current image aspect. Added `npm run qa` with isolated JSON, two synthetic matches, local imagery and private invite testing. See [manual QA](TESTING.md#manual-qa-without-the-connected-database). No application dependencies added.

Reproduced a hidden invite action on an open non-owner card at 390 px. Made the card action available and added story loading, visible failure and retry. A simulated 503 now recovers. The initial QA assertion counted articles before the response, fixed by waiting for the first article. An intermittent QR decode failure exposed fractional module positions. Added integer alignment and a regression test.

Passed `node --check scripts/qa.mjs`, `npm run qa` (includes Nuxt build), `npm run typecheck`, `NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{analytics,crops,database,navigation,qr}.mjs` (9), `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs`, `CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs` and `git diff --check`. Chromium emulation only. Database compatibility in the user's connected environment remains unknown. No production writes, migration or external invitation.

## QA feedback follow-up — local only

For current work see M6 below. M0–M5 implemented locally, pending release validation. Preserve uncommitted changes. Do not start dev against the connected .env or deploy. Existing QA on 4311 holds the user's test records. Updated isolated snapshot on 4312 (QA_PORT=4312 npm run qa) has fresh fixtures, a reported pin in the archive and a separate temporary admin password printed at launch. Restarting creates new data. No credentials in source.

- Default to bounded photography in QA and new matches. Preserve explicit per-match wrapping. GREMIO360 replaces legacy default branding while custom overrides survive.
- Admin “Ignorar denúncia” clears the tag report without deleting the pin or changing story approval. Invitation resolution distinguishes sender, existing owner, closed link and connectivity failures. Test recipient in a separate private browser. No self-claim or second pin.
- Shared Archivo controls and icons across spectator actions, map, stories, passport, invitations and poster formats. Check compact screens and product typography with fonts loaded.
- npm run typecheck, git diff --check, QA build and NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{branding,analytics,crops,database,navigation,qr}.mjs passed (10 tests). Browser checks passed.
- `CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs` passed including sender rejection, separate recipient claim, existing-owner checks and authorized dismissal restoring a previously approved story.
- `QA_PORT=4312 QA_SCREENSHOT=/private/tmp/g360-review.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs` passed. Reviewed Chromium 390×844 screenshot, local tiles, stories, computed Archivo family and minimum story control height, private invitation creation and revocation. External fonts blocked by test routing. Initial branding regression failed before implementation and passes now.
- Continue visual review on 4312 during M6, followed by release validation including physical phones, Safari and online font rendering. No connected database verification, migrations or deployment. The exact cause of the earlier invitation failure remains unconfirmed.

## M6 · Approved refinement series

**M6a–M6e implemented and validated locally. No release.** Resume with the [release checklist](TESTING.md#m6-release-validation). Use the M6 preview on port 4313. Earlier snapshots are unchanged. Keep connected .env and production data untouched.

- M6a completed the [workflow matrix](M6-AUDIT.md). Baselines failed for absent recovery (400) and missing playableChallenges.
- M6b added explicit creation or login, private cards, saved status, authenticated code retrieval and owner-only conflict feedback. Tested offline retry, login after logout, explicit recovery, repeated links, removal, two matches, five-card badge with a mocked list and keyboard dismissal. A lost code with no connected browser remains unrecoverable.
- M6c added the tiled visual editor, direct Desafios shortcut, ordered selection and per-target progress. Browser tests saved and reordered a drawn target, tested hit and miss, preserved date and fractional coordinates, verified draft filtering, legacy progress and reload. See [operator guide](features/07-challenges.md) and [rollback](ROLLOUT.md). No schema changes.
- M6d aligned supporter and admin controls, challenge spacing, story and passport typography, keyboard focus and compact layouts. Reviewed 390×844 Chromium screenshot with local tiles. Trial clicks and viewport overflow checks at widths 320, 390, 768 and 1440. External fonts blocked in automation.
- M6e passed the following final commands. Initial typecheck exposed mutable arrays in a read-only viewer. Browser tests initially expected a closed preview and inherited disabled storage from onboarding. Fixed the types, asserted the auto-open preview and isolated the disabled storage fixture. No lint script or CI workflow found.

```sh
npm run typecheck
npm run build -- --dotenv /private/tmp/g360-m6-empty.env
node --test tests/navigation.mjs
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{branding,analytics,crops,database,navigation,qr}.mjs
CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4313 npm run qa
QA_PORT=4313 QA_SCREENSHOT=/private/tmp/g360-m6.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

All 11 unit and fixture database tests passed. Browser suite and real-tile smoke passed. QA uses a temporary working directory and no connected database. Physical Safari and Android, native sharing and downloads, online fonts, staging database and consent-backed analytics remain unverified. No new dependencies, migrations, external invitations or deployments.

## Post-M6 · hearts, badge verification and passport stamps

Latest isolated preview on port 4314. Earlier previews are separate server snapshots. No connected database, external invitation or deployment. Local JSON works without migrations. Before a database rollout apply the additive challenge_badges setup from [ROLLOUT](ROLLOUT.md) on staging and check moderation, ownership and recovery with separate sessions.

- Shared heart totals and per-browser state for approved stories, pin cards and positive marker counts. Tested duplicate reactions, guest isolation, reporting and reload.
- A temporary challenge pin follows the photo. The server verifies explicit confirmation and stores successful badges against an owner digest per match and revision. No attendance is created. Legacy browser results need revalidation. Tested misses, invalid targets, repeated hits, multiple badges, marking before and after earning, viewing another supporter's card and deletion.
- Passport dialog shows one direct stamp per published game, including local device pins. Private key download and import keep old codes compatible. Explicit owner-only transfer recovers one stamp without disclosing the old collection. Tested offline retry, separate owner credentials, owner rejection, transfer, key download/import, stamp navigation and a five-game fixture. The 390×844 emulation with two mocked stamps exposed a wrapping close button and incorrect first-game caption. Both were fixed and rechecked.
- Baseline Chromium tests failed on the missing challenge pin and on unsupported stamp transfer (400). Final checks below passed, including all 11 unit and database fixture tests and both browser runs. No new dependencies. Physical devices, online fonts, native file handling and live database transport remain untested.

```sh
npm run typecheck
npm run build -- --dotenv /private/tmp/g360-m6-empty.env
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{branding,analytics,crops,database,navigation,qr}.mjs
CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4314 npm run qa
QA_PORT=4314 QA_STAMPS=/private/tmp/g360-stamps.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

## Post-M6 · reversible hearts and viewer controls

Local validation passed, current QA snapshot on 4315. Repeated react and unreact requests are idempotent and only affect the caller. Marker and story hearts share counts and pressed state. Reporting stays in the non-owner pin card and refreshes engagement. Histórias now opens the existing all-pin search even on an empty feed. Zoom and map share a horizontal row. The map uses an accessible icon below 380 px.

The baseline failed because the old search button stayed in the dock. Testing exposed a transparent Passaporte container blocking taps. Screenshot review also found the global button margin caused overlap. Scoped the spacing adjustment to this row and added geometry and click checks at 320, 390, 768 and 1440 px. Chromium tested adding and removing from both views, report visibility and map expansion during a challenge. All 11 unit/database fixture tests passed. No schema change for these controls. No connected database, physical device, Safari, external font or production checks.

```sh
npm run typecheck
npm run build -- --dotenv /private/tmp/g360-m6-empty.env
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{branding,analytics,crops,database,navigation,qr}.mjs
CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4315 npm run qa
QA_PORT=4315 QA_SCREENSHOT=/private/tmp/g360-controls.png QA_STORIES=/private/tmp/g360-stories.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

## M7 · active · local review on 4316

M7a–b integrated the reference tokens and 14 components. The baseline consistency test failed on ChallengeEditor before conversion. See DESIGN-SYSTEM.md for the 131-site classification. M7c–d applied these to the viewer and supporter flows without changing camera math or export drawing. M7e covered admin login, dashboard and navigation through all five tabs. M7f–g exercised Chromium at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px and 844×390 landscape. Screenshots are local in /private/tmp/m7-gallery and /private/tmp/m7-{view,stories,pass}.png. External requests were blocked in the matrix.

The first QA bind hit sandbox EPERM. The approved local run succeeded. Placement caught a 1 px map offset, corrected by flex alignment and a shared height. The long-search test initially targeted a hidden passport upload and now targets the open dialog. Reruns passed, including 13 unit/fixture checks, QR and supporter flows, focus restoration, empty stories and simulated connection failure.

Remaining acceptance work includes full admin editing and moderation journeys, all component state comparisons, loaded webfonts and long sponsor combinations, performance comparison and physical keyboard/safe-area behavior. Safari, iOS and Android physical tests are outstanding separately. No production, connected database, schema or deployment work.

```sh
npm run typecheck
npm run build -- --dotenv /private/tmp/g360-m6-empty.env
! grep -rl 'styleguide' .output/server/chunks/build
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
QA_PORT=4316 npm run qa >/private/tmp/m7qa 2>&1
CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4316 QA_SCREENSHOT=/private/tmp/m7-view.png QA_STORIES=/private/tmp/m7-stories.png QA_STAMPS=/private/tmp/m7-pass.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
QA_PASSWORD=$(awk '/Senha temporária/{print $NF}' /private/tmp/m7qa) NODE_PATH=/private/tmp/g360-pw/node_modules node tests/design-browser.mjs
git diff --check
```

## M7 · revisão dos painéis de torcedor e Histórias

A asserção de geometria reproduziu o erro `close overlaps confirmation` na versão anterior. Cabeçalhos em fluxo normal separam fechar, navegação e confirmação. O cartão usa a altura renderizada para limitar a posição e permite rolagem. Exclusão compacta mantém confirmação e alvo de 44 px. Histórias usa diálogo nativo com busca e fechamento alinhados e lista rolável.

Chromium local passou em 320×568, 375×667, 844×390 e 768×1024 com nome longo no cartão. Histórias passou em 320×568, 844×390 e 390×844. Capturas revisadas em /private/tmp/m7-card.png e /private/tmp/fine-stories.png. Uma execução durante o build expirou em panorama_ready (placement.mjs:196). Repetição após o build passou sem alterar o limite. Typecheck, build, 13 testes, integração, QR e QA passaram. Prévia 4317 preserva a 4316. Sem aparelho físico, Safari ou teclado virtual real.

```sh
npm run typecheck
npm run build -- --dotenv /private/tmp/g360-m6-empty.env
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
QA_PORT=4317 npm run qa >/private/tmp/m7-fine-qa 2>&1
QA_CARD=/private/tmp/m7-card.png CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4317 QA_SCREENSHOT=/private/tmp/fine-view.png QA_STORIES=/private/tmp/fine-stories.png QA_STAMPS=/private/tmp/fine-pass.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

## M7 · autoria em Histórias da Arquibancada

A consulta local e a SQL incluem o nome público da marcação aprovada. Cada cartão mostra nome, categoria e recado. A verificação falhou na prévia 4317 (sem nome) e passou na 4318 para os três pares de nome e recado. Captura em /private/tmp/stories-names.png. Typecheck, build, 13 testes e QA Chromium passaram. Sem banco externo, dispositivo físico ou alteração de esquema.

```sh
QA_PORT=4317 QA_SCREENSHOT=/private/tmp/fine-view.png QA_STORIES=/private/tmp/fine-stories.png QA_STAMPS=/private/tmp/fine-pass.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
npm run typecheck
npm run build -- --dotenv /private/tmp/g360-m6-empty.env
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
QA_PORT=4318 npm run qa >/private/tmp/stories-qa 2>&1
QA_PORT=4318 QA_STORIES=/private/tmp/stories-names.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

## M7 · atalhos e autorização do recado

Passaporte e Histórias ficam em uma coluna, com largura igual no desktop e largura compacta no celular para preservar o zoom. O atalho redundante Guardar minhas memórias abria o mesmo passaporte. A marcação do autor com recado apresenta uma ação por vez, mantém a revisão e permite retirar a autorização. A API de marcações devolve o estado da revisão somente ao autor nas consultas públicas.

O teste falhou antes da alteração pela ausência do botão no cartão. A primeira execução após a mudança encontrou título e botão de mesmo texto. O seletor por papel resolveu a ambiguidade. Chromium local passou com e sem recado, envio, retirada, estado privado, alinhamento, QR e jornadas existentes. Capturas em /private/tmp/m7-card.png e /private/tmp/m7-card-shortcuts.png. Typecheck, build e 13 testes passaram. Sem banco externo ou aparelho físico. Prévia isolada em 4319.

```sh
npm run typecheck
npm run build -- --dotenv /private/tmp/g360-m6-empty.env
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
QA_PORT=4319 npm run qa >/private/tmp/owner-qa 2>&1
QA_CARD=/private/tmp/m7-card.png CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
git diff --check
```

## M7 · revisão UX de drawers, estúdio de pôster e popin de marcação

Convertidos os fluxos centrais (`SupporterStories`, `FanSearchModal` e `SupporterPassport`) para drawers laterais no desktop (`>= 640px`, 420–480 px com fechamento por backdrop) e bottom sheets no celular (`< 640px`, com alça superior e `safe-area-inset-bottom`) via `layout` em `G3Dialog` e primitivas compartilhadas em `assets/css/main.css`. `SharePosterModal` passou a usar layout estúdio de 2 colunas no desktop e bottom sheet no mobile, com seletor unificado dos quatro formatos, chips táteis de 44 px e barra social em linha única, mantendo o desenho em canvas intacto. O popin do autor (`UserTag`) foi reorganizado em quatro camadas (identidade, CTA principal + compartilhamento + Encontrar um amigo, módulo editorial de Histórias da Arquibancada com badge de estado e ação única, e rodapé Gerenciar com confirmação de exclusão e aviso de perda de autorização ao editar o recado). `TagForm` recebeu sugestões rápidas de recado, botão de cópia de link no convite e aviso público enquadrado; `MatchExperience` e `StadiumMap` receberam polimento visual nos painéis flutuantes.

A primeira execução de `tests/qa.mjs` reproduziu obstrução do centro da foto em `390×844` causada pela altura extra do painel de desafio (corrigida tornando o painel compacto). A inspeção visual das capturas desktop revelou que `width: 100%` no CSS não-layered sobrescrevia a largura do drawer no desktop e que a barra social do pôster quebrava rótulos em 2 linhas; ambos foram corrigidos e revalidados. Regressões adicionadas em `tests/tagging.mjs`, `tests/qa.mjs` e `tests/souvenirs.mjs`. Capturas revisadas em `/private/tmp/ux-{card,card-shortcuts,view,stories,pass}.png` e `/private/tmp/ux-{stories,search,pass,poster}-desktop.png`. Sem dispositivo físico, Safari, fontes online carregadas ou banco externo.

```sh
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run typecheck
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run build -- --dotenv /private/tmp/g360-m6-empty.env
! grep -rl 'styleguide' .output/server/chunks/build
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
CHECK_QR=1 QA_CARD=/private/tmp/ux-card.png NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4320 npm run qa >/private/tmp/ux-qa.log 2>&1
QA_PORT=4320 QA_SCREENSHOT=/private/tmp/ux-view.png QA_STORIES=/private/tmp/ux-stories.png QA_STAMPS=/private/tmp/ux-pass.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

## M7 · polimento do popin, troféus em Histórias e remoção do AO VIVO

Refinada a diagramação do popin de marcação (`UserTag.vue` + `.g3-badge--compact` em `assets/css/main.css`): controles `‹ ›` agrupados sem borda dupla, faixa de confirmação enxuta, `<StoryHeart>` alinhado à direita de nome e setor, badge compacto de troféus, linha discreta para `Encontrar um amigo`, rótulos em caixa-alta no módulo editorial de Histórias (`HISTÓRIAS DA ARQUIBANCADA` + status lateral) e ações `EDITAR`/`EXCLUIR` leves no rodapé. `SupporterStories.vue` passou a exibir contador de troféus de desafios ao lado da curtida no rodapé de cada história. `LiveStatsHud.vue` removeu o selo `AO VIVO` no desktop e substituiu o gatilho mobile por `DADOS`, preservando `G3LiveBadge.vue` e as chaves de dicionário para compatibilidade.

Regressões adicionadas em `tests/engagement.mjs` e `tests/qa.mjs`. Inspeção visual revisada em `/private/tmp/ux2-{card,card-full,view,view-desktop,stories}.png`. Sem dispositivo físico, Safari, fontes online carregadas ou banco externo.

```sh
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run typecheck
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run build -- --dotenv /private/tmp/g360-m6-empty.env
! grep -rl 'styleguide' .output/server/chunks/build
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
CHECK_QR=1 QA_CARD=/private/tmp/ux2-card.png NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4321 npm run qa >/private/tmp/ux2-qa.log 2>&1
QA_PORT=4321 QA_SCREENSHOT=/private/tmp/ux2-view.png QA_STORIES=/private/tmp/ux2-stories.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

## Sign-off local consolidado · 2026-12-18

Todas as entregas locais (M0–M7, refinamentos de UX/drawers/popin, remoção do indicador AO VIVO, contador de troféus em Histórias e preparação SQL) estão implementadas e validadas em fixtures locais. Nenhuma alteração foi aplicada ao banco conectado ou enviada para produção.

- **Alvo e popin flutuante**: removido `-m-3` do marcador em `components/UserTag.vue` (corrigindo o deslocamento de 12 px entre o pin e a mira aberta) e substituída a animação `$gsap.fromTo` por `@keyframes` com `transform` em `assets/css/main.css` para que o GSAP não grave `style.translate = "none"` e mantenha `UserTag` e `TagForm` flutuando ao lado do pin.
- **Migração SQL consolidada**: adicionado [drizzle/0001_product_evolution.sql](../drizzle/0001_product_evolution.sql) (aditivo e idempotente para `tags.reported`, `tags.passport_digest`, `tags.story`, `tags_one_owner_idx`, `invitations`, `story_reactions`, `challenge_badges` e índices de suporte), referenciado em [ROLLOUT.md](ROLLOUT.md) e verificado em execução dupla no PGlite (`tests/database.mjs`).
- **Regressões e inspeção visual**: verificados alinhamento de mira (`<= 1 px`), `translate !== 'none'` e posicionamento lateral em `tests/placement.mjs` e `tests/tagging.mjs` sem `reducedMotion: 'reduce'`. Capturas revisadas em `/private/tmp/signoff-floating.png`, `/private/tmp/signoff-card.png`, `/private/tmp/signoff-view.png` e `/private/tmp/signoff-stories.png`.

### Comandos finais aprovados

```sh
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run typecheck
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run build -- --dotenv /private/tmp/g360-m6-empty.env
! grep -rl 'styleguide' .output/server/chunks/build
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
CHECK_QR=1 QA_CARD=/private/tmp/signoff-card.png NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4322 npm run qa >/private/tmp/signoff-qa.log 2>&1
QA_PORT=4322 QA_SCREENSHOT=/private/tmp/signoff-view.png QA_STORIES=/private/tmp/signoff-stories.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

Todos os 14 testes unitários e PGlite, a jornada completa em Chromium (`placement.mjs`) e a verificação QA com tiles reais (`qa.mjs`) passaram após as edições finais.

### Pendências de pré-release externo

1. Executar a pré-checagem de duplicados de `owner_token` e aplicar [drizzle/0001_product_evolution.sql](../drizzle/0001_product_evolution.sql) em uma cópia de staging/Neon fora de transação, conferindo `pg_index.indisvalid`.
2. Validar em aparelhos físicos (iOS Safari e Android Chrome): pinça/zoom, teclado virtual, compartilhamento nativo, download real de pôster/chave, leitura de QR Code e fontes web carregadas.
3. Revisar moderação de Histórias/denúncias, custódia do código de Passaporte e consentimento de analytics antes de publicar.

## Pós-merge · correções mobile, navegação livre e handle interativo

Após o merge da PR #5, o teste em produção/mobile apontou 4 bugs e excesso de controles no celular. Todos foram corrigidos localmente com regressões:

- **Bug 1 e Bug 2 (`composables/useGigapixel.ts`)**: `canvas-click` agora exige `isPlacementMode` ou `pendingPoint` ativo (fora do desafio e do fechamento do cartão aberto). Torcedores já marcados navegam livremente sem reabrir o próprio pin ao tocar na foto, e o formulário de marcação só abre após escolher `MARCAR MINHA PRESENÇA` (ou `Encontrar um amigo`).
- **Layout mobile e uniformidade de botões (Bug 3)**: ocultados `+`, `−`, `MAPA` e barra de setores inferior no mobile (`< 640px`), mantendo-os em `>= 640px`. `Passaporte` e `Histórias` foram reposicionados lado a lado (2 colunas iguais) logo abaixo do placar no celular e `244px` em coluna única no desktop. Os botões do dock inferior (`Desafio Tricolor`, `Encontrar um amigo`, `MARCAR MINHA PRESENÇA`/`VER MINHA MARCAÇÃO`) e `DADOS +` foram alinhados na mesma largura/altura (`44px`) sem barra de setores no rodapé. O `translateY` de entrada em `.g3-photo-card` foi ajustado para `8px` para nunca ultrapassar a margem inferior de `12px` em `320×568` (falha reproduzida e corrigida em `tests/tagging.mjs`).
- **Bug 4 (`composables/useBottomSheet.ts`)**: o handle superior dos bottom sheets (`SupporterStories`, `FanSearchModal`, `SupporterPassport`, `SharePosterModal`) virou controle interativo acessível por toque, arrasto e teclado (toque expande/recolhe; arrasto para cima expande; arrasto para baixo fecha).

```sh
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run typecheck
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run build -- --dotenv /private/tmp/g360-m6-empty.env
! grep -rl 'styleguide' .output/server/chunks/build
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs
CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
QA_PORT=4323 npm run qa >/private/tmp/mobile-qa.log 2>&1
QA_PORT=4323 QA_SCREENSHOT=/private/tmp/mobile-clean-view.png QA_STORIES=/private/tmp/mobile-stories-default.png QA_STORIES_EXPANDED=/private/tmp/mobile-stories-expanded.png NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs
git diff --check
```

Capturas revisadas em `/private/tmp/mobile-clean-view.png`, `/private/tmp/mobile-stories-default.png` e `/private/tmp/mobile-stories-expanded.png`. Todos os 14 testes unitários/PGlite, `placement.mjs` e `qa.mjs` passaram. Falta commitar e abrir nova PR para deploy na Vercel, além de revalidar em dispositivo físico (iOS Safari / Android Chrome).

## Passaporte Tricolor v2 · contas reais, merge, Magic Link (Resend), `/passaporte` e `/admin`

Transformado o Passaporte Tricolor em sistema completo de login e persistência de dados, seguindo as 5 decisões aprovadas:
1. Visitantes continuam podendo marcar presença, curtir e jogar o Desafio Tricolor sem bloqueio, com aviso claro para entrar/criar Passaporte; ao logar ou criar conta, tags, badges de desafio e likes da sessão são mesclados automaticamente (com resolução explícita em caso de conflito no mesmo jogo).
2. Desativação suave da conta (`status = 'deactivated'`, bloqueando login por chave, arquivo ou Magic Link) com checkbox opcional para remover também as marcações públicas das fotos (`removePublicPins`).
3. Recuperação por Magic Link exclusivamente via e-mail (sem WhatsApp).
4. Envio via API HTTP do **Resend** (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, zero novas dependências npm). Em modo local JSON ou `G360_DISABLE_EXTERNAL_EMAIL=1`, grava em `.data/dev-mail-outbox.json` sem chamadas externas.
5. Aba **PASSAPORTES** em `/admin` listando contas ativas e desativadas com contadores (`jogos`, `badges`, `likes`) e ação explícita de **REATIVAR CONTA** (ou desativar).

### Principais entregas
- **Schema & migração aditiva**: `passports`, `passport_sessions`, `passport_magic_links` e colunas `passport_id` em `tags`, `story_reactions` e `challenge_badges` (`server/database/schema.ts` + `drizzle/0002_passport_accounts.sql`, migração preguiçosa a partir de `tags.passport_digest` documentada em `docs/ROLLOUT.md`).
- **Backend & autoria unificada**: `server/utils/mailer.ts`, `server/utils/passportStore.ts`, `server/utils/passportAuth.ts`, extensão retrocompatível de `server/utils/localStore.ts`, autoria unificada (`owner_token` OU `passport_id`) e auto-vínculo em `tags/create`, `tags/[id].{get,patch,delete}`, `tags/index`, `invitations`, `stories`, `challenge` e `engagement`.
- **APIs**: `POST /api/passport` estendido (`create`, `resolve_conflict`, merge, `ACCOUNT_DEACTIVATED`, `KEY_UNAVAILABLE`), novos endpoints `GET /api/passport/session`, `GET/PATCH /api/passport/account`, `POST /api/passport/email`, `POST /api/passport/magic-link`, `POST /api/passport/verify-magic`, `POST /api/passport/rotate-key`, `POST /api/passport/deactivate` e `PATCH /api/admin/passports/[id]`.
- **Frontend**: `composables/usePassport.ts`, `SupporterPassport.vue` (banner de status `SESSÃO NÃO LOGADA`/`PASSAPORTE ATIVO`, Magic Link, criação sem pin prévio, merge e conflitos, atalho `Minha conta`), preenchimento automático de nome em `TagForm.vue`, incentivo não bloqueante em `UserTag.vue`, avisos em `useHunt.ts` e `StoryHeart.vue`, nova página `/passaporte` e aba `PASSAPORTES` em `/admin`.

### Correções encontradas durante a verificação
- Envolvimento de `Passaporte` em `<span>` deslocava o `boundingBox().x` em `tests/tagging.mjs` (`57 !== 16`); corrigido mantendo o texto direto no `<G3Button>`.
- Limite de 15 criações/5 min por IP em `tag-create` retornou `429` durante a execução combinada de `tests/passport.mjs`; ajustado apenas o fixture de teste para enviar `x-forwarded-for` distinto por dispositivo simulado (`deviceA`/`deviceB`), preservando intacto o rate limit de produção.
- Container raiz de `/passaporte` usava `min-h-screen` sob `html, body, #__nuxt { height: 100%; overflow: hidden; }`; ajustado para `h-[100dvh] w-full overflow-y-auto overscroll-contain` com regressão de scroll em `tests/refinement.mjs`.
- Pôsteres gerados com moldura (`SharePosterModal.vue`) passaram a exibir `resolvedTexts.splashTitle` centralizado no estilo da splash screen logo acima do placar (com regressão de pixels e captura revisada em `/private/tmp/poster-title-check.png` via `tests/souvenirs.mjs`).

### Comandos finais aprovados
```sh
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run typecheck
HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run build -- --dotenv /private/tmp/g360-m6-empty.env
! grep -rl 'styleguide' .output/server/chunks/build
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/design.mjs tests/branding.mjs tests/analytics.mjs tests/crops.mjs tests/database.mjs tests/navigation.mjs tests/qr.mjs
CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
git diff --check
```

15/15 testes unitários e PGlite (incluindo `0002_passport_accounts.sql` em execução dupla e unicidade de e-mail ativo), toda a jornada Chromium (`placement.mjs`, incluindo `passport.mjs`, `/passaporte` e aba `PASSAPORTES` em `/admin`), typecheck, build e `git diff --check` passaram.

### Riscos residuais e pendências externas
- Aplicar `drizzle/0002_passport_accounts.sql` em staging/Neon fora de transação e validar `pg_index.indisvalid` antes de deploy.
- Configurar `RESEND_API_KEY` e `RESEND_FROM_EMAIL` verificados na Vercel e testar entrega real de Magic Link (SPF/DKIM/DMARC).
- Validar visualmente `/passaporte`, o drawer e a aba `PASSAPORTES` em dispositivos físicos (iOS Safari e Android Chrome) e com fontes online carregadas.

## Correções de produção · backfill de desafios/likes e diagnóstico da Resend

- **Backfill automático (`server/utils/passportStore.ts`)**: contas migradas antes tinham `tags.passport_id` preenchido, mas `challenge_badges.passport_id` e `story_reactions.passport_id` continuavam `NULL`. Adicionado `syncPassportBadgesAndLikes(passport, callerOwnerToken)` que reconcilia badges e curtidas pelos `(match_id, owner_token)` de todas as marcações vinculadas ao Passaporte (além do `owner_token` atual), chamado em `findOrMigratePassportByKey`, `mergeOwnerSessionIntoPassport` e `getPassportAccountDetails`.
- **Resend (`server/utils/mailer.ts` e `server/api/passport/email.post.ts`)**: leitura em runtime de `process.env.RESEND_API_KEY` / `RESEND_FROM_EMAIL` (com fallback para `NUXT_*` e `runtimeConfig`) e remoção de aspas acidentais; logs estruturados no servidor sem segredos/URLs/tokens; mensagens acionáveis para `401` (chave inválida), `403` (domínio não verificado / modo teste), `422` (remetente/destinatário inválido) e variáveis ausentes; `invalidatePassportMagicLink` invalida o link pendente quando o envio falha para não deixar `pendingEmail` preso.
- **Regressões e verificações**:
  - `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run typecheck && HOME=/tmp NUXT_TELEMETRY_DISABLED=1 npm run build -- --dotenv /private/tmp/g360-m6-empty.env && git diff --check` — passou.
  - `NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{design,branding,analytics,crops,database,navigation,qr}.mjs` — 15/15 passaram (incluindo backfill SQL de `challenge_badges.passport_id` no PGlite em `tests/database.mjs`).
  - Execução direta de `tests/passport.mjs` contra servidor local — `PASSPORT_SUITE_OK` (incluindo backfill de badge não vinculado aberto a partir de outro navegador).
  - `tests/placement.mjs` falhou em `tests/links.mjs:39` (`Encontrar um amigo` dentro de `UserTag.vue` foi comentado em `2cc8ac5` preservando edição local; o botão do dock fica oculto com o card aberto em `390×844`). Não revertida a edição do usuário.
