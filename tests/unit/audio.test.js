import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioSystem } from '../../src/audio/audio.js';
class FakeParam {
  value=0;setValueAtTime(value){this.value=value}exponentialRampToValueAtTime(value){this.value=value}
  setTargetAtTime(value){this.value=value}cancelScheduledValues(){}
}
class FakeNode {
  gain=new FakeParam();frequency=new FakeParam();connections=[];
  connect(node){this.connections.push(node)}disconnect(){this.disconnected=true}start(){this.started=true}
  stop(){this.stopped=true;queueMicrotask(()=>this.onended?.())}
}
class FakeAudioContext {
  static instances=[];
  constructor(){this.state='suspended';this.currentTime=0;this.sampleRate=44100;this.destination={};this.oscillators=[];this.sources=[];this.filters=[];FakeAudioContext.instances.push(this)}
  createGain(){return new FakeNode()}createOscillator(){const node=new FakeNode();this.oscillators.push(node);return node}
  createBuffer(_channels,length){return {getChannelData:()=>new Float32Array(length)}}
  createBufferSource(){const node=new FakeNode();this.sources.push(node);return node}
  createBiquadFilter(){const node=new FakeNode();this.filters.push(node);return node}
  createDynamicsCompressor(){return new FakeNode()}resume(){this.state='running';return Promise.resolve()}
  close(){this.state='closed';return Promise.resolve()}
}
function makeSystem(){FakeAudioContext.instances=[];const state={muted:false,audio:null};return {state,audio:createAudioSystem(state,{AudioContext:FakeAudioContext,setTimeout,clearTimeout})}}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('legacy SFX API resumes Web Audio and caps simultaneous voices',()=>{
  const {state,audio}=makeSystem();
  for(let i=0;i<30;i++)assert.equal(audio(180+i,.08,'triangle',90,.04),i<18);
  const context=FakeAudioContext.instances[0];assert.ok(context);assert.equal(state.audio,context);
  assert.equal(context.state,'running');assert.equal(context.oscillators.length,18);assert.equal(audio.activeVoices(),18);
  audio.setMuted(true);assert.equal(audio(440),false);assert.equal(state.muted,true);
  audio.setMuted(false);audio.dispose();assert.equal(state.audio,null);
});
test('procedural music is independent, quiet, and stops when muted or hidden',async()=>{
  const {audio}=makeSystem();audio.startMusic();await wait(45);
  const context=FakeAudioContext.instances[0];assert.ok(context.oscillators.length>=1);
  const beforeMute=context.oscillators.length;audio.setMuted(true);await wait(35);
  assert.equal(context.oscillators.length,beforeMute,'global mute stops new notes');
  audio.setMuted(false);await wait(35);assert.ok(context.oscillators.length>beforeMute,'unmute resumes enabled music');
  audio.setMusicEnabled(false);const beforeOff=context.oscillators.length;await wait(35);
  assert.equal(context.oscillators.length,beforeOff,'music toggle stops its scheduler');
  audio.setMusicEnabled(true);await wait(35);assert.ok(context.oscillators.length>beforeOff);
  audio.setVisible(false);const beforeHidden=context.oscillators.length;await wait(35);
  assert.equal(context.oscillators.length,beforeHidden,'hidden page stops new notes');
  audio.setVisible(true);await wait(35);assert.ok(context.oscillators.length>beforeHidden);
  audio.stopMusic();const stopped=context.oscillators.length;await wait(35);assert.equal(context.oscillators.length,stopped);
  audio.dispose();
});
test('music preference can be disabled before audio unlock without creating a context',()=>{
  const {state,audio}=makeSystem();audio.setMusicEnabled(false);assert.equal(audio.isMusicEnabled(),false);
  assert.equal(state.audio,null);assert.equal(FakeAudioContext.instances.length,0);
  audio.startMusic();assert.equal(FakeAudioContext.instances.length,0);audio.dispose();
});
test('missing Web Audio support degrades silently',()=>{
  const state={muted:false,audio:null},audio=createAudioSystem(state,{});
  assert.equal(audio(220),false);audio.startMusic();assert.equal(state.audio,null);audio.dispose();
});

test('contextual cues synthesize short event-specific phrases and respect mute',async()=>{
  const {audio}=makeSystem();
  assert.equal(audio.cue('not-a-cue'),false);
  assert.equal(audio.cue('discovery'),true);
  await wait(25);
  const context=FakeAudioContext.instances[0];
  assert.ok(context.oscillators.length>=1);
  audio.setMuted(true);
  assert.equal(audio.cue('cuddle'),false);
  audio.setMuted(false);
  audio.dispose();
});

test('quiet filtered forest ambience starts with music and is stopped on mute or disposal',async()=>{
  const {audio}=makeSystem();
  audio.startMusic();await wait(30);
  const context=FakeAudioContext.instances[0];
  assert.equal(context.sources.length,1);
  assert.equal(context.filters.length,1);
  assert.equal(context.sources[0].started,true);
  audio.setMuted(true);
  assert.equal(context.sources[0].stopped,true);
  audio.setMuted(false);
  audio.startMusic();await wait(25);
  audio.dispose();
  assert.equal(context.sources.at(-1).stopped,true);
});
