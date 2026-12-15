# Super Bomberman 2 battle port — requirements and status

Baseline: device tree, 2026-12-15; tested core commit 58ded3e. See [maintainer instructions](AGENTS.md) and [dated work log](CURRENT_TASK.md). This is a reconstruction from recorded requirements and later corrections, not a claim that the original checklist survives in full.

Status distinctions: **Verified** means the stated test passed, not that a public release was checked. **Partial** means some implementation or evidence exists but acceptance is open. **Deferred** is explicitly outside the current BB2 work. **Unknown** is an unresolved requirement or missing evidence, not a pass or an implementation failure.

| ID | Requirement | Evidence and open acceptance |
| --- | --- | --- |
| CORE-1 | Freestanding static-recomp WASM for the Super Bomberman 2 (USA) base ROM; battle only; player supplies ROM; no ROM distribution. Reuse the house web shell and SNES runtime rather than adding an SDL/desktop runtime. | Verified device boot, live battle frames, and browser-preview boot from a locally cached ROM. Shipping artifacts must each be checked for ROM exclusion. |
| CORE-2 | One cross-platform web build for desktop/mobile: ROM validation and caching, scaled canvas, WebAudio, keyboard/touch/gamepad input, PWA assets, and reproducible WASM synchronization. | Basic shell and browser boot observed; physical inputs, mobile/audio/PWA acceptance and release synchronization are not signed off. Recovered notes call for WebGL; exact renderer compliance remains unverified. |
| BTL-1 | Expand the stock **in-game** battle setup; no separate shell settings page, no extra customization hub, no single-player detour. Retain stock choices and add rows on pages flipped by L/R. D-pad adjusts values. | Verified: BATTLE (seats, stage), RULES (COM, timer, first-to), BOMBS (count and G-BOMBER), ARENA (blocks, items, sudden death). 32868a9 and 58ded3e device/headless tests cover page movement, cursor restore, option writes, round-start grants and arena effects. Custom strips are host-composited into the in-game flow; current preview booted a match but did not verify the ARENA strip and rendered effects. Do not assume older renderer-specific implementation targets were satisfied. |
| BTL-2 | Arena rule changes affect the live match and collision, not just rendering. | Verified OPEN on live collision, item-marker planting/removal paths, and four SUDDEN rings with timer handback. Open: natural NONE drop scenario, ALL item collection, final post-squeeze result, and a render-only capture with no debug reads after apply. |
| LOCAL-1 | Four independent human battle seats via multitap; retain MAN/COM selection. | Verified port-2 multitap and seats P1–P4 from WASM input through live guest movement, using device test wasm/multitap_probe.mjs. Five hardware slots do not imply five battle seats. Physical controller enumeration/mapping and reconnect on release clients remain open. Older claim that multitap was absent is superseded. |
| NET-1 | Online lobby and rollback are original core scope, not a stretch goal. Reuse established lobby/rollback architecture; no requirement for the user to host a new server. | Partial: device save/load/resim and two-instance agreement, shell loopback, lobby wiring, desync checks and guarded save-state path have recorded tests. Live two-client create/join/launch/play, COM-filled slots, reconnect or failure handling, and frame budget on release clients are not signed off. |
| EDIT-1 | Custom arena editor, including collision and reusable stage data. | Partial: device notes record live layout/collision mapping and arena+collision integration. End-to-end author, export/import, and replay on a release build not signed off. |
| EDIT-2 | Custom stage gimmicks. | Incomplete: device notes and wasm/arena_format.md record trigger and behavior research. A finished gimmick editor has not been demonstrated. Any earlier DONE claim for the editor is superseded. |
| EDIT-3 | Custom graphics, including tile and palette changes. | Partial: wasm/www/bb_gfx.js and the recorded v1 editor/pack work exist. Verify edit, persistence/export/import and in-match application on the current shipped bundle. |
| EDIT-4 | Custom powerups. | Partial: wasm/www/bb_powerups.js, bb_soak.js and recorded device/headless framework tests exist. Current public build authoring and live-play acceptance remain open. |
| LAUNCH-1 | In-game launcher styled around BB2, with BB2/3/4/5 listed, unavailable packs disabled, and direct entry into the selected game's battle setup. No BB1. | Verified device BB2 route and 2–5 lineup; only BB2 is enabled. Full presentation acceptance, including launcher audio, is not recorded. Later game packs and launcher re-theming are deferred; no single-player work. |

