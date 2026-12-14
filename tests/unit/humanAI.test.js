import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHumanGrid,
  chooseEscapeDirection,
  evaluateThreats,
  getGuardProfile,
  updateHumans
} from '../../src/systems/humanAI.js';
import { GUARD_PROFILES } from '../../src/world/parkData.js';

const noTrees = () => [];
const baseDeps = {
  detected: (human, bear, radius) => Math.hypot(human.x - bear.x, human.y - bear.y) < radius,
  hasLOS: () => true,
  nearbyTrees: noTrees,
  keepOut: () => {},
  speech: () => {},
  damage: () => {},
  staggerSibling: () => {},
  float: () => {},
  burst: () => {},
  rand: (a, b) => (a + b) / 2,
  pick: (items) => items[0],
  worldWidth: 6400,
  worldHeight: 4000,
  roadLoop: [],
  lotLoop: []
};

function stateWith(player, siblings = [], humans = [], cars = []) {
  return { p: player, siblings, humans, cars, trees: [], time: 1, wave: 1 };
}

test('five guard archetypes have different configured behavior profiles', () => {
  const profiles = Object.values(GUARD_PROFILES);
  assert.equal(profiles.length, 5);
  assert.equal(new Set(profiles.map((profile) => profile.specialBehavior)).size, 5);
  for (const profile of profiles) {
    assert.ok(profile.hp > 0 && profile.speed > 0);
    assert.ok(profile.detectionRadius > 0 && profile.attackRange > 0);
    assert.ok(profile.damage > 0 && profile.cooldown > 0 && profile.windup > 0);
  }
  assert.equal(getGuardProfile({ guard: true, enemy: 'heavy' }).specialBehavior, 'telegraphed-bruiser');
  assert.equal(getGuardProfile({ guard: true, enemy: 'host' }).specialBehavior, 'territory-defender');
  assert.equal(getGuardProfile({ guard: false, enemy: 'heavy' }), null);
});

test('threat evaluation considers Bramble and both siblings', () => {
  const player = { x: 0, y: 0, angle: 0 };
  const clover = { name: 'Clover', x: 90, y: 0 };
  const biscuit = { name: 'Biscuit', x: 0, y: 90 };
  const human = { x: 45, y: 45, guard: false };
  const state = stateWith(player, [clover, biscuit], [human]);
  const threats = evaluateThreats(human, state, baseDeps);
  assert.equal(threats.length, 3);
  assert.ok(threats.every((threat) => threat.distance > 0));
});

test('visitors flee away from detected bears using a selected escape route', () => {
  const player = { x: 0, y: 0, angle: 0 };
  const human = { x: 100, y: 0, hp: 1, speed: 100, angle: 0, panic: 0, turn: 1, guard: false, dead: false, stun: 0 };
  const state = stateWith(player, [], [human]);
  updateHumans(state, 0.1, baseDeps);
  assert.ok(human.panic > 0);
  assert.ok(human.x > 100, `expected visitor to flee right, got x=${human.x}`);
});

test('nearby visitors share panic and separate rather than stacking together', () => {
  const player = { x: 2000, y: 2000, angle: 0 };
  const frightened = { x: 100, y: 100, hp: 1, speed: 100, angle: 0, panic: 2.5, turn: 1, guard: false, dead: false, stun: 0 };
  const bystander = { x: 130, y: 100, hp: 1, speed: 100, angle: 0, panic: 0, turn: 1, guard: false, dead: false, stun: 0 };
  const state = stateWith(player, [], [frightened, bystander]);
  const grid = buildHumanGrid(state.humans);
  assert.ok(grid.cells.size > 0);
  updateHumans(state, 0.05, { ...baseDeps, detected: () => false });
  assert.ok(bystander.panic > 0);
  assert.ok(bystander.x > 130, `expected group panic escape away from the frightened visitor, got x=${bystander.x}`);
});

test('escape-route selection returns a finite direction around obstacles', () => {
  const player = { x: 0, y: 0, angle: 0 };
  const human = { x: 100, y: 0, angle: 0, panic: 1, lastThreat: Math.PI };
  const tree = { x: 180, y: 0, r: 55 };
  const state = stateWith(player, [], [human]);
  state.trees = [tree];
  const angle = chooseEscapeDirection(human, [{ bear: player, distance: 100 }], state, {
    ...baseDeps,
    nearbyTrees: () => [tree]
  }, []);
  assert.ok(Number.isFinite(angle));
  assert.ok(Math.abs(angle) > 0.1, 'the selected route should bend around the tree');
});

