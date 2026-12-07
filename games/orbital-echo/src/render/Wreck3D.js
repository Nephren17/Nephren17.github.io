// Tumbling wreckage as real 3-D solids instead of a flat picture.
//
// Each piece is built from convex parts (boxes, prisms, cones, thin plates) plus loose lines (whip
// antennas, cables) in its own frame. Every frame the vertices are rotated about a skewed axis (so it
// tumbles, it does not just spin in the picture plane), faces are lit by one fixed sun, back faces
// are dropped and the rest is painted far-to-near. Faces carry surface dressing — plating seams and
// rivets, hatches, hazard bands, solar cells, radiator fins, a stencilled hull number, a hole with
// something still glowing inside — drawn in the face's own plane so it turns with the solid.
// Sizes are in "radius ≈ 1" units; the caller gives the on-screen radius in pixels.
const SUN = norm([-0.45, 0.7, -0.55]);
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function axisRot(p, a, ax) {
  const c = Math.cos(a), s = Math.sin(a), d = dot(ax, p), cr = cross(ax, p);
  return [p[0] * c + cr[0] * s + ax[0] * d * (1 - c), p[1] * c + cr[1] * s + ax[1] * d * (1 - c), p[2] * c + cr[2] * s + ax[2] * d * (1 - c)];
}

