# Gameplay Systems — Prompt 2

This document describes the gameplay module boundaries and the behavior contracts introduced in Prompt 2. All systems operate on the same sealed `GameState` owned by `src/core/state.js`.

## Module ownership

| Module | Responsibility | State it mutates |
|---|---|---|
| `systems/combat.js` | Hit recording, contribution windows, Pack Assist, defeat resolution and body ownership | Human health/tags/contributions, run kills, score, XP, feed and bodies |
| `systems/siblingAI.js` | Clover/Biscuit target selection, food theft, attack timing and recoverable stagger | Sibling AI fields, target human, body consumed/stolen |
| `systems/humanAI.js` | Threat evaluation, group panic, steering, escape-route choice and guard archetypes | Human movement/alert/panic/stun/windup fields, player or sibling hit response |
| `systems/traffic.js` | Traffic loop movement, swept collision checks and vehicle attribution | Cars, player road-hit response, human vehicle hits and sibling stagger |
| `world/parkData.js` | Static park geometry, visitor roles, guard profiles and fourteen inspectable field-note props | No runtime state |
| `persistence/journalStore.js` | Versioned journal discovery, read state, backup recovery and category data | Owns only `bcr-journal-v1`; does not touch meta saves |
| `systems/dialogue.js` | Character voice profiles, contextual line selection and per-event no-repeat memory | In-memory dialogue history for the current page session |
| `core/game.js` | Runtime orchestration, input, rendering, world population and effect callbacks | Owns the single GameState instance |

## Field journal contract

The journal is an optional, persistent field notebook opened with **J** or from the menu, map, skills, den, or pause screen. It has five categories: Regions, Field notes, Wildlife, People, and Family. Undiscovered entries show their title and a short location hint but not their full text. New discoveries remain marked NEW until opened. The catalogue contains nine regional entries, fourteen physical field notes, three wildlife observations, three people observations, and four family entries (33 total).

`createJournalStore()` uses the independent `bcr-journal-v1` key and keeps the last valid snapshot in `bcr-journal-backup-v1`. Records are normalized against the catalogue, duplicate and unknown IDs are discarded, first-discovery wave is retained, and storage exceptions are contained. Existing `bcr-meta-v7`, token, trophy, furnishing, permit, tutorial and trait keys are not rewritten by journal migrations. Region entries unlock on first visit; physical notes unlock when read; family entries unlock through the den and sibling interactions; people and wildlife entries unlock through proximity and regional observation.

## Dialogue contract

`createDialogueSystem()` selects from distinct Mama, Clover, Biscuit, visitor, rare-visitor and guard pools. It avoids an immediate repeated line for the same character/event while allowing a line to recur after other lines in its pool. Context selects hunt success/failure/rare-reward, stolen versus ordinary sibling meals, visitor alert versus rare encounter, and guard-role warnings. Sibling stagger, attacks, den returns, nuzzles and Mama cuddles now use the relevant character pools. The system does not infer unseen events; current game state and the event callback determine which pool is eligible.

## Biscuit food-theft contract

A sibling may consume a body when either:

1. `body.owner` matches that sibling; or
2. `body.claim` has expired (`claim <= 0`).

A live claim owned by another cub prevents theft. The body owner is not rewritten when stolen. The sibling's `eaten` counter increments for every meal. The V6 `stolen` counter specifically increments when the sibling takes a Bramble-owned body; taking another cub's expired-claim body remains possible without changing that legacy counter. Biscuit's jealousy rises while he is near Bramble's available meal, then falls after stealing it. His food opportunism remains distinct from Clover's guard-protection priority.

## Sibling behavior

### Clover

- Gives priority to guards threatening Bramble, including guards close to the player or winding up an attack against the player.
- Uses a lateral flank approach rather than directly following the target's current position.
- A successful strike applies a short pin window (`pinTime`, `pinBy`) that slows the human.
- Retains a shorter independent attack cooldown and longer strike stun.

### Biscuit

- Scores human targets using distance, remaining HP and panic; weak or frightened visitors are attractive targets.
- Leads panicked targets using their current movement heading and speed.
- Takes nearby unclaimed food opportunistically and tracks theft separately from eating.
- Retains his competitive/jealousy behavior instead of sharing Clover's protective priorities.

