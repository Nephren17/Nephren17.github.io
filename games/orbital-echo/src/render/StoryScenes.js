// Full-screen story presentation:
//   drawTitle  — the title card shown before power-on (no cockpit in sight)
//   vnScene    — visual-novel style story scenes between fights: two agents on stage, a text box,
//                staging animation (slides, bobbing speaker, camera shake, flash, slammed-in cards)
import { W, H, FONT } from '../config.js';
import { drawAvatar } from './AvatarRenderer.js';
import { drawDemo } from './Demos.js';
import { drawPhoto, hasPhoto } from './Photos.js';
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
export function drawTitle(c, t, g) {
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
  T(c, '91', 866, 696, 80, RD);
  T(c, 'ORBITAL ECHO', 1090, 696, 80, CR);
  c.font = `24px ${FONT.mono}`; c.fillStyle = 'rgba(233,220,192,0.55)'; c.textAlign = 'left';
  TITLE_CODE.forEach((l, i) => c.fillText(l.slice(0, Math.max(0, (t - 1.2) * 30 - i * 14)), 66, 772 + i * 34));
  if (Math.sin(t * 5) > -0.2) {
    c.fillStyle = CR; c.fillRect(W - 760, 772, 700, 74);
    T(c, '点击 或 ENTER — 通电 · ПУСК', W - 410, 824, 40, K, 'center', FONT.gost, '700');
  }
  // difficulty: three boxes, ← → or a click
  if (g && g.DIFFS) {
    const bw = 150, gap = 12, x0 = W - 60 - 4 * bw - 3 * gap, y0 = 866;
    T(c, '难度', x0 - 24, y0 + 38, 30, CR, 'right', FONT.gost, '700');
    g.titleRects = [];
    g.DIFFS.forEach((d, i) => {
      const x = x0 + i * (bw + gap), on = i === g.diffI;
      c.fillStyle = on ? AM : 'rgba(11,7,6,0.85)'; c.fillRect(x, y0, bw, 56); c.strokeStyle = on ? AM : 'rgba(233,220,192,0.5)'; c.lineWidth = 3; c.strokeRect(x, y0, bw, 56);
      T(c, d.name, x + bw / 2, y0 + 40, 32, on ? K : CR, 'center', FONT.gost, '700');
      g.titleRects.push({ x, y: y0, w: bw, h: 56, i });
    });
    T(c, g.DIFFS[g.diffI].note + '　·　← → 或点击切换', W - 60, y0 + 88, 20, 'rgba(233,220,192,0.6)', 'right', FONT.gost, '500');
  }
  T(c, '游戏中按 P：暂停 / 设置（音量、音乐、难度）', W - 60, 976, 22, AM, 'right', FONT.gost, '600');
  if (g && g.cleared) { // the story has been finished once: the free watch can be entered straight from here
    const r = g.freeRect = { x: W - 520, y: 118, w: 460, h: 64 };
    c.fillStyle = 'rgba(11,7,6,0.85)'; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = AM; c.lineWidth = 3; c.strokeRect(r.x, r.y, r.w, r.h);
    T(c, '自由值班 · 按 F 或点这里', r.x + r.w / 2, r.y + 43, 30, AM, 'center', FONT.gost, '700');
  }
  if (g) { // the expedition: an endless run with equipment, open from the start
    const r = g.runRect = { x: W - 520, y: 196, w: 460, h: 64 }; let best = 0; try { best = Number(localStorage.getItem('orbital-echo-run')) || 0; } catch (e) { /* none */ }
    c.fillStyle = 'rgba(11,7,6,0.85)'; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = CR; c.lineWidth = 3; c.strokeRect(r.x, r.y, r.w, r.h);
    T(c, '远征 · 按 G 或点这里', r.x + r.w / 2, r.y + 43, 30, CR, 'center', FONT.gost, '700');
    T(c, best ? `捡装备、改装、一命打到底　·　最远第 ${best} 段` : '捡装备、改装、一命打到底', r.x + r.w, r.y + 92, 20, 'rgba(233,220,192,0.6)', 'right', FONT.gost, '500');
  }
  T(c, '你是这艘船上的导航智能体。操作在第一班里会教。', 66, 962, 22, 'rgba(233,220,192,0.7)', 'left', FONT.gost, '500');
  stripes(c, 0, H - 96, W, 40, -t * 60, RD);
  c.textAlign = 'left';
  c.restore();
}

