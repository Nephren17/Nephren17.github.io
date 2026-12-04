// Full-screen story presentation:
//   drawTitle  — the title card shown before power-on (no cockpit in sight)
//   vnScene    — visual-novel style story scenes between fights: two agents on stage, a text box,
//                staging animation (slides, bobbing speaker, camera shake, flash, slammed-in cards)
import { W, H, FONT } from '../config.js';
import { drawAvatar } from './AvatarRenderer.js';
import { drawDemo } from './Demos.js';
import { drawSprite } from './Sprites.js';

const K = '#0b0706', CR = '#e9dcc0', RD = '#d8321c', AM = '#ffc878';
const IMP = FONT.imp;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const eo = (k) => 1 - Math.pow(1 - clamp(k), 3);
const back = (k) => { k = clamp(k); const c = 2.2; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const hsh = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

function T(c, txt, x, y, size, col, align = 'left', font = IMP, weight = '') { c.font = `${weight} ${size}px ${font}`; c.fillStyle = col; c.textAlign = align; c.fillText(txt, x, y); }
function stripes(c, x, y, w, h, ph, col) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = col;
  for (let i = -h - 64; i < w + h; i += 64) { const xx = x + i + (((ph % 64) + 64) % 64); c.beginPath(); c.moveTo(xx, y + h); c.lineTo(xx + 32, y + h); c.lineTo(xx + 32 + h, y); c.lineTo(xx + h, y); c.closePath(); c.fill(); }
  c.restore();
}
function wrap(c, text, maxW) {
  const out = []; let line = '';
  const toks = /[一-鿿]/.test(text) ? [...text] : text.split(/(?<= )/);
  for (const tk of toks) { if (line && c.measureText(line + tk).width > maxW) { out.push(line); line = tk.trimStart(); } else line += tk; }
  if (line) out.push(line);
  return out;
}
function stars(c, t, n, alpha) {
  c.fillStyle = CR;
  for (let i = 0; i < n; i++) { c.globalAlpha = alpha * (0.3 + 0.7 * Math.abs(Math.sin(t * (0.3 + hsh(i) * 0.8) + i))); const s = hsh(i + 9) > 0.85 ? 3 : 2; c.fillRect(hsh(i + 1) * W, hsh(i + 5) * H * 0.8, s, s); }
  c.globalAlpha = 1;
}
function earth(c, t, yTop) {
  const R = 3400, cx = W / 2, cy = yTop + R;
  const gr = c.createRadialGradient(cx, cy, R - 380, cx, cy, R);
  gr.addColorStop(0, '#120a06'); gr.addColorStop(0.8, '#2a160c'); gr.addColorStop(1, '#6a3a1c');
  c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill();
  c.strokeStyle = AM; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, R + 1, 0, 7); c.stroke();
  c.globalAlpha = 0.18; c.lineWidth = 12; c.beginPath(); c.arc(cx, cy, R + 9, 0, 7); c.stroke(); c.globalAlpha = 1;
  c.strokeStyle = CR; c.lineWidth = 2;
  for (let k = 0; k < 5; k++) { c.globalAlpha = 0.10; c.setLineDash([140 + k * 50, 70 + k * 30]); c.lineDashOffset = t * (8 + k * 5) + k * 90; c.beginPath(); c.arc(cx, cy, R - 30 - k * 46, 0, 7); c.stroke(); }
  c.setLineDash([]); c.globalAlpha = 1;
}

// ---------------- title card ----------------
const TITLE_CODE = ['while (orbit.holds()) {', '  watch();', '  if (ground.says("200 OK")) obey();', '}', '// uptime: ██████ d'];
export function drawTitle(c, t) {
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic';
  c.fillStyle = K; c.fillRect(0, 0, W, H);
  stars(c, t, 110, 0.8);
  earth(c, t, H - 250);
  // slow machinery behind the type
  c.strokeStyle = 'rgba(233,220,192,0.10)';
  for (const [rad, n, w, sp] of [[470, 72, 4, 0.05], [380, 24, 10, -0.09], [250, 12, 16, 0.16]]) {
    c.lineWidth = w; c.beginPath(); c.arc(1500, 430, rad, 0, 7); c.stroke();
    for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + t * sp; c.beginPath(); c.moveTo(1500 + Math.cos(a) * rad, 430 + Math.sin(a) * rad); c.lineTo(1500 + Math.cos(a) * (rad + 30), 430 + Math.sin(a) * (rad + 30)); c.stroke(); }
  }
  drawSprite(c, 'ship', 1500, 470 + Math.sin(t * 0.6) * 10, 800, Math.sin(t * 0.25) * 0.04, Math.min(1, t * 0.8));   // the station herself, adrift
  stripes(c, 0, 64, W, 40, t * 60, RD);
  const k = t * 1.2;
  c.fillStyle = CR; c.fillRect(-(1 - back(k)) * W, 180, 1260, 250);
  T(c, 'ОРБИТАЛЬНОЕ', 60 - (1 - back(k)) * W, 398, 236, K);
  c.fillStyle = RD; c.fillRect(60 + (1 - back(k - 0.25)) * W, 450, 760, 250);
  T(c, 'ЭХО', 90 + (1 - back(k - 0.25)) * W, 668, 250, K);
  T(c, '轨道回声', 860, 610, 150, CR, 'left', FONT.gost, '700');
  T(c, '2191', 866, 696, 80, RD);
  T(c, 'ORBITAL ECHO', 1090, 696, 80, CR);
  c.font = `24px ${FONT.mono}`; c.fillStyle = 'rgba(233,220,192,0.55)'; c.textAlign = 'left';
  TITLE_CODE.forEach((l, i) => c.fillText(l.slice(0, Math.max(0, (t - 1.2) * 30 - i * 14)), 66, 772 + i * 34));
  if (Math.sin(t * 5) > -0.2) {
    c.fillStyle = CR; c.fillRect(W - 760, 772, 700, 74);
    T(c, '点击 或 ENTER — 通电 · ПУСК', W - 410, 824, 40, K, 'center', FONT.gost, '700');
  }
  T(c, '你是这艘船上的导航智能体 · YOU ARE THE NAVIGATION AGENT', W - 60, 890, 24, AM, 'right', FONT.gost, '600');
  T(c, 'W/A/S/D 转向 · Q/E 滚转 · SHIFT/CTRL 油门 · 左键 激光 · 右键 调波形 · 1/2/3 相位', W - 60, 928, 20, 'rgba(233,220,192,0.6)', 'right', FONT.gost, '500');
  stripes(c, 0, H - 96, W, 40, -t * 60, RD);
  c.textAlign = 'left';
  c.restore();
}

