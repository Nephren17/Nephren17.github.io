// Two full-screen plates for the equipment: the pick-one-of-three after a wreck is hauled in ("loot"),
// and the refit bay ("refit"), where the ship turns in 3-D and modules are bolted onto its six hardpoints.
import { W, H, FONT } from '../config.js';
import { SLOTS, MODS, KIND_ZH } from '../game/Loadout.js';
import { drawShip } from './HullCam.js';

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

// a module drawn as a little isometric pile of its own boxes
function icon(c, id, cx, cy, s, spin) {
  const cs = Math.cos(spin), sn = Math.sin(spin), P = (a, o, f) => { const x = a * cs - f * sn, z = a * sn + f * cs; return [cx + (x - z) * 0.86 * s, cy - o * s + (x + z) * 0.42 * s]; };
  const boxes = MODS[id].shape.map((b) => ({ b, d: (b[0] * sn + b[2] * cs) + b[0] * cs - b[2] * sn + b[1] * 0.01 })).sort((p, q) => p.d - q.d);
  for (const { b } of boxes) {
    const [a, o, f, ha, ho, hf, col] = b, V = (x, y, z) => P(a + x * ha, o + y * ho, f + z * hf);
    const faces = [[[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1], 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], 0.55], [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1], 0.75], [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], 0.5], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], 0.65]];
    const fs = faces.map((q) => ({ pts: q.slice(0, 4).map((v) => V(...v)), sh: q[4], d: q.slice(0, 4).reduce((m, v) => m + ((v[0] * ha) * (cs + sn) + (v[2] * hf) * (cs - sn)) , 0) + (q[4] === 1 ? 99 : 0) })).sort((p, q) => p.d - q.d);
    for (const q of fs) { c.fillStyle = `rgb(${col[0] * q.sh | 0},${col[1] * q.sh | 0},${col[2] * q.sh | 0})`; c.beginPath(); q.pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); c.strokeStyle = 'rgba(8,8,10,0.6)'; c.lineWidth = 1.5; c.stroke(); }
  }
}

// ---- pick one of three ----
export function lootScene(g, p = {}) {
  const gear = g.gear, offer = gear.offer(3); let now = 0, i = 1, rects = [], took = null;
  const cw = 540, gap = 30, x0 = (W - 3 * cw - 2 * gap) / 2, y0 = 250, ch = 640;
  const sc = {
    dur: offer.length ? 1e9 : 0.01, fullUntil: 1e9, vn: true, noSkip: true, noDebug: true, events: [S(0, () => g.audio.relay(true))],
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
        icon(c, id, r.x + r.w / 2, r.y + 250, on ? 62 : 54, t * (on ? 0.9 : 0.3) + n);
        T(c, m.zh, r.x + r.w / 2, r.y + 380, 52, on ? '#ffffff' : CR, 'center', FONT.gost, '700');
        T(c, m.ru, r.x + r.w / 2, r.y + 420, 26, DIM, 'center', FONT.mono, '400');
        T(c, lv ? `升级  Lv ${lv} → ${lv + 1}` : '新装备', r.x + r.w / 2, r.y + 466, 28, lv ? '#5dff7a' : AM, 'center');
        c.font = `500 26px ${FONT.gost}`; c.fillStyle = CR; c.textAlign = 'left';
        wrap(c, m.desc(Math.min(3, lv + 1)), cw - 60).forEach((ln, k) => c.fillText(ln, r.x + 30, r.y + 520 + k * 36));
        c.globalAlpha = 1;
      });
      T(c, '← → 选择　　回车或点击拿走　　装在对口的挂点上（适配）效果再高一级', x0, 950, 28, 'rgba(233,220,192,0.7)');
      stripes(c, 0, H - 80, W, 30, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  function go() { took = { i, t: now }; gear.take(offer[i]); g.audio.relay(true); g.audio.sweep(0.4, 400, 1600, 0.08); }
  return sc;
}

