/** Procedural Web Audio effects; audio state remains on the shared GameState. */
export function createAudioSystem(state, windowRef = globalThis.window) {
  return function snd(f = 220, d = .09, type = 'triangle', end = f / 2, vol = .04) {
    if (state.muted) return;
    try {
      state.audio ??= new (windowRef.AudioContext || windowRef.webkitAudioContext)();
      if (state.audio.state === 'suspended') state.audio.resume();
      const oscillator = state.audio.createOscillator();
      const gain = state.audio.createGain();
      const now = state.audio.currentTime;
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(f, now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, end), now + d);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + d);
      oscillator.connect(gain);
      gain.connect(state.audio.destination);
      oscillator.start(now);
      oscillator.stop(now + d);
    } catch {
      // Audio is optional; autoplay restrictions must never interrupt gameplay.
    }
  };
}