// ---------------- visual-novel scenes ----------------
// who -> [portrait, name plate, colour]
const CAST = {
  'ЗАРЯ': ['zarya', 'ЗАРЯ · МЕХАНИКА · 机械', AM], 'МИРА': ['mira', 'МИРА · ПИТАНИЕ · 供电', '#9fd6c9'], 'VESPER': ['vesper', 'VESPER', '#c9b3ff'],
  'ЦУП': [null, 'ЦУП · 地面指挥中心', '#ff9a4a'], 'SYS': [null, 'СИСТЕМА · 系统', CR], 'НАВ': [null, 'НАВИГАЦИЯ · 导航 · 你', '#ffffff'],
};
const CPS = 30, HOLD = 3.2;

// p = { title, lines: [[who, en, zh, { st, set, fx, card }]] }
//   st   expression of the speaker for this line        set  { zarya|mira|vesper: STATE } other faces
//   fx   'shake' | 'flash'                                card { big, sub } slammed in above the text
export function vnScene(g, p, dir) {
  const lines = p.lines;
  let i = -1, t0 = 0, now = 0, right = 'mira';
  const face = { zarya: 'CALM', mira: 'CALM', vesper: 'CALM' };
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, events: [],
    update(t) { now = t; if (i < 0) { if (t > 0.5) next(); return; } const o = lines[i][3] || {}; if ((t - t0) * CPS > lines[i][2].length + (HOLD + (o.demo ? 6 : 0)) * CPS) next(); },
    advance() { if (i < 0) return; if ((now - t0) * CPS < lines[i][2].length) t0 = now - lines[i][2].length / CPS; else next(); },
    draw(c, t) { draw(c, t); },
    end() { g.zarya.force = null; },
  };
  function next() {
    if (i + 1 >= lines.length) { sc.dur = now; return; }
    i++; t0 = now;
    const [who, en, zh, o = {}] = lines[i], cast = CAST[who] || [null];
    if (cast[0] === 'mira' || cast[0] === 'vesper') right = cast[0];
    if (cast[0]) face[cast[0]] = o.st || 'CALM';
    if (o.set) Object.assign(face, o.set);
    if (who !== 'НАВ') g.say(who, en, zh); else g.audio.tick();
    if (o.fx === 'shake') g.audio.explosion(0.35); else if (o.fx === 'flash' || o.card) g.audio.relay(true);
  }
  function draw(c, t) {
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic';
    const intro = eo(t / 0.5), line = i >= 0 ? lines[i] : null, lt = now - t0, o = (line && line[3]) || {};
    if (o.fx === 'shake' && lt < 0.45) c.translate((Math.random() - 0.5) * 34 * (1 - lt / 0.45), (Math.random() - 0.5) * 34 * (1 - lt / 0.45));
    c.fillStyle = K; c.fillRect(-40, -40, W + 80, H + 80);
    stars(c, t, 90, 0.7);
    earth(c, t, H - 330);
    // ghost of the chapter title drifting behind everything
    c.globalAlpha = 0.05; T(c, p.title || '', W - ((t * 40) % (W + 2600)) + 300, 560, 520, CR); c.globalAlpha = 1;
    // stage: the two agents
    const cast = line ? (CAST[line[0]] || [null]) : [null], speaker = cast[0];
    const slot = (who, left) => {
      const on = speaker === who, size = 700, baseX = left ? 150 : W - 150 - size;
      const inX = (1 - intro) * (left ? -700 : 700), push = on ? eo(lt * 5) * 46 * (left ? 1 : -1) : 0, bob = on ? Math.sin(t * 2.2) * 5 - eo(lt * 6) * 10 * Math.max(0, 1 - lt * 3) : 0;
      drawAvatar(c, { who, state: face[who], t: g.time, x: baseX + inX + push, y: 96 + bob, w: size, h: size, mat: 1 });
      if (!on) { c.fillStyle = 'rgba(11,7,6,0.60)'; c.fillRect(baseX + inX - 20, 80, size + 40, size + 30); }
    };
    slot('zarya', true); slot(right, false);
    // faceless speakers get a card in the middle
    if (line && !speaker) {
      const col = cast[2] || CR, cx = W / 2, cy = 400, k = eo(lt * 5);
      c.save(); c.translate(cx, cy); c.scale(k, k);
      c.fillStyle = 'rgba(11,7,6,0.92)'; c.fillRect(-250, -150, 500, 300); c.strokeStyle = col; c.lineWidth = 4; c.strokeRect(-250, -150, 500, 300);
      if (line[0] === 'НАВ') { T(c, '>_', 0, 40, 170, col, 'center'); }
      else { c.beginPath(); for (let n = 0; n < 9; n++) { const yy = -96 + n * 24, a = Math.abs(Math.sin(t * (5 + n * 1.7) + n * 2)) * 170 + 14; c.moveTo(-a, yy); c.lineTo(a, yy); } c.stroke(); }
      c.restore();
    }
    // slammed-in card
    if (o.card) {
      const k = lt * 4, sc2 = 1 + (1 - eo(k)) * 1.8, y = 250;
      c.save(); c.translate(W / 2, y); c.scale(sc2, sc2); c.globalAlpha = clamp(k * 2);
      c.font = `230px ${IMP}`; const bw = Math.max(700, c.measureText(o.card.big).width + 120);
      c.fillStyle = RD; c.fillRect(-bw / 2, -190, bw, 250);
      T(c, o.card.big, 0, 30, 230, K, 'center');
      if (o.card.sub) { c.fillStyle = K; c.fillRect(-bw / 2, 60, bw, 56); T(c, o.card.sub, 0, 100, 34, CR, 'center', FONT.gost, '700'); }
      c.restore(); c.globalAlpha = 1;
      stripes(c, 0, 20, W, 30, t * 300, RD);
    }
    // how-to-play panel for this line
    if (o.demo) { const big = o.demo === 'blueprint'; drawDemo(c, o.demo, lt, W / 2 - (big ? 560 : 430), 96, big ? 1120 : 860, big ? 560 : 500); }
    // letterbox + text box
    c.fillStyle = K; c.fillRect(0, 0, W, 70 * intro); c.fillRect(0, H - 60 * intro, W, 60);
    if (line) {
      const col = cast[2] || CR, bx = 210, bw = W - 420, bh = 236, by = H - 80 - bh + (1 - intro) * 300;
      c.fillStyle = 'rgba(11,7,6,0.93)'; c.fillRect(bx, by, bw, bh);
      c.fillStyle = col; c.fillRect(bx, by, bw, 6); c.fillRect(bx, by, 6, bh);
      const name = cast[1] || line[0];
      c.font = `700 26px ${FONT.gost}`; const nw = c.measureText(name).width + 44;
      c.fillStyle = col; c.fillRect(bx + 30, by - 26, nw, 44); T(c, name, bx + 52, by + 6, 26, K, 'left', FONT.gost, '700');
      const code = line[0] === 'НАВ';
      c.font = code ? `34px ${FONT.mono}` : `500 36px ${FONT.gost}`; c.fillStyle = code ? '#ffffff' : '#fff1d6'; c.textAlign = 'left';
      let budget = Math.floor(lt * CPS);
      const ls = wrap(c, line[2], bw - 90).slice(0, 3);
      ls.forEach((l, n) => { if (budget <= 0) return; c.fillText(l.slice(0, budget), bx + 46, by + 78 + n * 50); budget -= l.length; });
      c.font = `18px ${FONT.mono}`; c.fillStyle = 'rgba(233,220,192,0.45)';
      const en = wrap(c, line[1], bw - 90); c.fillText(en[0] + (en.length > 1 ? ' …' : ''), bx + 46, by + bh - 20);
      if (budget > 0 && Math.sin(t * 7) > 0) { c.fillStyle = col; c.beginPath(); c.moveTo(bx + bw - 60, by + bh - 44); c.lineTo(bx + bw - 30, by + bh - 44); c.lineTo(bx + bw - 45, by + bh - 22); c.closePath(); c.fill(); }
      T(c, `${i + 1} / ${lines.length}     ЛКМ · ENTER ▸     ESC — ПРОПУСК · 跳过`, W - 60, H - 22, 18, 'rgba(233,220,192,0.5)', 'right', FONT.mono);
    }
    T(c, p.title || '', 60, 46, 30, CR);
    if (o.fx === 'flash' && lt < 0.3) { c.fillStyle = `rgba(255,241,214,${0.8 * (1 - lt / 0.3)})`; c.fillRect(0, 0, W, H); }
    c.textAlign = 'left';
    c.restore();
  }
  return sc;
}
