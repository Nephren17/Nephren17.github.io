// Diegetic first-person cockpit: bezel, main optical feed, hull cameras, docking camera,
// avatar monitor, dual-trace oscilloscope, comms terminal, IN-18 Nixie array, lamp panel.
import { W, H, RECT, FONT, PHASE, F_MAIN, F_CAM } from '../config.js';
import { quat } from '../physics/RigidBody6DOF.js';
import { drawAvatar } from './AvatarRenderer.js';

const DEG = 180 / Math.PI;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pad = (n, l) => String(Math.max(0, Math.round(n))).padStart(l, '0').slice(-l);
const clipTo = (c, r) => { c.save(); c.beginPath(); c.rect(r.x, r.y, r.w, r.h); c.clip(); };
const QL = quat.mul(quat.fromAxisAngle([0, 1, 0], -1.2), quat.fromAxisAngle([1, 0, 0], 0.42));
const QR = quat.mul(quat.fromAxisAngle([0, 1, 0], 1.25), quat.fromAxisAngle([1, 0, 0], 0.36));

let bezel = null;
function buildBezel() {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#26433f'); g.addColorStop(1, '#13231f');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 5200; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 220},240,225,${Math.random() * 0.03})`; c.fillRect(Math.random() * W, Math.random() * H, Math.random() * 70, 1); }
  const labels = { main: 'ГЛАВНЫЙ ЭКРАН · ОПТИКО-ТАКТИЧЕСКИЙ КАНАЛ · MAIN OPTICAL FEED', camL: 'КАМ-1 · ЛЕВЫЙ БОРТ', avatar: 'БЦВМ · ИИ «ЗАРЯ»', camR: 'КАМ-2 · ПРАВЫЙ БОРТ', scope: 'ОСЦИЛЛОГРАФ С1-99 · 2 КАНАЛА', comms: 'СВЯЗЬ · UPLINK / LOG' };
  const plate = (x, y, w, h) => { c.fillStyle = '#0c1715'; c.strokeStyle = '#3d6661'; c.lineWidth = 2; c.beginPath(); c.roundRect(x, y, w, h, 16); c.fill(); c.stroke(); };
  for (const k in RECT) {
    const r = RECT[k];
    plate(r.x - 14, r.y - 14, r.w + 28, r.h + 28);
    c.fillStyle = '#000'; c.fillRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6);
    c.fillStyle = '#9fc9c2'; c.font = `600 13px ${FONT.gost}`; c.textBaseline = 'bottom'; c.fillText(labels[k], r.x - 8, r.y - 17);
    c.fillStyle = '#6a8f89';
    for (const [dx, dy] of [[-8, -8], [r.w + 8, -8], [-8, r.h + 8], [r.w + 8, r.h + 8]]) { c.beginPath(); c.arc(r.x + dx, r.y + dy, 3, 0, 7); c.fill(); }
  }
  plate(608, 778, 704, 286); plate(1326, 778, 578, 286);
  c.fillStyle = '#9fc9c2'; c.fillText('ИНДИКАТОРЫ ИН-18 · NIXIE ARRAY', 624, 775); c.fillText('ПУЛЬТ · CONTROL PANEL', 1342, 775);
  return cv;
}

// ---------- shared space rendering ----------
function drawSky(c, r, qcam, F, g) {
  const th = g.th, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  c.fillStyle = th.sky; c.fillRect(r.x, r.y, r.w, r.h);
  c.fillStyle = th.star;
  for (const s of g.stars) {
    const b = quat.rotInv(qcam, s.d); if (b[2] < 0.1) continue;
    const x = cx + F * b[0] / b[2], y = cy - F * b[1] / b[2];
    if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) continue;
    c.globalAlpha = s.m; c.fillRect(x, y, s.m > 0.8 ? 2.5 : 1.6, s.m > 0.8 ? 2.5 : 1.6);
  }
  c.globalAlpha = 1;
  // Earth limb: directions d with d·nadir_b > cos(ρ). Approximated on screen by a huge circle.
  const rho = Math.asin(6371 / (6371 + Math.max(60, g.body.alt))), cr = Math.cos(rho);
  const nb = quat.rotInv(qcam, [0, -1, 0]);
  const m = Math.hypot(nb[0], nb[1]);
  if (m < 0.05) { if (nb[2] > cr) { c.fillStyle = th.earthB; c.fillRect(r.x, r.y, r.w, r.h); } return; }
  const d = (cr * F * 1.12 - F * nb[2]) / m;
  if (d > Math.hypot(r.w, r.h)) return;
  const ux = nb[0] / m, uy = nb[1] / m, R = 5200;
  const ex = cx + ux * (d + R), ey = cy - uy * (d + R);
  const gr = c.createRadialGradient(ex, ey, R - 420, ex, ey, R);
  gr.addColorStop(0, th.earthB); gr.addColorStop(0.85, th.earthA); gr.addColorStop(1, th.limb);
  c.fillStyle = gr; c.beginPath(); c.arc(ex, ey, R, 0, 7); c.fill();
  c.strokeStyle = th.limb; c.lineWidth = 3; c.beginPath(); c.arc(ex, ey, R + 1, 0, 7); c.stroke();
  c.globalAlpha = 0.25; c.lineWidth = 9; c.beginPath(); c.arc(ex, ey, R + 8, 0, 7); c.stroke();
  // frozen cloud / ice-sheet bands
  // They slide from the horizon toward us as the ship flies forward.
  const sc = g.dist * 0.22, s0 = Math.floor(sc), fr = sc - s0, ba = g.theme === 'cold' ? 0.4 : 0.2;
  c.strokeStyle = '#ffffff';
  for (let k = 0; k < 7; k++) {
    const u = (k + fr) / 7, id = (((k - s0) % 7) + 7) % 7;
    c.globalAlpha = ba * Math.sin(u * Math.PI); c.lineWidth = 1.2 + u * 3.5;
    c.setLineDash([110 + id * 41, 55 + id * 27]); c.lineDashOffset = id * 91;
    c.beginPath(); c.arc(ex, ey, R - 10 - u * u * 360, 0, 7); c.stroke();
  }
  c.setLineDash([]); c.globalAlpha = 1;
}

// Micro-debris streaming past: streak length and flow rate follow the forward speed.
function drawDust(c, r, qcam, F, g) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, len = 1.2 + g.spd * 4.2;
  c.strokeStyle = g.th.star; c.lineCap = 'round';
  for (const d of g.dust) {
    const a = quat.rotInv(qcam, [d.x, d.y, d.z]), b = quat.rotInv(qcam, [d.x, d.y, d.z + len]);
    if (a[2] < 0.7 || b[2] < 0.7) continue;
    const x1 = cx + F * a[0] / a[2], y1 = cy - F * a[1] / a[2];
    if (x1 < r.x - 80 || x1 > r.x + r.w + 80 || y1 < r.y - 80 || y1 > r.y + r.h + 80) continue;
    const near = clamp(1 - a[2] / 110, 0, 1);
    c.globalAlpha = 0.15 + near * 0.6; c.lineWidth = 1 + near * 2.2;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(cx + F * b[0] / b[2], cy - F * b[1] / b[2]); c.stroke();
  }
  c.globalAlpha = 1; c.lineCap = 'butt';
}

// "Tunnel in the sky": gates fixed to the patrol track, streaming past with our speed. The big
// octagon is the corridor wall, the small one the track centre — so you can see where the ship
// actually is, and how far a dodge has carried it.
function drawGates(c, g) {
  if (g.mode !== 'play' && g.mode !== 'dead') return;
  const sp = 30, sc = (g.dist * 44) % sp, ox = -g.off[0], oy = -g.off[1];
  c.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const z = sp * (i + 1) - sc, fade = clamp((165 - z) / 50, 0, 1) * clamp((z - 4) / 16, 0, 1);
    if (fade <= 0) continue;
    for (const [rad, al, col] of [[g.CORRIDOR, 0.22, g.th.dim], [5, 0.45, g.th.fg]]) {
      c.beginPath(); let ok = true;
      for (let k = 0; k <= 8 && ok; k++) {
        const a = k * Math.PI / 4 + Math.PI / 8, pr = g.proj([ox + Math.cos(a) * rad, oy + Math.sin(a) * rad, z]);
        if (!pr.vis) ok = false; else k ? c.lineTo(pr.x, pr.y) : c.moveTo(pr.x, pr.y);
      }
      if (ok) { c.globalAlpha = al * fade; c.strokeStyle = col; c.stroke(); }
    }
  }
  c.globalAlpha = 1;
}

