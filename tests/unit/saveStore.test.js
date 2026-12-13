import test from 'node:test';
import assert from 'node:assert/strict';
import { createSaveStore } from '../../src/persistence/saveStore.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  dump() { return Object.fromEntries(this.#values); }
}

test('best score migrates forward from the newest available legacy key', () => {
  const storage = new MemoryStorage();
  storage.setItem('bcr-best-v3', '431');
  storage.setItem('bcr-best-v2', '220');
  const store = createSaveStore(storage);
  assert.equal(store.readBest(), 431);
  assert.equal(storage.getItem('bcr-best-v4'), '431');
});

test('best score preserves V7 precedence when the current key exists', () => {
  const storage = new MemoryStorage();
  storage.setItem('bcr-best-v4', '17');
  storage.setItem('bcr-best-v3', '999');
  assert.equal(createSaveStore(storage).readBest(), 17);
});

test('den furnishings migrate from older keys and invalid values fall back safely', () => {
  const storage = new MemoryStorage();
  storage.setItem('bcr-den-v4', '["bed","honey"]');
  assert.deepEqual([...createSaveStore(storage).readDenOwned()].sort(), ['bed', 'honey']);
  storage.setItem('bcr-den-v5', '{not-json');
  assert.deepEqual([...createSaveStore(storage).readDenOwned()], []);
});

test('meta save validates and normalizes tokens, trophies and owned furnishings', () => {
  const storage = new MemoryStorage();
  storage.setItem('bcr-meta-v7', JSON.stringify({ tokens: 5.9, trophies: -2, owned: ['bed'] }));
  const loaded = createSaveStore(storage).readMeta();
  assert.deepEqual(loaded, { meta: { tokens: 5, trophies: 0 }, owned: ['bed'] });
});

test('invalid meta data does not overwrite a valid save during read', () => {
  const storage = new MemoryStorage();
  storage.setItem('bcr-meta-v7', JSON.stringify({ tokens: 'many', trophies: 2 }));
  const before = storage.getItem('bcr-meta-v7');
  assert.deepEqual(createSaveStore(storage).readMeta(), { meta: { tokens: 0, trophies: 0 }, owned: null });
  assert.equal(storage.getItem('bcr-meta-v7'), before);
});

test('meta, best and mute writes use the established V7 keys', () => {
  const storage = new MemoryStorage();
  const store = createSaveStore(storage);
  const meta = { tokens: 0, trophies: 3 };
  assert.equal(store.saveMeta(meta, new Set(['bed']), 8), true);
  assert.deepEqual(JSON.parse(storage.getItem('bcr-meta-v7')), { tokens: 8, trophies: 3, owned: ['bed'] });
  assert.equal(store.saveBest(77), true);
  assert.equal(storage.getItem('bcr-best-v4'), '77');
  assert.equal(store.saveMuted(true), true);
  assert.equal(storage.getItem('bcr-mute-v1'), '1');
  assert.equal(store.readMuted(), true);
});

test('storage exceptions are contained and do not escape into gameplay', () => {
  const broken = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); }
  };
  const store = createSaveStore(broken);
  assert.equal(store.readBest(), 0);
  assert.equal(store.readMuted(), false);
  assert.deepEqual([...store.readDenOwned()], []);
  assert.deepEqual(store.readMeta(), { meta: { tokens: 0, trophies: 0 }, owned: null });
  assert.equal(store.saveBest(10), false);
});
