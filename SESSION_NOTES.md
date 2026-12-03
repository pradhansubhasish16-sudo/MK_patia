# MK Patia — Session Summary & Handoff Notes

**Last Updated:** 2026-12-03  
**Workspace:** `D:\IT\Website\MK_Patia`

---

## What This Project Is About

**MK Patia** is a Mortal Kombat–style 2.5D 3D arena fighting game built with **Three.js + TypeScript + Vite**, where real-life friends are turned into playable 3D fighting models with custom roasts, personality-driven moves, and finishers.

- **Current Fighter:** **Sidhant "Hondu"** (`SIDHANT_CONFIG` in `src/data/fighters.ts`) — Heavy Tank / Brawler archetype:
  - **Passive:** *No-Neck Armor* (super-armor during Heavy Punch)
  - **Moves:** *Quick Jab* (Light), *Hondu Haymaker* (Heavy), *Cold-Call Charge* (Special dash tackle using 50% Roast Meter)
  - **Finisher:** *ROASTALITY — HARD SELL: DEAL CLOSED!* (triggered on *FINISH HIM!*)
- **Core Systems:**
  - `src/engine/GameEngine.ts`: Match loop, hit-stop, separation, Roastality sequence, AI vs Player flow
  - `src/engine/Fighter.ts` & `src/engine/AIController.ts`: Fighter state machine, hit/hurtboxes, AI behavior
  - `src/engine/AnimationController.ts`: Mixamo GLB/FBX loading, animation retargeting, PBR material setup
  - `src/engine/Arena.ts`, `src/engine/CameraController.ts`, `src/engine/VFXManager.ts`, `src/engine/SoundFX.ts`: Arena lighting/stage, dynamic fighting camera, impact particles, WebAudio SFX
  - `src/ui/HUD.ts` & `src/style.css`: Health bars, Roast Meter, callout banners, portraits, controls bar

> **Session Protocol (see `AGENTS.md`):** When the user asks to go through `SESSION_NOTES.md` at the start of a session, review this file to resume work, and automatically update `SESSION_NOTES.md` with the new session's changes and next steps when the user says they are going to end / stop.

---

## What We Accomplished (2026-12-01 / 2026-12-02)

### 1. 5-Fighter Self-Contained GLB Roster (`src/data/fighters.ts`, `public/assets/fighters/`)
- Completed migration to self-contained `.glb` + `portrait.png` + `rig_report.json` assets (via `scripts/blender/clean_fighter.py`) across all 5 playable characters, using nicknames cleanly (with `<NICKNAME> [SHADOW]` crimson tinting in mirror matches):
  - `sidhant` (**HONDU**, 39 bones, `1.8m`, 3,278 tris)
  - `arijit` (**PIG**, 66 bones, `1.8m`, 3,028 tris)
  - `aswini` (**CHATTA**, 66 bones, `1.8m`, 2,810 tris)
  - `padhy` (**PADHY**, 66 bones, `1.8m`, 3,140 tris)
  - `pullock` (**PULLOCK**, 66 bones, `1.8m`, 3,920 tris)

### 2. Full Arcade Flow, Live 3D Character Select & UI Polish
- **`src/engine/GameEngine.ts` & `src/ui/ArcadeScreens.ts`:**
  - Implemented top-level state machine: `TITLE` → `SELECT` → `VS_SPLASH` (`1.8s` wall-clock transition) → `FIGHT` → `POST_MATCH`.
  - Added `ARCADE (1P VS CPU)` and `VERSUS (2P LOCAL)` modes, `BACK [ESC]` / `CHARACTER SELECT [C]` navigation, `PLAY AGAIN [R]`, and kept `Tab` / `Q` keyboard quick-swap shortcuts.
  - Built live 3D Character Select previews with cached preview rigs (`preloadRosterAssets`, in-place `setMirrorTint`, `dispose()` cleanup) and `HP` / `SPEED` / `POWER` stat bars (`getFighterDisplayStats` in `src/data/fighters.ts`).
  - Added mobile/tablet responsive on-screen touch controls (`#mk-touch-controls` in `src/ui/HUD.ts` and `src/style.css`).
- **`src/ui/HUD.ts` & `src/style.css`:**
  - Added Best-of-3 round-win indicator pips (`.round-pips` / `.round-pip.won`) directly under both health bars.
  - Fixed bottom-left Roast Meter label collision at 100% meter by hiding `#p1-roast-title` (`ROAST METER`) whenever `#p1-special-badge` (`<SPECIAL> READY [L]`) is shown.
  - Removed leftover `Tab` / `Q` swap pills from `.controls-strip`.
- **`src/engine/CameraController.ts` & `src/engine/Arena.ts`:**
  - Widened `TITLE` camera framing (`title_orbit`, `radius = 6.2`, `y = 1.62`) with flanking fighters at `x = ±2.15` so both frame the `MK PATIA` logo cleanly.
  - Added `buildPatiaSkyline()` in `src/engine/Arena.ts` with distant rooftop silhouettes and dark-neon `PATIA` (amber) / `KIIT SQ` (cyan) background signs.

### 3. Best-of-3 Combat, Animation Fixes & Per-Character QA
- **`src/engine/GameEngine.ts`, `src/engine/Fighter.ts`, `src/data/fighters.ts`:**
  - Upgraded matches to Best-of-3 (`ROUNDS_TO_WIN = 2`, `'round_over'` phase with wall-clock `roundTransitionEndMs` and `phase !== 'fighting'` KO double-trigger guard); non-deciding wins trigger `K.O.!` / `TIME OVER!` → next round reset, while `FINISH HIM!` / `ROASTALITY` trigger only on match point.
  - Tuned attack and special damage down ~30%, updated `isHeavyMove` classification (`attack_heavy` / `special` or `knockback >= 1.1`), and tightened heavy/special hit-stop to `45–60ms` with camera shake.
  - Smoothed heavy hitstun recovery (`0.25s` crossfade back to `idle` + `0.35s` wake-up invulnerability `wakeupInvulnTimer`) and Roastality victory turn (`0.2s` smoothstep yaw lerp + `0.22s` crossfade).
  - Re-aligned strike slice windows and playback speeds (`1.38x–1.85x`) across all 5 fighters (`src/data/fighters.ts`) and tuned Special dash/strike timing (`dashDuration * 0.42`, `maxDuration >= 0.45s`) in `Fighter.ts`: notably switched Pullock's `punch_heavy` (`Kung_Fu_Punch`) to `2.25..3.75s`, his `High Drift` Special to `_360_Power_Spin_Jump` (`0.75..2.05s`), and restored full `6.0s` `Dont_You_Dare` for `victory`/`roastality` with camera-facing yaw (`0.72 rad`).
