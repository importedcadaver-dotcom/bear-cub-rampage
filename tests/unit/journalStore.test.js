import test from 'node:test';
import assert from 'node:assert/strict';
import { JOURNAL_CATEGORIES, JOURNAL_ENTRIES, REGION_JOURNAL_IDS, createJournalStore } from '../../src/persistence/journalStore.js';
import { REGION_NAMES } from '../../src/world/parkData.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  dump() { return Object.fromEntries(this.#values); }
}

test('journal catalogue has unique entries across all five field-guide categories', () => {
  assert.deepEqual(JOURNAL_CATEGORIES.map(item => item.id), ['regions','field','wildlife','people','family']);
  assert.ok(JOURNAL_ENTRIES.length >= 30);
  assert.equal(new Set(JOURNAL_ENTRIES.map(item => item.id)).size, JOURNAL_ENTRIES.length);
  for (const entry of JOURNAL_ENTRIES) assert.ok(JOURNAL_CATEGORIES.some(category => category.id === entry.category));
  assert.equal(REGION_JOURNAL_IDS.length, REGION_NAMES.length);
  REGION_JOURNAL_IDS.forEach((id, index) => {
    const entry = JOURNAL_ENTRIES.find(item => item.id === id);
    assert.equal(entry?.category, 'regions');
    assert.equal(entry?.region, REGION_NAMES[index]);
  });
});

test('discoveries persist, are idempotent, and remain NEW until opened', () => {
  const storage = new MemoryStorage(), store = createJournalStore(storage);
  assert.equal(store.discover('region-pine-ridge', 3), true);
  assert.equal(store.discover('region-pine-ridge', 4), false);
  assert.equal(store.isDiscovered('region-pine-ridge'), true);
  assert.equal(store.list().find(entry => entry.id === 'region-pine-ridge').isNew, true);
  assert.deepEqual(store.summary(), { found: 1, total: JOURNAL_ENTRIES.length, unread: 1 });
  assert.equal(store.markRead('region-pine-ridge'), true);
  assert.equal(store.markRead('region-pine-ridge'), false);
  const reopened = createJournalStore(storage);
  const entry = reopened.list().find(item => item.id === 'region-pine-ridge');
  assert.equal(entry.discovered, true);
  assert.equal(entry.isNew, false);
  assert.equal(entry.firstWave, 3);
});

test('unknown IDs are rejected and corrupt current data recovers the last valid backup', () => {
  const storage = new MemoryStorage(), store = createJournalStore(storage);
  assert.equal(store.discover('not-a-real-entry'), false);
  store.discover('region-pine-ridge', 1);
  store.discover('note-mapboard', 2);
  storage.setItem('bcr-journal-v1', '{broken');
  const recovered = createJournalStore(storage);
  assert.equal(recovered.isDiscovered('region-pine-ridge'), true);
  assert.equal(recovered.isDiscovered('note-mapboard'), false);
  assert.equal(recovered.summary().found, 1);
});

test('journal migration sanitizes duplicate and unknown records without touching other save keys', () => {
  const storage = new MemoryStorage();
  storage.setItem('bcr-meta-v7', JSON.stringify({ tokens: 17, trophies: 2, owned: ['bed'] }));
  storage.setItem('bcr-journal-v1', JSON.stringify({ version: 1, entries: [
    { id: 'family-mama', wave: 2, read: true },
    { id: 'family-mama', wave: 3, read: false },
    { id: 'obsolete-entry', wave: 1, read: false }
  ] }));
  const store = createJournalStore(storage);
  assert.deepEqual(store.summary(), { found: 1, total: JOURNAL_ENTRIES.length, unread: 0 });
  assert.deepEqual(JSON.parse(storage.getItem('bcr-meta-v7')), { tokens: 17, trophies: 2, owned: ['bed'] });
});

test('storage failures are contained and do not throw into gameplay', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const store = createJournalStore(broken);
  assert.equal(store.discover('family-mama'), false);
  assert.equal(store.markRead('family-mama'), false);
  assert.equal(store.summary().found, 0);
});
