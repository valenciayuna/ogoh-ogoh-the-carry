// Tiny synthesized gamelan-flavoured audio: metallophone plucks, kendang
// drum, gong, crowd cheer swells. No audio files. Starts on first user
// gesture (browser autoplay rules); M or the speaker button mutes.
export class ParadeAudio {
  constructor() {
    this.ctx = null; this.master = null; this.muted = false;
    this.step = 0; this.nextNoteTime = 0; this.playing = false;
    this.intensity = 0.6; // raised during spins / finale
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
  }
  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }
  tone(freq, t, dur, vol, type = 'sine', harmonic = 2.76) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    o2.type = 'sine'; o2.frequency.value = freq * harmonic;
    const g2 = this.ctx.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.master);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  noise(t, dur, vol, filterFreq, type = 'bandpass') {
    if (!this.ctx) return;
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = filterFreq; f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }
  // Called every frame while playing; schedules 8th notes at 138 bpm.
  update() {
    if (!this.ctx || !this.playing) return;
    const spb = 60 / 138 / 2;
    if (this.nextNoteTime < this.ctx.currentTime) this.nextNoteTime = this.ctx.currentTime + 0.05;
    const scale = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33]; // D E G A C D
    const melody = [2, 3, 4, 3, 2, 1, 2, 0, 2, 3, 5, 4, 3, 2, 1, 2];
    while (this.nextNoteTime < this.ctx.currentTime + 0.18) {
      const t = this.nextNoteTime, s = this.step % 16;
      this.tone(scale[melody[s]], t, 0.5, 0.10 * this.intensity + 0.04);
      if (s % 2 === 0) this.tone(scale[melody[s]] / 2, t, 0.7, 0.07);
      if (s === 0 || s === 8) this.drum(t, 0.22);            // kendang low
      if (s === 4 || s === 12) this.drum(t, 0.13, true);     // kendang slap
      if (s === 0 && (this.step / 16 | 0) % 2 === 0) this.tone(98, t, 2.6, 0.16, 'sine', 1.5); // gong
      this.step++; this.nextNoteTime += spb;
    }
  }
  drum(t, vol, slap = false) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(slap ? 320 : 150, t);
    o.frequency.exponentialRampToValueAtTime(slap ? 180 : 72, t + 0.16);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + 0.3);
    if (slap) this.noise(t, 0.07, 0.06, 2400, 'highpass');
  }
  cheer(big = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noise(t, big ? 1.6 : 0.9, big ? 0.20 : 0.11, 1100);
    this.noise(t + 0.08, big ? 1.3 : 0.7, 0.08, 1800);
    if (big) [523.25, 659.25, 783.99].forEach((f, i) => this.tone(f, t + i * 0.09, 0.8, 0.12));
  }
  thud() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.drum(t, 0.4);
    this.noise(t, 0.25, 0.12, 300, 'lowpass');
  }
  // Carrier chant: leader call (rising tone) then team answer (drum+voices).
  chantCall() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(440, t, 0.35, 0.14, 'triangle', 2);
    this.tone(587.33, t + 0.16, 0.4, 0.14, 'triangle', 2);
  }
  chantHit(perfect) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.drum(t, perfect ? 0.42 : 0.3);
    this.noise(t, perfect ? 1.1 : 0.7, perfect ? 0.18 : 0.11, 950); // team shout
    if (perfect) [587.33, 739.99, 880].forEach((f, i) => this.tone(f, t + i * 0.07, 0.7, 0.11));
  }
  horn() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const dt of [0, 0.28]) {
      this.tone(392, t + dt, 0.2, 0.10, 'square', 1.01);
      this.tone(493.88, t + dt, 0.2, 0.07, 'square', 1.01);
    }
  }
  shutter() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noise(t, 0.05, 0.16, 5200, 'highpass');
    this.noise(t + 0.09, 0.07, 0.12, 3800, 'highpass');
  }
  scrape() { if (this.ctx) this.noise(this.ctx.currentTime, 0.3, 0.1, 700); }
  whoosh() { if (this.ctx) this.noise(this.ctx.currentTime, 1.4, 0.07, 500); }
  chime(perfect) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    (perfect ? [587.33, 880, 1174.66] : [587.33, 880]).forEach((f, i) =>
      this.tone(f, t + i * 0.1, 1.0, 0.13));
  }
}
