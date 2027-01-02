# Neon Crypt Descent

A high-end mobile roguelike for the Arcade — single self-contained `index.html`, no external assets.

**Play:** https://workinmanstrokes.github.io/test-builds/neon-crypt-descent/index.html

## The game

- **One-thumb controls:** drag anywhere to move, auto-attack fires at the nearest enemy, quick tap (no drag) dodge-rolls with brief invincibility.
- **The run:** 10 procedurally generated rooms, then a boss fight against the Neon Warden.
- **Boons:** clear a room, pick 1 of 3 — fire trail, chain lightning, lifesteal, orbiting blades, ricochet shots. Same boon twice levels it up (max 3).
- **Enemies:** chasers, shooters, splitters (split into 2 minis), shield-bearers (frontal arc blocks 75% damage). Elites every 3rd room (3, 6, 9).
- **Boss:** 3 phases (66% / 33% HP). Telegraphs every attack 0.7s first: radial burst, aimed fan, charge dash, minion summons, bullet spiral (phase 3).
- **Juice:** combo meter (resets when you get hit, boosts gold), gold drops with magnet pickup, screen shake, hit-flash, big floating damage numbers, dark neon cyberpunk-dungeon look.
- **Between runs:** Armory shop — permanent max HP (+25/level), damage (+15%/level), and starting boon (buy once for 100 gold, then select it). Best depth + gold persist in `localStorage`.
- **Death screen:** rooms cleared, kills, gold, damage dealt, max combo, time.

## Tech

- Pure HTML5 canvas, portrait-first, no libraries, no network, no audio or image files: everything is drawn and synthesized inline.
- **Premium polish pass (2027-01):** presentation only; the rules, numbers and balance are unchanged except for the arena fix noted below.
  - *Look:* each room gets a baked offscreen floor (tiles, cracks, ritual circle, lit back wall, extruded rune monoliths) with its own colour grade. Visual randomness uses its own seeded generator and never touches the gameplay rng, so daily runs stay deterministic. Additive glow-sprite bloom replaces per-entity `shadowBlur`. There are also parallax embers, light pools, drop shadows, a themed vignette, a low-HP heartbeat and fade transitions between rooms.
  - *Feel:* velocity-smoothed movement (~33 ms to full speed), roll momentum and afterimages, squash and stretch, muzzle flash, enemy hit-kick and sparks, trauma-based screen shake, a death beat and a boss-death slow-mo before the results screen, and a roll-ready ping.
  - *HUD:* HP bar with a trailing damage ghost, gold chip, a room track with a boss marker, combo meter, the boss bar at the bottom, synergy list, and a virtual thumbstick. The HUD no longer sits under the pause and mute buttons. Entities can no longer walk under the HUD: the arena top moved to 64 px plus the safe-area inset.
  - *UI:* restyled menu, boon, pause, results, armory and journal screens, plus a new **Settings** screen: graphics Auto/High/Low, shake Full/Half/Off, flashes Full/Reduced, music and haptics. Settings persist, follow `prefers-reduced-motion` and respect safe areas.
  - *Controls:* full keyboard (arrows or Tab to move focus, Enter, Esc to go back, 1–3 to pick a boon, P to pause) and standard gamepad support.
  - *Audio:* compressed master bus, a lookahead music sequencer (calm, play and boss modes), and new hurt, shot, kill, elite, roll, shield, descend, UI, heartbeat and victory sounds.
  - *Performance:* Auto quality drops to Low (DPR 1.5, no bloom) after sustained slow frames. Shared noise buffer, bullet target list computed once per frame.
  - *Fixes:* duplicate COMBO and synergy text, roll-cooldown ring with Phase Boots, "Room 11 / 10" on the results screen, music reverting from boss mode after a pause, pause-restart dropping the daily flag, missing favicon.

## Tests

- `PW_PATH=<playwright-core> CHROME=<Chrome or Edge> node tests/portal-check.cjs`: 19 browser checks of the CrazyGames adapter (second-wind ad, banking, music, SDK failure modes).
- `PW_PATH=... CHROME=... node tests/polish-check.cjs`: 28 browser checks of the presentation pass. Covers the keyboard-only flow, death beat timing, picking a boon by number key, settings persistence and pause round-trip, low-quality resolution, gameplay rng isolation from rendering, and layouts at 320×568, 915×412 and 1280×720.
- `node tests/amplify-config-check.cjs`: Amplify config checks (two need a POSIX `/bin/sh`).

## Status

- Built 2026-12-03 by hand (grok-bot/Ollama link was down that night — see `~/workspace/grok-bot/grok-neon-outage-note.txt`).
- Repo `workinmanstrokes/neon-crypt-descent` does NOT exist yet — repo creation needs the browser route (Scofather web UI); the GitHub App gets 403 on repo creation. Once created, push these files to `main`.
- Arcade copy is live at the URL above.
- Still needs Mike's on-phone playtest (60 FPS + feel on his S25 Ultra) — nothing here proves that.

## AWS Amplify previews

The repo is connected to AWS Amplify, which builds every push and pull request from `amplify.jsonc`. The game has nothing to compile, so the build just copies `index.html`, `portal.js`, `manifest.json` and `icon.svg` into `public/`, and only that folder goes live. If you add a file the page loads, add it to the `cp` line too.

Test: `node tests/amplify-config-check.cjs` runs the same install and build in a scratch copy and checks the published folder.

## CrazyGames build

`node tools/build-crazygames.mjs` writes `out/neon-crypt-descent-crazygames.zip` (index.html at the root, no service worker or manifest) for upload at developer.crazygames.com.
`portal.js` talks to the CrazyGames SDK v3 only in that build (or with `?portal=crazygames`); everywhere else it does nothing and the game shows no ads.
The only ad is opt-in: "SECOND WIND (AD)" on the death screen revives you at half HP once per run (the run's gold is still banked only once). If the SDK is blocked the offer never appears.

Test: `PW_PATH=<path to playwright-core> CHROME=<path to Chrome or Edge> node tests/portal-check.cjs` (stubbed SDK: no SDK, ad finishes, ad errors).