test('guard windups telegraph before applying role-specific damage', () => {
  const player = { x: 0, y: 0, angle: 0, hp: 100, energy: 100 };
  const guard = {
    x: 40, y: 0, homeX: 40, homeY: 0, angle: Math.PI, hp: 4,
    speed: 92, attack: 0, windupTimer: 0, windupTarget: null,
    guard: true, enemy: 'heavy', panic: 0, stun: 0, turn: 1,
    step: 0, dead: false
  };
  const state = stateWith(player, [], [guard]);
  const damages = [];
  const deps = { ...baseDeps, damage: (amount) => damages.push(amount) };
  updateHumans(state, 0.05, deps);
  assert.ok(guard.windupTimer > 0);
  assert.equal(damages.length, 0);
  updateHumans(state, 0.8, deps);
  assert.deepEqual(damages, [17]);
});

test('Camp Host stays tethered to its post instead of pursuing across the park', () => {
  const player = { x: 900, y: 0, angle: 0 };
  const host = {
    x: 0, y: 0, homeX: 0, homeY: 0, angle: 0, hp: 3, speed: 80,
    attack: 2, windupTimer: 0, guard: true, enemy: 'host', panic: 0,
    stun: 0, turn: 1, step: 0, dead: false
  };
  const state = stateWith(player, [], [host]);
  updateHumans(state, 0.1, baseDeps);
  assert.ok(host.x < 20, `host should hold its post, x=${host.x}`);
});

test('Park Ranger pursues a recent last-known bear position without attacking through lost sight', () => {
  const player = { x: 900, y: 0, angle: 0 };
  const ranger = {
    x: 0, y: 0, homeX: 0, homeY: 0, angle: 0, hp: 2, speed: 110,
    attack: 2, windupTimer: 0, guard: true, enemy: 'ranger', panic: 0,
    stun: 0, turn: 1, step: 0, dead: false,
    lastKnownBear: { x: 200, y: 0, at: 1, name: 'Bramble' }
  };
  const state = stateWith(player, [], [ranger]);
  state.time = 2;
  updateHumans(state, 0.1, { ...baseDeps, detected: () => false });
  assert.ok(ranger.x > 0);
  assert.equal(ranger.windupTimer, 0);
});

test('Animal Control Officer drains player energy after its distinct windup attack', () => {
  const player = { x: 0, y: 0, angle: 0, energy: 100 };
  const officer = {
    x: 40, y: 0, homeX: 40, homeY: 0, angle: Math.PI, hp: 3,
    speed: 112, attack: 0, windupTimer: 0, windupTarget: null,
    guard: true, enemy: 'control', panic: 0, stun: 0, turn: 1,
    step: 0, dead: false
  };
  const state = stateWith(player, [], [officer]);
  const damages = [];
  const deps = { ...baseDeps, damage: (amount) => damages.push(amount) };
  updateHumans(state, 0.05, deps);
  assert.ok(officer.windupTimer > 0);
  updateHumans(state, 0.7, deps);
  assert.equal(player.energy, 82);
  assert.deepEqual(damages, [9]);
});

test('Park Warden intercepts a moving bear rather than aiming at its current position', () => {
  const player = { x: 100, y: 100, angle: 0, speed: 100 };
  const warden = {
    x: 110, y: 70, homeX: 110, homeY: 70, angle: 0, hp: 2,
    speed: 154, attack: 0, windupTimer: 0, windupTarget: null,
    guard: true, enemy: 'warden', panic: 0, stun: 0, turn: 1,
    step: 0, dead: false
  };
  const state = stateWith(player, [], [warden]);
  updateHumans(state, 0.01, baseDeps);
  assert.equal(warden.windupTarget, player);
  assert.ok(Math.abs(warden.windupFacing - Math.atan2(30, 28)) < 0.08);
});

test('Clover pin keeps a visitor slowed after the initial stun wears off', () => {
  const player = { x: 2000, y: 2000, angle: 0 };
  const human = {
    x: 100, y: 100, hp: 1, speed: 100, angle: 0, panic: 1,
    lastThreat: Math.PI, turn: 1, guard: false, dead: false, stun: 0,
    pinTime: 0.5, pinBy: 'Clover'
  };
  const state = stateWith(player, [], [human]);
  const startX = human.x;
  updateHumans(state, 0.1, { ...baseDeps, detected: () => false });
  assert.ok(human.x - startX < 2, `pinned visitor moved too far: ${human.x - startX}`);
});

