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

**Disposition:** fixed in the visual milestone. The secondary toast is visible, but the first-hunt HUD layout still needs to keep both toast slots clear of the field-guide panel.

### 4. Parking-lot loop is not drawn on the park map

Traffic uses a separate `lotLoop`, but `renderParkMap()` draws the curved trails and main `roadLoop`, then paints the parking-lot area without drawing the lot's route. The traffic can move through a route that the map does not clearly depict.

**Disposition:** fixed in the visual milestone. The park map now draws the parking-lot route and includes a matching legend.

### 5. Kill-feed DOM is rebuilt from HUD refresh

`updateHUD()` calls `renderFeed()`, and `update()` calls `updateHUD()` during active play. `renderFeed()` clears and rebuilds the feed DOM each refresh even when the feed contents have not changed.

**Disposition:** fixed in the visual/performance milestone. Feed rows are keyed and only reordered or removed when the event list changes.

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
- Prompt 2 baseline: 53/53 unit tests passed; later milestones expanded coverage.
- V9 release baseline: 69/69 unit tests passed; the standalone build bundled 14 modules. V6's 82/82 regression assertions passed.
- Prompt 10 extends the unit suite with journal, dialogue and ten-wave projection tests; the V6 archive remains unchanged. The production-browser suite now covers journal UI/hotkey and a scripted ten-wave hunt/den transition loop.
- Direct desktop playtesting also confirmed the first-hunt travel and combat loop, meals, littermate AI, guard windups, traffic collisions, quota rewards, permanent den purchases, next-wave transition, death and restart. The first-hunt toast overlap was found during this audit and fixed in the follow-up audit patch.

The browser harness uses a fresh `about:blank` page and injects the standalone HTML through DevTools. The local environment's browser policy blocks ordinary localhost/file navigations, so this verifies execution of the actual production bytes but does not simulate a normal address-bar navigation or a true same-origin browser reload. Save migration and persistence behavior are independently covered with a deterministic storage mock in the unit suite.
