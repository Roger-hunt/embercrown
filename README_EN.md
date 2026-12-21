[中文](README.md) | **English**

# Embercrown Arena (v2.0.0)

A low-poly stylized 3D Western-fantasy arena ARPG built with **Three.js + Node.js (WebSocket)**, co-developed with **Claude Fable 5.2 + Gemini Argon**.

## Core Gameplay

- **Solo Waves**: Three 15-wave arena cycles followed by Endless with boss encounters every 5 waves (**Crag Ogre** / **Withered Lich** / **Greta the Dark Knight**), with one choice of three blessings at the start of the run.
- **Moonfall Ruins (local PvE prototype)** — **PvE Dungeon** opens the party lobby inside the main page, with an optional `/pve/` standalone route. On phones, tapping **Enter Game** requests fullscreen and locks landscape orientation. The main menu and PvE lobby use the same landscape layout, with a rotated layout fallback when the browser disallows fullscreen. Lead two companions through the ruins, break soul pins, repair the bell and face Seraya.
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
| `KILL_TARGET` | `15` | Kills required to win an online match |
| `ROUND_TIME` | `240` | Match duration in seconds |

Open `/lab/` to compare automated runs by class and gear across the three campaign cycles, four dungeon difficulties and the first 30 Endless waves. The November 50-wave model and samples remain available as a separate archive.

## Wardrobe

Select a class in the main menu and open **Wardrobe**. Drag to rotate the hero and try on individual pieces, including locked styles. Bank gear to collect its look for that class and slot. Clearing the bag keeps the collection. Save a look to keep it across gear swaps, or select **Use all gear** and save to reset it.

Each class unlocks the full **Eclipse Oath** outfit on its first Legendary Moonfall clear. Existing clears count. Saved looks appear in solo waves, the dungeon and multiplayer without changing combat stats.

**Clean up** previews the dust earned for marked items. Each piece yields 1–5 Ember Dust by rarity. Every 10 dust automatically become one ember for forging. All classes share the remainder. Banked items pay immediately, and new arena drops pay on wave clear. Undo restores the last batch and reverses its rewards until you close the bag, change gear or forge an upgrade.

## Arena bosses in cycles 2 and 3

Watch the cue under the boss health bar. Step inside or outside the Ogre’s ring on wave 5. On wave 10, move in the arrow’s direction to turn away from the Lich. A green cue means your hero is safe. On wave 15, sidestep Greta’s red lane. In cycle 3, watch for a follow-up slam, a second flash from a new position, or a perpendicular slash.

## Moonfall Ruins and solo gear

Knights lead a healer and a randomly chosen Mage or Ranger. Other classes bring a guard and a healer. Retries and saves preserve the party. A Knight’s Last Stand (default `3`) taunts ordinary enemies within 7 metres for 3 seconds and increases threat against bosses. Red-eyed Deathstalkers ignore taunts and must be defeated by the player.

On a gamepad, press **View** to open or close the backpack. Use the D-pad or left stick to move up and down or switch columns. **LB/RB** cycle filters, **A** equips, swaps or removes gear, and **B** returns.

**Touch controls** — Hold the stick and use a second finger to open or close the backpack or pause the game. You can lift either finger first when opening the backpack. Slide off the button before lifting to cancel. After closing the backpack or resuming play, lift your thumb and drag the stick again to move.

**Solo saves** — Each class has its own arena save, dungeon checkpoint and endless record in this browser. Select a class to resume its run. Campaign unlocks, dungeon keys and materials are shared. A defeat counts only toward the highest wave reached. Clearing a lower wave keeps your previous best. Reloading after a clear starts the next wave. Older saves keep gear and wave progress and offer a fresh choice in place of stacked blessings.

Arena defeat restarts the cycle at wave 1. Keep banked gear and upgrades and choose a fresh blessing. After the starter weapon, ordinary enemies have a 3% gear chance and a separate 4% chance of dropping a joke item that never fills the bag.

Choose attack speed, shorter cooldowns or health once per arena run. Kills restore resources and recharge offensive skills. Wave clears restore 6% max HP. Press Space, gamepad A or tap Next Wave to skip the two-second break. Moonfall retains its own blessings.

Open the bag with `B` and select **Forge** to preview and upgrade the main stat of an equipped, banked item. Arena boss waves and dungeon bosses award embers shared by all three classes. Each class keeps up to five upgrades per slot, even when swapping gear.

When armor type, slot, style and prefix or inscription match, you keep the highest rank. Dungeon rewards tell you whether you received an item or already had an equal or better one.

