// Procedural lo-fi Eastern-European post-punk / coldwave engine (Web Audio API):
// fretless driving bass, gated-reverb snare, chorus-drenched guitar arpeggio + synth lead,
// tape hiss and wow/flutter. Also: cockpit SFX, real-time FFT + bass-transient detection,
// and drag-and-drop track override.

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// E minor: i – VI – III – VII
const CHORDS = {
  war:   [{ r: 40, t: [64, 67, 71] }, { r: 36, t: [64, 67, 72] }, { r: 43, t: [62, 67, 71] }, { r: 38, t: [62, 66, 69] }],
  peace: [{ r: 43, t: [62, 67, 71] }, { r: 38, t: [62, 66, 69] }, { r: 40, t: [64, 67, 71] }, { r: 36, t: [64, 67, 72] }],
};
const BASS = [0, 0, 0, 12, 0, 0, 7, 5];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
const LEAD = [
  [[0, 71, 3], [3, 67, 3], [6, 64, 2], [8, 66, 2], [10, 67, 4], [14, 66, 2]],
  [[0, 64, 3], [3, 67, 3], [6, 72, 4], [10, 71, 2], [12, 67, 4]],
  [[0, 74, 3], [3, 71, 3], [6, 67, 2], [8, 69, 2], [10, 71, 4], [14, 69, 2]],
  [[0, 66, 4], [4, 69, 4], [8, 74, 3], [11, 72, 3], [14, 69, 2]],
];

export class PostPunkSynth {
  constructor() {
    this.ctx = null;
    this.mood = 'silent';
    this.vol = { master: 0.85, music: 0.85, sfx: 0.9 };   // user volumes, 0..1
    this.scene = null;         // what is on screen right now ('talk' | 'tense' | 'drift' | 'boss'), set every frame by the game
    this.pick = 'auto';        // music choice: 'auto' follows the story, or 'war' | 'boss' | 'talk' | 'tense' | 'drift' | 'truth' | 'peace' | 'off' | 'file'
    this._volDirty = true;
    this.custom = null;
    this.bpm = 148;
    this.levels = { bass: 0, hit: 0, avg: 0, newHit: false };
    this.fft = new Uint8Array(512);
    this.wave = new Uint8Array(1024);
    this._hitCd = 0;
  }

  get stepDur() { return 60 / this.bpm / 4; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = C.createGain(); this.master.gain.value = 0.85;
    const comp = C.createDynamicsCompressor();
    this.an = C.createAnalyser(); this.an.fftSize = 1024; this.an.smoothingTimeConstant = 0.35;
    this.an.minDecibels = -85; this.an.maxDecibels = -6;   // headroom so bass transients don't clip the FFT
    this.master.connect(comp); comp.connect(this.an); this.an.connect(C.destination);

    // music bus -> tape wow/flutter (modulated delay) -> master
    this.music = C.createGain(); this.music.gain.value = 0.85;
    const tape = C.createDelay(0.1); tape.delayTime.value = 0.03;
    this._lfo(0.55, 0.0017, tape.delayTime);
    this._lfo(6.3, 0.00028, tape.delayTime);
    const tapeLP = this.tapeLP = C.createBiquadFilter(); tapeLP.type = 'lowpass'; tapeLP.frequency.value = 7200;
    this.music.connect(tape); tape.connect(tapeLP); tapeLP.connect(this.master);
    this.sfx = C.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);

