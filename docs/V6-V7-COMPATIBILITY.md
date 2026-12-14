# V6 → V7 Compatibility and Regression Audit

## Source inventory

| Measure | V6 | V7 |
|---|---:|---:|
| Original HTML size | 98,680 bytes | 84,681 bytes |
| Inline JavaScript | 80,677 bytes | 72,288 bytes |
| Inline CSS | 10,471 bytes | 5,419 bytes |
| Named function declarations | 88 | 95 |
| Body element IDs | 74 | 66 |
| Built-in assertion harness | 82 checks | None |

The archived source files are unchanged copies of the supplied V6 and V7 files.

## Intentional V6 → V7 changes

1. **Scene-based opening removed.** V6 starts with a Mama's Grove scene and then launches a larger first hunt. V7 starts in the Grove and launches a smaller first hunt immediately.
2. **Wave boon selection replaced.** V6 has the boon/scene flow (`startScene`, `finishScene`, `eligibleBoons`, `renderBoons`). V7 uses a nine-node skill tree across three branches and four claimable run tasks.
3. **Persistent progression changed.** V7 centralizes tokens, trophies and owned den furnishings in `bcr-meta-v7`, while retaining compatibility reads for older den and best-score keys.
4. **Sibling target selection changed.** V7 prioritizes active prey, gives Clover a guard preference, uses flank/lead movement and adds retreat/signal handling. This is a behavior change, not a direct port of V6's meal-first sibling movement.
5. **World and visitor content expanded/reworked.** V7 includes additional visitor/guard profiles, rare visitor handling, a curved trail model, an updated map, a kill feed and more explicit skill/den presentation.
6. **HUD and document structure simplified.** V7 has fewer DOM IDs and a smaller stylesheet. It adds a queued notification implementation and a dedicated kill feed.

## Confirmed regressions and known defects

### 1. Biscuit can no longer steal Bramble's unclaimed food — high priority

V6's sibling meal selection includes bodies owned by the sibling **or bodies whose claim has expired**. It then increments the sibling's `stolen` counter when the selected body belongs to Bramble.

V7's `updateSiblings()` only searches for food where `b.owner === s.name`. The `stolen` counter is still initialized on the siblings, but the old Bramble-food theft path is gone. This is a behavioral regression, not an intentional balance change.

**Disposition:** restored in Prompt 2. Siblings may consume their own claimed bodies or any body after its claim expires; active claims belonging to another cub block theft. `eaten` counts all sibling meals; the legacy `stolen` counter specifically counts taking Bramble-owned meals, matching V6.

### 2. V7 removed its in-file regression harness

V6 has a `?test` harness with 82 assertions. V7 contains no equivalent harness. This made it much easier for a later V7 change to silently remove V6 behavior.

**Disposition:** V6's 82 assertions are retained and run from `npm run test:browser`. V7 now has 53 unit tests plus production-browser checks for AI, attribution, traffic, environmental abilities and the complete hunt/return path.

### 3. Secondary toast is hidden by CSS

V7's JavaScript populates and toggles `#toastSecondary`, but the stylesheet sets that element to `display:none`. The secondary queue therefore cannot be seen even when populated.

**Disposition:** remains recorded for the UI/visual milestone. Prompt 2 does not redesign the notification hierarchy.

### 4. Parking-lot loop is not drawn on the park map

Traffic uses a separate `lotLoop`, but `renderParkMap()` draws the curved trails and main `roadLoop`, then paints the parking-lot area without drawing the lot's route. The traffic can move through a route that the map does not clearly depict.

**Disposition:** remains recorded for the map/visual milestone. Prompt 2 preserves both traffic loops but does not redesign the park map.

### 5. Kill-feed DOM is rebuilt from HUD refresh

`updateHUD()` calls `renderFeed()`, and `update()` calls `updateHUD()` during active play. `renderFeed()` clears and rebuilds the feed DOM each refresh even when the feed contents have not changed.

**Disposition:** remains recorded for the UI/performance milestone. Prompt 2 does not alter kill-feed rendering.

## Prompt 1 migration notes

- 72 mutable top-level V7 closure variables now live on one sealed `GameState` object.
- Park geometry and static visitor profiles are extracted to `src/world/parkData.js`.
- Skill, quest and den purchase data are extracted to `src/systems/progression.js`.
- The existing save keys and legacy fallback order are centralized in `src/persistence/saveStore.js`.
- Procedural audio and toast queue logic are in focused modules.
- The runtime coordinator remains in `src/core/game.js`; Prompt 2 extracts combat, sibling AI, human AI and traffic into focused modules.
- The production build is one self-contained HTML file.

## Verification snapshot

- `npm ci`: passed (zero external dependencies).
- Prompt 1 baseline: 19 unit tests; 8 source modules.
- Prompt 2: 53/53 unit tests passed; 12 source modules bundled into one standalone HTML file.
- `npm run test:browser`: V6 82/82 baseline assertions passed; V7 production-browser checks passed for Biscuit theft/claims, Clover protection/pinning, Pack Assist, five guard profiles, human fleeing/group panic, vehicle attribution, projectiles, stealth ambush, Scavenger Aura, non-interrupting rare encounters and a complete hunt/return path.

The browser harness uses a fresh `about:blank` page and injects the standalone HTML through DevTools. The local environment's browser policy blocks ordinary localhost/file navigations, so this verifies execution of the actual production bytes but does not simulate a normal address-bar navigation or a true same-origin browser reload. Save migration and persistence behavior are independently covered with a deterministic storage mock in the unit suite.
