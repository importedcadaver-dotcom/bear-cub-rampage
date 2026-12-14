import { projectTenWaveProgression } from '../src/systems/progression.js';

const rows = projectTenWaveProgression(10);
console.log('Bear Cub Rampage — conservative 10-wave projection');
console.log('Assumptions: Bramble earns ~1/3 of litter defeats, eats twice per wave, no rare/optional rewards, spends tokens on region permits first.');
console.table(rows.map(row => ({
  wave: row.wave,
  quota: row.quota,
  openingPeople: row.openingPopulation,
  expectedGuards: row.expectedGuards,
  region: row.activeRegion,
  playerXP: row.playerXP,
  level: row.level,
  skillPoints: row.skillPoints,
  tokens: row.tokens,
  permit: row.permitBought || '—'
})));
console.log('Survival note: this economy/spawn projection does not simulate movement, guard hits, traffic collisions, or player death. Those remain live-playtest questions.');
