/**
 * Small procedural soundscape. No external audio files or runtime dependencies.
 * SFX keeps the legacy snd(frequency, duration, type, endFrequency, volume) API.
 */
export function createAudioSystem(state, windowRef = globalThis.window) {
  const MAX_VOICES = 18, musicNotes = [392,440,523.25,587.33,523.25,440,392,329.63,392,440,493.88,440];
  let context=null,masterBus=null,sfxBus=null,musicBus=null,activeVoices=0,musicTimer=null,musicStep=0;
  let musicRequested=false,musicEnabled=true,pageVisible=true,disposed=false;
  const schedule=windowRef?.setTimeout?.bind(windowRef)||globalThis.setTimeout;
  const cancel=windowRef?.clearTimeout?.bind(windowRef)||globalThis.clearTimeout;

  function ensureContext(){
    if(disposed)return null;if(context)return context;
    const Ctor=windowRef?.AudioContext||windowRef?.webkitAudioContext;if(!Ctor)return null;
    try{
      context=new Ctor();state.audio=context;
      masterBus=context.createGain();sfxBus=context.createGain();musicBus=context.createGain();
      const compressor=context.createDynamicsCompressor?.();
      sfxBus.connect(masterBus);musicBus.connect(masterBus);
      if(compressor){masterBus.connect(compressor);compressor.connect(context.destination)}else masterBus.connect(context.destination);
      masterBus.gain.value=.82;sfxBus.gain.value=state.muted?0:.82;musicBus.gain.value=state.muted||!musicEnabled?0:.34;
      return context;
    }catch{context=null;state.audio=null;return null}
  }
  function resume(){if(!context||context.state!=='suspended')return;try{context.resume()?.catch?.(()=>{})}catch{/* Wait for a user gesture. */}}
  function setGain(node,value){
    if(!context||!node?.gain)return;const now=context.currentTime||0;
    try{node.gain.cancelScheduledValues?.(now);if(node.gain.setTargetAtTime)node.gain.setTargetAtTime(value,now,.065);else node.gain.value=value}
    catch{try{node.gain.value=value}catch{}}
  }
  function tone(frequency,duration,type,endFrequency,volume,bus){
    if(!context||activeVoices>=MAX_VOICES||!bus)return false;
    let oscillator,envelope,counted=false;
    try{
      oscillator=context.createOscillator();envelope=context.createGain();
      const now=context.currentTime||0,length=Math.max(.018,Math.min(.85,Number(duration)||.09));
      const startHz=Math.max(30,Math.min(6000,Number(frequency)||220)),endHz=Math.max(30,Math.min(6000,Number(endFrequency)||startHz));
      const peak=Math.max(.0001,Math.min(.08,Number(volume)||.02));
      oscillator.type=['sine','triangle','square','sawtooth'].includes(type)?type:'triangle';
      oscillator.frequency.setValueAtTime(startHz,now);oscillator.frequency.exponentialRampToValueAtTime(endHz,now+length);
      envelope.gain.setValueAtTime(.0001,now);envelope.gain.exponentialRampToValueAtTime(peak,now+Math.min(.012,length*.3));envelope.gain.exponentialRampToValueAtTime(.0001,now+length);
      oscillator.connect(envelope);envelope.connect(bus);activeVoices++;counted=true;
      oscillator.onended=()=>{activeVoices=Math.max(0,activeVoices-1);try{oscillator.disconnect()}catch{}try{envelope.disconnect()}catch{}};
      oscillator.start(now);oscillator.stop(now+length+.012);return true;
    }catch{if(counted)activeVoices=Math.max(0,activeVoices-1);try{oscillator?.disconnect()}catch{}try{envelope?.disconnect()}catch{}return false}
  }
  function playSfx(f=220,d=.09,type='triangle',end=f/2,vol=.04){
    if(state.muted||!pageVisible||!ensureContext())return false;resume();return tone(f,d,type,end,vol,sfxBus);
  }
  function musicTick(){
    musicTimer=null;if(!musicRequested||!musicEnabled||state.muted||!pageVisible||disposed)return;if(!ensureContext())return;
    const note=musicNotes[musicStep%musicNotes.length];tone(note,.48,'sine',note*.995,.012,musicBus);
    if(musicStep%4===0)tone(note/2,.72,'triangle',note/2,.0045,musicBus);
    musicStep++;musicTimer=schedule(musicTick,760);
  }
  function syncMusic(){
    const shouldPlay=musicRequested&&musicEnabled&&!state.muted&&pageVisible&&!disposed;
    if(shouldPlay){if(!ensureContext())return;resume();setGain(musicBus,.34);if(musicTimer===null)musicTimer=schedule(musicTick,20)}
    else{if(musicTimer!==null)cancel(musicTimer);musicTimer=null;setGain(musicBus,0)}
  }
  function setMuted(muted){state.muted=!!muted;if(context)setGain(sfxBus,state.muted?0:.82);syncMusic();return state.muted}
  function setMusicEnabled(enabled){musicEnabled=!!enabled;syncMusic();return musicEnabled}
  function startMusic(){musicRequested=true;syncMusic()}
  function stopMusic(){musicRequested=false;syncMusic()}
  function setVisible(visible){pageVisible=!!visible;syncMusic()}
  function unlock(){if(!ensureContext())return false;resume();return true}
  function dispose(){
    if(disposed)return;if(musicTimer!==null)cancel(musicTimer);musicTimer=null;disposed=true;
    try{context?.close?.()?.catch?.(()=>{})}catch{}
    context=masterBus=sfxBus=musicBus=null;state.audio=null;
  }
  Object.assign(playSfx,{setMuted,setMusicEnabled,startMusic,stopMusic,setVisible,unlock,dispose,isMusicEnabled:()=>musicEnabled,activeVoices:()=>activeVoices});
  return playSfx;
}
