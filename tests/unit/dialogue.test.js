import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTER_VOICES, createDialogueSystem } from '../../src/systems/dialogue.js';

test('each main character has a distinct documented voice profile', () => {
  for (const name of ['Mama','Bramble','Clover','Biscuit']) {
    assert.ok(CHARACTER_VOICES[name]?.personality);
    assert.ok(CHARACTER_VOICES[name]?.cadence);
  }
  assert.notEqual(CHARACTER_VOICES.Clover.personality, CHARACTER_VOICES.Biscuit.personality);
  assert.match(CHARACTER_VOICES.Mama.cadence, /direct instructions/);
});

test('Mama dialogue branches on hunt result and cuddle addresses Bramble', () => {
  const dialogue = createDialogueSystem(() => 0);
  assert.match(dialogue.line('Mama','hunt',{won:true,wave:1}), /paws|hunt|home|trail/i);
  assert.match(dialogue.line('Mama','hunt',{won:false,wave:3}), /hunt|home|paws|tomorrow/i);
  assert.match(dialogue.line('Mama','cuddle'), /Bramble/);
  for (const value of [0,.25,.5,.75,.999]) assert.match(createDialogueSystem(() => value).line('Mama','cuddle'), /Bramble/);
  assert.match(dialogue.line('Mama','death'), /Bramble|little one/i);
});

test('Clover and Biscuit use different nuzzle, hunting and food-taking voices', () => {
  const dialogue = createDialogueSystem(() => 0);
  const clover = dialogue.line('Clover','steal',{stole:true});
  const biscuit = dialogue.line('Biscuit','steal',{stole:true});
  assert.notEqual(clover,biscuit);
  assert.match(clover,/sorry|hungry|promise/i);
  assert.match(biscuit,/mine|first|Mama|slow/i);
  assert.ok(dialogue.line('Clover','protect'));
  assert.ok(dialogue.line('Biscuit','attack'));
  assert.ok(dialogue.line('Clover','nuzzle'));
});

test('dialogue avoids consecutive repeats for the same character and event', () => {
  const dialogue = createDialogueSystem(() => 0);
  const first = dialogue.line('Biscuit','nuzzle');
  const second = dialogue.line('Biscuit','nuzzle');
  const third = dialogue.line('Biscuit','nuzzle');
  assert.notEqual(first,second);
  assert.notEqual(second,third);
  assert.equal(dialogue.count('Biscuit','nuzzle'),3);
});

test('visitor alert and guard warnings have role-aware contextual pools', () => {
  const dialogue = createDialogueSystem(() => 0);
  assert.ok(dialogue.line('Visitor','alert',{guard:false}));
  assert.ok(dialogue.line('Visitor','alert',{rare:true}));
  assert.match(dialogue.line('Park Ranger','warning',{role:'Park Ranger'}), /trail|bear|back|calling/i);
  assert.match(dialogue.line('Camp Host','warning',{role:'Camp Host'}), /campground|campsite/i);
  assert.match(dialogue.line('Security officer','warning',{role:'Security officer'}), /hold it|warning|closer|bear/i);
  assert.match(dialogue.line('Animal control officer','warning',{role:'Animal control officer'}), /animal control|approach|room/i);
  assert.match(dialogue.line('Park warden','warning',{role:'Park warden'}), /bend|junction|lot/i);
});