// Threat-plane scope (the missile-approach display of a modern fighter, flattened): the ship is the
// centre, the plane is the one facing the screen, and each inbound round is plotted at the spot
// where it WILL pass — its miss distance right/left/up/down of us. Inside the red ring = it hits.
function drawThreatScope(c, g) {
  const r = RECT.main, th = g.th, cx = r.x + r.w / 2, cy = r.y + r.h - 92, Rr = 66, sc = Rr / 26;
  const blink = Math.sin(g.time * 16) > 0, cf = g.world.closing();
  c.save();
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.beginPath(); c.arc(cx, cy, Rr + 6, 0, 7); c.fill();
  c.strokeStyle = th.dim; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, Rr, 0, 7);
  c.moveTo(cx - Rr, cy); c.lineTo(cx - Rr + 8, cy); c.moveTo(cx + Rr - 8, cy); c.lineTo(cx + Rr, cy); c.moveTo(cx, cy - Rr); c.lineTo(cx, cy - Rr + 8); c.moveTo(cx, cy + Rr - 8); c.lineTo(cx, cy + Rr); c.stroke();
  c.globalAlpha = 0.5; c.beginPath(); c.arc(cx, cy, Rr * 0.5, 0, 7); c.stroke(); c.globalAlpha = 1;
  c.beginPath(); c.arc(cx, cy, Rr, 0, 7); c.clip();
  // patrol corridor wall and track centre, as seen from the ship
  const ob = quat.rotInv(g.body.q, [-g.off[0], -g.off[1], -g.off[2]]), tx = cx + ob[0] * sc, ty = cy - ob[1] * sc;
  c.strokeStyle = th.fg; c.globalAlpha = g.corridor > 0.8 && blink ? 1 : 0.45; c.setLineDash([6, 5]); c.beginPath(); c.arc(tx, ty, g.CORRIDOR * sc, 0, 7); c.stroke(); c.setLineDash([]);
  c.globalAlpha = 0.9; c.beginPath(); c.moveTo(tx - 6, ty); c.lineTo(tx + 6, ty); c.moveTo(tx, ty - 6); c.lineTo(tx, ty + 6); c.stroke(); c.globalAlpha = 1;
  // inbound rounds
  let worst = null;
  for (const e of g.world.ents) {
    if (!e.d) continue;
    const along = -(e.p[0] * e.d[0] + e.p[1] * e.d[1] + e.p[2] * e.d[2]);
    if (along <= 0) continue;
    const tgo = along / (e.speed * cf);
    if (tgo > 9) continue;
    const m = quat.rotInv(g.body.q, [e.p[0] + e.d[0] * along, e.p[1] + e.d[1] * along, e.p[2] + e.d[2] * along]);
    const miss = Math.hypot(m[0], m[1], m[2]), dl = Math.hypot(m[0], m[1]) || 1, cl = Math.min(1, (Rr - 6) / (dl * sc));
    const x = cx + m[0] * sc * cl, y = cy - m[1] * sc * cl, hit = miss < (e.kind === 'flak' ? e.fuse : 4.2);
    const s = 5 + clamp(5 - tgo, 0, 5) * 1.3;
    c.strokeStyle = c.fillStyle = hit ? (blink ? '#ffffff' : th.hot) : th.fg; c.lineWidth = 2;
    if (hit) { c.globalAlpha = 0.6; c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.globalAlpha = 1; }
    c.beginPath();
    if (e.kind === 'flak') { c.moveTo(x - s, y - s); c.lineTo(x + s, y + s); c.moveTo(x + s, y - s); c.lineTo(x - s, y + s); c.stroke(); }
    else { c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); hit ? c.fill() : c.stroke(); }
    c.font = `11px ${FONT.mono}`; c.fillText(tgo.toFixed(1), x + s + 3, y + 4);
    if (hit && (!worst || tgo < worst.tgo)) worst = { tgo, m };
  }
  // own ship: hit ring, translation velocity vector
  c.strokeStyle = worst ? th.hot : th.fg; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, 4.2 * sc, 0, 7); c.stroke();
  c.strokeStyle = '#ffffff'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + g.sv[0] * 2.4, cy - g.sv[1] * 2.4); c.stroke();
  c.restore();
  c.font = `600 12px ${FONT.gost}`; c.textAlign = 'center'; c.fillStyle = th.fg;
  c.fillText('ПЛОСКОСТЬ УГРОЗ · THREAT PLANE', cx, cy - Rr - 12);
  c.font = `12px ${FONT.mono}`; c.fillStyle = th.dim;
  c.fillText(`X ${(-ob[0] * 10).toFixed(0).padStart(4)}  Y ${(-ob[1] * 10).toFixed(0).padStart(4)} m`, cx, cy + Rr + 18);
  if (worst) { // steer cue: slide away from where it will arrive
    const an = Math.atan2(worst.m[1], -worst.m[0]) , dl = Math.hypot(worst.m[0], worst.m[1]);
    const a2 = dl < 0.3 ? 0 : an;
    c.fillStyle = blink ? '#ffffff' : th.hot; c.font = `700 20px ${FONT.gost}`;
    c.fillText(`УДАР ЧЕРЕЗ ${worst.tgo.toFixed(1)} с · IMPACT — ПРОБЕЛ+WASD`, cx, cy - Rr - 34);
    c.save(); c.translate(cx + Math.cos(a2) * (Rr + 26), cy + Math.sin(a2) * (Rr + 26)); c.rotate(a2);
    c.beginPath(); c.moveTo(18, 0); c.lineTo(-8, -12); c.lineTo(-8, 12); c.closePath(); c.fill(); c.restore();
  }
  c.textAlign = 'left';
}

