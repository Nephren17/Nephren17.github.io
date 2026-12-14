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

// ---- pick one of what came out of the wreck (or, before the first sortie, one of three from the station's store) ----
export function lootScene(g, p = {}) {
  const gear = g.gear, haul = !p.first && g.haul ? g.haul.filter((id) => gear.level(id) < 3) : [], stock = !p.first && !haul.length;
  const offer = haul.length ? haul : gear.offer(p.first ? 3 : 1, true); g.haul = null;
  let now = 0, i = offer.length > 2 ? 1 : 0, rects = [], took = null;
  const cw = 540, gap = 30, x0 = (W - offer.length * cw - (offer.length - 1) * gap) / 2, y0 = 236, ch = 700;
  const head = p.first ? '出发前从库房领一件 · 三选一' : stock ? '残骸里没带回装备 · 米拉从库房批了一件' : offer.length === 1 ? '拆出来一件能用的' : `拆出来 ${offer.length} 件 · 工时只够装好一件，剩下的拆成零件`;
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
      stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, 'ТРОФЕИ', 100, 190, 120, CR, 'left', IMP, '400');
      T(c, head, 600, 180, 40, AM);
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
        T(c, '铭牌：' + m.plate, r.x + r.w / 2, r.y + 76, 20, m.fu ? '#5ae6ff' : DIM, 'center');
        { const px0 = r.x + r.w / 2, py0 = r.y + 184;                                    // a lit turntable under the thing
          const gr = c.createRadialGradient(px0, py0, 0, px0, py0, 190); gr.addColorStop(0, hexA(m.col, on ? 0.3 : 0.14)); gr.addColorStop(1, hexA(m.col, 0)); c.fillStyle = gr; c.fillRect(r.x + 4, r.y + 84, r.w - 8, 230);
          c.strokeStyle = hexA(m.col, on ? 0.7 : 0.3); c.lineWidth = 2; c.beginPath(); c.ellipse(px0, py0 + 84, 170, 30, 0, 0, 7); c.stroke();
          c.lineWidth = 5; c.setLineDash([4, 14]); c.lineDashOffset = -t * (on ? 30 : 8); c.beginPath(); c.ellipse(px0, py0 + 84, 150, 26, 0, 0, 7); c.stroke(); c.setLineDash([]);
          c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(px0, py0 + 84, 110, 18, 0, 0, 7); c.fill(); }
        icon(c, id, r.x + r.w / 2, r.y + 184, on ? 76 : 66, t * (on ? 0.9 : 0.3) + n);
        T(c, m.zh, r.x + r.w / 2, r.y + 356, 50, on ? '#ffffff' : CR, 'center', FONT.gost, '700');
        T(c, m.ru + '　·　' + (lv ? `升级 Lv ${lv} → ${lv + 1}` : '新装备'), r.x + r.w / 2, r.y + 394, 24, lv ? '#5dff7a' : AM, 'center', FONT.mono, '400');
        T(c, FIT_ZH(m), r.x + r.w / 2, r.y + 428, 21, DIM, 'center');
        T(c, COST_ZH(m), r.x + r.w / 2, r.y + 458, 22, AM, 'center');
        c.font = `500 25px ${FONT.gost}`; c.fillStyle = CR; c.textAlign = 'left';
        let yy = r.y + 500; for (const ln of wrap(c, m.desc(Math.min(3, lv + 1)), cw - 56)) { c.fillText(ln, r.x + 28, yy); yy += 31; }
        c.fillStyle = 'rgba(233,220,192,0.2)'; c.fillRect(r.x + 28, yy - 12, cw - 56, 1); yy += 18;
        c.font = `500 21px ${FONT.gost}`; c.fillStyle = 'rgba(233,220,192,0.72)';                 // how it works, in plain words
        for (const ln of wrap(c, '原理：' + m.how, cw - 56).slice(0, 4)) { c.fillText(ln, r.x + 28, yy); yy += 27; }
        c.globalAlpha = 1;
      });
      if (offer[i]) T(c, '曙光：“' + MODS[offer[i]].say + '”', W / 2, 978, 28, '#ffffff', 'center');
      T(c, '← → 选择　　回车或点击拿走　　拿到以后在改装舱里决定装在哪一侧', W / 2, 1016, 22, 'rgba(233,220,192,0.6)', 'center');
      stripes(c, 0, H - 44, W, 24, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  function go() { took = { i, t: now }; gear.take(offer[i]); if (haul.length > 1) g.scrap = Math.min(3, (g.scrap || 0) + haul.length - 1); g.audio.relay(true); g.audio.sweep(0.4, 400, 1600, 0.08); }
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
      T(c, '改装 · 装在哪一侧、装多少，你定', 720, 124, 32, AM);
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
        T(c, '从驾驶位看出去 · 亮的那一片有模块在管', ix + iw, iy - 20, 19, AM, 'right');
      }
      c.restore();
      T(c, '按住鼠标拖动：转动船体　　点圆圈或按数字键：选挂点', VX + 16, VY + VH - 18, 22, DIM);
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
        T(c, s.dir ? '管' + s.dir : '不分方向', px + 172, ty, 19, DIM);
        T(c, id ? `${MODS[id].zh}  Lv${gear.level(id)}` : '—— 空 ——', px + 270, ty, fs, id ? (MODS[id].fu ? '#5ae6ff' : CR) : DIM);
        const ai = id ? gear.actives.indexOf(id) : -1; if (ai >= 0) T(c, 'FG'[ai] + ' 键', px + pw - 16, ty, 23, AM, 'right', FONT.mono, '700');
        c.globalAlpha = 1;
      });
      const y1 = 574;
      T(c, '装备', px, y1 - 14, 30, AM, 'left', FONT.gost, '700');
      T(c, '点一下：装到选中的挂点 · 再点一下：卸下', px + pw, y1 - 14, 20, DIM, 'right');
      const rh = 41, nm = L.length - 1, win = 6, top = Math.max(0, Math.min(nm - win, cur - 3));       // seven rows; the list scrolls with the highlight
      L.forEach((id, n) => {
        if (id === null || n < top || n >= top + win) return;
        const m = MODS[id], y = y1 + (n - top) * rh, on = n === cur, at = gear.slotOf(id), ok = gear.fits(id, slot); rects.push({ row: n, x: px, y, w: pw, h: rh - 4 });
        c.fillStyle = on ? 'rgba(255,200,120,0.18)' : '#120c09'; c.fillRect(px, y, pw, rh - 4); if (on) { c.fillStyle = RD; c.fillRect(px, y, 8, rh - 4); }
        const ty = y + rh / 2 + 6;
        T(c, m.zh, px + 22, ty, 23, on ? '#ffffff' : ok ? (m.fu ? '#5ae6ff' : CR) : DIM, 'left', FONT.gost, '700');
        T(c, `Lv${gear.level(id)}${m.active ? ' · 主动' : ''}${m.arc ? ' · 分方向' : ''} · ${!m.cpu && !m.pw ? '不耗电' : (m.cpu ? '算力' + m.cpu + ' ' : '') + '电' + m.pw}`, px + 204, ty, 18, at >= 0 ? DIM : 'rgba(255,200,120,0.75)');
        T(c, at >= 0 ? '已装：' + SLOTS[at].zh : '在仓库', px + pw - 16, ty, 20, at >= 0 ? AM : DIM, 'right');
      });
      if (nm > win) T(c, `${top ? '▲ ' : ''}${Math.min(nm, top + win)}/${nm}${top + win < nm ? ' ▼' : ''}`, px + pw, y1 + win * rh + 12, 18, DIM, 'right');
      if (L.length === 1) T(c, '还没有装备。打掉 Boss、回收残骸后会有。', px + 22, y1 + 30, 24, DIM);
      { c.textAlign = 'left';                                                             // the nameplate, what it does, and what Zarya makes of it
        if (now - msgT < 3) { c.font = `500 21px ${FONT.gost}`; c.fillStyle = RD; wrap(c, msg, pw).slice(0, 2).forEach((ln, k) => c.fillText(ln, px, 872 + k * 28)); }
        else if (cid) { const m = MODS[cid], fit = gear.fits(cid, slot);
          T(c, '铭牌：' + m.plate, px, 846, 19, m.fu ? '#5ae6ff' : AM);
          c.font = `500 21px ${FONT.gost}`; c.fillStyle = CR; wrap(c, (fit ? (m.arc ? `装在${SLOTS[slot].zh}（管${SLOTS[slot].dir}）：` : '') : `【${SLOTS[slot].zh}装不了】`) + m.desc(Math.max(1, gear.level(cid))), pw).slice(0, 2).forEach((ln, k) => c.fillText(ln, px, 874 + k * 26));
          c.font = `500 19px ${FONT.gost}`; c.fillStyle = 'rgba(233,220,192,0.6)'; c.fillText(wrap(c, '曙光：“' + m.say + '”', pw)[0], px, 930); } }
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

