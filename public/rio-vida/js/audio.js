// Som: rádios procedurais (funk, samba, bossa), motor, sirene e efeitos
export const Audio = {
  ctx: null, master: null, radioGain: null, station: 0, enabled: true,
  STATIONS: ['Rádio Baile 150 FM — funk', 'Samba de Raiz 102.7', 'Bossa Nova 98.1', 'Rádio desligado'],
  init() {
    if (this.ctx) return; try {
      const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.8; this.master.connect(this.ctx.destination);
      this.radioGain = this.ctx.createGain(); this.radioGain.gain.value = 0; this.radioGain.connect(this.master);
      this.sfx = this.ctx.createGain(); this.sfx.gain.value = 0.7; this.sfx.connect(this.master);
      const n = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate); const d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
      // motor
      this.eng = this.ctx.createOscillator(); this.eng.type = 'sawtooth'; this.engF = this.ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 400;
      this.engG = this.ctx.createGain(); this.engG.gain.value = 0; this.eng.connect(this.engF).connect(this.engG).connect(this.master); this.eng.start();
      this.eng2 = this.ctx.createOscillator(); this.eng2.type = 'square'; this.eng2.connect(this.engF); this.eng2.start();
      // sirene
      this.sir = this.ctx.createOscillator(); this.sir.type = 'triangle'; this.sirG = this.ctx.createGain(); this.sirG.gain.value = 0;
      this.lfo = this.ctx.createOscillator(); this.lfo.frequency.value = 0.9; const lg = this.ctx.createGain(); lg.gain.value = 260; this.lfo.connect(lg).connect(this.sir.frequency); this.sir.frequency.value = 900;
      this.sir.connect(this.sirG).connect(this.master); this.sir.start(); this.lfo.start();
      this.step = 0; this.next = this.ctx.currentTime + 0.1; setInterval(() => this.schedule(), 25);
    } catch (e) { this.ctx = null; }
  },
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); },
  setEngine(on, speed, max) { if (!this.ctx) return; const t = this.ctx.currentTime; const s = Math.abs(speed) / max; const gear = (s * 4) % 1;
    this.eng.frequency.setTargetAtTime(38 + s * 90 + gear * 40, t, 0.05); this.eng2.frequency.setTargetAtTime(19 + s * 45 + gear * 20, t, 0.05);
    this.engF.frequency.setTargetAtTime(300 + s * 1400, t, 0.1); this.engG.gain.setTargetAtTime(on ? 0.05 + s * 0.06 : 0, t, 0.1); },
  setSiren(v) { if (this.ctx) this.sirG.gain.setTargetAtTime(v * 0.05, this.ctx.currentTime, 0.2); },
  setRadio(on) { if (this.ctx) this.radioGain.gain.setTargetAtTime(on && this.station < 3 ? 0.5 : 0, this.ctx.currentTime, 0.3); },
  // ---- instrumentos ----
  env(node, t, a, d, peak) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); node.connect(g); return g; },
  kick(t, out, v = 1) { const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); this.env(o, t, 0.002, 0.28, 0.9 * v).connect(out); o.start(t); o.stop(t + 0.35); },
  noiseHit(t, out, f, q, d, v, type = 'bandpass') { const s = this.ctx.createBufferSource(); s.buffer = this.noise; const fl = this.ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; s.connect(fl); this.env(fl, t, 0.001, d, v).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05); },
  tone(t, out, f, d, v, type = 'sine', a = 0.005) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; this.env(o, t, a, d, v).connect(out); o.start(t); o.stop(t + a + d + 0.05); },
  schedule() {
    if (!this.ctx || this.station > 2) { if (this.ctx) this.next = this.ctx.currentTime + 0.05; return; }
    const bpm = [130, 104, 124][this.station]; const sp = 60 / bpm / 4;
    while (this.next < this.ctx.currentTime + 0.12) { this.play(this.station, this.step % 32, this.next); this.next += sp; this.step++; }
  },
  play(st, s, t) {
    const o = this.radioGain; const b = s % 16;
    if (st === 0) { // tamborzão
      if ([0, 3, 6, 10].includes(b)) this.kick(t, o, 1);
      if ([4, 12].includes(b)) this.noiseHit(t, o, 1800, 0.8, 0.12, 0.5);
      if ([2, 7, 9, 11, 14].includes(b)) this.tone(t, o, 220 + (b % 3) * 60, 0.08, 0.25, 'triangle');
      if (b % 2 === 0) this.noiseHit(t, o, 9000, 1, 0.03, 0.12, 'highpass');
      const bass = [55, 55, 65.4, 49][Math.floor(s / 8) % 4]; if ([0, 6, 10].includes(b)) this.tone(t, o, bass, 0.3, 0.45, 'sine');
      if (s % 32 === 28) this.tone(t, o, 880, 0.2, 0.15, 'square');
    } else if (st === 1) { // samba
      if (b === 4 || b === 12) this.tone(t, o, b === 12 ? 62 : 70, 0.45, 0.7, 'sine', 0.01);
      if ([0, 2, 3, 6, 8, 10, 11, 14].includes(b)) this.noiseHit(t, o, 5200, 3, 0.04, 0.22);
      if ([0, 3, 7, 10, 13].includes(b)) this.tone(t, o, [0, 7].includes(b) ? 740 : 990, 0.09, 0.12, 'square');
      if (b % 2 === 1) this.noiseHit(t, o, 7000, 1, 0.02, 0.08, 'highpass');
      const ch = [[293.7, 370, 440], [329.6, 415.3, 493.9], [277.2, 349.2, 415.3], [293.7, 370, 440]][Math.floor(s / 16) % 4];
      if ([2, 5, 9, 13].includes(b)) ch.forEach((f) => this.tone(t, o, f, 0.12, 0.07, 'triangle'));
    } else { // bossa
      if ([0, 3, 6, 10, 12].includes(b)) this.noiseHit(t, o, 3000, 4, 0.03, 0.18);
      if (b % 2 === 0) this.noiseHit(t, o, 8000, 0.7, 0.06, 0.05, 'highpass');
      const roots = [[146.8, 220], [130.8, 196], [123.5, 185], [110, 164.8]][Math.floor(s / 16) % 4];
      if (b === 0 || b === 8) roots.forEach((f, i) => this.tone(t, o, f / (i ? 1 : 2), 0.55, 0.22, 'sine', 0.01));
      const chord = [[349.2, 440, 523.3, 659.3], [329.6, 392, 493.9, 587.3], [311.1, 370, 466.2, 554.4], [293.7, 349.2, 440, 523.3]][Math.floor(s / 16) % 4];
      if ([2, 7, 11].includes(b)) chord.forEach((f) => this.tone(t, o, f, 0.5, 0.045, 'triangle', 0.02));
    }
  },
  shot() { if (!this.ctx) return; const t = this.ctx.currentTime; this.noiseHit(t, this.sfx, 1200, 0.5, 0.18, 0.9, 'lowpass'); this.kick(t, this.sfx, 0.5); },
  punch() { if (!this.ctx) return; const t = this.ctx.currentTime; this.noiseHit(t, this.sfx, 600, 1, 0.08, 0.6, 'lowpass'); },
  crash(v = 1) { if (!this.ctx) return; const t = this.ctx.currentTime; this.noiseHit(t, this.sfx, 400, 0.6, 0.4, 0.8 * v, 'lowpass'); this.noiseHit(t, this.sfx, 3000, 2, 0.25, 0.3 * v); },
  cash() { if (!this.ctx) return; const t = this.ctx.currentTime; this.tone(t, this.sfx, 1318, 0.12, 0.25, 'square'); this.tone(t + 0.1, this.sfx, 1760, 0.3, 0.25, 'square'); },
  horn() { if (!this.ctx) return; const t = this.ctx.currentTime; this.tone(t, this.sfx, 410, 0.35, 0.18, 'square'); this.tone(t, this.sfx, 520, 0.35, 0.12, 'square'); },
  fanfare() { if (!this.ctx) return; const t = this.ctx.currentTime; [523, 659, 784, 1047].forEach((f, i) => this.tone(t + i * 0.12, this.sfx, f, 0.35, 0.2, 'triangle')); },
};
