# Super Bomberman 2 battle port — requirements and status

Baseline: device tree, 2026-12-15; tested core commit 58ded3e. See [maintainer instructions](AGENTS.md) and [dated work log](CURRENT_TASK.md). This is a reconstruction from recorded requirements and later corrections, not a claim that the original checklist survives in full.

Status distinctions: **Verified** means the stated test passed, not that a public release was checked. **Partial** means some implementation or evidence exists but acceptance is open. **Deferred** is explicitly outside the current BB2 work. **Unknown** is an unresolved requirement or missing evidence, not a pass or an implementation failure.

| ID | Requirement | Evidence and open acceptance |
| --- | --- | --- |
| CORE-1 | Freestanding static-recomp WASM for the Super Bomberman 2 (USA) base ROM; battle only; player supplies ROM; no ROM distribution. Reuse the house web shell and SNES runtime rather than adding an SDL/desktop runtime. | Verified device boot, live battle frames, and browser-preview boot from a locally cached ROM. Shipping artifacts must each be checked for ROM exclusion. |
| CORE-2 | One cross-platform web build for desktop/mobile: ROM validation and caching, scaled canvas, WebAudio, keyboard/touch/gamepad input, PWA assets, and reproducible WASM synchronization. | Basic shell and browser boot observed; physical inputs, mobile/audio/PWA acceptance and release synchronization are not signed off. Recovered notes call for WebGL; exact renderer compliance remains unverified. |
| BTL-1 | Expand the stock **in-game** battle setup; no separate shell settings page, no extra customization hub, no single-player detour. Retain stock choices and add rows on pages flipped by L/R. D-pad adjusts values. | Verified: BATTLE (seats, stage), RULES (COM, timer, first-to), BOMBS (count and G-BOMBER), ARENA (blocks, items, sudden death). 32868a9 and 58ded3e device/headless tests cover page movement, cursor restore, option writes, round-start grants and arena effects. Custom strips are host-composited into the in-game flow; current preview booted a match but did not verify the ARENA strip and rendered effects. Do not assume older renderer-specific implementation targets were satisfied. |
| BTL-2 | Arena rule changes affect the live match and collision, not just rendering. | Verified OPEN on live collision, item-marker planting/removal paths, and four SUDDEN rings with timer handback. Open: natural NONE drop scenario, ALL item collection, final post-squeeze result, and a render-only capture with no debug reads after apply. |
| BTL-3 | In-game powerup drop controls: overall frequency and per-item availability and frequency. Preserve the selected arena's stock distribution by default. | Partial. PG4 DROPS controls the table-driven soft-block queue: STOCK/OFF/HALF/2X overall and OFF/1X/2X for Bomb Up, Fire Up, Speed Up, Full Fire, Kick (1624), Punch (1626; also +1 bomb range), PWR BOMB (1628; persistent +1-range bombs) and MAX BOMB (162a; persistent maximum-range bombs). Default preserves the arena queue. Code 160a is in every arena queue but its effect is unconfirmed (suspected fire-down), so it has no row yet. Other item-specific controls and live netplay acceptance are open. Coordinate-assigned pickups and ARENA ITEMS are separate. Codes 1604 and 160e occur in no arena queue (verified live histories for all eight arenas), so they have no weight row. |
| BTL-4 | In-game starting loadout: starting speed and configurable starting powerups, alongside the existing bomb count. | Planned. Verify safe native values and which abilities can be granted at spawn. Starting blast range is a candidate. |
| BTL-5 | Investigate native Heart protection separately from any custom health rule. | Stock battle is normally one-hit KO. User reports an ordinary Heart pickup absorbs one hit and the Golden Bomber Heart prize grants starting protection across subsequent battles during its bonus period. Verified 2026-12-16: code 1604 appears in no arena live battle table queue (also no 160e), so it is not a battle block drop. Its pickup grant sets f3=4 and increments heart count e5, but in battle it is inert: no passive blast protection (bomb-center and adjacent flame, matched control identical), no activation by X/Y/B/L/R/Select/A, no on-death revival within 550f, and no damage-path code reads e5/f3. Treat ordinary 1604 as story-mode inventory code with no battle effect; no DROPS row. The Golden Bomber Heart prize remains separate and unverified: determine its state, lifetime and whether it reuses e5/f3 before specifying any rule. Do not assume a general HP system. |
| LOCAL-1 | Four independent human battle seats via multitap; retain MAN/COM selection. | Verified port-2 multitap and seats P1–P4 from WASM input through live guest movement, using device test wasm/multitap_probe.mjs. Five hardware slots do not imply five battle seats. Physical controller enumeration/mapping and reconnect on release clients remain open. Older claim that multitap was absent is superseded. |
| NET-1 | Online lobby and rollback are original core scope, not a stretch goal. Reuse established lobby/rollback architecture; no requirement for the user to host a new server. | Partial: device save/load/resim and two-instance agreement, shell loopback, lobby wiring, desync checks and guarded save-state path have recorded tests. Live two-client create/join/launch/play, COM-filled slots, reconnect or failure handling, and frame budget on release clients are not signed off. |
| EDIT-1 | Custom arena editor, including collision and reusable stage data. An unchanged Dump/Apply must be lossless; intentional layout changes must restore both visuals and collision at the next round of that arena and leave native drop initialization and consumption intact. | Device repair: exact no-op and sparse stage-scoped edits to ordinary floor/soft blocks only. Persistence is local to the running core; no custom-layout netplay, import/export or published target acceptance in this repair. See work log for test coverage. |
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
| PG4 DROPS | RATE: STOCK/OFF/HALF/2X. BOMB UP and FIRE UP: OFF/1X/2X relative weight. |

