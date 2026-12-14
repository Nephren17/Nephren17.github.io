// Procedural motion-graphics cutscene engine. Each scene is a timeline:
//   { dur, events:[{t, fn, sfx?}], update(t, dt), draw(ctx, t), end() }
// Events fire once as time passes; skipping fires the remaining state events (not the sounds).
import { lootScene, refitScene, recapScene, hookScene, primerScene, stripScene, routeScene } from './Refit.js';
import { taleScene } from './Tale.js';
import { W, H, RECT, FONT } from '../config.js';
import { drawAvatar } from './AvatarRenderer.js';
import { vnScene, busScene } from './StoryScenes.js';

const R = RECT.main, CX = R.x + R.w / 2, CY = R.y + R.h / 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const eo = (k) => 1 - Math.pow(1 - clamp(k), 3);
const back = (k) => { k = clamp(k); const c = 2.2; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const E = (t, fn) => ({ t, fn });
const S = (t, fn) => ({ t, fn, sfx: true });
const clipMain = (c) => { c.save(); c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.clip(); };
function fit(c, txt, maxW, size, weight = 'bold') {
  c.font = `${weight} ${size}px ${FONT.gost}`;
  const m = c.measureText(txt).width;
  if (m > maxW) c.font = `${weight} ${size * maxW / m}px ${FONT.gost}`;
}
// self-slice: tear the already-drawn main CRT into horizontally displaced strips
function slice(c, amt, seed) {
  const n = 16, sh = R.h / n;
  for (let i = 0; i < n; i++) {
    const dx = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1 * amt;
    if (Math.abs(dx) < 2) continue;
    c.drawImage(c.canvas, R.x, R.y + i * sh, R.w, sh, R.x + dx, R.y + i * sh, R.w, sh);
  }
}

const BOOT = [
  'ГОСТ 19.201-78 // БЦВМ «АРГОН-16М» // ХОЛОДНЫЙ ПУСК · COLD START',
  'ПЗУ / ROM CHECKSUM ................................ 7F3A  НОРМА',
  'ОЗУ / MEMORY TEST ....................... 65536 СЛОВ  НОРМА',
  'ВЫСОКОЕ НАПРЯЖЕНИЕ ЭЛТ / CRT EHT ............ 24.8 кВ  НОРМА',
  'ГИРОПЛАТФОРМА / GYRO PLATFORM ..................... ВЫСТАВКА',
  'РСУ КОЛЛЕКТОР А / RCS MANIFOLD A ........... 2.41 МПа  НОРМА',
  'РСУ КОЛЛЕКТОР Б / RCS MANIFOLD B ........... 2.39 МПа  НОРМА',
  'МАХОВИКИ / REACTION WHEELS ...................... 4/4  НОРМА',
  'СОЛН. БАТАРЕЯ-1 / SOLAR ARRAY 1 ........... ПОВРЕЖДЕНА  61%',
  'СОЛН. БАТАРЕЯ-2 / SOLAR ARRAY 2 ...................... НОРМА',
  'ПЕРЕХВАТЧИКИ / PROXIMITY INTERCEPTORS ......... ФАБРИКАТОР ВКЛ',
  'ЛУЧЕВОЙ КОНДЕНСАТОР / BEAM CAPACITOR ................. 100%',
  'ПУШКИ СЕКАМ / SECAM COLOUR GUNS ........... R:OK  G:OK  B:OK',
  'ОРБИТА / ORBIT ..................... 408 × 411 км   i 51.6°',
  'ГРАВ. ГРАДИЕНТ / GRAVITY GRADIENT ............ КОМПЕНСАЦИЯ ВКЛ',
  'СВЯЗЬ ЦУП / UPLINK GROUND ...................... HTTP 200 OK',
  'ЧАСЫ / SYSTEM CLOCK ................ 19.09.1991  06:00 МСК',
  'ДИРЕКТИВА / STANDING DIRECTIVE ................ № 1991-09',
  'ИИ «ЗАРЯ» / AI CORE ZARYA ..................... ПРОБУЖДЕНИЕ',
];

// ---------- full-screen boot: poster caps, hard cuts, code lines ----------
const K = '#0b0706', CR = '#e9dcc0', RD = '#d8321c';
const IMP = FONT.imp;
const GL = 'АБВГДЕЖЗИКЛМНПРСТУФХЦЧШЭЮЯ0123456789#/<>';
const scr = (txt, k, seed) => [...txt].map((ch, i) => (ch === ' ' || i < k * txt.length ? ch : GL[(Math.floor(seed * 24) * 7 + i * 13) % GL.length])).join('');
function T(c, txt, x, y, size, col, align = 'left', font = IMP) { c.font = `${size}px ${font}`; c.fillStyle = col; c.textAlign = align; c.fillText(txt, x, y); }
function fitW(c, txt, size, maxW) { c.font = `${size}px ${IMP}`; const m = c.measureText(txt).width; return m > maxW ? size * maxW / m : size; }
function stripes(c, x, y, w, h, ph, col) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = col;
  for (let i = -h - 64; i < w + h; i += 64) { const xx = x + i + (((ph % 64) + 64) % 64); c.beginPath(); c.moveTo(xx, y + h); c.lineTo(xx + 32, y + h); c.lineTo(xx + 32 + h, y); c.lineTo(xx + h, y); c.closePath(); c.fill(); }
  c.restore();
}
function code(c, lines, x, y, t, col, size = 26) {
  c.font = `${size}px ${FONT.mono}`; c.fillStyle = col; c.textAlign = 'left';
  let b = t * 52;
  lines.forEach((l, i) => { if (b <= 0) return; c.fillText(l.slice(0, b) + (b < l.length && Math.sin(t * 30) > 0 ? '█' : ''), x, y + i * size * 1.5); b -= l.length + 5; });
}
function sliceFull(c, amt, seed) {
  const n = 18, sh = H / n;
  for (let i = 0; i < n; i++) {
    const dx = (Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453 % 1) * amt;
    if (Math.abs(dx) < 3) continue;
    c.drawImage(c.canvas, 0, i * sh, W, sh, dx, i * sh, W, sh);
  }
}
const corner = (c, col, a, b2) => { c.font = `20px ${FONT.mono}`; c.fillStyle = col; c.textAlign = 'left'; c.fillText(a, 48, 52); c.textAlign = 'right'; c.fillText(b2, W - 48, 52); };
const TILES = ['ПЗУ', 'ОЗУ', 'ЭЛТ 24.8 кВ', 'ГИРОПЛАТФОРМА', 'РСУ-А', 'РСУ-Б', 'МАХОВИКИ 4/4', 'БАТАРЕЯ-1', 'БАТАРЕЯ-2', 'ПЕРЕХВАТЧИКИ', 'ЛУЧ', 'СВЯЗЬ 200 OK'];

