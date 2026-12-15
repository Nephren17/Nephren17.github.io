// The crew's voices. Nothing here is recorded and nothing comes from anybody else's speech engine: a line of Russian
// text is turned into phones by the rules below, and the phones are played on a small formant synthesiser — a buzzing
// source (the "vocal cords"), four resonators that are moved from vowel to vowel (the "mouth"), and filtered noise for
// the hissing consonants. The result is then squeezed through a model of the station's intercom.
//
//   synth(text, voice)  ->  Float32Array at SR
//
// Text is lower- or upper-case Cyrillic. A '+' goes in front of the stressed vowel of each word (ё is always stressed,
// and a word with one vowel needs no mark). Spell by ear where Russian does not: "сев+одня", "гор+ячево", "што".
export const SR = 22050;

// who sounds like what: pitch (Hz), fs = size of the mouth (formants are multiplied by it), rate = speed,
// range = how much the melody moves (0 = a machine reading a list), breath = air in the voice, tilt = how dull the buzz is
export const VOICES = {
  vostok: { f0: 132, fs: 1.0, rate: 0.94, range: 0.8, breath: 0.06, tilt: 2600 },     // the navigator: the one telling the story
  zarya: { f0: 208, fs: 1.17, rate: 1.1, range: 1.25, breath: 0.05, tilt: 3600 },     // quick, bright, never finishes low
  mira: { f0: 176, fs: 1.13, rate: 0.95, range: 0.55, breath: 0.04, tilt: 3000 },     // level: she is reading it into the record
  vesper: { f0: 158, fs: 1.1, rate: 0.8, range: 0.7, breath: 0.3, tilt: 1900 },       // slow and far away
  sys: { f0: 104, fs: 0.95, rate: 1.0, range: 0, breath: 0, tilt: 3200 },             // the bus: one note
};

