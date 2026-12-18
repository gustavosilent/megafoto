# Verification and rollout

Discover commands from CI and record them in the audit. Use local synthetic fixtures for matches A and B, a duplicated opponent, a hidden match, dense pins, a removed presence and an expired invitation. Stub outbound messaging and telemetry. Never create fake production tags.

| Layer | Scenarios | Pass condition |
|---|---|---|
| Unit | Pixel ratio, seam, viewport resize, projection, sector edge | Stable target within one CSS pixel after round trip in supported projection, ambiguous sector editable |
| Viewer | Drag, pinch, pointer cancel, keyboard, marker overlap | No accidental save or wrong card, focus and toggle restored |
| API | Retry, parallel claim, invalid data, removal by non-owner | One authorized write, no private fields leaked |
| End to end | A invites B, B confirms and invites C | Independent sessions reach correct point and two unique referrals |
| Link | Old game, new default, crawler, expired token | Correct match, no crawler claim, safe fallback |
| Export | Source edge, unicode, unsupported sharing | Valid image, usable download and copy fallback |
| Accessibility | Keyboard only, zoomed text, reduced motion | All actions reachable without gestures alone |

Test desktop Chrome, Safari where available, mobile Safari and Android Chrome. Start with 320, 390, 768 and 1440 CSS px, landscape and portrait. Distinguish emulation from physical checks. Compare at least five repeat cold and warm runs with identical fixture, throttle and hardware. Report median and range, transferred bytes, tile errors and frame stalls at 0, 200 and 2,000 pins. Investigate regressions against baseline before widening rollout.

Use preview first, then a controlled subset if supported. Stop new invitations on misrouting, duplicate claims or private data exposure. Disable the affected feature, retain valid prior links where safe, invalidate affected assets and re-run fixtures. Record release decision and owner.

## Local commands

Use Node 25.9.0 or a compatible Node runtime with native TypeScript stripping. These checks use optional test tooling outside the application. No dependencies are required in production for this harness. Change temporary prefixes for other machines and install matching Playwright Chromium if absent.

```sh
npm install --prefix /private/tmp/g360-pw playwright-core@1.65.1
npm install --prefix /private/tmp/g360-checks --ignore-scripts @electric-sql/pglite@0.6.3 jsqr@1.4.0
npm run typecheck
npm run build
NODE_PATH=/private/tmp/g360-checks/node_modules node --test tests/{analytics,crops,database,navigation}.mjs
CHECK_QR=1 NODE_PATH=/private/tmp/g360-pw/node_modules:/private/tmp/g360-checks/node_modules node tests/placement.mjs
git diff --check
```

The browser runner starts built Nitro on loopback port 41267 with a temporary working directory, its own local password, synthetic tiles, blocked external traffic and disabled remote measurement. It imports the scenario helpers. The database test uses fresh in-memory PostgreSQL via PGlite and executes the documented SQL and the claim statement. It does not cover simultaneous independent PostgreSQL connections or the Neon transport. Run both suites before promotion.

## Manual QA without the connected database

Use `npm run qa` from the application root with Node 25 and installed dependencies. The command builds with an empty dotenv file, then starts a loopback-only Nitro server at http://127.0.0.1:4311. Its runtime inherits no database URL, GA ID or external site URL. It uses a fresh temporary working directory with a link to the local photos/tiles directory. It does not import the existing .data store. Each launch creates new fixtures and prints its own temporary admin password. Keep the terminal open. Stop with Ctrl+C in the launching terminal. A restart resets the server-side fixture. Old temporary files may remain until the OS cleans them up. Use synthetic data only. Keep the existing .env for its intended environment. Ordinary dev and database scripts are separate and may use that connection.

- Check /api/matches/latest for source local and slug teste-2. Both synthetic matches share the same photograph. Waypoints and the center challenge are QA examples.
- Choose Explorar livremente, then Histórias da arquibancada. Three approved sample stories should appear. New stories require owner opt-in and admin review. The previous match has 200 additional markers.
- Choose Encontrar um amigo, touch the photograph and select Criar convite. Copy the full link including its fragment. Use a private window on the same machine to choose Sou eu! and explicitly submit. Do not send the link externally. The sender's cookie cannot claim it. Use a clean browser profile for another supporter.
- To verify the running QA instance with Chromium, run `NODE_PATH=/private/tmp/g360-pw/node_modules node tests/qa.mjs`. It validates local source first, loads actual tiles and creates then revokes one test invitation. For SQL testing separately, follow [rollout](ROLLOUT.md) only on a disposable database.

### Rechecking QA feedback

Use `QA_PORT=4312 npm run qa` for a second isolated snapshot when the original preview is still running. Reuse an existing preview to retain its data. Each launch generates a fresh password for /admin. Check the archive for a reported pin and use “Ignorar denúncia” to keep it. Pan to both photo edges and verify the image does not repeat. Existing matches with horizontal wrapping explicitly enabled keep that setting.

Create an invitation and open the full link in the sender browser, then in a fresh private session. Only the second should offer “Sou eu!”. Confirm the pin and check that another invitation for the same match explains the existing pin. Check Archivo loading with network access in a regular browser. Automated QA blocks external requests.

## M6 release validation

For a fresh snapshot use `QA_PORT=4313 npm run qa`. Earlier snapshots on 4311 and 4312 predate M6. Cookies are scoped by host and can be shared across ports. Use separate browser profiles for separate QA sessions. Each new match fixture has two active challenges and one unpublished draft.

- In [Desafio Tricolor](features/07-challenges.md), test wrong guesses, skip and center, select the second target, then reload after completion. Try creating and reordering a target in Admin → Jogos / Fotos → Desafios. Check that the public match hides drafts and the archive entry is independent.
- In [Passaporte](features/08-supporter-passport.md), save a game, store the code privately, sign out, sign back in and add the archive game. Check code recovery and verify a public tag link grants no access. Never put codes in bug reports.
- On iOS Safari and Android Chrome check pinch, landscape layout, soft keyboard, native sharing, actual downloads and QR scanning. Confirm downloaded Archivo fonts and reduced motion. Record device and browser versions.
- On an isolated staging copy verify M5 schema prerequisites, independent invitation transactions, report handling, passport ownership and JSON round trips. Validate approved venue configuration and analytics consent before release.

## Follow-up · hearts, challenge badges and passport stamps

Use the latest isolated preview on 4314. Sessions on earlier ports run older builds. Use a separate browser profile because cookies can be shared across ports. No database URL change is required for local QA.

- Like one of the three approved stories. Open its pin and confirm the same count and filled heart. Refresh and check another browser sees the count with its own reaction available.
- Drop a challenge pin, move it by tapping again, pan and confirm. Verify a miss shows the hint. A hit awards a badge without creating a public attendance record. Check the trophy count and badge labels on the same owner's pin from another browser.
- Mark presence on both QA games. Check both device stamps, save one, download the private key, import it in a clean browser and check only the saved stamp appears there. Click a stamp to open the corresponding photo and pin. Test transfer only on synthetic data. Never include a key in screenshots, logs or bug reports.

## Reversible hearts and compact controls

- Add a heart on a pin, remove it in Histórias, then add it again. Reload and verify the count. Only the reacting visitor can remove their own reaction.
- Verify that Histórias → Buscar torcedor finds a pin without an approved story. Open a different supporter's pin to report it. The list should have no duplicate report action.
- At 320, 390, 768 and 1440 CSS pixels check zoom in, zoom out and map on one row. Check map expansion and sector input during a challenge. Below 380 pixels the map uses its icon and accessible name.