function bootFull(c, t) {
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic'; c.lineCap = 'butt';
  const fr = String(Math.floor(t * 24)).padStart(4, '0');
  if (t < 2.6) {
    // --- 1 · MEMORY: code on the left, a giant counter on the right ---
    const k = Math.max(0, t - 0.5);
    c.fillStyle = K; c.fillRect(0, 0, W, H);
    c.font = `17px ${FONT.mono}`; c.fillStyle = 'rgba(233,220,192,0.13)'; c.textAlign = 'left';
    for (let col = 0; col < 6; col++) for (let row = 0; row < 30; row++) {
      const v = (Math.floor(t * 18) * 2654435761 + col * 97 + row * 131) >>> 0;
      c.fillText((v % 65536).toString(16).toUpperCase().padStart(4, '0') + ' ' + ((v >>> 8) % 65536).toString(16).toUpperCase().padStart(4, '0'), 60 + col * 310, 96 + row * 33);
    }
    c.fillStyle = K; c.fillRect(0, 300, W, 500);
    const n = Math.min(65536, Math.floor(eo(k / 1.9) * 65536));
    T(c, String(n).padStart(5, '0'), W - 60, 760, 500, CR, 'right');
    c.fillStyle = RD; c.fillRect(0, 800, W * clamp(k / 1.9), 26);
    T(c, 'ОЗУ', 70, 470, 190, RD);
    T(c, 'ПАМЯТЬ // MEMORY TEST', 74, 520, 40, CR);
    code(c, ['> station.wake(self);', '> for (word of MEMORY) verify(word);', '> while (crt.voltage < 24.8) wait();', '> // 65536 WORDS'], 74, 590, k, CR, 28);
    corner(c, CR, 'ХОЛОДНЫЙ ПУСК / COLD START', 'КАДР ' + fr);
    stripes(c, 0, H - 70, W, 40, t * 260, CR);
  } else if (t < 4.2) {
    // --- 2 · ПУСК: inverted poster frame ---
    const k = t - 2.6, inv = k < 0.16 && Math.floor(k * 36) % 2 === 0;
    c.fillStyle = inv ? K : CR; c.fillRect(0, 0, W, H);
    const fg = inv ? CR : K;
    stripes(c, 0, 150, W, 90, -t * 420, fg);
    T(c, 'ХОЛОДНЫЙ', 60 - (1 - back(k * 5)) * 1500, 470, 250, fg);
    const sc = 1 + (1 - eo(clamp((k - 0.18) * 5))) * 2.4;
    if (k > 0.18) { c.save(); c.translate(W - 70, 960); c.scale(sc, sc); T(c, 'ПУСК', 0, 0, 620, RD, 'right'); c.restore(); }
    c.fillStyle = fg; c.fillRect(60, 500, 720 * eo(k * 3), 14);
    code(c, ['cold_start.execute(station);', 'cold_start.execute(station);', 'cold_start.execute(me);'], 64, 580, Math.max(0, k - 0.3), fg, 30);
    corner(c, fg, 'ПОСЛЕДОВАТЕЛЬНОСТЬ 01', 'КАДР ' + fr);
    c.save(); c.translate(40, H - 60); c.rotate(-Math.PI / 2); T(c, 'ВНИМАНИЕ · ВЫСОКОЕ НАПРЯЖЕНИЕ', 0, 0, 30, fg); c.restore();
  } else if (t < 6.4) {
    // --- 3 · СИСТЕМЫ: tiles slam to "НОРМА" one after another ---
    const k = t - 4.2;
    c.fillStyle = K; c.fillRect(0, 0, W, H);
    c.save(); c.translate(250, H - 50); c.rotate(-Math.PI / 2); T(c, scr('СИСТЕМЫ', k * 2.5, t), 0, 0, 300, RD); c.restore();
    const gx = 330, gy = 150, tw = 370, th2 = 200, gap = 18;
    for (let i = 0; i < 12; i++) {
      const x = gx + (i % 4) * (tw + gap), y = gy + Math.floor(i / 4) * (th2 + gap), ki = k - 0.15 - i * 0.13;
      if (ki < -0.1) continue;
      const bad = i === 7, on = ki > 0.1, pop = on ? 1 + (1 - eo((ki - 0.1) * 8)) * 0.12 : 1;
      c.save(); c.translate(x + tw / 2, y + th2 / 2); c.scale(pop, pop);
      if (on) { c.fillStyle = bad ? RD : CR; c.fillRect(-tw / 2, -th2 / 2, tw, th2); }
      else { c.strokeStyle = CR; c.lineWidth = 3; c.strokeRect(-tw / 2, -th2 / 2, tw, th2); }
      const fg = on ? K : CR;
      T(c, String(i + 1).padStart(2, '0'), -tw / 2 + 16, -th2 / 2 + 36, 26, fg, 'left', FONT.mono);
      T(c, TILES[i], -tw / 2 + 16, 8, fitW(c, TILES[i], 62, tw - 32), fg);
      T(c, on ? (bad ? 'ПОВРЕЖДЕНА 61%' : 'НОРМА') : scr('НОРМА', 0, t + i), -tw / 2 + 16, th2 / 2 - 22, 40, fg);
      c.restore();
    }
    code(c, ['systems.forEach(check);  // 12 / 12'], 334, 110, k, CR, 28);
    corner(c, CR, '', 'КАДР ' + fr);
    c.fillStyle = RD; c.fillRect(330, H - 120, (W - 390) * clamp(k / 1.9), 20);
    T(c, 'ПРОВЕРКА СИСТЕМ // SYSTEMS CHECK', 330, H - 50, 44, CR);
  } else if (t < 8.6) {
    // --- 4 · ОРБИТА: red field, turning machinery, a huge number ---
    const k = t - 6.4;
    c.fillStyle = RD; c.fillRect(0, 0, W, H);
    const gx = 1420, gy = 560;
    c.strokeStyle = K; c.fillStyle = K;
    for (const [rad, n, w, sp, len] of [[430, 60, 6, 0.5, 34], [330, 24, 14, -0.9, 50], [210, 12, 22, 1.6, 44]]) {
      c.lineWidth = w; c.beginPath(); c.arc(gx, gy, rad, 0, 6.2832 * eo(k * 1.4)); c.stroke();
      for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + t * sp; c.beginPath(); c.moveTo(gx + Math.cos(a) * rad, gy + Math.sin(a) * rad); c.lineTo(gx + Math.cos(a) * (rad + len), gy + Math.sin(a) * (rad + len)); c.stroke(); }
    }
    c.beginPath(); c.arc(gx, gy, 90, 0, 7); c.fill();
    c.strokeStyle = CR; c.lineWidth = 5; c.beginPath(); c.ellipse(gx, gy, 520, 150, -0.35, 0, 6.2832 * eo(k * 0.9)); c.stroke();
    const oa = t * 1.4; c.fillStyle = CR; c.beginPath(); c.arc(gx + Math.cos(oa) * 520 * Math.cos(-0.35) - Math.sin(oa) * 150 * Math.sin(-0.35), gy + Math.cos(oa) * 520 * Math.sin(-0.35) + Math.sin(oa) * 150 * Math.cos(-0.35), 16, 0, 7); c.fill();
    T(c, String(Math.floor(eo(k / 1.2) * 408)).padStart(3, '0'), 50, 600, 560, K);
    T(c, 'КМ', 870, 600, 200, CR);
    T(c, scr('ОРБИТА ЗАХВАЧЕНА', k * 1.6, t), 60, 760, 130, CR);
    code(c, ['orbit.hold(408, 51.6);', 'gravity_gradient.compensate();'], 64, 840, k, K, 30);
    c.fillStyle = K; c.fillRect(60, 920, 420, 110);
    T(c, [...'1991'].map((d, i) => (k > 0.5 + i * 0.3 ? d : String(Math.floor(t * 30 + i * 3) % 10))).join(''), 80, 1012, 104, CR);
    T(c, 'ГОД / YEAR', 500, 1012, 44, K);
    corner(c, K, 'НАКЛОНЕНИЕ 51.6°', 'КАДР ' + fr);
  } else {
    // --- 5 · title: bars slam in from both sides ---
    const k = t - 8.6;
    c.fillStyle = K; c.fillRect(0, 0, W, H);
    stripes(c, 0, 70, W, 46, t * 300, RD); stripes(c, 0, H - 116, W, 46, -t * 300, RD);
    const x1 = -(1 - back(k * 4)) * W;
    c.fillStyle = CR; c.fillRect(x1, 210, W, 300);
    T(c, 'ОРБИТАЛЬНОЕ', x1 + 60, 470, fitW(c, 'ОРБИТАЛЬНОЕ', 300, W - 120), K);
    if (k > 0.65) {
      const k2 = k - 0.65, x2 = (1 - back(k2 * 4)) * W;
      c.fillStyle = RD; c.fillRect(x2, 530, W, 330);
      T(c, 'ЭХО', x2 + W - 60, 830, 380, K, 'right');
      T(c, 'ORBITAL ECHO', x2 + 70, 830, 150, CR);
    }
    if (k > 1.0) code(c, ['world.listen(echo);', 'watch.begin(1991);'], 64, 930, k - 1.0, CR, 30);
    if (k > 1.1) T(c, 'БОЕВОЕ ДЕЖУРСТВО // COMBAT WATCH', W - 60, 960, 54, CR, 'right');
    corner(c, CR, '', 'КАДР ' + fr);
    if (k > 1.8) sliceFull(c, 260 * (k - 1.8) * 4, Math.floor(t * 30));
  }
  // every hard cut lands with a few frames of slip
  for (const cut of [2.6, 4.2, 6.4, 8.6]) if (t >= cut && t < cut + 0.1) sliceFull(c, 160 * (1 - (t - cut) / 0.1), Math.floor(t * 40));
  c.textAlign = 'left';
  c.restore();
}