function staticNoise(c, r, amt) {
  const n = 14 + amt * 90;
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(255,255,255,${0.04 + Math.random() * 0.14 * (0.5 + amt)})`;
    c.fillRect(r.x + Math.random() * r.w, r.y + Math.random() * r.h, 8 + Math.random() * 90, 1 + (Math.random() < 0.1 ? 2 : 0));
  }
}

// ---------- who is talking ----------
// The current line is spoken on the main screen, in a box with the speaker's face: that is where
// the player is looking. (The comms terminal below keeps the scroll-back.)
const SPEAKER = {
  'ЗАРЯ': ['zarya', 'ЗАРЯ · МЕХАНИКА · 机械', null], 'МИРА': ['mira', 'МИРА · ПИТАНИЕ · 供电', '#9fd6c9'], 'НАВ': [null, 'НАВИГАЦИЯ · 导航 · 你', '#ffffff'],
  'VESPER': ['vesper', 'VESPER', '#c9b3ff'], 'ЦУП': [null, 'ЦУП · GROUND COMMAND', '#ff9a4a'], 'SYS': [null, 'СИСТЕМА · SYSTEM', null],
};
function drawComm(c, g) {
  const e = g.log[g.log.length - 1];
  if (!e || g.mode === 'title' || g.mode === 'boot') return;
  const zh = e.zh || e.en, age = g.time - e.t, hold = 4 + zh.length * 0.12;
  if (age > hold) return;
  const r = RECT.main, th = g.th, sp = SPEAKER[e.who] || [null, e.who, null], col = sp[2] || th.fg;
  const w = 456, h = 132, x = r.x + 22 - (1 - Math.min(1, age * 6)) * 60, y = r.y + r.h - 64 - h;
  c.save(); c.globalAlpha = clamp(age * 6, 0, 1) * clamp((hold - age) * 2, 0, 1);
  c.fillStyle = 'rgba(6,3,2,0.88)'; c.fillRect(x, y, w, h);
  c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(x, y, w, h);
  c.fillStyle = col; c.fillRect(x, y, 6, h);
  if (sp[0]) drawAvatar(c, { who: sp[0], state: sp[0] === 'vesper' ? g.vesper.state : g.zState(), t: g.time, x: x + 12, y: y + 8, w: 116, h: 116, mat: 1 });
  else {
    c.strokeStyle = col; c.lineWidth = 1.5; c.strokeRect(x + 16, y + 14, 104, 104);
    c.beginPath(); for (let i = 0; i < 5; i++) { const yy = y + 34 + i * 16, a = Math.abs(Math.sin(g.time * (6 + i * 2.3) + i)) * 40; c.moveTo(x + 68 - a, yy); c.lineTo(x + 68 + a, yy); } c.stroke();
  }
  const tx = x + 138, tw = w - 150;
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillStyle = col; c.font = `700 13px ${FONT.gost}`; c.fillText(sp[1], tx, y + 22);
  c.font = `500 20px ${FONT.gost}`; c.fillStyle = '#fff1d6';
  let budget = Math.floor(age * 34);
  wrap(c, zh, tw).slice(0, 3).forEach((l, i) => { if (budget <= 0) return; c.fillText(l.slice(0, budget), tx, y + 50 + i * 25); budget -= l.length; });
  c.font = `11px ${FONT.mono}`; c.fillStyle = th.dim;
  const en = wrap(c, e.en, tw); c.fillText(en[0] + (en.length > 1 ? ' …' : ''), tx, y + h - 9);
  c.restore();
}

// ---------- main CRT ----------
function drawMain(c, g) {
  const r = RECT.main, th = g.th, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  clipTo(c, r);
  c.save();
  if (g.shake > 0.01) c.translate((Math.random() - 0.5) * g.shake * 26, (Math.random() - 0.5) * g.shake * 26);
  drawSky(c, r, g.body.q, F_MAIN, g);
  drawDust(c, r, g.body.q, F_MAIN, g);
  drawGates(c, g);
  g.world.draw(c, g);
  c.restore();
  if (g.flash > 0.01) { c.fillStyle = `rgba(255,240,220,${Math.min(0.85, g.flash)})`; c.fillRect(r.x, r.y, r.w, r.h); }

  // --- HUD ---
  c.lineWidth = 2; c.strokeStyle = th.fg; c.fillStyle = th.fg; c.textBaseline = 'alphabetic';
  // boresight
  c.globalAlpha = 0.55; c.beginPath();
  c.moveTo(cx - 34, cy); c.lineTo(cx - 12, cy); c.moveTo(cx + 12, cy); c.lineTo(cx + 34, cy); c.moveTo(cx, cy + 12); c.lineTo(cx, cy + 26); c.stroke();
  c.globalAlpha = 1;
  // threat-axis marker / recovery arrow
  const ab = quat.rotInv(g.body.q, [0, 0, 1]);
  const ax = cx + F_MAIN * ab[0] / ab[2], ay = cy - F_MAIN * ab[1] / ab[2];
  if (ab[2] > 0.1 && ax > r.x + 30 && ax < r.x + r.w - 30 && ay > r.y + 30 && ay < r.y + r.h - 30) {
    c.beginPath(); c.arc(ax, ay, 22, 0, 7); c.moveTo(ax - 32, ay); c.lineTo(ax - 14, ay); c.moveTo(ax + 14, ay); c.lineTo(ax + 32, ay);
    c.moveTo(ax, ay - 32); c.lineTo(ax, ay - 14); c.moveTo(ax, ay + 14); c.lineTo(ax, ay + 32); c.stroke();
    c.font = `600 13px ${FONT.gost}`; c.fillText('ОСЬ УГРОЗЫ · AXIS', ax + 28, ay - 26);
  } else {
    const an = Math.atan2(-ab[1], ab[0]);
    const px = cx + Math.cos(an) * 420, py = cy + Math.sin(an) * 270;
    c.save(); c.translate(px, py); c.rotate(an); c.fillStyle = th.hot; c.globalAlpha = 0.6 + 0.4 * Math.sin(g.time * 10);
    c.beginPath(); c.moveTo(34, 0); c.lineTo(-12, -22); c.lineTo(-2, 0); c.lineTo(-12, 22); c.closePath(); c.fill(); c.restore();
    c.fillStyle = th.hot; c.textAlign = 'center'; c.font = `700 22px ${FONT.gost}`;
    c.fillText('ВОССТАНОВИТЬ ОРИЕНТАЦИЮ · RECOVER ATTITUDE', cx, r.y + r.h - 236); c.textAlign = 'left';
  }
  // top-left: stage + attitude numerics
  c.fillStyle = th.fg; c.font = `600 17px ${FONT.gost}`;
  c.fillText(g.stageTitle || '', r.x + 26, r.y + 36);
  c.font = `14px ${FONT.mono}`; c.fillStyle = th.dim;
  const w = g.body.w;
  c.fillText(`ωx ${(w[0] * DEG).toFixed(1).padStart(6)}  ωy ${(w[1] * DEG).toFixed(1).padStart(6)}  ωz ${(w[2] * DEG).toFixed(1).padStart(6)} °/s`, r.x + 26, r.y + 58);
  c.fillText(`ALT ${g.body.alt.toFixed(1)} km   ΔV ${Math.hypot(...g.body.vel).toFixed(2)} m/s   ERR ${g.body.pointingErrorDeg([0, 0, 1]).toFixed(1)}°`, r.x + 26, r.y + 76);
  // throttle ladder
  c.font = `600 13px ${FONT.gost}`; c.fillStyle = th.fg; c.fillText('ТЯГА · THR  ↑↓', r.x + 26, r.y + 112);
  for (let i = 0; i < 4; i++) {
    const y = r.y + 122 + (3 - i) * 20, on = i <= g.gear;
    c.strokeStyle = th.dim; c.lineWidth = 1.5; c.strokeRect(r.x + 26, y, 40 + i * 9, 14);
    if (on) { c.fillStyle = i === 0 && g.gear === 0 ? th.hot : i >= 2 ? '#ffffff' : th.fg; c.fillRect(r.x + 28, y + 2, 36 + i * 9, 10); }
  }
  c.font = `14px ${FONT.mono}`; c.fillStyle = g.gear === 0 ? th.hot : th.fg;
  c.fillText(`V ${(7.2 + 0.46 * g.spd).toFixed(2)} km/s`, r.x + 26, r.y + 220);
  c.fillStyle = th.dim; c.fillText(['SLOW · ALT↓', 'CRUISE', 'FULL · ALT↑', 'BURN · ALT↑↑'][g.gear], r.x + 26, r.y + 238);
  // top-right: phase
  c.font = `600 15px ${FONT.gost}`; c.textAlign = 'right'; c.fillStyle = th.fg; c.fillText('ФАЗА ЭЛТ · CRT PHASE', r.x + r.w - 26, r.y + 36);
  for (let i = 0; i < 3; i++) {
    const x = r.x + r.w - 26 - (3 - i) * 44, y = r.y + 46; const on = g.phase === i;
    c.fillStyle = on ? PHASE[i].col : 'rgba(0,0,0,0.5)'; c.strokeStyle = PHASE[i].col; c.lineWidth = 2;
    c.fillRect(x, y, 36, 26); c.strokeRect(x, y, 36, 26);
    c.fillStyle = on ? '#000' : PHASE[i].col; c.textAlign = 'center'; c.font = `700 17px ${FONT.gost}`; c.fillText(PHASE[i].name, x + 18, y + 20);
  }
  c.textAlign = 'left';
  // bottom gauges
  const bar = (x, label, v, col) => {
    c.font = `600 14px ${FONT.gost}`; c.fillStyle = th.fg; c.fillText(label, x, r.y + r.h - 44);
    c.strokeStyle = th.dim; c.lineWidth = 1.5; c.strokeRect(x, r.y + r.h - 36, 220, 12);
    c.fillStyle = col; c.fillRect(x + 2, r.y + r.h - 34, 216 * clamp(v, 0, 1), 8);
  };
  bar(r.x + 26, `КОРПУС · HULL ${pad(g.hull, 3)}%`, g.hull / 100, g.hull < 35 ? th.hot : th.fg);
  bar(r.x + r.w - 246, `ЛУЧ · BEAM ${pad(g.charge * 100, 3)}%`, g.charge, g.charge >= 0.5 ? th.fg : th.dim);
  // warnings
  c.textAlign = 'center';
  const blink = Math.sin(g.time * 14) > 0;
  if (g.mode === 'play') {
    if (g.body.rateDeg > 110 && blink) { c.fillStyle = th.hot; c.font = `700 30px ${FONT.gost}`; c.fillText('⚠ СТРУКТУРНЫЙ ПРЕДЕЛ · STRUCTURAL LIMIT ⚠', cx, r.y + 130); }
    if (g.corridor > 0.8) { c.fillStyle = th.fg; c.font = `700 20px ${FONT.gost}`; c.fillText('ГРАНИЦА КОРИДОРА · PATROL CORRIDOR LIMIT', cx, r.y + 200); }
    if (g.strafe[0] || g.strafe[1]) {   // translation thrust arrows
      c.fillStyle = th.fg; c.globalAlpha = 0.75;
      const ax2 = cx + g.strafe[0] * 150, ay2 = cy - g.strafe[1] * 110, an2 = Math.atan2(-g.strafe[1], g.strafe[0]);
      c.save(); c.translate(ax2, ay2); c.rotate(an2); c.beginPath(); c.moveTo(26, 0); c.lineTo(-8, -15); c.lineTo(-8, 15); c.closePath(); c.fill(); c.restore(); c.globalAlpha = 1;
    }
    if (g.body.alt < 320 && !blink) { c.fillStyle = th.hot; c.font = `700 30px ${FONT.gost}`; c.fillText('⚠ СХОД С ОРБИТЫ · ORBIT DECAY ⚠', cx, r.y + 168); }
  }
  if (g.banner && g.banner.t > 0) {
    c.globalAlpha = clamp(g.banner.t, 0, 1); c.fillStyle = th.fg; c.font = `700 24px ${FONT.gost}`;
    c.fillText(g.banner.text, cx, r.y + r.h - 206); c.globalAlpha = 1;
  }
  if (g.mode === 'play') drawThreatScope(c, g);
  c.textAlign = 'center';
  // stage card
  const sc = g.stageCard;
  if (sc && sc.t < 3.6) {
    const k = sc.t, a = clamp(k * 4, 0, 1) * clamp((3.6 - k) * 2.5, 0, 1);
    c.globalAlpha = a; c.fillStyle = 'rgba(0,0,0,0.78)'; c.fillRect(r.x, cy - 110, r.w, 220);
    c.fillStyle = th.hot; c.fillRect(r.x, cy - 110, r.w * clamp(k * 3, 0, 1), 6); c.fillRect(r.x + r.w * (1 - clamp(k * 3, 0, 1)), cy + 104, r.w, 6);
    c.fillStyle = th.fg; c.font = `700 84px ${FONT.gost}`; c.fillText(sc.ru, cx + (1 - clamp(k * 5, 0, 1)) * 500, cy + 6);
    c.font = `500 30px ${FONT.gost}`; c.fillStyle = th.dim; c.fillText(sc.en, cx - (1 - clamp(k * 5, 0, 1)) * 500, cy + 62);
    c.globalAlpha = 1;
  }
  // death screen
  if (g.mode === 'dead') {
    c.fillStyle = 'rgba(0,0,0,0.72)'; c.fillRect(r.x, r.y, r.w, r.h);
    c.fillStyle = th.hot; c.font = `700 70px ${FONT.gost}`; c.fillText(g.dead.ru, cx, cy - 30);
    c.fillStyle = th.fg; c.font = `500 30px ${FONT.gost}`; c.fillText(g.dead.en, cx, cy + 24);
    if (blink) { c.font = `600 24px ${FONT.gost}`; c.fillText('[ R ] — ПЕРЕЗАПУСК · REBOOT STAGE · 重启本关', cx, cy + 96); }
  }
  c.textAlign = 'left';
  // beam tuning preview
  if (g.drag && g.mode === 'play') {
    const b = g.beamParams(); const ok = g.charge >= 0.5;
    c.strokeStyle = ok ? '#ffffff' : th.dim; c.lineWidth = 2; c.setLineDash([10, 7]); c.beginPath();
    for (let x = 0; x <= r.w; x += 6) { const y = b.y0 + b.amp * Math.sin(2 * Math.PI * b.freq * x / r.w + b.phase); x ? c.lineTo(r.x + x, y) : c.moveTo(r.x + x, y); }
    c.stroke(); c.setLineDash([]);
    c.fillStyle = th.fg; c.font = `14px ${FONT.mono}`;
    c.fillText(`A=${b.amp.toFixed(0)}  f=${b.freq.toFixed(2)}  ${ok ? 'PHASE-LOCK READY' : 'CAPACITOR LOW'}`, g.mx + 24, g.my - 20);
  }
  // reticle
  if (g.mx > r.x && g.mx < r.x + r.w && g.my > r.y && g.my < r.y + r.h) {
    const col = PHASE[g.phase].col; c.strokeStyle = col; c.lineWidth = 2;
    c.beginPath(); c.arc(g.mx, g.my, 16, 0, 7);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(g.mx + dx * 8, g.my + dy * 8); c.lineTo(g.mx + dx * 30, g.my + dy * 30); }
    c.stroke(); c.fillStyle = col; c.fillRect(g.mx - 1.5, g.my - 1.5, 3, 3);
  }
  c.restore();
}

// ---------- hull cameras ----------
function plume(c, x, y, ang, len) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const L = len * (0.7 + Math.random() * 0.5);
  const gr = c.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(160,210,255,0)');
  c.fillStyle = gr; c.beginPath(); c.moveTo(0, -3); c.lineTo(L, -L * 0.28); c.lineTo(L, L * 0.28); c.lineTo(0, 3); c.closePath(); c.fill();
  c.restore();
}

function drawCam(c, g, side) {
  const r = side < 0 ? RECT.camL : RECT.camR, th = g.th;
  clipTo(c, r);
  const qc = quat.mul(g.body.q, side < 0 ? QL : QR);
  drawSky(c, r, qc, F_CAM, g);
  drawDust(c, r, qc, F_CAM, g);
  const X = (u) => r.x + r.w * u, Y = (v) => r.y + r.h * v;
  c.lineWidth = 1.5; c.strokeStyle = th.dim;
  const [tx, ty, tz] = g.rcs;
  // Both cameras look along the same solar wing, mirrored: hull at the inner edge, a truss boom,
  // two rows of panels running out to the tip. (The port wing has simply taken more hits.)
  const U = (u) => X(side < 0 ? 1 - u : u);                 // u = 0 at the hull, 1 at the far edge
  const N1 = [0.24, 0.50], N2 = [0.20, 1.02], F1 = [1.03, 0.30], F2 = [1.03, 0.60];
  const P = (a, b) => { const t0 = [N1[0] + (F1[0] - N1[0]) * a, N1[1] + (F1[1] - N1[1]) * a], t1 = [N2[0] + (F2[0] - N2[0]) * a, N2[1] + (F2[1] - N2[1]) * a]; return [U(t0[0] + (t1[0] - t0[0]) * b), Y(t0[1] + (t1[1] - t0[1]) * b)]; };
  const broken = new Set(side < 0 ? ['1,0', '2,1', '4,0', '5,1'] : ['3,1']);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) {
    const p = [P(i / 6, j / 2), P((i + 1) / 6, j / 2), P((i + 1) / 6, (j + 1) / 2), P(i / 6, (j + 1) / 2)];
    c.beginPath(); p.forEach((q, k) => (k ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath();
    if (broken.has(i + ',' + j)) { c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1; continue; }
    c.fillStyle = (i + j) % 2 ? '#14273a' : '#1a3048'; c.fill(); c.stroke();
    const m0 = P((i + 0.5) / 6, j / 2), m1 = P((i + 0.5) / 6, (j + 1) / 2);
    c.globalAlpha = 0.5; c.beginPath(); c.moveTo(m0[0], m0[1]); c.lineTo(m1[0], m1[1]); c.stroke(); c.globalAlpha = 1;
  }
  c.strokeStyle = th.fg; c.lineWidth = 2.5; c.beginPath();
  let q0 = P(-0.12, 0.5), q1 = P(1, 0.5); c.moveTo(q0[0], q0[1]); c.lineTo(q1[0], q1[1]); c.stroke();        // truss boom
  c.lineWidth = 1.2; c.beginPath();
  for (let i = 0; i < 12; i++) { const a0 = P(i / 12, 0.46), a1 = P((i + 0.5) / 12, 0.54); c.moveTo(a0[0], a0[1]); c.lineTo(a1[0], a1[1]); }
  c.stroke();
  // hull corner with its RCS quad
  c.fillStyle = '#20302e'; c.strokeStyle = th.dim; c.lineWidth = 1.5; c.beginPath();
  c.moveTo(U(-0.02), Y(0.56)); c.lineTo(U(0.20), Y(0.63)); c.lineTo(U(0.25), Y(1.02)); c.lineTo(U(-0.02), Y(1.02)); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#31494a';
  for (const [u, v] of [[0.12, 0.70], [0.19, 0.82]]) { c.beginPath(); c.arc(U(u), Y(v), 7, 0, 7); c.fill(); c.stroke(); }
  if (side < 0 ? (ty > 0 || tz < 0) : (ty < 0 || tz > 0)) plume(c, U(0.19), Y(0.82), side < 0 ? Math.PI * 1.1 : -0.25, 78);
  if (tx !== 0) plume(c, U(0.12), Y(0.70), tx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 60);
  if (g.flash > 0.01) { c.fillStyle = `rgba(255,240,220,${Math.min(0.8, g.flash)})`; c.fillRect(r.x, r.y, r.w, r.h); }
  staticNoise(c, r, 0.25 + g.shake);
  c.fillStyle = th.fg; c.font = `13px ${FONT.mono}`;
  c.fillText(side < 0 ? 'КАМ-1 ЛБ' : 'КАМ-2 ПБ', r.x + 12, r.y + 20);
  c.fillText(`${g.year.slice(0, 4)}.09.19 06:${pad((g.time / 60) % 60, 2)}:${pad(g.time % 60, 2)}`, r.x + 12, r.y + r.h - 12);
  if (Math.sin(g.time * 4) > 0) { c.fillStyle = th.hot; c.beginPath(); c.arc(r.x + r.w - 20, r.y + 16, 5, 0, 7); c.fill(); }
  c.restore();
}

function drawDockCam(c, g) {
  const r = RECT.camL, th = g.th, cx = r.x + r.w / 2, cy = r.y + r.h / 2, v = g.world.vesper;
  clipTo(c, r);
  c.fillStyle = '#01060a'; c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = th.dim; c.lineWidth = 1.5; c.beginPath();
  c.moveTo(r.x, cy); c.lineTo(r.x + r.w, cy); c.moveTo(cx, r.y); c.lineTo(cx, r.y + r.h); c.stroke();
  c.beginPath(); c.arc(cx, cy, 30, 0, 7); c.stroke();
  if (v) {
    const ab = quat.rotInv(g.body.q, [0, 0, 1]);
    const rollErr = g.rollErr();
    if (ab[2] > 0.15) {
      const ox = clamp(ab[0] / ab[2] * 600, -260, 260), oy = clamp(-ab[1] / ab[2] * 600, -200, 200);
      const rad = 24 + (100 - v.range) * 0.7;
      c.save(); c.translate(cx + ox, cy + oy); c.rotate(rollErr);
      c.strokeStyle = v.aligned ? '#ffffff' : '#b9a0ff'; c.lineWidth = 2.5;
      c.beginPath(); c.arc(0, 0, rad, 0, 7); c.moveTo(-rad - 14, 0); c.lineTo(rad + 14, 0); c.moveTo(0, -rad - 26); c.lineTo(0, rad + 14); c.stroke();
      c.beginPath(); c.moveTo(-12, -rad - 26); c.lineTo(12, -rad - 26); c.stroke();
      c.strokeRect(-7, -7, 14, 14);
      c.restore();
    }
    c.fillStyle = th.fg; c.font = `13px ${FONT.mono}`;
    c.fillText(`OFFSET ${(Math.hypot(g.off[0], g.off[1]) * 10).toFixed(0).padStart(4)} m`, r.x + 12, r.y + r.h - 60);
    c.fillText(`RANGE ${pad(v.range * 10, 4)} m`, r.x + 12, r.y + r.h - 44);
    c.fillText(`ROLL ERR ${(rollErr * DEG).toFixed(1).padStart(6)}°`, r.x + 12, r.y + r.h - 28);
    c.fillText(`PNT ERR  ${g.body.pointingErrorDeg([0, 0, 1]).toFixed(1).padStart(6)}°`, r.x + 12, r.y + r.h - 12);
    for (let i = 0; i < 4; i++) { c.fillStyle = v.aligned ? '#aaffcc' : '#1d3a33'; c.fillRect(r.x + r.w - 96 + i * 21, r.y + r.h - 26, 15, 12); }
    c.fillStyle = v.aligned ? '#aaffcc' : th.hot; c.textAlign = 'right'; c.fillText(v.aligned ? 'ALIGN OK · CLOSING' : 'ALIGN —', r.x + r.w - 12, r.y + r.h - 34); c.textAlign = 'left';
  }
  staticNoise(c, r, 0.2 + g.shake);
  c.fillStyle = th.fg; c.font = `13px ${FONT.mono}`; c.fillText('СТЫКОВКА · DOCKING CAM', r.x + 12, r.y + 20);
  c.restore();
}

// ---------- absolute-position map ----------
// Track-fixed frame, like a fighter's horizontal-situation display: the patrol corridor is drawn
// fixed and OUR SHIP moves inside it. Left: plan view (X across, range ahead). Right: looking down
// the track (X across, Y up) — every inbound round is marked where it will cross our plane.
function drawTacMap(c, g, B) {
  const th = g.th, C = g.CORRIDOR, cf = g.world.closing(), blink = Math.sin(g.time * 16) > 0;
  c.save(); c.beginPath(); c.rect(B.x, B.y, B.w, B.h); c.clip();
  c.fillStyle = '#010a05'; c.fillRect(B.x, B.y, B.w, B.h);
  const ox = g.off[0], oy = g.off[1], col0 = '#7dffb0';
  // --- plan view ---
  const pw = Math.round(B.w * 0.42), px0 = B.x + 6, py1 = B.y + B.h - 5, pcx = px0 + pw / 2, ks = (pw / 2) / (C * 1.15), kz = (B.h - 12) / 125;
  const X = (wx) => pcx + wx * ks, Z = (wz) => py1 - wz * kz;
  c.strokeStyle = col0; c.lineWidth = 1; c.globalAlpha = 0.22; c.beginPath();
  const scr = (g.dist * 44) % 25;
  for (let z = 25 - scr; z < 125; z += 25) { c.moveTo(px0, Z(z)); c.lineTo(px0 + pw, Z(z)); }
  c.stroke(); c.globalAlpha = 0.7; c.beginPath();
  c.moveTo(X(-C), Z(0)); c.lineTo(X(-C), Z(125)); c.moveTo(X(C), Z(0)); c.lineTo(X(C), Z(125)); c.stroke();
  c.setLineDash([3, 5]); c.globalAlpha = 0.4; c.beginPath(); c.moveTo(X(0), Z(0)); c.lineTo(X(0), Z(125)); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  // --- cross-section ---
  const qR = B.h / 2 - 5, qcx = B.x + B.w - qR - 62, qcy = B.y + B.h / 2, qs = qR / (C * 1.15);
  c.strokeStyle = col0; c.globalAlpha = 0.7; c.beginPath(); c.arc(qcx, qcy, C * qs, 0, 7); c.stroke();
  c.globalAlpha = 0.25; c.beginPath(); c.moveTo(qcx - C * qs, qcy); c.lineTo(qcx + C * qs, qcy); c.moveTo(qcx, qcy - C * qs); c.lineTo(qcx, qcy + C * qs); c.stroke(); c.globalAlpha = 1;
  // --- inbound rounds, in both views ---
  for (const e of g.world.ents) {
    const ax = e.p[0] + ox, ay = e.p[1] + oy, az = e.p[2];           // absolute (track) position
    const col = e.kind === 'drone' ? '#4a9a70' : '#ff6a5a';
    if (az > 0 && az < 125 && Math.abs(ax) < C * 1.15) {
      c.fillStyle = col; c.fillRect(X(ax) - 2, Z(az) - 2, 4, 4);
      if (e.d && e.d[2] < -0.05) { c.strokeStyle = col; c.globalAlpha = 0.55; c.beginPath(); c.moveTo(X(ax), Z(az)); c.lineTo(X(ax + e.d[0] * az / -e.d[2]), Z(0)); c.stroke(); c.globalAlpha = 1; }
    }
    if (!e.d || e.d[2] >= -0.05) continue;
    const tt = e.p[2] / -e.d[2], cx2 = ax + e.d[0] * tt, cy2 = ay + e.d[1] * tt, tgo = tt / (e.speed * cf);   // where it crosses our plane
    if (tgo < 0 || tgo > 9) continue;
    const hit = Math.hypot(cx2 - ox, cy2 - oy) < (e.kind === 'flak' ? e.fuse : 4.5);
    const dl = Math.hypot(cx2, cy2), cl = Math.min(1, C * 1.1 / (dl || 1)), mx = qcx + cx2 * cl * qs, my = qcy - cy2 * cl * qs, sz = 3 + clamp(5 - tgo, 0, 5) * 0.6;
    c.strokeStyle = c.fillStyle = hit ? (blink ? '#ffffff' : '#ff6a5a') : col0; c.lineWidth = 1.5; c.beginPath();
    c.moveTo(mx, my - sz); c.lineTo(mx + sz, my); c.lineTo(mx, my + sz); c.lineTo(mx - sz, my); c.closePath(); hit ? c.fill() : c.stroke();
  }
  // --- own ship ---
  const hd = quat.rot(g.body.q, [0, 0, 1]);
  c.fillStyle = '#ffffff'; c.strokeStyle = '#ffffff'; c.lineWidth = 1.5;
  c.save(); c.translate(X(ox), Z(0) - 5); c.rotate(Math.atan2(hd[0], hd[2])); c.beginPath(); c.moveTo(0, -8); c.lineTo(5, 5); c.lineTo(0, 2); c.lineTo(-5, 5); c.closePath(); c.fill(); c.restore();
  const sx2 = qcx + ox * qs, sy2 = qcy - oy * qs;
  c.beginPath(); c.arc(sx2, sy2, 3.5, 0, 7); c.moveTo(sx2 - 9, sy2); c.lineTo(sx2 - 4, sy2); c.moveTo(sx2 + 4, sy2); c.lineTo(sx2 + 9, sy2); c.stroke();
  // --- numbers ---
  c.font = `12px ${FONT.mono}`; c.fillStyle = g.corridor > 0.8 ? '#ff6a5a' : col0; c.textAlign = 'right';
  const tx2 = B.x + B.w - 6;
  c.fillText('X', tx2 - 40, qcy - 16); c.fillText((ox * 10).toFixed(0), tx2, qcy - 16);
  c.fillText('Y', tx2 - 40, qcy + 2); c.fillText((oy * 10).toFixed(0), tx2, qcy + 2);
  c.fillStyle = col0; c.fillText('m', tx2, qcy + 20);
  c.textAlign = 'left';
  c.restore();
}

// ---------- avatar monitor ----------
function drawAvatarMon(c, g) {
  const r = RECT.avatar, th = g.th;
  clipTo(c, r);
  c.fillStyle = th.bg; c.fillRect(r.x, r.y, r.w, r.h);
  // The line being spoken belongs to this screen: the face on top, her words right underneath.
  const e = g.log[g.log.length - 1];
  const zh = e ? (e.zh || e.en) : '', age = e ? g.time - e.t : 1e9, live = !!e && age < 5 + zh.length * 0.13 && g.mode !== 'boot';
  const sp = live ? (SPEAKER[e.who] || [null, e.who, null]) : null;
  const who = sp ? sp[0] : (g.vesperT > 0 ? 'vesper' : g.agent);
  const col = (sp && sp[2]) || (who === 'vesper' ? '#c9b3ff' : who === 'mira' ? '#9fd6c9' : th.fg);
  const PH = 254, ty0 = r.y + PH;
  if (who) {
    const st = who === 'vesper' ? g.vesper.state : g.zState();
    // a fresh speaker slides in from her own side: Zarya from the left, Mira from the right
    const slide = live ? (1 - Math.min(1, age * 5)) * (who === 'mira' ? 46 : -46) : 0;
    drawAvatar(c, { who, state: st, t: g.time, x: r.x + slide, y: r.y, w: r.w, h: PH, mat: who === 'vesper' ? 1 : g.zarya.mat, cold: false });
  } else { // ground command / system: no face, just the carrier
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < 9; i++) { const yy = r.y + 46 + i * 20, a2 = Math.abs(Math.sin(g.time * (5 + i * 1.7) + i * 2)) * 110 + 8; c.moveTo(r.x + r.w / 2 - a2, yy); c.lineTo(r.x + r.w / 2 + a2, yy); }
    c.stroke();
  }
  // speech panel
  c.fillStyle = 'rgba(6,3,2,0.92)'; c.fillRect(r.x, ty0, r.w, r.h - PH);
  c.fillStyle = col; c.fillRect(r.x, ty0, r.w, 3);
  const name = sp ? sp[1] : ({ vesper: 'VESPER', mira: 'МИРА · ПИТАНИЕ · 供电', zarya: 'ЗАРЯ · МЕХАНИКА · 机械' })[who];
  c.font = `700 13px ${FONT.gost}`; const nw = c.measureText(name).width + 18;
  c.fillRect(r.x + 10, ty0 - 12, nw, 22); c.fillStyle = '#0b0706'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(name, r.x + 19, ty0 + 4);
  if (live) {
    c.font = `500 19px ${FONT.gost}`; c.fillStyle = '#fff1d6';
    let budget = Math.floor(age * 30);
    const lines = wrap(c, zh, r.w - 28);
    lines.slice(0, 4).forEach((l, i) => { if (budget <= 0) return; c.fillText(l.slice(0, budget), r.x + 14, ty0 + 40 + i * 25); budget -= l.length; });
    if (lines.length <= 3) { c.font = `11px ${FONT.mono}`; c.fillStyle = th.dim; const en = wrap(c, e.en, r.w - 28); c.fillText(en[0] + (en.length > 1 ? ' …' : ''), r.x + 14, r.y + r.h - 12); }
    if (budget > 0 && Math.sin(g.time * 7) > 0) { c.fillStyle = col; c.beginPath(); c.moveTo(r.x + r.w - 26, r.y + r.h - 24); c.lineTo(r.x + r.w - 12, r.y + r.h - 24); c.lineTo(r.x + r.w - 19, r.y + r.h - 14); c.closePath(); c.fill(); }
  } else {
    c.font = `12px ${FONT.mono}`; c.fillStyle = th.dim; c.fillText('· · ·', r.x + 14, ty0 + 40);
  }
  c.restore();
}

// ---------- oscilloscope ----------
function drawScope(c, g) {
  const r = RECT.scope;
  clipTo(c, r);
  c.fillStyle = '#010a05'; c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = 'rgba(120,255,180,0.15)'; c.lineWidth = 1; c.beginPath();
  for (let i = 0; i <= 8; i++) { const x = r.x + r.w * i / 8; c.moveTo(x, r.y); c.lineTo(x, r.y + r.h); }
  for (let i = 0; i <= 10; i++) { const y = r.y + r.h * i / 10; c.moveTo(r.x, y); c.lineTo(r.x + r.w, y); }
  c.stroke();
  const hs = g.hist, N = hs.n, jit = g.lv.hit * 7;
  const trace = (arr, yc, sc, col, lim) => {
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
    for (let i = 0; i < N; i++) {
      const v = arr[(hs.i + i) % N];
      const x = r.x + i / (N - 1) * r.w, y = yc - clamp(v * sc, -lim, lim) + (Math.random() - 0.5) * jit;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
  };
  const y1 = r.y + 108, y2 = r.y + 262;
  c.strokeStyle = 'rgba(120,255,180,0.35)'; c.beginPath(); c.moveTo(r.x, y1); c.lineTo(r.x + r.w, y1); c.moveTo(r.x, y2); c.lineTo(r.x + r.w, y2); c.stroke();
  trace(hs.wx, y1, 0.5, '#ff6a5a', 96); trace(hs.wy, y1, 0.5, '#7dffb0', 96); trace(hs.wz, y1, 0.5, '#6ab0ff', 96);
  trace(hs.tau, y2 + 30, 75, '#e8ffff', 90);
  // audio waveform riding on CH2 baseline + FFT spectrum
  const wv = g.audio.wave; c.strokeStyle = 'rgba(125,255,176,0.5)'; c.lineWidth = 1.2; c.beginPath();
  for (let i = 0; i < 170; i++) { const y = y2 + 30 + (wv[i * 4] - 128) / 128 * 26; i ? c.lineTo(r.x + i * 2, y) : c.moveTo(r.x, y); }
  c.stroke();
  drawTacMap(c, g, { x: r.x, y: r.y + r.h - 92, w: r.w, h: 92 });
  c.fillStyle = '#7dffb0'; c.font = `12px ${FONT.mono}`;
  c.fillText('CH1  ω err  20°/s/div', r.x + 8, r.y + 16);
  c.fillStyle = '#ff6a5a'; c.fillText('ωx', r.x + 228, r.y + 16); c.fillStyle = '#7dffb0'; c.fillText('ωy', r.x + 258, r.y + 16); c.fillStyle = '#6ab0ff'; c.fillText('ωz', r.x + 288, r.y + 16);
  c.fillStyle = '#e8ffff'; c.fillText('CH2  τ_ext  blast torque', r.x + 8, r.y + 196);
  c.fillStyle = '#7dffb0'; c.fillText('АБС. КООРДИНАТЫ · ABS POSITION', r.x + 8, r.y + 312);
  c.textAlign = 'right'; c.fillText(`|ω| ${g.body.rateDeg.toFixed(1)}°/s${g.sas ? '  ALIGN' : '  STAB'}`, r.x + r.w - 8, r.y + 196); c.textAlign = 'left';
  c.restore();
}

// ---------- comms terminal ----------
const WHO_COL = { 'МИРА': '#9fd6c9', 'ЗАРЯ': null, 'ЦУП': '#ff9a4a', 'VESPER': '#c9b3ff', 'SYS': null };
function wrap(c, text, maxW) {
  const out = []; let line = '';
  const toks = /[一-鿿]/.test(text) ? [...text] : text.split(/(?<= )/);
  for (const tk of toks) { if (line && c.measureText(line + tk).width > maxW) { out.push(line); line = tk.trimStart(); } else line += tk; }
  if (line) out.push(line);
  return out;
}
function drawComms(c, g) {
  const r = RECT.comms, th = g.th;
  clipTo(c, r);
  c.fillStyle = th.bg; c.fillRect(r.x, r.y, r.w, r.h);
  let y = r.y + r.h - 14;
  for (let i = g.log.length - 1; i >= 0 && y > r.y; i--) {
    const e = g.log[i];
    if (!e.lines) {
      c.font = `16px ${FONT.mono}`; e.lines = wrap(c, `${e.who}> ${e.en}`, r.w - 28).map((s) => ({ s, zh: false }));
      if (e.zh) { c.font = `15px ${FONT.mono}`; e.lines.push(...wrap(c, e.zh, r.w - 44).map((s) => ({ s, zh: true }))); }
    }
    let budget = i === g.log.length - 1 ? (g.time - e.t) * 70 : 1e9;
    const shown = [];
    for (const l of e.lines) { if (budget <= 0) break; shown.push({ ...l, s: l.zh ? l.s : l.s.slice(0, budget) }); budget -= l.zh ? 20 : l.s.length; }
    y -= shown.length * 20;
    const col = e.who === 'SYS' ? th.dim : WHO_COL[e.who] || th.fg;
    shown.forEach((l, k) => {
      c.font = `${l.zh ? 15 : 16}px ${FONT.mono}`; c.fillStyle = col; c.globalAlpha = (l.zh ? 0.6 : 1) * (i === g.log.length - 1 ? 1 : 0.62);
      c.fillText(l.s, r.x + (l.zh ? 30 : 14), y + 16 + k * 20);
    });
    y -= 8;
  }
  c.globalAlpha = 1;
  if (Math.sin(g.time * 6) > 0) { c.fillStyle = th.fg; c.fillRect(r.x + r.w - 22, r.y + r.h - 24, 9, 14); }
  c.restore();
}

// ---------- Nixie array ----------
// IN-18 style tubes, built once as sprites: a glass envelope with a domed top and pinch-off tip,
// the stack of ten unlit wire cathodes one behind another, a single thin neon-orange numeral glowing
// among them (with the faint violet mercury haze), the anode mesh in front, and glass reflections.
// Numerals are single-stroke wire shapes, not a font. Unit box: 1 wide × 1.8 tall.
function glyph(c, d) {
  c.beginPath();
  switch (d) {
    case 0: c.moveTo(0.92, 0.9); c.ellipse(0.5, 0.9, 0.42, 0.86, 0, 0, 6.2832); break;
    case 1: c.moveTo(0.3, 0.4); c.lineTo(0.56, 0.04); c.lineTo(0.56, 1.76); break;
    case 2: c.moveTo(0.1, 0.5); c.bezierCurveTo(0.1, -0.1, 0.92, -0.1, 0.9, 0.5); c.bezierCurveTo(0.88, 0.9, 0.3, 1.2, 0.08, 1.76); c.lineTo(0.94, 1.76); break;
    case 3: c.moveTo(0.1, 0.04); c.lineTo(0.9, 0.04); c.lineTo(0.45, 0.72); c.bezierCurveTo(1.05, 0.72, 1.05, 1.78, 0.48, 1.78); c.bezierCurveTo(0.25, 1.78, 0.1, 1.62, 0.06, 1.45); break;
    case 4: c.moveTo(0.7, 1.76); c.lineTo(0.7, 0.04); c.lineTo(0.04, 1.24); c.lineTo(0.98, 1.24); break;
    case 5: c.moveTo(0.88, 0.04); c.lineTo(0.2, 0.04); c.lineTo(0.14, 0.78); c.bezierCurveTo(0.5, 0.55, 0.96, 0.8, 0.94, 1.2); c.bezierCurveTo(0.92, 1.7, 0.3, 1.95, 0.06, 1.5); break;
    case 6: c.moveTo(0.8, 0.04); c.bezierCurveTo(0.3, 0.4, 0.08, 0.9, 0.08, 1.25); c.ellipse(0.5, 1.25, 0.42, 0.52, 0, Math.PI, Math.PI * 3); break;
    case 7: c.moveTo(0.06, 0.04); c.lineTo(0.94, 0.04); c.lineTo(0.36, 1.76); break;
    case 8: c.moveTo(0.84, 0.46); c.ellipse(0.5, 0.46, 0.34, 0.42, 0, 0, 6.2832); c.moveTo(0.92, 1.32); c.ellipse(0.5, 1.32, 0.42, 0.46, 0, 0, 6.2832); break;
    default: c.moveTo(0.92, 0.55); c.ellipse(0.5, 0.55, 0.42, 0.52, 0, 0, 6.2832); c.moveTo(0.92, 0.55); c.bezierCurveTo(0.92, 0.95, 0.7, 1.4, 0.2, 1.76);
  }
}
// Nixie-style readout: the numerals themselves (single-stroke wire shapes glowing neon orange, with
// the other nine unlit cathodes faintly visible behind) on a dark recessed panel. No tubes.
let NX = null;
function buildNixie(cw, ch) {
  const S = 2, M = 14, gw = 30, gh = gw * 1.8, gx = (cw - gw) / 2, gy = (ch - gh) / 2;
  const mk = () => {
    const cv = document.createElement('canvas'); cv.width = (cw + M * 2) * S; cv.height = (ch + M * 2) * S;
    const c = cv.getContext('2d'); c.scale(S, S); c.translate(M, M); c.lineCap = 'round'; c.lineJoin = 'round';
    return [cv, c];
  };
  const wire = (c, d, dx, col, lw) => { c.save(); c.translate(gx + dx, gy); c.scale(gw, gw); c.strokeStyle = col; c.lineWidth = lw / gw; glyph(c, d); c.stroke(); c.restore(); };
  const [ghost, gc] = mk();
  [3, 8, 0, 9, 1, 6, 4, 7, 5, 2].forEach((d, i) => wire(gc, d, (i - 4.5) * 0.3, `rgba(150,96,62,${0.07 + i * 0.008})`, 0.9));
  const digits = [];
  for (let d = 0; d < 10; d++) {
    const [cv, c] = mk();
    c.shadowColor = '#ff3c0a'; c.shadowBlur = 9 * S; wire(c, d, 0, '#ff4d14', 3.4);
    c.shadowBlur = 3 * S; wire(c, d, 0, '#ff7a2e', 2.4);
    c.shadowBlur = 0; wire(c, d, 0, '#ffb070', 1.5); wire(c, d, 0, '#ffe9c4', 0.7);
    digits.push(cv);
  }
  const [dot, dc] = mk();
  dc.shadowColor = '#ff3c0a'; dc.shadowBlur = 7 * S; dc.fillStyle = '#ff8a3a'; dc.beginPath(); dc.arc(gx + gw + 5, gy + gh - 1, 2.2, 0, 7); dc.fill();
  dc.shadowBlur = 0; dc.fillStyle = '#ffe9c4'; dc.beginPath(); dc.arc(gx + gw + 5, gy + gh - 1, 1, 0, 7); dc.fill();
  return { S, M, ghost, digits, dot };
}
function drawNixies(c, g) {
  const groups = [
    { label: 'ВЫСОТА км · ALT', s: pad(g.body.alt, 3) },
    { label: 'УГЛ. СКОР. °/с · RATE', s: pad(Math.min(999, g.body.rateDeg * 10), 3), dot: 1 },
    { label: 'ТОПЛИВО % · PROP', s: pad(g.prop, 3) },
    { label: 'ГОД · YEAR', s: g.year.padStart(4, '0') },
  ];
  let x = 614, idx = 0; const y = 862, cw = 48, ch = 96;
  if (!NX) NX = buildNixie(cw, ch);
  const dw = NX.ghost.width / NX.S, dh = NX.ghost.height / NX.S;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  for (const gr of groups) {
    const gw = gr.s.length * cw;
    c.fillStyle = '#9fc9c2'; c.font = `600 13px ${FONT.gost}`; c.fillText(gr.label, x + gw / 2, y - 16);
    c.fillStyle = '#060303'; c.strokeStyle = '#2c3f3b'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(x - 5, y - 5, gw + 10, ch + 10, 5); c.fill(); c.stroke();
    for (let k = 0; k < gr.s.length; k++, idx++) {
      const tx = x + k * cw, p = g.nixie[idx], ox = tx - NX.M, oy = y - NX.M;
      c.drawImage(NX.ghost, ox, oy, dw, dh);
      if (p >= 1 || (p > 0 && Math.random() < p)) {
        c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.9 + Math.random() * 0.1;
        c.drawImage(NX.digits[+gr.s[k]] || NX.digits[0], ox, oy, dw, dh);
        if (gr.dot === k) c.drawImage(NX.dot, ox, oy, dw, dh);
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      }
    }
    x += gw + 20;
  }
  c.textAlign = 'left';
}

// ---------- lamp panel ----------
function drawPanel(c, g) {
  const x0 = 1346, y0 = 800, blink = Math.sin(g.time * 12) > 0;
  c.textBaseline = 'alphabetic';
  for (let i = 0; i < 3; i++) {
    const x = x0 + i * 82, on = g.phase === i;
    c.fillStyle = on ? PHASE[i].col : '#101a19'; c.strokeStyle = '#3d6661'; c.lineWidth = 2;
    if (on) { c.shadowColor = PHASE[i].col; c.shadowBlur = 18; }
    c.beginPath(); c.roundRect(x, y0, 70, 70, 8); c.fill(); c.shadowBlur = 0; c.stroke();
    c.fillStyle = on ? '#000' : PHASE[i].col; c.font = `700 34px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(PHASE[i].name, x + 35, y0 + 42);
    c.font = `600 12px ${FONT.gost}`; c.fillText(`[${i + 1}]`, x + 35, y0 + 62);
  }
  c.textAlign = 'left'; c.fillStyle = '#9fc9c2'; c.font = `600 13px ${FONT.gost}`;
  const seg = (y, label, v, colOn) => {
    c.fillStyle = '#9fc9c2'; c.fillText(label, 1610, y - 6);
    for (let i = 0; i < 14; i++) { c.fillStyle = i < Math.round(v * 14) ? colOn : '#0f1a19'; c.fillRect(1610 + i * 20, y, 16, 14); }
  };
  seg(814, 'КОРПУС · HULL', g.hull / 100, g.hull < 35 ? '#ff5533' : '#aaffcc');
  seg(856, 'КОНДЕНСАТОР ЛУЧА · BEAM CAP', g.charge, '#ffd27a');
  const lamps = [
    [g.sas ? 'ОСЬ · ALIGN' : 'СТАБ · STAB', g.mode === 'play', g.sas ? '#ffffff' : '#aaffcc'],
    ['РСУ · RCS', g.rcs.some((v) => v !== 0), '#ffd27a'],
    ['ТРЕВОГА · ALARM', (g.body.rateDeg > 110 || g.body.alt < 320 || g.hull < 30) && blink && g.mode === 'play', '#ff5533'],
    [g.theme === 'cold' ? 'TAPE LOOP' : 'ЦУП · 200 OK', g.theme === 'cold' ? blink : true, g.theme === 'cold' ? '#8a9a98' : '#aaffcc'],
  ];
  lamps.forEach(([label, on, col], i) => {
    const x = x0 + i * 136, y = 896;
    c.fillStyle = on ? col : '#101a19'; c.strokeStyle = '#3d6661';
    if (on) { c.shadowColor = col; c.shadowBlur = 14; }
    c.beginPath(); c.roundRect(x, y, 124, 38, 5); c.fill(); c.shadowBlur = 0; c.stroke();
    c.fillStyle = on ? '#000' : '#48706a'; c.font = `700 13px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(label, x + 62, y + 24);
  });
  c.textAlign = 'left'; c.fillStyle = '#7fa8a1'; c.font = `600 13px ${FONT.gost}`;
  c.fillText('W/S ТАНГАЖ·PITCH   A/D РЫСКАНИЕ·YAW   Q/E КРЕН·ROLL   SHIFT ОСЬ·ALIGN   ↑/↓ ТЯГА·THR', x0, 964);
  c.fillText('ЛКМ·LMB ПЕРЕХВАТЧИК·INTERCEPT   ПКМ·RMB-DRAG СИНУС-ЛУЧ·SINE BEAM', x0, 986);
  c.fillText('ПРОБЕЛ·SPACE + W/A/S/D СДВИГ·DODGE   1/2/3 ФАЗА   ESC SKIP   R RESTART   N/B DEBUG', x0, 1008);
  c.fillStyle = '#48706a'; c.fillText(g.trackName ? '♪ ' + g.trackName : '♪ drop .mp3 / .ogg — перетащите файл для замены трека', x0, 1036);
}

export function drawCockpit(c, g) {
  if (!bezel) bezel = buildBezel();
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.drawImage(bezel, 0, 0);
  drawMain(c, g);
  if (g.dockCam) drawDockCam(c, g); else drawCam(c, g, -1);
  drawCam(c, g, 1);
  drawAvatarMon(c, g);
  drawScope(c, g);
  drawComms(c, g);
  drawNixies(c, g);
  drawPanel(c, g);
}
