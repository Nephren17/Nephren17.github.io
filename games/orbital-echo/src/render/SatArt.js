// One design language for every spacecraft in the game: a faceted bus, segmented solar wings on
// truss booms, a tilted equipment ring with orbiting nodes, a dish, whip antennas, nav lights.
// Variants only change proportions and colour, so friend, intruder and rival read as one family.
//
// drawSat(c, x, y, s, o)   s = body half-size in px
//   o = { t, line, accent, panel, body, variant: 'intruder' | 'rival', roll, flash, hp (0..1) }

const TAU = Math.PI * 2;

function ringHalf(c, s, rx, ry, tilt, t, front, o) {
  c.save(); c.rotate(tilt);
  c.strokeStyle = o.line; c.lineWidth = Math.max(1.2, s * 0.07);
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); c.stroke();
  for (let i = 0; i < 6; i++) {
    const a = t * 0.7 + i * TAU / 6, isFront = Math.sin(a) > 0;
    if (isFront !== front) continue;
    const px = Math.cos(a) * rx, py = Math.sin(a) * ry, r = s * (0.13 + 0.05 * Math.sin(a));
    c.fillStyle = o.body; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill(); c.stroke();
    c.fillStyle = o.accent; c.beginPath(); c.arc(px, py, r * 0.4, 0, 7); c.fill();
  }
  c.restore();
}

function wing(c, s, sd, o) {
  const lw = Math.max(1, s * 0.045), sweep = o.variant === 'intruder' ? 0.32 : 0, n = o.variant === 'rival' ? 5 : 4;
  c.save(); c.scale(sd, 1); c.transform(1, sweep, 0, 1, 0, 0);
  c.strokeStyle = o.line; c.lineWidth = lw * 1.4;
  c.beginPath(); c.moveTo(s * 0.8, 0); c.lineTo(s * (1.5 + n * 0.86), 0); c.stroke();            // truss boom
  c.lineWidth = lw * 0.8; c.beginPath();
  for (let i = 0; i < n * 2; i++) { const x = s * (1.1 + i * 0.43); c.moveTo(x, -s * 0.1); c.lineTo(x + s * 0.2, s * 0.1); }
  c.stroke();
  for (let i = 0; i < n; i++) {
    const x = s * (1.45 + i * 0.86), w = s * 0.78, h = s * (o.variant === 'intruder' ? 1.0 - i * 0.12 : 1.25);
    const dead = o.hp !== undefined && ((i * 7 + (sd > 0 ? 3 : 0)) % 10) / 10 > o.hp + 0.25;
    c.fillStyle = dead ? '#0a0c0e' : o.panel; c.lineWidth = lw;
    c.beginPath(); c.rect(x, -h, w, h * 2); c.fill(); c.stroke();
    if (dead) continue;
    c.globalAlpha = 0.55; c.lineWidth = lw * 0.6; c.beginPath();
    c.moveTo(x + w / 2, -h); c.lineTo(x + w / 2, h);
    for (let k = 1; k < 4; k++) { c.moveTo(x, -h + k * h / 2); c.lineTo(x + w, -h + k * h / 2); }
    c.stroke(); c.globalAlpha = 1;
  }
  const tip = s * (1.5 + n * 0.86);                                                           // nav light
  c.fillStyle = Math.sin(o.t * 5 + (sd > 0 ? 0 : 1.6)) > 0.2 ? (sd > 0 ? '#7dffb0' : '#ff5533') : '#1a1a1a';
  c.beginPath(); c.arc(tip + s * 0.1, 0, Math.max(1.5, s * 0.09), 0, 7); c.fill();
  c.restore();
}