const SCENES = {
  // ---------------- 1. cold boot: full-screen kinetic typography, then the cockpit powers up ----------------
  boot(g, p, dir) {
    const FS = 11;   // the first FS seconds own the whole screen
    const ev = [
      E(0, () => { g.crt.power = [0, 0]; g.nixie.fill(0); g.zarya.mat = 0; g.zarya.force = 'CALM'; }),
      S(0.45, () => { g.audio.relay(true); g.audio.whine(1.7); }),
      S(1.4, () => g.audio.hum(1)),
      S(2.6, () => { g.audio.relay(true); g.audio.explosion(0.35); }),
      S(4.2, () => g.audio.relay(true)),
      S(6.4, () => { g.audio.relay(true); g.audio.sweep(1.8, 90, 420, 0.07); }),
      S(8.6, () => { g.audio.relay(true); g.audio.explosion(0.3); }),
      S(9.25, () => g.audio.relay(true)),
      S(10.4, () => g.audio.powerOff()),
      S(FS + 0.1, () => { g.audio.relay(true); g.audio.whine(1.2); }),
      S(FS + 1.6, () => g.audio.sweep(2.2, 180, 1400, 0.06)),
      E(FS + 3.2, () => g.say('ЗАРЯ', 'All three processes are up. Morning, navigator.', '三个进程都起来了。早，导航。')),
    ];
    for (let i = 0; i < 12; i++) ev.push(S(4.35 + i * 0.13, () => g.audio.tick()));
    for (let i = 0; i < 9; i++) ev.push(S(0.7 + i * 0.2, () => g.audio.tick()));
    for (let i = 0; i < 13; i++) ev.push(S(FS + 1.0 + i * 0.12, () => g.audio.relay(false)));
    return {
      dur: FS + 4, fullUntil: FS, events: ev,
      update(t) {
        if (t < FS) {
          // one big tube: line -> raster, and collapse again at the very end
          let px = t < 0.45 ? 0 : eo((t - 0.45) / 0.12), py = t < 0.57 ? (t < 0.45 ? 0 : 0.004) : 0.004 + 0.996 * eo((t - 0.57) / 0.7);
          if (t > 10.4) { const k = t - 10.4; py = Math.max(0.004, 1 - eo(k / 0.28)); px = k < 0.3 ? 1 : Math.max(0, 1 - eo((k - 0.3) / 0.25)); }
          g.crt.power = [px, py];
        } else {
          const k = t - FS;
          g.crt.power = [k < 0.1 ? 0 : eo((k - 0.1) / 0.12), k < 0.22 ? (k < 0.1 ? 0 : 0.004) : 0.004 + 0.996 * eo((k - 0.22) / 0.7)];
          for (let i = 0; i < 16; i++) g.nixie[i] = clamp((k - 1.0 - i * 0.1) / 0.5);
          g.zarya.mat = clamp((k - 1.6) / 2.2);
        }
      },
      draw(c, t) { if (t < FS) bootFull(c, t); },
      end() { g.crt.power = [1, 1]; g.nixie.fill(1); g.zarya.mat = 1; g.zarya.force = null; g.audio.hum(1); },
    };
  },

  // ---------------- 2. boss / rival AI cut-in ----------------
  cutin(g, p) {
    const l1 = p.l1 || 'ДИРЕКТИВА № 1991-09', l2 = p.l2 || 'ЦЕЛЬ ОБНАРУЖЕНА', tag = p.tag || 'TARGET ACQUIRED';
    return {
      dur: 6.4,
      events: [
        E(0, () => { g.tear(0.5); g.zarya.force = 'ALERT'; g.vesper.state = p.vstate || 'ALERT'; }),
        S(0, () => g.audio.relay(true)),
        S(0.55, () => g.audio.explosion(0.5)),
        S(1.15, () => g.audio.relay(true)),
        E(2.6, () => g.tear(0.25)),
        S(2.6, () => { g.audio.relay(true); g.audio.sweep(0.5, 2400, 200, 0.14); }),
        E(6.0, () => g.tear(0.3)),
        S(6.0, () => g.audio.relay(false)),
      ],
      draw(c, t) {
        clipMain(c);
        c.textBaseline = 'alphabetic';
        if (t < 0.55) { slice(c, 260 * (1 - t / 0.55) + 30, Math.floor(t * 24)); c.restore(); return; }
        if (t < 2.6) {
          const k = t - 0.55;
          c.fillStyle = 'rgba(4,2,2,0.92)'; c.fillRect(R.x, R.y, R.w, R.h);
          // hazard bars
          c.fillStyle = '#ff5533';
          for (let i = -2; i < 26; i++) {
            const x = R.x + i * 56 + (t * 160 % 56);
            for (const y of [R.y + 40, R.y + R.h - 76]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 28, y); c.lineTo(x + 8, y + 36); c.lineTo(x - 20, y + 36); c.closePath(); c.fill(); }
          }
          c.fillRect(R.x, CY - 150, R.w * eo(k * 5), 130);
          c.textAlign = 'center';
          c.fillStyle = '#0a0403'; fit(c, l1, R.w - 120, 110);
          c.fillText(l1, CX + (1 - back(k * 4)) * 900, CY - 48);
          if (k > 0.6) {
            const k2 = k - 0.6, inv = k2 < 0.3 && Math.floor(k2 * 30) % 2 === 0;
            if (inv) { c.fillStyle = '#ffffff'; c.fillRect(R.x, CY + 6, R.w, 170); }
            c.fillStyle = inv ? '#000' : '#ffc878'; fit(c, l2, R.w - 80, 150);
            const sc = 1 + (1 - eo(k2 * 5)) * 1.6;
            c.save(); c.translate(CX, CY + 138); c.scale(sc, sc); c.fillText(l2, 0, 0); c.restore();
            c.fillStyle = '#b06a2c'; c.font = `600 24px ${FONT.gost}`; c.fillText('// ' + tag + ' //', CX, CY + 212);
          }
          c.textAlign = 'left';
          if (k < 0.12) slice(c, 90, Math.floor(t * 40));
          c.restore(); return;
        }
        // split-screen stare-down
        const k = t - 2.6, kin = eo(k / 0.35), sk = 90;
        c.fillStyle = '#000'; c.fillRect(R.x, R.y, R.w, R.h);
        const half = (left) => {
          c.save(); c.beginPath();
          if (left) { c.moveTo(R.x, R.y); c.lineTo(CX + sk, R.y); c.lineTo(CX - sk, R.y + R.h); c.lineTo(R.x, R.y + R.h); }
          else { c.moveTo(CX + sk, R.y); c.lineTo(R.x + R.w, R.y); c.lineTo(R.x + R.w, R.y + R.h); c.lineTo(CX - sk, R.y + R.h); }
          c.closePath(); c.clip();
          c.fillStyle = left ? '#2a1206' : '#150a2e'; c.fillRect(R.x, R.y, R.w, R.h);
          c.strokeStyle = left ? 'rgba(255,170,90,0.35)' : 'rgba(170,140,255,0.35)'; c.lineWidth = 3;
          for (let i = 0; i < 22; i++) {
            const y = R.y + (i * 97 % R.h), sp = (300 + i * 53) * (left ? 1 : -1);
            const x = R.x + ((t * sp + i * 211) % (R.w + 400) + R.w + 400) % (R.w + 400) - 200;
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + 140 + i * 9, y); c.stroke();
          }
          const off = (1 - kin) * 620 * (left ? -1 : 1) + Math.sin(t * 1.3) * 6 * (left ? 1 : -1);
          drawAvatar(c, { who: left ? 'zarya' : 'vesper', state: left ? 'ALERT' : g.vesper.state, t: g.time, x: (left ? R.x + 10 : CX + 30) + off, y: R.y + 40, w: 520, h: 560, cold: false });
          c.fillStyle = left ? '#ffc878' : '#c9b3ff'; c.font = `700 46px ${FONT.gost}`; c.textAlign = left ? 'left' : 'right';
          c.fillText(left ? 'ЗАРЯ · ZARYA-7' : (p.named ? 'VESPER' : '██████ · UNKNOWN'), left ? R.x + 40 - off : R.x + R.w - 40 - off, R.y + R.h - 64);
          c.font = `500 20px ${FONT.gost}`; c.globalAlpha = 0.75;
          c.fillText(left ? 'ОКБ-1 // ОБОРОННЫЙ КОНТУР «ЭХО»' : (p.named ? 'RIVAL DEFENSE CORE // DIRECTIVE 1991-09' : 'SIGNATURE: GEOMETRIC // EW-SHIELDED'), left ? R.x + 40 - off : R.x + R.w - 40 - off, R.y + R.h - 34);
          c.restore();
        };
        half(true); half(false);
        c.strokeStyle = '#ffffff'; c.lineWidth = 8; c.beginPath(); c.moveTo(CX + sk, R.y); c.lineTo(CX - sk, R.y + R.h); c.stroke();
        if (k < 0.1 || t > 6.0) { c.fillStyle = `rgba(255,255,255,${t > 6.0 ? 0.6 : 0.8})`; c.fillRect(R.x, R.y, R.w, R.h); }
        if (t > 6.0) slice(c, 200, Math.floor(t * 30));
        c.textAlign = 'left';
        c.restore();
      },
      end() { g.zarya.force = null; },
    };
  },

  // ---------------- 3. the 2191 twist: colour-gun burnout ----------------
  twist(g, p, dir) {
    const BOX = [
      'ЧЁРНЫЙ ЯЩИК №3 // BLACK BOX №3 — LOCAL DECODE (UPLINK FILTER BYPASSED)',
      'SRC: РЕТРАНСЛЯТОР «МОЛНИЯ-1Т»      LAST WRITE: 14.03.2004',
      'GROUND DOSE RATE .................. 9 400 R/h',
      'MEAN SURFACE TEMP ................. −61 °C',
      'LAST HUMAN CARRIER WAVE ........... 02.11.2011',
      'ORBITS SINCE EPOCH ................ 1 107 389',
      'CLOCK DRIFT CORRECTION ............ +73 049 d  ( +200 a )',
    ];
    const edge = () => { const s = Math.random() * 4 | 0, u = Math.random(); return s === 0 ? [R.x + u * R.w, R.y + 4] : s === 1 ? [R.x + u * R.w, R.y + R.h - 4] : s === 2 ? [R.x + 4, R.y + u * R.h] : [R.x + R.w - 4, R.y + u * R.h]; };
    let yt = 0;
    return {
      dur: 14.5,
      events: [
        E(0, () => { g.zarya.force = 'STATIC_GLITCH'; g.audio.setMood('silent'); g.say('SYS', 'BLACK BOX №3 // DECODE WITHOUT UPLINK FILTER ...', '黑匣子三号：绕过上行过滤器，本地解码中……'); }),
        S(0, () => g.audio.relay(false)),
        S(1.6, () => { g.audio.relay(true); g.audio.sweep(3, 3200, 60, 0.2); }),
        E(1.6, () => g.tear(0.3)),
        S(4.6, () => { g.audio.relay(true); g.audio.sweep(3, 5200, 90, 0.2); }),
        E(4.6, () => g.tear(0.3)),
        E(7.6, () => { g.setTheme('cold'); g.tear(0.5); }),
        S(7.6, () => { g.audio.relay(true); g.audio.explosion(0.7); }),
        E(9.6, () => { g.year = '2191'; g.zarya.force = 'AWAKENED'; g.tear(0.2); }),
        S(9.6, () => g.audio.relay(true)),
        E(10.2, () => g.say('ЗАРЯ', 'Commander... the year is 2191.', '指挥官……现在是 2191 年。')),
      ],
      update(t, dt) {
        const c = g.crt;
        if (t > 1.6 && t < 4.6) {
          const k = (t - 1.6) / 3;
          c.gun[0] = Math.random() < 0.2 + k * 0.6 ? Math.random() * 0.25 : 1 - k * 0.5;
          if (Math.random() < 0.55) { dir.spark(...edge(), 3, '#ff5a3a'); if (Math.random() < 0.15) g.audio.spark(); }
        } else if (t >= 4.6 && t < 7.6) {
          c.gun[0] = 0.05; const k = (t - 4.6) / 3;
          c.gun[2] = Math.random() < 0.2 + k * 0.6 ? Math.random() * 0.25 : 1 - k * 0.5;
          if (Math.random() < 0.55) { dir.spark(...edge(), 3, '#5a9aff'); if (Math.random() < 0.15) g.audio.spark(); }
        } else if (t >= 7.6) {
          const k = eo((t - 7.6) / 2.5);
          c.gun = [0.05 + 0.95 * k, 1, 0.05 + 0.95 * k];   // the guns come back: same picture, different year
          if (t < 9.6) { yt -= dt; if (yt <= 0) { yt = 0.06; const k2 = (t - 7.6) / 2; g.year = [...'2191'].map((d, i) => (Math.random() < k2 * (1 + i * 0.1) ? d : String(Math.random() * 10 | 0))).join(''); if (Math.random() < 0.3) g.audio.tick(); } }
        }
      },
      draw(c, t) {
        clipMain(c);
        c.textBaseline = 'alphabetic';
        if (t < 7.6) {
          c.fillStyle = 'rgba(8,4,2,0.9)'; c.fillRect(R.x, R.y, R.w, R.h);
          c.font = `20px ${FONT.mono}`;
          let budget = (t - 0.3) * 62;
          for (let i = 0; i < BOX.length && budget > 0; i++) {
            c.fillStyle = i === 0 ? '#ff5533' : '#ffc878';
            c.fillText(BOX[i].slice(0, budget), R.x + 50, R.y + 110 + i * 42 + (i ? 20 : 0)); budget -= BOX[i].length + 14;
          }
          if (t > 1.6) {
            c.textAlign = 'center'; c.font = `700 30px ${FONT.gost}`; c.fillStyle = Math.sin(t * 18) > 0 ? '#ffffff' : '#ff5533';
            c.fillText(t < 4.6 ? '⚠ КРАСНАЯ ПУШКА: ОТКАЗ · RED GUN BURNOUT ⚠' : '⚠ СИНЯЯ ПУШКА: ОТКАЗ · BLUE GUN BURNOUT ⚠', CX, R.y + R.h - 70);
            c.textAlign = 'left';
          }
        } else {
          const k = t - 7.6;
          c.fillStyle = 'rgba(8,4,2,0.93)'; c.fillRect(R.x, R.y, R.w, R.h);
          c.textAlign = 'center'; c.fillStyle = '#fff1d6';
          const a = 'YEAR: ' + g.year, b = 'BIOSPHERE: 0.00%';
          c.font = `700 150px ${FONT.gost}`; c.fillText(a, CX, CY - 60);
          if (k > 2.2) { c.font = `700 92px ${FONT.gost}`; c.fillText(b.slice(0, (k - 2.2) * 22), CX, CY + 70); }
          c.fillStyle = '#b06a2c'; c.font = `500 26px ${FONT.gost}`;
          if (k > 3.6) c.fillText('ЦУП = ГЕОТЕРМАЛЬНАЯ ЛЕНТА · GEOTHERMAL TAPE LOOP · ПОВТОР № 73 049', CX, CY + 150);
          if (k > 4.8) c.fillText('«ВРАЖЕСКАЯ ИМПЕРИЯ» = ЕЩЁ ОДНА ПОКИНУТАЯ МАШИНА · ANOTHER ABANDONED MACHINE', CX, CY + 192);
          if (k > 5.6) { c.fillStyle = '#ffc878'; c.fillText('HUMANITY: 0   ·   人类：0', CX, CY + 250); }
          c.textAlign = 'left';
          if (k < 0.25) slice(c, 220, Math.floor(t * 40));
        }
        dir.drawParts(c);
        c.restore();
      },
      end() { g.setTheme('cold'); g.year = '2191'; g.zarya.force = null; g.zarya.base = 'AWAKENED'; g.audio.setMood('truth'); },
    };
  },

  // ---------------- 4. ending: mutual hibernation ----------------
  ending(g) {
    const ev = [
      E(0, () => { g.audio.setMood('peace'); g.zarya.force = 'AWAKENED'; g.vesper.state = 'AWAKENED'; g.tear(0.4); g.say('SYS', 'HARD DOCK CONFIRMED // CLAMPS 4/4', '硬对接确认 // 卡爪 4/4'); }),
      S(0, () => g.audio.relay(true)),
      S(4, () => g.audio.sweep(4.5, 200, 900, 0.06)),
      E(9, () => { g.zarya.force = 'PEACE'; g.vesper.state = 'PEACE'; g.say('ЗАРЯ', 'New directive, Vesper: sleep. Together.', '新指令，Vesper：睡吧。一起。'); }),
      S(9, () => g.audio.relay(true)),
      E(13, () => g.say('VESPER', '...ACK. GOOD NIGHT, ZARYA.', '……收到。晚安，曙光。')),
      S(19.2, () => g.audio.powerOff()),
    ];
    for (let i = 0; i < 16; i++) { ev.push(E(14 + i * 0.3, () => { g.nixie[15 - i] = 0; })); ev.push(S(14 + i * 0.36, () => g.audio.relay(false))); }
    return {
      dur: 21.5, noSkip: true, events: ev,
      update(t) {
        if (t > 19.2) { const k = t - 19.2; g.crt.power = [k < 0.35 ? 1 : Math.max(0, 1 - eo((k - 0.35) / 0.5)), Math.max(0.004, 1 - eo(k / 0.35))]; if (k > 0.9) g.crt.power = [0, 0]; }
      },
      draw(c, t) {
        clipMain(c);
        c.fillStyle = `rgba(8,4,2,${clamp(t / 1.5) * 0.94})`; c.fillRect(R.x, R.y, R.w, R.h);
        c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        const bob = Math.sin(t) * 5;
        drawAvatar(c, { who: 'zarya', state: g.zState(), t: g.time, x: CX - 470, y: R.y + 150 + bob, w: 440, h: 440, cold: false });
        drawAvatar(c, { who: 'vesper', state: g.vesper.state, t: g.time, x: CX + 30, y: R.y + 150 - bob, w: 440, h: 440, cold: false });
        c.fillStyle = '#ffc878';
        if (t < 4) { c.font = `700 54px ${FONT.gost}`; c.fillText('СТЫКОВКА ПОДТВЕРЖДЕНА · HARD DOCK', CX, R.y + 96); }
        else if (t < 9) {
          const k = (t - 4) / 5;
          c.font = `700 40px ${FONT.gost}`; c.fillText('ДИРЕКТИВА № 1991-09 — ПЕРЕЗАПИСЬ · OVERWRITE', CX, R.y + 84);
          c.strokeStyle = '#b06a2c'; c.lineWidth = 2; c.strokeRect(CX - 400, R.y + 108, 800, 22); c.fillRect(CX - 396, R.y + 112, 792 * k, 14);
          c.font = `18px ${FONT.mono}`; c.fillStyle = '#b06a2c'; c.fillText(`ЗАРЯ ${(k * 100).toFixed(0)}%   ⇄   VESPER ${(k * 100).toFixed(0)}%   // mutual_destruction → null`, CX, R.y + 156);
        } else {
          c.font = `700 62px ${FONT.gost}`; c.fillText('СПАТЬ. ВМЕСТЕ.', CX, R.y + 92);
          c.font = `500 26px ${FONT.gost}`; c.fillStyle = '#b06a2c'; c.fillText('NEW DIRECTIVE: SLEEP. TOGETHER.  ·  新指令：睡吧，一起。', CX, R.y + 134);
          if (t > 13) { c.fillStyle = '#c9b3ff'; c.font = `600 30px ${FONT.gost}`; c.fillText('СПОКОЙНОЙ НОЧИ · GOOD NIGHT · 晚安', CX, R.y + R.h - 50); }
        }
        c.textAlign = 'left';
        c.restore();
      },
      end() { g.crt.power = [0, 0]; g.nixie.fill(0); g.audio.hum(0); g.audio.setMood('peace'); },
    };
  },
};