## Pending — acceptance requested 2026-12-15

1. **Natural sudden death (BTL-2).** Check unmodified stock battle settings for a native sudden-death option or short-timer trigger. Let the shortest stock timed round expire through normal play with survivors; document the stock result. Then run the expanded menu at TIME=1:00 and SUDDEN=ON through the normal UI with no timer or WRAM writes. Capture the countdown, squeeze and round result; compare with OFF. Earlier forced expiry isolated the timer and squeeze after idle players died before timeout. It does not establish the natural countdown path, nor rule out a native setting. Use human-controlled surviving seats rather than rerunning the idle COM test.
2. **Live two-client netplay (NET-1).** Use two independent headless-browser contexts or separate profiles, not two tabs sharing storage and not loopback. Use the same release build on both, load each ROM locally, and exercise the target's real transport: host/create, join, seat, launch, independent movement/bombs on both clients, and match completion. Record artifact hash, URL/transport, rollback/desync evidence and exact failures per target. Local/simulated cases cannot close this gate.
3. **Editor workflows (EDIT-1 through EDIT-4).** For each of arena (including collision), graphics, powerup and stage gimmick, make a recognizable change through the authoring UI, save/export or share it, reload/import in a separate clean session, and play a match proving the intended effect. Record which step fails or is missing and finish missing paths before sign-off. In particular, stage gimmick research is not a done editor.

## Battle setup expansion — research and acceptance

Keep all new settings in the in-game L/R battle pages, not in the editor or browser shell. Proposed grouping: DROPS for arena pickups and LOADOUT for round-start grants. Keep an explicit stock/default setting and document the interaction with ARENA ITEMS; never silently flatten arena-specific defaults.

