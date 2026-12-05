class AudioEngine {
  constructor() {
    this.ready = false;
    this.ctx = null;
    this.musicVol = 0.7;
    this.sfxVol = 0.8;
    this.lastAlarm = 0;
    this.throttle = 0;
  }

  unlock() {
    if (this.ready) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.gain.value = this.musicVol;
      this.music.connect(this.master);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = this.sfxVol;
      this.sfx.connect(this.master);
      this.noiseBuf = this.makeNoise();
      this.buildAmbient();
      this.buildThruster();
      this.ready = true;
    } catch { this.ready = false; }
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
    return buf;
  }

  buildAmbient() {
    const c = this.ctx;
    this.oceanSrc = c.createBufferSource();
    this.oceanSrc.buffer = this.noiseBuf;
    this.oceanSrc.loop = true;
    this.oceanFilter = c.createBiquadFilter();
    this.oceanFilter.type = 'lowpass';
    this.oceanFilter.frequency.value = 380;
    this.oceanGain = c.createGain();
    this.oceanGain.gain.value = 0.16;
    this.oceanSrc.connect(this.oceanFilter).connect(this.oceanGain).connect(this.music);
    this.oceanSrc.start();

    const lfo = c.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(this.oceanFilter.frequency);
    lfo.start();

    this.droneA = c.createOscillator();
    this.droneA.type = 'sine';
    this.droneA.frequency.value = 110;
    this.droneB = c.createOscillator();
    this.droneB.type = 'sine';
    this.droneB.frequency.value = 165;
    this.droneGain = c.createGain();
    this.droneGain.gain.value = 0.045;
    this.droneA.connect(this.droneGain);
    this.droneB.connect(this.droneGain);
    this.droneGain.connect(this.music);
    this.droneA.start();
    this.droneB.start();

    this.deepOsc = c.createOscillator();
    this.deepOsc.type = 'sine';
    this.deepOsc.frequency.value = 30;
    this.deepGain = c.createGain();
    this.deepGain.gain.value = 0;
    this.deepOsc.connect(this.deepGain).connect(this.music);
    this.deepOsc.start();
    const deepLfo = c.createOscillator();
    deepLfo.frequency.value = 0.05;
    const deepLfoGain = c.createGain();
    deepLfoGain.gain.value = 0.02;
    deepLfo.connect(deepLfoGain).connect(this.deepGain.gain);
    deepLfo.start();
  }

  buildThruster() {
    const c = this.ctx;
    this.thrSrc = c.createBufferSource();
    this.thrSrc.buffer = this.noiseBuf;
    this.thrSrc.loop = true;
    this.thrFilter = c.createBiquadFilter();
    this.thrFilter.type = 'bandpass';
    this.thrFilter.frequency.value = 320;
    this.thrFilter.Q.value = 1.2;
    this.thrGain = c.createGain();
    this.thrGain.gain.value = 0;
    this.thrSrc.connect(this.thrFilter).connect(this.thrGain).connect(this.sfx);
    this.thrSrc.start();
  }

  setBiome(freq, depthM) {
    if (!this.ready) return;
    const bucket = Math.round(depthM / 80);
    if (this.lastFreq === freq && this.lastBucket === bucket) return;
    this.lastFreq = freq;
    this.lastBucket = bucket;
    const t = this.ctx.currentTime;
    this.droneA.frequency.setTargetAtTime(freq, t, 2.5);
    this.droneB.frequency.setTargetAtTime(freq * 1.5 + 1.5, t, 2.5);
    this.oceanFilter.frequency.setTargetAtTime(clamp(420 - depthM * 0.09, 120, 420), t, 2);
    this.oceanGain.gain.setTargetAtTime(clamp(0.18 - depthM * 0.00003, 0.06, 0.18), t, 2);
    this.deepGain.gain.setTargetAtTime(depthM > 1400 ? 0.05 : 0, t, 3);
  }

  setThrottle(v) {
    if (!this.ready) return;
    if (Math.abs(v - this.throttle) < 0.04) return;
    this.throttle = v;
    const t = this.ctx.currentTime;
    this.thrGain.gain.setTargetAtTime(v * 0.14, t, 0.08);
    this.thrFilter.frequency.setTargetAtTime(280 + v * 520, t, 0.1);
  }

  setVolumes(music, sfx) {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (!this.ready) return;
    this.music.gain.setTargetAtTime(music, this.ctx.currentTime, 0.1);
    this.sfx.gain.setTargetAtTime(sfx, this.ctx.currentTime, 0.1);
  }

  suspend() { if (this.ready && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
  resume() { if (this.ready && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }

  blip(freq, dur, type = 'sine', gain = 0.15, sweepTo = null, delay = 0) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (sweepTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, sweepTo), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noiseBurst(dur, freq, gain = 0.2, type = 'lowpass') {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t);
    s.stop(t + dur + 0.05);
  }

  ping() { this.blip(880, 0.5, 'sine', 0.16, 440); this.blip(660, 0.4, 'sine', 0.06, 330, 0.28); }
  collect() { this.blip(660, 0.12, 'triangle', 0.14, 990); this.blip(990, 0.1, 'sine', 0.08, 1320, 0.07); }
  damage() { this.noiseBurst(0.25, 220, 0.3); this.blip(90, 0.22, 'sine', 0.25, 45); }
  bubble() { this.blip(280 + Math.random() * 200, 0.08, 'sine', 0.035, 620); }
  denied() { this.blip(220, 0.12, 'square', 0.06, 180); }
  click() { this.blip(1200, 0.035, 'sine', 0.05); }
  craft() { [523, 659, 784].forEach((f, i) => this.blip(f, 0.16, 'triangle', 0.1, null, i * 0.08)); }
  mission() { this.blip(659, 0.18, 'sine', 0.12); this.blip(880, 0.3, 'sine', 0.12, null, 0.14); }
  dock() { this.blip(120, 0.2, 'sine', 0.2, 70); this.noiseBurst(0.5, 900, 0.08, 'highpass'); }
  scan() { this.blip(1400, 0.08, 'sine', 0.06, 1800); }
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.5, 'sine', 0.1, null, i * 0.18)); }

  alarm() {
    if (!this.ready) return;
    const now = performance.now();
    if (now - this.lastAlarm < 1300) return;
    this.lastAlarm = now;
    this.blip(440, 0.14, 'square', 0.05);
    this.blip(440, 0.14, 'square', 0.05, null, 0.24);
  }

  roar() {
    if (!this.ready) return;
    this.blip(130, 1.1, 'sawtooth', 0.12, 42);
    this.noiseBurst(0.9, 300, 0.12);
  }

  moan() {
    if (!this.ready) return;
    this.blip(40, 3.2, 'sine', 0.14, 29);
    this.blip(60, 2.6, 'sine', 0.06, 44, 0.4);
  }

  creatureCall() { this.blip(300 + Math.random() * 240, 0.4, 'sine', 0.04, 140); }
}