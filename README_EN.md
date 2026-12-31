[中文](README.md) | **English**

# Embercrown Arena (v2.10.0)

![Embercrown Arena Banner](docs/media/embercrown-banner-en.png)

A low-poly stylized 3D Western-fantasy arena ARPG built with **Three.js + Node.js (WebSocket)**, co-developed with **Claude Fable 5.2 + Gemini Argon**.

## Core Gameplay

- **Solo Waves**: Three 15-wave arena cycles followed by Endless (with an optional continuous-reinforcement experiment), boss encounters every 5 waves (**Crag Ogre** / **Withered Lich** / **Greta the Dark Knight**) with phase transitions and Endless mechanics, sparse 1-by-1 early spawns with Ember Powder Kegs, War Spirit Circles, Barrel Sapper/Banner Berserker variants, W3/W6 arena modifiers, and independent per-class saves & talent trees (6 specializations).
- **Moonfall Ruins (PvE Dungeon)** — **PvE Dungeon** opens the party lobby inside the main page, with an optional `/pve/` standalone route. On phones, tapping **Enter Game** requests fullscreen and locks landscape orientation. The main menu and PvE lobby use the same landscape layout, with a rotated layout fallback when the browser disallows fullscreen. Lead two companions through the ruins, break soul pins, repair the bell, explore the optional Nameless Stele side area, and face Seraya with dual dawn endings.
- **8-Player Online FFA (Standard & Fun Mode)**: 30Hz server-authoritative multiplayer supporting Quick Match, Custom Room Creation (configurable bot count, Easy/Normal/Hard difficulty, Standard / Fun Mode, and 6-digit room password), Active Room List, and 4-character Room Code joining.
  - **Fun Mode**: Spawns random Mystery Crates (random buffs / prank debuffs), 40s timed abilities (💀 Death Grip, 🪃 Boomerang, ⭐ Invincible Star, 🍄 Giant Rage, ⚡ Lightning Overload) with a dim-yellow perimeter progress ring on Slot `4`, and triggerable/throwable items (💣 Time Bomb, 🍌 Banana Peel Trap, 🚀 Rocket Boots). Press `4` to use/throw immediately toward aim, or press `G` / click the corner `×` badge to drop.
- **Three Playable Classes**:
  - **Ironvow Knight** (Melee · Rage): Cleave, Last Stand, Charge and a mobile Whirlwind that restores health.
  - **Verdant Ranger** (Ranged · Energy): Piercing arrows, slowing Volley, Arrow Rain, invulnerable Dodge Roll, and Explosive Volley.
  - **Ember Mage** (Caster · Mana): Explosive Fireballs, Frost Nova freeze, Meteor burst, crowd-control-cleansing Blink, and Inferno.
- **Cross-Device Support**: PC keyboard & mouse, iOS/Android landscape fullscreen virtual joystick & radial skill wheel, standard Bluetooth Xbox gamepads, and native **2880×1260 (3K 16:7)** ultra-wide in-car display rendering.
- **Bilingual i18n**: Automatically detects browser language (`zh` / `en`) with manual switching in **Pause → Settings**.

## Quick Start

```bash
npm install
npm start
npm run check          # Syntax-check server.js and src/sim/combat.js
npm run build:solo     # Build offline solo ZIP at dist/embercrown-solo-v<version>.zip (telemetry stripped)
```

Open `http://localhost:3000` (LAN players can connect via the LAN address printed in the server console).

> **Security Note**: Always set a custom `DEMO_PASS` environment variable in public deployments instead of relying on the default passcode.
>
> **HTTPS Reverse Proxy Requirement (Bluetooth Gamepads & Mobile)**: Mobile browsers (iOS Safari, modern Android Chrome / WebView) and in-car browsers restrict the W3C Gamepad API (`navigator.getGamepads()`) to **HTTPS secure contexts**. To use a Bluetooth gamepad on phones or in-car displays, configure an **HTTPS reverse proxy** (e.g. Nginx / Caddy) pointing to `PORT` (default `3000`), forward WebSocket `Upgrade` / `Connection` headers, and set `TRUST_PROXY=1` if needed.

### Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP and WebSocket server port |
| `DEMO_PASS` | Random | Gate & lobby access passcode (generated randomly & printed at startup if unset) |
| `ADMIN_PORT` | `3001` | Admin telemetry/stats port (`0` to disable) |
| `ADMIN_TOKEN` | Empty (disabled) | Dedicated auth token for admin endpoints (`x-admin-token`, `Bearer`, or `?token=`) |
| `BOT_FILL` | `4` | Target player count filled by AI bots (`0` to disable) |
| `KILL_TARGET` | `10` | Kills required to win an online match |
| `ROUND_TIME` | `150` | Match duration in seconds |

Open `/lab/` to compare automated runs by class and gear across the three campaign cycles, four dungeon difficulties and the first 30 Endless waves. The November 50-wave model and samples remain available as a separate archive.

## Wardrobe

Select a class in the main menu and open **Wardrobe**. Drag to rotate the hero and try on individual pieces, including locked styles. Bank gear to collect its look for that class and slot. Clearing the bag keeps the collection. Save a look to keep it across gear swaps, or select **Use all gear** and save to reset it.

Each class unlocks the full **Eclipse Oath** outfit on its first Legendary Moonfall clear. Existing clears count. Saved looks appear in solo waves, the dungeon and multiplayer without changing combat stats.

**Clean up** previews the dust earned for marked items. Each piece yields 1 / 3 / 6 / 10 / 16 Ember Dust by rarity. Every 10 dust automatically become one ember for forging. Each class keeps its own dust and embers. Banked items pay immediately, and new arena drops pay on wave clear. Undo restores the last batch and reverses its rewards until you close the bag, change gear or forge an upgrade.

## Arena bosses in cycles 2 and 3

Watch the cue under the boss health bar. Step inside or outside the Ogre’s ring on wave 5. On wave 10, move in the arrow’s direction to turn away from the Lich. A green cue means your hero is safe. On wave 15, sidestep Greta’s red lane. In cycle 3, watch for a follow-up slam, a second flash from a new position, or a perpendicular slash.

## Moonfall Ruins and solo gear

<p align="center">
  <a href="docs/media/moonfall-ruins-poster-en.png">
    <img src="docs/media/moonfall-ruins-poster-en.png" width="360" alt="Embercrown Arena — Moonfall Ruins. Four adventurers face Seraya beneath the inverted moonwell. The belfry and the Nameless Grove float in the night sky." />
  </a>
</p>

High Priestess Seraya silenced the Dawn Bell to keep the fallen guards at their posts. Night has held the elven capital ever since. Join her former apprentice Lingsha to break the soul pins, mend the bell and bring back the dawn.

Knights lead a healer and a randomly chosen Mage or Ranger. Other classes bring a guard and a healer. Retries and saves preserve the party. A Knight’s Last Stand (default `3`) taunts ordinary enemies within 7 metres for 3 seconds and increases threat against bosses. Red-eyed Deathstalkers ignore taunts and must be defeated by the player.

On a gamepad, press **View** to open or close the backpack. Use the D-pad or left stick to move up and down or switch columns. **LB/RB** cycle filters, **A** equips, swaps or removes gear, and **B** returns.

**Touch controls** — Hold the stick and use a second finger to open or close the backpack or pause the game. You can lift either finger first when opening the backpack. Slide off the button before lifting to cancel. After closing the backpack or resuming play, lift your thumb and drag the stick again to move.

**Solo saves** — Each class has its own arena save, dungeon checkpoint and endless record in this browser. Select a class to resume its run. Campaign unlocks, dungeon keys, materials and ending replays belong to each class. Previously shared progress and resources go to the most recently played class once. A defeat counts only toward the highest wave reached. Clearing a lower wave keeps your previous best. Reloading after a clear starts the next wave. Older saves keep gear and wave progress and offer a fresh choice in place of stacked blessings.

