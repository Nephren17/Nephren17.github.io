// Two full-screen plates for the equipment: the pick-one-of-three after a wreck is hauled in ("loot"),
// and the refit bay ("refit"), where the ship turns in 3-D and modules are bolted onto its six hardpoints.
import { W, H, FONT } from '../config.js';
import { SLOTS, MODS, CLS, COST_ZH } from '../game/Loadout.js';
import { drawShip, drawModule } from './HullCam.js';
import { RECT, F_MAIN } from '../config.js';
import { RECAP, CLUES, HOOK } from '../game/story/recap.js';
import { EVENT_ZH, WAVE_ZH } from '../game/CampaignManager.js';

const K = '#0b0706', CR = '#e9dcc0', RD = '#d8321c', AM = '#ffc878', IMP = FONT.imp, DIM = 'rgba(233,220,192,0.55)';
const S = (t, fn) => ({ t, fn, sfx: true });
const bend = (g) => { const px = g.mx / W * 2 - 1, py = g.my / H * 2 - 1, f = (1 + 0.07 * (px * px + py * py)) / 1.07; return [(px * f * 0.5 + 0.5) * W, (py * f * 0.5 + 0.5) * H]; };
const full = (c) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic'; c.fillStyle = K; c.fillRect(0, 0, W, H); };
function T(c, txt, x, y, size, col, align = 'left', font = FONT.gost, wt = '600') { c.font = `${wt} ${size}px ${font}`; c.fillStyle = col; c.textAlign = align; c.fillText(txt, x, y); }
function stripes(c, x, y, w, h, ph, col) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = col;
  for (let i = -h * 2 + (ph % (h * 2)); i < w + h; i += h * 2) { c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + h, y); c.lineTo(x + i + h * 2, y); c.lineTo(x + i + h, y + h); c.closePath(); c.fill(); }
  c.restore();
}
function wrap(c, text, maxW) { const out = []; let line = ''; for (const ch of text) { if (c.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out; }
const inR = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

const icon = (c, id, cx, cy, sz, spin) => drawModule(c, id, cx, cy, sz * 9, spin);
const FIT_ZH = (m) => (m.fit.includes('nose') ? '装在前面的挂点' : m.fit.includes('port') ? '装在左桅 / 右桅 / 背部 / 腹部 · 装哪边就往另一边推' : '装在尾舱') + (m.arc ? ' · 只管朝向的那一片' : '');

// ---- one card: the thing itself, its name, what it costs as pips, one line of what it does ----
function pips(c, x, y, n, col, label) { T(c, label, x, y + 15, 19, DIM); for (let i = 0; i < Math.max(n, 0); i++) { c.fillStyle = col; c.fillRect(x + 50 + i * 20, y, 15, 18); } if (!n) T(c, '0', x + 50, y + 15, 19, DIM); }
function card(c, g, id, r, on, t, n, dim) {
  const m = MODS[id], lv = g.gear.level(id), cx = r.x + r.w / 2;
  c.globalAlpha = dim ? 0.25 : 1;
  c.fillStyle = on ? 'rgba(255,200,120,0.14)' : '#120c09'; c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = on ? AM : 'rgba(233,220,192,0.35)'; c.lineWidth = on ? 6 : 2; c.strokeRect(r.x, r.y, r.w, r.h);
  { const py0 = r.y + 150, gr = c.createRadialGradient(cx, py0, 0, cx, py0, 190); gr.addColorStop(0, hexA(m.col, on ? 0.3 : 0.14)); gr.addColorStop(1, hexA(m.col, 0)); c.fillStyle = gr; c.fillRect(r.x + 4, r.y + 4, r.w - 8, 300);
    c.strokeStyle = hexA(m.col, on ? 0.7 : 0.3); c.lineWidth = 5; c.setLineDash([4, 14]); c.lineDashOffset = -t * (on ? 30 : 8); c.beginPath(); c.ellipse(cx, py0 + 84, 150, 26, 0, 0, 7); c.stroke(); c.setLineDash([]); }
  icon(c, id, cx, r.y + 150, on ? 76 : 66, t * (on ? 0.9 : 0.3) + n);
  T(c, m.zh, cx, r.y + 322, 48, on ? '#ffffff' : CR, 'center', FONT.gost, '700');
  { const tag = (lv ? `升级 Lv${lv} → ${lv + 1}` : '新装备') + (m.fu ? ' · 缴获' : ''), key = m.active ? '按键触发' : '一直生效';
    T(c, tag, cx - 12, r.y + 362, 24, lv ? '#5dff7a' : AM, 'right', FONT.gost, '700'); T(c, key, cx + 12, r.y + 362, 24, m.active ? '#ff6a50' : DIM, 'left'); }
  pips(c, r.x + 40, r.y + 388, m.cpu || 0, '#9fd8ff', '算力'); pips(c, r.x + r.w / 2 + 10, r.y + 388, m.pw || 0, '#ffc878', '能源');
  c.font = `500 24px ${FONT.gost}`; c.fillStyle = CR; c.textAlign = 'left';
  wrap(c, m.desc(Math.min(3, lv + 1)), r.w - 56).slice(0, 4).forEach((ln, k) => c.fillText(ln, r.x + 28, r.y + 450 + k * 31));
  c.globalAlpha = 1;
}
// ---- what came out of the wreck goes on the table. One thing: take it. Two or three: the mechanic and the purser each back one,
//      the navigator has the last word — and whoever he sides with puts in something extra. Before the first sortie: three from the store. ----
const SEAT = { Z: ['曙光', '#9fd8ff'], L: ['米拉', '#ffc878'], N: ['东方', '#5dff7a'] };
export function lootScene(g, p = {}) {
  const gear = g.gear, haul = !p.first && g.haul ? g.haul.filter((id) => gear.level(id) < 3) : [], stock = !p.first && !haul.length;
  const offer = haul.length ? haul : gear.offer(p.first ? 3 : 1, true); g.haul = null;
  const vote = haul.length >= 2, votes = {}, why = {};
  if (vote) {                                    // she wants the interesting one; she wants the one the books can carry. They never agree
    const zs = (id) => (MODS[id].fu ? 4 : 0) + (MODS[id].active ? 2 : 0) + (MODS[id].cpu || 0) + (MODS[id].pw || 0), ls = (id) => (gear.level(id) ? -3 : 0) + (MODS[id].cpu || 0) + (MODS[id].pw || 0);
    const z = offer.reduce((a, id) => (zs(id) > zs(a) ? id : a)), l = offer.filter((id) => id !== z).reduce((a, id) => (ls(id) < ls(a) ? id : a));
    votes.Z = offer.indexOf(z); votes.L = offer.indexOf(l);
    why.Z = MODS[z].fu ? '缴获的。我想拆开看看。' : MODS[z].active ? '能按键放的，劲大。' : '这个最结实。';
    why.L = gear.level(l) ? '升级不占新格子。' : !(MODS[l].cpu || MODS[l].pw) ? '不吃电，账好记。' : '三样里它最省。';
  }
  let now = 0, i = offer.length > 2 ? 1 : 0, rects = [], took = null, res = '';
  const cw = 520, gap = 34, x0 = (W - offer.length * cw - (offer.length - 1) * gap) / 2, y0 = 210, ch = 560;
  const head = p.first ? '库房 · 领一件' : stock ? '没拆出装备 · 库房补一件' : vote ? '表决 · 装哪一件' : '拆出来一件';
  const sc = {
    dur: offer.length ? 1e9 : 0.01, fullUntil: 1e9, vn: true, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    voting: () => vote && !took,
    update(t) { now = t; if (took && t - took.t > (vote ? 2.4 : 0.7)) sc.dur = t; },
    key(code) {
      if (took) return true;
      if (code === 'ArrowLeft' || code === 'KeyA') { i = (i + offer.length - 1) % offer.length; g.audio.tick(); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { i = (i + 1) % offer.length; g.audio.tick(); return true; }
      if (code === 'Enter' || code === 'Space') { if (now > 0.4) go(); return true; }
      return code === 'Escape';
    },
    advance(click) { if (!click || now < 0.4 || took) return; const [x, y] = bend(g); for (const r of rects) if (inR(r, x, y)) { i = r.i; go(); return; } },
    draw(c, t) {
      full(c);
      stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, 'ТРОФЕИ', 100, 170, 100, CR, 'left', IMP, '400');
      T(c, head, 560, 160, 44, AM, 'left', FONT.gost, '700');
      rects = [];
      const [mx, my] = bend(g), hov = g.time - (g.mseen || -9) < 0.15;
      offer.forEach((id, n) => {
        const r = { i: n, x: x0 + n * (cw + gap), y: y0, w: cw, h: ch }; rects.push(r);
        if (!took && hov && inR(r, mx, my) && i !== n) { i = n; g.audio.tick(); }
        card(c, g, id, r, i === n, t, n, took && took.i !== n);
        if (!vote) return;                                                       // the ballots under each card
        let k = 0; for (const who of ['Z', 'L', 'N']) {
          const at = who === 'N' ? (took ? took.i : i) : votes[who]; if (at !== n) continue;
          const [nm, col] = SEAT[who], yy = y0 + ch + 22 + k * 62, show = who === 'N' ? 1 : Math.min(1, Math.max(0, t * 1.5 - (who === 'L' ? 0.9 : 0.3))); k++;
          c.globalAlpha = show * (who === 'N' && !took ? 0.45 + 0.25 * Math.sin(t * 6) : 1);
          c.fillStyle = col; c.fillRect(r.x, yy, 96, 50); T(c, nm, r.x + 48, yy + 35, 28, K, 'center', FONT.gost, '700');
          T(c, who === 'N' ? (took ? '就这个。' : '……') : why[who], r.x + 112, yy + 35, 27, '#ffffff'); c.globalAlpha = 1;
        }
      });
      if (took && res) { c.fillStyle = 'rgba(8,5,6,0.92)'; c.fillRect(0, 960, W, 64); T(c, res, W / 2, 1002, 32, AM, 'center', FONT.gost, '700'); }
      else T(c, vote ? '你是第三票 · 点一件 · 跟谁一边，谁就多出一份力' : '点击或回车：拿走', W / 2, 1004, 24, 'rgba(233,220,192,0.7)', 'center');
      stripes(c, 0, H - 44, W, 24, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  function go() {
    took = { i, t: now }; gear.take(offer[i]); if (haul.length > 1) g.scrap = Math.min(3, (g.scrap || 0) + haul.length - 1);
    if (vote) {
      if (votes.Z === i) { g.hull = Math.min(100, (g.hull || 0) + 15); res = '二比一 · 曙光亲手装，顺手补了船壳：船体 +15'; }
      else if (votes.L === i) { g.scrap = Math.min(3, (g.scrap || 0) + 1); res = '二比一 · 米拉省下工时：探针 +1'; }
      else res = '一比一比一 · 按规矩，导航说了算';
    }
    g.audio.relay(true); g.audio.sweep(0.4, 400, 1600, 0.08);
  }
  sc.end = () => { if (!took && offer.length) gear.take(offer[i]); };     // skipped with N: you get the one that was highlighted
  return sc;
}

// ---- the refit bay ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hexA = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
export function refitScene(g) {
  const gear = g.gear; let now = 0, yaw = 0.62, pit = 0.34, drag = null, slot = 0, cur = Object.keys(gear.cur.own).length, rects = [], pts = [], idle = 0, msg = '', msgT = -9;
  const VX = 60, VY = 150, VW = 1120, VH = 800, CEN = [0, 0, 3.4], DIST = 31, F = 1050;
  const list = () => [...Object.keys(gear.cur.own), null];       // every module owned, then the "done" row
  const cam = () => {
    const cp = Math.cos(pit), dir = [Math.sin(yaw) * cp, Math.sin(pit), Math.cos(yaw) * cp];           // from the ship toward the camera
    const w = [-dir[0], -dir[1], -dir[2]], r = [Math.cos(yaw), 0, -Math.sin(yaw)], u = [w[1] * r[2] - w[2] * r[1], w[2] * r[0] - w[0] * r[2], w[0] * r[1] - w[1] * r[0]].map((v) => -v);
    const pos = [CEN[0] + dir[0] * DIST, CEN[1] + dir[1] * DIST, CEN[2] + dir[2] * DIST];
    return { pos, rot: (v) => [dot(v, r), dot(v, u), dot(v, w)], sun: (() => { const s = [-r[0] * 0.5 + u[0] * 0.7 + dir[0] * 0.6, -r[1] * 0.5 + u[1] * 0.7 + dir[1] * 0.6, -r[2] * 0.5 + u[2] * 0.7 + dir[2] * 0.6], l = Math.hypot(...s); return s.map((v) => v / l); })() };
  };
  const done = () => { g.audio.relay(true); sc.dur = now; };
  function apply() {
    const L = list(), id = L[cur];
    if (id === null) return done();
    { const at = gear.slotOf(id); if (at >= 0) { gear.unmount(at); slot = at; g.audio.tick(); return; } }       // already on: take it off
    if (!gear.fits(id, slot) || gear.cur.slots[slot]) { const to = SLOTS.findIndex((sl, k) => k < gear.nSlots && gear.fits(id, k) && !gear.cur.slots[k]); if (to >= 0) slot = to; else if (!gear.fits(id, slot)) { msg = `${MODS[id].zh}：${FIT_ZH(MODS[id])}，那里没有空位了`; msgT = now; g.audio.tick(); return; } }
    gear.mount(id, slot); g.audio.relay(false);
  }
  // the cone a hardpoint looks into, as a translucent fan in the 3-D view
  function fan(c, cm, cx, cy, sl, half, col, strong) {
    const P = (p) => { const v = cm.rot(sub(p, cm.pos)); return v[2] < 1 ? null : [cx + F * v[0] / v[2], cy - F * v[1] / v[2]]; };
    const f = sl.face, a0 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], e1 = (() => { const x = [a0[1] * f[2] - a0[2] * f[1], a0[2] * f[0] - a0[0] * f[2], a0[0] * f[1] - a0[1] * f[0]], l = Math.hypot(...x); return x.map((v) => v / l); })(), e2 = [f[1] * e1[2] - f[2] * e1[1], f[2] * e1[0] - f[0] * e1[2], f[0] * e1[1] - f[1] * e1[0]];
    const LEN = strong ? 12 : 9, rr = Math.tan(half) * LEN, o = [sl.p[0] + sl.out[0] * 0.8, sl.p[1] + sl.out[1] * 0.8, sl.p[2] + 0.6], apex = P(o); if (!apex) return;
    const rim = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.2832, q = P([o[0] + f[0] * LEN + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * rr, o[1] + f[1] * LEN + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * rr, o[2] + f[2] * LEN + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * rr]); if (!q) return; rim.push(q); }
    c.save(); c.globalCompositeOperation = 'lighter';
    const mid = rim[14], gr = c.createLinearGradient(apex[0], apex[1], (rim[0][0] + mid[0]) / 2, (rim[0][1] + mid[1]) / 2); gr.addColorStop(0, hexA(col, strong ? 0.42 : 0.1)); gr.addColorStop(1, hexA(col, 0));
    c.fillStyle = gr; for (let i = 0; i < 28; i++) { c.beginPath(); c.moveTo(apex[0], apex[1]); c.lineTo(rim[i][0], rim[i][1]); c.lineTo(rim[i + 1][0], rim[i + 1][1]); c.closePath(); c.fill(); }
    c.strokeStyle = hexA(col, strong ? 0.95 : 0.55); c.lineWidth = strong ? 2.5 : 1.2; c.setLineDash(strong ? [] : [8, 8]); c.beginPath(); rim.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); c.setLineDash([]);
    c.strokeStyle = hexA(col, strong ? 0.5 : 0.25); c.lineWidth = 1; c.beginPath(); for (const i of [0, 7, 14, 21]) { c.moveTo(apex[0], apex[1]); c.lineTo(rim[i][0], rim[i][1]); } c.stroke();
    c.restore();
  }
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    update(t, dt) {
      now = t;
      if (drag) { const [x, y] = bend(g); yaw -= (x - drag.x) * 0.006; pit = Math.max(-1.2, Math.min(1.2, pit + (y - drag.y) * 0.005)); drag.x = x; drag.y = y; idle = 0; }
      else if ((idle += dt) > 6) yaw += dt * 0.1;
    },
    key(code) {
      const L = list(), m = /^(?:Digit|Numpad)([1-9])$/.exec(code);
      if (m && +m[1] <= gear.nSlots) { slot = +m[1] - 1; g.audio.tick(); idle = 0; return true; }
      if (code === 'ArrowUp' || code === 'KeyW') { cur = (cur + L.length - 1) % L.length; g.audio.tick(); return true; }
      if (code === 'ArrowDown' || code === 'KeyS') { cur = (cur + 1) % L.length; g.audio.tick(); return true; }
      if (code === 'ArrowLeft' || code === 'KeyA') { slot = (slot + gear.nSlots - 1) % gear.nSlots; g.audio.tick(); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { slot = (slot + 1) % gear.nSlots; g.audio.tick(); return true; }
      if (code === 'Backspace' || code === 'Delete') { gear.unmount(slot); g.audio.tick(); return true; }
      if (code === 'Enter' || code === 'Space') { if (now > 0.3) apply(); return true; }
      if (code === 'Escape') { if (now > 0.3) done(); return true; }
      return false;
    },
    mouse(btn, down) {
      if (!down) { drag = null; return; }
      if (now < 0.3) return;
      const [x, y] = bend(g);
      for (const r of rects) if (inR(r, x, y)) { if (r.slot !== undefined) { slot = r.slot; g.audio.tick(); } else { cur = r.row; apply(); } return; }
      for (const q of pts) if (Math.hypot(x - q.x, y - q.y) < 34) { slot = q.i; g.audio.tick(); return; }
      if (x > VX && x < VX + VW && y > VY && y < VY + VH) drag = { x, y };
    },
    draw(c, t) {
      full(c);
      stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, 'ПЕРЕОБОРУДОВАНИЕ', 60, 132, 76, CR, 'left', IMP, '400');
      T(c, '改装', 720, 124, 44, AM, 'left', FONT.gost, '700');
      const L = list(); if (cur >= L.length) cur = L.length - 1; const cid = L[cur];
      // the ship
      c.fillStyle = '#080506'; c.fillRect(VX, VY, VW, VH); c.strokeStyle = 'rgba(233,220,192,0.35)'; c.lineWidth = 2; c.strokeRect(VX, VY, VW, VH);
      c.save(); c.beginPath(); c.rect(VX, VY, VW, VH); c.clip();
      c.strokeStyle = 'rgba(233,220,192,0.06)'; c.lineWidth = 1; c.beginPath(); for (let k = 1; k < 14; k++) { c.moveTo(VX + k * 80, VY); c.lineTo(VX + k * 80, VY + VH); } for (let k = 1; k < 10; k++) { c.moveTo(VX, VY + k * 80); c.lineTo(VX + VW, VY + k * 80); } c.stroke();
      const cm = cam(), cx = VX + VW / 2, cy = VY + VH / 2 - 40;
      { const gr = c.createRadialGradient(cx - 60, cy, 0, cx - 60, cy, 640); gr.addColorStop(0, 'rgba(255,200,120,0.13)'); gr.addColorStop(0.6, 'rgba(120,150,220,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(VX, VY, VW, VH);   // the bay's work light
        c.strokeStyle = 'rgba(233,220,192,0.07)'; c.lineWidth = 1.5; for (const r0 of [190, 330, 470]) { c.beginPath(); c.arc(cx - 60, cy, r0, 0, 7); c.stroke(); } }
      drawShip(c, cx, cy, F, cm.pos, cm.rot, cm.sun, gear);
      // coverage: every mounted directional module, and — brighter — what the highlighted module would cover on the highlighted hardpoint
      SLOTS.forEach((sl, n) => { const id = gear.cur.slots[n]; if (n < gear.nSlots && id && MODS[id].arc && sl.face && !(n === slot)) fan(c, cm, cx, cy, sl, sl.half * MODS[id].arc[gear.level(id) - 1], MODS[id].col, false); });
      { const sl = SLOTS[slot], id = cid && MODS[cid].arc && gear.fits(cid, slot) ? cid : gear.cur.slots[slot]; if (sl.face && id && MODS[id].arc) fan(c, cm, cx, cy, sl, sl.half * MODS[id].arc[Math.max(1, gear.level(id)) - 1], MODS[id].col, true); else if (sl.face) fan(c, cm, cx, cy, sl, sl.half, '#e9dcc0', false); }
      pts = [];
      SLOTS.forEach((s, n) => {
        if (n >= gear.nSlots) return;
        const v = cm.rot(sub([s.p[0] + s.out[0] * 1.5, s.p[1] + s.out[1] * 1.5, s.p[2] + s.out[2] * 1.5], cm.pos)); if (v[2] < 1) return;
        const x = cx + F * v[0] / v[2], y = cy - F * v[1] / v[2], on = n === slot, id = gear.cur.slots[n], ok = !cid || gear.fits(cid, n); pts.push({ i: n, x, y });
        c.globalAlpha = ok ? 1 : 0.35;
        { const free = !id && cid && ok && gear.slotOf(cid) < 0; c.fillStyle = on ? AM : free ? 'rgba(93,255,122,' + (0.25 + 0.2 * Math.sin(t * 5)) + ')' : K; c.strokeStyle = on ? '#ffffff' : free ? '#5dff7a' : id ? MODS[id].col : AM; } c.lineWidth = on ? 3 : 2; c.beginPath(); c.arc(x, y, on ? 20 + 3 * Math.sin(t * 6) : 15, 0, 7); c.fill(); c.stroke();
        T(c, String(n + 1), x, y + 8, 22, on ? K : AM, 'center', FONT.mono, '700');
        if (on) { const tx = s.zh + (s.dir ? '（管' + s.dir + '）' : '') + ' · ' + (id ? MODS[id].zh : '空'); c.font = `700 24px ${FONT.gost}`; const tw = c.measureText(tx).width + 20; c.fillStyle = 'rgba(8,5,6,0.85)'; c.fillRect(x - tw / 2, y - 62, tw, 34); T(c, tx, x, y - 37, 24, '#ffffff', 'center', FONT.gost, '700'); }
        c.globalAlpha = 1;
      });
      // inset: a little porthole — the view from the pilot's seat, with the patch of sky each module looks after glowing in it
      { const iw = 400, ih = 250, ix = VX + VW - iw - 18, iy = VY + VH - ih - 18, k = iw / RECT.main.w, mx = ix + iw / 2, my = iy + ih / 2;
        const rr = (x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
        c.save(); rr(ix, iy, iw, ih, 28); c.clip();
        let gr = c.createLinearGradient(0, iy, 0, iy + ih); gr.addColorStop(0, '#0b1226'); gr.addColorStop(1, '#04060b'); c.fillStyle = gr; c.fillRect(ix, iy, iw, ih);
        for (let i = 0; i < 70; i++) { const h1 = Math.sin(i * 127.1) * 43758.5, f1 = h1 - Math.floor(h1), h2 = Math.sin(i * 311.7) * 24634.6, f2 = h2 - Math.floor(h2), tw = 0.55 + 0.45 * Math.sin(t * (1 + f1 * 2) + i); c.fillStyle = `rgba(233,220,192,${(0.15 + 0.6 * f2 * f2) * tw})`; c.fillRect(ix + f1 * iw, iy + f2 * (ih - 40), 1 + 1.4 * f2, 1 + 1.4 * f2); }
        { const er = iw * 1.5, ey = iy + ih + er - 44;                                           // the Earth's limb along the sill, with its thin blue line of air
          gr = c.createRadialGradient(mx, ey, er * 0.93, mx, ey, er); gr.addColorStop(0, '#0a2236'); gr.addColorStop(1, '#3d86b8'); c.fillStyle = gr; c.beginPath(); c.arc(mx, ey, er, 0, 7); c.fill();
          c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(159,216,255,0.16)'; c.lineWidth = 16; c.beginPath(); c.arc(mx, ey, er + 6, 0, 7); c.stroke(); c.strokeStyle = 'rgba(190,230,255,0.7)'; c.lineWidth = 2; c.beginPath(); c.arc(mx, ey, er + 1, 0, 7); c.stroke(); }
        const tags = [];
        SLOTS.forEach((sl, n) => {
          if (!sl.face || n >= gear.nSlots) return; const id = gear.cur.slots[n], on = n === slot, pre = on && cid && MODS[cid].arc && gear.fits(cid, n) ? cid : id, arc = pre && MODS[pre].arc;
          const half = sl.half * (arc ? arc[Math.max(1, gear.level(pre)) - 1] : 1), x = mx + F_MAIN * sl.face[0] / sl.face[2] * k, y = my - 14 - F_MAIN * sl.face[1] / sl.face[2] * k, r = F_MAIN * Math.tan(half) * k;
          if (arc) { const col = MODS[pre].col, pu = on ? 0.82 + 0.18 * Math.sin(t * 5) : 1;
            gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, hexA(col, (on ? 0.5 : 0.26) * pu)); gr.addColorStop(0.75, hexA(col, (on ? 0.2 : 0.1) * pu)); gr.addColorStop(1, hexA(col, 0)); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
            c.strokeStyle = hexA(col, on ? 0.95 : 0.55); c.lineWidth = on ? 2 : 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
            c.strokeStyle = hexA(col, 0.6); c.lineWidth = 3; c.beginPath(); c.arc(x, y, r * 0.72, t * 1.3 + n * 1.7, t * 1.3 + n * 1.7 + 1.1); c.stroke();                     // a sweep going round inside it
            tags.push([MODS[pre].zh, x, y, '#ffffff']);
          } else { c.strokeStyle = on ? 'rgba(255,200,120,0.7)' : 'rgba(233,220,192,0.16)'; c.lineWidth = 1; c.setLineDash([3, 6]); c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.setLineDash([]); if (on) tags.push([sl.dir + ' · 空', x, y, AM]); }
        });
        c.globalCompositeOperation = 'source-over';
        c.strokeStyle = 'rgba(233,220,192,0.4)'; c.lineWidth = 1; c.beginPath(); c.arc(mx, my - 14, 7, 0, 7); c.moveTo(mx - 22, my - 14); c.lineTo(mx - 11, my - 14); c.moveTo(mx + 11, my - 14); c.lineTo(mx + 22, my - 14); c.moveTo(mx, my - 36); c.lineTo(mx, my - 25); c.moveTo(mx, my - 3); c.lineTo(mx, my + 8); c.stroke();
        for (const [txt, x, y, col] of tags) { c.font = `700 15px ${FONT.gost}`; const tw = c.measureText(txt).width + 12; c.fillStyle = 'rgba(4,6,11,0.6)'; c.fillRect(x - tw / 2, y - 11, tw, 21); T(c, txt, x, y + 5, 15, col, 'center', FONT.gost, '700'); }
        c.fillStyle = 'rgba(0,0,0,0.16)'; for (let y = iy; y < iy + ih; y += 3) c.fillRect(ix, y, iw, 1);
        gr = c.createRadialGradient(mx, my, ih * 0.35, mx, my, iw * 0.72); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)'); c.fillStyle = gr; c.fillRect(ix, iy, iw, ih);
        gr = c.createLinearGradient(ix, iy, ix + iw * 0.6, iy + ih); gr.addColorStop(0, 'rgba(255,255,255,0.09)'); gr.addColorStop(0.35, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(ix, iy, iw, ih);   // a glint on the glass
        c.restore();
        c.strokeStyle = 'rgba(11,7,6,0.9)'; c.lineWidth = 10; rr(ix - 3, iy - 3, iw + 6, ih + 6, 30); c.stroke();
        c.strokeStyle = 'rgba(233,220,192,0.6)'; c.lineWidth = 2; rr(ix - 8, iy - 8, iw + 16, ih + 16, 34); c.stroke(); rr(ix, iy, iw, ih, 28); c.stroke();
        c.fillStyle = CR; for (const [bx, by] of [[ix - 1, iy - 1], [ix + iw + 1, iy - 1], [ix - 1, iy + ih + 1], [ix + iw + 1, iy + ih + 1]]) { c.beginPath(); c.arc(bx, by, 3.2, 0, 7); c.fill(); }   // four rivets
        T(c, '驾驶位视野', ix + iw, iy - 20, 19, AM, 'right');
      }
      c.restore();
      // the hardpoints and the modules
      rects = [];
      const px = 1220, pw = 640;
      T(c, '挂点', px, 186, 30, AM, 'left', FONT.gost, '700');
      { const st = gear.st, bar = (x, label, v, max, over, warn) => { const w0 = 262, h0 = 26, y0 = 162, f = Math.min(1, v / max);   // the two budgets every module draws on
          c.fillStyle = '#120c09'; c.fillRect(x, y0, w0, h0); c.fillStyle = over > 0 ? RD : 'rgba(255,200,120,0.5)'; c.fillRect(x, y0, w0 * f, h0);
          c.strokeStyle = over > 0 ? '#ffffff' : 'rgba(233,220,192,0.5)'; c.lineWidth = over > 0 ? 2 : 1; c.strokeRect(x, y0, w0, h0);
          T(c, `${label} ${v}/${max}` + (over > 0 ? ' 过载 · ' + warn : ''), x + 8, y0 + 19, 17, over > 0 ? '#ffffff' : CR, 'left', FONT.gost, '700'); };
        bar(px + 100, '算力', st.cpu, st.cpuMax, st.cpuOver, `识别框慢 ${st.lag.toFixed(1)} 秒`); bar(px + 378, '能源', st.pw, st.pwMax, st.pwOver, `充能慢 ${Math.round((st.pwK - 1) * 100)}%`); }
      const sh = gear.nSlots > 7 ? 37 : 47;
      SLOTS.forEach((s, n) => {
        if (n >= gear.nSlots) return;
        const y = 198 + n * sh, on = n === slot, id = gear.cur.slots[n], ok = !cid || gear.fits(cid, n); rects.push({ slot: n, x: px, y, w: pw, h: sh - 4 });
        c.globalAlpha = ok ? 1 : 0.4;
        c.fillStyle = on ? 'rgba(255,200,120,0.18)' : '#120c09'; c.fillRect(px, y, pw, sh - 4); if (on) { c.fillStyle = RD; c.fillRect(px, y, 8, sh - 4); }
        const ty = y + sh / 2 + 6, fs = sh > 40 ? 25 : 22;
        T(c, `${n + 1}  ${s.zh}`, px + 22, ty, fs, on ? '#ffffff' : s.ext ? '#5ae6ff' : CR, 'left', FONT.gost, '700');
        T(c, id ? MODS[id].zh : '空', px + 200, ty, fs, id ? (MODS[id].fu ? '#5ae6ff' : CR) : DIM);
        const ai = id ? gear.actives.indexOf(id) : -1; if (ai >= 0) T(c, 'FG'[ai] + ' 键', px + pw - 16, ty, 23, AM, 'right', FONT.mono, '700');
        c.globalAlpha = 1;
      });
      const y1 = 560;
      T(c, '装备', px, y1 - 14, 30, AM, 'left', FONT.gost, '700');
      const tw = 206, th = 84, nm = L.length - 1, win = 3, top = Math.max(0, Math.min(Math.ceil(nm / 3) - win, Math.floor(cur / 3) - 1));       // tiles, three to a row; the grid scrolls with the highlight
      L.forEach((id, n) => {
        const row = Math.floor(n / 3); if (id === null || row < top || row >= top + win) return;
        const m = MODS[id], x = px + (n % 3) * (tw + 11), y = y1 + (row - top) * (th + 8), on = n === cur, at = gear.slotOf(id); rects.push({ row: n, x, y, w: tw, h: th });
        c.fillStyle = on ? 'rgba(255,200,120,0.2)' : '#120c09'; c.fillRect(x, y, tw, th); c.strokeStyle = on ? '#ffffff' : at >= 0 ? AM : 'rgba(233,220,192,0.25)'; c.lineWidth = on ? 3 : at >= 0 ? 2 : 1; c.strokeRect(x, y, tw, th);
        icon(c, id, x + 40, y + 40, 20, t * (on ? 0.9 : 0.2) + n);
        T(c, m.zh, x + 78, y + 32, 21, on ? '#ffffff' : m.fu ? '#5ae6ff' : CR, 'left', FONT.gost, '700');
        T(c, 'Lv' + gear.level(id), x + 78, y + 56, 16, DIM, 'left', FONT.mono, '400');
        for (let k = 0; k < (m.cpu || 0); k++) { c.fillStyle = '#9fd8ff'; c.fillRect(x + 112 + k * 11, y + 45, 8, 11); }
        for (let k = 0; k < (m.pw || 0); k++) { c.fillStyle = '#ffc878'; c.fillRect(x + 112 + k * 11, y + 62, 8, 11); }
        if (at >= 0) { c.fillStyle = AM; c.beginPath(); c.arc(x + tw - 20, y + th - 20, 14, 0, 7); c.fill(); T(c, String(at + 1), x + tw - 20, y + th - 13, 19, K, 'center', FONT.mono, '700'); }
        const ai = gear.actives.indexOf(id); if (ai >= 0) T(c, 'FG'[ai], x + tw - 50, y + th - 12, 22, '#ff6a50', 'center', FONT.mono, '700');
      });
      if (Math.ceil(nm / 3) > win) T(c, `${top ? '▲ ' : ''}${top + win < Math.ceil(nm / 3) ? '▼' : ''}`, px + pw, y1 - 14, 20, DIM, 'right');
      if (L.length === 1) T(c, '还没有装备。', px + 22, y1 + 30, 24, DIM);
      { c.fillStyle = '#9fd8ff'; c.fillRect(px, 846, 10, 12); T(c, '算力', px + 16, 858, 17, DIM); c.fillStyle = '#ffc878'; c.fillRect(px + 70, 846, 10, 12); T(c, '能源', px + 86, 858, 17, DIM);
        c.fillStyle = AM; c.beginPath(); c.arc(px + 156, 852, 9, 0, 7); c.fill(); T(c, '已装在几号挂点', px + 172, 858, 17, DIM); T(c, 'F G', px + 330, 858, 17, '#ff6a50', 'left', FONT.mono, '700'); T(c, '按键触发', px + 366, 858, 17, DIM); }
      { c.textAlign = 'left';                                                             // one line: what the highlighted thing does, here
        if (now - msgT < 3) { c.font = `500 22px ${FONT.gost}`; c.fillStyle = RD; wrap(c, msg, pw).slice(0, 2).forEach((ln, k) => c.fillText(ln, px, 892 + k * 28)); }
        else if (cid) { const m = MODS[cid]; c.font = `500 22px ${FONT.gost}`; c.fillStyle = CR; wrap(c, m.desc(Math.max(1, gear.level(cid))), pw).slice(0, 2).forEach((ln, k) => c.fillText(ln, px, 892 + k * 28)); } }
      const dr = { row: L.length - 1, x: px, y: 944, w: pw, h: 64 }, don = cur === L.length - 1; rects.push(dr);
      c.fillStyle = don ? AM : '#120c09'; c.fillRect(dr.x, dr.y, dr.w, dr.h); c.strokeStyle = AM; c.lineWidth = 3; c.strokeRect(dr.x, dr.y, dr.w, dr.h);
      T(c, '出发', dr.x + dr.w / 2, dr.y + 43, 34, don ? K : AM, 'center', FONT.gost, '700');
      T(c, '点装备：装上 / 卸下　　点船上的圆圈：换挂点　　拖动：转船　　绿圈：能装的空位', 60, 1010, 22, DIM);
      stripes(c, 0, H - 44, W, 24, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  return sc;
}

// ---- "previously": what happened, what still does not add up, what this chapter is ----
export function recapScene(g, { n }) {
  const R = RECAP[n], clues = CLUES.filter((q) => q.ch < n); let now = 0;
  const done = () => { if (now > 0.5) { g.audio.relay(false); sc.dur = now; } };
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; },
    key(code) { if (code === 'Enter' || code === 'Space' || code === 'Escape') { done(); return true; } return false; },
    mouse(btn, down) { if (down) done(); },
    draw(c, t) {
      full(c);
      stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, 'РАНЕЕ', 60, 136, 76, CR, 'left', IMP, '400');
      T(c, `前情提要 · 第 ${n} 章开始之前`, 390, 126, 38, AM);
      let y = 210; const X = 120, MW = W - 2 * X;
      const para = (label, text, col, size = 32) => {
        T(c, label, X, y, 26, AM, 'left', FONT.gost, '700'); y += 44;
        c.font = `500 ${size}px ${FONT.gost}`; c.fillStyle = col; c.textAlign = 'left';
        for (const ln of wrap(c, text, MW)) { c.fillText(ln, X, y); y += size + 14; }
        y += 22;
      };
      para('上一章', R.last, CR);
      T(c, R.solved ? '这一路上记过一笔的事' : '值班日志 · 记过一笔的事', X, y, 26, AM, 'left', FONT.gost, '700'); y += 46;
      clues.forEach((q, i) => {
        const fresh = q.ch === n - 1 && !R.solved, show = Math.min(1, Math.max(0, t * 3 - i * 0.35));
        c.globalAlpha = show; c.font = `500 28px ${FONT.gost}`;
        T(c, String(i + 1).padStart(2, '0'), X, y, 26, fresh ? RD : DIM, 'left', FONT.mono, '700');
        T(c, q.t, X + 56, y, 28, fresh ? '#ffffff' : 'rgba(233,220,192,0.78)', 'left', FONT.gost, fresh ? '700' : '500');
        if (fresh) T(c, '新', X - 34, y, 24, RD, 'left', FONT.gost, '700');
        if (R.solved) { const w0 = c.measureText(q.t).width; c.strokeStyle = 'rgba(233,220,192,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(X + 56, y - 9); c.lineTo(X + 56 + w0, y - 9); c.stroke(); }
        y += R.solved ? 36 : 42; c.globalAlpha = 1;
      });
      y += 12;
      if (R.solved) para('答案', R.solved, '#ffffff', 34);
      para('这一章', R.now, '#ffffff', 34);
      if (Math.sin(t * 5) > -0.3) T(c, '回车或点击 · 继续', W - 60, H - 84, 30, AM, 'right', FONT.gost, '700');
      stripes(c, 0, H - 44, W, 24, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  return sc;
}

// ---- the end of a chapter: the one open question, and what is next ----
export function hookScene(g, { n }) {
  const Hk = HOOK[n]; let now = 0;
  const done = () => { if (now > 0.8) { g.audio.relay(false); sc.dur = now; } };
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; },
    key(code) { if (code === 'Enter' || code === 'Space' || code === 'Escape') { done(); return true; } return false; },
    mouse(btn, down) { if (down) done(); },
    draw(c, t) {
      full(c);
      stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, `第 ${n} 章 · 完`, W / 2, 250, 44, AM, 'center', FONT.gost, '700');
      c.globalAlpha = Math.min(1, t * 1.2); T(c, '还没解开的', W / 2, 390, 28, DIM, 'center');
      c.font = `700 54px ${FONT.gost}`; c.fillStyle = '#ffffff'; c.textAlign = 'center';
      wrap(c, Hk.q, W - 400).forEach((ln, k) => c.fillText(ln, W / 2, 480 + k * 78));
      c.globalAlpha = Math.min(1, Math.max(0, t - 1.4)); T(c, '下一章', W / 2, 740, 28, DIM, 'center');
      T(c, Hk.next, W / 2, 800, 38, CR, 'center');
      c.globalAlpha = 1;
      if (t > 2 && Math.sin(t * 5) > -0.3) T(c, '回车或点击 · 继续', W - 60, H - 84, 30, AM, 'right', FONT.gost, '700');
      stripes(c, 0, H - 44, W, 24, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  return sc;
}

// ---- in flight: where each directional module works (drawn on the picture itself), the big gun (V),
// the two active modules (F, G) with their cooldowns, and what else is bolted on ----
export function drawGearHud(c, g, r) {
  const gear = g.gear, CXm = r.x + r.w / 2, CYm = r.y + r.h / 2;
  c.save(); c.textBaseline = 'alphabetic'; c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip();
  const bw = 196, bh = 38, y = r.y + r.h - bh - 64; let x = r.x + 14;
  const box = (key, name, ready, frac, right, hot) => {
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y, bw, bh);
    c.fillStyle = hot ? 'rgba(255,255,255,0.35)' : ready ? 'rgba(255,200,120,0.28)' : 'rgba(255,200,120,0.12)'; c.fillRect(x, y, bw * frac, bh);
    c.strokeStyle = ready ? '#ffffff' : 'rgba(255,200,120,0.5)'; c.lineWidth = ready ? 2.5 : 1.5; c.strokeRect(x, y, bw, bh);
    T(c, key, x + 10, y + 28, 25, ready ? '#ffffff' : AM, 'left', FONT.mono, '700');
    T(c, name, x + 36, y + 27, 19, ready ? '#ffffff' : DIM, 'left', FONT.gost, '700');
    T(c, right, x + bw - 8, y + 27, 18, ready ? AM : DIM, 'right', FONT.mono, '700');
    x += bw + 8;
  };
  { const u = gear.ult, busy = u.ch > 0 || u.sw > 0, tot = gear.ULT_CD * gear.st.ultK; box('V', '聚能光扫', !busy && u.cd <= 0, busy ? 1 : u.cd > 0 ? 1 - u.cd / tot : 1, busy ? '发射' : u.cd > 0 ? Math.ceil(u.cd) + 's' : '就绪', busy); }
  gear.actives.forEach((id, i) => { const cd = gear.cds[id] || 0, od = id === 'over' && gear.odT > 0; box('FG'[i], MODS[id].zh, cd <= 0, cd > 0 ? 1 - cd / gear.cdOf(id) : 1, od ? gear.odT.toFixed(1) : cd > 0 ? Math.ceil(cd) + 's' : '就绪', od); });
  const pas = gear.cur.slots.filter((id) => id && !MODS[id].active).map((id) => MODS[id].zh + (gear.level(id) > 1 ? gear.level(id) : ''));
  if (pas.length) T(c, pas.join(' · '), r.x + 16, y - 10, 18, 'rgba(255,200,120,0.75)', 'left', FONT.gost, '600');
  { const st = gear.st, w = []; if (st.cpuOver > 0) w.push(`算力过载：识别框慢 ${st.lag.toFixed(1)} 秒`); if (st.pwOver > 0) w.push(`能源过载：充能慢 ${Math.round((st.pwK - 1) * 100)}%`); if (w.length) T(c, w.join('　'), r.x + 16, y - 34, 18, '#ff6a50', 'left', FONT.gost, '700'); }
  if (g.run) T(c, `远征 · 第 ${Math.max(1, g.run.depth)} 段`, r.x + r.w - 14, r.y + r.h - 62, 22, AM, 'right', FONT.gost, '700');
  c.textAlign = 'left'; c.restore();
}

// ---- the lesson before the first module: Zarya explains what everything on board lives on ----
export function primerScene(g) {
  let now = 0; const done = () => { if (now > 0.6) { g.audio.relay(false); sc.dur = now; } };
  const COLS = [['ai', '要“认东西”的', ['凡是要“认东西”的装备，都得借咱们的脑子。', '脑子就这么大，这就是算力。', '借多了，东方你看东西就慢：识别框出得晚，自动炮也跟着慢。']], ['las', '用激光的', ['激光不是随时能打的：电先存进电容，攒满才放。', '这一类装备和主炮共用那只电容。', '装多了电不够分，充能就慢。']],
    ['drv', '推船的', ['太空里没有东西可蹬。要挪地方，只能往反方向喷。', '助推器装在左边，就只把船往右推。', '只装一边，往一边躲就比另一边快。']], ['hul', '钢板和罐子', ['钢板、电容、罐子。', '不用想，也不用电，装上就有用。', '装甲只挡它朝的那一面。']]];
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; },
    key(code) { if (code === 'Enter' || code === 'Space' || code === 'Escape') { done(); return true; } return false; },
    mouse(btn, down) { if (down) done(); },
    draw(c, t) {
      full(c); stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, 'ИНСТРУКТАЖ', 60, 136, 76, CR, 'left', IMP, '400'); T(c, '曙光：“站上只有一台计算机，我们三个都住在里面。先记住这一条。”', 640, 126, 32, AM);
      COLS.forEach(([k, lead, lines], n) => {
        const x = 70 + n * 450, y = 190, w = 420, h = 470 , show = Math.min(1, Math.max(0, t * 2 - n * 0.3)); c.globalAlpha = show;
        c.fillStyle = '#120c09'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(233,220,192,0.3)'; c.lineWidth = 2; c.strokeRect(x, y, w, h);
        T(c, lead, x + 24, y + 56, 30, AM, 'left', FONT.gost, '700');
        const ex = Object.keys(MODS).filter((id) => MODS[id].cls === k && !MODS[id].fu).slice(0, 2);
        ex.forEach((id, i) => { drawModule(c, id, x + 110 + i * 200, y + 170, 520, t * 0.5 + i + n); T(c, MODS[id].zh, x + 110 + i * 200, y + 262, 20, CR, 'center'); });
        c.font = `500 24px ${FONT.gost}`; c.fillStyle = CR; c.textAlign = 'left'; let yy = y + 316; for (const ln of lines) for (const l2 of wrap(c, ln, w - 48)) { c.fillText(l2, x + 24, yy); yy += 34; }
        c.globalAlpha = 1;
      });
      { const y = 700, bar = (x, label, v, max, note) => { c.fillStyle = '#120c09'; c.fillRect(x, y, 420, 34); c.fillStyle = v > max ? RD : 'rgba(255,200,120,0.5)'; c.fillRect(x, y, 420 * Math.min(1, v / max), 34); c.strokeStyle = CR; c.lineWidth = 1.5; c.strokeRect(x, y, 420, 34); T(c, `${label} ${v}/${max}`, x + 10, y + 25, 22, '#ffffff', 'left', FONT.gost, '700'); T(c, note, x, y + 66, 22, DIM); };
        const k = Math.floor(t * 1.2) % 2; bar(70, '算力', k ? 11 : 6, 8, k ? '超了：照样能飞，只是脑子慢' : '没超：一切照常'); bar(520, '能源', k ? 12 : 7, 8, k ? '超了：照样能打，只是充得慢' : '没超：一切照常');
        T(c, '算力是咱们三个的脑子，能源是反应堆那根母线。各 8 格。', 980, y + 25, 26, AM);
        T(c, '可以超装，船不会拦你。代价写在条上。', 980, y + 66, 22, CR); }
      { const cx = 420, cy = 880;                                                         // the ship from above, one booster on its port side
        c.strokeStyle = CR; c.lineWidth = 3; c.strokeRect(cx - 34, cy - 60, 68, 120); c.fillStyle = '#ffc878'; c.fillRect(cx - 64, cy - 22, 30, 44);
        const a = (x0, x1, col, lab) => { c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 6; c.beginPath(); c.moveTo(x0, cy); c.lineTo(x1, cy); c.stroke(); const d = x1 > x0 ? 1 : -1; c.beginPath(); c.moveTo(x1 + d * 18, cy); c.lineTo(x1, cy - 12); c.lineTo(x1, cy + 12); c.closePath(); c.fill(); T(c, lab, (x0 + x1) / 2, cy - 22, 22, col, 'center', FONT.gost, '700'); };
        a(cx + 50, cx + 50 + 190 + 30 * Math.sin(t * 4), '#ffc878', '往右：快'); a(cx - 80, cx - 150, DIM, '往左：照旧'); T(c, '助推器在左', cx - 50, cy + 60, 20, '#ffc878', 'center');
        T(c, '打完大家伙有整备时间：先拆残骸，拆出什么，才有什么可装。', 860, cy - 26, 26, CR); T(c, '每件东西都钉着铭牌：哪儿造的，哪一批。我会念给你听。', 860, cy + 14, 24, CR); T(c, '新装备第一次上天，我再说一句它怎么用。', 860, cy + 50, 22, DIM); }
      if (Math.sin(t * 5) > -0.3) T(c, '回车或点击 · 继续', W - 60, H - 84, 30, AM, 'right', FONT.gost, '700');
      stripes(c, 0, H - 44, W, 24, -t * 40, RD); c.textAlign = 'left'; c.restore();
    },
  };
  return sc;
}

// ---- stripping the wreck: the arm cuts her open (shown the first time only), five sealed crates drift out, and there is
//      time to open three. Racks and bus bars go straight in; modules go on the table for the vote. ----
const BAY = { cpu: { zh: '算力机柜', fx: '算力上限 +1', col: '#9fd8ff' }, pw: { zh: '母线铜排', fx: '能源上限 +1', col: '#ffc878' }, up: { zh: '成套备件', fx: '一件装备升一级', col: '#5dff7a' }, ext: { zh: '一截舱段', fx: '多两个挂点', col: '#5ae6ff' } };
export function stripScene(g, p = {}) {
  const gear = g.gear, mods = gear.offer(3), own = Object.keys(gear.cur.own).length, ext = !gear.cur.up.ext && own >= 2;
  const infra = [Math.random() < 0.5 ? 'cpu' : 'pw', ext ? 'ext' : own && Math.random() < 0.4 ? 'up' : Math.random() < 0.5 ? 'cpu' : 'pw'];
  const boxes = [...mods.map((id) => ({ k: 'mod', id })), ...infra.map((k) => ({ k }))].map((b) => ({ ...b, open: 0, known: false })), N = boxes.length, A = p.anim ? 4.4 : 0.6;
  for (let i = N - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [boxes[i], boxes[j]] = [boxes[j], boxes[i]]; }
  const info = (b) => (b.k === 'mod' ? { zh: MODS[b.id].zh, fx: (gear.level(b.id) ? '升一级' : '新装备') + (MODS[b.id].fu ? ' · 缴获' : ''), col: MODS[b.id].col } : BAY[b.k]);
  let now = 0, sel = 0, left = Math.min(3, N), scans = Math.min(3, g.scrap || 0) + gear.eff('scope'), rects = [], doneT = 0; const haul = [];
  g.scrap = 0; g.haul = null;
  function open(i) {
    const b = boxes[i]; if (b.open || !left || doneT || now < A) return; b.open = now; left--;
    if (b.k === 'mod') haul.push(b.id); else if (b.k === 'up') { if (!gear.upgradeRandom()) gear.addUp('pw'); } else gear.addUp(b.k);
    g.audio.relay(true); g.audio.sweep(0.3, 500, 1500, 0.07);
    if (!left) { g.haul = haul; doneT = now; }
  }
  const rest = () => { for (let i = 0; i < N && left; i++) if (!boxes[i].open) { boxes[i].open = now || 0.01; left--; const b = boxes[i]; if (b.k === 'mod') haul.push(b.id); else if (b.k === 'up') { if (!gear.upgradeRandom()) gear.addUp('pw'); } else gear.addUp(b.k); } g.haul = haul; doneT = doneT || now || 0.01; };
  function scan(i) { const b = boxes[i]; if (!scans || b.open || b.known || now < A) { g.audio.tick(); return; } scans--; b.known = true; g.audio.sweep(0.4, 1800, 600, 0.06); }
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { if (p.anim && now < 2.3 && t >= 2.3) { g.audio.explosion(0.35); } now = t; if (doneT && t - doneT > 1.6) sc.dur = t; },
    key(code) {
      if (doneT) return true;
      if (now < A) { if (code === 'Enter' || code === 'Space' || code === 'Escape') now = A; return true; }
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (m && +m[1] <= N) { sel = +m[1] - 1; open(sel); return true; }
      if (code === 'ArrowLeft' || code === 'KeyA') { sel = (sel + N - 1) % N; g.audio.tick(); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { sel = (sel + 1) % N; g.audio.tick(); return true; }
      if (code === 'KeyS' || code === 'ArrowDown') { scan(sel); return true; }
      if (code === 'Enter' || code === 'Space') { if (boxes[sel].open) sel = boxes.findIndex((b) => !b.open); if (sel >= 0) open(sel); else sel = 0; return true; }
      if (code === 'Escape') { rest(); return true; }
      return false;
    },
    mouse(btn, down) { if (!down || doneT || now < A) return; const [x, y] = bend(g); for (const r of rects) if (inR(r, x, y)) { sel = r.i; if (btn === 2) scan(r.i); else open(r.i); return; } },
    draw(c, t) {
      full(c); stripes(c, 0, 40, W, 24, t * 40, RD);
      const e = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) * (1 - x)), cut = e(t / 2.2), out = p.anim ? e((t - 2.3) / 1.9) : 1, WX = W / 2, WY = 330;
      // the wreck: a hull with a seam across it. The torch runs along the seam, the plate comes away, and the crates drift out
      c.save(); c.translate(WX, WY); c.globalAlpha = p.anim ? 1 : 0.5;
      c.fillStyle = '#1b1512'; c.strokeStyle = 'rgba(233,220,192,0.5)'; c.lineWidth = 3; c.beginPath(); c.moveTo(-330, -40); c.lineTo(-250, -110); c.lineTo(250, -110); c.lineTo(330, -40); c.lineTo(330, 60); c.lineTo(250, 110); c.lineTo(-250, 110); c.lineTo(-330, 60); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#0a0706'; c.fillRect(-200, -60, 400, 120);                                                                    // the hold, once the plate is off
      c.strokeStyle = 'rgba(233,220,192,0.25)'; c.lineWidth = 2; for (const x of [-520, 520]) { c.strokeRect(Math.min(x, x * 0.66), -30, 180, 60); }     // what is left of her wings
      { const lift = p.anim ? out : 1; c.save(); c.translate(lift * 150, -lift * 190); c.rotate(lift * 0.5); c.globalAlpha *= 1 - 0.75 * lift; c.fillStyle = '#2a201b'; c.fillRect(-200, -60, 400, 120); c.strokeStyle = 'rgba(233,220,192,0.5)'; c.strokeRect(-200, -60, 400, 120); c.restore(); }
      if (p.anim && t < 2.3) { const per = cut * 1040, q = per < 400 ? [-200 + per, -60] : per < 520 ? [200, -60 + per - 400] : per < 920 ? [200 - (per - 520), 60] : [-200, 60 - (per - 920)];
        c.strokeStyle = '#ffc878'; c.lineWidth = 4; c.beginPath(); c.moveTo(-200, -60); if (per > 0) c.lineTo(Math.min(200, -200 + per), -60); if (per > 400) c.lineTo(200, Math.min(60, -60 + per - 400)); if (per > 520) c.lineTo(Math.max(-200, 200 - (per - 520)), 60); if (per > 920) c.lineTo(-200, 60 - (per - 920)); c.stroke();
        c.strokeStyle = CR; c.lineWidth = 10; c.beginPath(); c.moveTo(-760, 300); c.lineTo(-420, 60 + q[1] * 0.3); c.lineTo(q[0], q[1]); c.stroke(); c.lineWidth = 4; c.strokeStyle = K; c.stroke();     // the arm
        c.globalCompositeOperation = 'lighter'; for (let k = 0; k < 14; k++) { const a = k * 2.4 + t * 31, d = 12 + ((k * 37 + t * 240) % 60); c.fillStyle = k % 3 ? '#ffc878' : '#ffffff'; c.fillRect(q[0] + Math.cos(a) * d, q[1] + Math.sin(a) * d * 0.7 + d * 0.3, 4, 4); }
        const gr = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], 70); gr.addColorStop(0, 'rgba(255,240,200,0.9)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = gr; c.fillRect(q[0] - 70, q[1] - 70, 140, 140); c.globalCompositeOperation = 'source-over'; }
      c.restore();
      T(c, 'РАЗБОРКА', 60, 136, 76, CR, 'left', IMP, '400'); T(c, '拆残骸', 520, 126, 44, AM, 'left', FONT.gost, '700');
      if (now >= A) T(c, doneT ? '收工' : `还能开 ${left} 箱`, W - 60, 130, 48, doneT ? DIM : '#ffffff', 'right', FONT.gost, '700');
      rects = [];
      const pitch = Math.min(340, 1700 / N), bw = pitch - 50, bh = 250, by = 600;
      boxes.forEach((b, i) => {
        const tx = W / 2 + (i - (N - 1) / 2) * pitch, x = WX + (tx - WX) * out, y = WY + (by - WY) * out + Math.sin(t * 1.3 + i * 1.7) * 8 * out, k = 0.25 + 0.75 * out, w = bw * k, h = bh * k, on = sel === i && now >= A && !doneT, inf = info(b);
        if (out <= 0) return; rects.push({ i, x: x - w / 2, y: y - h / 2, w, h });
        if (!b.open) {
          c.fillStyle = on ? '#3a2b22' : '#241a16'; c.fillRect(x - w / 2, y - h / 2, w, h); c.strokeStyle = on ? '#ffffff' : 'rgba(233,220,192,0.45)'; c.lineWidth = on ? 5 : 2; c.strokeRect(x - w / 2, y - h / 2, w, h);
          c.fillStyle = 'rgba(216,50,28,0.55)'; c.fillRect(x - w / 2, y - h * 0.22, w, h * 0.06); c.fillRect(x - w / 2, y + h * 0.16, w, h * 0.06);
          T(c, b.known ? '' : '?', x, y + 42 * k, 120 * k, on ? '#ffffff' : 'rgba(233,220,192,0.5)', 'center', IMP, '400');
          if (b.known) { c.globalAlpha = 0.75; if (b.k === 'mod') icon(c, b.id, x, y - 10, 40, t * 0.5 + i); T(c, inf.zh, x, y + h / 2 - 22, 24, '#5dff7a', 'center', FONT.gost, '700'); c.globalAlpha = 1; }
        } else {
          const pop = e((t - b.open) * 3), gr = c.createRadialGradient(x, y - 20, 0, x, y - 20, 170); gr.addColorStop(0, hexA(inf.col, 0.4 * pop)); gr.addColorStop(1, hexA(inf.col, 0)); c.fillStyle = gr; c.fillRect(x - 170, y - 190, 340, 340);
          c.strokeStyle = hexA(inf.col, 0.6); c.lineWidth = 2; c.strokeRect(x - w / 2, y - h / 2, w, h);
          if (b.k === 'mod') icon(c, b.id, x, y - 24, 30 + 30 * pop, t * 0.6 + i);
          else { c.strokeStyle = inf.col; c.lineWidth = 4; c.strokeRect(x - 46, y - 70, 92, 92); c.beginPath(); c.moveTo(x - 46, y - 70); c.lineTo(x - 22, y - 92); c.lineTo(x + 70, y - 92); c.lineTo(x + 46, y - 70); c.moveTo(x + 70, y - 92); c.lineTo(x + 70, y); c.lineTo(x + 46, y + 22); c.stroke(); }
          T(c, inf.zh, x, y + h / 2 - 46, 30, '#ffffff', 'center', FONT.gost, '700'); T(c, inf.fx, x, y + h / 2 - 14, 22, inf.col, 'center', FONT.gost, '700');
        }
      });
      if (now >= A) {
        T(c, '曙光：“' + (doneT ? (haul.length > 1 ? '够了。装哪一件，咱们表决。' : '够了。收工。') : `${N} 个货箱，工时只够开 ${Math.min(3, N)} 个。`) + '”', W / 2, 880, 34, '#ffffff', 'center');
        if (!doneT) T(c, '点击：开箱' + (scans ? `　　右键：探针看一眼（剩 ${scans}）` : ''), W / 2, 960, 24, DIM, 'center');
      } else if (p.anim) T(c, '曙光：“先把她的货舱切开。”', W / 2, 880, 34, '#ffffff', 'center');
      stripes(c, 0, H - 44, W, 24, -t * 40, RD); c.textAlign = 'left'; c.restore();
    },
  };
  sc.end = () => { if (!doneT) rest(); };
  return sc;
}

// ---- the expedition: two ways onward. Each card says what will come at us on that road and what the detour is worth ----
export function routeScene(g, p = {}) {
  const opts = p.opts || []; let now = 0, i = 0, rects = [], took = -1;
  const go = () => { if (took >= 0 || now < 0.4) return; took = now; g.routePick = i; g.audio.relay(true); };
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; if (took >= 0 && t - took > 0.6) sc.dur = t; },
    key(code) {
      if (took >= 0) return true;
      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') { i = 1 - i; g.audio.tick(); return true; }
      if (code === 'Enter' || code === 'Space') { go(); return true; }
      return code === 'Escape';
    },
    advance(click) { if (!click) return; const [x, y] = bend(g); for (const r of rects) if (inR(r, x, y)) { i = r.i; go(); return; } },
    draw(c, t) {
      full(c); stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, 'МАРШРУТ', 60, 136, 76, CR, 'left', IMP, '400'); T(c, `第 ${p.d} 段航程 · 两条路，走哪条你定`, 520, 126, 36, AM);
      T(c, `船体 ${Math.round(g.hull)}　　算力 ${g.gear.st.cpu}/${g.gear.st.cpuMax}　　能源 ${g.gear.st.pw}/${g.gear.st.pwMax}`, W - 60, 126, 24, DIM, 'right');
      rects = []; const [mx, my] = bend(g), hov = g.time - (g.mseen || -9) < 0.15;
      opts.forEach((o, n) => {
        const r = { i: n, x: 110 + n * 870, y: 210, w: 830, h: 690 }; rects.push(r);
        if (took < 0 && hov && inR(r, mx, my) && i !== n) { i = n; g.audio.tick(); }
        const on = i === n; c.globalAlpha = took >= 0 && !on ? 0.25 : 1;
        c.fillStyle = on ? 'rgba(255,200,120,0.14)' : '#120c09'; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = on ? AM : 'rgba(233,220,192,0.35)'; c.lineWidth = on ? 6 : 2; c.strokeRect(r.x, r.y, r.w, r.h);
        T(c, n ? '右舷航线' : '左舷航线', r.x + 36, r.y + 76, 54, on ? '#ffffff' : CR, 'left', FONT.gost, '700');
        { const y0 = r.y + 150, x0 = r.x + 60, x1 = r.x + r.w - 60, st = [...o.waves.map((k) => WAVE_ZH[k]), EVENT_ZH[o.ev], '大目标'];        // the road, drawn as stops on a line
          c.strokeStyle = 'rgba(233,220,192,0.4)'; c.lineWidth = 3; c.setLineDash([10, 10]); c.lineDashOffset = -t * (on ? 30 : 0); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y0); c.stroke(); c.setLineDash([]);
          st.forEach((name, k) => { const x = x0 + (x1 - x0) * k / (st.length - 1), ev = k === st.length - 2, boss = k === st.length - 1; c.fillStyle = boss ? RD : ev ? '#9fd8ff' : AM; c.beginPath(); c.arc(x, y0, boss ? 18 : 12, 0, 7); c.fill(); }); }
        T(c, '来袭', r.x + 36, r.y + 236, 26, AM, 'left', FONT.gost, '700');
        o.waves.forEach((k, q) => T(c, `第 ${q + 1} 波　${WAVE_ZH[k]}`, r.x + 36, r.y + 282 + q * 44, 32, CR));
        const y2 = r.y + 300 + Math.max(4, o.waves.length) * 44;
        T(c, '路上', r.x + 36, y2, 26, '#9fd8ff', 'left', FONT.gost, '700'); T(c, EVENT_ZH[o.ev], r.x + 36, y2 + 46, 38, '#ffffff', 'left', FONT.gost, '700');
        T(c, '这条路', r.x + 36, y2 + 116, 26, '#5dff7a', 'left', FONT.gost, '700'); T(c, o.perk.zh, r.x + 36, y2 + 160, 30, o.perk.k === 'none' ? DIM : '#5dff7a');
        c.globalAlpha = 1;
      });
      T(c, '← → 选择　　回车或点击出发　　尽头都有一个大目标，打完拆残骸', W / 2, 960, 26, 'rgba(233,220,192,0.7)', 'center');
      stripes(c, 0, H - 44, W, 24, -t * 40, RD); c.textAlign = 'left'; c.restore();
    },
  };
  sc.end = () => { if (took < 0) g.routePick = i; };
  return sc;
}