- **`src/engine/AnimationController.ts`:**
  - Added proportional `Hips.position.y` retargeting (`sourceHipsYScale = restHips.y / fbHips.y`) for fallback GLB clips, fixing Pullock's `+0.203m` floating-feet offset during native strikes.
- **`src/engine/AIController.ts`:**
  - Prevented cornered AI (`|ai.x| > 4.5`) from stepping backward into arena walls and tightened heavy mid-range poke distance to `dist <= 1.88`.

### 4. Procedural Audio, Menu MP3 BGM & Offline Sarvam Odia Roast Assets
- **`public/assets/audio/bgm/menu_theme.mp3`, `src/engine/SoundFX.ts`, `src/engine/GameEngine.ts`:**
  - Moved the root Odia menu rap track (`ପଟିଆ_ଆରେନା.mp3`) to `public/assets/audio/bgm/menu_theme.mp3` (`3,134,312` bytes).
  - Added MP3 BGM loader (`playBgm`, `fadeOutBgm`, `stopBgmImmediate`, `setBgmDucked`, `disposeBgm`) in `SoundFX.ts` supporting `menu_theme.mp3` (default volume `0.5`, looping exclusively on Character Select `SELECT`, fading out/stopping immediately once character selection locks so there is zero spillover into `TOWER_LADDER`, `VS_SPLASH`, or `FIGHT`, resuming if `Backspace` unlocks, and Mute toggle sync).
  - Prepped MP3 BGM slots for `fight_theme.mp3`, `boss_theme.mp3`, and `victory_theme.mp3` under `${import.meta.env.BASE_URL}assets/audio/bgm/` with silent automatic fallback to procedural WebAudio `arcadeBgm` loops when absent.
- **`src/audio/uiSfx.ts`, `src/audio/bgm.ts`, `src/engine/SoundFX.ts`:**
  - Added procedural Web Audio UI SFX (`uiSfx`), `arcadeBgm` (`'fight'` synth bassline with KO ducking + 120-BPM `'victory'` funk beat with ~22% ducking during active Roastality voice lines), and layered `SoundFX` heavy hit slap/thump + metallic `BLOCKED` clang partials, all wired to the Mute toggle (`#arcade-mute-btn`).
  - Wired directed Odia Roastality `.wav` playback (`ROAST_KEYS_BY_FIGHTER_ID`: `sidhant`→`hondu`, `arijit`→`pig`, `aswini`→`chatta`, `padhy`→`padhy`, `pullock`→`pullock`) via `SoundFX.playRoast()` / `stopRoast()` using `${import.meta.env.BASE_URL}assets/audio/roasts/<winner>_vs_<loser>.wav` and `${import.meta.env.BASE_URL}assets/audio/roasts/subtitles.json`, with silent graceful fallback when a `.wav` clip is missing, no finishing dialogue or roast audio in mirror matches (`winner === loser`), Mute toggle support, and immediate stop/reset on `PLAY AGAIN [R]`, `RETRY STAGE [R]`, `NEXT CHALLENGER [ENTER]`, and `CHARACTER SELECT [C]`.
- **`scripts/generate_roasts.py`, `.gitignore`, `.venv`, `public/assets/audio/roasts/`:**
  - Added `.env` to `.gitignore` and installed `sarvamai` (`0.1.50`) + `python-dotenv` in `.venv` (no Sarvam dependencies added to `package.json` or `src/`).
  - Updated `scripts/generate_roasts.py` (`language_code="od-IN"`, `model="bulbul:v3"`, `speech_sample_rate=24000`, 5 male voices: `shubh`, `aditya`, `rohan`, `rahul`, `anand`) and generated `subtitles.json` + directed `.wav` roast clips in `public/assets/audio/roasts/` (16 `.wav` clips currently present; pending clips fall back silently to subtitle-only display).

### 5. CPU Difficulty Selector & "PATIA TOWER" Arcade Ladder
- **`src/engine/AIController.ts`, `src/ui/ArcadeScreens.ts`, `src/ui/HUD.ts`, `src/style.css`:**
  - Added a 3-pill CPU Difficulty selector (`CHILL`, `PATIA` default, `TOXIC`) on Character Select for 1P modes (`tower` and `quick`, hidden in `versus`). `CHILL` relaxes reactions/blocking/specials; `PATIA` uses balanced spacing; `TOXIC` tightens spacing, blocks strings, punishes whiffs, and aggressively triggers specials at 100% meter.
- **`src/engine/GameEngine.ts`, `src/engine/Fighter.ts`, `src/engine/AnimationController.ts`, `src/ui/ArcadeScreens.ts`, `src/ui/HUD.ts`:**
  - Added 3 Title Screen modes: `PATIA TOWER (ARCADE LADDER)`, `QUICK MATCH (1P VS CPU)`, and `VERSUS (2P LOCAL)`.
  - Implemented the 4-stage `PATIA TOWER` ladder (`TOWER_LADDER` 2.2s vertical ladder overlay from `FINAL BOSS 4/4` down to `STAGE 1/4` with defeated opponents dimmed/crossed and the current challenger highlighted before transitioning into `VS_SPLASH`).
  - Buffed Stage 4 (`FINAL BOSS`) with a subtle golden rim aura (`setBossAura` + golden `PointLight` + golden ring), `+20%` max HP, one-tier-higher AI aggression (`setBossBoost`), and a `[PATIA BOSS]` HUD tag.
  - Added `NEXT CHALLENGER [ENTER]` on Stage 1–3 Roastality wins, `KING OF PATIA` championship screen (winner portrait, difficulty badge, clear time) on Stage 4 clear, and `RETRY STAGE [R]` + `CHARACTER SELECT [C]` on tower stage defeat.

