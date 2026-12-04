// The station's remote manipulator, modelled in 3-D and seen through the forward camera.
//
// Geometry lives in the ship's body frame in METRES (camera at the origin looking down +Z, +X to
// starboard, +Y up) and is laid out like a real station arm: a pedestal, a three-joint shoulder
// cluster (roll / yaw / pitch), an upper boom, an offset elbow pitch joint so the booms fold past
// each other, a lower boom, a three-joint wrist cluster (pitch / yaw / roll) and a latching end
// effector with a snare. Seven joints in all. The pose is solved by inverse kinematics for the
// point the effector has to reach, every part is a shaded cylinder projected in perspective, and
// parts are painted far-to-near.
const BASE = [2.9, -2.5, 1.2];            // where the pedestal is bolted to the hull, m
const L1 = 7.4, L2 = 7.1, LEE = 1.5;      // boom lengths and wrist-to-tip length, m
const R_BOOM = 0.17, R_JOINT = 0.31;
export const ARM_STOW = [3.0, -2.2, 5.2]; // effector rest point (arm folded along the hull)
export const ARM_SHOULDER = [BASE[0], BASE[1] + 0.95, BASE[2] + 0.25];
export const ARM_REACH = L1 + L2 + LEE - 0.4;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// Inverse kinematics: joint positions for the effector tip to be at `tip` (body frame, m).
export function solveArm(tip) {
  const S = add(BASE, [0, 0.95, 0.25]);                         // shoulder pitch axis, above the pedestal
  let v = sub(tip, S), d = len(v);
  if (d > ARM_REACH) { v = mul(v, ARM_REACH / d); tip = add(S, v); d = ARM_REACH; }
  const ap = norm(v);                                           // approach direction of the effector
  const W = sub(tip, mul(ap, LEE));                             // wrist
  const sw = sub(W, S), dw = Math.max(1.2, Math.min(L1 + L2 - 0.05, len(sw))), a = norm(sw);
  const hint = [0.55, 0.85, 0];                                 // which way the elbow bows out: up and to starboard, inside the view
  const n = norm(sub(hint, mul(a, dot(hint, a))));
  const ca = (L1 * L1 + dw * dw - L2 * L2) / (2 * L1 * dw), sa = Math.sqrt(Math.max(0, 1 - ca * ca));
  const E = add(S, add(mul(a, L1 * ca), mul(n, L1 * sa)));      // elbow
  const px = norm(cross(a, n));                                 // pitch axis: normal of the arm's plane
  return { S, E, W, tip, ap, px, n };
}

// ---- drawing ----
function proj(p, F, cx, cy) { return { x: cx + F * p[0] / p[2], y: cy - F * p[1] / p[2], z: p[2] }; }

// one shaded cylinder from a to b (camera space, m); queued, not drawn
function cyl(list, a, b, r, col, opt = {}) {
  const NEAR = 0.45;
  if (a[2] < NEAR && b[2] < NEAR) return;
  if (a[2] < NEAR) a = lerp(b, a, (b[2] - NEAR) / (b[2] - a[2]));
  if (b[2] < NEAR) b = lerp(a, b, (a[2] - NEAR) / (a[2] - b[2]));
  list.push({ a, b, r, col, opt, z: (a[2] + b[2]) / 2 });
}

function paint(c, q, F, cx, cy) {
  const A = proj(q.a, F, cx, cy), B = proj(q.b, F, cx, cy), ra = F * q.r / A.z, rb = F * q.r / B.z;
  let ux = B.x - A.x, uy = B.y - A.y; const l = Math.hypot(ux, uy);
  const lw = Math.max(1, Math.min(2.4, ra * 0.12));
  if (l < 0.5) { // seen end-on: just the disc
    c.fillStyle = q.col[0]; c.strokeStyle = '#17110c'; c.lineWidth = lw; c.beginPath(); c.arc(A.x, A.y, Math.max(ra, rb), 0, 7); c.fill(); c.stroke(); return;
  }
  ux /= l; uy /= l; const nx = -uy, ny = ux;
  // round shading across the width: lit from the upper left
  const gx = (A.x + B.x) / 2, gy = (A.y + B.y) / 2, gr = Math.max(ra, rb);
  const g = c.createLinearGradient(gx - nx * gr, gy - ny * gr, gx + nx * gr, gy + ny * gr), up = ny > 0 ? 0 : 1;
  const [hi, mid, lo] = q.col;
  g.addColorStop(up ? 0 : 1, lo); g.addColorStop(0.5, mid); g.addColorStop(up ? 0.78 : 0.22, hi); g.addColorStop(up ? 1 : 0, mid);
  c.fillStyle = g; c.strokeStyle = '#17110c'; c.lineWidth = lw; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(A.x + nx * ra, A.y + ny * ra); c.lineTo(B.x + nx * rb, B.y + ny * rb); c.lineTo(B.x - nx * rb, B.y - ny * rb); c.lineTo(A.x - nx * ra, A.y - ny * ra); c.closePath(); c.fill(); c.stroke();
  // the end facing us shows its cap
  const near = A.z < B.z ? A : B, rn = A.z < B.z ? ra : rb, fore = Math.abs(q.a[2] - q.b[2]) / (len(sub(q.a, q.b)) || 1);
  if (fore > 0.08 || q.opt.cap) {
    c.fillStyle = q.opt.capCol || mid; c.beginPath(); c.ellipse(near.x, near.y, rn, Math.max(rn * fore, rn * 0.12), Math.atan2(ny, nx), 0, 7); c.fill(); c.stroke();
  }
  // band clamps / handrail rings along a boom
  if (q.opt.bands) {
    c.strokeStyle = 'rgba(23,17,12,0.75)'; c.lineWidth = Math.max(1, lw * 0.8); c.beginPath();
    for (let k = 1; k < q.opt.bands; k++) { const t = k / q.opt.bands, x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t, rr = ra + (rb - ra) * t; c.moveTo(x + nx * rr, y + ny * rr); c.lineTo(x - nx * rr, y - ny * rr); }
    c.stroke();
    c.strokeStyle = 'rgba(90,70,50,0.9)'; c.lineWidth = Math.max(1, ra * 0.16); c.beginPath(); c.moveTo(A.x - nx * ra * 0.55, A.y - ny * ra * 0.55); c.lineTo(B.x - nx * rb * 0.55, B.y - ny * rb * 0.55); c.stroke();   // cable run
  }
}

