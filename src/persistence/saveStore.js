/** Safe, version-aware access to the existing Bear Cub Rampage localStorage keys. */
export function createSaveStore(storageOverride) {
  const storage = () => {
    if (storageOverride) return storageOverride;
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  };

  const get = (key) => {
    try {
      return storage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };

  const set = (key, value) => {
    try {
      storage()?.setItem(key, String(value));
      return true;
    } catch {
      return false;
    }
  };

  function readBest() {
    const value = get('bcr-best-v4') ?? get('bcr-best-v3') ?? get('bcr-best-v2') ?? get('bcr-best');
    const best = Number(value) || 0;
    set('bcr-best-v4', best);
    return best;
  }

  function readMuted() {
    return get('bcr-mute-v1') === '1';
  }

  function readDenOwned() {
    const raw = get('bcr-den-v5') ?? get('bcr-den-v4') ?? get('bcr-den-v3') ?? '[]';
    try {
      return new Set(JSON.parse(raw));
    } catch {
      return new Set();
    }
  }

  function readMeta() {
    try {
      const value = JSON.parse(get('bcr-meta-v7') || 'null');
      if (value && Number.isFinite(value.tokens) && Number.isFinite(value.trophies)) {
        return {
          meta: {
            tokens: Math.max(0, Math.floor(value.tokens)),
            trophies: Math.max(0, Math.floor(value.trophies))
          },
          owned: Array.isArray(value.owned) ? value.owned : null
        };
      }
    } catch {
      // Invalid or unavailable saves fall back to the same empty state as V7.
    }
    return { meta: { tokens: 0, trophies: 0 }, owned: null };
  }

  function saveMeta(meta, denOwned, tokens = meta.tokens) {
    meta.tokens = tokens;
    return set('bcr-meta-v7', JSON.stringify({ ...meta, owned: [...denOwned] }));
  }

  function saveBest(best) {
    return set('bcr-best-v4', best);
  }

  function saveMuted(muted) {
    return set('bcr-mute-v1', muted ? '1' : '0');
  }

  return Object.freeze({ readBest, readMuted, readDenOwned, readMeta, saveMeta, saveBest, saveMuted });
}
