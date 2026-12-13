// What the two hull cameras really see: the ship's own structure, modelled in 3-D in the body frame
// (metres) and rendered in perspective from where each camera is bolted on.
//
// The model is the forward half of the station: the pressurised hull (a 16-sided cylinder), the
// array mast on each side, and the big sun-tracking solar wing — two columns of panels on a centre
// spar, tilted toward the sun — plus a radiator, the thruster quad next to each camera, and a dish.
// Faces are flat-shaded from the sun direction and painted far-to-near. The port wing has holes.
import { SLOTS, MODS } from '../game/Loadout.js';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---- model: list of quads { p:[4 pts], col:[r,g,b], grid?, two? } in body axes ----
const HULL_R = 1.7, WING_Z = 5.2, MAST = 4.2, WING_L = 17, WING_W = 2.9, TILT = 0.95;
function buildModel() {
  const q = [];
  const quad = (a, b, c, d, col, o = {}) => q.push({ p: [a, b, c, d], col, ...o });
  // hull cylinder from z=-4 to z=9
  for (let i = 0; i < 16; i++) {
    const a0 = i / 16 * 6.2832, a1 = (i + 1) / 16 * 6.2832, P = (a, z) => [Math.cos(a) * HULL_R, Math.sin(a) * HULL_R, z];
    quad(P(a0, -4), P(a1, -4), P(a1, 9), P(a0, 9), i % 4 === 1 ? [150, 150, 146] : [214, 212, 204], { rings: 6 });
  }
  for (const sd of [-1, 1]) {
    // mast: a slim box girder out to the wing root
    const y0 = -0.16, y1 = 0.16, z0 = WING_Z - 0.16, z1 = WING_Z + 0.16, x0 = sd * HULL_R * 0.98, x1 = sd * (MAST + WING_L);
    quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [120, 122, 124], { two: true });
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [96, 98, 100], { two: true });
    quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [96, 98, 100], { two: true });
    // wing: 2 columns x 9 panels about the mast, plane tilted about the mast axis toward the sun
    const cu = Math.cos(TILT), su = Math.sin(TILT), W = (x, w) => [sd * x, su * w, WING_Z + cu * w];
    const holes = sd < 0 ? new Set(['2,0', '3,0', '3,1', '6,1', '7,0']) : new Set(['5,1']);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
      if (holes.has(i + ',' + j)) continue;
      const xa = MAST + i * WING_L / 9 + 0.08, xb = MAST + (i + 1) * WING_L / 9 - 0.08, wa = j ? 0.22 : -WING_W, wb = j ? WING_W : -0.22;
      quad(W(xa, wa), W(xb, wa), W(xb, wb), W(xa, wb), [18, 30, 62], { two: true, cells: true, back: [150, 120, 70] });
    }
    // radiator: a white panel standing off the hull aft of the wing
    quad([sd * 1.75, -0.2, 0.2], [sd * 4.6, -0.5, 0.2], [sd * 4.6, -0.5, 2.6], [sd * 1.75, -0.2, 2.6], [232, 232, 228], { two: true, rings: 5 });
    // thruster quad housing just ahead of the camera
    const tx = sd * 4.75;   // thruster quad: a small block on the mast
    quad([tx, 0.5, 4.7], [tx + sd * 0.5, 0.5, 4.7], [tx + sd * 0.5, 0.5, 5.3], [tx, 0.5, 5.3], [70, 72, 74], { two: true });
    quad([tx, 0.16, 4.7], [tx + sd * 0.5, 0.16, 4.7], [tx + sd * 0.5, 0.5, 4.7], [tx, 0.5, 4.7], [92, 94, 96], { two: true });
  }
  // end caps, so the hull is a closed can from any angle
  for (const z of [-4, 9]) for (let i = 0; i < 16; i++) { const a0 = i / 16 * 6.2832, a1 = (i + 1) / 16 * 6.2832; quad([0, 0, z], [Math.cos(a0) * HULL_R, Math.sin(a0) * HULL_R, z], [Math.cos(a1) * HULL_R, Math.sin(a1) * HULL_R, z], [Math.cos(a1) * HULL_R, Math.sin(a1) * HULL_R, z], [176, 174, 168], { two: true, flat: true }); }
  return q;
}
const BASE = buildModel();
// a module is a handful of boxes in its hardpoint's frame (side, out, forward)
function boxQuads(q, sl, b, lvl) {
  const [a, o, f, ha, ho, hf, col] = b, F = [0, 0, 1], k = 1.7 * (1 + 0.12 * (lvl - 1));
  const P = (x, y, z) => add(add(add(sl.p, mul(sl.side, (a + x * ha) * k)), mul(sl.out, (o + y * ho) * k)), mul(F, (f + z * hf) * k));
  const fc = [[[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]];
  for (const c4 of fc) q.push({ p: c4.map((v) => P(...v)), col, two: true, flat: true, mod: true });
}
let cache = { rev: -1, m: BASE };
export function shipModel(gear) {
  if (!gear) return BASE;
  if (cache.rev === gear.rev && cache.g === gear) return cache.m;
  const q = BASE.slice();
  gear.cur.slots.forEach((id, i) => { if (id) for (const b of MODS[id].shape) boxQuads(q, SLOTS[i], b, gear.level(id)); });
  cache = { rev: gear.rev, g: gear, m: q };
  return q;
}
// where the jets are (body axes) and which way each one blows, per side
export const JET_POS = { '-1': [-5.0, 0.45, 5.0], '1': [5.0, 0.45, 5.0] };

// camera mounts: position on the hull, body axes
export const CAM_POS = { '-1': [-1.9, 1.15, 1.0], '1': [1.9, 1.15, 1.0] };

// Draw the ship as seen by a hull camera.
//   camRot(v): body vector -> camera axes     sunB: sun direction in body axes     jets: [{pos, dir, len}] to draw
export function drawHull(c, r, side, camRot, F, sunB, jets, gear) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, cp = CAM_POS[side], NEAR = 0.35;
  paintModel(c, shipModel(gear), cp, camRot, F, cx, cy, sunB, NEAR);
  const P = (p) => [cx + F * p[0] / p[2], cy - F * p[1] / p[2]];
  drawJets(c, jets, cp, camRot, F, P, NEAR);
}
// The whole ship from any camera (the refit bay uses this): cp = camera position, camRot = body -> camera axes.
export function drawShip(c, cx, cy, F, cp, camRot, sunB, gear) { paintModel(c, shipModel(gear), cp, camRot, F, cx, cy, sunB, 0.5); }
function paintModel(c, model, cp, camRot, F, cx, cy, sunB, NEAR) {
  const out = [];
  for (const f of model) {
    const pc = f.p.map((p) => camRot(sub(p, cp)));
    let zmin = 1e9, zsum = 0; for (const p of pc) { zmin = Math.min(zmin, p[2]); zsum += p[2]; }
    if (zmin < NEAR) continue;                                           // crosses the lens: skip (cheap near clip)
    let n = norm(cross(sub(f.p[1], f.p[0]), sub(f.p[3], f.p[0])));
    const view = sub(cp, f.p[0]), facing = dot(n, view) > 0;
    if (!facing && !f.two) continue;
    if (!facing) n = mul(n, -1);
    const lit = Math.max(0, dot(n, sunB)), sh = 0.16 + 0.84 * lit;
    const base = !facing && f.back ? f.back : f.col;
    out.push({ pc, z: zsum / 4, col: `rgb(${base[0] * sh | 0},${base[1] * sh | 0},${base[2] * sh | 0})`, f, lit, facing });
  }
  out.sort((a, b) => b.z - a.z);
  const P = (p) => [cx + F * p[0] / p[2], cy - F * p[1] / p[2]];
  c.lineJoin = 'round';
  for (const q of out) {
    const s = q.pc.map(P);
    c.fillStyle = q.col; c.beginPath(); c.moveTo(s[0][0], s[0][1]); for (let i = 1; i < 4; i++) c.lineTo(s[i][0], s[i][1]); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(8,8,10,0.55)'; c.lineWidth = 1; c.stroke();
    const L = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (q.f.cells && q.facing) { // cell rows and a busbar
      c.strokeStyle = 'rgba(150,170,210,0.28)'; c.lineWidth = 0.8; c.beginPath();
      for (let k = 1; k < 5; k++) { const a = L(s[0], s[3], k / 5), b = L(s[1], s[2], k / 5); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      const m0 = L(s[0], s[1], 0.5), m1 = L(s[3], s[2], 0.5); c.moveTo(m0[0], m0[1]); c.lineTo(m1[0], m1[1]); c.stroke();
      if (q.lit > 0.75) { c.fillStyle = `rgba(190,215,255,${(q.lit - 0.75) * 0.9})`; c.beginPath(); c.moveTo(s[0][0], s[0][1]); for (let i = 1; i < 4; i++) c.lineTo(s[i][0], s[i][1]); c.closePath(); c.fill(); }   // sun glint off the glass
    } else if (q.f.rings) {
      c.strokeStyle = 'rgba(8,8,10,0.22)'; c.lineWidth = 0.8; c.beginPath();
      for (let k = 1; k < q.f.rings; k++) { const a = L(s[0], s[3], k / q.f.rings), b = L(s[1], s[2], k / q.f.rings); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      c.stroke();
    }
  }
}
function drawJets(c, jets, cp, camRot, F, P, NEAR) {
  // thruster plumes: only when a jet is actually firing
  for (const j of jets || []) {
    const a = camRot(sub(j.pos, cp)), b = camRot(sub(add(j.pos, mul(j.dir, j.len)), cp));
    if (a[2] < NEAR || b[2] < NEAR) continue;
    const pa = P(a), pb = P(b), w0 = F * 0.10 / a[2], w1 = F * 0.55 / b[2];
    let nx = -(pb[1] - pa[1]), ny = pb[0] - pa[0]; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const g = c.createLinearGradient(pa[0], pa[1], pb[0], pb[1]); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.3, 'rgba(200,225,255,0.5)'); g.addColorStop(1, 'rgba(160,200,255,0)');
    c.fillStyle = g; c.globalCompositeOperation = 'lighter'; c.beginPath();
    c.moveTo(pa[0] + nx * w0, pa[1] + ny * w0); c.lineTo(pb[0] + nx * w1, pb[1] + ny * w1); c.lineTo(pb[0] - nx * w1, pb[1] - ny * w1); c.lineTo(pa[0] - nx * w0, pa[1] - ny * w0); c.closePath(); c.fill();
    c.globalCompositeOperation = 'source-over';
  }
}