## Expanded battle setup — menu inventory

L/R changes pages. On the option rows, the D-pad moves the cursor or changes values; on SEATS, left/right picks a seat and A toggles MAN/COM.

| Page | Rows and values in the current build |
| --- | --- |
| PG0 BATTLE | SEATS: P1–P4, MAN/COM; STAGE: 1–8. |
| PG1 RULES | COM LEVEL: 1–9; TIME: 1:00, 2:00, 3:00, 5:00, INF; BATTLE: first to 1–5 wins. These are stock settings exposed on this page. |
| PG2 BOMBS | COUNT: 1–5 starting bombs; G-BOMBER: OFF/ON (stock setting). |
| PG3 ARENA | BLOCKS: FULL/MED/MIN/OPEN; ITEMS: ALL/SOME/NONE (SOME is stock); SUDDEN: OFF/ON (custom squeeze). |

## Pending — acceptance requested 2026-12-15

1. **Natural sudden death (BTL-2).** Check unmodified stock battle settings for a native sudden-death option or short-timer trigger. Let the shortest stock timed round expire through normal play with survivors; document the stock result. Then run the expanded menu at TIME=1:00 and SUDDEN=ON through the normal UI with no timer or WRAM writes. Capture the countdown, squeeze and round result; compare with OFF. Earlier forced expiry isolated the timer and squeeze after idle players died before timeout. It does not establish the natural countdown path, nor rule out a native setting. Use human-controlled surviving seats rather than rerunning the idle COM test.
2. **Live two-client netplay (NET-1).** Use two independent headless-browser contexts or separate profiles, not two tabs sharing storage and not loopback. Use the same release build on both, load each ROM locally, and exercise the target's real transport: host/create, join, seat, launch, independent movement/bombs on both clients, and match completion. Record artifact hash, URL/transport, rollback/desync evidence and exact failures per target. Local/simulated cases cannot close this gate.
3. **Editor workflows (EDIT-1 through EDIT-4).** For each of arena (including collision), graphics, powerup and stage gimmick, make a recognizable change through the authoring UI, save/export or share it, reload/import in a separate clean session, and play a match proving the intended effect. Record which step fails or is missing and finish missing paths before sign-off. In particular, stage gimmick research is not a done editor.

## Release acceptance — separate from device verification

The current device build and GitHub master wasm/out/bb2.wasm matched the tested preview asset: 708577 bytes, SHA-256 af536836de3b9e8248ae18402e73db4890225d54dfa6161323c0af2c2bf96df5. GitHub master wasm/www/bb2.wasm was older (695658 bytes). Neither path alone proves what a deployed client serves. Record published URL/artifact, build hash, tested platform and smoke result independently for each target.

| Target | Recorded transport plan | Status |
| --- | --- | --- |
| Public Perchance | Platform-hosted relay | Public page responds; editor preview booted the tested build. Public served WASM and live multiplayer were not verified. |
| GitHub Pages | Manual WebRTC P2P signaling, without a new hosted server | The bb2-recomp repo Pages URL returned 404; actual release URL unconfirmed. Verify deployed client and multiplayer, not merely repo files. |
| Dist ZIP / APK | Direct WebSocket to existing lobby as recorded for the packaged client | Current package paths, hashes and live smoke unverified. Check archive and APK separately. No ROM ships in either. |

## Work remaining

- Confirm physical controller-to-seat routing without reimplementing verified multitap.
- Identify current release artifacts/URLs, reconcile the stale web bundle, and run target-by-target checks. Include live rollback matches and editor workflow checks rather than treating loopback/probes as shipped features.
- Close the specifically unproven battle and editor behaviors above. Compare earlier device records when requirements conflict (for example, rendering approach or save handling); mark unresolved acceptance rather than assuming older notes are current.
- Original wording and any requirements not recoverable from the surviving record remain unknown. Extend this checklist from evidence or explicit corrections, not guesses.
