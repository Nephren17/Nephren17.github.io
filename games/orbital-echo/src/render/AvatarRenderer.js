// Procedural hand-drawn AI girls with an expression state machine (soft round faces, loose pencil
// line, flat muted colour).
//   ZARYA  — bobbed pale hair under an oversized ushanka, headset, greatcoat and scarf.
//   VESPER — long dark hair, crooked side cap, halo.
// States: CALM, ALERT, STATIC_GLITCH, AWAKENED, PEACE

const cache = new Map();
function buf(w, h) {
  const k = w + 'x' + h; let c = cache.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; cache.set(k, c); }
  return c;
}

// Zarya's illustrated portraits (one per expression state). If a file is missing the procedural
// drawing below is used instead.
const ART = { zarya: {}, mira: {}, vesper: {}, alice: {}, betty: {}, cora: {}, doris: {}, elsie: {}, faye: {}, cat: {}, owl: {} };
const THREE = ['alice', 'betty', 'cora', 'doris', 'elsie', 'faye', 'cat', 'owl'];   // captives and mascots: calm / alert / peace only
const ART_FILE = { CALM: 'calm', ALERT: 'alert', STATIC_GLITCH: 'glitch', AWAKENED: 'awakened', PEACE: 'peace' };
if (typeof Image !== 'undefined') {
  for (const who in ART) for (const k in ART_FILE) { if (THREE.includes(who) && (k === 'STATIC_GLITCH' || k === 'AWAKENED')) continue; const im = new Image(); im.src = new URL(`../../assets/${who}/${ART_FILE[k]}.png`, import.meta.url).href; ART[who][k] = im; }
}
const ready = (im) => !!im && im.complete && im.naturalWidth > 0;

const PAL = {
  zarya: {
    warm: { line: '#2a1a12', skin: '#f0dcbc', hair: '#d9dde0', hat: '#7a5232', fur: '#ead9b8', star: '#e0452f', coat: '#59663f', scarf: '#c9573a', blush: '#e58a6a', glow: '#ffb347', white: '#fff6e6', metal: '#3a3f42' },
    cold: { line: '#0c1a1a', skin: '#cfe6e0', hair: '#eef6f4', hat: '#3f6462', fur: '#cfe8e2', star: '#7fb5ad', coat: '#3d5957', scarf: '#5fa89d', blush: '#8fc9c0', glow: '#9ffff0', white: '#ffffff', metal: '#26393a' },
  },
  vesper: {
    warm: { line: '#150f26', skin: '#e6dcf2', hair: '#3a2d66', hat: '#4a3c80', fur: '#d6c8ff', star: '#7fe9ff', coat: '#2e2552', scarf: '#8a6bff', blush: '#b79be8', glow: '#7fe9ff', white: '#ffffff', metal: '#231a44' },
    cold: { line: '#120f22', skin: '#dedaf0', hair: '#342c5c', hat: '#463e78', fur: '#dcd4ff', star: '#9ff0ff', coat: '#2a2650', scarf: '#9a86ff', blush: '#a99be0', glow: '#9ff0ff', white: '#ffffff', metal: '#201c40' },
  },
};