### 6. MK-Style Combat Mechanics Overhaul (`src/engine/Fighter.ts`, `src/engine/GameEngine.ts`, `src/engine/AIController.ts`, `src/engine/VFXManager.ts`, `src/data/fighters.ts`, `src/ui/HUD.ts`, `src/ui/ArcadeScreens.ts`, `src/style.css`)
- **Dial-a-Combo Strings, Special Cancels & Input Buffer:**
  - Added 120ms input buffer, `+frame` Light hitstun (`0.38s`), and 3-hit dial-a-combo chains (`J → J → K` for 1P / `, → , → .` for 2P) plus Special-cancels from Light/Heavy hit frames into Specials (`L` / `/`), triggering `2 HITS! KOMBO!` / `3 HITS! KOMBO!` HUD callouts (`resolveCombatHits`, `applyHitFeedback`).
- **Jumping, Aerials, MK Uppercut & Dash/Backdash:**
  - Added vertical jump/juggle physics (`y`, `velocityY`, `airMoveVelX`, `startJump`, `launchAirborne`) on `W` (`↑` in 1P / P2 in `versus`) with cross-up separation bypass (`y > 0.55` in `resolveFighterSeparation`), aerial attacks while airborne, MK Uppercut (`S + K` / `↓ + .`) with launch + `KHATAK! UPPERCUT!` callout, and `ShiftLeft` / double-tap `A`/`D` (`←`/`→`) dash/backdash.
- **Close-Range Throw & Guard Break Fatigue:**
  - Added close-range block-bypassing Throw (`E` for 1P / `O`, `Numpad0`, `'` for 2P) via `startThrow` / `receiveThrow` / `executeThrow` (`THROW!` callout + burst VFX).
  - Added `guardFatigue` accumulation on blocked hits culminating in `GUARD CRUSH!` stagger + burst VFX (`VFXManager.spawnGuardBreakBurst`).
- **Unique Fighter Special Archetypes:**
  - Extended `SpecialMoveConfig.kind` (`'dash' | 'projectile' | 'flurry' | 'spin_launcher' | 'slam'`): Hondu *Cold-Call Charge* armored `dash`, Padhy *Legal Notice* flying 3D `projectile` (`ActiveProjectile` pool with `VFXManager.createProjectileMesh` that players can jump over cleanly), Chatta *Chatta Rush* 2-hit `flurry`, Pullock *High Drift* launching `spin_launcher`, and Pig *Pig Rush* heavy guard-crushing `slam` (`guardFatigueGain: 65`).
- **AI Combat Upgrades & Touch/Legend UI:**
  - Updated `AIController` to chain `J→J→K` combos, jump over incoming projectiles (`patia`/`toxic`), throw turtling players, anti-air uppercut jumping opponents, and trigger Specials from `dist >= 1.15` (and up to `7.5m` for `projectile`).
  - Added touch Jump (`▲`) & Throw (`THRW`) buttons (`HUD.ts` + `style.css` mobile `390px` fit) and updated `.controls-strip` + `.title-controls-legend`.

- **Data-Driven Personality Combos (2 Signature Routes per Fighter + FIFO Dial Queue):**
  - Replaced the shared generic chain with 10 unique personality-inspired combo routes (`ComboRouteConfig` in `src/data/fighters.ts`, themed directly from `menu_theme.mp3` & `subtitles.json`), a FIFO `comboQueue` in `src/engine/Fighter.ts` so fast MK dial-a-combo inputs connect reliably across hit-stop frames, dynamic `AIController` continuation (`getNextComboButtons()`), custom HUD combo callouts (`<COMBO NAME> · <N> HITS!`), and combo lists on Character Select cards (`ArcadeScreens.ts`) and `.controls-strip` (`HUD.ts`):
    - **HONDU:** `J·J·K` *Gote Mutha* (high meter) · `J·K` *Gym Fees Paid* (armor + guard crush)
    - **PIG:** `J·J·K` *Singda Jhapi* (armor brawler) · `J·K·K` *Bhoka Dhakka* (heavy guard crush)
    - **CHATTA:** `J·J·J·K` *Dham-Dham Bomb* (4-hit rushdown) · `J·K` *Crocs Check* (juggle launcher)
    - **PADHY:** `J·J·K` *Toxic Tufan* (heavy pushback, borrowing `Boxing_Guard_Right_Straight_Kick` via 66-bone shared rig) · `J·K` *Tarikh Meeting* (launch → cancel into *Legal Notice*)
    - **PULLOCK:** `J·J·K` *Slow-Motion Chill* (armored counter) · `J·K·K` *Ude Bina Wing* (360° air launcher)

- **Curated Lightweight Animation Pack & MK Sweep (`scripts/extract_shared_moves.py`, `public/assets/fighters/shared_moves.glb`, `src/data/fighters.ts`, `src/engine/Fighter.ts`, `src/engine/AnimationController.ts`):**
  - Built `scripts/extract_shared_moves.py` to extract 26 curated, loop-trimmed, Hips-height-normalized animations from `.glb files for all type of motions/` into a single compact `public/assets/fighters/shared_moves.glb` (`4,498 KB` / `~4.39 MB`, preloaded cleanly in `preloadRosterAssets()`).
  - Added universal MK Sweep (`S+J` / `↓+,`, `Leg_Sweep` + `SWEEP KNOCKDOWN!` callout), `Step_Back` backdash, `Face_Punch_Reaction`/`Slap_Reaction` hit staggers, `dying_backwards` KOs, and per-fighter personality clips: Hondu (`Confident_Walk`, `bicep_curl` taunt, `Roundhouse_Kick`), Pig (`Monster_Walk`, `Angry_Ground_Stomp_2` taunt, `Charged_Ground_Slam`), Chatta (`Quick_Walk`, `Block10`, `Backflip_Sweep_Kick`), Padhy (`Charged_Spell_Cast` for *Legal Notice*, `mage_soell_cast_1`, `Dodge_and_Counter`, `Formal_Bow` taunt), and Pullock (`Unsteady_Walk`, `Stand_and_Drink` taunt, `Jump_with_Arms_Open` for *Ude Bina Wing*, `mage_soell_cast_1`).
  - Assigned **5 unique female / K-Pop victory & Roastality dances** (zero duplicates, front-facing): **HONDU** → `Superlove_Pop_Dance`, **PIG** → `Crystal_Beads`, **CHATTA** → `Cherish_Pop_Dance`, **PADHY** → `Bubble_Dance` (native), **PULLOCK** → `Magic_Genie` (removed old `0.72` Pullock victory yaw override in `Fighter.ts`).

