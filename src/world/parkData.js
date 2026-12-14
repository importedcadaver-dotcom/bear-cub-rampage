/** Static park geography and visitor roster shared by the game systems. */
export const WORLD_WIDTH = 6400;
export const WORLD_HEIGHT = 4000;

export const REGION_ORDER = [1, 0, 2, 3, 5, 6, 7, 8];
export const REGION_NAMES = [
  'Pine Ridge',
  'Honey Creek',
  'Cedar Loop',
  'Lookout',
  'Mama’s Grove',
  'Arrival Parking Lot',
  'Visitor Center',
  'Salmon Bend',
  'Sunflower Meadow'
];

export const ZONES = [
  { n: 'PINE RIDGE TRAILHEAD', x: 850, y: 600, r: 330 },
  { n: 'HONEY CREEK CAMPGROUND', x: 2100, y: 1400, r: 430 },
  { n: 'CEDAR LOOP CAMPGROUND', x: 3350, y: 660, r: 350 },
  { n: 'LOOKOUT PICNIC AREA', x: 3300, y: 2180, r: 330 },
  { n: 'MAMA’S GROVE', x: 720, y: 2200, r: 310 },
  { n: 'ARRIVAL PARKING LOT', x: 4620, y: 1450, r: 540 },
  { n: 'VISITOR CENTER', x: 5600, y: 740, r: 420 },
  { n: 'SALMON BEND', x: 5250, y: 3100, r: 500 },
  { n: 'SUNFLOWER MEADOW', x: 2930, y: 3400, r: 460 }
];

export const ZONE_LORE = [
  'Founded 1938. Campground added much later.',
  'Mama remembers when only salmon came here.',
  'Old camps. Mama remembers every tent.',
  'Researchers mapped everything except Mama’s claim.',
  'Mama: Our grove predates every park sign.',
  'Mama: Big metal things. Watch your paws!',
  'Their signs call our home a visitor attraction.',
  'Mama: Salmon used to fill this bend.',
  'Mama: Your grandmama loved these flowers.'
];

export const LORE_SPECS = [
  ['mapboard', '1938 boundary. Campground added later.', -100, 65, 0, 'note-mapboard'],
  ['flyer', 'Missing campers. Older bear trails ignored.', 105, 85, 1, 'note-missing-flyer'],
  ['trap', 'Rusted trap. Mama remembers its click.', -110, 70, 2, 'note-rusted-trap'],
  ['journal', 'Journal: bears used this ridge first.', 105, 85, 3, 'note-ridge-journal'],
  ['teddy', 'A forgotten toy. Mama had no toys.', 110, 90, 1, 'note-forgotten-toy'],
  ['camp-register', 'A campground register full of old arrivals.', -125, 110, 2, 'note-camp-register'],
  ['ranger-badge', 'A ranger badge marked with old bear sightings.', 125, 95, 3, 'note-ranger-badge'],
  ['lot-manifest', 'A parking manifest. Too many cars.', -125, 100, 5, 'note-lot-manifest'],
  ['visitor-map', 'A visitor map with an erased older trail.', 115, 115, 6, 'note-visitor-map'],
  ['river-log', 'A river log records the salmon runs.', -145, 120, 7, 'note-river-log'],
  ['flower-press', 'Pressed flowers from the old meadow.', 125, 105, 8, 'note-flower-press'],
  ['creek-photo', 'A photograph of the creek before expansion.', -140, 120, 1, 'note-creek-photo'],
  ['cedar-receipt', 'A receipt for the later campground extension.', 140, 130, 2, 'note-cedar-receipt'],
  ['grove-sign', 'A boundary sign at the edge of Mama’s grove.', -125, 120, 4, 'note-grove-sign']
];