// ---- stripping the wreck. Sealed bays: modules, a rack or a bus bar, and two wired to blow. What comes out is what there is to choose
//      from in the next scene. The prisoner says what is where (not always truthfully); Zarya reads out every nameplate. ----
const BAY = {
  cpu: { zh: '算力机柜', fx: '算力上限 +1', col: '#9fd8ff', plate: '板卡 · 无厂名 · 出厂 88', how: '一柜子计算板。插上以后，我们三个能同时想的事就多一件。', say: '板上的芯片比指甲盖还小。他们的微电子领先我们十年，这不是新闻。' },
  pw: { zh: '母线铜排', fx: '能源上限 +1', col: '#ffc878', plate: '铜排 · 规格 ГОСТ 434', how: '更粗的铜排。同一座反应堆，能同时喂的设备多一件。', say: '用的是咱们的国标，焊法也是咱们的。偷图纸偷得真全。' },
  up: { zh: '成套备件', fx: '随机一件装备升一级', col: '#5dff7a', plate: '备件箱 · 通用', how: '轴承、密封圈、镜片。换上去，老装备能再紧一档。', say: '和咱们的零件通用，尺寸一丝不差。' },
  ext: { zh: '一整截舱段', fx: '腹下加装两个挂点', col: '#5ae6ff', plate: '舱段 · 对接环 АПАС', how: '整截拆下来，吊在咱们肚子底下，多两个能装东西的位置。', say: '对接环对得上，一颗螺栓都不用改。' },
  charge: { zh: '自毁装药', fx: '炸了', col: '#ff4030' } };