- **Personality Spells (`S+L` / `↓+/` — `35%` Meter) & Slowed Meter Balance (`src/data/fighters.ts`, `src/engine/VFXManager.ts`, `src/engine/SoundFX.ts`, `src/engine/Fighter.ts`, `src/engine/GameEngine.ts`, `src/engine/AIController.ts`):**
  - Rebalanced Roast Meter gains uniformly (`0.45×` inside `Fighter.gainMeter()`) so single combos build ~`30–33%` meter instead of flooding `L` Specials / Spells.
  - Added procedural 3D Spells (`VFXManager.createSpellMesh` + `SoundFX.playSpellCast`) triggered via `S+L` (`↓+/` in `versus`, `BLK+SPEC` touch) at `35%` Roast Meter (`HUD` shows `<SPELL> READY [S+L]` at `35%–49%` and `<SPECIAL> READY [L]` at `50%+`):
    - **HONDU — *Belly Unleash*:** Swells `mixamorig:Spine` (`AnimationController.setBellyPulse`) forward in an armored lunge + amber shockwave (`45` guard fatigue).
    - **PIG — *Piglet Stampede*:** Releases 3 cute pink 3D baby piglets from behind Pig that sprint low along the floor (`y < 0.68m`, jumpable).
    - **CHATTA — *AAHHH! Scream*:** Native `Shouting_Angrily` cast firing crimson `"AAHHH!!"` sonic shockwave rings + scream synth (`38` guard fatigue).
    - **PADHY — *Court Summons*:** Casts a spinning white legal `"SUMMONS"` paper across the arena.
    - **PULLOCK — *Bhanga Ladu*:** Lobs a glowing emerald Bhanga Ladu in a rainbow arc that applies `BHANGA HIGH! 0.7× SLOW!` (`Fighter.applySlowDebuff(3.0)`, green ring visual).

- **Clean Match HUD & Toggleable `[I]` Move List & Controls Modal (`src/ui/HUD.ts`, `src/engine/GameEngine.ts`, `src/style.css`):**
  - Removed `.controls-strip` from the match HUD (`src/ui/HUD.ts`, `src/style.css`), leaving `.mk-hud` bottom padding (`22px`) and bottom-corner Roast Meter bars clean and unobstructed.
  - Added `#mk-moves-btn` (`[I] MOVES`) neatly beside `#arcade-mute-btn` (`right: 60px; top: 14px; height: 38px`) with widened `.mk-top-bar` right padding (`164px` desktop, `122px` mobile).
  - Built `#mk-moves-modal`, a dark-glass MK-style Move List & Controls overlay populated dynamically from `src/data/fighters.ts` (1P shows P1 portrait, name, archetype, passive trait, Basic Controls, Normals including `S+J` Sweep & `S+K` Uppercut, Signature Kombos, Spell `S+L`, Special `L`, and Roastality `Space`; 2P Local Versus renders a `.two-col` layout with P1 left and P2 right).
  - Integrated match pause/resume in `GameEngine.ts` (`isMoveListOpen`, `setMoveListOpen`): pressing `I` or clicking `#mk-moves-btn` pauses simulation, timer, and AI (preserving `roundTransitionEndMs`); pressing `I`, pressing `Escape`, clicking backdrop, or clicking `RESUME [I / ESC]` resumes cleanly; auto-closes when returning to Title or Character Select.

### 7. Session Updates (2026-12-03) — `hondu_New.glb` Rigging, Dance Polish, Arena & Camera Fixes
- **New Formal Hondu Model (`public/assets/fighters/sidhant/model.glb`, `public/assets/fighters/sidhant/rig_report.json`):**
  - Replaced `public/assets/fighters/sidhant/model.glb` (`3619.29 KB`, `2,970` tris, 66-bone `SmartRigArmature`) using `_raw_assets/sidhant/hondu_New.glb` via Blender 5.3 MCP.
  - Normalized height to `1.80m` (`-Y` forward, grounded `z = 0`), downscaled the 3 embedded textures from `2048×2048` to `1024×1024` preserving `Principled BSDF`, kept `Running`, and bound the 6 remaining clips (`Idle_10`, `Walking`, `Right_Uppercut_from_Guard`, `High_Kick`, `Left_Short_Hook_from_Guard`, `Jumping_Punch`) with valid Blender 5 `action_slot` (`OBSmartRigArmature`) NLA tracks; synced `public/assets/fighters/sidhant/rig_report.json`.
  - Updated `SIDHANT_CONFIG.animations.punch_light` (`Right_Uppercut_from_Guard`) in `src/data/fighters.ts` to `startTime: 0.28, endTime: 0.95, speed: 1.45`.
- **Victory & Roastality Dances (`src/data/fighters.ts`):**
  - Updated per-fighter dances: **HONDU** → `Love_You_Pop_Dance` (via `shared_moves.glb`), **CHATTA** → `FunnyDancing_02` (native), **PULLOCK** → `Dont_You_Dare` (native), **PIG** → `Crystal_Beads` (via `shared_moves.glb`), **PADHY** → `Bubble_Dance` (native).
- **Stage Width & Airborne Camera Framing (`src/engine/Arena.ts`, `src/engine/CameraController.ts`, `src/engine/GameEngine.ts`, `src/engine/Fighter.ts`):**
  - Expanded playable arena bounds to `18m` (`minX: -9.0, maxX: 9.0`) with Dash-Through and midair Jump-Over support.
  - Added airborne `maxY` camera tracking in `CameraController.update(dt, p1X, p2X, maxY = 0)` (`airLift = Math.max(0, maxY - 0.12)`, `targetY = 1.18 + airLift * 0.42`, `targetZ` clamped `3.65..8.2`, `targetLookY = 0.96 + airLift * 0.46`) and wired `Math.max(this.p1.y, this.p2.y)` in `GameEngine.ts`.