const WHITE = ['#fbf6ea', '#e2dac8', '#9c927f'], FOIL = ['#f2c56a', '#c8922e', '#7a5416'], DARK = ['#6f767c', '#3c4246', '#1a1d20'], RED = ['#e0694a', '#b8452c', '#6a2415'];

// Draw the arm with its effector tip at `tip` (body frame, m). o = { F, cx, cy, close (0..1 snare) }.
// Returns the projected tip { x, y, z }.
export function drawArm3D(c, tip, o) {
  const { F, cx, cy } = o, J = solveArm(tip), list = [];
  const { S, E, W, ap, px, n } = J, off = mul(px, 0.42);
  // pedestal and shoulder cluster: roll (along the pedestal), yaw (vertical drum), pitch (plane normal)
  cyl(list, BASE, add(BASE, [0, 0.55, 0.15]), 0.4, DARK, { cap: true });
  cyl(list, add(BASE, [0, 0.5, 0.14]), add(BASE, [0, 0.95, 0.25]), R_JOINT, FOIL);                       // shoulder roll
  cyl(list, add(S, [0, -0.28, 0]), add(S, [0, 0.42, 0]), R_JOINT * 0.95, WHITE, { cap: true });           // shoulder yaw
  cyl(list, sub(S, mul(px, 0.62)), add(S, mul(px, 0.62)), R_JOINT, FOIL, { cap: true });                  // shoulder pitch
  // upper boom, carried on one side of the pitch joints
  cyl(list, add(S, off), add(E, off), R_BOOM, WHITE, { bands: 7 });
  // elbow pitch joint spans both booms
  cyl(list, sub(E, mul(px, 0.7)), add(E, mul(px, 0.7)), R_JOINT, FOIL, { cap: true });
  // lower boom on the other side
  cyl(list, sub(E, off), sub(W, off), R_BOOM, WHITE, { bands: 7 });
  // elbow camera and light on a short bracket
  const cam = add(add(E, mul(n, 0.45)), off);
  cyl(list, add(E, off), cam, 0.07, DARK); cyl(list, cam, add(cam, mul(norm(sub(W, E)), 0.42)), 0.14, WHITE, { cap: true, capCol: '#101418' });
  // wrist cluster: pitch (plane normal), yaw (in-plane, across), roll (along the approach)
  cyl(list, sub(W, mul(px, 0.62)), add(W, mul(px, 0.5)), R_JOINT * 0.92, FOIL, { cap: true });
  const yawAx = norm(cross(ap, px));
  cyl(list, sub(add(W, mul(ap, 0.3)), mul(yawAx, 0.36)), add(add(W, mul(ap, 0.3)), mul(yawAx, 0.36)), R_JOINT * 0.85, WHITE, { cap: true });
  cyl(list, add(W, mul(ap, 0.3)), add(W, mul(ap, 0.78)), R_JOINT * 0.8, FOIL);                            // wrist roll
  // latching end effector: a white can with a red band and an open mouth
  const m0 = add(W, mul(ap, 0.78)), m1 = add(W, mul(ap, LEE));
  cyl(list, m0, add(m0, mul(ap, 0.16)), 0.27, RED);
  cyl(list, add(m0, mul(ap, 0.16)), m1, 0.27, WHITE, { cap: true, capCol: '#14100c' });
  list.sort((a, b) => b.z - a.z);
  c.save(); c.lineCap = 'round';
  for (const q of list) paint(c, q, F, cx, cy);
  // snare wires across the mouth, if it faces us enough to see
  const T = proj(J.tip, F, cx, cy), rm = F * 0.27 / J.tip[2], close = o.close || 0;
  if (J.tip[2] > 0.5 && rm > 5) {
    c.strokeStyle = '#e9dcc0'; c.lineWidth = Math.max(1, rm * 0.07); c.beginPath();
    for (let k = 0; k < 3; k++) { const a0 = k * 2.094 + 0.4, a1 = a0 + 0.5 + close * 2.3, s = 1 - close * 0.6; c.moveTo(T.x + Math.cos(a0) * rm * 0.8, T.y + Math.sin(a0) * rm * 0.8); c.lineTo(T.x + Math.cos(a1) * rm * 0.8 * s, T.y + Math.sin(a1) * rm * 0.8 * s); }
    c.stroke();
  }
  c.restore();
  return T;
}
