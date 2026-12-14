import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpatialIndex } from '../../src/systems/spatialIndex.js';

test('rejects invalid cell sizes',()=>{
  assert.throws(()=>createSpatialIndex([],0),RangeError);
  assert.throws(()=>createSpatialIndex([],NaN),RangeError);
});
test('radius-aware queries include edge overlaps and de-duplicate multi-cell items',()=>{
  const items=[{id:'wide',x:0,y:0,r:40},{id:'near',x:95,y:0,r:6},{id:'far',x:400,y:400,r:2}];
  const index=createSpatialIndex(items,32,item=>item.r);
  assert.deepEqual(index.query(32,-5,35,5).map(item=>item.id),['wide']);
  assert.equal(index.query(89,-2,91,2)[0].id,'near');
  assert.equal(index.size,3);assert.ok(index.cellCount>3);
});
test('handles negative coordinates, reversed bounds, invalid items and invalid queries',()=>{
  const items=[{id:'negative',x:-80,y:-40,r:4},{id:'positive',x:80,y:40,r:0},{id:'bad',x:NaN,y:0,r:1}];
  const index=createSpatialIndex(items,16,item=>item.r);
  assert.deepEqual(index.query(-90,-50,-70,-30).map(item=>item.id),['negative']);
  assert.deepEqual(index.query(90,50,70,30).map(item=>item.id),['positive']);assert.deepEqual(index.query(NaN,0,1,1),[]);
});
test('matches brute-force AABB results across deterministic view windows',()=>{
  const items=Array.from({length:500},(_,i)=>({id:i,x:((i*73)%1700)-850,y:((i*127)%1300)-650,r:(i%7)*3}));
  const index=createSpatialIndex(items,64,item=>item.r);
  for(let i=0;i<60;i++){
    const x=((i*113)%1600)-800,y=((i*59)%1200)-600,bounds=[x,y,x+220,y+150];
    const expected=items.filter(item=>item.x+item.r>=bounds[0]&&item.x-item.r<=bounds[2]&&item.y+item.r>=bounds[1]&&item.y-item.r<=bounds[3]);
    assert.deepEqual(new Set(index.query(...bounds)),new Set(expected));
  }
});