1. **DROPS (BTL-3):** Compare stock USA battle stages. Identify the actual per-item source, distinguishing block-hidden pickups, fixed stage pickups and stage gimmicks. Record which items are present and how often using stock data where available, or controlled repeatable rounds with recorded sample sizes. Separate overall drop frequency from the relative weights of allowed items. Verify stock/default reproduces the stage baseline; a disabled item never drops from the source it controls; a changed weight measurably changes the distribution; and an empty pool gives no drops. Verify normal block break, visible pickup, and actual collection rather than counting synthetic markers alone. PG4 now exposes the eight verified queue items; 160a stays unlabelled pending identification of its effect and placement-time stacking.
2. **LOADOUT (BTL-4):** Verify starting speed via movement and starting grants via in-match use. Candidate grants: blast range and abilities such as kick or punch, only if confirmed to exist in BB2 battle. Check human and COM seats, round reset, stock defaults, and no duplicate grants. Keep loadout grants separate from whether that item can drop.
3. **HEART (BTL-5):** Stock battle is normally one-hit KO. User reports an ordinary Heart pickup absorbs one hit and the Golden Bomber Heart prize grants starting protection across subsequent battles during its bonus period. Verified 2026-12-16: code 1604 appears in no arena live battle table queue (also no 160e), so it is not a battle block drop. Its pickup grant sets f3=4 and increments heart count e5, but in battle it is inert: no passive blast protection (bomb-center and adjacent flame, matched control identical), no activation by X/Y/B/L/R/Select/A, no on-death revival within 550f, and no damage-path code reads e5/f3. Treat ordinary 1604 as story-mode inventory code with no battle effect; no DROPS row. The Golden Bomber Heart prize remains separate and unverified: determine its state, lifetime and whether it reuses e5/f3 before specifying any rule. Do not assume a general HP system. Only specify a custom health rule if separately requested.

For each implemented option, verify that opening and leaving setup with stock values preserves stock behavior and that peers with the same settings reproduce the same simulation under rollback. The earlier natural sudden-death, live netplay and editor gates remain open.

## Active work package — deeper battle setup

The next implementation work follows the dated plan in CURRENT_TASK.md: first establish stock item behavior across arenas, then add DROPS controls; next establish native starting-state fields before adding LOADOUT; investigate health independently. No menu row is considered complete from a WRAM injection or synthetic marker alone. Each setting must have a stock/default regression and a normal-match proof.

DROPS has its own L/R page. STOCK with both weights at 1X passes through without writes; changing weights at STOCK keeps the stock total but changes the mix. HALF rounds up; 2X is capped at 64. These are counts in the 64-slot queue, not a guarantee a match will expose every item. ARENA ITEMS remains separate and can affect markers independently of the block-drop queue. LOADOUT is planned as an in-game page. Health gets its own row/page only if the underlying rule is real and deterministic.

Acceptance gates for this package:
- stock/default item source and arena-specific behavior documented with sample counts and fixed-placement separation;
- per-item toggle and frequency control proven on natural block-break drops and collection;
- starting speed/ability grants proven at normal round start and reset correctly;
- health behavior classified as native, invulnerability, or a deliberate custom rule before implementation;
- all implemented controls included in setup persistence and rollback determinism, with device commit and evidence.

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

### Research update — 2026-12-15
- The first additional item census (item80, stages 0–7) had no controlled, confirmed block-break clears; it observed no stage 00 or BG2 1600 markers. It is inconclusive for distribution and must not be treated as proof of absent drops.
- Re-run held-bomb probe item123 on stages 1–6 returned no verified blast on any arena, including stage 5. Its prior description of stage 5 as a positive control is not reproduced. The protocol is not a valid drop experiment: it bombs at spawn, where no confirmed soft block is in range, infers blast from brightness rather than fire/map changes, and may have invalid stage-override timing. Treat all item123 output as inconclusive for drop behavior; do not claim stage-gated detonation from these runs.
- No new menu controls are implemented. BTL-3/4/5 remain planned; next probe must prove its stage selection by rendered stage identity, use the verified stage-5 route from item67 to a known soft block, then capture blast map/staging deltas and item pickups before comparing arenas.
- Normal Battle setup selection now verified across all eight arenas by exact 221-cell collision fingerprints. Controlled four-human runs reproduced both drops and pickup on stage 0, a no-drop clear on stage 4, and a drop on stage 5 (zero-based). Rates, native selection logic and full item mapping are still open; see CURRENT_TASK.md.
