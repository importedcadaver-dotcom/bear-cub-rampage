import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTraffic, sweptVehicleContact, updateTraffic, vehicleContact } from '../../src/systems/traffic.js';
import { ROAD_LOOP, LOT_LOOP, CAR_COLORS } from '../../src/world/parkData.js';

const makeState = () => ({
  time: 1,
  returning: false,
  mode: 'play',
  p: { x: 1500, y: 1500, invuln: 0, hp: 100, roadHits: 0 },
  humans: [],
  siblings: [],
  cars: [],
  wave: 1
});

test('vehicle collision uses oriented body bounds and catches swept crossings', () => {
  const car = { x: 0, y: 0, angle: 0, truck: false, parked: false };
  assert.equal(vehicleContact(car, { x: 20, y: 10 }), true);
  assert.equal(vehicleContact(car, { x: 20, y: 40 }), false);
  car.x = 100;
  assert.equal(sweptVehicleContact(car, { x: 50, y: 0 }, { x: 0, y: 0 }), true);
});

test('traffic preserves both moving route loops and the parked lot vehicles', () => {
  const state = makeState();
  const cars = buildTraffic(state, { roadLoop: ROAD_LOOP, lotLoop: LOT_LOOP, carColors: CAR_COLORS });
  assert.equal(cars.filter((car) => !car.parked).length, 11);
  assert.equal(cars.filter((car) => car.parked).length, 10);
  assert.equal(cars.filter((car) => car.path === LOT_LOOP).length, 3);
  assert.equal(cars.filter((car) => !car.path && !car.parked).length, 8);
});

test('vehicle-human collisions are attributed to the vehicle and throttled', () => {
  const state = makeState();
  const car = { id: 'road-test', x: 100, y: 100, prevX: 100, prevY: 100, angle: 0, speed: 0, truck: false, parked: false, edge: 0, path: [{ x: 100, y: 100 }, { x: 200, y: 100 }], horn: 2 };
  const human = { x: 100, y: 100, hp: 2, panic: 0, dead: false, angle: 0 };
  state.cars = [car];
  state.humans = [human];
  const hits = [];
  updateTraffic(state, 0.016, {
    roadLoop: ROAD_LOOP,
    hitHuman(target, actor, damage) { hits.push({ target, actor, damage }); target.hp -= damage; target.dead = target.hp <= 0; },
    damage() {}, float() {}, snd() {}
  });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].actor.name, 'Sedan');
  assert.equal(hits[0].actor.car, true);
  assert.equal(hits[0].damage, 2);
  updateTraffic(state, 0.016, { roadLoop: ROAD_LOOP, hitHuman() { hits.push('duplicate'); }, damage() {}, float() {}, snd() {} });
  assert.equal(hits.length, 1);
});

test('vehicle impacts stagger siblings without creating a sibling health system', () => {
  const state = makeState();
  const car = { id: 'truck-test', x: 100, y: 100, prevX: 100, prevY: 100, angle: 0, speed: 0, truck: true, parked: false, edge: 0, path: [{ x: 100, y: 100 }, { x: 200, y: 100 }], horn: 2 };
  const sibling = { name: 'Biscuit', x: 100, y: 100, stun: 0, retreat: 0, recovery: 0, cd: 0, attackCooldown: 0 };
  state.cars = [car];
  state.siblings = [sibling];
  updateTraffic(state, 0.016, { roadLoop: ROAD_LOOP, damage() {}, float() {}, snd() {} });
  assert.ok(sibling.stun >= 0.9);
  assert.ok(sibling.retreat >= 2);
  assert.ok(sibling.recovery >= 0.8);
});