### 8. Session Updates (2026-12-03, Evening) — `new_sid_hondu.glb`, Facing/Pushbox Fixes & Combat Audio Polish
- **New Hondu Model (`_raw_assets/sidhant/new_sid_hondu.glb` → `public/assets/fighters/sidhant/model.glb`, `public/assets/fighters/sidhant/rig_report.json`):**
  - Replaced Hondu (`sidhant`) with `_raw_assets/sidhant/new_sid_hondu.glb` via Blender 5.3.0 MCP (`SmartRigArmature`, `66` bones, `Mesh_0` with `3,698` tris, `1.80m` height, `1024×1024` downscaled textures).
  - Kept native `Running` and `Walking` clips, bound the 5 remaining combat/idle clips (`Idle_10`, `Right_Uppercut_from_Guard`, `High_Kick`, `Left_Short_Hook_from_Guard`, `Jumping_Punch`) onto `OBSmartRigArmature`, and grounded their `mixamorig:Hips` vertical offsets so standing poses sit at `z ≈ 0.00m`.
- **Blender MCP Animation Yaw Drift Fixes (Backups in `_archive/2026-12-03_pre_yaw_fix/`):**
  - Audited and baked world-Z `mixamorig:Hips` yaw corrections directly into offending GLB clips so fighters never spin away or finish strikes facing backward:
    - `public/assets/fighters/sidhant/model.glb`: fixed `High_Kick` (previously turned `-133°` backward at the end).
    - `public/assets/fighters/padhy/model.glb`: fixed `Charged_Upward_Slash` (previously spun `-132°` / `-147°` backward during `0.65..1.50s`).
    - `public/assets/fighters/pullock/model.glb`: fixed `Kung_Fu_Punch` (previously punched `+94°` sideways / `-178°` backward), `Elbow_Strike` windup over-rotation, and `_360_Power_Spin_Jump` landing frame (now lands facing forward at `-3.7°` instead of `174.8°` backward).
    - `public/assets/fighters/shared_moves.glb`: fixed `Face_Punch_Reaction` (`hit_head`) and `Dodge_and_Counter` (Padhy `Tarikh Meeting` finisher) end yaw drift while preserving all 24 clips.
- **Opponent-Facing Lock & Grounded Pushbox Separation (`src/engine/Fighter.ts`, `src/engine/GameEngine.ts`):**
  - Added `Fighter.setOpponentX()`, `Fighter.faceOpponent(snap)`, and `Fighter.syncPosition()`, snapping facing toward the opponent at round start, on landing, on recovery from hitstun/knockdown, and on the startup frame of every light/heavy/combo/uppercut/sweep/throw/special/spell/taunt.
  - Replaced `MIN_SEPARATION` + dash-through bypass with `getMinPushboxSeparation()` (`clamp((p1.hurtboxWidth + p2.hurtboxWidth) * 0.7, 0.85, 1.0)` → `~0.94–0.98` world units): grounded fighters enforce a hard minimum horizontal pushbox separation (including corner-wall clamp handling) and sync positions immediately; cross-ups are permitted only while airborne (`maxY > 0.45`) and slide smoothly to the nearest side upon descending/landing.
- **Combat SFX & Menu Fade-Out (`src/engine/SoundFX.ts`, `src/audio/bgm.ts`, `src/engine/GameEngine.ts`):**
  - Replaced abrupt `stopBgmImmediate(true)` calls in `enterTowerLadder()` and `beginVsSplash()` (plus `confirmSelectSlot()`) with smooth proportional `fadeOutBgm(350)` on `menu_theme.mp3`.
  - Muted/removed the procedural `'fight'` BGM synth loop (`src/audio/bgm.ts`) and skipped missing fight/boss MP3 fetches in `GameEngine.playCombatBgm()` so combat SFX and Odia roasts stay loud and clean.
  - Upgraded `SoundFX` WebAudio impacts: light hits (mid-high filtered noise slap + `160Hz -> 56Hz` thump), heavy hits (`120Hz -> 45Hz` sub-bass drop + crunchy noise crack), blocks (dry percussive wood/leather thud), and KO / *Finish Him* (`95Hz -> 28Hz` resonant low boom + impact tail).

- **AI Victory Roastality & Missing-WAV Fallback (`src/engine/GameEngine.ts`, `src/engine/SoundFX.ts`):**
  - Replaced the abrupt `enterPlayerDefeat()` skip in `enterFinishHim()` with an `0.8s` `FINISH HIM!` beat (`aiRoastalityTimer`), after which AI (`p2`) automatically triggers `triggerRoastality(this.p2, this.p1)`: plays its finisher blow, displays the `ROASTALITY` banner + directed Odia subtitle + `tower_loss` / `default` post-match actions, plays `${winnerKey}_vs_${loserKey}.wav` symmetrically for P2/AI wins, and performs its camera-facing victory dance.
  - Added `unavailableRoasts` caching and `SoundFX.playVictoryStinger()` fallback in `SoundFX.playRoast()` so any missing `.wav` clip is caught silently with zero unhandled exceptions or console errors while still displaying the Roastality banner and subtitle.
- **Rigid Shoe Weights & ToeBase Track Filtering (Blender MCP + `src/engine/AnimationController.ts`):**
  - Backed up all 5 fighter GLBs to `_archive/2026-12-03_pre_shoe_fix/` and re-weighted all 5 fighter `.glb` models via Blender 5.3.0 MCP: locked vertices below the ankle (`wpos.z < foot_z - 0.010`) 100% to `mixamorig:LeftFoot` / `mixamorig:RightFoot` (removing `ToeBase` and `Leg` weight bleed: `sidhant` 254 verts, `arijit` 368 locked / 80 toe-cleared, `aswini` 749 / 4, `padhy` 235 / 3, `pullock` 211 / 0) with all clip counts preserved (`match=True`).
  - Added `LeftToeBase` / `RightToeBase` / `Toe_End` `.quaternion` track filtering in `AnimationController.ts` (`stripHorizontalRootMotion`) as a runtime safety net.