// Hand-drawn look: every outline is stroked twice with a small offset that re-rolls a few times a
// second ("boiling" pencil line), over flat muted fills.
let FR = 0;
const hsh = (n) => { const s = Math.sin(n * 127.1 + FR * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; };
function sk(c, path, fill, id) {
  c.beginPath(); path(c); if (fill) { c.fillStyle = fill; c.fill(); }
  for (let k = 0; k < 2; k++) {
    c.save(); c.translate(hsh(id + k * 3.3) * 0.016, hsh(id + k * 5.7 + 1) * 0.016); c.rotate(hsh(id + k + 2) * 0.012);
    c.globalAlpha = k ? 0.5 : 1; c.beginPath(); path(c); c.stroke(); c.restore();
  }
  c.globalAlpha = 1;
}

function star(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  c.closePath(); c.fill();
}

// Soft round face: small wide-set eyes, tiny mouth. `lid` = half-lidded resting eyes (Vesper).
function face(c, st, t, pal, lw, lid) {
  const blink = (t % 4.6) < 0.13 && st !== 'ALERT' && st !== 'AWAKENED';
  c.lineCap = 'round';
  c.fillStyle = pal.blush; c.globalAlpha = st === 'ALERT' ? 0.15 : 0.4;
  for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(sd * 0.31, 0.2, 0.075, 0.045, 0, 0, 7); c.fill(); }
  c.globalAlpha = 1;
  for (const sd of [-1, 1]) {
    c.save(); c.translate(sd * 0.2, 0.07);
    c.strokeStyle = pal.line; c.fillStyle = pal.line; c.lineWidth = lw * 1.5;
    if (st === 'PEACE' || blink) { c.beginPath(); c.arc(0, 0.035, 0.06, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); }
    else if (st === 'ALERT') {
      c.fillStyle = pal.white; c.beginPath(); c.arc(0, 0, 0.078, 0, 7); c.fill(); c.stroke();
      c.fillStyle = pal.line; c.beginPath(); c.arc(hsh(41) * 0.01, 0.005, 0.022, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-sd * 0.02, -0.14); c.lineTo(sd * 0.1, -0.115); c.stroke();
    } else if (st === 'STATIC_GLITCH') {
      if (hsh(42 + sd) > 0) { c.beginPath(); c.moveTo(-0.05, -0.05); c.lineTo(0.05, 0.05); c.moveTo(0.05, -0.05); c.lineTo(-0.05, 0.05); c.stroke(); }
      else { c.beginPath(); for (let i = 0; i < 26; i++) { const a = i * 0.55, r = 0.006 + i * 0.0026; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); }
    } else if (st === 'AWAKENED') {
      c.beginPath(); c.ellipse(0, 0, 0.062, 0.086, 0, 0, 7); c.fill();
      c.strokeStyle = pal.glow; c.lineWidth = lw * 1.2; c.shadowColor = pal.glow; c.shadowBlur = 10; c.beginPath(); c.arc(0, 0.012, 0.036, 0, 7); c.stroke(); c.shadowBlur = 0;
      c.fillStyle = pal.white; c.beginPath(); c.arc(-0.022, -0.035, 0.02, 0, 7); c.fill();
    } else if (lid) {
      c.beginPath(); c.ellipse(0, 0.012, 0.04, 0.036, 0, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-0.07, -0.022); c.lineTo(0.07, -0.022); c.stroke();
    } else {
      c.beginPath(); c.ellipse(0, 0, 0.036, 0.06, 0, 0, 7); c.fill();
      c.fillStyle = pal.white; c.beginPath(); c.arc(-0.012, -0.026, 0.011, 0, 7); c.fill();
    }
    c.restore();
  }
  c.strokeStyle = pal.line; c.lineWidth = lw * 1.3; c.beginPath();
  const my = 0.265;
  if (st === 'ALERT') { c.moveTo(-0.045, my + 0.02); c.quadraticCurveTo(-0.02, my - 0.03, 0, my + 0.01); c.quadraticCurveTo(0.02, my - 0.03, 0.045, my + 0.02); }
  else if (st === 'AWAKENED') c.ellipse(0, my + 0.005, 0.02, 0.028, 0, 0, 7);
  else if (st === 'PEACE') { c.moveTo(-0.05, my - 0.01); c.quadraticCurveTo(0, my + 0.045, 0.05, my - 0.01); }
  else if (st === 'STATIC_GLITCH') { c.moveTo(-0.06, my); c.lineTo(-0.03, my + 0.02); c.lineTo(0, my - 0.01); c.lineTo(0.03, my + 0.02); c.lineTo(0.06, my); }
  else if (lid) { c.moveTo(-0.03, my + 0.005); c.lineTo(0.03, my + 0.005); }
  else { c.moveTo(-0.03, my); c.quadraticCurveTo(0, my + 0.02, 0.03, my); }
  c.stroke();
  if (st === 'ALERT') { // sweat drop
    c.fillStyle = pal.white; c.beginPath(); c.moveTo(0.4, -0.06); c.quadraticCurveTo(0.36, 0.02, 0.4, 0.04); c.quadraticCurveTo(0.44, 0.02, 0.4, -0.06); c.fill(); c.stroke();
  }
}

