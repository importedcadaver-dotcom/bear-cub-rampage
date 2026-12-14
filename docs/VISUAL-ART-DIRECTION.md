# Visual art direction and rendering notes — Prompt 3

## Design system

The UI keeps the established spruce, warm-paper, amber, rust and natural-forest palette. `src/styles.css` now defines shared CSS tokens for the palette, type roles, spacing, HUD surfaces and shadows. The HUD uses three distinct reading zones: Bramble's condition, the current hunt objective, and score/sibling standings. Bramble's defeats and meals are no longer repeated in the sibling-only standings list.

The main menu, skill tree, den and map share a warm field-guide panel treatment, with consistent paper surfaces, double-line borders, Georgia display typography and compact uppercase labels. All interactive controls have visible keyboard focus.

## Bears and people

The bear renderer keeps the same directional brown-bear anatomy and hitboxes, but Bramble, Clover and Biscuit now have distinct face widths, cheek shapes, ear silhouettes, muzzle proportions and small individual markings. Bramble retains the balanced base cub face; Clover has a rounder, slightly broader-eyed expression; Biscuit has a subtly drooped ear and heavier cheeks. Idle motion adds small head bobs, Clover's occasional sniff, and Biscuit's brief grooming paw. Sibling takedowns trigger a short excited hop. Mama remains an adult bear with her shorter, broader muzzle. All changes are procedural Canvas drawing; no external artwork or collision changes.

Human silhouettes now distinguish the five guard profiles by coat shape, headwear, equipment and high-contrast uniform details. Existing visitor roles keep their equipment cues (camera, backpack, fishing rod, binoculars, etc.). These are visual-only changes; hitboxes and AI profiles are unchanged.

## Park environment

The generated park retains the same object counts and collision model. Trees now use stable pine, broadleaf, birch and snag silhouettes. Existing ground patches receive subtle texture strokes, while regional grass clusters use reeds, ferns, flowers, moss, gravel and landscaped shrubs. The fixed regional landmarks reinforce the identities of Pine Ridge, Honey Creek, Cedar Loop, Lookout, Salmon Bend and Sunflower Meadow.

The visitor map now draws both `ROAD_LOOP` and `LOT_LOOP` as separate route styles. The parking bays remain visible underneath the lot loop, and a legend distinguishes trails, main road, parking circulation and Bramble's marker.

## Skill tree and den

SVG medallions remain the core visual language. Nodes expose owned, ready and locked states through distinct fills, rims, labels and accessible attributes. The tree has curved branch connections, roving keyboard focus, arrow-key navigation, Enter/Space activation, pointer-centred zoom and background panning. Den upgrades reuse the same medallion component and state language.

## Notifications and feed

The toast system keeps one primary notification and one smaller secondary queue preview. Priority ordering, duplicate suppression and a bounded queue prevent spam and reduce the chance that an important notice is displaced. The secondary toast is now visible in CSS rather than being hidden.

The kill feed no longer clears and rebuilds its children on every HUD update. Rows are created, ordered and removed only when feed events change; existing rows receive lightweight opacity updates while they expire.

## Game feel

Successful hits and damage add brief, directional hit-stop and screen feedback, with hit-stop disabled under reduced-motion settings. Swipe poses extend the front paw and show a short directional arc. Sprinting adds restrained trailing dust at a controlled interval; it is disabled when reduced motion is active.

## Verification

`npm run test:browser` checks: secondary-toast visibility, CSS tokens, skill-node states and keyboard focus movement, all 11 den medallions, the visible parking-loop map pixel, varied tree/vegetation types, stable kill-feed DOM nodes across repeated HUD updates, and Canvas rendering for sleep, sprint, swipe, roar and a guard silhouette. The 54-unit-test suite and V6 82-assertion regression harness and the full Prompt 2 gameplay browser checks remain in the same run.
