# PIX RUMBLE — Playgama Publishing Listing

All facts below are derived directly from the current `PIX RUMBLE` source code (`src/config.ts`, `src/world/Arena3D.ts`, `src/ui.ts`, `src/playgama.ts`, `index.html`, and production `dist/`).

---

## 1. Game Title
**PIX RUMBLE**

## 2. Short Description
Fast-paced 3D pixel-art arena survival shooter. Battle escalating enemy waves, defeat 10 unique bosses across 5 biomes, upgrade weapons and skills in the live 3D Armory Shop, and climb the leaderboard.

## 3. Full Game Description
**PIX RUMBLE** is a 3D retro pixel-art survival action game built with Three.js and WebGL. Drop into a 116-meter open pixel arena (`ARENA_RADIUS = 58`) as one of three selectable heroes — **Cyber Striker**, **Neon Ronin**, or **Void Runner** — and survive three escalating waves per level before facing a distinct 3D boss.

Every defeated enemy drops XP gems and Pix Coins. Collecting XP triggers instant, non-stop auto level-ups mid-combat that raise your HP, damage, speed, and fire rate without interrupting the action. Between levels (or mid-run via the Armory Shop), spend Pix Coins to unlock and upgrade **8 weapons**, **4 active skills**, **7 permanent power upgrades**, **9 armored skins**, and hero customization items (**8 color palettes**, **6 hair styles**, **6 outfits**, and **6 cosmetics**), all previewed live on a rotatable 3D stage.

Defeat bosses from **Iron Rammer** (Level 1) to **Omega Singularity** (Level 10), cycle through **5 themed arenas** (*Cyber Grove*, *Solar Canopy*, *Void Woods*, *Crystal Tundra*, *Magma Citadel*), and chase your highest score with Playgama Leaderboard (`top_score`) integration. Optional rewarded ads offer a one-time run revive and 2x victory coins when supported by the host platform.

## 4. Game Instructions
1. Choose **PLAY NOW** on the Main Menu (first-time players can view the 10-slide interactive tutorial or skip directly into combat).
2. Move around the 3D arena to dodge enemy packs, projectiles, and telegraphed boss attacks.
3. Auto-Fire is **ON** by default and automatically targets enemies (you can toggle Auto-Fire **OFF** at any time for manual firing).
4. Collect **XP gems** to level up automatically during combat, **heal pickups** to restore HP, and **Pix Coins** to spend in the Armory Shop.
5. Clear **3 escalating enemy waves** to summon the level's Boss. Defeat the Boss to clear the level, claim coins, optionally watch a rewarded ad for **2X COINS**, visit the **Armory Shop**, and advance to the next level.
6. If your HP reaches zero, you may optionally watch a rewarded ad to **REVIVE** once per run (when ads are supported on the platform), or start a new run. Your coins, high score, best level, and permanent unlocks are saved locally.

## 5. Desktop Controls
- **Move / Steer**: `W` `A` `S` `D` or Arrow Keys
- **Hyper Dash** (brief invulnerability): `Space` or `Shift`
- **Active Skills**:
  - `Q` / `1` — **Shockwave Nova**
  - `E` / `2` — **Blade Cyclone**
  - `F` / `3` — **Blitz Strike**
  - `R` / `4` — **Meteor Overdrive**
- **3D Camera Orbit**: Move mouse over the arena (Free Mouse Orbit is **ON** by default; or click-and-drag when toggled OFF in Settings)
- **Camera Zoom**: Mouse Scroll Wheel
- **Toggle Camera Angle** (Behind 3D / Side): `C`
- **Manual Fire** (when Auto-Fire is OFF): Hold Mouse Button
- **Open / Close Armory Shop**: `B` or `Tab` (or click `SHOP` in HUD)
- **Pause / Resume**: `Esc` (or click `PAUSE` in HUD)
- **Gamepad Support**: Left stick moves, right stick orbits camera, face/shoulder buttons trigger Dash and active skills.

*(Note: PIX RUMBLE does not have a Jump mechanic.)*