export function drawSat(c, x, y, s, o) {
  const lw = Math.max(1.3, s * 0.06), t = o.t || 0;
  c.save(); c.translate(x, y); c.rotate(o.roll || 0); c.lineJoin = 'round'; c.lineCap = 'round';
  const rx = s * 1.7, ry = s * 0.55, tilt = -0.32;
  ringHalf(c, s, rx, ry, tilt, t, false, o);                                                   // ring, far side
  wing(c, s, -1, o); wing(c, s, 1, o);
  // whip antennas
  c.strokeStyle = o.line; c.lineWidth = lw * 0.7; c.beginPath();
  c.moveTo(-s * 0.4, s * 0.8); c.lineTo(-s * 0.75, s * 2.0); c.moveTo(s * 0.3, s * 0.85); c.lineTo(s * 0.45, s * 1.8); c.stroke();
  // dish on a strut
  c.save(); c.translate(s * 0.75, -s * 1.5); c.rotate(-0.5);
  c.lineWidth = lw; c.beginPath(); c.moveTo(-s * 0.1, s * 0.2); c.lineTo(-s * 0.55, s * 0.95); c.stroke();
  c.fillStyle = o.body; c.beginPath(); c.ellipse(0, 0, s * 0.62, s * 0.24, 0, 0, 7); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -s * 0.42); c.stroke();
  c.fillStyle = o.accent; c.beginPath(); c.arc(0, -s * 0.42, Math.max(1.2, s * 0.07), 0, 7); c.fill();
  c.restore();
  // intruder: two forward launch rails
  if (o.variant === 'intruder') {
    c.fillStyle = o.body; c.lineWidth = lw;
    for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * s * 0.55, s * 0.5); c.lineTo(sd * s * 0.95, s * 1.75); c.lineTo(sd * s * 0.7, s * 1.75); c.lineTo(sd * s * 0.3, s * 0.7); c.closePath(); c.fill(); c.stroke(); }
  }
  // faceted bus
  c.fillStyle = o.flash ? '#ffffff' : o.body; c.strokeStyle = o.line; c.lineWidth = lw * 1.3;
  c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; c.lineTo(Math.cos(a) * s, Math.sin(a) * s); } c.closePath(); c.fill(); c.stroke();
  c.lineWidth = lw * 0.7; c.globalAlpha = 0.6; c.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; c.moveTo(Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62); c.lineTo(Math.cos(a) * s, Math.sin(a) * s); }
  c.stroke(); c.globalAlpha = 1;
  // sensor aperture: collar, shutter blades, glowing iris
  c.fillStyle = '#050505'; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, s * 0.62, 0, 7); c.fill(); c.stroke();
  c.lineWidth = lw * 0.6; c.globalAlpha = 0.7; c.beginPath();
  for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + t * 0.25; c.moveTo(Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62); c.lineTo(Math.cos(a + 1.1) * s * 0.3, Math.sin(a + 1.1) * s * 0.3); }
  c.stroke(); c.globalAlpha = 1;
  const pu = 0.24 + 0.05 * Math.sin(t * 3);
  c.fillStyle = o.accent; c.shadowColor = o.accent; c.shadowBlur = s * 0.5; c.beginPath(); c.arc(0, 0, s * pu, 0, 7); c.fill(); c.shadowBlur = 0;
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-s * 0.06, -s * 0.06, s * 0.07, 0, 7); c.fill();
  ringHalf(c, s, rx, ry, tilt, t, true, o);                                                    // ring, near side
  // rival: the halo she wears in her portrait
  if (o.variant === 'rival') {
    c.strokeStyle = o.accent; c.lineWidth = lw; c.globalAlpha = 0.85;
    c.beginPath(); c.ellipse(0, -s * 2.25 + Math.sin(t * 1.1) * s * 0.04, s * 1.0, s * 0.22, -0.05, 0, 7); c.stroke(); c.globalAlpha = 1;
  }
  c.restore();
}