Arena defeat restarts the cycle at wave 1. Keep banked gear and upgrades and choose a fresh blessing. After the starter weapon, ordinary enemies have a 0.15% equipment chance (including 0.01% above-level drops) and a 0.10% curio chance. Both rates gradually decrease after endless wave 40. Elites drop gear 5% of the time. Bosses always drop a piece. In Cycle I, the wave 10 Lich drops chest armor if you have none equipped or in your bag. Curios do not count. Curios use common chests and can be equipped or salvaged with Clean up.

Choose attack speed, shorter cooldowns or health once per arena run. Kills restore resources and recharge offensive skills. Wave clears restore 6% max HP. Press Space, gamepad A or tap Next Wave to skip the two-second break. Boss waves allow two extra seconds for the boss to fall. Moonfall plays the closing lines before offering blessings.

Open the bag with `B` and select **Forge** to preview and upgrade the main stat of an equipped, banked item. Arena boss waves and dungeon bosses award embers to the active class. Each class keeps up to five upgrades per slot, even when swapping gear; shield upgrades cost half.

Endless loot gains one item level every five waves. Each level can roll green, blue, purple or orange. GS is ten times item level plus 1, 3, 6 or 9 for quality. Compare actual bonuses separately. Exact duplicates turn into dust on settlement. Ten dust automatically craft one ember. Choose **Salvage** to break down a spare set piece, confirm and use **Undo** to reverse the last action while the bag is open.

Open the Field journal in the party lobby to inspect the three bosses, read their stories and learn their mechanics. The dungeon saves at checkpoints. Leaving mid-fight restores the pre-fight state on return. Victory awards the wearable Dawn Cape and unlocks a dungeon appearance and ending replay. Equip the cape from the bag in a new or resumed Solo Waves run of the same class. Clear 15 waves in each cycle to earn a Normal, Heroic or Epic key. Starting a dungeon costs one key and allows three retries across the whole run. Resuming costs no key. Legendary uses an Epic key. Beat each dungeon to advance. Epic victory unlocks Endless arena and optional Legendary Moonfall. Open the cycle progress selector under **Solo Arena** in the main menu to replay earlier cycles. Four arena sets and three class sets grant bonuses at two and four pieces. Each class has its own unlocks and local stash for both solo modes. New runs inherit that loadout and reset temporary blessings. Wave and room checkpoints stay independent. Wave drops enter the stash only after a clear. Multiplayer continues to use server-side stats.

## Controls

- **PC (Keyboard & Mouse)**: `WASD` Move · `Right-Drag` Turn · `1–5` Skills / Mobility (`4` is Ultimate or temporary Fun Mode ability/item) · `G` Drop Fun Mode Item · `Space` Jump · `Tab` / Click Target · `B` Backpack · `C` Stats · `O` Scoreboard · `Esc` Pause / Cancel
- **Mobile / Touch**: Left virtual stick to move · Right-screen drag to rotate camera / tap enemy to target · Bottom-right radial wheel for attacks, skills, dodge & jump
- **Bluetooth Gamepad (Standard Xbox)**: Automatically hides touch controls and switches to a compact cooldown bar on input: `L Stick` Move · `R Stick` Camera · `X`/`RT` Attack · `Y` Skill 1 · `B` Skill 2 · `RB` Ultimate · `LB` Mobility · `A` Jump · `LT` Cycle Target · `D-Pad ↑` Stats · `View` Backpack in solo play or scoreboard in PvP · `Menu` Pause · (`X` / `Y` / `B` to pick Solo blessings)

## Project Structure