// ---- phones. V: vowels [F1, F2, F3]. Consonants are lists of pieces:
//      { d: ms, f: [F1,F2,F3] the mouth shape while it lasts, av: voicing 0..1, an: noise 0..1, nf/nb: where the noise sits (Hz) } ----
const V = { a: [700, 1250, 2500], o: [450, 850, 2500], u: [310, 650, 2400], e: [480, 1850, 2550], i: [270, 2250, 3000], y: [300, 1450, 2350], A: [580, 1300, 2500], I: [340, 2000, 2700] };
const LAB = [250, 900, 2300], DEN = [280, 1700, 2600], VEL = [280, 2000, 2500], PAL = [270, 2200, 3000];
const C = {
  p: [{ d: 70, f: LAB }, { d: 10, f: LAB, an: 0.5, nf: 1000, nb: 1500 }],
  b: [{ d: 55, f: LAB, av: 0.28 }, { d: 8, f: LAB, av: 0.3, an: 0.25, nf: 1000, nb: 1500 }],
  t: [{ d: 65, f: DEN }, { d: 14, f: DEN, an: 0.7, nf: 4500, nb: 2500 }],
  d: [{ d: 50, f: DEN, av: 0.28 }, { d: 10, f: DEN, av: 0.3, an: 0.35, nf: 4500, nb: 2500 }],
  k: [{ d: 65, f: VEL }, { d: 22, f: VEL, an: 0.7, nf: 1900, nb: 900 }],
  g: [{ d: 50, f: VEL, av: 0.28 }, { d: 14, f: VEL, av: 0.3, an: 0.35, nf: 1900, nb: 900 }],
  f: [{ d: 90, f: LAB, an: 0.22, nf: 5500, nb: 6000 }],
  v: [{ d: 60, f: [300, 1000, 2300], av: 0.5, an: 0.08, nf: 5500, nb: 6000 }],
  s: [{ d: 110, f: DEN, an: 0.7, nf: 6500, nb: 2500 }],
  z: [{ d: 80, f: DEN, av: 0.4, an: 0.4, nf: 6500, nb: 2500 }],
  S: [{ d: 115, f: [300, 1500, 2400], an: 0.8, nf: 2800, nb: 1500 }],
  Z: [{ d: 85, f: [300, 1500, 2400], av: 0.4, an: 0.45, nf: 2800, nb: 1500 }],
  H: [{ d: 150, f: PAL, an: 0.8, nf: 4000, nb: 1800 }],
  x: [{ d: 90, f: VEL, an: 0.45, nf: 1600, nb: 1200 }],
  c: [{ d: 55, f: DEN }, { d: 80, f: DEN, an: 0.7, nf: 6500, nb: 2500 }],
  T: [{ d: 50, f: PAL }, { d: 70, f: PAL, an: 0.8, nf: 4000, nb: 1800 }],
  m: [{ d: 70, f: [250, 1000, 2200], av: 0.5 }],
  n: [{ d: 65, f: [250, 1600, 2600], av: 0.5 }],
  l: [{ d: 60, f: [380, 950, 2600], av: 0.7 }],
  r: [{ d: 18, f: [480, 1350, 2200], av: 0.15 }, { d: 24, f: [480, 1350, 2200], av: 0.8 }, { d: 18, f: [480, 1350, 2200], av: 0.15 }, { d: 22, f: [480, 1350, 2200], av: 0.8 }],
  j: [{ d: 55, f: PAL, av: 0.7 }],
};
const VOICELESS = { b: 'p', v: 'f', g: 'k', d: 't', Z: 'S', z: 's' }, UNVOICED = 'ptkfsSHxcT';
const LET = { б: 'b', в: 'v', г: 'g', д: 'd', ж: 'Z', з: 'z', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', п: 'p', р: 'r', с: 's', т: 't', ф: 'f', х: 'x', ц: 'c', ч: 'T', ш: 'S', щ: 'H' };
const PLAIN = { а: 'a', о: 'o', у: 'u', э: 'e', ы: 'y', и: 'i' }, IOT = { я: 'a', ё: 'o', ю: 'u', е: 'e' };
const ALWAYS_HARD = 'ZSc', isV = (ch) => ch in PLAIN || ch in IOT;

// one word -> [{ ph, soft, stress }]
function wordPhones(w) {
  const marks = []; let letters = '';
  for (const ch of w) { if (ch === '+') marks.push(letters.length); else letters += ch; }
  const nV = [...letters].filter(isV).length, out = [];
  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i], prev = letters[i - 1], last = out[out.length - 1];
    if (ch === 'ь') { if (last && !last.vow && !ALWAYS_HARD.includes(last.ph)) last.soft = true; continue; }
    if (ch === 'ъ') continue;
    if (LET[ch]) { out.push({ ph: LET[ch], soft: ch === 'й' || ch === 'ч' || ch === 'щ' }); continue; }
    if (!isV(ch)) continue;
    const stress = ch === 'ё' || nV === 1 || marks.includes(i);
    if (ch in IOT) {
      if (i === 0 || isV(prev) || prev === 'ь' || prev === 'ъ') out.push({ ph: 'j', soft: true });
      else if (last && !last.vow && !ALWAYS_HARD.includes(last.ph)) last.soft = true;
    } else if (ch === 'и' && last && !last.vow && !ALWAYS_HARD.includes(last.ph)) last.soft = true;
    let ph = PLAIN[ch] || IOT[ch];
    const afterSoft = last && (last.soft || last.ph === 'j');
    if (ph === 'i' && last && ALWAYS_HARD.includes(last.ph)) ph = 'y';                        // жи, ши, ци
    if (!stress) ph = ph === 'o' || ph === 'a' ? (afterSoft ? 'I' : 'A') : ph === 'e' ? 'I' : ph === 'i' ? 'I' : ph;   // unstressed vowels fade toward two colours
    out.push({ ph, vow: true, stress });
  }
  // voicing: the end of a word is voiceless, and a consonant takes after the voiceless one that follows it
  for (let i = out.length - 1; i >= 0; i--) { const p = out[i], nx = out[i + 1]; if (p.vow || !VOICELESS[p.ph]) continue; if (!nx || (!nx.vow && UNVOICED.includes(nx.ph))) p.ph = VOICELESS[p.ph]; }
  return out;
}