// ---- the refit bay ----
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function refitScene(g) {
  const gear = g.gear; let now = 0, yaw = 0.7, pit = 0.42, drag = null, slot = 0, cur = Object.keys(gear.cur.own).length, rects = [], pts = [], idle = 0;
  const VX = 60, VY = 150, VW = 1120, VH = 800, CEN = [0, 0, 3.6], DIST = 27, F = 1050;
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
    if (gear.cur.slots[slot] === id) { gear.unmount(slot); g.audio.tick(); }       // the same one again: take it off
    else { gear.mount(id, slot); g.audio.relay(false); }
  }
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, noSkip: true, events: [S(0, () => g.audio.relay(true))],
    update(t, dt) {
      now = t;
      if (drag) { const [x, y] = bend(g); yaw -= (x - drag.x) * 0.006; pit = Math.max(-1.2, Math.min(1.2, pit + (y - drag.y) * 0.005)); drag.x = x; drag.y = y; idle = 0; }
      else if ((idle += dt) > 4) yaw += dt * 0.12;
    },
    key(code) {
      const L = list(), m = /^(?:Digit|Numpad)([1-6])$/.exec(code);
      if (m) { slot = +m[1] - 1; g.audio.tick(); idle = 0; return true; }
      if (code === 'ArrowUp' || code === 'KeyW') { cur = (cur + L.length - 1) % L.length; g.audio.tick(); return true; }
      if (code === 'ArrowDown' || code === 'KeyS') { cur = (cur + 1) % L.length; g.audio.tick(); return true; }
      if (code === 'ArrowLeft' || code === 'KeyA') { slot = (slot + 5) % 6; g.audio.tick(); return true; }
      if (code === 'ArrowRight' || code === 'KeyD') { slot = (slot + 1) % 6; g.audio.tick(); return true; }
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
      T(c, '改装 · 把装备装到挂点上', 720, 124, 38, AM);
      // the ship
      c.fillStyle = '#080506'; c.fillRect(VX, VY, VW, VH); c.strokeStyle = 'rgba(233,220,192,0.35)'; c.lineWidth = 2; c.strokeRect(VX, VY, VW, VH);
      c.save(); c.beginPath(); c.rect(VX, VY, VW, VH); c.clip();
      c.strokeStyle = 'rgba(233,220,192,0.06)'; c.lineWidth = 1; c.beginPath(); for (let k = 1; k < 14; k++) { c.moveTo(VX + k * 80, VY); c.lineTo(VX + k * 80, VY + VH); } for (let k = 1; k < 10; k++) { c.moveTo(VX, VY + k * 80); c.lineTo(VX + VW, VY + k * 80); } c.stroke();
      const cm = cam(), cx = VX + VW / 2, cy = VY + VH / 2;
      drawShip(c, cx, cy, F, cm.pos, cm.rot, cm.sun, gear);
      pts = [];
      SLOTS.forEach((s, n) => {
        const v = cm.rot(sub([s.p[0] + s.out[0] * 1.2, s.p[1] + s.out[1] * 1.2, s.p[2] + s.out[2] * 1.2], cm.pos)); if (v[2] < 1) return;
        const x = cx + F * v[0] / v[2], y = cy - F * v[1] / v[2], on = n === slot, id = gear.cur.slots[n]; pts.push({ i: n, x, y });
        const lx = x + (x < cx ? -1 : 1) * (60 + 26 * (n % 3)), ly = y + (n % 2 ? 58 : -52);
        c.strokeStyle = on ? '#ffffff' : AM; c.lineWidth = on ? 3 : 1.5; c.beginPath(); c.moveTo(x, y); c.lineTo(lx, ly); c.stroke();
        c.fillStyle = on ? AM : K; c.beginPath(); c.arc(x, y, on ? 20 + 3 * Math.sin(t * 6) : 15, 0, 7); c.fill(); c.stroke();
        T(c, String(n + 1), x, y + 8, 22, on ? K : AM, 'center', FONT.mono, '700');
        T(c, s.zh + (id ? ' · ' + MODS[id].zh : ' · 空'), lx + (x < cx ? -8 : 8), ly + 6, 22, on ? '#ffffff' : id ? CR : DIM, x < cx ? 'right' : 'left');
      });
      c.restore();
      T(c, '按住鼠标拖动：转动船体　　点圆圈或按 1–6：选挂点', VX + 16, VY + VH - 18, 22, DIM);
      // the hardpoints and the modules
      rects = [];
      const px = 1220, pw = 640;
      T(c, '挂点', px, 186, 30, AM, 'left', FONT.gost, '700');
      SLOTS.forEach((s, n) => {
        const y = 200 + n * 52, on = n === slot, id = gear.cur.slots[n], fit = id && MODS[id].kind === s.kind; rects.push({ slot: n, x: px, y, w: pw, h: 48 });
        c.fillStyle = on ? 'rgba(255,200,120,0.18)' : '#120c09'; c.fillRect(px, y, pw, 48); if (on) { c.fillStyle = RD; c.fillRect(px, y, 8, 48); }
        T(c, `${n + 1}  ${s.zh}`, px + 22, y + 33, 26, on ? '#ffffff' : CR, 'left', FONT.gost, '700');
        T(c, KIND_ZH[s.kind], px + 150, y + 32, 20, DIM);
        T(c, id ? `${MODS[id].zh}  Lv${gear.level(id)}${fit ? ' +1' : ''}` : '—— 空 ——', px + 230, y + 33, 26, id ? (fit ? '#5dff7a' : CR) : DIM);
        const ai = id ? gear.actives.indexOf(id) : -1; if (ai >= 0) T(c, 'FG'[ai] + ' 键', px + pw - 16, y + 33, 24, AM, 'right', FONT.mono, '700');
      });
      const L = list(), y1 = 560; if (cur >= L.length) cur = L.length - 1;
      T(c, '装备', px, y1 - 14, 30, AM, 'left', FONT.gost, '700');
      T(c, '点一下：装到选中的挂点 · 再点一下：卸下', px + pw, y1 - 14, 20, DIM, 'right');
      const rh = Math.min(44, 300 / Math.max(1, L.length - 1));
      L.forEach((id, n) => {
        if (id === null) return;
        const y = y1 + n * rh, on = n === cur, at = gear.slotOf(id); rects.push({ row: n, x: px, y, w: pw, h: rh - 4 });
        c.fillStyle = on ? 'rgba(255,200,120,0.18)' : '#120c09'; c.fillRect(px, y, pw, rh - 4); if (on) { c.fillStyle = RD; c.fillRect(px, y, 8, rh - 4); }
        const ty = y + rh / 2 + 6;
        T(c, MODS[id].zh, px + 22, ty, 24, on ? '#ffffff' : CR, 'left', FONT.gost, '700');
        T(c, `Lv${gear.level(id)} · ${KIND_ZH[MODS[id].kind]}${MODS[id].active ? ' · 主动' : ''}`, px + 230, ty, 20, DIM);
        T(c, at >= 0 ? '已装：' + SLOTS[at].zh : '在仓库', px + pw - 16, ty, 22, at >= 0 ? AM : DIM, 'right');
      });
      if (L.length === 1) T(c, '还没有装备。打掉 Boss、回收残骸后会有。', px + 22, y1 + 30, 24, DIM);
      { const id = L[cur]; c.font = `500 22px ${FONT.gost}`; c.fillStyle = CR; c.textAlign = 'left';
        if (id) { const fit = MODS[id].kind === SLOTS[slot].kind, lv = Math.min(3, gear.level(id) + (fit ? 1 : 0)); wrap(c, `${fit ? '【适配】' : ''}装在${SLOTS[slot].zh}：` + MODS[id].desc(lv), pw).slice(0, 2).forEach((ln, k) => c.fillText(ln, px, 884 + k * 30)); } }
      const dr = { row: L.length - 1, x: px, y: 944, w: pw, h: 64 }, don = cur === L.length - 1; rects.push(dr);
      c.fillStyle = don ? AM : '#120c09'; c.fillRect(dr.x, dr.y, dr.w, dr.h); c.strokeStyle = AM; c.lineWidth = 3; c.strokeRect(dr.x, dr.y, dr.w, dr.h);
      T(c, '改装完毕 · 出发', dr.x + dr.w / 2, dr.y + 43, 32, don ? K : AM, 'center', FONT.gost, '700');
      T(c, '↑ ↓ 选装备　← → 选挂点　回车：装上 / 卸下　ESC：出发　　主动装备：挂点号小的归 F，另一个归 G', 60, 1010, 20, DIM);
      stripes(c, 0, H - 44, W, 24, -t * 40, RD);
      c.textAlign = 'left'; c.restore();
    },
  };
  return sc;
}