// ---- mesh building ----
function mesh() { return { v: [], f: [], l: [] }; }
// a box, optionally with each corner pushed about (a dented, torn hull) — faces wind outwards.
// det = dressing for its six faces in the order −z, +z, −y, +y, −x, +x
function box(m, c, s, col, dent = 0, seed = 1, det = []) {
  const b = m.v.length; let k = seed;
  const rn = () => { k = (k * 16807) % 2147483647; return k / 2147483647 - 0.5; };
  for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) m.v.push([c[0] + x * s[0] + rn() * dent, c[1] + y * s[1] + rn() * dent, c[2] + z * s[2] + rn() * dent]);
  [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].forEach((q, i) => m.f.push({ i: q.map((n) => b + n), col, det: det[i] }));
}
// an n-sided prism / cone frustum along +Z from z0 (radius r0) to z1 (radius r1)
function prism(m, c, r0, r1, z0, z1, n, col, capCol, det) {
  const b = m.v.length;
  for (let i = 0; i < n; i++) { const a = i / n * 6.2832; m.v.push([c[0] + Math.cos(a) * r0, c[1] + Math.sin(a) * r0, c[2] + z0], [c[0] + Math.cos(a) * r1, c[1] + Math.sin(a) * r1, c[2] + z1]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.f.push({ i: [b + i * 2, b + j * 2, b + j * 2 + 1, b + i * 2 + 1], col, det: det && i % 2 ? det : undefined }); }
  m.f.push({ i: Array.from({ length: n }, (_, i) => b + (n - 1 - i) * 2), col: capCol || col });
  m.f.push({ i: Array.from({ length: n }, (_, i) => b + i * 2 + 1), col: capCol || col, lens: !!capCol });
}
// a thin plate seen from both sides (solar panel, torn skin): quad p0..p3
function plate(m, p, col, det) { const b = m.v.length; m.v.push(...p); m.f.push({ i: [b, b + 1, b + 2, b + 3], col, two: true, det }); }
// a loose line between two points (whip antenna, cable)
function wire(m, a, b, col, w = 1) { const i = m.v.length; m.v.push(a, b); m.l.push({ i: [i, i + 1], col, w }); }
// turn / move everything added since vertex `from` (to hang a part at an angle)
function place(m, from, ax, ang, off = [0, 0, 0]) { for (let i = from; i < m.v.length; i++) { const p = axisRot(m.v[i], ang, ax); m.v[i] = [p[0] + off[0], p[1] + off[1], p[2] + off[2]]; } }

const FOIL = [204, 166, 92], STEEL = [156, 160, 164], DARK = [62, 66, 72], CELL = [40, 58, 100], BURN = [72, 52, 42], WHITE = [212, 208, 196], RUST = [150, 84, 52];

// the captured satellite's core section
function buildWreck() {
  const m = mesh(); let a;
  // the bus: foil-wrapped, dented, a stencil on one side, a hatch on another, a hole burnt through the top
  box(m, [0, 0, 0], [0.52, 0.42, 0.46], FOIL, 0.14, 7, ['plating', null, 'hazard', 'hole', 'stencil', 'hatch']);
  // avionics shelf and a white radiator on the back
  box(m, [-0.08, 0.5, 0.02], [0.32, 0.09, 0.3], STEEL, 0.04, 3, ['plating', 'plating', null, 'vents']);
  box(m, [0, 0, -0.53], [0.44, 0.34, 0.05], WHITE, 0.02, 5, ['fins']);
  // the camera: a stepped barrel, a hood, the glass
  prism(m, [0.05, -0.02, 0], 0.31, 0.29, 0.44, 0.62, 12, DARK, null, 'band');
  prism(m, [0.05, -0.02, 0], 0.25, 0.25, 0.62, 0.84, 12, STEEL, null, 'band');
  prism(m, [0.05, -0.02, 0], 0.27, 0.33, 0.84, 1.0, 12, DARK, [22, 28, 44]);
  // equipment boxes round the waist (what is left of the instrument ring)
  box(m, [0.3, -0.5, 0.1], [0.14, 0.08, 0.16], STEEL, 0.03, 11, [null, null, 'plating']);
  box(m, [-0.34, -0.5, -0.12], [0.1, 0.07, 0.2], DARK, 0.03, 12);
  // starboard wing: root strut, yoke, two panels and a third hanging off its hinge
  box(m, [0.64, 0, 0], [0.14, 0.045, 0.045], STEEL);
  box(m, [0.8, 0, 0], [0.03, 0.34, 0.03], STEEL);
  plate(m, [[0.82, -0.34, -0.03], [1.38, -0.31, 0.08], [1.36, 0.36, 0.1], [0.82, 0.34, -0.03]], CELL, 'cells');
  plate(m, [[1.4, -0.31, 0.09], [1.86, -0.22, 0.5], [1.8, 0.3, 0.58], [1.38, 0.36, 0.11]], CELL, 'cells');
  a = m.v.length; plate(m, [[0, -0.3, 0], [0.5, -0.3, 0], [0.5, 0.3, 0], [0, 0.3, 0]], CELL, 'cells'); place(m, a, norm([0.2, 1, 0.1]), 1.9, [1.84, 0.02, 0.56]);
  // port wing: torn off at the root — a bent truss and a rag of skin
  box(m, [-0.7, 0.05, -0.04], [0.2, 0.035, 0.035], STEEL);
  a = m.v.length; box(m, [0.16, 0, 0], [0.18, 0.03, 0.03], STEEL); place(m, a, [0, 0, 1], 0.7, [-0.9, 0.05, -0.04]);
  a = m.v.length; box(m, [0.14, 0, 0], [0.16, 0.025, 0.025], RUST); place(m, a, norm([0, 0.4, 1]), -0.9, [-0.9, 0.05, -0.04]);
  plate(m, [[-0.96, -0.24, -0.1], [-1.24, -0.06, 0.14], [-1.12, 0.3, 0.02], [-0.94, 0.22, -0.08]], BURN, 'scorch');
  // dish on a short mast, knocked askew
  box(m, [-0.2, 0.72, 0.1], [0.025, 0.14, 0.025], STEEL);
  a = m.v.length; prism(m, [0, 0, 0], 0.05, 0.36, 0, 0.14, 12, WHITE, [170, 166, 156]); place(m, a, norm([1, 0, 0.3]), -1.25, [-0.2, 0.86, 0.1]);
  // propellant bottle on its straps, two thruster bells at the back
  a = m.v.length; prism(m, [0, 0, 0], 0.14, 0.14, -0.3, 0.3, 9, STEEL, null, 'band'); place(m, a, [0, 1, 0], 0.5, [-0.2, -0.56, -0.1]);
  a = m.v.length; prism(m, [0, 0, 0], 0.05, 0.13, 0, 0.16, 8, DARK, [20, 14, 10]); place(m, a, [1, 0, 0], 3.1416, [0.28, 0.2, -0.58]);
  a = m.v.length; prism(m, [0, 0, 0], 0.05, 0.13, 0, 0.16, 8, DARK, [20, 14, 10]); place(m, a, [1, 0, 0], 3.1416, [-0.26, -0.18, -0.58]);
  // loose skin flapping from a seam
  plate(m, [[0.5, 0.42, 0.3], [0.78, 0.66, 0.42], [0.66, 0.7, 0.1], [0.5, 0.42, 0.05]], FOIL, 'crinkle');
  plate(m, [[-0.52, -0.42, 0.46], [-0.72, -0.62, 0.7], [-0.4, -0.7, 0.66], [-0.3, -0.42, 0.46]], FOIL, 'crinkle');
  // whips and a trailing cable
  wire(m, [0.4, 0.42, -0.3], [0.62, 1.25, -0.5], [220, 220, 210], 1.4);
  wire(m, [-0.44, 0.42, 0.36], [-0.7, 1.1, 0.62], [220, 220, 210], 1.2);
  wire(m, [-0.9, 0.05, -0.04], [-1.25, -0.5, 0.2], [200, 120, 70], 1.6); wire(m, [-1.25, -0.5, 0.2], [-1.1, -0.86, 0.5], [200, 120, 70], 1.6);
  return m;
}
// a stray chunk of somebody's panel and frame
function buildJunk(seed) {
  const m = mesh(), s = seed;
  box(m, [0, 0, 0], [0.5, 0.3, 0.36], s % 2 ? STEEL : FOIL, 0.3, s * 13 + 5, ['plating', s % 2 ? 'hazard' : 'plating', 'vents', 'hatch', 'plating', 'plating']);
  plate(m, [[0.3, -0.4, 0.1], [1.05, -0.3, 0.3], [0.95, 0.42, 0.2], [0.3, 0.36, 0.0]], s % 3 ? CELL : BURN, s % 3 ? 'cells' : 'scorch');
  box(m, [-0.62, 0.1, 0.1], [0.3, 0.045, 0.045], DARK, 0.05, s + 2);
  const a = m.v.length; box(m, [0.2, 0, 0], [0.22, 0.03, 0.03], RUST); place(m, a, norm([0.2, 0.3, 1]), 0.9 + s, [-0.9, 0.1, 0.1]);
  if (s % 2) prism(m, [-0.1, 0.36, 0], 0.12, 0.12, -0.2, 0.2, 7, STEEL, null, 'band');
  wire(m, [0.2, 0.3, 0.3], [0.5, 0.95, 0.5], [210, 200, 180], 1.2);
  return m;
}
const WRECK = buildWreck(), JUNK = [0, 1, 2, 3].map(buildJunk);

// ---- surface dressing, drawn in the plane of a quad (A,B,C,D on screen; u along A→B, v along A→D) ----
function dress(c, kind, Q, R, lit, t) {
  const [A, B, C, D] = Q;
  const P = (u, v) => { const x1 = A[0] + (B[0] - A[0]) * u, y1 = A[1] + (B[1] - A[1]) * u, x2 = D[0] + (C[0] - D[0]) * u, y2 = D[1] + (C[1] - D[1]) * u; return [x1 + (x2 - x1) * v, y1 + (y2 - y1) * v]; };
  const seg = (u0, v0, u1, v1) => { const p = P(u0, v0), q = P(u1, v1); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); };
  const quad = (u0, v0, u1, v1) => { const p = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]; c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); };
  const dk = `rgba(10,8,6,${0.35 + 0.25 * lit})`, hi = `rgba(255,244,214,${0.10 + 0.35 * lit})`, lw = Math.max(0.8, R * 0.012);
  c.lineWidth = lw;
  if (kind === 'plating') {
    c.strokeStyle = dk; c.beginPath(); seg(0.34, 0, 0.34, 1); seg(0.68, 0, 0.68, 1); seg(0, 0.5, 0.34, 0.5); seg(0.68, 0.38, 1, 0.38); c.stroke();
    c.strokeStyle = hi; c.beginPath(); seg(0.36, 0, 0.36, 1); seg(0.7, 0, 0.7, 1); c.stroke();
    if (R > 26) { c.fillStyle = dk; for (const [u, v] of [[0.08, 0.1], [0.26, 0.1], [0.08, 0.9], [0.26, 0.9], [0.76, 0.1], [0.92, 0.1], [0.76, 0.9], [0.92, 0.9], [0.42, 0.5], [0.6, 0.5]]) { const p = P(u, v); c.fillRect(p[0] - lw, p[1] - lw, lw * 2, lw * 2); } }
  } else if (kind === 'hatch') {
    quad(0.2, 0.2, 0.8, 0.8); c.fillStyle = `rgba(10,8,6,${0.18})`; c.fill(); c.strokeStyle = dk; c.stroke();
    quad(0.26, 0.26, 0.74, 0.74); c.strokeStyle = hi; c.stroke();
    c.strokeStyle = dk; c.lineWidth = lw * 2; c.beginPath(); seg(0.62, 0.42, 0.62, 0.58); c.stroke();
  } else if (kind === 'hazard') {
    for (let i = 0; i < 6; i++) { quad(i / 6, 0.74, (i + 0.5) / 6, 0.94); c.fillStyle = `rgba(16,12,8,${0.75})`; c.fill(); quad((i + 0.5) / 6, 0.74, (i + 1) / 6, 0.94); c.fillStyle = `rgba(${230 * (0.4 + 0.6 * lit) | 0},${170 * (0.4 + 0.6 * lit) | 0},30,0.9)`; c.fill(); }
    c.strokeStyle = dk; c.beginPath(); seg(0, 0.4, 1, 0.4); seg(0.5, 0, 0.5, 0.4); c.stroke();
  } else if (kind === 'cells') {
    c.strokeStyle = `rgba(150,185,235,${0.22 + 0.38 * lit})`; c.lineWidth = Math.max(0.7, lw * 0.8); c.beginPath();
    for (let i = 1; i < 6; i++) seg(i / 6, 0.04, i / 6, 0.96);
    for (let i = 1; i < 4; i++) seg(0.03, i / 4, 0.97, i / 4);
    c.stroke();
    c.strokeStyle = `rgba(230,220,190,${0.3 + 0.4 * lit})`; c.lineWidth = lw * 1.4; c.beginPath(); seg(0.03, 0.5, 0.97, 0.5); c.stroke();     // bus bar
    quad(0.5, 0.25, 0.667, 0.5); c.fillStyle = 'rgba(8,8,10,0.7)'; c.fill();                                                               // a dead cell
    quad(0.03, 0.04, 0.97, 0.96); c.strokeStyle = `rgba(210,210,200,${0.3 + 0.4 * lit})`; c.lineWidth = lw; c.stroke();
  } else if (kind === 'fins') {
    c.strokeStyle = dk; c.lineWidth = Math.max(0.7, lw * 0.8); c.beginPath(); for (let i = 1; i < 12; i++) seg(i / 12, 0.06, i / 12, 0.94); c.stroke();
  } else if (kind === 'vents') {
    c.fillStyle = dk; for (let i = 0; i < 5; i++) { quad(0.12 + i * 0.16, 0.25, 0.22 + i * 0.16, 0.75); c.fill(); }
  } else if (kind === 'band') {
    c.strokeStyle = dk; c.beginPath(); seg(0, 0.3, 1, 0.3); seg(0, 0.7, 1, 0.7); c.stroke();
  } else if (kind === 'crinkle') {
    c.strokeStyle = hi; c.beginPath(); seg(0.1, 0.2, 0.5, 0.45); seg(0.5, 0.45, 0.3, 0.9); seg(0.5, 0.45, 0.9, 0.6); c.stroke();
    c.strokeStyle = dk; c.beginPath(); seg(0.2, 0.05, 0.6, 0.3); seg(0.6, 0.3, 0.75, 0.95); c.stroke();
  } else if (kind === 'scorch') {
    quad(0.15, 0.2, 0.7, 0.75); c.fillStyle = 'rgba(8,6,5,0.55)'; c.fill();
    c.strokeStyle = `rgba(255,150,70,${0.25 + 0.2 * Math.sin(t * 5)})`; c.beginPath(); seg(0.15, 0.2, 0.7, 0.2); seg(0.7, 0.2, 0.7, 0.75); c.stroke();
  } else if (kind === 'hole') { // burnt through: dark inside, something still live in there
    const p = [P(0.3, 0.25), P(0.55, 0.18), P(0.75, 0.35), P(0.7, 0.7), P(0.45, 0.8), P(0.25, 0.6)];
    c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.fillStyle = '#070504'; c.fill();
    c.strokeStyle = 'rgba(40,24,14,0.9)'; c.lineWidth = lw * 2.5; c.stroke();
    const e = P(0.5, 0.5), fl = 0.55 + 0.45 * Math.sin(t * 13) * Math.sin(t * 3.1);
    const gr = c.createRadialGradient(e[0], e[1], 0, e[0], e[1], R * 0.22); gr.addColorStop(0, `rgba(255,170,80,${0.85 * fl})`); gr.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = gr; c.fill();
  } else if (kind === 'stencil' && R > 22) { // the hull number, painted on and turning with the plate
    const o = P(0.12, 0.72), ux = P(1, 0.72), vy = P(0.12, 0);
    c.save(); c.transform((ux[0] - o[0]) / 100, (ux[1] - o[1]) / 100, -(vy[0] - o[0]) / 72, -(vy[1] - o[1]) / 72, o[0], o[1]);
    c.fillStyle = `rgba(20,14,10,${0.55 + 0.3 * lit})`; c.font = '700 22px monospace'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('VESPER', 0, 0);
    c.font = '700 9px monospace'; c.fillText('NO STEP · 勿踏', 0, 13); c.restore();
    c.strokeStyle = dk; c.beginPath(); seg(0, 0.2, 1, 0.2); c.stroke();
  }
}

