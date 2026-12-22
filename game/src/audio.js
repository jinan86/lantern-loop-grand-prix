// audio.js — every sound is synthesised with WebAudio: an engine that
// tracks your speed, drift hiss, crate chimes, boost whoosh, countdown
// beeps and a little festival fanfare written for this game. Nothing is
// loaded, so the game stays silent-file and offline. M mutes.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
    this.driftGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engine.connect(this.engineFilter);
    sub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engine.start();
    sub.start();
    this.engineSub = sub;

    // Drift hiss: looped filtered noise, gain follows the slide.
    const len = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;
    noise.connect(band);
    band.connect(this.driftGain);
    this.driftGain.connect(this.master);
    noise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  engineUpdate(speedFrac, drifting, racing) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const freq = 62 + speedFrac * 215;
    this.engine.frequency.setTargetAtTime(freq, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(freq / 2, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(500 + speedFrac * 1600, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 + speedFrac * 0.05 : 0, t, 0.1);
    this.driftGain.gain.setTargetAtTime(drifting && racing ? 0.07 : 0, t, 0.06);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noiseBurst(dur, vol, freqFrom, freqTo, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freqFrom, t0);
    filter.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  countdown(final) {
    if (final) { this.tone(880, 0.5, 'square', 0.14); this.tone(1320, 0.5, 'sine', 0.1); }
    else this.tone(440, 0.22, 'square', 0.12);
  }

  crate() { this.tone(660, 0.1, 'triangle', 0.14); this.tone(990, 0.14, 'triangle', 0.14, 0.07); }
  rouletteTick() { this.tone(1200, 0.04, 'square', 0.05); }
  itemReady() { this.tone(784, 0.12, 'triangle', 0.16); this.tone(1175, 0.2, 'triangle', 0.16, 0.09); }
  star(count) { this.tone(900 + (count % 5) * 160, 0.12, 'sine', 0.13); }
  boost() { this.noiseBurst(0.55, 0.16, 500, 2600); this.tone(220, 0.5, 'sawtooth', 0.05, 0, 660); }
  driftTier(tier) { this.tone(tier >= 2 ? 1560 : 1180, 0.16, 'sine', 0.14); }
  pad() { this.noiseBurst(0.4, 0.12, 700, 3000); }
  shieldUp() { this.tone(520, 0.3, 'sine', 0.13, 0, 1040); }
  shieldPop() { this.noiseBurst(0.25, 0.18, 2400, 500); this.tone(300, 0.2, 'triangle', 0.12, 0, 140); }
  inkDrop() { this.tone(300, 0.22, 'sine', 0.12, 0, 90); }
  rocketFire() { this.noiseBurst(0.7, 0.15, 900, 3400); }
  hit() { this.noiseBurst(0.3, 0.2, 900, 160); this.tone(160, 0.35, 'square', 0.12, 0, 70); }
  bump() { this.tone(120, 0.1, 'square', 0.07); }
  lap(final) {
    const notes = final ? [659, 784, 988, 1319] : [659, 880, 1109];
    notes.forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.16, i * 0.11));
  }
  fanfare(won) {
    // A short original festival tune: up the lantern string and home.
    const tune = won
      ? [[523, 0], [659, 0.14], [784, 0.28], [1047, 0.42], [784, 0.62], [1047, 0.76], [1319, 0.95]]
      : [[523, 0], [494, 0.16], [440, 0.32], [392, 0.52]];
    for (const [f, d] of tune) {
      this.tone(f, 0.34, 'triangle', 0.17, d);
      this.tone(f / 2, 0.34, 'sine', 0.1, d);
    }
  }
  click() { this.tone(700, 0.06, 'triangle', 0.1); }
}