function zzz(c, t, pal, x) {
  c.fillStyle = pal.fur; c.font = '700 0.13px sans-serif';
  for (let i = 0; i < 3; i++) { c.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(t * 1.4 + i)); c.fillText('z', x + Math.sign(x) * i * 0.1, -0.5 - i * 0.14); }
  c.globalAlpha = 1;
}

// ZARYA: the ship's mind, shown as a small girl buried in an oversized ushanka and greatcoat.
function zarya(c, st, t, pal, lw) {
  c.strokeStyle = pal.line; c.lineWidth = lw * 1.5; c.lineCap = 'round'; c.lineJoin = 'round';
  const breathe = Math.sin(t * 1.5) * 0.012;
  // greatcoat
  sk(c, (p) => { p.moveTo(-0.36, 0.5 + breathe); p.quadraticCurveTo(-0.8, 0.6, -0.86, 1.25); p.lineTo(0.86, 1.25); p.quadraticCurveTo(0.8, 0.6, 0.36, 0.5 + breathe); p.closePath(); }, pal.coat, 1);
  c.beginPath(); c.moveTo(0.03, 0.68); c.lineTo(0.05, 1.25); c.stroke();
  c.fillStyle = pal.fur; for (const y of [0.8, 0.98, 1.16]) { c.beginPath(); c.arc(-0.06, y, 0.022, 0, 7); c.fill(); c.stroke(); }
  c.translate(0, breathe * 1.6); c.rotate(Math.sin(t * 0.7) * 0.025 + (st === 'PEACE' ? 0.09 : 0));
  // bobbed hair behind the head
  sk(c, (p) => { p.moveTo(-0.53, -0.1); p.quadraticCurveTo(-0.68, 0.32, -0.5, 0.5); p.quadraticCurveTo(0, 0.6, 0.5, 0.5); p.quadraticCurveTo(0.68, 0.32, 0.53, -0.1); p.closePath(); }, pal.hair, 2);
  // scarf with a loose end
  sk(c, (p) => p.ellipse(0, 0.55, 0.42, 0.13, 0, 0, 7), pal.scarf, 3);
  const sw = Math.sin(t * 1.2) * 0.02;
  sk(c, (p) => { p.moveTo(0.2, 0.6); p.quadraticCurveTo(0.34, 0.8, 0.26 + sw, 0.96); p.lineTo(0.4 + sw, 0.94); p.quadraticCurveTo(0.44, 0.76, 0.34, 0.6); p.closePath(); }, pal.scarf, 3.5);
  // head
  sk(c, (p) => p.ellipse(0, 0.05, 0.5, 0.43, 0, 0, 7), pal.skin, 4);
  // fringe
  sk(c, (p) => {
    p.moveTo(-0.49, 0.0); p.quadraticCurveTo(-0.44, -0.3, 0, -0.3); p.quadraticCurveTo(0.44, -0.3, 0.49, 0.0);
    p.quadraticCurveTo(0.38, 0.0, 0.31, -0.12); p.quadraticCurveTo(0.2, 0.01, 0.09, -0.11); p.quadraticCurveTo(-0.03, 0.01, -0.15, -0.11);
    p.quadraticCurveTo(-0.27, 0.01, -0.35, -0.11); p.quadraticCurveTo(-0.4, 0.0, -0.49, 0.0); p.closePath();
  }, pal.hair, 5);
  // oversized ushanka: dome, ear flaps, fur band, star
  sk(c, (p) => { p.moveTo(-0.57, -0.24); p.quadraticCurveTo(-0.62, -0.82, 0, -0.82); p.quadraticCurveTo(0.62, -0.82, 0.57, -0.24); p.closePath(); }, pal.hat, 6);
  for (const sd of [-1, 1]) {
    sk(c, (p) => { p.moveTo(sd * 0.46, -0.26); p.quadraticCurveTo(sd * 0.74, -0.2, sd * 0.68, 0.22); p.quadraticCurveTo(sd * 0.6, 0.36, sd * 0.5, 0.24); p.quadraticCurveTo(sd * 0.53, 0.0, sd * 0.46, -0.1); p.closePath(); }, pal.hat, 7 + sd);
  }
  sk(c, (p) => p.roundRect(-0.61, -0.41, 1.22, 0.21, 0.1), pal.fur, 9);
  // headset: ear cup on the flap, mic boom, antenna with a status light
  sk(c, (p) => p.arc(-0.61, 0.02, 0.09, 0, 7), pal.metal, 10);
  c.beginPath(); c.moveTo(-0.58, 0.1); c.quadraticCurveTo(-0.5, 0.36, -0.2, 0.33); c.stroke();
  c.fillStyle = pal.metal; c.beginPath(); c.arc(-0.2, 0.33, 0.03, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-0.62, -0.07); c.lineTo(-0.72, -0.62); c.stroke();
  c.fillStyle = Math.sin(t * 5) > 0 || st === 'PEACE' ? pal.glow : pal.metal; c.shadowColor = pal.glow; c.shadowBlur = 10;
  c.beginPath(); c.arc(-0.72, -0.64, 0.03, 0, 7); c.fill(); c.shadowBlur = 0;
  face(c, st, t, pal, lw, false);
  if (st === 'PEACE') zzz(c, t, pal, 0.62);
}

