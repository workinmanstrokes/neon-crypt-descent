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

- Pure HTML5 canvas, portrait-first, DPR capped at 2, `shadowBlur` used only on the player and a few HUD texts for 60 FPS.
- No libraries, no network, no assets — everything inline.
- Polish pass 2026-12-03 (hand-written, grok-bot/Ollama still down): layered neon glow via multi-pass strokes (no per-entity shadowBlur), pulsing grid + drifting glow orbs + 36 ambient embers + cached vignette, glow-core enemy silhouettes with pulsing elite auras, room-clear/boon-pick ring flourishes, hit-stop micro-freezes, impact-scaled shake, damage vignette, combo milestone popups (x10/x25/x50), lerped camera drift, synthesized WebAudio SFX (hit/gold/boon/warn/death/clear/phase) with a mute toggle. Particles hard-capped at 260 with oldest-eviction. No gameplay numbers changed.
- No libraries, no network, no assets — everything inline.

## Tests

`node harness.cjs` — 28 tests, all passing (18 original + 10 polish). Loads the game's scripts in a VM with stubbed browser globals and checks room gen, boon picks, splitter splits, boss phases, shop purchases/persistence, shield blocking, dodge-roll i-frames, room-clear flow, boss telegraphs, gold pickup, combo, save/load, plus particle cap, audio API + mute persistence, hit-stop, camera bounds, hurt-vignette decay, combo milestones, clear flourish, embers, and polish UI presence.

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
