# Bear Cub Rampage — Bramble National Park

**V10 field journal update.** Desktop-first, single-player Canvas arcade game. The release remains a self-contained HTML file with procedural Web Audio, no external runtime assets, and a GitHub Pages root entrypoint.

Desktop-first Canvas game. V7 remains the canonical gameplay baseline; V9 added audio and performance polish, while V10 adds persistent discoveries, contextual character dialogue, individualized cub presentation and a ten-wave progression projection. The project uses a dependency-free ES-module development architecture and produces one self-contained HTML release for offline play and GitHub Pages.

## Run locally

Requirements: Node.js 20 or newer. Chromium or Google Chrome is required for browser tests.

```sh
npm ci
npm run dev
```

Open the local address printed by the development server (default `http://127.0.0.1:4173`). The development page loads ES modules from `src/`.

## Build the standalone game

```sh
npm run build
```

Output:

```text
dist/bear-cub-rampage.html
```

The production file inlines the complete HTML, CSS, JavaScript bundle and required artwork. It has no runtime package dependencies, CDN references or network requirement. It can be opened directly as a local HTML file.

The build uses a deterministic, dependency-free ES-module bundler. It supports named imports/exports (including import aliases) and fails on unsupported module syntax rather than silently producing an incomplete release.

## Tests

```sh
npm test
npm run build
npm run test:browser
npm run test:all
```

- `npm test` runs the Node built-in unit suite covering GameState, persistence, procedural audio, spatial culling, notifications, combat attribution, sibling AI, human AI, guard profiles and traffic.
- `npm run test:browser` runs the preserved V6 82-assertion regression harness and production-browser checks for the complete hunt, Prompt 2 mechanics, audio toggles, first-hunt guide, spatial culling, keyboard skill-tree navigation, map routes, accessibility states, notification visibility, the field journal and a scripted ten-wave hunt/return loop.
- `npm run simulate:progression` prints a conservative ten-wave economy/spawn projection. It is a planning model, not a combat-survival guarantee.
- Set `CHROMIUM_BIN` if the browser executable is not discoverable automatically.

The browser harness injects the actual standalone HTML into a fresh Chromium page through the Chrome DevTools Protocol. This checks the production bytes without relying on a development server or external assets.

## Project layout

```text
index.html
src/
  main.js
  core/
    game.js
    state.js
  world/
    parkData.js          # park geometry, visitor roster, lore props and guard profiles
  systems/
    combat.js            # damage, contribution timestamps and kill attribution
    humanAI.js           # threat evaluation, panic, steering and guard behavior
    siblingAI.js         # Clover/Biscuit behavior and recoverable stagger state
    traffic.js           # road/lot loops and collision handling
    spatialIndex.js      # uniform-grid culling for static park rendering and grass checks
    progression.js      # skills, tasks, den upgrades and shared pacing formulas
    dialogue.js         # character voice profiles and contextual line selection
  persistence/
    saveStore.js
    journalStore.js    # versioned field discoveries with backup recovery
  audio/
    audio.js              # voice-limited SFX, subtle procedural music, visibility lifecycle
  ui/
    notifications.js
  styles.css
archive/
  bear-cub-rampage-v6.html
  bear-cub-rampage-v7.html
docs/
  GAMEPLAY-SYSTEMS.md
  V6-V7-COMPATIBILITY.md
tools/
  build.mjs
  serve.mjs
  test-browser.mjs
tests/
  unit/
```

### State ownership

`src/core/state.js` defines the single sealed `GameState` object. The V7 runtime's 72 mutable top-level closure variables were migrated to properties on that object. Gameplay modules receive that same state object and callbacks for effects; they do not create parallel copies of player, sibling, human, traffic or progression state.

`src/core/game.js` remains the runtime coordinator. Combat attribution, sibling AI, human steering/guard AI and traffic/collision logic now live in focused modules. Park geometry, visitor roles and configurable guard profiles live in `world/parkData.js`; progression data lives in `systems/progression.js`; localStorage compatibility is centralized in `persistence/saveStore.js`.

