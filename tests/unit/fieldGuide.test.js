import test from 'node:test';
import assert from 'node:assert/strict';
import { createFieldGuide, fieldHint } from '../../src/ui/fieldGuide.js';
const context={quotaMet:false,nearMama:false,atHunt:false,points:0};
test('field notes teach movement, travel, combat and eating through observed actions',()=>{
  const g=createFieldGuide();assert.match(fieldHint(g,context),/Hold W/);
  g.moved=true;assert.match(fieldHint(g,context),/Honey Creek/);
  g.arrived=true;assert.match(fieldHint(g,context),/swipe/);
  g.attacked=true;assert.match(fieldHint(g,context),/Eating heals/);
  g.ate=true;assert.match(fieldHint(g,context),/Rally/);
  g.rallied=true;assert.match(fieldHint(g,context),/Hold C/);
  g.sneaked=true;assert.match(fieldHint(g,{...context,points:1}),/skill point/);
});
test('quota completion outranks optional lessons and does not block return',()=>{
  const g=createFieldGuide();assert.match(fieldHint(g,{...context,quotaMet:true}),/marker home/);
  assert.match(fieldHint(g,{...context,quotaMet:true,nearMama:true}),/Visit Mama/);
  g.enabled=false;assert.equal(fieldHint(g,context),'');assert.equal(fieldHint(createFieldGuide(true),context),'');
});