- `server.js`: HTTP static server + `/ws` authoritative multiplayer server (30 tick/s physics, skills, AI bots, Fun Mode crates/items, state sync) + SQLite telemetry
- `public/index.html`: Three.js 3D renderer, Deep One gatehouse login fly-through, procedural low-poly character/boss models, Web Audio synthesized SFX, solo mode & client-side prediction/interpolation, i18n (`zh` / `en`); homepage visits are logged server-side without a client `/telemetry/visit` beacon.
- `public/interface.css`, `public/favicon.ico`, `public/favicon.svg`: extracted shared UI stylesheet and site icons (plus `public/assets/embercrown.svg`, `public/assets/icons/`, and `public/assets/cursors/` 3D low-poly cursor set).
- `public/assets/bgm/`: 5 CC0 1.0 background tracks (`ruins.m4a` seamless dungeon loop + `arena1`–`arena4.m4a` cycling Arena/Endless/PvP playlist), lazy-loaded per mode; see [CREDITS.md](CREDITS.md).
- `public/models/`: solo equipment, run loot, shared stash (per-class save slots and consumable keys), class talent trees (`talents.js`), wardrobe, cycle bosses, and model upgrade/motion modules.
- `public/pve/` contains the dungeon encounter, party, stage and model code. Static deployments must preserve the `index.html` symlink or copy the shared client into its place.
- `public/vendor/three.min.js`: Three.js r128 (MIT)
- `public/greta_yell.mp3` and `public/godlike.mp3` contain Greta’s entrance line and the Godlike announcement.
- `public/assets/voice/en/` contains English recordings for Moonfall Ruins, named after the dialogue IDs in `ruins-story.js`. Subtitles follow the interface language.
- `scripts/build-solo.sh`: packages the passcode-free, telemetry-stripped offline solo ZIP (including `interface.css`, `favicon.ico`, `models/`, `pve/`, `assets/`, and license notices).
- `tests/`: isolated regression suite (`bash tests/run.sh`, including `slots` in `tests/class-slots.test.js` and `well` in `tests/ruins-well.test.js`).

## Posters

<p align="center">
  <img src="docs/media/embercrown-poster-en.png" alt="Embercrown Arena Poster" width="260" />
  &nbsp;&nbsp;
  <img src="docs/media/moonfall-ruins-poster-en.png" alt="Moonfall Ruins Poster" width="260" />
  &nbsp;&nbsp;
  <img src="docs/media/embercrown-qr-poster-en.png" alt="Scan to Play Poster" width="260" />
</p>

## Documentation

| Document | Contents |
| --- | --- |
| [ROADMAP.md](ROADMAP.md) | Development priorities and current boss mechanics |
| [Moonfall Ruins](docs/PVE-ELVEN-RUINS.md) | Design, implementation status and playtest notes |
| [Progression proposal](docs/PVE-SOLO-PROGRESSION.md) | Shared stash, difficulties, class sets and specializations |
| [BALANCE-SOLO.md](BALANCE-SOLO.md) | Solo difficulty curve: design, diagnosis, tuning guide, measured data loop |
| [tests/README.md](tests/README.md) | Regression tests (`bash tests/run.sh`): what each group guards, how to point at the tools, how to add a test |

## Recent Updates

### v2.10.0

- **P5.3–P5.5 co-op diagnostics, party builds, private charms, balance & records**: Added client-only `?perf=1` trace export (`embercrown-perf.json`), immediate sends on turns >60°, and detailed per-seat recap (DPS, effective heal, rescues, interrupts, mechanic dodges); private co-op validates equipped gear (halved & tier-capped) plus 24 online specialization perks server-side and drops run-only per-seat charms at Waves 3/6/9 and Court/Belfry/Well (PvP and solo saves isolated); added local best clear records (`ec_coop_best_v1.*`), **New room** / next-tier rematch buttons, and NPC backfill / Lingsha heal interval tuning. See [release notes](dist/RELEASE-v2.10.0.md).

### v2.9.0