// ---------------- remote manipulator arm ----------------
// A two-boom space arm drawn in screen space with two-link inverse kinematics: shoulder at (sx, sy),
// end effector driven toward (tx, ty). White thermal blankets with band clamps, a cable run, drum
// joints, an elbow camera, and a latching end effector whose three snare wires close with `o.close`.
// Returns the effector tip { x, y, ang }.
export function drawArm(c, sx, sy, tx, ty, o = {}) {
  const s = o.scale || 1, L1 = 640 * s, L2 = 600 * s, wd = 30 * s, line = o.line || '#1a1410', close = o.close || 0;
  let dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1;
  const reach = Math.max(Math.abs(L1 - L2) + 2, Math.min(L1 + L2 - 2, d));
  const a = Math.atan2(dy, dx), A = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + reach * reach - L2 * L2) / (2 * L1 * reach))));
  const e1 = [sx + Math.cos(a - A) * L1, sy + Math.sin(a - A) * L1], e2 = [sx + Math.cos(a + A) * L1, sy + Math.sin(a + A) * L1];
  const el = e1[1] < e2[1] ? e1 : e2;                                  // elbow up
  const tip = [sx + dx / d * reach, sy + dy / d * reach], fa = Math.atan2(tip[1] - el[1], tip[0] - el[0]);
  const wrist = [tip[0] - Math.cos(fa) * 70 * s, tip[1] - Math.sin(fa) * 70 * s];
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  const boom = (p, q, w) => {
    const ux = q[0] - p[0], uy = q[1] - p[1], l = Math.hypot(ux, uy) || 1, nx = -uy / l * w / 2, ny = ux / l * w / 2;
    c.fillStyle = '#e8e0d0'; c.strokeStyle = line; c.lineWidth = Math.max(1.2, 2.2 * s);
    c.beginPath(); c.moveTo(p[0] + nx, p[1] + ny); c.lineTo(q[0] + nx, q[1] + ny); c.lineTo(q[0] - nx, q[1] - ny); c.lineTo(p[0] - nx, p[1] - ny); c.closePath(); c.fill();
    c.fillStyle = '#b8ae9c'; c.beginPath(); c.moveTo(p[0] + nx, p[1] + ny); c.lineTo(q[0] + nx, q[1] + ny); c.lineTo(q[0] + nx * 0.25, q[1] + ny * 0.25); c.lineTo(p[0] + nx * 0.25, p[1] + ny * 0.25); c.closePath(); c.fill();   // shaded side
    c.beginPath(); c.moveTo(p[0] + nx, p[1] + ny); c.lineTo(q[0] + nx, q[1] + ny); c.lineTo(q[0] - nx, q[1] - ny); c.lineTo(p[0] - nx, p[1] - ny); c.closePath(); c.stroke();
    c.lineWidth = Math.max(1, 1.4 * s); c.beginPath();
    for (let k = 70 * s; k < l - 30 * s; k += 86 * s) { const bx = p[0] + ux / l * k, by = p[1] + uy / l * k; c.moveTo(bx + nx, by + ny); c.lineTo(bx - nx, by - ny); c.moveTo(bx + ux / l * 7 * s + nx, by + uy / l * 7 * s + ny); c.lineTo(bx + ux / l * 7 * s - nx, by + uy / l * 7 * s - ny); }
    c.stroke();
    c.strokeStyle = '#5a4a3a'; c.lineWidth = Math.max(1, 2.4 * s); c.beginPath(); c.moveTo(p[0] - nx * 0.55, p[1] - ny * 0.55); c.lineTo(q[0] - nx * 0.55, q[1] - ny * 0.55); c.stroke();   // cable run
  };
  const joint = (p, r) => {
    c.fillStyle = '#3a3f42'; c.strokeStyle = line; c.lineWidth = Math.max(1.2, 2.2 * s); c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#7a8085'; c.beginPath(); c.arc(p[0], p[1], r * 0.58, 0, 7); c.fill(); c.stroke();
    c.fillStyle = line; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(p[0] + Math.cos(k * 1.047) * r * 0.8, p[1] + Math.sin(k * 1.047) * r * 0.8, Math.max(0.8, 1.6 * s), 0, 7); c.fill(); }
  };
  boom([sx, sy], el, wd * 1.15); boom(el, wrist, wd);
  joint([sx, sy], wd * 1.0); joint(el, wd * 0.9);
  // elbow camera
  const ea = Math.atan2(el[1] - sy, el[0] - sx);
  c.save(); c.translate(el[0], el[1]); c.rotate(ea - 1.2); c.fillStyle = '#d8d0c0'; c.strokeStyle = line; c.lineWidth = Math.max(1, 1.8 * s);
  c.fillRect(wd * 0.7, -wd * 0.3, wd * 1.0, wd * 0.6); c.strokeRect(wd * 0.7, -wd * 0.3, wd * 1.0, wd * 0.6);
  c.fillStyle = '#101418'; c.beginPath(); c.arc(wd * 1.7, 0, wd * 0.22, 0, 7); c.fill(); c.stroke(); c.restore();
  // wrist cluster + latching end effector
  joint(wrist, wd * 0.62);
  c.save(); c.translate(wrist[0], wrist[1]); c.rotate(fa);
  c.fillStyle = '#d8d0c0'; c.strokeStyle = line; c.lineWidth = Math.max(1.2, 2.2 * s);
  c.beginPath(); c.rect(wd * 0.4, -wd * 0.62, 56 * s, wd * 1.24); c.fill(); c.stroke();
  c.fillStyle = '#c9573a'; c.fillRect(wd * 0.4 + 8 * s, -wd * 0.62, 7 * s, wd * 1.24);
  const fx = wd * 0.4 + 56 * s, ry = wd * 0.62, rx = ry * 0.36;
  c.fillStyle = '#14100c'; c.beginPath(); c.ellipse(fx, 0, rx, ry, 0, 0, 7); c.fill(); c.stroke();
  c.strokeStyle = '#e9dcc0'; c.lineWidth = Math.max(1, 1.6 * s); c.beginPath();
  for (let k = 0; k < 3; k++) { const a0 = k * 2.094 + 0.4, a1 = a0 + 0.5 + close * 2.3; c.moveTo(fx + Math.cos(a0) * rx, Math.sin(a0) * ry); c.lineTo(fx + Math.cos(a1) * rx * (1 - close * 0.6), Math.sin(a1) * ry * (1 - close * 0.6)); }
  c.stroke(); c.restore();
  c.restore();
  return { x: tip[0], y: tip[1], ang: fa };
}
