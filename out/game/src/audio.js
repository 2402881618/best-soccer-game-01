// All sound is synthesized with WebAudio: no audio files, nothing fetched. The context is
// created on the first user gesture; screenshot scenes never call it.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = Math.floor(ctx.sampleRate * 2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      return ctx;
    } catch {
      return null;
    }
  }

  function noise(dur, filterFreq, gainPeak, when = 0) {
    const c = ensure();
    if (!c || muted || !noiseBuf) return;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  function thump(freq, dur, gainPeak) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.35), t + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(gainPeak, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function whistleBlast(when, dur) {
    const c = ensure();
    if (!c || muted) return;
    const t = c.currentTime + when;
    const osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, t);
    osc.frequency.linearRampToValueAtTime(2550, t + dur / 2);
    osc.frequency.linearRampToValueAtTime(2350, t + dur);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
    gain.gain.setValueAtTime(0.12, t + dur - 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    click() {
      thump(660, 0.06, 0.08);
    },
    kick(power = 1) {
      thump(170, 0.1, 0.22 * power);
      noise(0.08, 900, 0.1 * power);
    },
    pass() {
      thump(220, 0.07, 0.12);
    },
    save() {
      thump(120, 0.14, 0.2);
      noise(0.12, 500, 0.12);
    },
    whistle(count = 1) {
      for (let i = 0; i < count; i += 1) whistleBlast(i * 0.55, 0.45);
    },
    cheer() {
      noise(2.4, 900, 0.32);
      noise(2.4, 1600, 0.14, 0.15);
    },
    goalHorn() {
      const c = ensure();
      if (!c || muted) return;
      const t = c.currentTime;
      [392, 494, 587].forEach((f, i) => {
        const osc = c.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        const gain = c.createGain();
        gain.gain.setValueAtTime(0.0001, t + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.1, t + i * 0.05 + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        osc.connect(gain).connect(c.destination);
        osc.start(t + i * 0.05);
        osc.stop(t + 0.95);
      });
    },
  };
}