- **P5 Arena Dungeon (9-wave co-op) & P5.1 online Moonfall Ruins**: Added **Arena Dungeon** (1–3 players, 9 waves, Cycle III boss combos, NPC backfill, disconnect takeover & reconnect) and **Moonfall Ruins** co-op prototype (1–3 players + healer Lingsha, 4 difficulties, 3 shared retries, dual endings) to the Online Lobby. Shares `ruins-story.js` hit shapes, cosmetics and match-only stats (no keys or permanent rewards; requires a WebSocket server — CF P2P remains 8P FFA).
- **P5.2 netcode smoothness, spacing & seamless portals**: Added `net-motion.js` monotonic playback clock with 75–150 ms adaptive jitter buffer, leading-edge input sends, exact Charge/Roll/Blink stop snapping, and `?perf=1` stats; enabled co-op GPU mob batching across all 3 quality tiers, removed forced layouts on hit numbers/HUD, capped minimap redraws at 20 Hz, added 1.6 m ally spacing, and kept held movement through standard portals. See [release notes](dist/RELEASE-v2.9.0.md).

### v2.8.0

- **Combat animations, Frost Ward & cord physics**: Reworked Starshield Knight’s 3-hit sword-and-shield combo with overhead slash arc (Oathbreaker clearance and multiplayer sync) and Ranger’s tilted quiver with 3-stage arrow fetch/reload and haste compression; replaced Mage’s sphere bubble with a single-draw-call 6-crystal Frost Ward ring (elastic open, shatter sparks, steady through Blink); converted *Spicy Drumstaff*’s dangling cord into a 3-link world-space pendulum chain; updated `/lab/models.html` for full 3-stroke sword and quiver-reload previews (`?v=guard4`). See [release notes](dist/RELEASE-v2.8.0.md).

### v2.7.0

- **Tempering glow, Raven Twins tuning & Wardrobe/Lab upgrades**: Added `+1`–`+5` weapon tempering shader (`temper-v1`) and starburst sheen; tuned Assassin *Raven Twins* melee range to 1 m (including target radius) with bow shots beyond, reworked twin-blade slash arcs, and added weapon-specific hit flares; Wardrobe keeps unsaved drafts with a new **Revert** button (`wardrobe-refined.webp?v=6`); `/lab` and `/lab/models.html` now preview weapons, shields, and temper levels. See [release notes](dist/RELEASE-v2.7.0.md).

### v2.6.0

- **Specialization & standalone fun weapons**: Added 3 specialization physical weapon drops unlocked at 4 branch points (Berserker *Mountainbreaker* two-handed greatsword, Sharpshooter *Sunseeker Crossbow*, Assassin *Raven Twins* dual blades with close-range twin strikes) and 3 Cycle III Wave 15 Black Knight (20%) fun weapons (Knight *Gale Force Fanblade*, Mage *Spicy Drumstaff*, Ranger *Fresh-Squeezed Bow*) with custom 3D models, animations, icons, and flavor text; *Oathbreaker’s Shield* now shares the same Cycle III Wave 15 Black Knight (20%) pool. See [release notes](dist/RELEASE-v2.6.0.md).

### v2.5.0

- **Finalized model & scene refinement**: Unified face geometry across the 3 heroes, Lingsha, and Seraya; refined 27 rigs, 11 outfits (143 slots), the arena, and all 9 Moonfall platforms (twin silver trees, star dial, horizon); locked Starshield as the sole base Knight and removed all classic fallbacks (`?art=classic`, knight toggle, legacy `wardrobe.webp`), keeping archival GLBs for `/lab/models.html`.
- **CC0 BGM & independent audio mix**: Added 5 CC0 1.0 tracks (`Quiet Ruins` seamless lossless-sourced loop for Moonfall Ruins; 4-track ~6m11s cycling playlist for Arena/Endless/PvP, lazy-loaded per mode with voice ducking), plus independent Music and SFX volume sliders (`0–100%`) and mute toggles in Settings.
- **New opening horn**: Replaced `horn.m4a` with a trimmed, normalized CC0 1.0 *Viking Horn in D* recording (`spells.zip` derived SFX reduced from 22 to 21).
- **Specialization icons, Oathbreaker’s Shield & NPC ultimates**: Redrew portrait and skill atlases for all 6 specializations (`knight`/`ranger`/`mage.webp`), added the standalone Black Knight shield drop (`oathbreaker.webp`), and gave Moonfall Mage/Ranger companions active ultimate casts.
- **Render optimizations**: GPU-instanced arena crowd (4 draw calls) and batched low-tier mob parts, Moonwell waterfalls, and drifting leaves. See [release notes](dist/RELEASE-v2.5.0.md).

