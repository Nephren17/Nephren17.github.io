// What the two hull cameras really see: the ship's own structure, modelled in 3-D in the body frame
// (metres) and rendered in perspective from where each camera is bolted on.
//
// The model is the forward half of the station: the pressurised hull (a 16-sided cylinder), the
// array mast on each side, and the big sun-tracking solar wing — two columns of panels on a centre
// spar, tilted toward the sun — plus a radiator, the thruster quad next to each camera, and a dish.
// Faces are flat-shaded from the sun direction and painted far-to-near. The port wing has holes.
import { SLOTS, MODS, GLOWS } from '../game/Loadout.js';
import { drawPic } from './Sprites.js';
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ---- model: list of quads { p:[4 pts], col:[r,g,b], rings?, cells?, two?, flat? } in body axes ----
const HULL_R = 1.7, WING_Z = 5.2, MAST = 4.2, WING_L = 17, WING_W = 2.9, TILT = 0.95, TAU = 6.2832;
// generic parts. A frame is { o: origin, a, u, f: three unit axes }.
const BODY = { o: [0, 0, 0], a: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] };
const at = (fr, x, y, z) => [fr.o[0] + fr.a[0] * x + fr.u[0] * y + fr.f[0] * z, fr.o[1] + fr.a[1] * x + fr.u[1] * y + fr.f[1] * z, fr.o[2] + fr.a[2] * x + fr.u[2] * y + fr.f[2] * z];
function pBox(q, fr, c, h, col, o = {}) {
  const fc = [[[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[1, -1, -1], [1, -1, 1], [1, 1, 1], [1, 1, -1]], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]];
  for (const c4 of fc) q.push({ p: c4.map((v) => at(fr, c[0] + v[0] * h[0], c[1] + v[1] * h[1], c[2] + v[2] * h[2])), col, two: true, flat: true, edge: true, ...o });
}
// a cylinder / cone frustum along one of the frame's axes: centre c, radius r0 at the near end and r1 at the far end, half-length hl
function pCyl(q, fr, c, r0, r1, hl, ax, col, o = {}, n = 14) {
  const P = (ang, r, t) => { const x = Math.cos(ang) * r, y = Math.sin(ang) * r; return ax === 'f' ? at(fr, c[0] + x, c[1] + y, c[2] + t) : ax === 'o' ? at(fr, c[0] + x, c[1] + t, c[2] + y) : at(fr, c[0] + t, c[1] + x, c[2] + y); };
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, a1 = (i + 1) / n * TAU;
    q.push({ p: [P(a0, r0, -hl), P(a1, r0, -hl), P(a1, r1, hl), P(a0, r1, hl)], col, two: true, flat: true, ...o });
    if (r1 > 0.02) q.push({ p: [P(0, 0, hl), P(a0, r1, hl), P(a1, r1, hl), P(a1, r1, hl)], col: col.map((v) => v * 0.82), two: true, flat: true, cap: true, ...o });
    if (r0 > 0.02) q.push({ p: [P(0, 0, -hl), P(a0, r0, -hl), P(a1, r0, -hl), P(a1, r0, -hl)], col: col.map((v) => v * 0.7), two: true, flat: true, cap: true, ...o });
  }
}
function buildModel() {
  const q = [];
  const quad = (a, b, c, d, col, o = {}) => q.push({ p: [a, b, c, d], col, ...o });
  const HW = [222, 220, 212], HG = [168, 168, 164], HD = [92, 94, 98], FOIL = [196, 150, 60];
  // pressurised hull: 24-sided, in three sections with darker joint rings, a tapered nose and a service section aft
  const N = 24, ring = (z0, z1, r0, r1, colA, colB, o) => { for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, P = (a, z, r) => [Math.cos(a) * r, Math.sin(a) * r, z]; quad(P(a0, z0, r0), P(a1, z0, r0), P(a1, z1, r1), P(a0, z1, r1), i % 6 === 2 ? colB : colA, o); } };
  ring(-3.2, 1.0, HULL_R, HULL_R, HW, HG, { rings: 4 }); ring(1.0, 1.25, HULL_R + 0.1, HULL_R + 0.1, HD, HD, {});
  ring(1.25, 5.4, HULL_R, HULL_R, HW, HG, { rings: 4 }); ring(5.4, 5.65, HULL_R + 0.1, HULL_R + 0.1, HD, HD, {});
  ring(5.65, 8.4, HULL_R, HULL_R, HW, HG, { rings: 3 }); ring(8.4, 9.4, HULL_R, 1.05, HG, HG, {}); ring(9.4, 9.9, 1.05, 0.95, HD, HD, {});       // nose taper and docking collar
  ring(-4.6, -3.2, 1.25, HULL_R, FOIL, FOIL, { rings: 3 }); ring(-5.5, -4.6, 0.55, 0.95, HD, HD, {});                                             // service module in gold foil, engine bell
  for (const [z, r] of [[9.9, 0.95], [-5.5, 0.55]]) for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU; quad([0, 0, z], [Math.cos(a0) * r, Math.sin(a0) * r, z], [Math.cos(a1) * r, Math.sin(a1) * r, z], [Math.cos(a1) * r, Math.sin(a1) * r, z], z > 0 ? [60, 62, 66] : [30, 30, 34], { two: true, flat: true, cap: true }); }
  // livery: two red bands, a black-and-white roll-mark ring behind the nose, a foil blanket over the aft end of the hull
  const RED = [204, 58, 38], INK = [26, 26, 30];
  ring(0.35, 0.72, HULL_R + 0.03, HULL_R + 0.03, RED, RED, {}); ring(6.95, 7.2, HULL_R + 0.03, HULL_R + 0.03, RED, RED, {});
  for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU, r = HULL_R + 0.03, Pq = (a, z) => [Math.cos(a) * r, Math.sin(a) * r, z]; for (const [z0, z1, odd] of [[7.55, 7.8, 0], [7.8, 8.05, 1]]) quad(Pq(a0, z0), Pq(a1, z0), Pq(a1, z1), Pq(a0, z1), ((i >> 1) + odd) % 2 ? INK : [236, 234, 226], {}); }
  ring(-3.2, -2.55, HULL_R + 0.03, HULL_R + 0.03, FOIL, [176, 132, 50], { rings: 3 });
  // the docking probe on the nose, with its guide petals; a glow in the engine bell
  pCyl(q, BODY, [0, 0, 10.25], 0.34, 0.12, 0.36, 'f', [150, 152, 156], {}, 12); pCyl(q, BODY, [0, 0, 10.75], 0.12, 0.05, 0.16, 'f', RED, {}, 8);
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.5; pBox(q, BODY, [Math.cos(a) * 0.72, Math.sin(a) * 0.72, 10.0], [0.07, 0.07, 0.22], [200, 170, 80]); }
  pCyl(q, BODY, [0, 0, -5.52], 0.5, 0.5, 0.02, 'f', [255, 170, 90], { glow: true }, 12);
  // a cupola under the belly, equipment lockers along the flanks, star trackers on the back
  pCyl(q, BODY, [0, -HULL_R - 0.18, 2.3], 0.72, 0.46, 0.2, 'o', [150, 152, 156], {}, 12); pCyl(q, BODY, [0, -HULL_R - 0.4, 2.3], 0.44, 0.44, 0.02, 'o', [90, 170, 230], { glow: true }, 12);
  for (const sd of [-1, 1]) for (const z of [-1.9, -0.6, 4.3, 7.6]) pBox(q, BODY, [sd * (HULL_R + 0.1), -0.75, z], [0.1, 0.3, 0.42], z > 0 ? [186, 186, 180] : [120, 122, 128]);
  for (const x of [-0.5, 0.5]) { pBox(q, BODY, [x, HULL_R + 0.14, 7.7], [0.16, 0.14, 0.2], INK); pCyl(q, BODY, [x, HULL_R + 0.2, 7.98], 0.11, 0.11, 0.08, 'f', [90, 170, 230], { glow: true }, 8); }
  // a low-gain cross antenna forward, a beacon on the back
  pCyl(q, BODY, [0.9, HULL_R + 0.45, 6.2], 0.03, 0.03, 0.45, 'o', HG, {}, 5); pBox(q, BODY, [0.9, HULL_R + 0.9, 6.2], [0.5, 0.025, 0.025], HG); pBox(q, BODY, [0.9, HULL_R + 0.9, 6.2], [0.025, 0.025, 0.5], HG);
  pCyl(q, BODY, [0, HULL_R + 0.12, -0.3], 0.12, 0.12, 0.12, 'o', RED, { glow: true }, 8);
  // portholes, handrails, a hatch
  for (const sd of [-1, 1]) for (const z of [2.4, 3.6, 6.6]) pCyl(q, BODY, [sd * (HULL_R + 0.02), 0.55, z], 0.2, 0.2, 0.04, 'a', [40, 70, 110], {}, 8);
  for (const a of [0.6, 2.54]) for (const [z0, z1] of [[1.6, 5.0], [5.9, 8.1], [-2.8, 0.6]]) pBox(q, BODY, [Math.cos(a) * (HULL_R + 0.12), Math.sin(a) * (HULL_R + 0.12), (z0 + z1) / 2], [0.035, 0.035, (z1 - z0) / 2], [200, 170, 80]);
  pCyl(q, BODY, [0, HULL_R + 0.04, 3.2], 0.5, 0.5, 0.06, 'o', HD, {}, 10);
  // antennas: a high-gain dish on a boom aft, a whip forward
  pCyl(q, BODY, [0.9, HULL_R + 0.9, -2.4], 0.05, 0.05, 0.9, 'o', HG, {}, 6); pCyl(q, BODY, [0.9, HULL_R + 1.9, -2.4], 0.2, 1.0, 0.22, 'o', [236, 236, 230], {}, 14);
  pCyl(q, BODY, [-0.7, HULL_R + 0.7, 8.0], 0.03, 0.03, 0.7, 'o', HG, {}, 5);
  // propellant spheres (as short drums) and RCS quads on the service section
  for (const a of [0.8, 2.34, 3.9, 5.5]) pCyl(q, BODY, [Math.cos(a) * 1.55, Math.sin(a) * 1.55, -3.9], 0.42, 0.42, 0.42, 'f', [226, 226, 220], {}, 8);
  for (const sd of [-1, 1]) {
    // mast: a truss girder (three longerons and cross members) out to the wing root and beyond
    const x0 = sd * HULL_R * 0.98, x1 = sd * (MAST + WING_L), mid = (x0 + x1) / 2, hl = Math.abs(x1 - x0) / 2;
    for (const [y, z] of [[0.2, WING_Z], [-0.14, WING_Z - 0.2], [-0.14, WING_Z + 0.2]]) pBox(q, BODY, [mid, y, z], [hl, 0.045, 0.045], [128, 130, 134]);
    for (let k = 0; k < 14; k++) { const x = x0 + (x1 - x0) * (k + 0.5) / 14; pBox(q, BODY, [x, 0.03, WING_Z], [0.03, 0.19, 0.22], [104, 106, 110]); }
    pCyl(q, BODY, [sd * MAST, 0, WING_Z], 0.34, 0.34, 0.3, 'a', HD, {}, 10);                                                                       // the wing's rotary joint
    // wing: 2 columns x 9 panels about the mast, plane tilted about the mast axis toward the sun
    const cu = Math.cos(TILT), su = Math.sin(TILT), Wp = (x, w) => [sd * x, su * w, WING_Z + cu * w];
    const holes = sd < 0 ? new Set(['2,0', '3,0', '3,1', '6,1', '7,0']) : new Set(['5,1']);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
      if (holes.has(i + ',' + j)) continue;
      const xa = MAST + i * WING_L / 9 + 0.08, xb = MAST + (i + 1) * WING_L / 9 - 0.08, wa = j ? 0.22 : -WING_W, wb = j ? WING_W : -0.22;
      quad(Wp(xa, wa), Wp(xb, wa), Wp(xb, wb), Wp(xa, wb), [22, 38, 84], { two: true, cells: true, back: [150, 120, 70] });
    }
    // the wing's edge beams and a tip light (red to port, green to starboard)
    for (const wv of [-WING_W - 0.06, WING_W + 0.06]) quad(Wp(MAST, wv - 0.05), Wp(MAST + WING_L, wv - 0.05), Wp(MAST + WING_L, wv + 0.05), Wp(MAST, wv + 0.05), [206, 170, 86], { two: true });
    pCyl(q, BODY, [sd * (MAST + WING_L + 0.25), 0, WING_Z], 0.16, 0.16, 0.16, 'a', sd < 0 ? [255, 70, 50] : [90, 255, 150], { glow: true }, 8);
    // radiator: two white folding panels standing off the hull aft of the wing
    quad([sd * 1.75, -0.2, 0.2], [sd * 4.6, -0.5, 0.2], [sd * 4.6, -0.5, 1.35], [sd * 1.75, -0.2, 1.35], [234, 234, 230], { two: true, rings: 4 });
    quad([sd * 1.75, -0.2, 1.45], [sd * 4.6, -0.5, 1.45], [sd * 4.6, -0.5, 2.6], [sd * 1.75, -0.2, 2.6], [234, 234, 230], { two: true, rings: 4 });
    // thruster quad: a block on the mast with four nozzles
    pBox(q, BODY, [sd * 5.0, 0.33, 5.0], [0.26, 0.2, 0.3], [78, 80, 84]);
    for (const [ax, dx, dy, dz] of [['a', sd * 0.34, 0, 0], ['o', 0, 0.3, 0], ['f', 0, 0, 0.4], ['f', 0, 0, -0.4]]) pCyl(q, BODY, [sd * 5.0 + dx, 0.33 + dy, 5.0 + dz], 0.07, 0.13, 0.1, ax, [48, 48, 52], {}, 6);
    pCyl(q, BODY, [sd * 1.5, -0.9, -3.6], 0.1, 0.16, 0.14, 'a', [48, 48, 52], {}, 6);
  }
  return q;
}
const BASE = buildModel();
function partQuads(q, fr, part, k) {
  if (part[0] === 'box') { const [, a, o, f, ha, ho, hf, col] = part; pBox(q, fr, [a * k, o * k, f * k], [ha * k, ho * k, hf * k], col, { mod: true, glow: GLOWS.includes(col) }); }
  else { const [, a, o, f, r, hl, ax, col, r1] = part; pCyl(q, fr, [a * k, o * k, f * k], r * k, (r1 ?? r) * k, hl * k, ax, col, { mod: true, glow: GLOWS.includes(col) }, 12); }
}
const slotFrame = (sl) => ({ o: sl.p, a: sl.side, u: sl.out, f: [0, 0, 1] });
let cache = { rev: -1, m: BASE };
export function shipModel(gear) {
  if (!gear) return BASE;
  if (cache.rev === gear.rev && cache.g === gear) return cache.m;
  const q = BASE.slice();
  if (gear.cur.up && gear.cur.up.ext) {   // the captured section: a smooth white pod slung under the belly on two old steel pylons — plainly not from the same yard
    const FUT = [236, 240, 248], CY = GLOWS[2], Y = -3.3;
    pCyl(q, BODY, [0, Y, 1.9], 1.02, 1.02, 2.7, 'f', FUT, {}, 16); pCyl(q, BODY, [0, Y, 5.1], 1.02, 0.3, 0.5, 'f', FUT, {}, 16); pCyl(q, BODY, [0, Y, -1.2], 0.7, 1.02, 0.4, 'f', FUT, {}, 16);
    for (const z of [0.4, 3.4]) pCyl(q, BODY, [0, Y, z], 1.05, 1.05, 0.05, 'f', CY, { glow: true }, 16);
    pBox(q, BODY, [0.75, Y + 0.3, 1.9], [0.02, 0.1, 1.6], CY, { glow: true }); pBox(q, BODY, [-0.75, Y + 0.3, 1.9], [0.02, 0.1, 1.6], CY, { glow: true });
    for (const z of [0.2, 3.6]) { pBox(q, BODY, [0.5, -2.1, z], [0.07, 0.55, 0.12], [92, 94, 98]); pBox(q, BODY, [-0.5, -2.1, z], [0.07, 0.55, 0.12], [92, 94, 98]); pBox(q, BODY, [0, -2.25, z], [0.62, 0.06, 0.16], [204, 62, 40]); }
  }
  gear.cur.slots.forEach((id, i) => {
    const sl = SLOTS[i], fr = slotFrame(sl); if (sl.ext && !(gear.cur.up && gear.cur.up.ext)) return;
    pCyl(q, fr, [0, -0.02, 0], 0.62, 0.62, 0.05, 'o', id ? [200, 170, 80] : [70, 72, 76], {}, 10);                // the hardpoint's mounting ring
    if (id) for (const part of MODS[id].shape) partQuads(q, fr, part, 1.25 * (1 + 0.1 * (gear.level(id) - 1)));
  });
  cache = { rev: gear.rev, g: gear, m: q };
  return q;
}
// one module on its own, turning (for the cards)
const modCache = {};
export function drawModule(c, id, cx, cy, F, spin) {
  if (drawPic(c, `mods/${id}.png`, cx, cy - F * 0.02 + Math.sin(spin * 1.7) * F * 0.006, F * 0.4)) return;   // the painted render, bobbing a little
  const m = modCache[id] || (modCache[id] = (() => { const q = []; for (const part of MODS[id].shape) partQuads(q, { o: [0, -0.7, 0], a: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] }, part, 1); return q; })());
  const cs = Math.cos(spin), sn = Math.sin(spin), cp = [Math.sin(spin) * 7, 3.2, Math.cos(spin) * 7], w = norm(mul(cp, -1)), r = norm(cross([0, 1, 0], w)), u = cross(w, r);
  paintModel(c, m, cp, (v) => [dot(v, r), dot(v, u), dot(v, w)], F, cx, cy, norm([r[0] * -0.5 + u[0] * 0.8 - w[0] * 0.5, r[1] * -0.5 + u[1] * 0.8 - w[1] * 0.5, r[2] * -0.5 + u[2] * 0.8 - w[2] * 0.5]), 0.3, Math.max(2.5, F * 0.008));
  void cs; void sn;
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
export function drawShip(c, cx, cy, F, cp, camRot, sunB, gear) { paintModel(c, shipModel(gear), cp, camRot, F, cx, cy, sunB, 0.5, 5); }
// The look: every face takes one of four flat tones from the sun (a drawing, not a render), shadows go cool,
// edges that face away from the eye catch a little rim light, glass glows, and — when `ink` is given — the whole
// thing gets one dark outline around its silhouette, like a cut-out on a poster. Faces of round parts are sealed
// against their neighbours with their own colour, so a cylinder reads as round and not as a cage of wires.
function paintModel(c, model, cp, camRot, F, cx, cy, sunB, NEAR, ink = 0) {
  const out = [];
  for (const f of model) {
    const pc = f.p.map((p) => camRot(sub(p, cp)));
    let zmin = 1e9, zsum = 0; for (const p of pc) { zmin = Math.min(zmin, p[2]); zsum += p[2]; }
    if (zmin < NEAR) continue;                                           // crosses the lens: skip (cheap near clip)
    let n = norm(cross(sub(f.p[1], f.p[0]), sub(f.p[3], f.p[0])));
    const view = sub(cp, f.p[0]), facing = dot(n, view) > 0;
    if (!facing && !f.two) continue;
    if (!facing) n = mul(n, -1);
    const lit = Math.max(0, dot(n, sunB)), sh = 0.4 + 0.62 * Math.pow(lit, 0.8);   // smooth light, no banding: closer to a clean render
    const vv = norm(view), hv = norm([sunB[0] + vv[0], sunB[1] + vv[1], sunB[2] + vv[2]]), spec = Math.pow(Math.max(0, dot(n, hv)), 24) * 70;
    const rim = Math.max(0, 1 - Math.abs(dot(n, vv)) - 0.7) * 150 * (0.4 + 0.6 * lit) + spec;
    const base = !facing && f.back ? f.back : f.col, cool = (1 - sh) * 0.3;
    const col = f.glow ? `rgb(${Math.min(255, base[0] * 1.15 + 40) | 0},${Math.min(255, base[1] * 1.15 + 40) | 0},${Math.min(255, base[2] * 1.15 + 40) | 0})`
      : `rgb(${Math.min(255, base[0] * sh + 22 * cool + rim) | 0},${Math.min(255, base[1] * sh + 30 * cool + rim) | 0},${Math.min(255, base[2] * sh + 58 * cool + rim) | 0})`;
    out.push({ pc, z: zsum / 4, col, f, lit, facing });
  }
  out.sort((a, b) => b.z - a.z);
  const P = (p) => [cx + F * p[0] / p[2], cy - F * p[1] / p[2]];
  c.lineJoin = 'round';
  for (const q of out) q.s = q.pc.map(P);
  if (ink) { c.strokeStyle = '#06070b'; c.lineWidth = ink; c.beginPath(); for (const q of out) { const s = q.s; c.moveTo(s[0][0], s[0][1]); for (let i = 1; i < 4; i++) c.lineTo(s[i][0], s[i][1]); c.closePath(); } c.stroke(); }
  const L = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  for (const q of out) {
    const s = q.s;
    c.fillStyle = q.col; c.beginPath(); c.moveTo(s[0][0], s[0][1]); for (let i = 1; i < 4; i++) c.lineTo(s[i][0], s[i][1]); c.closePath(); c.fill();
    c.strokeStyle = q.col; c.lineWidth = 0.9; c.stroke();
    if (q.f.edge) { c.strokeStyle = 'rgba(6,7,11,0.42)'; c.lineWidth = 0.9; c.stroke(); }
    if (q.f.cells && q.facing) { // cell rows and a busbar
      c.strokeStyle = 'rgba(150,180,235,0.34)'; c.lineWidth = 0.8; c.beginPath();
      for (let k = 1; k < 5; k++) { const a = L(s[0], s[3], k / 5), b = L(s[1], s[2], k / 5); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      const m0 = L(s[0], s[1], 0.5), m1 = L(s[3], s[2], 0.5); c.moveTo(m0[0], m0[1]); c.lineTo(m1[0], m1[1]); c.stroke();
      c.strokeStyle = 'rgba(214,176,92,0.75)'; c.lineWidth = 1.1; c.beginPath(); c.moveTo(s[0][0], s[0][1]); for (let i = 1; i < 4; i++) c.lineTo(s[i][0], s[i][1]); c.closePath(); c.stroke();   // the gilt frame of the panel
      if (q.lit > 0.7) { c.fillStyle = `rgba(190,215,255,${(q.lit - 0.7) * 0.9})`; c.beginPath(); c.moveTo(s[0][0], s[0][1]); for (let i = 1; i < 4; i++) c.lineTo(s[i][0], s[i][1]); c.closePath(); c.fill(); }   // sun glint off the glass
    } else if (q.f.rings) {
      c.strokeStyle = 'rgba(8,8,10,0.2)'; c.lineWidth = 0.8; c.beginPath();
      for (let k = 1; k < q.f.rings; k++) { const a = L(s[0], s[3], k / q.f.rings), b = L(s[1], s[2], k / q.f.rings); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); }
      c.stroke();
    }
    if (q.f.glow && q.f.cap) { // glass: a soft halo of its own light
      const mx = (s[0][0] + s[1][0] + s[2][0]) / 3, my = (s[0][1] + s[1][1] + s[2][1]) / 3, rr = Math.max(6, Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) * 2.6), g = q.f.col;
      const gr = c.createRadialGradient(mx, my, 0, mx, my, rr); gr.addColorStop(0, `rgba(${g[0]},${g[1]},${g[2]},0.16)`); gr.addColorStop(1, `rgba(${g[0]},${g[1]},${g[2]},0)`);
      c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = gr; c.beginPath(); c.arc(mx, my, rr, 0, 7); c.fill(); c.restore();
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