test('Bramble can pressure a fleeing visitor into a sibling interception lane', () => {
  const player = { x: 0, y: 100, angle: 0 };
  const biscuit = { name: 'Biscuit', x: 210, y: 100 };
  const human = { x: 100, y: 100, angle: 0, panic: 2, lastThreat: Math.PI };
  const state = stateWith(player, [biscuit], [human]);
  const angle = chooseEscapeDirection(human, [{ bear: player, distance: 100 }], state, baseDeps, []);
  const projectedX = human.x + Math.cos(angle) * 80;
  assert.ok(projectedX > 160, `expected the escape route to enter Biscuit's interception lane, projected x=${projectedX}`);
});

test('Park Ranger strike breaks stealth and marks Bramble for follow-up detection', () => {
  const player = { x: 100, y: 0, angle: 0, speed: 0, sneak: true, energy: 100 };
  const ranger = {
    x: 140, y: 0, homeX: 140, homeY: 0, angle: Math.PI, hp: 2,
    speed: 110, attack: 0, windupTimer: 0, windupTarget: null,
    guard: true, enemy: 'ranger', panic: 0, stun: 0, turn: 1,
    step: 0, dead: false
  };
  const state = stateWith(player, [], [ranger]);
  state.time = 1;
  updateHumans(state, 0.05, baseDeps);
  updateHumans(state, 0.4, baseDeps);
  assert.equal(player.sneak, false);
  assert.ok(player.markedUntil > state.time);
  assert.ok(player.x < 100);
});

test('Camp Host uses a defensive shove with low damage and moderate displacement', () => {
  const player = { x: 100, y: 0, angle: 0, energy: 100 };
  const host = {
    x: 140, y: 0, homeX: 140, homeY: 0, angle: Math.PI, hp: 3,
    speed: 80, attack: 0, windupTimer: 0, windupTarget: null,
    guard: true, enemy: 'host', panic: 0, stun: 0, turn: 1,
    step: 0, dead: false
  };
  const state = stateWith(player, [], [host]);
  const damages = [];
  const deps = { ...baseDeps, damage: (amount) => damages.push(amount) };
  updateHumans(state, 0.05, deps);
  updateHumans(state, 0.6, deps);
  assert.deepEqual(damages, [7]);
  assert.ok(player.x < 65);
  assert.ok(player.tumble >= 0.24);
});

test('Security Officer strike has a long telegraph, heavy knockback and strong tumble', () => {
  const player = { x: 100, y: 0, angle: 0, energy: 100 };
  const heavy = {
    x: 140, y: 0, homeX: 140, homeY: 0, angle: Math.PI, hp: 4,
    speed: 92, attack: 0, windupTimer: 0, windupTarget: null,
    guard: true, enemy: 'heavy', panic: 0, stun: 0, turn: 1,
    step: 0, dead: false
  };
  const state = stateWith(player, [], [heavy]);
  const damages = [];
  const deps = { ...baseDeps, damage: (amount) => damages.push(amount) };
  updateHumans(state, 0.05, deps);
  assert.ok(heavy.windupTimer > 0.7);
  updateHumans(state, 0.8, deps);
  assert.deepEqual(damages, [17]);
  assert.ok(player.x < 50);
  assert.ok(player.tumble >= 0.62);
});

test('frightened visitors in the parking area bias toward the existing lot road loop', async () => {
  const { LOT_LOOP } = await import('../../src/world/parkData.js');
  const player = { x: 4200, y: 1500 };
  const human = { x: 4200, y: 1600, angle: 0, panic: 2, lastThreat: -Math.PI / 2 };
  const state = stateWith(player, [], [human]);
  const threat = [{ bear: player, distance: 100 }];
  const withoutRoad = chooseEscapeDirection(human, threat, state, baseDeps, []);
  const withRoad = chooseEscapeDirection(human, threat, state, { ...baseDeps, lotLoop: LOT_LOOP }, []);
  assert.ok(withRoad > withoutRoad + 0.05, `expected road attraction to bend the route, got ${withoutRoad} vs ${withRoad}`);
});
