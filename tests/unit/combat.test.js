import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actorNameFor,
  applyHumanHit,
  getRecentCubContributors,
  resolveHumanDefeat
} from '../../src/systems/combat.js';

function makeState() {
  return {
    time: 1,
    wave: 1,
    waveKills: 0,
    kills: 0,
    combo: 0,
    comboTime: 0,
    rareWins: 0,
    meta: { trophies: 0 },
    props: [],
    bodies: [],
    p: { talents: {}, energy: 80, enemyWins: 0 },
    siblings: []
  };
}

function effects() {
  return {
    feed: [], awards: [], xp: [], floats: [],
    addFeed(...args) { this.feed.push(args); },
    award(value) { this.awards.push(value); },
    gainXP(value) { this.xp.push(value); },
    float(...args) { this.floats.push(args); },
    burst() {}, snd() {}, earn() {}, toast() {}
  };
}

test('contribution timestamps retain recent cub participants only', () => {
  const human = { contributions: [
    { actor: 'Bramble', at: 1.9, damage: 1, source: 'bear' },
    { actor: 'Clover', at: 7, damage: 1, source: 'bear' },
    { actor: 'Pickup', at: 8, damage: 2, source: 'vehicle' }
  ] };
  assert.deepEqual(getRecentCubContributors(human, 8, 6).map((entry) => entry.actor), ['Clover']);
});

test('a recent sibling contribution earns Pack Assist when Bramble gets the final hit', () => {
  const state = makeState();
  const sibling = { name: 'Clover', kills: 0 };
  state.siblings = [sibling];
  const human = { x: 50, y: 0, hp: 2, role: 'Camper', angle: 0, guard: false, rare: false, color: '#aabbcc', skin: '#ddbb99' };
  const fx = effects();
  const defeat = (target, by) => resolveHumanDefeat(state, target, by, fx);
  applyHumanHit(state, human, sibling, 1, 0.3, { defeat });
  state.time = 2;
  applyHumanHit(state, human, state.p, 1, 0.3, { defeat });
  assert.equal(human.dead, true);
  assert.equal(state.waveKills, 1);
  assert.equal(state.kills, 1);
  assert.ok(fx.feed.some((entry) => entry[1] === 'pack assist'));
  assert.ok(fx.awards.includes(80));
});

test('vehicle finishing blows retain vehicle attribution and do not become Bramble kills', () => {
  const state = makeState();
  const human = { x: 10, y: 0, hp: 2, role: 'Hiker', angle: 0, guard: false, rare: false, color: '#aabbcc', skin: '#ddbb99' };
  const fx = effects();
  const vehicle = { name: 'Sedan', car: true, vehicleId: 'road-1' };
  applyHumanHit(state, human, vehicle, 2, 0.4, {
    defeat: (target, by) => resolveHumanDefeat(state, target, by, fx)
  });
  assert.equal(state.kills, 0);
  assert.equal(state.waveKills, 0);
  assert.equal(human.killedBy, 'Sedan');
  assert.equal(state.bodies[0].owner, 'Sedan');
  assert.equal(state.bodies[0].claim, 0);
  assert.equal(state.bodies[0].source, 'vehicle');
  assert.ok(fx.feed.some((entry) => entry[1] === 'bumper'));
});

test('vehicle finish counts toward the litter quota only after a recent cub contribution', () => {
  const state = makeState();
  const human = { x: 10, y: 0, hp: 2, role: 'Hiker', angle: 0, guard: false, rare: false, color: '#aabbcc', skin: '#ddbb99' };
  const fx = effects();
  applyHumanHit(state, human, { name: 'Biscuit', kills: 0 }, 1, 0.3, {
    defeat: (target, by) => resolveHumanDefeat(state, target, by, fx)
  });
  state.time = 2;
  applyHumanHit(state, human, { name: 'Pickup', car: true }, 1, 0.3, {
    defeat: (target, by) => resolveHumanDefeat(state, target, by, fx)
  });
  assert.equal(state.waveKills, 1);
  assert.equal(state.kills, 0);
  assert.equal(human.killedBy, 'Pickup');
  assert.equal(fx.feed.filter((entry) => entry[1] === 'pack assist').length, 0);
});

test('actor naming never labels a vehicle as Bramble', () => {
  const player = {};
  assert.equal(actorNameFor(player, player), 'Bramble');
  assert.equal(actorNameFor({ name: 'Pickup', car: true }, player), 'Pickup');
});
