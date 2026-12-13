// Two full-screen plates for the equipment: the pick-one-of-three after a wreck is hauled in ("loot"),
// and the refit bay ("refit"), where the ship turns in 3-D and modules are bolted onto its six hardpoints.
import { W, H, FONT } from '../config.js';
import { SLOTS, MODS, KIND_ZH, CPU_MAX, COST_ZH } from '../game/Loadout.js';
import { drawShip, drawModule } from './HullCam.js';
import { RECT, F_MAIN } from '../config.js';
import { RECAP, CLUES, HOOK } from '../game/story/recap.js';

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
const FIT_ZH = (m) => (m.fit.includes('nose') ? '装在前五个挂点' : '装在尾舱') + (m.arc ? ' · 只管朝向的那一片' : '');

// ---- pick one of three ----
export function lootScene(g, p = {}) {
  const gear = g.gear, offer = gear.offer(3); let now = 0, i = 1, rects = [], took = null;
  const cw = 540, gap = 30, x0 = (W - 3 * cw - 2 * gap) / 2, y0 = 250, ch = 640;
  const sc = {
    dur: offer.length ? 1e9 : 0.01, fullUntil: 1e9, vn: true, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; if (took && t - took.t > 0.7) sc.dur = t; },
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
      stripes(c, 0, 50, W, 30, t * 40, RD);
      T(c, 'ТРОФЕИ', 100, 200, 130, CR, 'left', IMP, '400');
      T(c, p.first ? '出发前领一件装备 · 三选一' : '残骸里拆出来三样能用的 · 只带得走一样', 620, 190, 44, AM);
      rects = [];
      const [mx, my] = bend(g), hov = g.time - (g.mseen || -9) < 0.15;
      offer.forEach((id, n) => {
        const m = MODS[id], r = { i: n, x: x0 + n * (cw + gap), y: y0, w: cw, h: ch }, lv = gear.level(id); rects.push(r);
        if (!took && hov && inR(r, mx, my) && i !== n) { i = n; g.audio.tick(); }
        const on = i === n, gone = took && took.i !== n;
        c.globalAlpha = gone ? 0.25 : 1;
        c.fillStyle = on ? 'rgba(255,200,120,0.14)' : '#120c09'; c.fillRect(r.x, r.y, r.w, r.h);
        c.strokeStyle = on ? AM : 'rgba(233,220,192,0.35)'; c.lineWidth = on ? 6 : 2; c.strokeRect(r.x, r.y, r.w, r.h);
        c.fillStyle = m.active ? RD : 'rgba(233,220,192,0.16)'; c.fillRect(r.x, r.y, r.w, 46);
        T(c, m.active ? '主动装备 · 按键触发' : '被动装备 · 一直生效', r.x + 20, r.y + 33, 24, m.active ? K : CR);
        T(c, KIND_ZH[m.kind], r.x + r.w - 20, r.y + 33, 24, m.active ? K : AM, 'right');
        { const px0 = r.x + r.w / 2, py0 = r.y + 196;                                    // a lit turntable under the thing
          const gr = c.createRadialGradient(px0, py0, 0, px0, py0, 190); gr.addColorStop(0, hexA(m.col, on ? 0.3 : 0.14)); gr.addColorStop(1, hexA(m.col, 0)); c.fillStyle = gr; c.fillRect(r.x + 4, r.y + 50, r.w - 8, 300);
          c.strokeStyle = hexA(m.col, on ? 0.7 : 0.3); c.lineWidth = 2; c.beginPath(); c.ellipse(px0, py0 + 92, 170, 34, 0, 0, 7); c.stroke();
          c.lineWidth = 5; c.setLineDash([4, 14]); c.lineDashOffset = -t * (on ? 30 : 8); c.beginPath(); c.ellipse(px0, py0 + 92, 150, 29, 0, 0, 7); c.stroke(); c.setLineDash([]);
          c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(px0, py0 + 92, 110, 20, 0, 0, 7); c.fill(); }
        icon(c, id, r.x + r.w / 2, r.y + 196, on ? 80 : 70, t * (on ? 0.9 : 0.3) + n);
        T(c, m.zh, r.x + r.w / 2, r.y + 380, 52, on ? '#ffffff' : CR, 'center', FONT.gost, '700');
        T(c, m.ru, r.x + r.w / 2, r.y + 420, 26, DIM, 'center', FONT.mono, '400');
        T(c, lv ? `升级  Lv ${lv} → ${lv + 1}` : '新装备', r.x + r.w / 2, r.y + 462, 28, lv ? '#5dff7a' : AM, 'center');
        T(c, FIT_ZH(m), r.x + r.w / 2, r.y + 494, 22, DIM, 'center');
        T(c, COST_ZH(m), r.x + r.w / 2, r.y + 524, 22, AM, 'center');
        c.font = `500 26px ${FONT.gost}`; c.fillStyle = CR; c.textAlign = 'left';
        wrap(c, m.desc(Math.min(3, lv + 1)), cw - 60).forEach((ln, k) => c.fillText(ln, r.x + 30, r.y + 566 + k * 32));
        c.globalAlpha = 1;
      });
      T(c, '← → 选择　　回车或点击拿走　　拿到以后在改装舱里决定装在哪一侧', x0, 950, 28, 'rgba(233,220,192,0.7)');
      stripes(c, 0, H - 80, W, 30, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  function go() { took = { i, t: now }; gear.take(offer[i]); g.audio.relay(true); g.audio.sweep(0.4, 400, 1600, 0.08); }
  sc.end = () => { if (!took && offer.length) gear.take(offer[i]); };     // skipped with N: you get the one that was highlighted
  return sc;
}

// ---- the refit bay ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hexA = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
const NS = SLOTS.length;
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
    if (gear.cur.slots[slot] === id) { gear.unmount(slot); g.audio.tick(); return; }       // the same one again: take it off
    if (!gear.fits(id, slot)) { const to = SLOTS.findIndex((sl, k) => gear.fits(id, k) && !gear.cur.slots[k]); msg = `${MODS[id].zh}装不到${SLOTS[slot].zh}：${FIT_ZH(MODS[id])}`; msgT = now; g.audio.tick(); if (to >= 0) slot = to; return; }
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
      const L = list(), m = /^(?:Digit|Numpad)([1-7])$/.exec(code);
      if (m) { slot = +m[1] - 1; g.audio.tick(); idle = 0; return true; }
      if (code === 'ArrowUp' || code === 'KeyW') { cur = (cur + L.length - 1) % L.length; g.audio.tick(); return true; }
      if (code === 'ArrowDown' || code === 'KeyS') { cur = (cur + 1) % L.length; g.audio.tick(); return true; }
      if (code === 'ArrowLeft' || code === 'KeyA') { slot = (slot + NS - 1) % NS; g.audio.tick(); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { slot = (slot + 1) % NS; g.audio.tick(); return true; }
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
      T(c, '改装 · 装在哪一侧就只管哪一侧 · 算力和能源装得下多少，你定', 720, 124, 32, AM);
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
      SLOTS.forEach((sl, n) => { const id = gear.cur.slots[n]; if (id && MODS[id].arc && sl.face && !(n === slot)) fan(c, cm, cx, cy, sl, sl.half * MODS[id].arc[gear.level(id) - 1], MODS[id].col, false); });
      { const sl = SLOTS[slot], id = cid && MODS[cid].arc && gear.fits(cid, slot) ? cid : gear.cur.slots[slot]; if (sl.face && id && MODS[id].arc) fan(c, cm, cx, cy, sl, sl.half * MODS[id].arc[Math.max(1, gear.level(id)) - 1], MODS[id].col, true); else if (sl.face) fan(c, cm, cx, cy, sl, sl.half, '#e9dcc0', false); }
      pts = [];
      SLOTS.forEach((s, n) => {
        const v = cm.rot(sub([s.p[0] + s.out[0] * 1.5, s.p[1] + s.out[1] * 1.5, s.p[2] + s.out[2] * 1.5], cm.pos)); if (v[2] < 1) return;
        const x = cx + F * v[0] / v[2], y = cy - F * v[1] / v[2], on = n === slot, id = gear.cur.slots[n], ok = !cid || gear.fits(cid, n); pts.push({ i: n, x, y });
        c.globalAlpha = ok ? 1 : 0.35;
        c.fillStyle = on ? AM : K; c.strokeStyle = on ? '#ffffff' : id ? MODS[id].col : AM; c.lineWidth = on ? 3 : 2; c.beginPath(); c.arc(x, y, on ? 20 + 3 * Math.sin(t * 6) : 15, 0, 7); c.fill(); c.stroke();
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
          if (!sl.face) return; const id = gear.cur.slots[n], on = n === slot, pre = on && cid && MODS[cid].arc && gear.fits(cid, n) ? cid : id, arc = pre && MODS[pre].arc;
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
        T(c, '从驾驶位看出去 · 亮的那一片有模块在管', ix + iw, iy - 20, 19, AM, 'right');
      }
      c.restore();
      T(c, '按住鼠标拖动：转动船体　　点圆圈或按 1–7：选挂点', VX + 16, VY + VH - 18, 22, DIM);
      // the hardpoints and the modules
      rects = [];
      const px = 1220, pw = 640;
      T(c, '挂点', px, 186, 30, AM, 'left', FONT.gost, '700');
      { const st = gear.st, bar = (x, label, v, max, over, warn) => { const w0 = 262, h0 = 26, y0 = 162, f = Math.min(1, v / max);   // the two budgets every module draws on
          c.fillStyle = '#120c09'; c.fillRect(x, y0, w0, h0); c.fillStyle = over > 0 ? RD : 'rgba(255,200,120,0.5)'; c.fillRect(x, y0, w0 * f, h0);
          c.strokeStyle = over > 0 ? '#ffffff' : 'rgba(233,220,192,0.5)'; c.lineWidth = over > 0 ? 2 : 1; c.strokeRect(x, y0, w0, h0);
          T(c, `${label} ${v}/${max}` + (over > 0 ? ' 过载 · ' + warn : ''), x + 8, y0 + 19, 17, over > 0 ? '#ffffff' : CR, 'left', FONT.gost, '700'); };
        bar(px + 100, '算力', st.cpu, CPU_MAX, st.cpuOver, `识别框慢 ${st.lag.toFixed(1)} 秒`); bar(px + 378, '能源', st.pw, st.pwMax, st.pwOver, `充能慢 ${Math.round((st.pwK - 1) * 100)}%`); }
      SLOTS.forEach((s, n) => {
        const y = 198 + n * 47, on = n === slot, id = gear.cur.slots[n], ok = !cid || gear.fits(cid, n); rects.push({ slot: n, x: px, y, w: pw, h: 43 });
        c.globalAlpha = ok ? 1 : 0.4;
        c.fillStyle = on ? 'rgba(255,200,120,0.18)' : '#120c09'; c.fillRect(px, y, pw, 43); if (on) { c.fillStyle = RD; c.fillRect(px, y, 8, 43); }
        T(c, `${n + 1}  ${s.zh}`, px + 22, y + 30, 25, on ? '#ffffff' : CR, 'left', FONT.gost, '700');
        T(c, s.dir ? '管' + s.dir : '不分方向', px + 150, y + 29, 19, DIM);
        T(c, id ? `${MODS[id].zh}  Lv${gear.level(id)}` : '—— 空 ——', px + 250, y + 30, 25, id ? CR : DIM);
        const ai = id ? gear.actives.indexOf(id) : -1; if (ai >= 0) T(c, 'FG'[ai] + ' 键', px + pw - 16, y + 30, 23, AM, 'right', FONT.mono, '700');
        c.globalAlpha = 1;
      });
      const y1 = 574;
      T(c, '装备', px, y1 - 14, 30, AM, 'left', FONT.gost, '700');
      T(c, '点一下：装到选中的挂点 · 再点一下：卸下', px + pw, y1 - 14, 20, DIM, 'right');
      const rh = Math.min(42, 286 / Math.max(1, L.length - 1));
      L.forEach((id, n) => {
        if (id === null) return;
        const y = y1 + n * rh, on = n === cur, at = gear.slotOf(id), ok = gear.fits(id, slot); rects.push({ row: n, x: px, y, w: pw, h: rh - 4 });
        c.fillStyle = on ? 'rgba(255,200,120,0.18)' : '#120c09'; c.fillRect(px, y, pw, rh - 4); if (on) { c.fillStyle = RD; c.fillRect(px, y, 8, rh - 4); }
        const ty = y + rh / 2 + 6;
        c.fillStyle = MODS[id].col; c.fillRect(px + 14, y + 6, 6, rh - 16);
        T(c, MODS[id].zh, px + 28, ty, 23, on ? '#ffffff' : ok ? CR : DIM, 'left', FONT.gost, '700');
        T(c, `Lv${gear.level(id)}${MODS[id].active ? ' · 主动' : ''}${MODS[id].arc ? ' · 分方向' : ''} · ${id === 'cap' ? '给母线加电' : '算' + MODS[id].cpu + ' 电' + MODS[id].pw}`, px + 230, ty, 19, at >= 0 ? DIM : 'rgba(255,200,120,0.75)');
        T(c, at >= 0 ? '已装：' + SLOTS[at].zh : '在仓库', px + pw - 16, ty, 21, at >= 0 ? AM : DIM, 'right');
      });
      if (L.length === 1) T(c, '还没有装备。打掉 Boss、回收残骸后会有。', px + 22, y1 + 30, 24, DIM);
      { c.font = `500 21px ${FONT.gost}`; c.textAlign = 'left';
        if (now - msgT < 3) { c.fillStyle = RD; wrap(c, msg, pw).slice(0, 2).forEach((ln, k) => c.fillText(ln, px, 884 + k * 28)); }
        else if (cid) { c.fillStyle = CR; const fit = gear.fits(cid, slot); wrap(c, (fit ? (MODS[cid].arc ? `装在${SLOTS[slot].zh}（管${SLOTS[slot].dir}）：` : '') : `【${SLOTS[slot].zh}装不了】`) + MODS[cid].desc(Math.max(1, gear.level(cid))), pw).slice(0, 2).forEach((ln, k) => c.fillText(ln, px, 884 + k * 28)); } }
      const dr = { row: L.length - 1, x: px, y: 944, w: pw, h: 64 }, don = cur === L.length - 1; rects.push(dr);
      c.fillStyle = don ? AM : '#120c09'; c.fillRect(dr.x, dr.y, dr.w, dr.h); c.strokeStyle = AM; c.lineWidth = 3; c.strokeRect(dr.x, dr.y, dr.w, dr.h);
      T(c, '改装完毕 · 出发', dr.x + dr.w / 2, dr.y + 43, 32, don ? K : AM, 'center', FONT.gost, '700');
      T(c, '↑ ↓ 选装备　← → 选挂点　回车：装上 / 卸下　ESC：出发　　主动装备：挂点号小的归 F，另一个归 G　　V：聚能光扫（自带）', 60, 1010, 20, DIM);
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
      T(c, R.solved ? '这一路上对不上的地方' : '到现在还对不上的地方', X, y, 26, AM, 'left', FONT.gost, '700'); y += 46;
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
  gear.cur.slots.forEach((id, n) => {
    const cv = id && gear.cover(id); if (!cv) return;
    const x = CXm + F_MAIN * cv.face[0] / cv.face[2], y = CYm - F_MAIN * cv.face[1] / cv.face[2], rad = F_MAIN * Math.tan(cv.half), fx = gear.fx.find((f) => f.id === id), k = fx ? 1 - fx.t / 0.5 : 0, col = MODS[id].col;
    if (k > 0) { c.fillStyle = hexA(col, 0.16 * k); c.beginPath(); c.arc(x, y, rad, 0, 7); c.fill(); }
    c.strokeStyle = hexA(col, 0.1 + 0.5 * k); c.lineWidth = 1; c.beginPath(); c.arc(x, y, rad, 0, 7); c.stroke();                                  // a hairline all the way round, and four bright corners that drift
    c.strokeStyle = hexA(col, 0.5 + 0.5 * k); c.lineWidth = 2.5 + 2.5 * k; for (let q = 0; q < 4; q++) { const a0 = q * 1.5708 + 0.7854 + g.time * 0.12 + n; c.beginPath(); c.arc(x, y, rad, a0 - 0.15, a0 + 0.15); c.stroke(); }
    const a = -2.2 + n * 0.5, lx = x + Math.cos(a) * rad, ly = y + Math.sin(a) * rad;
    if (lx > r.x + 40 && lx < r.x + r.w - 40 && ly > r.y + 60 && ly < r.y + r.h - 120) T(c, MODS[id].zh, lx, ly - 5, 14, hexA(col, 0.6 + 0.4 * k), 'center', FONT.gost, '700');
  });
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