// ---- in flight: the two active modules (F, G) with their cooldowns, and what else is bolted on ----
export function drawGearHud(c, g, r) {
  const gear = g.gear, n = gear.cur.slots.filter(Boolean).length; if (!n && !g.run) return;
  c.save(); c.textBaseline = 'alphabetic';
  const bw = 200, bh = 38, y = r.y + r.h - bh - 64; let x = r.x + 14;
  gear.actives.forEach((id, i) => {
    const m = MODS[id], cd = gear.cds[id] || 0, tot = gear.cdOf(id), ready = cd <= 0, od = id === 'over' && gear.odT > 0;
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y, bw, bh);
    c.fillStyle = od ? 'rgba(255,255,255,0.35)' : ready ? 'rgba(255,200,120,0.28)' : 'rgba(255,200,120,0.12)'; c.fillRect(x, y, bw * (ready ? 1 : 1 - cd / tot), bh);
    c.strokeStyle = ready ? '#ffffff' : 'rgba(255,200,120,0.5)'; c.lineWidth = ready ? 2.5 : 1.5; c.strokeRect(x, y, bw, bh);
    T(c, 'FG'[i], x + 10, y + 29, 26, ready ? '#ffffff' : AM, 'left', FONT.mono, '700');
    T(c, m.zh, x + 38, y + 27, 20, ready ? '#ffffff' : DIM, 'left', FONT.gost, '700');
    T(c, od ? gear.odT.toFixed(1) : ready ? '就绪' : Math.ceil(cd) + 's', x + bw - 10, y + 28, 20, ready ? AM : DIM, 'right', FONT.mono, '700');
    x += bw + 10;
  });
  const pas = gear.cur.slots.filter((id) => id && !MODS[id].active).map((id) => MODS[id].zh + (gear.level(id) > 1 ? gear.level(id) : ''));
  if (pas.length) T(c, pas.join(' · '), r.x + 16, y - 10, 18, 'rgba(255,200,120,0.75)', 'left', FONT.gost, '600');
  if (g.run) T(c, `远征 · 第 ${Math.max(1, g.run.depth)} 段`, r.x + r.w - 14, r.y + r.h - 62, 22, AM, 'right', FONT.gost, '700');
  c.textAlign = 'left'; c.restore();
}
