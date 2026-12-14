import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameState } from '../../src/core/state.js';
import { createNotificationSystem } from '../../src/ui/notifications.js';

function makeElement() {
  const classes = new Set();
  return {
    textContent: '',
    classList: {
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains(name) { return classes.has(name); }
    }
  };
}
function makeNotifications() {
  const state = createGameState();
  state.toastQueue = [];
  state.toastCurrent = null;
  state.toastTimer = 0;
  const elements = { toast: makeElement(), toastSecondary: makeElement() };
  return { state, elements, ...createNotificationSystem(state, (id) => elements[id]) };
}

test('primary toast displays and duplicate messages are suppressed', () => {
  const n = makeNotifications();
  n.toast('Mama: Stay together.', 2);
  n.toast('Mama: Stay together.', 2);
  assert.equal(n.state.toastCurrent.s, 'Mama: Stay together.');
  assert.equal(n.state.toastQueue.length, 0);
  assert.equal(n.elements.toast.textContent, 'Mama: Stay together.');
  assert.equal(n.elements.toast.classList.contains('show'), true);
});

test('higher-priority toast becomes primary and the prior message remains queued', () => {
  const n = makeNotifications();
  n.toast('Trail discovered', 1);
  n.toast('Rare visitor!', 3);
  assert.equal(n.state.toastCurrent.s, 'Rare visitor!');
  assert.equal(n.state.toastQueue[0].s, 'Trail discovered');
  assert.equal(n.elements.toastSecondary.textContent, 'Trail discovered');
  assert.equal(n.elements.toastSecondary.classList.contains('show'), true);
});

test('low-priority feedback is suppressed while a primary toast is active', () => {
  const n = makeNotifications();
  n.toast('Rare visitor!', 3);
  n.toast('Too far from Mama', 0);
  assert.equal(n.state.toastQueue.length, 0);
});

test('toast timer advances the queue and clears the final message', () => {
  const n = makeNotifications();
  n.toast('First', 1);
  n.toast('Second', 1);
  n.tickToasts(2.3);
  assert.equal(n.state.toastCurrent.s, 'Second');
  n.tickToasts(2.3);
  assert.equal(n.state.toastCurrent, null);
  assert.equal(n.elements.toast.classList.contains('show'), false);
});

test('clearToasts empties primary and secondary notifications', () => {
  const n = makeNotifications();
  n.toast('First', 1);
  n.toast('Second', 2);
  n.clearToasts();
  assert.equal(n.state.toastCurrent, null);
  assert.deepEqual(n.state.toastQueue, []);
  assert.equal(n.elements.toast.textContent, '');
  assert.equal(n.elements.toastSecondary.textContent, '');
});

test('notification queue stays bounded and preserves the highest-priority pending messages', () => {
  const n = makeNotifications();
  n.toast('Current notice', 1);
  for (let priority = 1; priority <= 8; priority++) {
    n.toast(`Queued notice ${priority}`, priority);
  }
  assert.equal(n.state.toastCurrent.s, 'Queued notice 8');
  assert.equal(n.state.toastQueue.length, 5);
  assert.deepEqual(n.state.toastQueue.map((item) => item.priority), [7, 6, 5, 4, 3]);
  assert.equal(n.elements.toastSecondary.textContent, 'Queued notice 7');
});