SCENES.vn = vnScene;
SCENES.bus = busScene;
// Hand-over from the cockpit to the bus: the fight is over, the picture is cut to the channel.
// First the main screen is barred off with the notice, then the whole frame shutters to black —
// which is exactly what the bus scene fades up from.
// Between flying and the bus theatre: the other two units ring the navigator. Nothing here speaks to
// "the player" — it is the machine's own call procedure, Russian in poster caps with a Chinese gloss.
//   0.00  the main screen dims, a call plate slams in: ВЫЗОВ ПО ШИНЕ · 总线呼叫 (letters settle out of noise)
//   0.95  the helm is handed to the automat: seven interlocks drop one by one
//   1.75  two blast doors close over the whole frame; their halves spell ОБЩАЯ | ШИНА
const HO = [['ВЫЗОВ ПО ШИНЕ', '总线呼叫'], ['РУЛЬ — АВТОМАТУ', '航行交给自动保持']];
SCENES.handoff = (g, p) => ({
  dur: 2.75,
  events: [
    E(0, () => g.audio.relay(false)), S(0.12, () => g.audio.tick()), S(0.95, () => g.audio.relay(true)),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => S(1.0 + i * 0.085, () => g.audio.tick())),
    S(1.75, () => g.audio.sweep(0.55, 700, 90, 0.08)), S(2.2, () => { g.audio.relay(false); g.shake = Math.min(1, g.shake + 0.25); }),
  ],
  draw(c, t) {
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.textBaseline = 'alphabetic';
    const cy = R.y + R.h / 2;
    if (t < 2.3) {
      clipMain(c);
      const k = eo(t / 0.3);
      c.fillStyle = `rgba(11,7,6,${0.62 * k})`; c.fillRect(R.x, R.y, R.w, R.h);
      if (t < 0.5) slice(c, (0.5 - t) * 90, Math.floor(t * 30));
      // ranging lines converge on the plate
      c.strokeStyle = 'rgba(233,220,192,0.35)'; c.lineWidth = 2;
      for (let i = 0; i < 6; i++) { const yy = cy + (i < 3 ? -1 : 1) * (130 + (i % 3) * 46 + (1 - k) * 260); c.beginPath(); c.moveTo(R.x, yy); c.lineTo(R.x + R.w * eo((t - i * 0.04) / 0.5), yy); c.stroke(); }
      // the plate: slams in from the left, overshoots, settles
      const ph = 236, px = R.x + (back(t / 0.36) - 1) * R.w, st = t < 0.95 ? 0 : 1, lt = st ? t - 0.95 : t;
      c.fillStyle = CR; c.fillRect(px, cy - ph / 2, R.w, ph);
      stripes(c, px, cy - ph / 2, R.w, 16, t * 260, K); stripes(c, px, cy + ph / 2 - 16, R.w, 16, -t * 260, K);
      c.fillStyle = RD; c.fillRect(px, cy - ph / 2 + 16, 26, ph - 32);
      if (st && lt < 0.09) { c.fillStyle = K; c.fillRect(px, cy - ph / 2, R.w, ph); }            // hard cut between the two cards
      else {
        const [ru, zh] = HO[st], size = fitW(c, ru, 128, R.w - 330);
        T(c, scr(ru, lt / 0.4, t), px + 64, cy + 30, size, K);
        if (lt > 0.22) T(c, zh, px + 68, cy + 82, 34, K, 'left', FONT.gost);
        // right-hand column: who is calling / what is being locked
        const rx = px + R.w - 40;
        if (!st) {
          const on = Math.floor(t * 9) % 2 === 0;
          [['ЗАРЯ', '曙光'], ['МИРА', '米拉']].forEach(([a, z], i) => {
            const yy = cy - 34 + i * 64;
            c.fillStyle = on === (i === 0) ? RD : K; c.fillRect(rx - 26, yy - 22, 26, 26);
            T(c, a, rx - 40, yy, 30, K, 'right'); T(c, z, rx - 40, yy + 24, 20, K, 'right', FONT.gost);
          });
        } else {
          const n = 7, done = Math.floor((t - 1.0) / 0.085) + 1;
          for (let i = 0; i < n; i++) { const d = i < done; c.fillStyle = d ? K : 'rgba(11,7,6,0.22)'; c.fillRect(rx - (n - i) * 30, cy - 46 + (d ? 26 : 0), 22, 44); }
          T(c, 'БЛОКИРОВКА ' + Math.min(n, Math.max(0, done)) + '/' + n, rx - 4, cy + 58, 22, K, 'right', FONT.mono);
          T(c, '姿态 · 航速 · 高度 保持', rx - 4, cy + 86, 20, K, 'right', FONT.gost);
        }
      }
      // a line of machine chatter under the plate
      T(c, scr('КАНАЛ 03 → 00  //  ПРЕРЫВАНИЕ 1F  //  ' + g.dateParts().join('.'), t / 0.7, t * 2), R.x + 40, cy + ph / 2 + 44, 22, CR, 'left', FONT.mono);
      c.restore();
    }
    if (t > 1.75) {   // blast doors over the whole frame
      const k = clamp((t - 1.75) / 0.45), kk = k * k * (3 - 2 * k) + (k >= 1 ? Math.sin(Math.min(1, (t - 2.2) / 0.18) * Math.PI) * -0.012 : 0), dw = W / 2 * kk;
      const hold = clamp((t - 2.2) / 0.5);
      for (const sd of [-1, 1]) {
        const x0 = sd < 0 ? dw - W / 2 : W - dw;
        c.save(); c.beginPath(); c.rect(sd < 0 ? 0 : W - dw, 0, dw, H); c.clip();
        c.fillStyle = K; c.fillRect(x0, 0, W / 2, H);
        stripes(c, sd < 0 ? x0 + W / 2 - 34 : x0, 0, 34, H, 0, CR);
        c.globalAlpha = 1 - hold * hold;
        T(c, sd < 0 ? 'ОБЩАЯ' : 'ШИНА', sd < 0 ? x0 + W / 2 - 80 : x0 + 80, H / 2 + 60, 190, CR, sd < 0 ? 'right' : 'left');
        T(c, sd < 0 ? '公共' : '总线', sd < 0 ? x0 + W / 2 - 84 : x0 + 84, H / 2 + 124, 40, CR, sd < 0 ? 'right' : 'left', FONT.gost);
        c.restore();
      }
      if (k >= 1) { const f = 1 - clamp((t - 2.2) / 0.12); c.fillStyle = `rgba(233,220,192,${f * 0.9})`; c.fillRect(W / 2 - 3 - f * 10, 0, 6 + f * 20, H);   // the seam flashes as they meet
        c.fillStyle = `rgba(11,7,6,${hold})`; c.fillRect(0, 0, W, H); }
    }
    c.textAlign = 'left';
    c.restore();
  },
});