// text -> pieces on a time line
function plan(text, vo) {
  const segs = [], k = 1 / vo.rate, push = (o) => segs.push({ av: 0, an: 0, nf: 3000, nb: 2000, st: 0, ...o, d: o.d * k / 1000 });
  const toks = text.toLowerCase().match(/[а-яё+]+|[.,!?;:—–-]/g) || [];
  let lastF = V.A;
  toks.forEach((tk, n) => {
    if (/[.,!?;:—–-]/.test(tk)) { if (tk === '-') return; push({ d: tk === ',' || tk === ';' ? 190 : tk === '—' || tk === '–' || tk === ':' ? 260 : 380, f: lastF, pause: tk }); return; }
    const ph = wordPhones(tk);
    ph.forEach((p, i) => {
      if (p.vow) { push({ d: p.stress ? 135 : 72, f: V[p.ph], av: p.stress ? 1 : 0.72, st: p.stress ? 1 : 0, vow: true }); lastF = V[p.ph]; return; }
      for (const piece of C[p.ph]) push({ ...piece, f: p.soft && p.ph !== 'j' ? [piece.f[0], Math.max(piece.f[1], 1900), piece.f[2]] : piece.f });
      const nx = ph[i + 1];
      if (p.soft && p.ph !== 'j' && nx && nx.vow && nx.ph !== 'i' && nx.ph !== 'I') push({ d: 32, f: [290, 2100, 2900], av: 0.8 });     // a soft consonant lets go through a short "y"
      if (p.soft && (p.ph === 't' || p.ph === 'd')) segs[segs.length - (nx && nx.vow && nx.ph !== 'i' && nx.ph !== 'I' ? 2 : 1)].d += 0.02;
    });
    if (toks[n + 1] && !/[.,!?;:—–-]/.test(toks[n + 1])) push({ d: 14, f: lastF });                                                    // the smallest gap between words
  });
  push({ d: 120, f: lastF });
  let t = 0; for (const s of segs) { s.t0 = t; t += s.d; s.t1 = t; }
  return { segs, dur: t };
}

const lerp = (a, b, k) => a + (b - a) * k;
// a value that holds through the middle of its piece and slides to meet its neighbours at the edges
function track(segs, i, t, get, edge) {
  const s = segs[i], e = Math.min(edge, s.d * 0.45), v = get(s);
  if (t < s.t0 + e && i > 0) return lerp((get(segs[i - 1]) + v) / 2, v, (t - s.t0) / e);
  if (t > s.t1 - e && i < segs.length - 1) return lerp(v, (v + get(segs[i + 1])) / 2, (t - (s.t1 - e)) / e);
  return v;
}

