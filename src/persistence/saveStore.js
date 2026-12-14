import { DEN_ITEMS } from '../systems/progression.js';

const knownOwned = new Set(DEN_ITEMS.map(item => item.id));
const cleanOwned = value => Array.isArray(value) ? [...new Set(value.filter(id => knownOwned.has(id)))] : null;
const count = value => Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value)));
const decode = raw => { try { return JSON.parse(raw); } catch { return null; } };
const validMeta = value => value && Number.isFinite(value.tokens) && Number.isFinite(value.trophies);

/** Keep the V7 schema and keys. A versioned backup retains the last valid snapshot. */
export function createSaveStore(storageOverride) {
  const storage = () => { try { return storageOverride || globalThis.localStorage || null; } catch { return null; } };
  const get = key => { try { return storage()?.getItem(key) ?? null; } catch { return null; } };
  const set = (key, value) => { try { const target=storage(); if(!target)return false; target.setItem(key,String(value)); return true; } catch { return false; } };

  function readBest() {
    for(const key of ['bcr-best-v4','bcr-best-v3','bcr-best-v2','bcr-best']){
      const raw=get(key);
      if(raw===null||raw.trim()===''||!Number.isFinite(Number(raw))||Number(raw)<0)continue;
      const best=count(Number(raw));set('bcr-best-v4',best);return best;
    }
    return 0;
  }
  function readMuted(){return get('bcr-mute-v1')==='1';}
  function readMusic(){const value=get('bcr-music-v1');return value===null||value==='1';}
  function saveMusic(enabled){return set('bcr-music-v1',enabled?'1':'0');}
  function readDenOwned(){
    for(const key of ['bcr-den-v5','bcr-den-v4','bcr-den-v3']){
      const ids=cleanOwned(decode(get(key)));if(ids!==null)return new Set(ids);
    }
    return new Set();
  }
  function readMeta(){
    for(const key of ['bcr-meta-v7','bcr-meta-v7-backup-v1']){
      const value=decode(get(key));
      if(validMeta(value))return {meta:{tokens:count(value.tokens),trophies:count(value.trophies)},owned:cleanOwned(value.owned)};
    }
    return {meta:{tokens:0,trophies:0},owned:null};
  }
  function saveMeta(meta,denOwned,tokens=meta.tokens){
    if(!Number.isFinite(tokens)||!Number.isFinite(meta.trophies)||tokens<0||meta.trophies<0)return false;
    const snapshot={tokens:count(tokens),trophies:count(meta.trophies),owned:cleanOwned([...denOwned])};
    const current=get('bcr-meta-v7'), prior=decode(current);
    // Preserve the last readable snapshot before writing; don't replace a good backup with corrupt data.
    if(validMeta(prior)&&!set('bcr-meta-v7-backup-v1',current))return false;
    const ok=set('bcr-meta-v7',JSON.stringify(snapshot));if(ok)meta.tokens=snapshot.tokens;return ok;
  }
  function saveBest(best){return Number.isFinite(best)&&best>=0&&set('bcr-best-v4',count(best));}
  function saveMuted(muted){return set('bcr-mute-v1',muted?'1':'0');}
  function readTutorial(){return get('bcr-tutorial-v1')==='1';}
  function saveTutorial(completed){return set('bcr-tutorial-v1',completed?'1':'0');}
  function readTrait(){const value=Number(get('bcr-trait-v1'));return Number.isInteger(value)&&value>=0&&value<=3?value:0;}
  function saveTrait(value){return Number.isInteger(value)&&value>=0&&value<=3&&set('bcr-trait-v1',value);}
  return Object.freeze({readBest,readMuted,readMusic,readDenOwned,readMeta,saveMeta,saveBest,saveMuted,saveMusic,readTutorial,saveTutorial,readTrait,saveTrait});
}