Open the Field journal in the party lobby to inspect the three bosses, read their stories and learn their mechanics. The dungeon saves at checkpoints. Leaving mid-fight restores the pre-fight state on return. Victory awards the wearable Dawn Cape and unlocks a dungeon appearance and ending replay. Equip the cape from the bag in a new or resumed Solo Waves run of the same class. Clear 15 waves in each cycle to earn a Normal, Heroic or Epic key. Starting a dungeon costs one key and allows three retries across the whole run. Resuming costs no key. Legendary uses an Epic key. Beat each dungeon to advance. Epic victory unlocks Endless arena and optional Legendary Moonfall. Open the journey selector below the title to replay earlier cycles. Four arena sets and three class sets grant bonuses at two and four pieces. Unlocks are shared across classes. Solo waves and the dungeon share a local gear stash, with a separate loadout for each class. New runs inherit that loadout and reset temporary blessings. Wave and room checkpoints stay independent. Wave drops enter the stash only after a clear. Multiplayer continues to use server-side stats.

## Controls

- **PC (Keyboard & Mouse)**: `WASD` Move · `Right-Drag` Turn · `1–5` Skills / Mobility (`4` is Ultimate or temporary Fun Mode ability/item) · `G` Drop Fun Mode Item · `Space` Jump · `Tab` / Click Target · `B` Backpack · `C` Stats · `O` Scoreboard · `Esc` Pause / Cancel
- **Mobile / Touch**: Left virtual stick to move · Right-screen drag to rotate camera / tap enemy to target · Bottom-right radial wheel for attacks, skills, dodge & jump
- **Bluetooth Gamepad (Standard Xbox)**: Automatically hides touch controls and switches to a compact cooldown bar on input: `L Stick` Move · `R Stick` Camera · `X`/`RT` Attack · `Y` Skill 1 · `B` Skill 2 · `RB` Ultimate · `LB` Mobility · `A` Jump · `LT` Cycle Target · `D-Pad ↑` Stats · `View` Backpack in solo play or scoreboard in PvP · `Menu` Pause · (`X` / `Y` / `B` to pick Solo blessings)

## Project Structure

- `server.js`: HTTP static server + `/ws` authoritative multiplayer server (30 tick/s physics, skills, AI bots, Fun Mode crates/items, state sync) + SQLite telemetry
- `public/index.html`: Three.js 3D renderer, Deep One gatehouse login fly-through, procedural low-poly character/boss models, Web Audio synthesized SFX, solo mode & client-side prediction/interpolation, i18n (`zh` / `en`)
- `public/pve/` contains the dungeon encounter, party, stage and model code. Static deployments must preserve the `index.html` symlink or copy the shared client into its place.
- `public/vendor/three.min.js`: Three.js r128 (MIT)
- `public/greta_yell.mp3` and `public/godlike.mp3` contain Greta’s entrance line and the Godlike announcement.
- `public/assets/voice/en/` contains English recordings for Moonfall Ruins, named after the dialogue IDs in `ruins-story.js`. Subtitles follow the interface language.

## Documentation

| Document | Contents |
| --- | --- |
| [DEVNOTE.md](DEVNOTE.md) | Engineering notes: the four deployment flavors, code-level pitfalls, balancing & telemetry methodology, idea pool, known issues, environment cheat sheet |
| [ROADMAP.md](ROADMAP.md) | Development priorities and current boss mechanics |
| [Gear progress](todo.md) | P0 regression results, device checks and remaining gear work |
| [Moonfall Ruins](docs/PVE-ELVEN-RUINS.md) · [Handover](handover.md) | Design, implementation status and playtest samples |
| [Progression proposal](docs/PVE-SOLO-PROGRESSION.md) | Shared stash, difficulties, class sets and specializations |
| [BALANCE-SOLO.md](BALANCE-SOLO.md) | Solo difficulty curve: design, diagnosis, tuning guide, measured data loop |
| [SYNC.md](SYNC.md) | eccf ↔ upstream sync boundary, deploy-surface inventory, solo packaging and VPS rollout |
| [tests/README.md](tests/README.md) | Regression tests (`bash tests/run.sh`): what each group guards, how to point at the tools, how to add a test |
| [handover/](handover/) | Daily working notes, one file per day |

## v2.0.0 highlights

Solo waves now feature gear scores, a backpack and equipment drops. Elites start at wave 15 in the first cycle and appear earlier in later cycles. Boss enrage begins at wave 15. Bosses enrage after 90 seconds of combat, with a 10-second warning. Rangers fire five explosive arrows with their ultimate. Quality, audio and keybindings are available under **Pause → Settings**.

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

Released under the [MIT License](LICENSE).

## Acknowledgments

Thanks to the [linux.do](https://linux.do/) community.
