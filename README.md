# Bear Cub Rampage — Bramble National Park

Desktop-first Canvas game. This repository imports the V7 game as its canonical gameplay baseline and establishes a dependency-free modular development/build pipeline while preserving a single-file offline release.

## Run locally

Requirements: Node.js 20 or newer. Chromium or Google Chrome is required for browser tests.

```sh
npm ci
npm run dev
```

Open the local address printed by the dev server (default `http://127.0.0.1:4173`). The development page loads ES modules from `src/`.

## Build the standalone game

```sh
npm run build
```

Output:

```text
dist/bear-cub-rampage.html
```

The production file inlines the complete HTML, CSS, JavaScript bundle and artwork. It has no runtime package dependencies, CDN references or required network access. It can be opened directly as a local HTML file.

The build uses a small deterministic, dependency-free ES-module bundler instead of adding esbuild. The build environment cannot reach the npm registry, and this project only needs a constrained named-import/export bundle. The bundler fails on unsupported module syntax rather than silently producing a partial release.

## Tests

```sh
npm test
npm run test:browser
npm run test:all
```

- `npm test` runs the Node built-in unit suite for GameState, persistence migrations and notifications.
- `npm run test:browser` runs the preserved V6 82-assertion regression harness and V7 production-browser checks in Chromium/Chrome.
- Set `CHROMIUM_BIN` if the browser executable is not discoverable automatically.

The browser test harness uses the Chrome DevTools Protocol and injects the standalone HTML into a fresh `about:blank` page. This avoids dependence on a running web server and verifies that the built game has no external runtime assets.

## Project layout

```text
index.html
src/
  main.js
  core/
    game.js
    state.js
  world/
    parkData.js
  systems/
    progression.js
  persistence/
    saveStore.js
  audio/
    audio.js
  ui/
    notifications.js
  styles.css
archive/
  bear-cub-rampage-v6.html
  bear-cub-rampage-v7.html
docs/
  V6-V7-COMPATIBILITY.md
tools/
  build.mjs
  serve.mjs
  test-browser.mjs
tests/
  unit/
```

### State ownership

`src/core/state.js` defines the single sealed `GameState` object. The V7 runtime's 72 top-level mutable closure variables were migrated to properties on that object. Immutable park geography and visitor data live in `world/parkData.js`; progression data lives in `systems/progression.js`; localStorage compatibility is centralized in `persistence/saveStore.js`; procedural audio and notification queues have focused modules.

`src/core/game.js` intentionally remains the runtime coordinator for this first migration. Its gameplay functions are kept together for now to avoid changing combat, movement, AI or rendering behavior during the architecture-only milestone. Further system extraction is a later milestone, not an excuse to create empty placeholder files.

## Save compatibility

The save adapter preserves the established V7 keys and legacy reads:

- `bcr-meta-v7`
- `bcr-best-v4` with V3/V2/legacy fallback
- `bcr-mute-v1`
- `bcr-den-v5` with V4/V3 fallback

Invalid or unavailable storage is contained; reads do not overwrite a potentially valid existing save.

## Baseline and migration notes

The original V6 and V7 HTML files are preserved byte-for-byte in `archive/`. The GitHub `v7-baseline` branch retains the original V7 source snapshot; `modular-v7` contains the modularized project. V6's built-in 82-assertion test harness is retained and executed by the browser test script. V7 did not contain an equivalent harness, so V7-specific tests were added around its current skill tree, tasks, map, litter, Mama/den flow, movement, stealth, combat, traffic and progression.

See [docs/V6-V7-COMPATIBILITY.md](docs/V6-V7-COMPATIBILITY.md) for intentional V6-to-V7 changes and confirmed regressions that are deliberately left for the gameplay milestone.

## GitHub Pages

`.github/workflows/pages.yml` builds the standalone HTML and deploys `dist/` when `main` is updated. Configure the repository's Pages source to **GitHub Actions** if it is not already configured.
