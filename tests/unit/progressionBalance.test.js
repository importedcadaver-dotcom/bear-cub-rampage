import test from 'node:test';
import assert from 'node:assert/strict';
import { DEN_ITEMS, XP_REWARDS, guardSpawnChance, initialSpawnCount, projectTenWaveProgression, quotaFor, xpRequired } from '../../src/systems/progression.js';

test('ten-wave projection follows the live quota and initial population formulas', () => {
  const rows = projectTenWaveProgression(10);
  assert.equal(rows.length,10);
  assert.deepEqual(rows.map(row=>row.quota),[8,10,13,15,18,20,23,25,28,30]);
  assert.deepEqual(rows.map(row=>row.initialSpawnCount),[9,12,14,16,17,17,17,17,17,17]);
  assert.deepEqual(rows.map(row=>row.openingPopulation),[9,17,19,21,22,22,22,22,22,22]);
  assert.equal(rows[0].guardChance,0);
  assert.ok(rows[9].guardChance<=.36);
  assert.equal(quotaFor(10),30);
  assert.equal(initialSpawnCount(1),9);
  assert.equal(initialSpawnCount(2),12);
  assert.equal(guardSpawnChance(2),.17);
});

test('conservative ten-wave model records skill points and permit-first unlock pacing', () => {
  const rows = projectTenWaveProgression(10);
  assert.deepEqual(rows.filter(row=>row.permitBought).map(row=>[row.wave,row.permitBought]),[
    [3,'cedar'],[6,'lookout'],[10,'visitor']
  ]);
  assert.equal(rows.at(-1).level,7);
  assert.equal(rows.at(-1).skillPoints,6);
  assert.equal(rows.at(-1).tokens,1);
  assert.equal(rows[0].activeRegion,'Honey Creek');
  assert.equal(rows[4].activeRegion,'Cedar Loop');
  assert.equal(rows[6].activeRegion,'Lookout');
});

test('XP thresholds and reward constants match the runtime systems', () => {
  assert.deepEqual([1,2,3,4].map(xpRequired),[85,130,175,220]);
  assert.deepEqual(XP_REWARDS,{ordinary:12,guard:24,rare:38,meal:7,region:12,packAssist:10,packAssistWithLungs:16,vehicleAssist:8});
  assert.equal(DEN_ITEMS.length,11);
});