export function synth(text, voice = 'vostok', o = {}) {
  const vo = typeof voice === 'string' ? VOICES[voice] : voice, { segs, dur } = plan(text, vo), N = Math.ceil(dur * SR), out = new Float32Array(N);
  // the melody: phrases start high and sink; a stressed vowel lifts it; a full stop drops it, a question mark raises it
  const phr = []; { let a = 0; segs.forEach((s, i) => { if (s.pause && s.pause !== '—' && s.pause !== '–') { phr.push({ a, b: i, end: s.pause }); a = i + 1; } }); if (a < segs.length) phr.push({ a, b: segs.length - 1, end: '.' }); }
  for (const p of phr) { const t0 = segs[p.a].t0, t1 = segs[p.b].t0 || t0 + 0.01; let lastSt = -1; for (let i = p.a; i <= p.b; i++) if (segs[i].st) lastSt = i;
    for (let i = p.a; i <= p.b; i++) { const s = segs[i], k = Math.min(1, (s.t0 - t0) / Math.max(0.2, t1 - t0)); let m = lerp(1.07, 0.9, k) + 0.11 * s.st;
      if (lastSt >= 0 && i >= lastSt) m += p.end === '?' ? 0.3 : p.end === ',' || p.end === ';' || p.end === ':' ? 0.05 : -0.1 - 0.06 * Math.min(1, (i - lastSt) / 3);
      s.pm = 1 + (m - 1) * vo.range; } }
  const R = () => ({ y1: 0, y2: 0, a: 0, b: 0, c: 0 }), set = (r, f, bw) => { r.c = -Math.exp(-2 * Math.PI * bw / SR); r.b = 2 * Math.exp(-Math.PI * bw / SR) * Math.cos(2 * Math.PI * Math.min(f, SR * 0.45) / SR); r.a = 1 - r.b - r.c; };
  const run = (r, x) => { const y = r.a * x + r.b * r.y1 + r.c * r.y2; r.y2 = r.y1; r.y1 = y; return y; };
  const f1 = R(), f2 = R(), f3 = R(), f4 = R(), fn = R(); set(f4, 3600 * vo.fs, 220);
  let si = 0, ph = 0, lp = 0, lp0 = 0, jit = 0, av = 0, an = 0, f0 = vo.f0, seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  const tiltK = 1 - Math.exp(-2 * Math.PI * vo.tilt / SR);
  for (let n = 0; n < N; n++) {
    const t = n / SR; while (si < segs.length - 1 && t >= segs[si].t1) si++;
    if ((n & 31) === 0) {                                                                    // move the mouth 700 times a second
      set(f1, track(segs, si, t, (s) => s.f[0], 0.035) * vo.fs, 80); set(f2, track(segs, si, t, (s) => s.f[1], 0.035) * vo.fs, 100); set(f3, track(segs, si, t, (s) => s.f[2], 0.035) * vo.fs, 140);
      av = track(segs, si, t, (s) => s.av, 0.012); an = track(segs, si, t, (s) => s.an, 0.008);
      set(fn, segs[si].nf, segs[si].nb);
      jit += (rnd() * 0.012 - jit) * 0.08; f0 = vo.f0 * track(segs, si, t, (s) => s.pm || 1, 0.06) * (1 + (vo.range ? jit : 0));
    }
    ph += f0 / SR; if (ph >= 1) ph -= 1;
    const noise = rnd();
    const pulse = ph < 0.62 ? Math.sin(Math.PI * ph / 0.62) ** 2 * 2 - 0.62 : -0.62;         // the cords open slowly and shut at once
    lp += ((pulse + noise * vo.breath * (ph < 0.62 ? 1 : 0.2)) - lp) * tiltK;
    const src = lp - 0.96 * lp0; lp0 = lp;                                                    // what leaves the lips is the change in flow, which is what puts the upper formants back
    const voiced = run(f4, run(f3, run(f2, run(f1, src * av))));
    out[n] = voiced * 9 + run(fn, noise) * an * 0.16;
  }
  let pk = 1e-6; for (let n = 0; n < N; n++) pk = Math.max(pk, Math.abs(out[n])); for (let n = 0; n < N; n++) out[n] *= 0.7 / pk;
  if (!o.dry) intercom(out);
  pk = 1e-6; for (let n = 0; n < N; n++) pk = Math.max(pk, Math.abs(out[n])); const g = 0.85 / pk; for (let n = 0; n < N; n++) out[n] *= g;
  return out;
}

// the station's intercom: no bass, no top, a little grit, and the carrier hiss that rides under every word
function intercom(x) {
  let hp = 0, hpx = 0, l1 = 0, l2 = 0, seed = 777, env = 0; const hk = Math.exp(-2 * Math.PI * 320 / SR), lk = 1 - Math.exp(-2 * Math.PI * 3300 / SR);
  for (let n = 0; n < x.length; n++) {
    hp = hk * (hp + x[n] - hpx); hpx = x[n];
    let y = Math.tanh(hp * 1.5);
    l1 += (y - l1) * lk; l2 += (l1 - l2) * lk; y = l2;
    env += (Math.abs(y) - env) * 0.002; seed = (seed * 1664525 + 1013904223) >>> 0;
    x[n] = y + (seed / 4294967296 - 0.5) * (0.008 + 0.025 * env);
  }
}

// ---- in the game: say a line on the effects bus; a new line cuts the old one off ----
export class Voice {
  constructor(audio) { this.audio = audio; this.cache = new Map(); this.src = null; this.until = 0; }
  say(text, voice = 'vostok') {
    this.stop(); const a = this.audio; if (!text || !a.ctx || a.ctx.state !== 'running') return 0;
    const key = voice + '|' + text; let buf = this.cache.get(key);
    if (!buf) { const pcm = synth(text, voice); buf = a.ctx.createBuffer(1, pcm.length, SR); buf.getChannelData(0).set(pcm); this.cache.set(key, buf); if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value); }
    const s = a.ctx.createBufferSource(), g = a.ctx.createGain(); s.buffer = buf; g.gain.value = 0.9; s.connect(g); g.connect(a.sfx); s.start();
    this.src = s; this.until = a.ctx.currentTime + buf.duration; s.onended = () => { if (this.src === s) this.src = null; };
    return buf.duration;
  }
  get busy() { return !!this.src; }
  stop() { if (this.src) { try { this.src.stop(); } catch (e) { /* already ended */ } this.src = null; } }
}