Both siblings have independent `attackCooldown`/legacy `cd`, `stun`, `retreat`, `recovery`, `target` and `targetKind` state. A stagger does not add sibling HP or a sibling-death system. Stun, retreat and recovery are separate phases.

## Guard profiles

All guard roles use the same configurable schema: `id`, `role`, `hp`, `speed`, `detectionRadius`, `attackRange`, `damage`, `cooldown`, `windup` and `specialBehavior`, with role-specific parameters where needed.

| Role | Behavior | Distinguishing action |
|---|---|---|
| Park Ranger | `track-and-pursue` | Pursues the last known bear position and marks Bramble on a successful strike, exposing stealth briefly |
| Camp Host | `territory-defender` | Returns to and defends its spawn post; a defensive shove emphasizes displacement over damage |
| Security Officer | `telegraphed-bruiser` | Slower, longer windup, heavy knockback and a stronger tumble |
| Animal Control Officer | `energy-disruptor` | Drains player energy or applies a stronger sibling stagger |
| Park Warden | `interceptor` | Predicts a moving bear's near-future position and uses a short, fast interception strike |

Attacks use a visible windup state. A hit is resolved only if the intended bear remains in range and line of sight when the windup completes. A hit on a sibling applies stun, retreat and recovery; it does not create sibling health.

## Human steering and group behavior

The visitor AI uses local steering rather than full pathfinding:

- Threat evaluation checks Bramble and both siblings.
- Escape direction is selected from a small set of candidate headings, scoring threat separation, human separation, obstacles, boundaries, nearby traffic and the park's road/lot paths.
- Nearby panicked visitors propagate a weaker panic response through a local spatial grid.
- Tree, parked-vehicle and moving-vehicle avoidance contribute to steering.
- In the parking/arrival area, frightened visitors can be attracted toward the marked road network.
- When Bramble is behind a visitor and a sibling lies along the visitor's escape direction, a small sibling-directed bias creates a herding opportunity.

The local human grid is rebuilt once per human update and queried in neighboring cells. This avoids a global pathfinding pass and bounds neighbor checks to nearby visitors.

## Traffic and attribution

The original `roadLoop` and `lotLoop` are preserved: eight moving road vehicles, three moving lot vehicles and the parked lot vehicles remain.

Moving vehicles use oriented-body contact plus a swept segment check to catch crossings between frames. Human hits preserve V7's one-impact kill semantics, are attributed to the vehicle (`Sedan` or `Pickup`), and have a short collision cooldown to prevent duplicate resolution across overlapping frames. Vehicle-created bodies have no active claim and retain vehicle ownership. Siblings receive a recoverable stagger when struck; Bramble retains the existing road-hit damage response.

Vehicle deaths are not direct Bramble kills. A vehicle death counts toward the litter quota only when a cub has a recent contribution within the six-second attribution window. It never increments Bramble's direct kill count. A cub finishing an encounter after a recent contribution by another cub can receive Pack Assist.

## Combat contribution records

`combat.js` keeps the compatibility `tags` map and adds a bounded `contributions` list containing actor, timestamp, damage and source (`bear`, `vehicle` or `roar`). Roar records Bramble participation even though it does not deal damage. The latest recent contribution from each cub is considered for Pack Assist. The contribution window is six seconds; old entries are pruned to a small bounded history.

A vehicle finishing blow remains a vehicle bumper kill. If a cub recently contributed, the litter quota may advance, but the vehicle is not renamed Bramble and no direct Bramble kill is recorded.

## Preserved environmental abilities

Prompt 2 keeps the existing implementations and adds integration coverage for:

- Cooler, crate and barrel projectiles.
- Stealth ambush while concealed in grass.
- Grass concealment and roar signaling.
- Environmental knockback.
- Scavenger Aura's smooth body attraction, automatic consumption, range and active-claim protection.
- Rare-visitor announcement behavior without a full-screen modal interrupt.

## Verification

Run:

```sh
npm ci
npm test
npm run build
npm run test:browser
```

The unit suite covers isolated decision and attribution behavior. The browser suite executes the actual standalone production HTML and checks the integrated theft/claim, Clover, Pack Assist, guard, fleeing/group-panic, traffic, projectile, stealth, aura, rare-visitor and hunt/return paths. V6's original 82 assertions continue to run as a regression reference.
