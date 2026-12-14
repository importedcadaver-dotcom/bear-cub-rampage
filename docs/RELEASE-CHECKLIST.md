# V10 release checklist

## Build and verify

1. Use Node.js 22 or newer and a desktop Chromium/Chrome executable.
2. Run `npm ci`.
3. Run `npm run test:all` (unit suite, standalone build, V6 reference harness and production-browser checks).
4. Confirm `dist/index.html` and `dist/bear-cub-rampage.html` are byte-identical.
5. Open the standalone file directly and confirm there are no network requests required for game assets.

## Desktop smoke test

- Start a hunt with the mouse and keyboard; verify cursor-relative WASD remains unchanged.
- Confirm Sound and Music toggles are independent, persist after reload, and both can be muted.
- Confirm music stops on pause, blur, hidden tab and page exit; it resumes after resuming a hunt.
- Confirm Mama's adult face has a shorter, broader muzzle while Bramble, Clover and Biscuit keep their shorter cub muzzles.
- Open the field journal with J from the menu and from a live hunt; check all five categories, undiscovered hints, NEW state, and Escape/back behavior.
- Discover a region, read a physical note, meet a guard and nuzzle both siblings; confirm the correct entries unlock and survive reload.
- Verify the Mama cuddle line addresses Bramble, not Biscuit; verify Clover and Biscuit use distinct nuzzle, home, attack, theft and stagger lines.
- Run `npm run simulate:progression`; inspect the ten-wave table and its explicit assumptions. Do not interpret it as a player-survival benchmark.
- Complete a hunt, visit Mama, buy an upgrade, die, restart and reload; verify persistent tokens, trophies and furnishings survive.
- Toggle reduced motion in the OS/browser and verify hit-stop, shake and ambient movement respect the preference.
- Navigate menu, map and skill tree with keyboard only; verify visible focus and Escape behavior.

## Publish

- Merge a green PR into `main`.
- GitHub Actions must pass the gameplay job before the Pages deployment job runs.
- Confirm the `github-pages-main` environment deployment succeeds.
- Verify the root URL and named standalone HTML URL both return the game, not a 404.
- Keep the V6/V7 archive files unchanged.

## Scope notes

This is a desktop release. No touch/mobile control scheme is included. The procedural score is intentionally quiet and sparse; players can disable music without disabling SFX, or mute all sound with the Sound control.
