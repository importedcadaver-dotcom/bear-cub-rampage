import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_STATE_FIELDS, createGameState } from '../../src/core/state.js';

test('GameState exposes the complete shared mutable-state schema', () => {
  const state = createGameState();
  assert.equal(GAME_STATE_FIELDS.length, 72);
  assert.deepEqual(Object.keys(state), [...GAME_STATE_FIELDS]);
  assert.equal(Object.isSealed(state), true);
  assert.equal(state.p, undefined);
  assert.equal(state.siblings, undefined);
});

test('GameState prevents accidental parallel state properties', () => {
  const state = createGameState();
  assert.throws(() => { state.player = {}; }, TypeError);
});