// Preserve the exact V7 roster order; later roles are appended to the original
// six-role list in the original source, so they remain in that order here.
export const ROLES = [
  { n: 'Camper', color: '#b46b48', hp: 1, speed: 100 },
  { n: 'Hiker', color: '#c79c55', hp: 1, speed: 133 },
  { n: 'Photographer', color: '#6c8290', hp: 1, speed: 90 },
  { n: 'Angler', color: '#7e997b', hp: 2, speed: 87 },
  { n: 'Park Ranger', color: '#58705c', hp: 2, speed: 110, guard: true, enemy: 'ranger', minWave: 2 },
  { n: 'Camp Host', color: '#9d654e', hp: 3, speed: 80, guard: true, enemy: 'host', minWave: 2 },
  { n: 'Trail guide', color: '#956448', hp: 2, speed: 125 },
  { n: 'Field biologist', color: '#5e817e', hp: 2, speed: 102 },
  { n: 'Park superintendent', color: '#b9833f', hp: 3, speed: 105, guard: true, rare: true },
  { n: 'Expedition leader', color: '#b5654c', hp: 3, speed: 145, rare: true },
  { n: 'Retired ranger', color: '#938265', hp: 5, speed: 62, rare: true },
  { n: 'Documentary filmmaker', color: '#657b87', hp: 2, speed: 156, rare: true },
  { n: 'Day visitor', color: '#c49a6b', hp: 1, speed: 86 },
  { n: 'Picnicker', color: '#a17e9b', hp: 1, speed: 78 },
  { n: 'Bus tourist', color: '#bc8f50', hp: 1, speed: 92 },
  { n: 'Souvenir shopper', color: '#d4a475', hp: 1, speed: 95 },
  { n: 'Jogger', color: '#a96853', hp: 1, speed: 154 },
  { n: 'Birdwatcher', color: '#7d8e6a', hp: 1, speed: 83 },
  { n: 'Groundskeeper', color: '#8e8263', hp: 2, speed: 104 },
  { n: 'Security officer', color: '#45635e', hp: 4, speed: 92, guard: true, enemy: 'heavy', minWave: 2 },
  { n: 'Animal control officer', color: '#927547', hp: 3, speed: 112, guard: true, enemy: 'control', minWave: 3 },
  { n: 'Park warden', color: '#55715d', hp: 2, speed: 154, guard: true, enemy: 'warden', minWave: 2 }
];


/** Guard archetypes share a schema but use distinct combat and pursuit logic. */
export const GUARD_PROFILES = Object.freeze({
  ranger: Object.freeze({
    id: 'ranger', role: 'Park Ranger', hp: 2, speed: 110, detectionRadius: 360,
    attackRange: 46, damage: 8, cooldown: 1.3, windup: 0.38,
    specialBehavior: 'track-and-pursue', knockback: 28, trackDuration: 2.2, markDuration: 3.2, impactTumble: 0.16
  }),
  host: Object.freeze({
    id: 'host', role: 'Camp Host', hp: 3, speed: 80, detectionRadius: 300,
    attackRange: 54, damage: 6, cooldown: 1.65, windup: 0.56,
    specialBehavior: 'territory-defender', knockback: 42, guardLeash: 250, impactTumble: 0.24
  }),
  heavy: Object.freeze({
    id: 'heavy', role: 'Security Officer', hp: 4, speed: 92, detectionRadius: 380,
    attackRange: 58, damage: 16, cooldown: 2.15, windup: 0.78,
    specialBehavior: 'telegraphed-bruiser', knockback: 58, impactTumble: 0.62
  }),
  control: Object.freeze({
    id: 'control', role: 'Animal Control Officer', hp: 3, speed: 112, detectionRadius: 360,
    attackRange: 50, damage: 8, cooldown: 1.55, windup: 0.62,
    specialBehavior: 'energy-disruptor', knockback: 36, energyDrain: 18,
    siblingStun: 1.0, siblingRetreat: 2.2, impactTumble: 0.34
  }),
  warden: Object.freeze({
    id: 'warden', role: 'Park Warden', hp: 2, speed: 154, detectionRadius: 420,
    attackRange: 45, damage: 10, cooldown: 0.95, windup: 0.28,
    specialBehavior: 'interceptor', knockback: 30, interceptLead: 0.38, impactTumble: 0.12
  })
});

export const RARE_SPEECH = {
  'Park superintendent': 'Clear the campground!',
  'Expedition leader': 'The map never mentioned bears!',
  'Retired ranger': 'The bears were here first.',
  'Documentary filmmaker': 'Keep rolling! Wait, RUN!'
};

export const ROAD_LOOP = [
  { x: 3880, y: 1380 },
  { x: 6130, y: 1380 },
  { x: 6130, y: 1900 },
  { x: 3880, y: 1900 }
];

export const LOT_LOOP = [
  { x: 4160, y: 1380 },
  { x: 4160, y: 1640 },
  { x: 5100, y: 1640 },
  { x: 5100, y: 1900 },
  { x: 3880, y: 1900 },
  { x: 3880, y: 1380 }
];

export const CAR_COLORS = ['#b35d40', '#d9c399', '#587b75', '#8a8173', '#c49a55'];