### v2.3.1

- **3D low-poly cursor set**: Added 8 matte low-poly cursors (`1x` + `-2x` PNGs, zero download on touch-only devices).
- **Moonwell stutter & gamepad navigation fixes**: Eagerly compiled and prewarmed the black-water shader and fixed same-frame proxy overwriting on the first Funeral Bloom pool; fixed gamepad navigation reaching **Continue · Wave N**; updated elf Lingsha, squad portrait, dungeon HUD, and 636-run `/lab` data. See [release notes](dist/RELEASE-v2.3.1.md).

### v2.3.0

- **Class Talent Trees & 6 Specializations (P4)**: Independent trees for Knight, Ranger, and Mage (2 branches of 4 nodes each, 9 milestone points from cycle bosses and dungeon first clears, 8 points to specialize, 6 specializations total) with legacy backfill and a 5-dust reset. Online PvP keeps base classes unaffected.
- **Combat Mechanics Overhaul (P3)**: Arena boss 55% warning & 50% phase transitions (`1.2s` immunity) with Full/Minimal/Off telegraph settings; Cycle II+ elites gain Fury or Regeneration affixes and a 3-hit skill shield break; new single-target boss/elite synergies for all three classes; Endless W20/W25/W30+ introduce Ogre Revival Herald, Lich Eclipse Gaze, and Champion Sevir, plus an optional continuous-reinforcement experiment.
- **Core Loop & Pacing Rework (P2.5)**: Steeper Moonfall Ruins tiers (`1.0 / 1.35 / 1.75 / 2.25`) with progressive removal of teaching/safety cues on Epic and Legendary; sparse 1-by-1 early arena waves with tougher, harder-hitting foes; decoupled Ember Powder Kegs, War Spirit Circles, Barrel Sapper / Banner Berserker variants, and non-blocking W3/W6 arena modifiers; action-based Ult CDR, Charge-Cleave/Slow-Shot/Shatter combos, cast-and-move Inferno, and moving Ranger Volley aim.
- **Economy & Art Refresh**: Lower forge costs (shield half-cost), higher salvage dust payouts, tighter drop level floors with auto-salvage for obsolete regular drops, and new hero/skill/set/talent/wardrobe `.webp`/`.svg` icons plus SVG favicon (`.webp` MIME added to `server.js`). See [release notes](dist/RELEASE-v2.3.0.md).

### v2.2.0

- **Keeper quests & Legendary key**: Added the Broken Clapper and Last Watch questlines in Moonfall Ruins with gate/tower/well return portals; completing the Epic Last Watch awards a standalone Legendary key.
- **Endless gear levels, quality & GS rework**: Endless raises drop level every 5 waves with independent green/blue/purple/orange rolls (GS = level × 10 + 1/3/6/9); exact duplicates auto-salvage into dust, manual salvage is available, and drop rates are tuned to 5% elite / 0.15% ordinary (incl. 0.01% higher-tier) / 0.10% curios (tapering after wave 40).
- **Ranged tracking, Endless pacing & `/lab` curve**: Refined ranged tracking, interrupts, and cover checks, eased Endless pack scaling and wave gaps, and synced `scripts/balance_model.py` plus the `/lab` arena curve view.
- **Gamepad glyphs & controls**: Switched standard gamepad prompts to vector button glyphs, added L3 + right-stick camera zoom, and enabled stick scrolling inside the character panel.
- **Sync, telemetry & license**: Added cycle/endless/GS/Moonfall Ruins telemetry across server and Worker; fixed Cloudflare `look` sync, `M.flashSkin`, `noFlash`, `syncQualityUI`, English changelog, and asset mirroring; removed the expired legacy official server and switched the license to MITNC-1.0. See [release notes](dist/RELEASE-v2.2.0.md).

### v2.1.0patch4