## 6. Mobile Controls
- **Required Orientation**: **Landscape only** on phones and tablets. Rotating to portrait displays a full-screen `ROTATE YOUR DEVICE` overlay and pauses active gameplay automatically until returned to landscape.
- **Move (360°)**: Left virtual thumbstick (`#touch-stick-zone`) with dynamic radius and deadzone scaling.
- **Orbit 3D Camera**: Touch and drag anywhere on the right/open area of the arena canvas.
- **Hyper Dash**: Bottom-right gold `DASH` button.
- **Active Skills**: Right-side arc buttons for `NOVA`, `BLADE`, `STRIKE`, and `METEOR` (supports simultaneous multitouch with movement).
- **Manual Fire** (only visible when Auto-Fire is toggled **OFF**): Hold the crimson `FIRE` button on the action pad.
- **HUD Actions**: Tap `SHOP`, `CAM`, `AUTO`, `ON/OFF` (sound), or `PAUSE` at the top of the screen.

*(Touch controls automatically hide on desktop browsers.)*

## 7. Game Category
- **Primary**: Action / Shooter
- **Secondary**: Arcade / Survival / Arena Shooter

## 8. Game Tags
`3d`, `pixel-art`, `voxel`, `arena`, `survival`, `shooter`, `boss-battle`, `roguelite`, `upgrades`, `cyberpunk`, `mobile-landscape`, `arcade`, `singleplayer`, `action`

## 9. Supported Platforms
- **Desktop Web** (Chrome, Firefox, Edge, Safari — keyboard/mouse & gamepad)
- **Mobile Web** (iOS & Android browsers in **landscape** orientation — virtual joystick & multitouch buttons)
- **Tablet Web** (landscape orientation — touch controls)
- **Playgama Bridge v2 Compatible** (standalone fallback active when loaded outside Playgama)

## 10. Supported Orientation
- **Landscape** (enforced on mobile/tablet via `playgama-bridge-config.json`, Playgama `ORIENTATION_STATE_CHANGED`, browser orientation/resize checks, `screen.orientation.lock('landscape')` when supported, and the in-game rotate prompt)
- **Desktop**: Responsive full-viewport landscape

## 11. Key Features
- **3 Playable Heroes**: Cyber Striker (balanced), Neon Ronin (heavy armor & power), Void Runner (high speed & low dash cooldown).
- **8 Unlockable & Upgradeable Weapons** (max weapon level 6): Pulse Blaster, Scatter Cannon, Cyber Katana, Aero Boomerang, Plasma Orbs, Chain Volt, Rail Laser, Gravity Hammer.
- **4 Active Combat Skills** (max skill level 8): Shockwave Nova, Blade Cyclone, Blitz Strike, Meteor Overdrive.
- **10 Distinct 3D Bosses**: Iron Rammer, Crimson Overlord, Titan Crusher, Hive Matriarch, Solar Prism, Frost Vanguard, Volt Phantom, Magma Behemoth, Void Reaper, Omega Singularity.
- **5 Arena Biomes**: Cyber Grove, Solar Canopy, Void Woods, Crystal Tundra, Magma Citadel.
- **3 Enemy Archetypes**: Swarmer, Shooter, Charger (with escalating wave modifiers and elite variants on higher levels).
- **7 Permanent Power Upgrades**: Overclock Core (+DMG), Hyper Loader (+fire rate), Nano Armor (+HP), Turbo Boosters (+speed), Crit Matrix (+crit chance), Coin Vacuum (+pickup magnet), Bio-Repair (+HP/s regen).
- **Live 3D Armory & Customization**: 9 skins (Base Cyber through Omega Chronicle), 8 color palettes, 6 hair styles, 6 outfits, 6 cosmetic items — all previewed on an interactive 3D turntable.
- **Retro Visual Modes**: Switchable `RETRO 224P` (default) and `SHARP 320P` pixelated WebGL rendering for crisp retro style and smooth performance.
- **Audio & Controls**: Web Audio API music and 13 SFX effects with persistent mute toggle across every screen, separate volume sliders, Free Mouse Orbit toggle, Auto-Fire toggle, and camera sensitivity slider.
- **Playgama Bridge v2 Integration**: Lifecycle messages (`game_ready`, `gameplay_started`, `gameplay_stopped`, `level_started`, `level_completed`), interstitial ads with 60s cooldown, rewarded ads (`revive` and `double_coins`), main-menu bottom banner, audio/pause sync, and leaderboard ID `top_score`.

