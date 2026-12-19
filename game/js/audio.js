'use strict';
/* audio.js — all sound is synthesised with WebAudio: engine (pitch follows
   throttle), wind noise (follows airspeed), ring chime arpeggio, star
   sparkle, stall horn, touchdown thump, crash crunch, fanfare. No files.
   Browsers require a user gesture, so the context starts lazily. */
window.AR = window.AR || {};

AR.Audio = {
  ctx: null, master: null, engineOsc: null, engineOsc2: null, engineGain: null,
  windSrc: null, windGain: null, windFilter: null, muted: false, started: false,

  ensure: function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
      this._startEngine();
      this._startWind();
      this.started = true;
      return true;
    } catch (e) { return false; }
  },

  _startEngine: function () {
    const ctx = this.ctx;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520; filter.Q.value = 2.2;
    this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 62;
    this.engineOsc2 = ctx.createOscillator(); this.engineOsc2.type = 'square'; this.engineOsc2.frequency.value = 31;
    const g2 = ctx.createGain(); g2.gain.value = 0.55;
    this.engineOsc.connect(filter);
    this.engineOsc2.connect(g2); g2.connect(filter);
    filter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.engineFilter = filter;
    this.engineOsc.start(); this.engineOsc2.start();
  },

  _startWind: function () {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { // pinkish noise
      const white = Math.random() * 2 - 1;
      last = last * 0.86 + white * 0.14;
      data[i] = last * 2.6;
    }
    this.windSrc = ctx.createBufferSource();
    this.windSrc.buffer = buffer; this.windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 620; this.windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    this.windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    this.windSrc.start();
  },

  /* Called every frame while flying. */
  update: function (throttle, speedKt, airborne, boost) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + throttle * 118 + (boost ? 26 : 0);
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(rpm * 0.5 + 1.5, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(380 + throttle * 980, t, 0.1);
    this.engineGain.gain.setTargetAtTime(airborne || throttle > 0.02 ? 0.045 + throttle * 0.085 : 0.012, t, 0.12);
    const wind = AR.clamp((speedKt - 28) / 150, 0, 1);
    this.windGain.gain.setTargetAtTime(wind * wind * 0.16, t, 0.18);
    this.windFilter.frequency.setTargetAtTime(420 + speedKt * 5.2, t, 0.2);
  },

  idle: function () {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0.0, t, 0.25);
    this.windGain.gain.setTargetAtTime(0.0, t, 0.25);
  },

  toggleMute: function () {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  },

  _tone: function (freq, at, dur, type, vol, slideTo) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + at;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.16, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  },

  _noiseBurst: function (at, dur, vol, freq) {
    if (!this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + at;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900;
    const g = ctx.createGain(); g.gain.value = vol || 0.3;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  },

  ringChime: function (combo) {
    const base = 659.25 * Math.pow(2, Math.min(combo, 8) / 12);
    this._tone(base, 0, 0.34, 'sine', 0.2);
    this._tone(base * 1.25, 0.07, 0.34, 'sine', 0.18);
    this._tone(base * 1.5, 0.14, 0.44, 'sine', 0.18);
    this._tone(base * 2, 0.21, 0.55, 'triangle', 0.14);
  },
  starSparkle: function () {
    this._tone(1318.5, 0, 0.22, 'triangle', 0.14);
    this._tone(1760, 0.06, 0.3, 'triangle', 0.12);
    this._tone(2637, 0.12, 0.36, 'sine', 0.08);
  },
  missBuzz: function () {
    this._tone(196, 0, 0.28, 'square', 0.07, 147);
  },
  stallHorn: function () {
    this._tone(880, 0, 0.16, 'square', 0.055);
    this._tone(880, 0.2, 0.16, 'square', 0.055);
  },
  gearClunk: function () {
    this._noiseBurst(0, 0.14, 0.22, 520);
    this._tone(98, 0, 0.18, 'sine', 0.2, 62);
  },
  birdHit: function () {
    this._noiseBurst(0, 0.22, 0.32, 1600);
    this._tone(740, 0, 0.2, 'square', 0.08, 320);
  },
  touchdown: function (hard) {
    this._noiseBurst(0, hard ? 0.4 : 0.24, hard ? 0.5 : 0.3, hard ? 700 : 480);
    this._tone(hard ? 74 : 92, 0, 0.34, 'sine', 0.34, 44);
    if (hard) this._tone(1180, 0.03, 0.3, 'square', 0.06, 620);
  },
  crash: function () {
    this._noiseBurst(0, 0.85, 0.62, 620);
    this._noiseBurst(0.12, 0.6, 0.4, 320);
    this._tone(66, 0, 0.8, 'sawtooth', 0.22, 30);
  },
  fanfare: function (grade) {
    const notes = grade === 'S' || grade === 'A'
      ? [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5]
      : [392, 523.25, 659.25, 783.99];
    notes.forEach(function (f, i) {
      AR.Audio._tone(f, i * 0.13, 0.5, 'triangle', 0.17);
      AR.Audio._tone(f / 2, i * 0.13, 0.5, 'sine', 0.1);
    });
  },
  click: function () { this._tone(840, 0, 0.07, 'triangle', 0.09); },
};