// VESPER: the other machine. Long dark hair, side cap, a faint halo — and tired eyes.
function vesper(c, st, t, pal, lw) {
  c.strokeStyle = pal.line; c.lineWidth = lw * 1.5; c.lineCap = 'round'; c.lineJoin = 'round';
  const breathe = Math.sin(t * 1.3 + 2) * 0.012;
  // long hair falling behind the shoulders
  sk(c, (p) => { p.moveTo(-0.52, -0.2); p.quadraticCurveTo(-0.78, 0.5, -0.66, 1.25); p.lineTo(0.66, 1.25); p.quadraticCurveTo(0.78, 0.5, 0.52, -0.2); p.closePath(); }, pal.hair, 21);
  sk(c, (p) => { p.moveTo(-0.3, 0.5 + breathe); p.quadraticCurveTo(-0.66, 0.62, -0.7, 1.25); p.lineTo(0.7, 1.25); p.quadraticCurveTo(0.66, 0.62, 0.3, 0.5 + breathe); p.closePath(); }, pal.coat, 22);
  for (const sd of [-1, 1]) sk(c, (p) => { p.moveTo(0, 0.6); p.lineTo(sd * 0.3, 0.46); p.lineTo(sd * 0.36, 0.7); p.closePath(); }, pal.scarf, 23 + sd);
  const pu = 0.04 + 0.012 * Math.sin(t * 3);
  c.fillStyle = pal.star; c.shadowColor = pal.star; c.shadowBlur = 10;
  c.beginPath(); c.moveTo(0, 0.92 - pu); c.lineTo(pu, 0.92); c.lineTo(0, 0.92 + pu); c.lineTo(-pu, 0.92); c.closePath(); c.fill(); c.shadowBlur = 0;
  c.translate(0, breathe * 1.6); c.rotate(Math.sin(t * 0.6 + 1) * 0.02 - (st === 'PEACE' ? 0.09 : 0));
  sk(c, (p) => p.ellipse(0, 0.05, 0.48, 0.42, 0, 0, 7), pal.skin, 25);
  // straight fringe and long side locks
  sk(c, (p) => { p.moveTo(-0.48, 0.02); p.quadraticCurveTo(-0.46, -0.36, 0, -0.38); p.quadraticCurveTo(0.46, -0.36, 0.48, 0.02); p.lineTo(0.34, -0.06); p.lineTo(-0.34, -0.06); p.closePath(); }, pal.hair, 26);
  for (const sd of [-1, 1]) {
    sk(c, (p) => { p.moveTo(sd * 0.5, -0.06); p.quadraticCurveTo(sd * 0.58, 0.3, sd * 0.5, 0.56); p.lineTo(sd * 0.38, 0.54); p.quadraticCurveTo(sd * 0.42, 0.2, sd * 0.36, -0.06); p.closePath(); }, pal.hair, 27 + sd);
  }
  // side cap, worn crooked
  c.save(); c.rotate(-0.16);
  sk(c, (p) => { p.moveTo(-0.44, -0.3); p.lineTo(-0.2, -0.6); p.lineTo(0.4, -0.52); p.lineTo(0.5, -0.24); p.closePath(); }, pal.hat, 29);
  c.beginPath(); c.moveTo(-0.38, -0.36); c.lineTo(0.47, -0.31); c.stroke();
  c.fillStyle = pal.star; star(c, 0.02, -0.44, 0.05);
  c.restore();
  // halo
  c.strokeStyle = pal.glow; c.shadowColor = pal.glow; c.shadowBlur = 12; c.lineWidth = lw * 1.2;
  c.globalAlpha = st === 'STATIC_GLITCH' ? 0.3 + 0.7 * Math.abs(hsh(31)) * 2 : 0.85;
  c.beginPath(); c.ellipse(0.04, -0.78 + Math.sin(t * 1.1) * 0.015, 0.3, 0.07, -0.08, 0, 7); c.stroke();
  c.shadowBlur = 0; c.globalAlpha = 1; c.strokeStyle = pal.line;
  face(c, st, t + 1.7, pal, lw, true);
  if (st === 'PEACE') zzz(c, t + 1, pal, -0.62);
}