function drawMesh(c, m, x, y, R, a, b, ax, line, t) {
  const cb = Math.cos(b), sb = Math.sin(b), persp = 3.4;
  const P = m.v.map((p) => { const q = axisRot(p, a, ax); return [q[0] * cb - q[1] * sb, q[0] * sb + q[1] * cb, q[2]]; });
  const S = P.map((p) => { const k = R * persp / (persp + p[2]); return [x + p[0] * k, y - p[1] * k]; });
  const items = [];
  for (const f of m.f) {
    const p0 = P[f.i[0]], n = norm(cross(sub(P[f.i[1]], p0), sub(P[f.i[2]], p0)));
    let facing = -n[2];                                   // camera looks down +Z
    if (facing <= 0) { if (!f.two) continue; facing = -facing; n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    let z = 0; for (const i of f.i) z += P[i][2];
    items.push({ f, z: z / f.i.length, lit: Math.max(0, dot(n, SUN)), facing });
  }
  for (const l of m.l) items.push({ l, z: (P[l.i[0]][2] + P[l.i[1]][2]) / 2 - 0.05 });
  items.sort((p, q) => q.z - p.z);
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  for (const it of items) {
    if (it.l) { const A = S[it.l.i[0]], B = S[it.l.i[1]]; c.strokeStyle = `rgb(${it.l.col.join(',')})`; c.lineWidth = Math.max(1, R * 0.012 * it.l.w); c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); continue; }
    const { f, lit, facing } = it, k = 0.2 + 0.8 * lit, spec = Math.pow(lit, 10) * 80, dep = 1 - 0.12 * clamp01((it.z + 1) / 2);
    const sh = (m2) => `rgb(${Math.min(255, f.col[0] * k * m2 * dep + spec) | 0},${Math.min(255, f.col[1] * k * m2 * dep + spec) | 0},${Math.min(255, f.col[2] * k * m2 * dep + spec) | 0})`;
    const Q = f.i.map((i) => S[i]);
    // a gradient across the face instead of one flat tone: it reads as a surface, not a sticker
    const gr = c.createLinearGradient(Q[0][0], Q[0][1], Q[Math.min(2, Q.length - 1)][0], Q[Math.min(2, Q.length - 1)][1]); gr.addColorStop(0, sh(1.12)); gr.addColorStop(1, sh(0.8));
    c.fillStyle = gr; c.beginPath(); Q.forEach((q, n) => (n ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath(); c.fill();
    c.strokeStyle = line; c.lineWidth = Math.max(1, R * 0.016); c.stroke();
    if (lit > 0.55 && R > 18) { c.strokeStyle = `rgba(255,246,220,${(lit - 0.55) * 0.9})`; c.lineWidth = Math.max(0.8, R * 0.008); c.beginPath(); c.moveTo(Q[0][0], Q[0][1]); c.lineTo(Q[1][0], Q[1][1]); c.stroke(); }   // sun catching an edge
    if (f.det && Q.length === 4 && R > 12) dress(c, f.det, Q, R, lit, t);
    if (f.lens && facing > 0.15) { // glass at the bottom of the barrel: rings, and a glint as it swings past the sun
      let cx = 0, cy = 0; for (const q of Q) { cx += q[0]; cy += q[1]; } cx /= Q.length; cy /= Q.length;
      c.strokeStyle = `rgba(120,160,220,${0.5 * facing})`; c.lineWidth = Math.max(1, R * 0.012);
      for (const r of [0.2, 0.13]) { c.beginPath(); c.ellipse(cx, cy, R * r, R * r * facing, 0, 0, 7); c.stroke(); }
      const gl = Math.pow(lit, 3) * facing; c.fillStyle = `rgba(210,230,255,${0.2 + 0.8 * gl})`; c.beginPath(); c.arc(cx - R * 0.05, cy - R * 0.05, R * (0.03 + 0.06 * gl), 0, 7); c.fill();
      if (gl > 0.5) { c.strokeStyle = `rgba(255,255,255,${gl})`; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx - R * 0.4 * gl, cy - R * 0.05); c.lineTo(cx + R * 0.3 * gl, cy - R * 0.05); c.moveTo(cx - R * 0.05, cy - R * 0.4 * gl); c.lineTo(cx - R * 0.05, cy + R * 0.3 * gl); c.stroke(); }
    }
  }
  c.restore();
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));