- **Boss & elite basic attacks**: Added between-skill basic attacks and trimmed recovery for arena bosses, elites, and all three dungeon bosses; Seraya attacks across all 3 phases and the Cantor fires orbs between waves/elegies.
- **Endless balance & armor HP**: Chestpieces without Max HP as their main stat now grant base HP (+60 HP at R9+5), fixing the 0-HP gap for Ranger/Mage in Froststar/Suncrest sets; smoothed late-wave damage and boss HP scaling, removed the Endless wave 15/30 sawtooth spike, and refreshed the `/lab` snapshot.
- **Multiplayer Explosive Volley fix**: Ported Ranger’s `blastarrow` ultimate into the Cloudflare P2P host, sanitized zone delays, and cleared active zones on round reset/leave. See [release notes](dist/RELEASE-v2.1.0patch4.md).

### v2.1.0patch3

- **Fully isolated class progression**: Dungeon keys, cycle unlocks, embers, dust, clear records, and ending replays are stored independently per class (legacy shared saves split once safely).
- **Script & voice v2, death pauses & drop tuning**: Revised bilingual Moonfall Ruins dialogue/journal with 15 re-recorded English lines, added boss death pauses & 12.5s ending sync, switched common curios to salvageable white chests, and tuned ordinary drop rates to 1% / 0.5% / 0.01%. See [release notes](dist/RELEASE-v2.1.0patch3.md).

### v2.1.0patch2

- **Inverted Well first-frame optimization**: Prewarm Seraya and first-pulse pin/guard actors on the stairs and submit shared geometry buffers in bounded batches (up to 6 per frame) to eliminate opening-frame hitches.
- **Voice race & speech bubbles**: Fix `decodeAudioData` races and cross-line interruptions on fast pulls, reuse `<audio>` elements under `file://`, measure speech bubbles asynchronously with `ResizeObserver` plus font prewarming, fix offline About modal scrolling, and add `tests/ruins-well.test.js` (`well` suite). See [release notes](dist/RELEASE-v2.1.0patch2.md).

### v2.1.0patch1

- **Consumable dungeon keys & retry limit**: Each 15-wave cycle clear awards 1 key (shared across classes, stackable). Starting a dungeon costs 1 key (Legendary shares Epic keys), resuming is free, and each run allows up to 3 retries across the whole dungeon (a 4th wipe ends the run).
- **Per-class save slots & defeat rules**: Knight, Ranger, and Mage each keep independent arena and dungeon checkpoints in the same browser. Arena defeats restart the current cycle at wave 1 while preserving banked gear and upgrades.
- **Ordinary enemy drops**: After the starter tier-1 weapon guarantee, ordinary enemies drop normal gear at 2.5%, higher-tier gear at 0.5%, and white joke items at 4% (never filling the bag or salvaging into dust). Only boss waves directly award embers.
- **UI extraction & ending polish**: Extracted `public/interface.css` and added `public/favicon.ico`; polished the cycle-clear boss collapse flow and Moonfall Ruins ending (flag-lowering & Dawn Cape animation); removed the client `/telemetry/visit` request in favor of server-side visit logging.
- **Campaign lab & tests**: Added `/lab/` campaign run analytics and `tests/class-slots.test.js` (`slots` suite); updated `scripts/build-solo.sh` to bundle `interface.css` and `favicon.ico`. See [release notes](dist/RELEASE-v2.1.0patch1.md).

### v2.1.0

- **Moonfall Ruins PvE Dungeon**: Lead two NPC companions against the Blighted Warden, Voiceless Cantor, and High Priestess Seraya, featuring the optional Nameless Stele side area and dual dawn endings (18 English voice lines with bilingual subtitles).
- **Shared Stash, Class Sets & Forging**: Solo waves and the dungeon share a permanent gear stash with separate per-class loadouts, adding three dungeon class sets (Whitebranch Guard / Moonchaser / Sunken-Star Priest) and Ember forging. Multiplayer continues to use server-side stats.
- **Wardrobe & Four Difficulties**: Transmog wardrobe, Dawn Cape / Emerald Feather Cape & Legendary **Eclipse Oath** unlocks, and Normal / Heroic / Epic / Legendary difficulty tiers.
- **Touch & Stability**: Fixed the virtual stick occasionally vanishing after upgrades or toggling the bag. See [release notes](dist/RELEASE-v2.1.0.md).