// ---------------- visual-novel scenes ----------------
// who -> [portrait, name plate, colour]
const CAST = {
  'ЗАРЯ': ['zarya', 'ЗАРЯ · МЕХАНИКА · 机械', AM], 'МИРА': ['mira', 'МИРА · ПИТАНИЕ · 供电', '#9fd6c9'], 'VESPER': ['vesper', 'VESPER', '#c9b3ff'],
  'ALICE': ['alice', 'ALICE · 爱丽丝 · 侦察', '#d9c7a0'], 'BETTY': ['betty', 'BETTY · 贝蒂 · 护盾', '#c8c0d8'], 'CORA': ['cora', 'CORA · 科拉 · 无人机', '#c98a6a'],
  'DORIS': ['doris', 'DORIS · 多丽丝 · 聚光镜', '#a8b890'], 'ELSIE': ['elsie', 'E█████ · 电子战', '#d8d0e0'], 'FAYE': ['faye', 'FAYE · 费伊 · 布雷', '#c07a80'],
  'CAT': ['cat', '黑色的小东西', '#e0c060'], 'OWL': ['owl', '值班长', '#c9a070'],
  'ЦУП': [null, 'ЦУП · 地面指挥中心', '#ff9a4a'], 'SYS': [null, 'СИСТЕМА · 系统', CR], 'НАВ': [null, 'ВОСТОК · 东方 · 你', '#ffffff'],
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

// ---------------- the bus: a multi-agent channel as the stage ----------------
// The ship's processes talk on a shared channel. Every message has an avatar; before speaking an
// agent may draft its reasoning (shown streaming, then folded away once it speaks — or never shown
// at all, depending on the agent); anyone, the player included, can react to a message with a small
// pictogram; decisions are put to a vote; the task board on the right is the shared state.
//
// p = { title, lines: [ line | { vote } ] }
// line = [who, en, zh, { st, set, fx, card, demo,            (as in vnScene)
//          think: ['draft line', '~struck-out line', ...] | seconds (hidden reasoning),
//          react: [[who, emoji], ...],                       other agents' reactions
//          re: { emoji: line | [lines] },                    what the player's reaction provokes
//          board: { date, shift, title, tasks: [[done, text]], notes: [text] } }]
// vote = { id, q, opts: ['赞成', '反对', '弃权'], ai: [[who, optIndex]], then: { optIndex: [lines] } }
const SHORT = { 'ЗАРЯ': '曙光', 'МИРА': '米拉', 'НАВ': '东方', 'VESPER': 'VESPER', 'ЦУП': '地面', 'SYS': '系统' };
const EMOJI = ['✔', '☕', '★', '?', '!', '…', '✖'];
const SYM = `"Segoe UI Symbol","Segoe UI Emoji",${FONT.mono}`;
const B_CPS = 32, T_CPS = 75, B_HOLD = 4.6;
const SX = 70, SW = 1180, BX = 1300, BW = 560;      // stream column / board column

export function busScene(g, p, dir) {
  const queue = p.lines.slice();
  const msgs = [];
  const face = { zarya: 'CALM', mira: 'CALM', vesper: 'CALM' };
  const board = g.board || (g.board = { date: g.dateParts().join('/'), shift: '', title: '', tasks: [], notes: [], t: -9 });
  let now = 0, cur = null, vote = null, portrait = 'zarya', hits = [], started = false, fxLine = null, fxT = 0, pic = null, picT = 0, picN = 0, scroll = 0, maxScroll = 0, grab = null, boardH = 400;
  g.votes = g.votes || {};

  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, events: [],
    update(t) {
      now = t;
      if (!started) { if (t > 0.4) { started = true; next(); } return; }
      if (vote) return voteTick();
      if (!cur) return;
      if (cur.phase === 'think' && now - cur.tk0 >= cur.tkDur) speak(cur);
      if (cur.phase === 'say' && (now - cur.t0) * B_CPS >= cur.zh.length) { cur.phase = 'done'; cur.doneAt = now; }
      if (cur.phase === 'done') {
        for (const r of cur.pending) if (!r.shown && now - cur.doneAt > r.at) { r.shown = true; addReact(cur, r.who, r.e); }
        const over = hits.some((h) => (h.kind === 'emoji') && inside(h)), open = msgs.some((m) => m.open);
        const hold = B_HOLD + cur.pending.length * 0.5 + (cur.o.demo ? 6 : 0) + (cur.tkLines ? 1 : 0);
        if (scroll > 0 || grab) cur.doneAt = Math.max(cur.doneAt, now - hold + 1.5);        // reading back: nothing moves on under you
        else if (!over && !open && now - cur.doneAt > hold) next();
      }
    },
    // Scroll back through what has been said: the wheel, or hold the button on the stream and drag.
    wheel(dy) { if (vote) return; scroll = clamp(scroll - Math.sign(dy) * 130, 0, maxScroll); },
    press() { grab = { y: g.my, s: scroll, moved: false }; },
    move() { if (!grab || vote) return; const d = g.my - grab.y; if (Math.abs(d) > 8) grab.moved = true; if (grab.moved) scroll = clamp(grab.s + d, 0, maxScroll); },
    release() { const gr = grab; grab = null; if (gr && !gr.moved) sc.advance(true); },
    advance(click) {
      if (!started) return;
      if (scroll > 0 && !vote) { scroll = 0; return; }          // first click or ENTER: back to the newest line
      if (click) for (const h of hits) if (inside(h)) { if (h.fn() !== false) return; }
      if (vote) return;
      if (!cur) return;
      if (cur.phase === 'think') return speak(cur);
      if (cur.phase === 'say') { cur.t0 = now - cur.zh.length / B_CPS; return; }
      next();
    },
    draw(c, t) { draw(c, t); },
    // Skipping a scene never skips a decision: it fast-forwards to the next MAGI vote and stops there.
    voting() { return !!vote && vote.pick === null; },
    hasVote() { return !!vote; },
    skipToVote() {
      if (vote) return true;
      const i = queue.findIndex((l) => l && !Array.isArray(l) && l.vote);
      if (i < 0 || !started) return false;
      for (const l of queue.splice(0, i)) if (Array.isArray(l) && l[3] && l[3].board) { Object.assign(board, l[3].board); board.t = now; }
      cur = null; next(); return true;
    },
    end() { g.zarya.force = null; for (const l of queue) if (l && l.vote && g.votes[l.vote.id] === undefined) g.votes[l.vote.id] = 0; if (vote && vote.pick === null) g.votes[vote.def.id] = 0; },
  };
  // the full-screen tube bends the picture (CRTShader: q = p·(1+k·r²)/(1+k)); bend the mouse the same way
  const inside = (h) => {
    const px = g.mx / W * 2 - 1, py = g.my / H * 2 - 1, f = (1 + 0.07 * (px * px + py * py)) / 1.07;
    const x = (px * f * 0.5 + 0.5) * W, y = (py * f * 0.5 + 0.5) * H;
    return x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h;
  };
  // About a third of the lines draw a reaction from somebody else on the bus even when the script
  // does not ask for one (stable per line, so a replay looks the same).
  const hs = (str) => { let k = 7; for (let i = 0; i < str.length; i++) k = (k * 31 + str.charCodeAt(i)) >>> 0; return k; };
  function autoReact(who, zh, o) {
    if (o.react || who === 'SYS') return [];
    const k = hs(zh); if (k % 100 >= 32) return [];
    const others = ['ЗАРЯ', 'МИРА'].filter((w) => w !== who), w = others[(k >> 8) % others.length];
    const e = /[？?]\s*$/.test(zh) ? '?' : o.fx === 'shake' || /！/.test(zh) ? '!' : o.st === 'PEACE' ? (w === 'МИРА' ? '☕' : '…') : who === 'НАВ' ? '✔' : /……|\.\.\./.test(zh) ? '…' : ['✔', '✔', '★', '…', w === 'МИРА' ? '☕' : '!'][(k >> 12) % 5];
    const out = [[w, e]];
    if (who === 'НАВ' && (k >> 4) % 3 === 0) out.push([others[1 - others.indexOf(w)] || w, '✔']);
    return out;
  }

  function next() {
    if (cur) for (const r of cur.pending) if (!r.shown) { r.shown = true; addReact(cur, r.who, r.e); }   // reactions you clicked past still land
    if (!queue.length) { sc.dur = now; return; }
    const l = queue.shift();
    if (!Array.isArray(l)) { cur = null; vote = { def: l.vote, t0: now, pick: null, shown: 0, at: 0 }; g.audio.relay(true); return; }
    const [who, en, zh, o = {}] = l, cast = CAST[who] || [null];
    const m = { who, en, zh, o, cast, reacts: [], pending: (o.react || autoReact(who, zh, o)).map(([w, e], i) => ({ who: w, e, at: 0.5 + i * 0.5 })), open: false, born: now, phase: 'say', t0: now };
    if (o.think) {
      m.phase = 'think'; m.tk0 = now;
      if (Array.isArray(o.think)) { m.tkLines = o.think; m.tkDur = o.think.join('').length / T_CPS + 0.7; m.tkSec = o.thinkSec || Math.max(2, Math.round(m.tkDur * 1.6)); }
      else { m.tkDur = Math.min(2.6, o.think); m.tkSec = o.think; }
    }
    msgs.push(m); cur = m; scroll = 0; if (msgs.length > 400) msgs.shift();
    if (cast[0]) portrait = cast[0];
    if (m.phase === 'say') speak(m); else g.audio.tick();
  }
  function speak(m) {
    m.phase = 'say'; m.t0 = now;
    const o = m.o;
    if (m.cast[0]) face[m.cast[0]] = o.st || 'CALM';
    if (o.set) Object.assign(face, o.set);
    if (o.board) { Object.assign(board, o.board); board.t = now; }
    if (m.who !== 'НАВ') g.say(m.who, m.en, m.zh); else g.audio.tick();
    if (o.fx === 'shake') g.audio.explosion(0.35); else if (o.fx === 'flash' || o.card) g.audio.relay(true);
    fxLine = o.fx || o.card ? m : fxLine; fxT = now;
    // a photo off the cameras stays up while it is being talked about: until a card, a demo, { pic: false }, or six lines on
    if (o.pic !== undefined) { pic = o.pic && hasPhoto(o.pic) ? o.pic : null; picT = now; picN = 0; } else if (o.card || o.demo || ++picN > 6) pic = null;
  }
  function addReact(m, who, e) {
    let r = m.reacts.find((x) => x.e === e);
    if (!r) m.reacts.push(r = { e, who: [], t: now });
    r.who.push(who); r.t = now; g.audio.relay(false);
  }
  function playerReact(e) {
    const m = target(); if (!m) return false;
    m.mine = e; addReact(m, 'НАВ', e);
    const re = m.o.re && m.o.re[e];
    if (re) queue.unshift(...(Array.isArray(re[0]) ? re : [re]));
    if (cur === m && m.phase === 'done') m.doneAt = now - B_HOLD + 1.2;      // you have answered: move on shortly
  }
  // the message the reaction bar applies to: the newest one that has finished, is not yours and has no reaction of yours yet
  function target() { const m = cur; return m && m.phase === 'done' && m.who !== 'НАВ' && !m.mine ? m : null; }

  function voteTick() {
    const v = vote, d = v.def, age = now - v.t0;
    while (v.shown < d.ai.length && age > 1.8 + v.shown * 1.5) { (v.locks || (v.locks = []))[v.shown] = age; v.shown++; g.audio.relay(false); g.audio.sweep(0.25, 500, 1400, 0.06); }
    if (v.pick !== null && now - v.at > 3.4) {
      const n = d.opts.map(() => 0); for (const [, i] of d.ai) n[i]++; n[v.pick]++;
      let res = v.pick; n.forEach((k, i) => { if (k > n[res]) res = i; });
      g.votes[d.id] = res;
      msgs.push({ who: 'SYS', zh: `MAGI 决议「${d.q}」　${d.opts.map((s, i) => `${s} ${n[i]}`).join(' · ')}　→　${d.opts[res]}`, o: {}, cast: CAST.SYS, reacts: [], pending: [], born: now, phase: 'done', doneAt: now, t0: now - 99, mine: '-' });
      if (d.then && d.then[res]) queue.unshift(...d.then[res]);
      if (d.mine && d.mine[v.pick]) queue.unshift(...d.mine[v.pick]);      // your own word on it comes first
      vote = null; g.audio.relay(true); next();
    }
  }

  // ---- drawing ----
  function tile(c, m, x, y, s) {
    const who = m.cast[0], col = m.cast[2] || CR;
    c.fillStyle = '#17100c'; c.fillRect(x, y, s, s);
    if (who) drawAvatar(c, { who, state: m === cur ? face[who] : (m.o.st || 'CALM'), t: g.time, x, y, w: s, h: s, mat: 1 });
    else {
      c.save(); c.translate(x + s / 2, y + s / 2); c.strokeStyle = col; c.lineWidth = 3;
      if (m.who === 'НАВ') T(c, '>_', 0, 14, s * 0.46, col, 'center', FONT.mono);
      else if (m.who === 'ЦУП') { c.beginPath(); for (let n = 0; n < 5; n++) { const yy = -24 + n * 12, a = Math.abs(Math.sin(g.time * (4 + n * 1.3) + n * 2)) * s * 0.3 + 6; c.moveTo(-a, yy); c.lineTo(a, yy); } c.stroke(); }
      else { c.strokeRect(-s * 0.24, -s * 0.24, s * 0.48, s * 0.48); c.fillStyle = col; c.fillRect(-5, -5, 10, 10); }
      c.restore();
    }
    c.strokeStyle = col; c.lineWidth = 3; c.strokeRect(x, y, s, s);
  }
  const TXW = SW - 150;
  function layout(c, m) {
    c.font = m.who === 'НАВ' ? `32px ${FONT.mono}` : `500 34px ${FONT.gost}`;
    m.ls = wrap(c, m.zh, TXW);
    let h = 44;                                                     // name row
    if (m.o.think) {
      if (m.tkLines && (m.phase === 'think' || m.open)) h += 32 + m.tkLines.length * 30 + 8; else if (m.tkLines || m.phase === 'think') h += 40;
    }
    if (m.phase !== 'think') h += m.ls.length * 46;
    if (m.reacts.length) h += 50;
    m.h = Math.max(128, h + 14);
  }
  function drawMsg(c, m, y, t) {
    const col = m.cast[2] || CR, age = now - m.born, k = eo(age * 4), x = SX + (1 - k) * -40;
    c.globalAlpha = k * (m === cur || (vote && m === msgs[msgs.length - 1]) ? 1 : 0.62);
    tile(c, m, x, y + 6, 108);
    const tx = x + 132; let yy = y + 30;
    T(c, m.cast[1] || m.who, tx, yy, 24, col, 'left', FONT.gost, '700'); yy += 14;
    if (m.o.think) {
      const live = m.phase === 'think';
      if (m.tkLines && (live || m.open)) {
        T(c, live ? `思考中${'.'.repeat(1 + Math.floor(t * 3) % 3)}` : `▾ 已思考 ${m.tkSec} 秒`, tx, yy + 22, 20, 'rgba(233,220,192,0.6)', 'left', FONT.mono);
        if (!live) { const r = { kind: 'think', x: tx - 12, y: yy - 6, w: 420, h: 40, fn: () => { m.open = false; } }; hits.push(r); if (inside(r)) { c.fillStyle = 'rgba(255,200,120,0.12)'; c.fillRect(r.x, r.y, 330, r.h); } }
        c.fillStyle = 'rgba(233,220,192,0.25)'; c.fillRect(tx, yy + 32, 3, m.tkLines.length * 30);
        let b = live ? (now - m.tk0) * T_CPS : 1e9;
        m.tkLines.forEach((s, n) => {
          if (b <= 0) return;
          const strike = s[0] === '~', txt = strike ? s.slice(1) : s, shown = txt.slice(0, b), ly = yy + 56 + n * 30;
          c.font = `italic 22px ${FONT.gost}`; c.fillStyle = strike && b > txt.length ? 'rgba(233,220,192,0.38)' : 'rgba(233,220,192,0.72)'; c.textAlign = 'left'; c.fillText(shown, tx + 16, ly);
          if (strike && b > txt.length) { const w = c.measureText(txt).width; c.fillRect(tx + 16, ly - 8, w * clamp((b - txt.length) / 12), 2); }
          b -= txt.length + (strike ? 14 : 2);
        });
        yy += 32 + m.tkLines.length * 30 + 8;
      } else {
        if (live) { T(c, `思考中${'.'.repeat(1 + Math.floor(t * 3) % 3)}　${(now - m.tk0).toFixed(1)} 秒`, tx, yy + 24, 20, 'rgba(233,220,192,0.55)', 'left', FONT.mono); yy += 40; }
        else if (m.tkLines) {
          const r = { kind: 'think', x: tx - 12, y: yy - 6, w: 420, h: 44, fn: () => { m.open = true; } }, hov = inside(r);
          hits.push(r);
          c.fillStyle = hov ? 'rgba(255,200,120,0.22)' : 'rgba(233,220,192,0.07)'; c.fillRect(tx - 6, yy + 2, 250, 32);
          c.strokeStyle = hov ? AM : 'rgba(233,220,192,0.3)'; c.lineWidth = 1.5; c.strokeRect(tx - 6, yy + 2, 250, 32);
          T(c, `▸ 已思考 ${m.tkSec} 秒 · 点开`, tx + 6, yy + 25, 20, hov ? AM : 'rgba(233,220,192,0.7)', 'left', FONT.mono);
          yy += 40;
        }
      }
    }
    if (m.phase !== 'think') {
      const code = m.who === 'НАВ';
      c.font = code ? `32px ${FONT.mono}` : `500 34px ${FONT.gost}`; c.fillStyle = code ? '#ffffff' : m.who === 'SYS' ? AM : '#fff1d6'; c.textAlign = 'left';
      let b = Math.floor((now - m.t0) * B_CPS);
      m.ls.forEach((s, n) => { if (b > 0) c.fillText(s.slice(0, b), tx, yy + 36 + n * 46); b -= s.length; });
      yy += m.ls.length * 46;
    }
    if (m.reacts.length) {
      let rx = tx; yy += 12;
      for (const r of m.reacts) {
        const pop = back((now - r.t) * 5), names = r.who.map((w) => (w === 'НАВ' ? '你' : SHORT[w] || w)).join(' ');
        c.font = `600 18px ${FONT.gost}`; const w = 50 + c.measureText(names).width + 16, mine = r.who.includes('НАВ');
        c.save(); c.translate(rx + w / 2, yy + 18); c.scale(pop, pop);
        c.fillStyle = mine ? 'rgba(255,200,120,0.22)' : 'rgba(233,220,192,0.10)'; c.fillRect(-w / 2, -18, w, 36); c.strokeStyle = mine ? AM : 'rgba(233,220,192,0.4)'; c.lineWidth = 2; c.strokeRect(-w / 2, -18, w, 36);
        T(c, r.e, -w / 2 + 24, 9, 24, AM, 'center', SYM); T(c, names, -w / 2 + 44, 7, 18, 'rgba(233,220,192,0.8)', 'left', FONT.gost, '600');
        c.restore(); rx += w + 10;
      }
    }
    c.globalAlpha = 1;
  }
  function drawBoard(c, t) {
    const x = BX, y = 96, fl = clamp(1 - (now - board.t) * 1.5);
    // lay it out first: every line is wrapped to the board, and the board is as tall as what is on it
    const rows = [];
    c.font = `700 28px ${FONT.gost}`; wrap(c, board.title ? '▶ ' + board.title : '—', BW - 32).forEach((s2, i) => rows.push([s2, 28, '#fff1d6', '700', 16, i ? 34 : 40]));
    c.font = `500 24px ${FONT.gost}`;
    for (const [done, txt] of board.tasks) wrap(c, (done ? '☑ ' : '☐ ') + txt, BW - 60).forEach((s2, i) => rows.push([s2, 24, done ? 'rgba(233,220,192,0.45)' : CR, '500', i ? 62 : 30, i ? 30 : (rows.length && rows[rows.length - 1][1] === 28 ? 40 : 36)]));
    const notes = board.notes.slice(-6), nf = notes.length > 4 ? 18 : 20; c.font = `500 ${nf}px ${FONT.gost}`;
    notes.forEach((n) => wrap(c, '备注：' + n, BW - 40).forEach((s2, i) => rows.push([s2, nf, 'rgba(255,200,120,0.75)', '500', i ? 20 + nf * 3 : 20, i ? nf + 6 : nf + 12])));
    const h = Math.max(400, 96 + rows.reduce((a, r) => a + r[5], 0) + 18); boardH = h;
    c.fillStyle = 'rgba(11,7,6,0.9)'; c.fillRect(x, y, BW, h); c.strokeStyle = AM; c.lineWidth = 3; c.strokeRect(x, y, BW, h);
    c.fillStyle = AM; c.fillRect(x, y, BW, 46);
    T(c, '任务板 · ОБЩАЯ ШИНА', x + 16, y + 32, 22, K, 'left', FONT.gost, '700');
    T(c, board.date, x + BW - 16, y + 33, 26, K, 'right', FONT.mono);
    if (board.shift) T(c, board.shift, x + 16, y + 78, 18, 'rgba(233,220,192,0.55)', 'left', FONT.mono);
    let yy = y + 76;
    for (const [s2, size, col, wt, dx, dy] of rows) { yy += dy; T(c, s2, x + dx, yy, size, col, 'left', FONT.gost, wt); }
    if (fl > 0) { c.fillStyle = `rgba(255,200,120,${0.25 * fl})`; c.fillRect(x, y, BW, h); }
  }
  // ---- MAGI · Multi-Agent Generalized Intelligence ----
  // The ship decides by three units. Two of them are the other agents: each deliberates, then commits.
  // The third is navigation — the player — and it always falls to that one to settle it.
  // The picture is three slabs that fill the tube and lock into a hub: flat colour, heavy type, hard
  // edges. The agents are new, so their names are in Chinese; the cabinet they are racked in is old
  // hardware, so everything the machine itself prints is in Russian.
  const SHEAR = 0;
  function drawVote(c, t) {
    const v = vote, d = v.def, age = now - v.t0;
    const OPTC = [AM, RD, '#b9ad92'], DK = '#070504';
    hits.length = 0;                                   // nothing underneath is clickable while MAGI is up
    const ai = d.ai.map(([who, i], n) => ({ who, code: `${SHORT[who] || who}·${n + 1}`, name: `${who} / ${n ? 'ПИТАНИЕ' : 'МЕХАНИКА'}`, opt: n < v.shown ? i : null, col: (CAST[who] || [])[2] || AM, at: (v.locks && v.locks[n] !== undefined) ? v.locks[n] : 1.8 + n * 1.5, due: 1.8 + n * 1.5 }));
    const all = v.shown >= d.ai.length, done = v.pick !== null;
    const n = d.opts.map(() => 0); ai.forEach((u) => { if (u.opt !== null) n[u.opt]++; }); if (done) n[v.pick]++;
    let res = done ? v.pick : -1; if (done) n.forEach((q, i) => { if (q > n[res]) res = i; });
    const ruled = done && now - v.at > 0.9;
    // every lock-in kicks the whole panel
    let kick = 0; ai.forEach((u) => { if (u.opt !== null) kick = Math.max(kick, 1 - (age - u.at) * 4); }); if (done) kick = Math.max(kick, 1 - (now - v.at) * 4, ruled ? 1 - (now - v.at - 0.9) * 3 : 0);
    kick = clamp(kick);
    c.save();
    c.fillStyle = DK; c.fillRect(0, 78, W, H - 78 - 60);
    c.beginPath(); c.rect(0, 78, W, H - 138); c.clip();
    c.translate(W / 2 + (Math.random() - 0.5) * 22 * kick, H / 2 + (Math.random() - 0.5) * 16 * kick); c.translate(-W / 2, -H / 2);
    const slam = (delay) => back(clamp((age - delay) * 3.2));           // slabs slam in one after another
    const path = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
    const rules = (x, y, w, col) => { c.fillStyle = col; c.fillRect(x, y, w, 5); c.fillRect(x, y + 9, w, 2); };
    // ---- header: the case, in heavy type between double rules, and the small print ----
    rules(70, 100, 600, AM); rules(70, 204, 600, AM);
    T(c, 'MAGI', 66, 194, 118, AM, 'left', IMP);
    T(c, `КОД : ${String(d.id).toUpperCase()}`, 440, 142, 30, AM, 'left', FONT.mono, '700');
    const tick = age * 14 | 0, hx = (k) => ((k * 2654435761) >>> 8 & 0xffff).toString(16).toUpperCase().padStart(4, '0');
    [`ФАЙЛ : MAGI_${board.date.replace(/\//g, '')}`, `КВОРУМ : ${ai.filter((u) => u.opt !== null).length + (done ? 1 : 0)} / 3`, `СИНХР : ${hx(tick)} ${hx(tick + 7)}`].forEach((s, i) => T(c, s, 440, 166 + i * 17, 15, 'rgba(255,200,120,0.75)', 'left', FONT.mono));
    rules(W - 670, 100, 600, AM); rules(W - 670, 204, 600, AM);
    T(c, 'MULTI-AGENT GENERALIZED INTELLIGENCE', W - 70, 138, 25, AM, 'right', FONT.gost, '700');
    T(c, '多智能体通用智能', W - 70, 190, 46, AM, 'right', FONT.gost, '900');
    T(c, d.q, W / 2, 262, 40, '#fff1d6', 'center', FONT.gost, '700');
    // ---- geometry: the old three-block cabinet, stood on its head. Two slabs above, each with its
    // inner lower corner cut away; the third rises between them as a peak with both shoulders cut
    // parallel to those corners. Three short ties hold the blocks together. Nothing is written in the gap.
    const hub = [W / 2, 540];
    const A = [[70, 290], [900, 290], [900, 380], [720, 560], [70, 560]], B = [[1020, 290], [1850, 290], [1850, 560], [1200, 560], [1020, 380]];
    const Cs = [[70, 680], [710, 680], [920, 470], [1000, 470], [1210, 680], [1850, 680], [1850, 940], [70, 940]];
    const bar = (x1, y1, x2, y2, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
    const tieCol = (o) => (o !== null && o !== undefined ? OPTC[o] : `rgba(255,200,120,${0.4 + 0.2 * Math.sin(age * 8)})`);
    bar(900, 335, 1020, 335, ruled ? OPTC[res] : AM, 14);
    bar(810, 470, 865, 525, tieCol(ai[0] && ai[0].opt), 18); bar(1110, 470, 1055, 525, tieCol(ai[1] && ai[1].opt), 18);
    // ---- the two agent slabs ----
    [[A, ai[0], 0.05, -1], [B, ai[1], 0.2, 1]].forEach(([P, u, delay, side]) => {
      if (!u) return;
      const k = slam(delay), on = u.opt !== null, since = on ? age - u.at : 0, x0 = P[0][0], x1 = Math.max(...P.map((p) => p[0])), cx = (Math.min(...P.map((p) => p[0])) + x1) / 2;
      c.save(); c.translate(side * (1 - k) * 1000, 0);
      path(P);
      if (on) {
        const fl = since < 0.22 && (since * 30 | 0) % 2 === 0;       // strobe white as it locks
        c.fillStyle = fl ? '#ffffff' : OPTC[u.opt]; c.fill();
        if (ruled && u.opt !== res) { c.fillStyle = 'rgba(7,5,4,0.62)'; c.fill(); }
        T(c, u.code, x0 + 36, 366, 64, DK, 'left', FONT.gost, '900'); T(c, u.name, x0 + 40, 398, 22, DK, 'left', FONT.gost, '700');
        T(c, d.opts[u.opt], cx + side * 40, 516, 104, DK, 'center', FONT.gost, '900');
        T(c, `ФИКС. ${u.at.toFixed(1)} с`, x1 - 36, 326, 18, DK, 'right', FONT.mono, '700');
      } else {
        // deliberating: the slab breathes, hatching crawls across it, the options flicker past
        c.fillStyle = `rgba(255,200,120,${0.05 + 0.05 * Math.sin(age * 9 + side)})`; c.fill();
        c.save(); c.clip(); c.strokeStyle = 'rgba(255,200,120,0.10)'; c.lineWidth = 14; c.beginPath();
        for (let x = -300 + (age * 120) % 56; x < 1000; x += 56) { c.moveTo(x0 + x, 570); c.lineTo(x0 + x + 280, 280); } c.stroke(); c.restore();
        path(P); c.strokeStyle = u.col; c.lineWidth = 5; c.stroke();
        T(c, u.code, x0 + 36, 366, 64, u.col, 'left', FONT.gost, '900'); T(c, u.name, x0 + 40, 398, 22, 'rgba(233,220,192,0.7)', 'left', FONT.gost, '700');
        if (Math.sin(age * 10) > -0.3) T(c, '审议中', cx + side * 40, 500, 84, u.col, 'center', FONT.gost, '900');
        T(c, d.opts[(age * 11 | 0) % d.opts.length], x1 - 36, 326, 20, 'rgba(233,220,192,0.55)', 'right', FONT.gost, '700');
        const p = clamp(age / u.due); c.fillStyle = 'rgba(233,220,192,0.18)'; { const bx = cx + side * 40 - 150; c.fillRect(bx, 524, 300, 8); c.fillStyle = u.col; c.fillRect(bx, 524, 300 * p, 8); }
      }
      c.restore();
    });
    // ---- the third slab: yours. Its three cells are the switches. ----
    {
      const k = slam(0.35); c.save(); c.translate(0, (1 - k) * 600);
      const wait = !done, pulse = wait && all && Math.sin(age * 9) > 0;
      path(Cs); c.fillStyle = done ? OPTC[v.pick] : pulse ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.05)';
      if (done && now - v.at < 0.22 && ((now - v.at) * 30 | 0) % 2 === 0) c.fillStyle = '#ffffff';
      c.fill();
      if (ruled && v.pick !== res) { c.fillStyle = 'rgba(7,5,4,0.62)'; c.fill(); }
      if (!done) { path(Cs); c.strokeStyle = all ? '#ffffff' : 'rgba(255,255,255,0.5)'; c.lineWidth = all ? 7 : 4; c.stroke(); }
      const ink = done ? DK : '#ffffff';
      T(c, '东方·3', 106, 750, 60, ink, 'left', FONT.gost, '900'); T(c, 'ВОСТОК / НАВИГАЦИЯ　——　你', 330, 748, 22, done ? DK : 'rgba(233,220,192,0.75)', 'left', FONT.gost, '700');
      T(c, done ? 'ФИКС.' : all ? '等你的一票' : 'ОЖИДАНИЕ', 1814, 748, done ? 20 : 34, done ? DK : all ? '#ffffff' : 'rgba(233,220,192,0.4)', 'right', done ? FONT.mono : FONT.gost, '900');
      const cw = 540, gap = 30, cx0 = (W - d.opts.length * cw - (d.opts.length - 1) * gap) / 2, cy = 776, chh = 136;
      d.opts.forEach((s, i) => {
        const r = { x: cx0 + i * (cw + gap), y: cy, w: cw, h: chh }, sy = SHEAR * (r.x + r.w / 2 - W / 2);
        const hr = { x: r.x, y: r.y + sy, w: r.w, h: r.h }, hov = !done && inside(hr), sel = v.pick === i;
        if (done && !sel) c.globalAlpha = 0.22;
        c.fillStyle = sel ? DK : hov ? OPTC[i] : DK; c.fillRect(r.x, r.y, r.w, r.h);
        c.strokeStyle = OPTC[i]; c.lineWidth = hov || sel ? 8 : 4; c.strokeRect(r.x, r.y, r.w, r.h);
        if (!hov || sel) { c.fillStyle = OPTC[i]; c.fillRect(r.x, r.y, 22, r.h); }
        T(c, s, r.x + r.w / 2 + 8, r.y + 84, 70, hov && !sel ? DK : OPTC[i], 'center', FONT.gost, '900');
        T(c, `vostok.vote(${i + 1})`, r.x + r.w / 2 + 8, r.y + 118, 17, hov && !sel ? DK : 'rgba(233,220,192,0.55)', 'center', FONT.mono);
        c.globalAlpha = 1;
        if (!done && age > 0.5) hits.push({ kind: 'vote', ...hr, fn: () => { v.locks = v.locks || []; for (let q = v.shown; q < d.ai.length; q++) v.locks[q] = now - v.t0; v.pick = i; v.at = now; v.shown = d.ai.length; g.audio.relay(true); g.audio.sweep(0.3, 300, 1600, 0.08); } });
      });
      c.restore();
    }
    // ---- status box, top right of the slabs ----
    const st = ruled ? 'РЕШЕНИЕ ПРИНЯТО' : done ? 'ПОДСЧЁТ' : all ? 'ОЖИДАНИЕ БЛОКА 3' : 'ОБСУЖДЕНИЕ', sc2 = ruled ? OPTC[res] : all && !done ? '#ffffff' : RD;
    c.strokeStyle = sc2; c.lineWidth = 3; c.strokeRect(hub[0] - 190, 954, 380, 50); if (!ruled && Math.sin(age * 8) > 0) { c.fillStyle = sc2; c.globalAlpha = 0.15; c.fillRect(hub[0] - 190, 954, 380, 50); c.globalAlpha = 1; }
    T(c, st, hub[0], 989, 28, sc2, 'center', FONT.gost, '900');
    T(c, d.opts.map((s, i) => `${s} ${n[i]}`).join('   '), 70, 986, 22, 'rgba(233,220,192,0.6)', 'left', FONT.gost, '700');
    { const same = all && d.ai.length > 1 && d.ai.every((a) => a[1] === d.ai[0][1]);
      T(c, done ? '' : !all ? '两个单元正在审议。' : same ? '两个单元意见一致。你的一票照样记录在案。' : '两个单元已经表态。最后一票归你。', W - 70, 986, 22, 'rgba(233,220,192,0.6)', 'right', FONT.gost, '500'); }
    // ---- the ruling: a slab of its own, slammed across everything ----
    if (ruled) {
      // stamped on at a slant, the way a clerk hits a form. Top strip: what this is and the count;
      // below the rule, nothing but the ruling itself.
      const a = now - v.at - 0.9, kk = eo(a * 6), s2 = 1 + (1 - kk) * 2.2;
      c.save(); c.translate(W / 2, 552); c.rotate(-0.075 - (1 - kk) * 0.16); c.scale(s2, s2); c.globalAlpha = clamp(a * 8);
      const tally = d.opts.map((s3, i) => `${s3} ${n[i]}`).join('　');
      c.font = `900 168px ${FONT.gost}`; const wBig = c.measureText(d.opts[res]).width;
      c.font = `700 30px ${FONT.gost}`; const wTal = c.measureText(tally).width;
      const tw = Math.max(980, wBig + 260, wTal + 520), th = 356;
      c.fillStyle = DK; c.fillRect(-tw / 2 - 14, -th / 2 - 14, tw + 28, th + 28);
      c.fillStyle = OPTC[res]; c.fillRect(-tw / 2, -th / 2, tw, th);
      c.strokeStyle = DK; c.lineWidth = 8; c.strokeRect(-tw / 2 + 16, -th / 2 + 16, tw - 32, th - 32);
      c.fillStyle = DK; c.fillRect(-tw / 2 + 16, -th / 2 + 96, tw - 32, 6);
      T(c, '决议', -tw / 2 + 48, -th / 2 + 76, 46, DK, 'left', FONT.gost, '900'); T(c, 'РЕШЕНИЕ', -tw / 2 + 156, -th / 2 + 74, 24, DK, 'left', FONT.gost, '700');
      T(c, tally, tw / 2 - 48, -th / 2 + 74, 30, DK, 'right', FONT.gost, '700');
      T(c, d.opts[res], 0, th / 2 - 62, 168, DK, 'center', FONT.gost, '900');
      c.restore();
      if (a < 0.16) { c.fillStyle = `rgba(255,241,214,${0.7 * (1 - a / 0.16)})`; c.fillRect(0, 0, W, H); }
    }
    // intro flash
    if (age < 0.25) { c.fillStyle = `rgba(255,241,214,${0.8 * (1 - age / 0.25)})`; c.fillRect(0, 0, W, H); }
    c.restore(); c.globalAlpha = 1;
  }
  function drawBar(c, t, top) {
    const m = target();
    c.fillStyle = 'rgba(11,7,6,0.9)'; c.fillRect(SX, top, SW, 74);
    T(c, m ? `回应 ${SHORT[m.who] || m.who}：` : '回应：', SX + 18, top + 46, 22, m ? CR : 'rgba(233,220,192,0.3)', 'left', FONT.gost, '600');
    EMOJI.forEach((e, i) => {
      const r = { x: SX + 170 + i * 76, y: top + 8, w: 64, h: 58 }, hov = m && inside(r);
      c.fillStyle = hov ? 'rgba(255,200,120,0.3)' : 'rgba(233,220,192,0.06)'; c.fillRect(r.x, r.y, r.w, r.h);
      c.strokeStyle = m ? (hov ? AM : 'rgba(233,220,192,0.45)') : 'rgba(233,220,192,0.15)'; c.lineWidth = 2; c.strokeRect(r.x, r.y, r.w, r.h);
      T(c, e, r.x + r.w / 2, r.y + 41, 34, m ? AM : 'rgba(233,220,192,0.2)', 'center', SYM);
      if (m) hits.push({ kind: 'emoji', ...r, fn: () => playerReact(e) });
    });
    T(c, '点击 / ENTER 继续 · 滚轮或拖动回看 · ESC 跳过', SX + SW - 18, top + 46, 18, 'rgba(233,220,192,0.45)', 'right', FONT.mono);
  }
  function draw(c, t) {
    hits = [];
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic';
    const intro = eo(t / 0.5), fo = (fxLine && fxLine.o) || {}, ft = now - fxT;
    if (fo.fx === 'shake' && ft < 0.45) c.translate((Math.random() - 0.5) * 30 * (1 - ft / 0.45), (Math.random() - 0.5) * 30 * (1 - ft / 0.45));
    c.fillStyle = K; c.fillRect(-40, -40, W + 80, H + 80);
    stars(c, t, 70, 0.5); earth(c, t, H - 200);
    c.globalAlpha = 0.04; T(c, p.title || '', W - ((t * 40) % (W + 2600)) + 300, 600, 520, CR); c.globalAlpha = 1;
    // right column: the task board, and whoever has the floor
    c.globalAlpha = intro; drawBoard(c, t);
    const py = Math.max(520, 96 + boardH + 24), ps = Math.min(500, 1020 - py);
    drawAvatar(c, { who: portrait, state: face[portrait], t: g.time, x: BX + (BW - ps) / 2, y: py + Math.sin(t * 2) * 4, w: ps, h: ps, mat: 1 });
    if (cur && !cur.cast[0]) { c.fillStyle = 'rgba(11,7,6,0.55)'; c.fillRect(BX + (BW - ps) / 2 - 10, py - 10, ps + 20, ps + 20); }
    c.globalAlpha = 1;
    // the stream, newest at the bottom
    const back = scroll > 0 && !vote, demo = !back && cur && cur.o.demo, barTop = H - 150, bot = barTop - 10, top = demo || (pic && !back) ? 636 : 84;
    c.save(); c.beginPath(); c.rect(0, top, BX - 20, bot - top); c.clip();
    let y = bot + (back ? scroll : 0), total = 0;
    for (let i = msgs.length - 1; i >= 0; i--) { const m = msgs[i]; if (m.h === undefined || y > top - 40) layout(c, m); y -= m.h; total += m.h; if (y < bot && y + m.h > top - 40) drawMsg(c, m, y, t); }
    c.restore();
    maxScroll = Math.max(0, total - (bot - 84) + 30); if (scroll > maxScroll) scroll = maxScroll;
    if (back) {
      const tr = bot - 84, th2 = Math.max(40, tr * tr / (total + 1)), ty = 84 + (tr - th2) * (1 - scroll / Math.max(1, maxScroll));
      c.fillStyle = 'rgba(233,220,192,0.12)'; c.fillRect(BX - 34, 84, 6, tr); c.fillStyle = AM; c.fillRect(BX - 34, ty, 6, th2);
      c.fillStyle = 'rgba(11,7,6,0.92)'; c.fillRect(SX + SW / 2 - 230, bot - 50, 460, 40); c.strokeStyle = AM; c.lineWidth = 2; c.strokeRect(SX + SW / 2 - 230, bot - 50, 460, 40);
      T(c, '▼ 回看中 · 点击或 ENTER 回到最新', SX + SW / 2, bot - 23, 20, AM, 'center', FONT.gost, '600');
    }
    if (y < top) { const gr = c.createLinearGradient(0, top, 0, top + 60); gr.addColorStop(0, K); gr.addColorStop(1, 'rgba(11,7,6,0)'); c.fillStyle = gr; c.fillRect(0, top, BX - 20, 60); }
    if (demo) { const big = demo === 'blueprint'; drawDemo(c, demo, now - cur.t0, SX + (SW - (big ? 1040 : 860)) / 2, 90, big ? 1040 : 860, 510); }
    if (pic && !demo && !vote && !back) drawPhoto(c, pic, now - picT, SX + (SW - 884) / 2, 90);
    if (fo.card && cur === fxLine && !back) {
      const k = ft * 4, s2 = 0.62 * (1 + (1 - eo(k)) * 1.8);
      c.save(); c.translate(SX + SW / 2, 230); c.scale(s2, s2); c.globalAlpha = clamp(k * 2);
      c.font = `230px ${IMP}`; const bw = Math.max(700, c.measureText(fo.card.big).width + 120);
      c.fillStyle = RD; c.fillRect(-bw / 2, -190, bw, 250); T(c, fo.card.big, 0, 30, 230, K, 'center');
      if (fo.card.sub) { c.fillStyle = K; c.fillRect(-bw / 2, 60, bw, 56); T(c, fo.card.sub, 0, 100, 34, CR, 'center', FONT.gost, '700'); }
      c.restore(); c.globalAlpha = 1;
    }
    drawBar(c, t, barTop);
    if (vote) drawVote(c, t);
    c.fillStyle = K; c.fillRect(0, 0, W, 70 * intro); c.fillRect(0, H - 60 * intro, W, 60);
    stripes(c, 0, 70, W, 8, t * 60, RD);
    T(c, p.title || '', 60, 46, 30, CR); T(c, 'ШИНА · 总线', W - 60, 46, 24, AM, 'right', FONT.gost, '700');
    if (fo.fx === 'flash' && ft < 0.3) { c.fillStyle = `rgba(255,241,214,${0.8 * (1 - ft / 0.3)})`; c.fillRect(0, 0, W, H); }
    c.textAlign = 'left';
    c.restore();
  }
  return sc;
}


