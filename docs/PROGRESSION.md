# Prompt 4: progression and onboarding

- First-hunt guidance follows movement, arrival, swipe, eating, roar, sneak, skill points and context interaction. The quota always overrides optional coaching. First return completes the tutorial; players can hide it or reenable it from the menu.
- No combat, XP curve, enemy spawn, world geometry or economy redesign. First XP threshold: 85; ordinary defeat 12 XP, meal 7 XP, new region 12 XP. The first hunt requires 8 litter defeats; personal kills and meals both contribute to litter ranking. First place earns 3 tokens; other places earn 2. Fern bed costs 3. A replay can unlock the first region permit after two or more completed hunts, or sooner with optional task/rare rewards. Four tasks are retained, claimed once per run.
- V7 meta remains canonical; valid previous snapshots are backed up to bcr-meta-v7-backup-v1. No destructive migrations. bcr-tutorial-v1 and bcr-trait-v1 are independent preference keys. Browser localStorage is origin-specific; local file saves are not automatically shared with Pages.
- All cub and Mama head geometry changes are rendering only. Mama retains her adult scale and body proportions; Prompt 5 gives her a broader face and shorter, rounder muzzle. No movement/hitbox changes. Corrected the local-coordinate swipe arc to avoid double rotation.
- Prompt 10 adds an independent field-journal save key; existing meta-save keys and their migration path remain unchanged.
- XP, quota, initial-spawn and guard-chance formulas are exported from `systems/progression.js` and used by both the runtime and the ten-wave projection to prevent audit drift.

## Ten-wave projection

Conservative model: Bramble receives roughly one third of litter defeats, eats twice per wave, earns no rare-visitor or optional-task rewards, finishes in second place for the base 2-token return reward, and spends tokens on region permits before furnishings. Expected guard counts are rounded spawn probabilities, not guaranteed actual spawns. Opening population includes the five parking-lot visitors added after wave one.

| Wave | Quota | Opening people | Expected guards | Active region | Estimated Bramble XP | Level | Skill points | Tokens after permit | Permit bought |
|---:|---:|---:|---:|---|---:|---:|---:|---:|---|
| 1 | 8 | 9 | 0 | Honey Creek | 62 | 1 | 0 | 2 | — |
| 2 | 10 | 17 | 3 | Honey Creek | 74 | 2 | 1 | 4 | — |
| 3 | 13 | 19 | 4 | Pine Ridge | 98 | 3 | 2 | 1 | Cedar Loop |
| 4 | 15 | 21 | 5 | Pine Ridge | 86 | 3 | 2 | 3 | — |
| 5 | 18 | 22 | 6 | Cedar Loop | 122 | 4 | 3 | 5 | — |
| 6 | 20 | 22 | 7 | Cedar Loop | 122 | 4 | 3 | 1 | Lookout |
| 7 | 23 | 22 | 8 | Lookout | 158 | 5 | 4 | 3 | — |
| 8 | 25 | 22 | 8 | Lookout | 158 | 6 | 5 | 5 | — |
| 9 | 28 | 22 | 8 | Arrival Parking Lot | 194 | 6 | 5 | 7 | — |
| 10 | 30 | 22 | 8 | Arrival Parking Lot | 182 | 7 | 6 | 1 | Visitor Center |

This is one explicit route, not a promise: spending on the Fern bed, traits or optional purchases delays permits; first-place and rare rewards accelerate them. The scripted browser test also completes ten consecutive quota/den/next-wave transitions by direct Bramble attacks. A separate controlled recovery check applies one 8-damage hit and one meal per simulated wave and confirms no death. It does **not** simulate full enemy pursuit, multiple guard archetypes, traffic, or human player movement; broad survival balance still requires varied manual playtesting.

- Automated coverage after Prompt 10: 86 unit tests pass (the previous 69 plus 13 journal/dialogue/progression tests and four expanded audio tests). The preserved V6 reference remains 82/82. Production browser checks include the journal UI/hotkey and ten-wave scripted return loop.
