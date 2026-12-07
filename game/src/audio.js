// All sound is synthesized live with WebAudio — no audio files, no network.
// The context is created on the first user gesture (unlock), as browsers ask.
export function createAudio() {
  let ctx = null;
  let master = null;
  let ambience = null;
  let ambienceGain = null;
  let muted = false;

  function ensure() {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function tone(freq, dur, type, vol, slideTo, when = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, when = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur + 0.1);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    // A boot kicked hard: low thump plus a short noise burst, louder with power.
    kick(power = 0.5) {
      tone(150, 0.1, 'sine', 0.25 + 0.45 * power, 55);
      noise(0.07, 0.12 + 0.2 * power, 900);
    },
    // A pass is a softer tap.
    pass() {
      tone(210, 0.06, 'sine', 0.16, 120);
      noise(0.04, 0.06, 1200);
    },
    // Referee's whistle: one blast, two for half/full time.
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i += 1) {
        tone(2350, 0.28, 'square', 0.055, 2250, i * 0.38);
        tone(2480, 0.28, 'square', 0.04, 2380, i * 0.38);
      }
    },
    // The crowd: a filtered-noise swell that rises and falls like a roar.
    cheer() {
      if (!ensure()) return;
      const t0 = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(1.6);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.5, t0 + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.6);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(t0);
      src.stop(t0 + 1.7);
    },
    // Low crowd murmur under play; start at kickoff, stop at full time.
    startAmbience() {
      if (!ensure() || ambience) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer(2);
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      ambienceGain = ctx.createGain();
      ambienceGain.gain.value = 0.045;
      src.connect(filter);
      filter.connect(ambienceGain);
      ambienceGain.connect(master);
      src.start();
      ambience = src;
    },
    stopAmbience() {
      if (!ambience) return;
      try {
        ambience.stop();
      } catch {
        // Already stopped.
      }
      ambience = null;
      ambienceGain = null;
    },
    click() {
      tone(660, 0.05, 'triangle', 0.12, 520);
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = value ? 0 : 0.9;
    },
  };
}
