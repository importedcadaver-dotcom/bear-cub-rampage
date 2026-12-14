import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/core/state.js';
import { REGION_NAMES, ZONES, ROLES, ROAD_LOOP, LOT_LOOP, LORE_SPECS } from '../../src/world/parkData.js';
import { DEN_ITEMS, createSkillBranches, createTasks } from '../../src/systems/progression.js';

test('park geography preserves all nine V7 regions and their map data', () => {
  assert.equal(REGION_NAMES.length, 9);
  assert.equal(ZONES.length, 9);
  assert.deepEqual(ZONES.map((zone) => zone.n), [
    'PINE RIDGE TRAILHEAD', 'HONEY CREEK CAMPGROUND', 'CEDAR LOOP CAMPGROUND',
    'LOOKOUT PICNIC AREA', 'MAMA’S GROVE', 'ARRIVAL PARKING LOT',
    'VISITOR CENTER', 'SALMON BEND', 'SUNFLOWER MEADOW'
  ]);
  assert.equal(ROAD_LOOP.length, 4);
  assert.equal(LOT_LOOP.length, 6);
});

test('fourteen inspectable field-note props map to stable unique journal IDs and valid regions', () => {
  assert.equal(LORE_SPECS.length,14);
  assert.equal(new Set(LORE_SPECS.map(spec=>spec[5])).size,14);
  assert.ok(LORE_SPECS.every(spec=>Number.isInteger(spec[4])&&spec[4]>=0&&spec[4]<9));
});

test('visitor roster preserves the complete V7 role set and five guard archetypes', () => {
  assert.equal(ROLES.length, 22);
  assert.equal(new Set(ROLES.map((role) => role.n)).size, 22);
  assert.deepEqual(ROLES.filter((role) => role.enemy).map((role) => role.n), [
    'Park Ranger', 'Camp Host', 'Security officer', 'Animal control officer', 'Park warden'
  ]);
});

test('V7 progression contains nine skills, four tasks and eleven den purchases', () => {
  const state = createGameState();
  state.p = { damage: 1, armor: 0, range: 75, roarRange: 220, roarMax: 7, heal: 10, biteFood: 24 };
  state.visitedZones = new Set();
  state.eaten = 0;
  const branches = createSkillBranches(state);
  const tasks = createTasks(state);
  assert.equal(branches.length, 3);
  assert.equal(branches.reduce((count, branch) => count + branch.skills.length, 0), 9);
  assert.equal(tasks.length, 4);
  assert.equal(DEN_ITEMS.length, 11);
  assert.equal(new Set(DEN_ITEMS.map((item) => item.id)).size, 11);
});

test('skill effects mutate the shared GameState supplied to the progression module', () => {
  const state = createGameState();
  state.p = { damage: 1, armor: 0, range: 75, roarRange: 220, roarMax: 7, heal: 10, biteFood: 24 };
  const branches = createSkillBranches(state);
  branches[0].skills[0].apply();
  branches[0].skills[1].apply();
  branches[0].skills[2].apply();
  assert.deepEqual({ damage: state.p.damage, armor: state.p.armor, range: state.p.range }, { damage: 2, armor: .15, range: 95 });
});

test('quest progress callbacks read live state rather than copied snapshots', () => {
  const state = createGameState();
  state.visitedZones = new Set();
  state.eaten = 0;
  state.p = { enemyWins: 0 };
  const tasks = createTasks(state);
  assert.equal(tasks[0].value(), 0);
  state.visitedZones.add(1);
  assert.equal(tasks[0].value(), 1);
  state.eaten = 12;
  assert.equal(tasks[1].value(), 12);
  state.p.enemyWins = 5;
  assert.equal(tasks[2].value(), 5);
});