function lissajous(ctx, o) {
  const { x, y, w, h, t, mat } = o;
  const cx = x + w / 2, cy = y + h * 0.52, R = Math.min(w, h) * 0.4 * (1 - mat * 0.35);
  ctx.save(); ctx.globalAlpha = 1 - mat; ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 2;
  for (let k = 0; k < 2; k++) {
    ctx.beginPath(); const a = 3 + k, b = 2 + k * 2, ph = t * 1.7 + k;
    for (let i = 0; i <= 220; i++) { const u = i / 220 * Math.PI * 2; const px = cx + Math.sin(a * u + ph) * R, py = cy + Math.sin(b * u) * R * 0.9; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
    ctx.stroke();
  }
  ctx.restore();
}

// o = { who, state, t, x, y, w, h, mat (0..1 materialisation), cold }
export function drawAvatar(ctx, o) {
  const { who = 'zarya', state = 'CALM', t = 0, mat = 1, cold = false } = o;
  const x = Math.round(o.x), y = Math.round(o.y), w = Math.round(o.w), h = Math.round(o.h);
  if (mat < 1) lissajous(ctx, o);
  if (mat <= 0.02) return;
  const b = buf(w, h), c = b.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0; c.clearRect(0, 0, w, h);
  const set = ART[who] || {}, im = ready(set[state]) ? set[state] : ready(set.CALM) ? set.CALM : null;
  if (im) {
    // illustrated portrait: cover-fit, a slow breathing drift, edges feathered into the tube's black
    const sc = Math.max(w / im.naturalWidth, h / im.naturalHeight) * 1.06, dw = im.naturalWidth * sc, dh = im.naturalHeight * sc;
    c.imageSmoothingQuality = 'high';
    c.drawImage(im, (w - dw) / 2, (h - dh) / 2 + Math.sin(t * 1.5) * 2.5, dw, dh);
    const R = Math.max(w, h) * 0.72, fe = c.createRadialGradient(w / 2, h / 2, R * 0.72, w / 2, h / 2, R);
    fe.addColorStop(0, 'rgba(0,0,0,1)'); fe.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalCompositeOperation = 'destination-in'; c.fillStyle = fe; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
  } else {
    const s = Math.min(w, h) * 0.42;
    c.translate(w / 2, h * 0.5); c.scale(s, s); c.lineJoin = 'round';
    FR = Math.floor(t * 5);
    const pal = (PAL[who] || PAL.zarya)[cold ? 'cold' : 'warm'];
    (who === 'vesper' ? vesper : zarya)(c, state, t, pal, 2.2 / s);
  }
  const gl = state === 'STATIC_GLITCH' ? 1 : (1 - mat) * 1.3;
  ctx.save(); ctx.globalAlpha = Math.min(1, mat * 1.3);
  if (gl <= 0.01) ctx.drawImage(b, x, y);
  else {
    let yy = 0;
    while (yy < h) {
      const sh = Math.min(h - yy, 4 + (Math.random() * 26 | 0));
      const dx = Math.random() < 0.4 * gl ? (Math.random() - 0.5) * 70 * gl : 0;
      ctx.drawImage(b, 0, yy, w, sh, x + dx, y + yy, w, sh);
      yy += sh;
    }
  }
  ctx.restore();
}