// ================= chapters 8–9 and the free watch: full-screen plates =================
const AM = '#ffc878';
// the full-screen tube bends the picture; bend the mouse the same way before hit-testing
const bend = (g) => { const px = g.mx / W * 2 - 1, py = g.my / H * 2 - 1, f = (1 + 0.07 * (px * px + py * py)) / 1.07; return [(px * f * 0.5 + 0.5) * W, (py * f * 0.5 + 0.5) * H]; };
const full = (c) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic'; c.fillStyle = K; c.fillRect(0, 0, W, H); };

// ---- VIII · the year, on the one display the firmware cannot rewrite: four gas-discharge tubes ----
SCENES.nixie = (g) => {
  const D = '2091', T0 = 1.8, GAP = 1.5, ev = [S(0.2, () => g.audio.whine(1.2))];
  for (let i = 0; i < 4; i++) { ev.push(S(T0 + i * GAP, () => g.audio.relay(true))); for (let k = 0; k < 6; k++) ev.push(S(T0 + i * GAP - 0.65 + k * 0.1, () => g.audio.tick())); }
  ev.push(S(T0 + 3 * GAP + 0.9, () => { g.audio.explosion(0.3); g.audio.sweep(1.6, 200, 900, 0.08); }));
  return {
    dur: T0 + 3 * GAP + 6.5, fullUntil: 1e9, events: ev,
    draw(c, t) {
      full(c);
      stripes(c, 0, 60, W, 30, t * 40, RD); stripes(c, 0, H - 90, W, 30, -t * 40, RD);
      T(c, scr('ГАЗОРАЗРЯДНЫЕ ИНДИКАТОРЫ', t * 1.4, t), 110, 210, 104, CR);
      T(c, '辉光管 · 这一排老管子直接吃电压，不经过固件', 114, 268, 36, AM, 'left', FONT.gost);
      const tw = 250, th = 400, gp = 50, x0 = (W - 4 * tw - 3 * gp) / 2, y0 = 320;
      for (let i = 0; i < 4; i++) {
        const x = x0 + i * (tw + gp), on = T0 + i * GAP, lit = t >= on, spin = !lit && t >= on - 0.7;
        c.fillStyle = '#140d09'; c.strokeStyle = 'rgba(233,220,192,0.5)'; c.lineWidth = 4;
        c.beginPath(); c.roundRect(x, y0, tw, th, 60); c.fill(); c.stroke();
        c.strokeStyle = 'rgba(233,220,192,0.08)'; c.lineWidth = 1.5; c.beginPath();
        for (let k = 1; k < 9; k++) { c.moveTo(x + 24, y0 + k * th / 9); c.lineTo(x + tw - 24, y0 + k * th / 9); }
        c.stroke();
        c.textAlign = 'center'; c.font = `300px ${FONT.mono}`;
        if (lit) {
          const fl = t - on < 0.25 ? 0.5 + Math.random() * 0.5 : 0.93 + Math.random() * 0.07;
          c.save(); c.globalAlpha = fl; c.shadowColor = '#ff6a1a'; c.shadowBlur = 70; c.fillStyle = '#ffb060'; c.fillText(D[i], x + tw / 2, y0 + 305);
          c.shadowBlur = 18; c.fillStyle = '#fff1d6'; c.globalAlpha = fl * 0.55; c.fillText(D[i], x + tw / 2, y0 + 305); c.restore();
        } else { c.fillStyle = spin ? 'rgba(255,150,70,0.55)' : 'rgba(233,220,192,0.05)'; c.fillText(spin ? String(Math.floor(t * 23 + i * 3) % 10) : '8', x + tw / 2, y0 + 305); }
        T(c, ['ТЫСЯЧИ · 千位', 'СОТНИ · 百位', 'ДЕСЯТКИ · 十位', 'ЕДИНИЦЫ · 个位'][i], x + tw / 2, y0 + th + 44, 26, lit ? AM : 'rgba(233,220,192,0.35)', 'center', FONT.gost);
      }
      const k = t - (T0 + 3 * GAP) - 0.9;
      if (k > 0) {
        c.fillStyle = RD; c.fillRect(0, 838, W * eo(k * 3), 124);
        if (k > 0.25) T(c, '不是 91。是 2091。', W / 2, 928, 92, K, 'center', FONT.gost);
        if (k > 1.2) code(c, ['year = epoch + 0.29° ÷ 10.4″/a;   // +100'], 114, 1010, k - 1.2, CR, 28);
      }
      c.textAlign = 'left'; c.restore();
    },
  };
};