    // noise source material
    const nb = this.noiseBuf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate);
    const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // hall reverb + gated snare reverb
    this.rev = C.createConvolver(); this.rev.buffer = this._impulse(2.4, 2.6);
    const revOut = C.createGain(); revOut.gain.value = 0.4; this.rev.connect(revOut); revOut.connect(this.music);
    this.gRev = C.createConvolver(); this.gRev.buffer = this._impulse(1.0, 0.6);
    this.gate = C.createGain(); this.gate.gain.value = 0;
    this.gRev.connect(this.gate); this.gate.connect(this.music);

    // chorus + echo chain for guitar/lead
    this.leadIn = C.createGain();
    const leadOut = C.createGain(); leadOut.gain.value = 0.8;
    this.leadIn.connect(leadOut);
    for (const [dt, rate, depth] of [[0.017, 0.7, 0.004], [0.026, 1.13, 0.005]]) {
      const dl = C.createDelay(0.1); dl.delayTime.value = dt; this._lfo(rate, depth, dl.delayTime);
      const g = C.createGain(); g.gain.value = 0.7; this.leadIn.connect(dl); dl.connect(g); g.connect(leadOut);
    }
    const echo = C.createDelay(1); echo.delayTime.value = this.stepDur * 3;
    const fb = C.createGain(); fb.gain.value = 0.36; const eg = C.createGain(); eg.gain.value = 0.45;
    leadOut.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(eg); eg.connect(this.music);
    const rs = C.createGain(); rs.gain.value = 0.5; leadOut.connect(rs); rs.connect(this.rev);
    leadOut.connect(this.music);

    // tape hiss
    const hiss = this._loopNoise(); const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
    const hg = C.createGain(); hg.gain.value = 0.014; hiss.connect(hp); hp.connect(hg); hg.connect(this.master);
    // RCS gas hiss (continuous, gain-controlled)
    const rn = this._loopNoise(); const rb = C.createBiquadFilter(); rb.type = 'bandpass'; rb.frequency.value = 2100; rb.Q.value = 0.6;
    this.rcsGain = C.createGain(); this.rcsGain.gain.value = 0; rn.connect(rb); rb.connect(this.rcsGain); this.rcsGain.connect(this.sfx);
    // Nixie / HV transformer hum
    this.humGain = C.createGain(); this.humGain.gain.value = 0;
    const hl = C.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 420;
    for (const f of [100, 200.6]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(hl); o.start(); }
    hl.connect(this.humGain); this.humGain.connect(this.sfx);

    this._next = C.currentTime + 0.1; this._step = 0;
    this._timer = setInterval(() => this._sched(), 40);
  }

  _lfo(rate, depth, param) {
    const C = this.ctx, o = C.createOscillator(), g = C.createGain();
    o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start();
  }
  _loopNoise() { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.start(); return s; }
  _impulse(dur, decay) {
    const C = this.ctx, n = Math.floor(C.sampleRate * dur), b = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }

  setMood(m) { this.mood = m; }
  // the mood actually sounding: the player's pick overrides the story's
  // On 'auto' the story sets the broad mood; while that mood is the fighting one, what is actually
  // on screen refines it: quiet for the bus talk, a heartbeat for a vote, drifting for salvage, harder for a boss.
  eff() { return this.pick === 'auto' ? (this.mood === 'war' && this.scene ? this.scene : this.mood) : (this.pick === 'off' || this.pick === 'file') ? 'silent' : this.pick; }
  setVol(kind, v) { this.vol[kind] = Math.max(0, Math.min(1, v)); this._volDirty = true; }
  // choose what plays; anything but 'file' stops a loaded track
  setPick(p) {
    this.pick = p;
    if (p !== 'file' && this.custom) { try { this.custom.stop(); } catch (e) { /* already stopped */ } this.custom = null; }
  }
  // Called every frame. Besides the user's volumes this gives each kind of scene its own room: on the
  // bus the music is heard from down the corridor (duller, quieter), a vote closes the door further,
  // and going back to the cockpit opens it up again. The change glides over about a second, which is
  // also what joins one piece to the next.
  applyVol() {
    if (!this.ctx) return;
    const m = this.eff(), room = m === 'talk' ? [2600, 0.72] : m === 'tense' ? [1900, 0.8] : m === 'drift' ? [4200, 0.9] : [7200, 1];
    if (this._room !== m || this._volDirty) {
      const t = this.ctx.currentTime;
      this.tapeLP.frequency.setTargetAtTime(room[0], t, 0.35); this.music.gain.setTargetAtTime(this.vol.music * room[1], t, 0.35);
      this._room = m;
    }
    if (!this._volDirty) return;
    this.master.gain.value = this.vol.master; this.sfx.gain.value = this.vol.sfx; this._volDirty = false;
  }

  // ---------- sequencer ----------
  _sched() {
    const C = this.ctx;
    if (C.state !== 'running') return;
    if (this._next < C.currentTime - 0.3) this._next = C.currentTime + 0.05;
    while (this._next < C.currentTime + 0.16) {
      if (!this.custom && this.eff() !== 'silent') this._playStep(this._step, this._next);
      this._next += this.stepDur;
      this._step = (this._step + 1) % 128;
    }
  }

  _playStep(s, t) {
    const bar = Math.floor(s / 16) % 8, st = s % 16, sd = this.stepDur, mood = this.eff();
    const ch = (mood === 'peace' ? CHORDS.peace : CHORDS.war)[bar % 4];
    if (mood === 'war') {
      if (st === 0 || st === 8 || (st === 10 && bar % 2 === 1)) this._kick(t);
      if (st === 4 || st === 12) this._snare(t);
      if (st % 2 === 0) this._hat(t, st % 4 === 2);
      if (st % 2 === 0) { this._bass(t, ch.r + BASS[st / 2], sd * 1.9, 0.5); this._arp(t, ch.t[ARP[st / 2]] , 0.11); }
      if (bar >= 4) for (const [ls, m, len] of LEAD[bar % 4]) if (ls === st) this._lead(t, m, len * sd, 0.1);
    } else if (mood === 'boss') {
      // the same song with its foot down: four on the floor, sixteenth hats, octave bass, the lead never rests
      if (st % 4 === 0) this._kick(t);
      if (st === 4 || st === 12) this._snare(t);
      this._hat(t, st % 4 === 2, st % 2 ? 0.05 : undefined);
      this._bass(t, ch.r + (st % 2 ? 12 : 0) + (st === 14 ? 7 : 0), sd * 0.95, 0.4);
      if (st % 2 === 0) this._arp(t, ch.t[ARP[st / 2]] + (bar >= 4 ? 12 : 0), 0.1);
      for (const [ls, m, len] of LEAD[bar % 4]) if (ls === st) this._lead(t, m + (bar % 8 >= 6 ? 12 : 0), len * sd, 0.1);
    } else if (mood === 'talk') {
      // the watch room: no drums. A warm pad, a soft bass note per bar, a few unhurried keys, and
      // every other four bars a bell picks out a tune over the top.
      const cp = CHORDS.peace[bar % 4];
      if (st === 0) { this._pad(t, cp.t, sd * 16, 0.042); this._bass(t, cp.r + 12, sd * 9, 0.15); }
      const kp = bar % 2 ? [[0, 2], [6, 1], [10, 0], [14, 1]] : [[0, 0], [4, 1], [8, 2], [12, 1]];
      for (const [ks, ki] of kp) if (ks === st) this._keys(t, cp.t[ki], 0.085);
      if (st === 4 || st === 12) this._hat(t, false, 0.022);
      if (bar >= 4) for (const [bs, bi] of [[2, 2], [8, 0], [11, 1]]) if (bs === st && (bar + bs) % 3 !== 0) this._bell(t, cp.t[bi] + 12, 0.05);
    } else if (mood === 'tense') {
      // a vote: a held low note, a slow heartbeat, and two notes a semitone apart that will not resolve
      if (st === 0) { this._bass(t, ch.r, sd * 15, 0.3); this._pad(t, [ch.t[0], ch.t[0] + 7], sd * 16, 0.03); }
      if (st % 8 === 0) this._kick(t, 0.36); if (st % 8 === 3) this._kick(t, 0.2);
      if (st % 4 === 2) this._hat(t, false, 0.028);
      if (st === 4) this._keys(t, ch.t[0] + 12, 0.06); if (st === 12) this._keys(t, ch.t[0] + (bar % 2 ? 13 : 10), 0.05);
    } else if (mood === 'drift') {
      // salvage: nothing keeps time. A slow swell every two bars and bells falling where they like.
      const cd = CHORDS.war[(bar >> 1) % 4];
      if (st === 0 && bar % 2 === 0) { this._pad(t, cd.t, sd * 32, 0.055); this._bass(t, cd.r, sd * 30, 0.2); }
      if ((s * 7 + bar * 5) % 13 === 0) this._bell(t, cd.t[(s >> 2) % 3] + (s % 3 === 0 ? 12 : 0), 0.07);
      if (st === 8 && bar % 4 === 3) this._keys(t, cd.t[1] - 12, 0.07);
    } else if (mood === 'truth') {
      if (st === 0) { this._bass(t, ch.r, sd * 15, 0.42); this._pad(t, ch.t, sd * 16, 0.05); }
      if (st % 4 === 0) this._arp(t, ch.t[ARP[st / 4]], 0.08);
      if (st === 8 && bar % 2 === 1) this._kick(t, 0.5);
      if (bar >= 4) for (const [ls, m, len] of LEAD[bar % 4]) if (ls === st && ls % 6 === 0) this._lead(t, m, len * sd * 2, 0.06);
    } else if (mood === 'peace') {
      if (st === 0) this._pad(t, ch.t, sd * 16, 0.07);
      if (st % 4 === 0) this._arp(t, ch.t[ARP[st / 4]] + (st === 12 ? 12 : 0), 0.1);
      if (st === 0) this._bass(t, ch.r + 12, sd * 14, 0.22);
    }
  }

  _bass(t, m, dur, vol) {
    const C = this.ctx, o = C.createOscillator(), o2 = C.createOscillator(), f = C.createBiquadFilter(), g = C.createGain();
    o.type = 'sawtooth'; o2.type = 'sine';
    const fr = mtof(m), pf = mtof(this._lastBass ?? m);
    for (const x of [o, o2]) { x.frequency.setValueAtTime(pf, t); x.frequency.exponentialRampToValueAtTime(fr, t + 0.05); } // fretless glide
    f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(300, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.setTargetAtTime(vol * 0.6, t + 0.02, 0.06); g.gain.setTargetAtTime(0, t + dur * 0.85, 0.02);
    o.connect(f); f.connect(g); o2.connect(g); g.connect(this.music);
    o.start(t); o2.start(t); o.stop(t + dur + 0.2); o2.stop(t + dur + 0.2);
    this._lastBass = m;
  }
  _kick(t, vol = 0.95) {
    const C = this.ctx, o = C.createOscillator(), g = C.createGain();
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.3);
  }
  _noise(t, dur, type, freq, q, vol, dest) {
    const C = this.ctx, s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.music);
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
    return { s, f, g };
  }
  _snare(t) {
    const n = this._noise(t, 0.16, 'bandpass', 1900, 0.8, 0.5);
    n.g.connect(this.gRev);
    // gated reverb: tail held wide open, then slammed shut
    const G = this.gate.gain;
    G.cancelScheduledValues(t); G.setValueAtTime(0.6, t); G.setValueAtTime(0.6, t + 0.2); G.linearRampToValueAtTime(0, t + 0.24);
    const C = this.ctx, o = C.createOscillator(), g = C.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 0.12);
  }
  _hat(t, open, vol) { this._noise(t, open ? 0.12 : 0.035, 'highpass', 7600, 0.5, vol ?? (open ? 0.13 : 0.09)); }
  // soft electric-piano note: a triangle with a quiet octave, rounded off, into the hall
  _keys(t, m, vol) {
    const C = this.ctx, f = C.createBiquadFilter(), g = C.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    for (const [type, mul, lv] of [['triangle', 1, 1], ['sine', 2, 0.3]]) { const o = C.createOscillator(), og = C.createGain(); o.type = type; o.frequency.value = mtof(m) * mul; og.gain.value = lv; o.connect(og); og.connect(f); o.start(t); o.stop(t + 1.4); }
    f.connect(g); g.connect(this.music); g.connect(this.rev);
  }
  // a small bell: a sine and an inharmonic partial, long tail, through the chorus and the echo
  _bell(t, m, vol) {
    const C = this.ctx, g = C.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    for (const [mul, lv] of [[1, 1], [2.76, 0.28], [5.4, 0.1]]) { const o = C.createOscillator(), og = C.createGain(); o.type = 'sine'; o.frequency.value = mtof(m) * mul; og.gain.value = lv; o.connect(og); og.connect(g); o.start(t); o.stop(t + 2.3); }
    g.connect(this.leadIn);
  }
  _arp(t, m, vol) {
    const C = this.ctx, f = C.createBiquadFilter(), g = C.createGain();
    f.type = 'lowpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.3);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    for (const [type, det, lv] of [['triangle', -6, 1], ['square', 7, 0.25]]) {
      const o = C.createOscillator(), og = C.createGain(); o.type = type; o.frequency.value = mtof(m); o.detune.value = det; og.gain.value = lv;
      o.connect(og); og.connect(f); o.start(t); o.stop(t + 0.5);
    }
    f.connect(g); g.connect(this.leadIn);
  }
  _lead(t, m, dur, vol) {
    const C = this.ctx, f = C.createBiquadFilter(), g = C.createGain();
    f.type = 'lowpass'; f.frequency.value = 2100; f.Q.value = 1.5;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.setTargetAtTime(0, t + dur * 0.8, 0.07);
    for (const det of [-9, 9]) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.5); }
    f.connect(g); g.connect(this.leadIn);
  }
  _pad(t, tones, dur, vol) {
    const C = this.ctx, f = C.createBiquadFilter(), g = C.createGain();
    f.type = 'lowpass'; f.frequency.value = 800;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.3); g.gain.linearRampToValueAtTime(0, t + dur * 1.1);
    for (const m of tones) { const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m - 12); o.detune.value = (Math.random() - 0.5) * 16; o.connect(f); o.start(t); o.stop(t + dur * 1.15); }
    f.connect(g); g.connect(this.music); g.connect(this.rev);
  }

  // ---------- analysis ----------
  update(dt) {
    const L = this.levels;
    L.newHit = false;
    if (!this.ctx) return L;
    this.an.getByteFrequencyData(this.fft);
    this.an.getByteTimeDomainData(this.wave);
    let b = 0; for (let i = 1; i <= 4; i++) b += this.fft[i];
    b /= 4 * 255;
    this._hitCd -= dt;
    // onset detector: low-band level jumping above its running average (FFT bytes are dB-scaled)
    if (b > L.avg + 0.03 && b > 0.25 && this._hitCd <= 0) { L.hit = 1; L.newHit = true; this._hitCd = 0.16; }
    else L.hit *= Math.exp(-dt * 9);
    L.avg += (b - L.avg) * Math.min(1, dt * 5);
    L.bass = b;
    return L;
  }

  // ---------- custom track (drag & drop) ----------
  async loadFile(file) {
    this.start();
    const buf = await this.ctx.decodeAudioData(await file.arrayBuffer());
    if (this.custom) this.custom.stop();
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const g = this.ctx.createGain(); g.gain.value = 0.9; s.connect(g); g.connect(this.music);
    s.start(); this.custom = s; this.pick = 'file';
    return file.name;
  }

  // ---------- SFX ----------
  _ok() { return this.ctx && this.ctx.state === 'running'; }
  _tone(type, f0, f1, dur, vol, dest) {
    const C = this.ctx, t = C.currentTime, o = C.createOscillator(), g = C.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  relay(heavy) {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._noise(t, 0.016, 'highpass', 2200, 0.5, heavy ? 0.9 : 0.5, this.sfx);
    this._tone('sine', heavy ? 70 : 110, heavy ? 38 : 70, heavy ? 0.28 : 0.07, heavy ? 0.95 : 0.4);
    if (heavy) this._noise(t + 0.07, 0.03, 'bandpass', 900, 1, 0.6, this.sfx);
  }
  tick() { if (this._ok()) this._tone('square', 1400, 1100, 0.03, 0.08); }
  // the laser pulse: a hard crack, a falling whine, and the capacitor bank thumping empty
  laser(hit) {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    this._noise(t, 0.035, 'highpass', 3200, 0.7, 0.75, this.sfx);
    this._tone('sawtooth', 3400, 240, 0.2, 0.3); this._tone('square', 1700, 120, 0.16, 0.14);
    this._tone('sine', 150, 42, 0.26, 0.85);
    if (hit) this._noise(t + 0.03, 0.12, 'bandpass', 1500, 1.2, 0.45, this.sfx);
  }
  // capacitor full again
  ready() { if (this._ok()) { this._tone('sine', 660, 990, 0.06, 0.14); this._tone('triangle', 1320, 1980, 0.09, 0.07); } }
  explosion(mag = 0.6) {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    const n = this._noise(t, 0.9, 'lowpass', 900, 0.7, Math.min(1, mag), this.sfx);
    n.f.frequency.exponentialRampToValueAtTime(70, t + 0.8);
    this._tone('sine', 70, 28, 0.6, Math.min(1, mag));
  }
  launch() {
    if (!this._ok()) return; const t = this.ctx.currentTime;
    const n = this._noise(t, 0.28, 'bandpass', 700, 1.2, 0.35, this.sfx);
    n.f.frequency.exponentialRampToValueAtTime(3400, t + 0.25);
  }
  beam() { if (!this._ok()) return; this._tone('sawtooth', 2400, 160, 0.38, 0.3); this._tone('square', 1210, 80, 0.38, 0.16); }
  whine(dur = 1.6) { if (!this._ok()) return; this._tone('sine', 700, 12500, dur, 0.09); this._tone('sawtooth', 50, 100, dur, 0.2); }
  sweep(dur, f0, f1, vol = 0.22) { if (this._ok()) { this._tone('sawtooth', f0, f1, dur, vol); this._tone('square', f0 * 1.51, f1 * 1.49, dur, vol * 0.5); } }
  spark() { if (this._ok()) this._noise(this.ctx.currentTime, 0.03 + Math.random() * 0.05, 'highpass', 4500, 0.5, 0.25, this.sfx); }
  alarm() { if (this._ok()) { this._tone('square', 880, 870, 0.12, 0.13); setTimeout(() => this._ok() && this._tone('square', 660, 650, 0.14, 0.13), 140); } }
  powerOff() { if (this._ok()) { this._tone('sine', 9000, 40, 0.7, 0.18); this.relay(true); } }
  rcs(level) { if (this.ctx) this.rcsGain.gain.setTargetAtTime(level * 0.22, this.ctx.currentTime, 0.03); }
  hum(level) { if (this.ctx) this.humGain.gain.setTargetAtTime(level * 0.02, this.ctx.currentTime, 0.2); }
}