const AX_W = norm([0.55, 0.75, 0.36]);
// the wreck we are sent to fetch: `spin` is its tumble angle (radians), R its on-screen radius in px
export function drawWreck3D(c, x, y, R, spin, line = '#0b0706') {
  drawMesh(c, WRECK, x, y, R, spin * 1.7, spin * 0.35, AX_W, line, spin * 6);
  // a few flecks of its own debris, drifting round it at different depths
  for (let i = 0; i < 7; i++) {
    const a = spin * (0.5 + i * 0.13) + i * 2.4, rr = R * (1.5 + (i % 3) * 0.35), z = Math.sin(a * 0.7 + i);
    c.fillStyle = `rgba(${i % 2 ? '220,200,150' : '170,180,190'},${0.35 + 0.35 * z})`;
    c.fillRect(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.55, Math.max(1.5, R * 0.03 * (1.2 + z)), Math.max(1.5, R * 0.02 * (1.2 + z)));
  }
}
// loose debris: `seed` picks one of a few shapes and its own tumble axis
export function drawJunk3D(c, x, y, R, spin, seed = 0, line = '#0b0706') {
  const s = seed | 0;
  drawMesh(c, JUNK[s % JUNK.length], x, y, R, spin * 2.3 + s, spin * 0.6, norm([0.3 + (s % 3) * 0.3, 0.8, 0.2 + (s % 2) * 0.5]), line, spin * 3);
}