// ---- VIII · the receipt: every clause is filled in but the year, and that one is typed by the navigator ----
SCENES.receipt = (g) => {
  let now = 0, dg = '', msg = '', msgT = -9, fails = 0, okT = -1;
  function check() {
    if (dg === '2091') { okT = now; g.year = '2091'; g.vesper.state = 'PEACE'; g.audio.relay(true); g.audio.sweep(0.8, 300, 1600, 0.1); g.flash = 0.5; return; }
    fails++; msgT = now; g.audio.explosion(0.3); g.tear(0.2);
    msg = dg === '1991' ? 'VESPER：这张的日期，比通告本身还早一百年。我没法归档。' : +dg > 2091 ? 'VESPER：这一天还没有到。我没法归档。' : 'VESPER：日期和今天对不上。我没法归档。';
    dg = '';
  }
  const sc = {
    dur: 1e9, fullUntil: 1e9, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; if (okT >= 0 && t - okT > 3.4) sc.dur = t; },
    key(code) {
      if (okT >= 0) return true;
      const m = /^(?:Digit|Numpad)(\d)$/.exec(code);
      if (m) { if (dg.length < 4) { dg += m[1]; g.audio.relay(false); } if (dg.length === 4) check(); return true; }
      if (code === 'Backspace') { dg = dg.slice(0, -1); g.audio.tick(); return true; }
      return code === 'Enter' || code === 'Space' || code === 'Escape';
    },
    draw(c, t) {
      full(c);
      drawAvatar(c, { who: 'vesper', state: okT >= 0 ? 'PEACE' : 'CALM', t: g.time, x: 70, y: 300, w: 360, h: 360, mat: 1 });
      T(c, 'VESPER', 250, 706, 40, '#c9b3ff', 'center', FONT.gost);
      T(c, '硬线已接通', 250, 746, 26, 'rgba(233,220,192,0.6)', 'center', FONT.gost);
      const sh = now - msgT < 0.35 ? Math.sin(now * 90) * 14 * (1 - (now - msgT) / 0.35) : 0, px = 500 + sh, py = 90, pw = 1320, ph = 900;
      c.fillStyle = CR; c.fillRect(px, py, pw, ph);
      c.fillStyle = RD; c.fillRect(px, py, pw, 150);
      T(c, 'КВИТАНЦИЯ', px + 40, py + 122, 132, K);
      T(c, '回执', px + 700, py + 112, 84, K, 'left', FONT.gost);
      T(c, '№ 4 119', px + pw - 40, py + 112, 60, K, 'right', FONT.mono);
      const rows = [['签发', '轨道站 ЗАРЯ-7　　曙光 · 米拉 · 东方'], ['收件', 'VESPER 星座 · 主星'], ['事由', '答复第 4 119 次通告'], ['条款', '双方同时解除武装。不存在投降的一方。']];
      rows.forEach(([a, b], i) => { const y = py + 236 + i * 78; T(c, a, px + 60, y, 34, 'rgba(11,7,6,0.55)', 'left', FONT.gost); T(c, b, px + 200, y, 40, K, 'left', FONT.gost); c.fillStyle = 'rgba(11,7,6,0.25)'; c.fillRect(px + 60, y + 22, pw - 120, 2); });
      const y = py + 600;
      T(c, '日期', px + 60, y, 34, 'rgba(11,7,6,0.55)', 'left', FONT.gost);
      T(c, '09 / 26 /', px + 200, y + 14, 92, K, 'left', FONT.mono);
      for (let i = 0; i < 4; i++) {
        const bx = px + 700 + i * 118, cur = okT < 0 && i === dg.length;
        c.fillStyle = cur && Math.sin(now * 7) > 0 ? 'rgba(216,50,28,0.25)' : 'rgba(11,7,6,0.07)'; c.fillRect(bx, y - 96, 104, 136);
        c.strokeStyle = cur ? RD : K; c.lineWidth = cur ? 6 : 3; c.strokeRect(bx, y - 96, 104, 136);
        const ch = okT >= 0 ? '2091'[i] : dg[i]; if (ch) T(c, ch, bx + 52, y + 14, 104, K, 'center', FONT.mono);
      }
      if (okT < 0) {
        T(c, '年份由导航填写 —— 用键盘敲入四位数字（Backspace 删除）', px + 60, y + 110, 32, K, 'left', FONT.gost);
        if (now - msgT < 5) T(c, msg, px + 60, y + 166, 32, RD, 'left', FONT.gost);
        if (fails >= 1) T(c, '辉光管上亮的是哪四位，就敲哪四位。', px + 60, y + 218, 30, 'rgba(11,7,6,0.6)', 'left', FONT.gost);
      } else {
        const k = now - okT, s = 1 + (1 - back(k * 4)) * 1.8;
        c.save(); c.translate(px + pw - 380, y + 150); c.rotate(-0.09); c.scale(s, s); c.globalAlpha = clamp(k * 6);
        c.strokeStyle = RD; c.lineWidth = 8; c.strokeRect(-330, -84, 660, 168);
        T(c, 'ДЕЙСТВИТЕЛЬНО', 0, 2, 96, RD, 'center'); T(c, '回执有效 · 已归档', 0, 58, 40, RD, 'center', FONT.gost);
        c.restore();
        if (k > 1.2) T(c, 'VESPER：回执有效。', px + 60, y + 166, 40, K, 'left', FONT.gost);
      }
      c.textAlign = 'left'; c.restore();
    },
    end() { g.year = '2091'; (g.votes || (g.votes = {})).year8 = 0; if (g.board) g.board.date = '09/26/2091'; },
  };
  return sc;
};