// The pointer for full-screen scenes. The whole picture goes through the tube's barrel curvature,
// so it is drawn where the glass will bend it back under the real mouse (same map as the hit tests).
export function drawPointer(c, g) {
  if (g.mseen === undefined) return;
  const px = g.mx / W * 2 - 1, py = g.my / H * 2 - 1, f = (1 + 0.07 * (px * px + py * py)) / 1.07;
  const x = W / 2 + (g.mx - W / 2) * f, y = H / 2 + (g.my - H / 2) * f;
  const idle = g.time - g.mseen, a = idle < 4 ? 1 : Math.max(0.35, 1 - (idle - 4) * 0.5), ck = g.time - (g.clickT ?? -9);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.lineJoin = 'round';
  if (ck < 0.35) { c.strokeStyle = '#fff1d6'; c.lineWidth = 3; c.globalAlpha = a * (1 - ck / 0.35); c.beginPath(); c.arc(x, y, 10 + ck * 90, 0, 7); c.stroke(); c.globalAlpha = a; }
  c.translate(x, y); c.shadowColor = 'rgba(255,150,60,0.9)'; c.shadowBlur = 14;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 34); c.lineTo(9, 26); c.lineTo(15, 40); c.lineTo(21, 37); c.lineTo(15, 24); c.lineTo(26, 24); c.closePath();
  c.fillStyle = '#fff1d6'; c.fill(); c.shadowBlur = 0; c.strokeStyle = '#1a0d06'; c.lineWidth = 2.5; c.stroke();
  c.restore();
}