const WRECK = { ALICE: '她的舱格和咱们库房一个尺寸，连门闩都是一样的。偷图纸偷到门闩上了。', BETTY: '每格都贴着封条，日期栏只写了两位：91。跟咱们一样懒得写全。', CORA: '格子里垫的全是旧通告，同一份，一沓一沓的。她拿这个当填料。',
  DORIS: '货单是打出来的：页眉，编号，落款前空两行。米拉盯着看了很久。', ELSIE: '检修记录上，最后一行手写的签字已经褪色了。再往后全是机器打的勾。他们也缺人手。', FAYE: '舱壁上有人拿笔写了一个地名，后面跟着三个字：还在吗。' };
export function stripScene(g, p = {}) {
  const gear = g.gear, who = p.who || '残骸上的应答机', mods = gear.offer(3), ext = !gear.cur.up.ext && Object.keys(gear.cur.own).length >= 2;
  const infra = [Math.random() < 0.5 ? 'cpu' : 'pw', ext ? 'ext' : Object.keys(gear.cur.own).length && Math.random() < 0.4 ? 'up' : Math.random() < 0.5 ? 'cpu' : 'pw'];
  const bays = [...mods.map((id) => ({ k: 'mod', id })), ...infra.map((k) => ({ k })), { k: 'charge' }, { k: 'charge' }].map((b) => ({ ...b, open: false, known: false })), N = bays.length;
  for (let i = N - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [bays[i], bays[j]] = [bays[j], bays[i]]; }
  const info = (b) => (b.k === 'mod' ? { zh: MODS[b.id].zh, fx: (gear.level(b.id) ? '升一级' : '新装备') + (MODS[b.id].fu ? ' · 缴获' : ''), col: MODS[b.id].col, plate: MODS[b.id].plate, how: MODS[b.id].how, say: MODS[b.id].say } : BAY[b.k]);
  let now = 0, sel = 0, found = [], over = null, overT = 0, scans = 1 + Math.min(3, g.scrap || 0) + gear.eff('scope'), hint = null, right = 0, wrong = 0, got = [], rects = [], said = '', last = null, lostN = 0;
  g.scrap = 0; g.haul = null;
  const closed = () => bays.filter((b) => !b.open), score = (i) => { if (hint && hint.i === i && !hint.done) { hint.done = true; (hint.safe === (bays[i].k !== 'charge') ? right++ : wrong++); } };
  function newHint() {
    const cl = bays.map((b, i) => i).filter((i) => !bays[i].open && !bays[i].known); if (!cl.length) { hint = null; said = '……剩下的你自己都看见了。'; return; }
    const i = cl[Math.random() * cl.length | 0], truth = bays[i].k !== 'charge', honest = Math.random() < 0.65, safe = honest ? truth : !truth; hint = { i, safe };
    const goodsLeft = bays.filter((b) => !b.open && b.k !== 'charge'), nm = truth ? info(bays[i]).zh : goodsLeft.length ? info(goodsLeft[Math.random() * goodsLeft.length | 0]).zh : '好东西';
    said = (safe ? [`第 # 格是干净的，里头是${nm}。`, `# 号我记得装的是${nm}。`, '要我说，先开 #。'] : ['第 # 格别碰。', '# 号接着引信，我不骗你。', '# 号……算了，你爱开不开。'])[Math.random() * 3 | 0].replace('#', i + 1);
  }
  function bank(how) {
    if (over) return; const haul = [];
    for (const b of found) { if (b.k === 'mod') haul.push(b.id); else if (b.k === 'up') { const id = gear.upgradeRandom(); if (id) got.push(`${MODS[id].zh} 升到 Lv${gear.level(id)}`); else { gear.addUp('pw'); got.push('能源上限 +1'); } } else { gear.addUp(b.k); got.push(BAY[b.k].zh + ' · ' + BAY[b.k].fx); } }
    if (haul.length) got.unshift(`装备 ${haul.length} 件：${haul.map((id) => MODS[id].zh).join('、')}`);
    g.haul = haul; over = how || 'bank'; overT = now; if (!how) g.audio.relay(true);
  }
  function open(i) {
    const b = bays[i]; if (b.open || over) return; b.open = true; score(i);
    if (b.k === 'charge') {                                         // what was already ferried across is safe; what was still on the tether is gone
      const keep = Math.ceil(found.length / 2); lostN = found.length - keep; found = found.slice(0, keep);
      g.audio.explosion(0.8); g.flash = 0.8; g.tear(0.4); said = ['我说过的。……也可能没说。', '抱歉。那一格我也记不清了。', '回执上会写：对方自行拆解。'][Math.random() * 3 | 0]; bank('lost'); return; }
    found.push(b); last = b; g.audio.relay(true); g.audio.sweep(0.3, 500, 1500, 0.07); if (found.length === N - 2) bank(); else newHint();
  }
  function scan(i) { const b = bays[i]; if (!scans || b.open || b.known || over) { g.audio.tick(); return; } scans--; b.known = true; score(i); if (b.k !== 'charge') last = b; g.audio.sweep(0.4, 1800, 600, 0.06); if (hint && hint.i === i) newHint(); }
  newHint();
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    update(t) { now = t; if (over && t - overT > 3) sc.dur = t; },
    key(code) {
      if (over) return true;
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(code); if (m && +m[1] <= N) { sel = +m[1] - 1; g.audio.tick(); return true; }
      if (code === 'ArrowLeft' || code === 'KeyA') { sel = (sel + N) % (N + 1); g.audio.tick(); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { sel = (sel + 1) % (N + 1); g.audio.tick(); return true; }
      if (code === 'KeyS' || code === 'ArrowDown') { if (sel < N) scan(sel); return true; }
      if (code === 'Enter' || code === 'Space') { if (now > 0.4) (sel === N ? bank() : open(sel)); return true; }
      if (code === 'Escape') { if (now > 0.4) bank(); return true; }
      return false;
    },
    mouse(btn, down) { if (!down || now < 0.4 || over) return; const [x, y] = bend(g); for (const r of rects) if (inR(r, x, y)) { sel = r.i; if (r.i === N) bank(); else if (btn === 2) scan(r.i); else open(r.i); return; } },
    draw(c, t) {
      full(c); stripes(c, 0, 40, W, 24, t * 40, RD);
      T(c, 'РАЗБОРКА', 60, 136, 76, CR, 'left', IMP, '400'); T(c, `拆残骸 · ${N} 个舱格，两个接着自毁装药 · 拆出什么，才有什么可装`, 520, 126, 32, AM);
      T(c, '开一格拿一样，想停就停。踩到装药：还挂在缆绳上的那一半就没了。', 60, 186, 25, CR); T(c, `没开的 ${closed().length} 格里有 2 格装药 · 下一格踩雷的可能：${closed().length ? Math.round(200 / closed().length) : 0}%`, W - 60, 186, 25, closed().length <= 3 ? RD : AM, 'right', FONT.gost, '700');
      rects = [];
      const pitch = 1728 / N, w = pitch - 22, y = 214, h = 316;
      bays.forEach((b, i) => {
        const x = 96 + i * pitch + 11, on = sel === i && !over, inf = info(b), cx = x + w / 2; rects.push({ i, x, y, w, h });
        c.fillStyle = b.open ? '#0a0706' : '#191210'; c.fillRect(x, y, w, h); c.strokeStyle = on ? '#ffffff' : hint && hint.i === i && !b.open ? AM : 'rgba(233,220,192,0.35)'; c.lineWidth = on ? 5 : 2; c.strokeRect(x, y, w, h);
        if (!b.open) {                                                                                       // a hatch: two bars, eight bolts, a stencilled number
          c.fillStyle = '#241a16'; c.fillRect(x + 14, y + 14, w - 28, h - 28); c.fillStyle = 'rgba(233,220,192,0.25)'; for (const [bx, by] of [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28], [w / 2, 28], [w / 2, h - 28], [28, h / 2], [w - 28, h / 2]]) { c.beginPath(); c.arc(x + bx, y + by, 6, 0, 7); c.fill(); }
          c.fillStyle = 'rgba(216,50,28,0.5)'; c.fillRect(x + 14, y + 92, w - 28, 12); c.fillRect(x + 14, y + h - 104, w - 28, 12);
          T(c, String(i + 1), cx, y + h / 2 + 44, 120, on ? '#ffffff' : 'rgba(233,220,192,0.5)', 'center', IMP, '400');
          if (b.known) { const bad = b.k === 'charge'; c.fillStyle = bad ? 'rgba(255,64,48,0.25)' : 'rgba(93,255,122,0.18)'; c.fillRect(x + 14, y + 14, w - 28, h - 28); T(c, bad ? '探针：装药' : '探针：' + inf.zh, cx, y + 60, 22, bad ? '#ff4030' : '#5dff7a', 'center', FONT.gost, '700'); }
        } else {
          const bad = b.k === 'charge', fl = bad ? Math.max(0, 1 - (t - overT) * 1.5) : 0;
          if (bad) { c.fillStyle = `rgba(255,${120 + 100 * fl | 0},60,${0.25 + 0.6 * fl})`; c.fillRect(x + 4, y + 4, w - 8, h - 8); c.strokeStyle = '#ff4030'; c.lineWidth = 5; for (let k = 0; k < 9; k++) { const a = k * 0.7 + i; c.beginPath(); c.moveTo(cx, y + h / 2 - 20); c.lineTo(cx + Math.cos(a) * (50 + 34 * (k % 3)), y + h / 2 - 20 + Math.sin(a) * (50 + 34 * (k % 3))); c.stroke(); } }
          else { const gr = c.createRadialGradient(cx, y + 130, 0, cx, y + 130, 140); gr.addColorStop(0, hexA(inf.col, 0.35)); gr.addColorStop(1, hexA(inf.col, 0)); c.fillStyle = gr; c.fillRect(x + 4, y + 4, w - 8, h - 8);
            if (b.k === 'mod') icon(c, b.id, cx, y + 130, 46, t * 0.6 + i);
            else { c.strokeStyle = inf.col; c.lineWidth = 4; c.strokeRect(cx - 46, y + 90, 92, 92); c.beginPath(); c.moveTo(cx - 46, y + 90); c.lineTo(cx - 22, y + 68); c.lineTo(cx + 70, y + 68); c.lineTo(cx + 46, y + 90); c.moveTo(cx + 70, y + 68); c.lineTo(cx + 70, y + 160); c.lineTo(cx + 46, y + 182); c.stroke(); } }
          T(c, inf.zh, cx, y + 250, 28, bad ? '#ff4030' : '#ffffff', 'center', FONT.gost, '700'); T(c, inf.fx, cx, y + 284, 19, bad ? '#ff4030' : inf.col, 'center');
        }
      });
      // the prisoner, and the probes
      { const y1 = 546; c.fillStyle = '#120c09'; c.fillRect(96, y1, 1100, 130); c.fillStyle = AM; c.fillRect(96, y1, 8, 130);
        T(c, who, 124, y1 + 40, 28, AM, 'left', FONT.gost, '700'); T(c, `她前面说的话：对 ${right} 次 · 错 ${wrong} 次 · 不是每句都真`, 1176, y1 + 40, 21, DIM, 'right');
        c.font = `500 32px ${FONT.gost}`; c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.fillText('“' + said + '”', 124, y1 + 96); }
      { const x = 1226, y1 = 546; c.fillStyle = '#120c09'; c.fillRect(x, y1, 598, 130); T(c, `探针 ${scans} 支`, x + 20, y1 + 40, 28, scans ? '#5dff7a' : DIM, 'left', FONT.gost, '700'); T(c, 'S 或右键：照一格，一定准', x + 578, y1 + 40, 21, DIM, 'right');
        T(c, '多的装备拆成零件、路上打掉亮着灯的平板卫星，都能攒探针', x + 20, y1 + 76, 19, DIM); T(c, '已拆出：' + (found.length ? found.map((b) => info(b).zh).join('、') : '还没有'), x + 20, y1 + 112, 20, found.length ? '#ffffff' : DIM); }
      // Zarya reads the nameplate of whatever was last pulled out (or probed)
      { const y1 = 690, fb = sel < N && (bays[sel].open || bays[sel].known) && bays[sel].k !== 'charge' ? bays[sel] : last, inf = fb && info(fb); c.fillStyle = '#120c09'; c.fillRect(96, y1, 1728, 164); c.fillStyle = '#9fd8ff'; c.fillRect(96, y1, 8, 164);
        T(c, '曙光', 124, y1 + 40, 28, '#9fd8ff', 'left', FONT.gost, '700');
        if (inf) { T(c, inf.zh + '　铭牌：' + inf.plate, 220, y1 + 40, 24, fb.k === 'mod' && MODS[fb.id].fu ? '#5ae6ff' : AM); c.font = `500 23px ${FONT.gost}`; c.fillStyle = CR; c.textAlign = 'left'; wrap(c, inf.how, 1670).slice(0, 2).forEach((ln, k) => c.fillText(ln, 124, y1 + 80 + k * 30)); T(c, '“' + inf.say + '”', 124, y1 + 146, 24, '#ffffff'); }
        else { T(c, '“' + (WRECK[p.who] || '应答机还在响。先开哪一格，你定。') + '”', 124, y1 + 92, 28, '#ffffff'); T(c, '每拆出一样，我念它的铭牌。', 124, y1 + 136, 21, DIM); } }
      { const r = { i: N, x: 96, y: 868, w: 1728, h: 64 }, on = sel === N && !over; rects.push(r); c.fillStyle = on ? AM : '#120c09'; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = AM; c.lineWidth = 3; c.strokeRect(r.x, r.y, r.w, r.h);
        T(c, found.length ? `收工 · 带走这 ${found.length} 样` : '不拆了 · 空手走', r.x + r.w / 2, r.y + 43, 32, on ? K : AM, 'center', FONT.gost, '700'); }
      if (over) { c.fillStyle = 'rgba(8,5,6,0.9)'; c.fillRect(0, 860, W, 150); T(c, over === 'lost' ? `装药炸了 —— ${lostN ? `缆绳上的 ${lostN} 样没了` : '这一格什么也没剩下'}${got.length ? ' · 先送回来的保住了：' : ''}` : got.length ? '带走：' : '空手走 · 米拉会从库房批一件', W / 2, 912, 30, over === 'lost' ? '#ff4030' : AM, 'center', FONT.gost, '700'); T(c, got.join('　·　'), W / 2, 964, 28, '#ffffff', 'center', FONT.gost, '700'); }
      else T(c, `← → 或 1–${N} 选格　　回车 / 点击：打开　　S / 右键：用探针　　ESC：收工`, 96, 974, 22, DIM);
      stripes(c, 0, H - 44, W, 24, -t * 40, RD); c.textAlign = 'left'; c.restore();
    },
  };
  sc.end = () => { if (!over) bank(); };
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