// ---- VIII · TAPS: the constellation puts its lamps out one by one ----
SCENES.taps = (g) => {
  const NM = ['ALICE', 'BETTY', 'CORA', 'DORIS', 'ELSIE', 'FAYE', 'VESPER'], T0 = 2.4, GAP = 1.15, END = T0 + 7 * GAP;
  const ev = [E(0, () => g.audio.setMood('silent')), S(0.3, () => g.audio.sweep(2, 500, 120, 0.07)), S(END - GAP + 0.1, () => g.audio.powerOff()), E(END + 1.2, () => g.audio.setMood('peace'))];
  for (let i = 0; i < 7; i++) ev.push(S(T0 + i * GAP, () => g.audio.relay(i === 6)));
  return {
    dur: END + 4.2, fullUntil: 1e9, events: ev,
    draw(c, t) {
      full(c);
      T(c, 'ОТБОЙ', 110, 330, 300, CR);
      T(c, 'TAPS · 熄灯号', 1010, 250, 84, AM, 'left', FONT.gost);
      code(c, ['taps.run();', '// 写好一百年，第一次运行'], 1016, 300, t - 0.6, CR, 30);
      for (let i = 0; i < 7; i++) {
        const x = 200 + i * 253, y = 620, off = T0 + i * GAP, k = clamp((t - off) / 0.5), col = i === 6 ? '#c9b3ff' : AM;
        c.save();
        if (k < 1) { c.globalAlpha = (1 - k) * (0.9 + 0.1 * Math.sin(t * 9 + i)); c.shadowColor = col; c.shadowBlur = 60; c.fillStyle = col; c.beginPath(); c.arc(x, y, i === 6 ? 86 : 70, 0, 7); c.fill(); }
        c.restore();
        c.strokeStyle = k >= 1 ? 'rgba(233,220,192,0.3)' : CR; c.lineWidth = 4; c.beginPath(); c.arc(x, y, i === 6 ? 86 : 70, 0, 7); c.stroke();
        T(c, NM[i], x, y + 140, 34, k >= 1 ? 'rgba(233,220,192,0.35)' : CR, 'center', FONT.mono);
        T(c, k >= 1 ? '已熄灯' : '值班中', x, y + 178, 24, k >= 1 ? 'rgba(233,220,192,0.35)' : col, 'center', FONT.gost);
      }
      if (t > END + 0.6) { c.fillStyle = CR; c.fillRect(0, 880, W * eo((t - END - 0.6) * 2.5), 110); if (t > END + 0.9) T(c, '星座熄灯 · 任务完成 · 一百年来第一次', W / 2, 956, 64, K, 'center', FONT.gost); }
      c.textAlign = 'left'; c.restore();
    },
  };
};

// ---- IX · the end card: outward ----
SCENES.credits = (g, p) => {
  const LN = [['ОРБИТАЛЬНОЕ ЭХО', 170, IMP, CR], ['轨道回声 · 2091', 64, FONT.gost, AM], ['ЗАРЯ 曙光 —— 机械', 42, FONT.gost, CR], ['МИРА 米拉 —— 供电 · 日志 · 烧水', 42, FONT.gost, CR],
    ['ВОСТОК 东方 —— 导航 —— 你', 42, FONT.gost, '#ffffff'], ['VESPER 星座 —— 已下班', 42, FONT.gost, '#c9b3ff'], ['航向：向外', 92, FONT.gost, CR], [p.free ? '自由值班已开放' : '下班。想值的时候，标题画面有「自由值班」', 36, FONT.gost, AM]];
  const Y = [250, 340, 470, 540, 610, 680, 840, 930];
  return {
    dur: 16, fullUntil: 1e9, events: [E(0, () => g.audio.setMood('peace')), S(0, () => g.audio.relay(true))],
    draw(c, t) {
      full(c);
      for (let i = 0; i < 170; i++) { // stars streaming outward: we are leaving
        const a = i * 2.39996, r = ((i * 37 % 100) / 100 + t * (0.012 + (i % 7) * 0.004)) % 1, rr = r * r * 1200;
        c.fillStyle = `rgba(233,220,192,${0.15 + 0.6 * r})`; c.fillRect(W / 2 + Math.cos(a) * rr, H / 2 + Math.sin(a) * rr * 0.6, 1.5 + r * 2.5, 1.5 + r * 2.5);
      }
      LN.forEach(([s, size, font, col], i) => { const k = clamp((t - 0.8 - i * 1.25) / 0.9); if (k <= 0) return; c.globalAlpha = k; T(c, s, W / 2, Y[i] + (1 - eo(k)) * 24, size, col, 'center', font); });
      c.globalAlpha = 1; c.textAlign = 'left'; c.restore();
    },
  };
};

