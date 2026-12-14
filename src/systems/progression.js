/** Progression data factories. Callbacks read the live authoritative state. */
export const XP_REWARDS = Object.freeze({ ordinary: 12, guard: 24, rare: 38, meal: 7, region: 12, packAssist: 10, packAssistWithLungs: 16, vehicleAssist: 8 });
export const quotaFor = wave => Math.min(32, 8 + Math.floor((Math.max(1, wave) - 1) * 2.5));
export const initialSpawnCount = wave => Math.max(1, wave) <= 1 ? 9 : Math.min(17, 8 + Math.max(1, wave) * 2);
export const guardSpawnChance = wave => Math.max(0, Math.min(.36, .10 + Math.max(1, wave) * .035));
export const xpRequired = level => 85 + (Math.max(1, level) - 1) * 45;
export const DEN_ITEMS = [
  { id: 'bed', n: 'Fern bed', cost: 3, desc: 'Restore 20 extra HP after completing a hunt', icon: 'bed' },
  { id: 'honey', n: 'Honey shelf', cost: 5, desc: 'Start every new run with 100% fullness', icon: 'meal' },
  { id: 'stones', n: 'Lucky stones', cost: 6, desc: 'Start each new run with 1 skill point', icon: 'star' },
  { id: 'quilt', n: 'Quilt', cost: 8, desc: '+20 maximum and starting HP each run', icon: 'hide' },
  { id: 'stout', n: 'Stout trait', cost: 4, desc: 'Unlock Stout: +20 maximum HP next run', icon: 'hide' },
  { id: 'swift', n: 'Swift trait', cost: 4, desc: 'Unlock Swift: +10% movement speed next run', icon: 'stride' },
  { id: 'forager', n: 'Forager trait', cost: 4, desc: 'Unlock Forager: +6 healing per meal next run', icon: 'meal' },
  { id: 'cedar', n: 'Cedar Loop', cost: 5, desc: 'Unlock region', icon: 'tree' },
  { id: 'lookout', n: 'Lookout', cost: 6, desc: 'Unlock region', icon: 'tree' },
  { id: 'visitor', n: 'Visitor Center', cost: 8, desc: 'Unlock region', icon: 'tree' },
  { id: 'salmon', n: 'Salmon Bend', cost: 8, desc: 'Unlock region', icon: 'meal' }
];

export function createSkillBranches(state) {
  return [
    {
      n: 'CLAW',
      skills: [
        { id: 'claws', n: 'Rake', d: '+1 swipe damage', apply: () => state.p.damage++ },
        { id: 'hide', n: 'Thick fur', d: '15% armor', apply: () => state.p.armor += .15 },
        { id: 'reach', n: 'Long reach', d: '+20 swipe range', apply: () => state.p.range += 20 }
      ]
    },
    {
      n: 'PACK',
      skills: [
        { id: 'stride', n: 'Cutoff', d: 'Siblings move 12% faster while pursuing', apply: () => {} },
        { id: 'lungs', n: 'Tag team', d: 'Pack assists award extra XP and energy', apply: () => {} },
        { id: 'roar', n: 'Rally', d: '+100 roar range, faster cooldown', apply: () => { state.p.roarRange += 100; state.p.roarMax *= .8 } }
      ]
    },
    {
      n: 'SCAVENGE',
      skills: [
        { id: 'meal', n: 'Good appetite', d: '+5 meal healing', apply: () => state.p.heal += 5 },
        { id: 'aura', n: 'Scavenger aura', d: 'Auto-eat available meals within 115 units; respects sibling claims', apply: () => {} },
        { id: 'feast', n: 'Feast', d: 'Aura expands to 170 units; +8 fullness per meal', apply: () => state.p.biteFood += 8 }
      ]
    }
  ];
}

export function createTasks(state) {
  return [
    { id: 'explore', n: 'Know Mama’s land', goal: 4, value: () => [...state.visitedZones].filter((i) => i !== 4).length, reward: 2 },
    { id: 'meals', n: 'A growing appetite', goal: 12, value: () => state.eaten, reward: 2 },
    { id: 'guards', n: 'Brave little paws', goal: 5, value: () => state.p.enemyWins, reward: 3 },
    { id: 'lot', n: 'Find the noisy metal things', goal: 1, value: () => state.visitedZones.has(5) ? 1 : 0, reward: 1 }
  ];
}
