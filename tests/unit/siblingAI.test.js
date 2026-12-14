import test from 'node:test';
import assert from 'node:assert/strict';
import { staggerSibling, updateSiblings } from '../../src/systems/siblingAI.js';

const makeSibling = (name, x = 0, y = 0) => ({
  name, x, y, speed: 160, angle: 0, cd: 0, attackCooldown: 0,
  eaten: 0, stolen: 0, jealousy: 0, stun: 0, retreat: 0,
  recovery: 0, signal: 0, swipe: 0, bite: 0, talk: 0, step: 0
});

function makeState({ sibling, humans = [], bodies = [], player = { x: 1000, y: 1000, angle: 0, talents: {} } }) {
  return { p: player, siblings: [sibling], humans, bodies, time: 1 };
}

function deps(overrides = {}) {
  return {
    dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
    hasLOS: () => true,
    inCone: () => true,
    hitHuman: () => {},
    blood: () => {},
    float: () => {},
    toast: () => {},
    resolve: () => {},
    ...overrides
  };
}

test('Biscuit steals Bramble-owned food after its claim expires', () => {
  const biscuit = makeSibling('Biscuit');
  const body = { x: 24, y: 0, owner: 'Bramble', claim: 0, dead: false };
  const state = makeState({ sibling: biscuit, bodies: [body] });
  updateSiblings(state, 0.016, deps());
  assert.equal(body.dead, true);
  assert.equal(biscuit.eaten, 1);
  assert.equal(biscuit.stolen, 1);
});

test('Biscuit cannot steal food while another cub has an active claim', () => {
  const biscuit = makeSibling('Biscuit');
  const body = { x: 24, y: 0, owner: 'Bramble', claim: 1.5, dead: false };
  const state = makeState({ sibling: biscuit, bodies: [body] });
  updateSiblings(state, 0.016, deps());
  assert.equal(body.dead, false);
  assert.equal(biscuit.eaten, 0);
  assert.equal(biscuit.stolen, 0);
});

test('a sibling may consume its own claimed meal', () => {
  const biscuit = makeSibling('Biscuit');
  const body = { x: 24, y: 0, owner: 'Biscuit', claim: 2.5, dead: false };
  const state = makeState({ sibling: biscuit, bodies: [body] });
  updateSiblings(state, 0.016, deps());
  assert.equal(body.dead, true);
  assert.equal(biscuit.eaten, 1);
  assert.equal(biscuit.stolen, 0);
});

test('Clover selects a guard threatening Bramble over an ordinary visitor', () => {
  const clover = makeSibling('Clover', 150, 0);
  const guard = { x: 20, y: 0, hp: 3, guard: true, dead: false, panic: 0 };
  const visitor = { x: 230, y: 0, hp: 1, guard: false, dead: false, panic: 2 };
  const state = makeState({
    sibling: clover,
    player: { x: 0, y: 0, angle: 0, talents: {} },
    humans: [visitor, guard]
  });
  updateSiblings(state, 0.016, deps());
  assert.equal(clover.target, guard);
});

test('Biscuit prefers a weak panicked target and leads a fleeing visitor', () => {
  const biscuit = makeSibling('Biscuit', 0, 0);
  const weak = { x: 210, y: 0, hp: 1, speed: 150, angle: 0, panic: 3, guard: false, dead: false };
  const robust = { x: 90, y: 0, hp: 4, speed: 80, angle: Math.PI, panic: 0, guard: false, dead: false };
  const state = makeState({
    sibling: biscuit,
    player: { x: 100, y: 500, angle: 0, talents: {} },
    humans: [robust, weak]
  });
  updateSiblings(state, 0.016, deps());
  assert.equal(biscuit.target, weak);
  assert.ok(biscuit.x > 0);
});

test('stagger state keeps stun, retreat and recovery independent', () => {
  const clover = makeSibling('Clover');
  staggerSibling(clover, { stun: 0.9, retreat: 1.8, recovery: 0.7, from: { x: 30, y: 0 } });
  assert.equal(clover.stun, 0.9);
  assert.equal(clover.retreat, 1.8);
  assert.equal(clover.recovery, 0.7);
  assert.equal(clover.targetKind, 'recover');
  assert.ok(clover.x < 0);
});

test('Clover pins a visitor briefly after a successful protective strike', () => {
  const clover = makeSibling('Clover', 0, 0);
  const guard = { x: 50, y: 0, hp: 3, guard: true, dead: false, panic: 0, angle: 0, speed: 80 };
  const state = makeState({ sibling: clover, player: { x: 0, y: 0, angle: 0, talents: {} }, humans: [guard] });
  updateSiblings(state, 0.1, deps());
  updateSiblings(state, 0.1, deps());
  assert.ok(guard.pinTime > 0);
  assert.equal(guard.pinBy, 'Clover');
  assert.ok(Math.abs(clover.angle) > 0.2, 'Clover should approach from the flank rather than facing straight at the target');
});

test('taking another cub\'s expired-claim meal does not inflate V6 Bramble-theft counter', () => {
  const biscuit = makeSibling('Biscuit');
  const body = { x: 24, y: 0, owner: 'Clover', claim: 0, dead: false };
  const state = makeState({ sibling: biscuit, bodies: [body] });
  updateSiblings(state, 0.016, deps());
  assert.equal(body.dead, true);
  assert.equal(biscuit.eaten, 1);
  assert.equal(biscuit.stolen, 0);
});

test('Biscuit jealousy rises while he approaches Bramble\'s unclaimed meal', () => {
  const biscuit = makeSibling('Biscuit', 0, 0);
  const body = { x: 100, y: 0, owner: 'Bramble', claim: 0, dead: false };
  const state = makeState({
    sibling: biscuit,
    player: { x: 100, y: 0, angle: 0, talents: {} },
    bodies: [body]
  });
  updateSiblings(state, 0.25, deps());
  assert.ok(biscuit.jealousy > 0);
  assert.equal(body.dead, false);
});

test('stagger callback receives the recoverable sibling state exactly once',()=>{
  const sibling=makeSibling('Clover');let calls=0;
  staggerSibling(sibling,{stun:.9,retreat:2,from:{x:-10,y:0},onStagger:target=>{calls++;assert.equal(target.stun,.9);assert.equal(target.targetKind,'recover')}});
  assert.equal(calls,1);assert.equal(sibling.retreat,2);assert.ok(sibling.x>0);
});