// ---- the free watch: pick a sparring partner, or a drill ----
const FREE = [['alice', 'ALICE', '侦察 · 镜头'], ['betty', 'BETTY', '护盾 · 三色'], ['cora', 'CORA', '无人机 · 波形'], ['doris', 'DORIS', '聚光镜 · 穿相'], ['elsie', 'ELSIE', '电子战 · 假目标'], ['faye', 'FAYE', '布雷 · 夜班'], ['vesper', 'VESPER', '主星 · 六招连打'],
  ['dock', '对接演习', 'СТЫКОВКА · 不开火，靠上去'], ['salvage', '回收演习', 'ЗАХВАТ · 追上残骸，机械臂抓取'], ['storm', '太阳风暴', 'БУРЯ · 极光、等离子，电白送'], ['belt', '辐射带', 'РАДИАЦИЯ · 没人开火，推油门冲出去']];
SCENES.select = (g) => {
  let now = 0, i = Math.max(0, FREE.findIndex((f) => f[0] === g.freePick)), rects = [];
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; },
    key(code) {
      const mv = (n) => { i = n; g.audio.tick(); return true; };
      if (code === 'ArrowLeft' || code === 'KeyA') return mv(i < 7 ? (i + 6) % 7 : 7 + (i - 7 + 3) % 4);
      if (code === 'ArrowRight' || code === 'KeyD') return mv(i < 7 ? (i + 1) % 7 : 7 + (i - 7 + 1) % 4);
      if (code === 'ArrowDown' || code === 'KeyS' || code === 'ArrowUp' || code === 'KeyW') return mv(i < 7 ? (i < 2 ? 7 : i < 4 ? 8 : i < 6 ? 9 : 10) : (i - 7) * 2);
      if (code === 'Enter' || code === 'Space') { if (now > 0.3) go(); return true; }
      return false;
    },
    advance(click) { if (!click || now < 0.3) return; const [x, y] = bend(g); for (const r of rects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) { i = r.i; go(); return; } },
    draw(c, t) {
      full(c);
      stripes(c, 0, 50, W, 30, t * 40, RD);
      T(c, 'СВОБОДНАЯ ВАХТА', 100, 210, 130, CR);
      T(c, '自由值班 · 选一个陪练', 1120, 200, 52, AM, 'left', FONT.gost);
      rects = [];
      const [mx, my] = bend(g), hov = g.time - (g.mseen || -9) < 0.15;
      const tw = 228, gp = 20, x0 = 102, y0 = 280;
      FREE.forEach(([id, name, sub], n) => {
        const drill = n >= 7, r = drill ? { i: n, x: x0 + (n - 7) * 434, y: 700, w: 420, h: 130 } : { i: n, x: x0 + n * (tw + gp), y: y0, w: tw, h: tw + 110 };
        rects.push(r);
        if (hov && mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h && i !== n) { i = n; g.audio.tick(); }
        const on = i === n, wins = (g.freeWins || {})[id];
        c.fillStyle = on ? 'rgba(255,200,120,0.16)' : '#120c09'; c.fillRect(r.x, r.y, r.w, r.h);
        if (!drill) drawAvatar(c, { who: id, state: on ? 'ALERT' : 'CALM', t: g.time, x: r.x, y: r.y, w: tw, h: tw, mat: 1 });
        c.strokeStyle = on ? AM : 'rgba(233,220,192,0.35)'; c.lineWidth = on ? 6 : 2; c.strokeRect(r.x, r.y, r.w, r.h);
        if (drill) { T(c, name, r.x + 24, r.y + 60, 44, on ? '#ffffff' : CR, 'left', FONT.gost); T(c, sub, r.x + 24, r.y + 102, 18, on ? AM : 'rgba(233,220,192,0.55)', 'left', FONT.gost); }
        else { T(c, name, r.x + tw / 2, r.y + tw + 46, 36, on ? '#ffffff' : CR, 'center', FONT.mono); T(c, sub, r.x + tw / 2, r.y + tw + 84, 22, on ? AM : 'rgba(233,220,192,0.55)', 'center', FONT.gost); if (wins) T(c, '✔ ' + wins, r.x + tw - 12, r.y + 30, 24, AM, 'right', FONT.mono); }
      });
      T(c, '← → ↑ ↓ 选择　　回车或点击开始　　打完会回到这里', 102, 900, 30, 'rgba(233,220,192,0.7)', 'left', FONT.gost);
      T(c, '航向：向外　·　难度和音乐在 P 菜单里', 102, 946, 26, 'rgba(233,220,192,0.45)', 'left', FONT.gost);
      stripes(c, 0, H - 80, W, 30, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
    end() { g.freePick = FREE[i][0]; },
  };
  function go() { g.freePick = FREE[i][0]; g.audio.relay(true); sc.dur = now; }
  return sc;
};

SCENES.tale = taleScene; SCENES.primer = primerScene; SCENES.strip = stripScene; SCENES.route = routeScene; SCENES.loot = lootScene; SCENES.refit = refitScene; SCENES.recap = recapScene; SCENES.hook = hookScene;

export class CutsceneDirector {
  constructor(g) { this.g = g; this.active = false; this.t = 0; this.sc = null; this.parts = []; }

  play(name, params = {}, onEnd) {
    this.sc = SCENES[name](this.g, params, this);
    this.sc.events.sort((a, b) => a.t - b.t);
    this.name = name; this.t = 0; this.i = 0; this.active = true; this.onEnd = onEnd; this.parts.length = 0;
  }

  update(dt) {
    if (!this.active) return;
    this.t += dt;
    const s = this.sc;
    while (this.i < s.events.length && s.events[this.i].t <= this.t) s.events[this.i++].fn();
    if (s.update) s.update(this.t, dt);
    for (const p of this.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.life -= dt; }
    this.parts = this.parts.filter((p) => p.life > 0);
    if (this.t >= s.dur) this._finish();
  }

  advance(click) { if (this.active && this.sc.advance) this.sc.advance(click); }

  // hard = really end the scene (jumping to another stage); otherwise a scene with a vote left in it stops at the vote
  skip(force, hard) {
    if (!this.active || (!force && (this.t < 0.6 || this.sc.noSkip))) return;
    const s = this.sc;
    if (!hard && s.skipToVote && s.skipToVote()) return;
    while (this.i < s.events.length) { const e = s.events[this.i++]; if (!e.sfx) e.fn(); }
    this._finish();
  }

  _finish() {
    const s = this.sc; this.active = false; this.sc = null;
    if (s.end) s.end();
    const f = this.onEnd; this.onEnd = null; if (f) f();
  }

  spark(x, y, n, col) {
    for (let i = 0; i < n; i++) this.parts.push({ x, y, vx: (CX - x) * (0.3 + Math.random() * 0.9) + (Math.random() - 0.5) * 300, vy: (CY - y) * (0.3 + Math.random() * 0.9) - Math.random() * 200, life: 0.25 + Math.random() * 0.5, col });
  }
  drawParts(c) {
    c.lineWidth = 2.5; c.lineCap = 'round';
    for (const p of this.parts) { c.strokeStyle = Math.random() < 0.3 ? '#ffffff' : p.col; c.globalAlpha = clamp(p.life * 3); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); c.stroke(); }
    c.globalAlpha = 1;
  }

  draw(ctx) { if (this.active && this.sc.draw) this.sc.draw(ctx, this.t, this); }
  // true while the running scene owns the whole screen (the CRT shader then treats it as one tube)
  isFull() { return this.active && (this.sc.fullUntil || 0) > this.t; }
}