See [docs/GAMEPLAY-SYSTEMS.md](docs/GAMEPLAY-SYSTEMS.md) for module contracts and behavior details, and [docs/VISUAL-ART-DIRECTION.md](docs/VISUAL-ART-DIRECTION.md) for the Prompt 3 visual system and rendering notes.

## Save compatibility

The save adapter preserves the established V7 keys and legacy reads:

- `bcr-meta-v7`
- `bcr-best-v4` with V3/V2/legacy fallback
- `bcr-mute-v1`
- `bcr-music-v1`
- `bcr-journal-v1` with `bcr-journal-backup-v1` recovery
- `bcr-tutorial-v1` and `bcr-trait-v1` (independent preferences)
- `bcr-den-v5` with V4/V3 fallback

Prompt 2 does not change save keys or saved progression schemas.

## Baseline and migration notes

The original V6 and V7 HTML files are preserved byte-for-byte in `archive/`. V6's built-in 82-assertion test harness is retained and executed by the browser test script. V7–V9-specific unit and browser tests cover its current skill tree, tasks, map, Mama/den flow, movement, hunting, sibling AI, guard behavior, human steering, combat attribution, traffic and environmental abilities.

See [docs/V6-V7-COMPATIBILITY.md](docs/V6-V7-COMPATIBILITY.md) for intentional V6-to-V7 changes, the restored Biscuit food-theft regression and remaining later-milestone items.

## GitHub Pages

`.github/workflows/pages.yml` runs unit and production-browser tests, builds the standalone HTML, configures Pages metadata and deploys `dist/` when `main` is updated. The build publishes `dist/index.html` as a byte-identical copy of `dist/bear-cub-rampage.html`, so both the project root URL and the named standalone file work. Browser tests verify that the two files match. In repository Settings → Pages → Build and deployment, the source must be **GitHub Actions** (not Deploy from a branch).

## V9 release polish

- Mama now has a broader adult face and a shorter, rounder muzzle; her adult scale and proportions remain distinct from the cubs.
- Web Audio retains the existing SFX call contract, adds a restrained procedural forest motif, independent Music and Sound toggles, voice limiting, a compressor, and safe suspend/visibility cleanup. Music is off while paused or hidden and resumes only when a hunt resumes.
- Static grass, terrain patches and trees are indexed into 512-unit spatial cells. Rendering queries nearby cells rather than scanning all 5,120+ static objects each frame; the same grass index accelerates stealth checks. Zone texture coordinates are precomputed. Canvas backing resolution is capped by an 8-megapixel budget on high-DPI displays.
- Particle and floating-text pools have hard caps. Browser visibility changes pause the hunt, clear held input, and reset the frame clock. Reduced-motion behavior and keyboard-first menus remain available.
- Audit follow-up: toast notifications are anchored above the bottom control strip rather than over the first-hunt field notes; the browser suite checks that both toast slots remain clear of the HUD.
- The game remains desktop-first; no phone/touch control layer was added. The coarse-pointer notice continues to explain the keyboard-and-mouse requirement.

## Prompt 4 — Mama’s Field Notes

First-hunt tips are contextual, skippable and replayable via the main-menu checkbox. They do not pause or gate gameplay. The quota counts all three cubs; the litter standings show points for the current hunt. A hunt reward can only be collected once per wave. Skill medallions explain prerequisites and den medallions explain permanent costs and shortfalls. The existing nine skills, four tasks, eleven den unlocks, damage values, XP thresholds and spawn pacing are retained. First-hunt XP remains 85 for the first point (four ordinary defeats + four meals + one region discovery = 88 XP). A standard completed hunt pays 2–3 trail tokens; optional tasks and rare encounters provide additional tokens. These are code-derived estimates, not a measured human playtest. No new currency.

Save keys remain compatible with V7. The last valid meta snapshot is backed up, corrupt current data falls back to it, unknown den IDs are filtered, and valid legacy scores/den data are recovered without deleting originals. Tutorial completion and trait selection use separate versioned preference keys. Skills reset; tokens, trophies, unlocks and unlocked traits persist. All three cubs now have broader heads, shorter muzzles, larger rounded ears and eyes; Mama retains her adult proportions.
