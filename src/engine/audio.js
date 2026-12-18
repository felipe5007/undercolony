// Audio procedural mínimo (Web Audio, sin archivos):
// zumbido grave del subsuelo + pequeños "clics" de tarsos al caminar.
// Se inicia sólo tras una interacción del usuario (requisito de los navegadores).

export class AmbientAudio {
  constructor() { this.ctx = null; this.muted = false; this.stepAcc = 0; }

  start() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(ctx.destination);
      // ruido marrón filtrado
      const len = ctx.sampleRate * 4;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
      const g = ctx.createGain(); g.gain.value = 0.35;
      src.connect(lp).connect(g).connect(this.master); src.start();
      this.clickBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.012), ctx.sampleRate);
      const cd = this.clickBuf.getChannelData(0);
      for (let i = 0; i < cd.length; i++) cd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / cd.length, 3);
    } catch (e) { this.ctx = null; }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  // speed: mm/s del jugador
  update(dt, speed) {
    if (!this.ctx || this.muted || speed < 0.5) return;
    this.stepAcc += dt * speed * 1.4;
    if (this.stepAcc > 1) {
      this.stepAcc = 0;
      const s = this.ctx.createBufferSource(); s.buffer = this.clickBuf;
      const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500 + Math.random() * 2500;
      const g = this.ctx.createGain(); g.gain.value = 0.05 + Math.random() * 0.04;
      s.connect(hp).connect(g).connect(this.master); s.start();
    }
  }

  cue(freq = 600, dur = 0.15, vol = 0.08) {
    if (!this.ctx || this.muted) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    o.connect(g).connect(this.master); o.start(); o.stop(this.ctx.currentTime + dur);
  }
}