## 12. Recommended Age Rating
- **PEGI 7 / ESRB E10+** (stylized low-poly/voxel sci-fi arena combat, no realistic violence, blood, or gore; optional rewarded ads and leaderboard via host platform).

## 13. Suggested Game Thumbnail Concept
A high-contrast 16:9 action shot centered on **Cyber Striker** (glowing cyan/magenta voxel armor) dashing sideways through neon plasma bolts inside the **Cyber Grove** arena, with the giant **Crimson Overlord** boss looming behind them and pixel sparks bursting across the frame. Overlay the bold pixelated **PIX RUMBLE** title in white with a cyan glow shadow and crisp dark outline in the upper-left corner.

## 14. Suggested Screenshots
1. **Main Combat Action (Cyber Grove)**: Hero firing Pulse Blaster & Chain Volt against a swarm of enemies with floating damage numbers, XP gems, and HUD bars visible.
2. **Boss Battle**: Facing **Iron Rammer** or **Omega Singularity** with the boss HP bar active across the top and active skill effects (`Shockwave Nova` / `Meteor Overdrive`).
3. **Live 3D Armory Shop**: Split-screen Armory showing the rotatable 3D hero preview alongside upgradeable weapons, skins, and cosmetics.
4. **Biome Variety**: Action shot inside **Magma Citadel** or **Void Woods** highlighting the colorful pixel-art sky, lighting, and enemy projectiles.
5. **Victory / Reward Screen**: Clean level-clear summary displaying coins earned, score, next boss preview, and `2X COINS - WATCH AD` option.

## 15. Game Loading and Performance Information
- **Production Bundle Size (`dist/`)**: **~11 MB total** (53 files)
  - `dist/index.html`: ~91.6 KB
  - `dist/playgama-bridge-config.json`: 178 B
  - `dist/assets/index-*.js` (Three.js + game bundle): ~1.5 MB
  - `dist/assets/backgrounds/`: ~5.6 MB
  - `dist/assets/sprites/`: ~884 KB
  - `dist/assets/textures/`: ~865 KB
  - `dist/assets/audio/`: ~722 KB (1 BGM MP3 + 13 SFX WAVs)
  - `dist/assets/tutorial/`: ~705 KB
  - `dist/assets/models/`: ~264 KB (10 `.glb` models)
  - `dist/assets/fonts/`: ~220 KB (Silkscreen + ChakraPetch TTFs)
- **Rendering Tech**: Three.js (`0.186.1`) WebGL with `antialias: false`, `pixelRatio: 1`, `BasicShadowMap`, instanced/pooled geometry, and shader pre-warmup on load.
- **Internal Render Resolution**: Defaults to **224p height** (`RETRO 224P`, max width 480px) or optional **320p height** (`SHARP 320P`, max width 640px), upscaled cleanly with CSS `image-rendering: pixelated` for low GPU fill-rate and strong mobile frame rates.
- **External Network Dependency**: Playgama Bridge v2 SDK script (`https://bridge.playgama.com/v2/stable/playgama-bridge.js`) with a 6-second timeout and full standalone fallback when offline or blocked.
- **Local Save Keys (`localStorage`)**: `hyper_blitz_profile_v1` (player profile & unlocks), `hyper_blitz_muted` (saved audio mute preference), `pix_rumble_last_submitted_score_v1` (duplicate-score guard for leaderboard).
- **Dashboard Config Required**:
  - Enable Leaderboard with exact ID: `top_score`.
  - Confirm `playgama-bridge-config.json` is uploaded at the build root (already included in `dist/`).
  - Verify Interstitial, Rewarded (`revive`, `double_coins`), and Banner (`main_menu`) ad placements in the Playgama portal.