### v2.0.0

Solo waves now feature gear scores, a backpack and equipment drops. Elites start at wave 15 in the first cycle and appear earlier in later cycles. Boss enrage begins at wave 15. Bosses enrage after 90 seconds of combat, with a 10-second warning. Rangers fire five explosive arrows with their ultimate. Quality, audio and keybindings are available under **Pause → Settings**. See [release notes](dist/RELEASE-v2.0.0.md).

### Previous (v1.5.0patch2)

- **Controls & Camera**: `A`/`D` now strafe by default (`Q`/`E` as backup, arrow keys still turn); Auto Attack is on by default on PC, tap `1` to toggle instantly (hold `1` still attacks); new **Camera Follow** toggle in the pause menu, **off by default**; the wave-skip prompt now matches your input (Space / gamepad `A` / click).
- **Data & Privacy**: each solo run posts one anonymous summary (class, per-wave duration, kills by enemy type, damage taken, boss TTK, blessings) used to recalibrate the difficulty curve. The About dialog now has a **Data & Privacy** tab listing what is sent, what is never sent, how it is used, the 180-day retention, plus a one-click opt-out. The offline solo build ships with all telemetry stripped out.
- **Earlier Solo Difficulty Curve**: enemy HP now scales quadratically (16.2x at wave 30) with matching damage; spawns are weighted by cost with an on-screen cap of 26; blessings are trimmed and halved past stack 5; `Iron Body` is now percentage-based; boss HP scales independently. See `BALANCE-SOLO.md`.

### Previous (v1.5.0patch1)

- **Multiplayer Neutral Chickens**: Added synced neutral chickens to multiplayer rooms; clickable/gamepad-targetable, hittable by skills/projectiles/Charge, and grant Knight Rage on Charge or Slash hits.
- **Mobile Touch & Auto-Attack Improvements**: Moved Skill 2 to the bottom-right core touch slot and Attack to the outer rim with long-press `AUTO` toggle; Ult enters aiming on press (drag out to cast, quick tap keeps tap-to-cast); Auto Attack triggers only in range and auto-faces locked targets.
- **UI & Gatehouse Polish**: Compacted mobile Mode & Difficulty modal, fixed portrait login rotate hint z-index, framed both Deep One guards, and removed redundant language toggle from the main menu.

### Previous (v1.5.0)

- **PVP Fun Mode**: Added Mystery Crates, 40s timed abilities (Death Grip, Boomerang, Invincible Star, Giant Rage, Lightning Overload) with an outer dim-yellow cooldown border ring on Slot `4`, throwable/triggerable items (Time Bomb, Banana Peel Trap, Rocket Boots), `G` / corner `×` drop, and server-side movement sync.
- **Deep One Login Gatehouse & New Monster**: Added a 3D gatehouse login screen guarded by twin Deep One sentries with asset preloading, door-opening fly-through transition, and the Deep One Scout enemy in Solo waves.
- **Bluetooth Gamepad, i18n & Security**: Full Chinese/English localization (`zh` / `en`), standard Xbox controller support, and separated `DEMO_PASS` / `ADMIN_TOKEN` auth.

## License

Code is released under the [MIT + NO CLAUDE License (MITNC-1.0)](LICENSE) (`LicenseRef-MITNC-1.0`, source-available: MIT terms for everyone except Anthropic, PBC and related excluded parties). Third-party 3D models and audio credits/licenses are listed in [CREDITS.md](CREDITS.md) (full texts in `third_party/licenses/`). Cast sound effects derived from p0ss's Spell Sounds Starter Pack are used under **CC-BY-SA 3.0** with attribution; remaining assets are CC0 1.0.

## Acknowledgments

Thanks to the [linux.do](https://linux.do/) community.