- **Roster Move Balance & Mechanics Polish (`src/data/fighters.ts`, `src/engine/Fighter.ts`, `src/engine/GameEngine.ts`, `src/engine/AIController.ts`):**
  - Lowered Pullock's `Bhanga Ladu` arc (`startY: 1.08`, `vy: 3.3`, `gravity: -11.5`) so it connects reliably against grounded opponents across mid-range (`~1.5–3.8m`).
  - Differentiated Padhy's `Court Summons` (`S+L`, slower `5.0 m/s` space-trapping summons, `10` dmg, `5` chip, `32` guard fatigue) from `Legal Notice` (`L`, fast `10.4 m/s` wave, `18` dmg, `6` chip, `40` guard fatigue).
  - Normalized Chatta's `Chatta Rush` (`flurry`) into a consistent 2-hit rushdown (`9 + 9 = 18` dmg, hit-1 `knockback: 0.42` via `Fighter.isFirstFlurryHit()` so hit 2 connects reliably).
  - Buffed Hondu's tank profile (`maxHp: 110`, `heavy.damage: 13`, `Cold-Call Charge` `damage: 19`, `guardFatigueGain: 52`), updated Pig's `Pig Rush` description to match `Charged_Ground_Slam`, and updated `Fighter.hasSuperArmor()` to honor `activeMove.hasSuperArmor` on heavy moves (enabling Padhy's `Spartan Verdict` armor while keeping Sweep/Uppercut unarmored).
  - Boosted `Patia Sweep` (`S+J`: `10` dmg, `0.84s` knockdown stagger, `34` blocked guard fatigue) and added AI sweep & air-attack mixups in `AIController.ts`.

- **Enemy-Facing `Block1` Guard Across All 5 Fighters (`public/assets/fighters/arijit/model.glb`, `src/data/fighters.ts`, `src/engine/AnimationController.ts`):**
  - Backed up `shared_moves.glb` and `arijit/model.glb` to `_archive/2026-12-03_pre_block1/`, centered `Block1` in `arijit/model.glb` via Blender 5.3.0 MCP (`Spine2` yaw `-5.0°` facing straight toward the opponent), and switched `SIDHANT_CONFIG`, `ASWINI_CONFIG`, `PADHY_CONFIG`, and `PULLOCK_CONFIG` `animations.block` from `Block10` to `{ clip: 'Block1', fallbackModelPath: SHARED_66_BONE_FALLBACK_GLB }` (matching `ARIJIT_CONFIG`'s native `Block1`).
  - Added `'block'` to `LOOPING_ANIMS` in `AnimationController.ts` so holding Block loops `Block1`'s `3.47s` fighting guard smoothly.

- **Per-Clip Floor Grounding & Touch HUD Polish (`src/engine/AnimationController.ts`, `src/style.css`):**
  - Added `computePerClipGroundOffsets()` in `AnimationController` (sampling pose bounds across each grounded clip and aligning `model.position.y` smoothly during transitions) — fixing Chatta/Aswini's floating movement (`walk_forward` `+0.19m → 0.004m`, `walk_back` `+0.093m → -0.004m`, `sweep` `+0.193m → 0.003m`) as well as Pullock's floating strikes/walk-back (`+0.11m → 0.00m`) and Hondu/Padhy's sinking `Block1` (`-0.11m → 0.00m`).
  - Tightened mobile touch controls media query to `@media (pointer: coarse), (max-width: 760px)` and hid `.mk-touch-controls` whenever `#mk-post-actions` is visible (`POST_MATCH`) so narrow desktop windows and post-match screens stay uncluttered.

### 9. Session Updates (2026-12-03, Night) — 5 New Bhubaneswar Arenas, Stage Selector & `BRUTAL` AI Tier
- **Modular Arena System (`src/data/arenas.ts`, `src/engine/ArenaBuilder.ts`, `src/engine/Arena.ts`):**
  - Refactored `Arena` to delegate stage construction and switching (`setArena(id)`, `getArenaId()`, `update(dt)`, `dispose()`) to `buildArenaRuntime(id)` in `ArenaBuilder.ts`, keeping `Patia Arena` (`patia_arena`) as Stage 0 / Tower Final Boss and disposing all geometries, materials, textures, and shadow maps cleanly on stage swaps.
  - Built 5 new Bhubaneswar-inspired 3D stages with procedural `CanvasTexture` surfaces, 3-point + dual-rim fighter lighting, ambient particles/animations, and props kept behind the fighting plane (`z < -2.5`):
    1. **`aunty_dokan` (Aunty Dokan):** Asphalt street + sidewalk curb, `AUNTY CHAI & PAN` corrugated tin-roof chai-sutta stall, warm hanging bulb + streetlight glow, colorful cigarette pack rows, swaying lighter on a string, biscuit/snack glass jars, boiling tea kettle with rising steam particles, red plastic stools, parked scooter silhouette, and seated Indian Aunty in a saree with subtle idle breathing/head-turn animation.
    2. **`chandaka_jungle` (Chandaka Jungle):** Earthy forest trail, twilight green-blue fog, swaying bamboo stalks, layered forest trees, drifting firefly particles, roadside yellow `ELEPHANT CROSSING` sign, and `CHANDAKA / DAMPARA 4 KM` marker.
    3. **`jhumka_dam` (Jhumka Dam):** Concrete dam walkway with metal safety railing, reflective animated lake water plane, distant layered hills, and an orange-violet sunset backdrop with glowing sun disc and upper-sky stars.
    4. **`boys_room` (The Room):** Tiled bedroom floor, back wall with bed + bedside lamp, glowing RGB gaming desk/monitor + PC tower, spinning overhead ceiling fan, and wall posters (`MK PATIA` & `ESPORTS`).
    5. **`patia_bar` (Patia Bar & Lounge):** Dark glossy club floor, backlit bottle shelves, magenta-trimmed bar counter & chrome stools, glowing neon `PATIA BAR` sign, and swaying additive spotlight cones.
- **Stage Selector & Patia Tower Progression (`src/ui/ArcadeScreens.ts`, `src/engine/GameEngine.ts`, `src/style.css`):**
  - Added a compact **STAGE** selector bar (`< Stage Name >` + `RANDOM` toggle) on Character Select for `quick` and `versus` modes with live 3D arena preview switching (`cycleArenaSelection`, `toggleRandomArenaSelection`, `GameEngine.setArena`).
  - Wired automatic Bhubaneswar tour progression in Patia Tower (`TOWER_STAGE_ARENAS = ['aunty_dokan', 'boys_room', 'chandaka_jungle', 'patia_arena']`), showing stage arena labels on Tower preview rows, ladder rungs, and the `#vs-arena-pill` banner on VS Splash (`Patia Arena` remains Title Screen default and Final Boss 4/4).
- **`BRUTAL` Arcade Boss AI Tier (`src/engine/AIController.ts`, `src/engine/Fighter.ts`, `src/engine/GameEngine.ts`, `src/ui/ArcadeScreens.ts`, `src/ui/HUD.ts`, `src/style.css`):**
  - Added `'brutal'` above `'toxic'` in `AIDifficulty` (`chill` / `patia` / `toxic` / `brutal`) plus `'brutal_boss'` for Tower Stage 4 on `'toxic'`/`'brutal'` runs, keeping `maxHp` completely fair with only `+10%` meter gain (`Fighter.meterGainMultiplier = 1.1`).
  - Equipped `BRUTAL` AI with ~60–90ms reaction cooldowns, ~88–95% defense + sweep reaction and immediate counter-punish on blocked heavies/specials, anti-air `Patia Uppercut` / Special punishment, dash-in whiff punishes chained into full signature kombos (`lastComboQueuedStep` guard + Special-cancel into `L` / `S+L`), repeat-move / projectile spam adaptation, okizeme wake-up dash pressure + close-range throw mixups, rare disrespect taunt when leading by `> 50%` HP on knockdown, and rapid `0.22s` AI Roastality execution on match win.
  - Added crimson `BRUTAL` difficulty pill (`NO MERCY — Boss reads, anti-airs & ruthless kombos`), Tower `BRUTAL` support (`TOXIC` Stage 4 auto-upgrades Boss to `BRUTAL`), and HUD `#p2-brutal-tag` + `#hud-match-badge.brutal` badges.

- **Roster Playtest Audit & Fixes (`src/engine/AnimationController.ts`, `src/engine/GameEngine.ts`, `public/assets/fighters/shared_moves.glb`, `public/assets/fighters/arijit/model.glb`):**
  - Audited every move across all 5 fighters (`sidhant`, `arijit`, `aswini`, `padhy`, `pullock`) — Light, Heavy, Sweep, Uppercut, Throw, both Signature Kombo routes, Spell (`S+L`), Special (`L`), and `FINISH HIM!` → `ROASTALITY` — confirming all 10 combo routes, spells, specials, launchers, and slow/knockdown effects connect reliably.
  - Added `LoadedClipEntry.isSharedFallback` in `AnimationController.ts` so `computePerClipGroundOffsets()` automatically aligns every `shared_moves.glb` clip (`special_strike`, `combo_finisher`, `jump_attack`) to `sharedBaseline` instead of `nativeBaseline`, fixing Pig's (`arijit`) `Pig Rush` (`Charged_Ground_Slam`) `+0.06m` hover (`special_strike` baseline `-0.021`).
  - Backed up originals to `_archive/2026-12-04_pre_playtest_fix/` and corrected baked `mixamorig:Hips` yaw in `Charged_Spell_Cast` (`shared_moves.glb`, `+38°` so Padhy's `Legal Notice` starts `-20.5°..+30.3°` instead of `-58.5°` facing away) and `Left_Hook_from_Guard` (`arijit/model.glb`, `+45°` fixing `-98.3°` sideways turn during Pig's combo starter).
  - Added a `window` `'blur'` listener (`handleWindowBlur`) in `GameEngine.ts` (and cleanup in `dispose()`) so alt-tabbing / losing focus clears `keysDown` and `touchState` immediately instead of leaving fighters stuck walking or blocking.
- **Shoe Stance & Pig Walk Fixes (`src/data/fighters.ts`):**
  - Replaced `Idle_10` on tall-rig fighters where ankles bent onto tiptoes or lifted asymmetrically: **Hondu (`sidhant`)** (`L_ankleZ=0.355` hovering `+0.218m` above `R`) and **Chatta (`aswini`)** (who borrowed `arijit`'s short-leg `Idle_10` ankle pitch) now use `Idle_13` from `/assets/fighters/padhy/model.glb`, and **Pullock (`pullock`)** now uses his native flat-footed `Idle_03` (`|L-R|=0.031m` vs `-40°` tiptoe slide pitch under `Idle_10`).
  - Switched **Pig (`arijit`)** `walk_forward` from hunched zombie `Monster_Walk` (`shared_moves.glb`) to his own upright native `Walking` clip (`speed: 1.35`, flat planted soles `|L-R|=0.005m`) and `Walk_Backward` (`speed: 1.2`).
- **Workspace Archiving & Cleanup (`archive/`, `archive/README.md`, `.gitignore`):**
  - Consolidated all non-runtime backups, raw source assets, legacy pipelines, debug/Playwright outputs, unused starter template (`public/icons.svg`), and one-off scripts into a structured `archive/` folder (`model-backups/`, `raw-assets/{fighters,motion-packs}/`, `legacy-fbx-pipeline/`, `debug-artifacts/{screenshots-current,screenshots-legacy,playwright-logs,playwright-snapshots}/`, `unused-public-assets/`, `scripts/`), leaving active runtime/tooling files (`src/`, `public/`, `scripts/generate_roasts.py`, `scripts/blender/clean_fighter.py`, config/docs) clean at root and ignoring `archive/` in `.gitignore`.
- **Landscape-First Mobile Experience & Capacitor Android APK Prep (`vite.config.ts`, `package.json`, `index.html`, `src/utils/device.ts`, `src/data/fighters.ts`, `src/engine/AnimationController.ts`, `src/engine/ArenaBuilder.ts`, `src/engine/GameEngine.ts`, `src/ui/HUD.ts`, `src/ui/ArcadeScreens.ts`, `src/style.css`):**
  - Added `vite.config.ts` (`base: mode === 'android' ? './' : '/MK_patia/'`), `"build:android": "vite build --mode android"` in `package.json`, and updated all `/assets/...` fighter/animation paths (`src/data/fighters.ts`, `src/engine/AnimationController.ts`, `index.html`) to use `import.meta.env.BASE_URL` / relative `./favicon.svg` so both GitHub Pages (`/MK_patia/`) and Capacitor APK (`./`) load assets cleanly.
  - Added portrait `#mobile-rotate-overlay` prompt (`ROTATE DEVICE FOR BEST EXPERIENCE` + dismiss option) and `#arcade-fullscreen-btn` (`requestFullscreen` + landscape lock fallback).
  - Upgraded `.mk-touch-controls` to ergonomic `48–62px` thumb buttons (left pad with `▲`, `BLK`, `◀`, `▶`, `DASH` + touch double-tap dash; right 2×2 diamond `JAB`, `HVY`, `THRW`, `SPEC` keeping `BLK` command combos + pulsing `FIN!` popup during `FINISH HIM!`), global `touch-action: none` & `user-select: none` on `#game-canvas`/HUD/screens, compact mobile Character Select (hidden `VERSUS`, `#select-moves-btn` preview trigger), and automatic mobile GPU scaling (`isMobileViewport()` capping `pixelRatio <= 1.35` and `shadow.mapSize = 1024`).

### 10. Verification Completed
- Both `npm run build` (`tsc && vite build`, `dist/assets/index-B6x8mn4I.js` `843.57 kB`, `/MK_patia/` base) and `npm run build:android` (`vite build --mode android`, `dist/assets/index-CJAcIPCX.js` `843.53 kB`, `./` relative base) exited cleanly with code `0`.
- Verified mobile layouts via Playwright (`0` console errors, `0` page errors):
  - Portrait (`390×844`, `hasTouch: true`): `#mobile-rotate-overlay` displayed (`flex`, `_debug_screenshots/mobile_portrait_rotate.png`).
  - Landscape (`844×390`, `hasTouch: true`): `#mobile-rotate-overlay` hidden (`none`), `[data-mode="versus"]` hidden (`none`), `canvasTouchAction === "none"`, `pixelRatio <= 1.35`, `shadowMapWidth === 1024`, Character Select `MOVES` modal open/close verified (`_debug_screenshots/mobile_select.png`), touch `DASH` + `JAB` buttons (`59–62×48px`) and `FIN!` `FINISH HIM!` trigger verified (`_debug_screenshots/mobile_hud.png`).
- Verified in Playwright against `http://127.0.0.1:5173/` at `1280×720` (`0` console errors, `0` warnings):
  - Inspected zoomed-in shoe closeups and full-body stances across all 5 characters (`_debug_screenshots/shoes_fixed_hondu_pig_idle.png`, `_debug_screenshots/shoes_fixed_hondu_pig_walk.png`, `_debug_screenshots/shoes_fixed_chatta_padhy_idle.png`, `_debug_screenshots/shoes_fixed_pullock_idle.png`, `_debug_screenshots/full_hondu_chatta_idle.png`, `_debug_screenshots/full_pullock_pig.png`) confirming flat planted shoes for Hondu, Pig, Chatta, Padhy, and Pullock and Pig's upright `Walking` stride.
  - Full 5-fighter move audit (`sidhant`, `arijit`, `aswini`, `padhy`, `pullock`) confirmed all Light/Heavy/Sweep/Uppercut/Throw attacks, all 10 signature kombo routes (`16–30` dmg), all 5 Spells (`10–14` dmg + `Bhanga Ladu` `slowed: true`), all 5 Specials (`18–20` dmg including `Chatta Rush` 2-hit `18` dmg), `window.blur` key-clear (`keysBeforeBlur: 1 → keysAfterBlur: 0`), Pig `Pig Rush` ground baseline (`pigSpecialGroundY: -0.021`), Padhy `Legal Notice` facing ([verify_padhy_legal_notice_fixed.png](_debug_screenshots/verify_padhy_legal_notice_fixed.png)), and full Round 2 `FINISH HIM!` → `Space` → `ROASTALITY` `POST_MATCH` flow.
  - Verified Quick Match `BRUTAL` Character Select pill + crimson styling ([brutal_select.png](_debug_screenshots/brutal_select.png)), `PATIA TOWER` `BRUTAL` run support (`towerDifficultyPillActive: true`), and `toxic` Stage 4 Boss auto-promotion to `'brutal'`.
  - Verified live `BRUTAL` match HUD badges (`#p2-brutal-tag`, `#hud-match-badge.brutal`, fair `p2MaxHp: 105`, `p2MeterGainMult: 1.1`, [brutal_match_hud.png](_debug_screenshots/brutal_match_hud.png)) and 4.2s simulated combat telemetry (`225` samples, zero stalls; observed `sawDash: true`, `sawBlock: true`, `sawComboStep2Plus: true`, `sawSpell: true`, `sawUppercutOrSweep: true`, `p2MaxComboCount: 2`).
  - Verified Quick Match Stage Selector + all 5 new Bhubaneswar arenas (`aunty_dokan`, `chandaka_jungle`, `jhumka_dam`, `boys_room`, `patia_bar`) at `19–74` draw calls with flat GPU memory (`geometries: 67, textures: 25`) across 12 consecutive switches.

---

## How to Resume

### Run the Game Locally
```powershell
npm run dev -- --host 127.0.0.1 --port 5173
```
Then open `http://127.0.0.1:5173/MK_patia/` in your browser (use `Ctrl + Shift + R` if an older cached tab is open).

### Build Verification
```powershell
npm run build
npm run build:android
```

### Controls
- **1P:** `A` / `D` Move (`Shift` or `2×` Dash) · `W` Jump · `S` Block · `E` Throw · `J` Light (`S+J` Sweep) · `K` Heavy (`J·J·K` Kombo, `S+K` Uppercut) · `S+L` Spell (`35%` Roast) · `L` Special (`50%` Roast) · `T` Taunt · `Space` Roastality (*FINISH HIM!*)
- **2P Local:** `←` / `→` Move (`2×` Dash) · `↑` Jump · `↓` Block · `O` / `Numpad0` Throw · `,` Light (`↓+,` Sweep) · `.` Heavy (`,·,·.` Kombo, `↓+.` Uppercut) · `↓+/` Spell (`35%` Roast) · `/` Special (`50%` Roast) · `Enter` Roastality
- **Menu / Match:** `I` (or top-right `[I] MOVES` pill) Pause & Move List / Controls · `Esc` Close Modal / Character Select · `R` Play Again · `C` Character Select (post-match) · `Tab` / `Q` Debug quick-swap

### Regenerate Odia Roast Audio / Subtitles
```powershell
.\.venv\Scripts\python.exe scripts\generate_roasts.py
```

### Next Steps
1. Drop the remaining `.wav` roast clips (e.g., `pullock_vs_*.wav`) into `public/assets/audio/roasts/`—playback will pick them up automatically via `${import.meta.env.BASE_URL}assets/audio/roasts/<winner>_vs_<loser>.wav`.
2. Wrap `dist/` (built via `npm run build:android`) with Capacitor (`npx cap add android && npx cap sync android`) to generate the Android APK.
3. Optional: add announcer voice lines (e.g., Round 1/2/Final, `FINISH HIM!`, `ROASTALITY`).
