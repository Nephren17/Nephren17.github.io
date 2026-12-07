// Animated "how it works" panels shown inside story scenes: each one loops a tiny schematic of one
// mechanic, with the keys involved and a one-line rule in Chinese. Plus the ship structure diagram.
import { FONT, PHASE } from '../config.js';
import { drawSat, drawArm } from './SatArt.js';
import { sprite } from './Sprites.js';

const CR = '#e9dcc0', RD = '#d8321c', AM = '#ffc878', DIM = 'rgba(233,220,192,0.35)';
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const eo = (k) => 1 - Math.pow(1 - clamp(k), 3);

function key(c, x, y, label, on, w = 54) {
  c.fillStyle = on ? AM : 'rgba(0,0,0,0.5)'; c.strokeStyle = on ? AM : DIM; c.lineWidth = 2;
  c.beginPath(); c.roundRect(x, y, w, 50, 7); c.fill(); c.stroke();
  c.fillStyle = on ? '#0b0706' : CR; c.font = `700 ${label.length > 2 ? 17 : 24}px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(label, x + w / 2, y + 33);
}
function mouse(c, x, y, btn) {   // btn: 0 none, 1 left, 2 right
  c.strokeStyle = CR; c.lineWidth = 2.5; c.beginPath(); c.roundRect(x - 24, y - 36, 48, 72, 22); c.stroke();
  c.beginPath(); c.moveTo(x, y - 36); c.lineTo(x, y - 6); c.moveTo(x - 24, y - 6); c.lineTo(x + 24, y - 6); c.stroke();
  if (btn) { c.fillStyle = AM; c.beginPath(); c.roundRect(btn === 1 ? x - 22 : x + 2, y - 34, 20, 26, btn === 1 ? [20, 0, 0, 0] : [0, 20, 0, 0]); c.fill(); }
}
function diamond(c, x, y, s, col, fill) { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.65, y); c.lineTo(x, y + s); c.lineTo(x - s * 0.65, y); c.closePath(); c.strokeStyle = col; c.fillStyle = col; fill ? c.fill() : c.stroke(); }
function shipTop(c, x, y, ang, col = CR) { c.save(); c.translate(x, y); c.rotate(ang); c.fillStyle = col; c.beginPath(); c.moveTo(0, -20); c.lineTo(13, 14); c.lineTo(0, 6); c.lineTo(-13, 14); c.closePath(); c.fill(); c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(-34, 2); c.lineTo(-14, 2); c.moveTo(14, 2); c.lineTo(34, 2); c.stroke(); c.restore(); }
function boom(c, x, y, k) { c.strokeStyle = AM; c.lineWidth = 3; c.globalAlpha = 1 - k; c.beginPath(); c.arc(x, y, 10 + k * 46, 0, 7); c.stroke(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, 16 * (1 - k), 0, 7); c.fill(); c.globalAlpha = 1; }

const DEMOS = {
  fire: { title: '开火', rule: '准星靠近目标，点左键。圆环充满才能再打。', draw(c, w, h, t) {
    const u = (t % 3) / 3, tx = w * 0.62, ty = h * 0.34, cxx = w * 0.3 + (tx - 34 - w * 0.3) * eo(u * 2.2), cyy = h * 0.72 + (ty + 26 - h * 0.72) * eo(u * 2.2);
    if (u < 0.78) diamond(c, tx, ty, 20, RD, true);
    c.strokeStyle = DIM; c.setLineDash([6, 6]); c.beginPath(); c.arc(tx, ty, 44, 0, 7); c.stroke(); c.setLineDash([]);
    c.strokeStyle = AM; c.lineWidth = 2.5; c.beginPath(); c.arc(cxx, cyy, 15, 0, 7); c.moveTo(cxx - 28, cyy); c.lineTo(cxx - 8, cyy); c.moveTo(cxx + 8, cyy); c.lineTo(cxx + 28, cyy); c.stroke();
    if (u > 0.5 && u < 0.78) { const k = (u - 0.5) / 0.28; c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.5, h * 0.98); c.lineTo(w * 0.5 + (tx - w * 0.5) * k, h * 0.98 + (ty - h * 0.98) * k); c.stroke(); }
    if (u >= 0.78) boom(c, tx, ty, (u - 0.78) / 0.22);
    mouse(c, w * 0.12, h * 0.42, u > 0.46 && u < 0.6 ? 1 : 0);
  } },
  steer: { title: '转向 = 躲避', rule: '机头指哪，船飞哪。提前三秒转开。', draw(c, w, h, t) {
    const u = (t % 4) / 4, turn = clamp((u - 0.22) / 0.2), ang = turn * 0.6, sx = w * 0.5 + eo((u - 0.3) / 0.6) * w * 0.2, sy = h * 0.8;
    c.strokeStyle = DIM; c.setLineDash([6, 8]); c.beginPath(); c.moveTo(w * 0.5, 10); c.lineTo(w * 0.5, h - 4); c.stroke(); c.setLineDash([]);
    const my = h * 0.06 + u * h * 0.9;
    c.strokeStyle = RD; c.lineWidth = 2; c.globalAlpha = 0.5; c.beginPath(); c.moveTo(w * 0.5, 10); c.lineTo(w * 0.5, my); c.stroke(); c.globalAlpha = 1;
    diamond(c, w * 0.5, my, 13, RD, true);
    shipTop(c, sx, sy, ang);
    const kx = w * 0.08, ky = h * 0.3;
    key(c, kx + 58, ky, 'W', false); key(c, kx, ky + 56, 'A', false); key(c, kx + 58, ky + 56, 'S', false); key(c, kx + 116, ky + 56, 'D', u > 0.22 && u < 0.5);
    if (u > 0.82) { c.fillStyle = AM; c.font = `700 22px ${FONT.gost}`; c.textAlign = 'center'; c.fillText('躲开了', sx, sy - 40); }
  } },
  shift: { title: '回到航线', rule: '被炸歪了就按住 SHIFT。', draw(c, w, h, t) {
    const u = (t % 3.4) / 3.4, k = eo((u - 0.3) / 0.5), sx = w * 0.5 + (1 - k) * w * 0.2, ang = (1 - k) * 0.7;
    c.strokeStyle = DIM; c.setLineDash([6, 8]); c.beginPath(); c.moveTo(w * 0.5, 10); c.lineTo(w * 0.5, h - 4); c.stroke(); c.setLineDash([]);
    c.strokeStyle = DIM; c.beginPath(); c.moveTo(w * 0.24, 10); c.lineTo(w * 0.24, h); c.moveTo(w * 0.76, 10); c.lineTo(w * 0.76, h); c.stroke();
    shipTop(c, sx, h * 0.6, ang);
    key(c, w * 0.06, h * 0.42, 'SHIFT', u > 0.3 && u < 0.85, 96);
  } },
  phase: { title: '护盾相位', rule: '有色环：先按同色的数字键，再打。', draw(c, w, h, t) {
    const step = Math.floor(t / 1.3) % 3, u = (t % 1.3) / 1.3, tx = w * 0.62, ty = h * 0.42, col = PHASE[step].col;
    c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.arc(tx, ty, 38, 0, 7); c.stroke();
    if (u < 0.75) diamond(c, tx, ty, 18, CR, true); else boom(c, tx, ty, (u - 0.75) / 0.25);
    c.fillStyle = col; c.font = `700 24px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(PHASE[step].name, tx, ty - 52);
    for (let i = 0; i < 3; i++) { const on = i === step && u > 0.25; key(c, w * 0.1 + i * 62, h * 0.36, String(i + 1), on); c.fillStyle = PHASE[i].col; c.fillRect(w * 0.1 + i * 62 + 6, h * 0.36 + 58, 42, 6); }
  } },
  tune: { title: '调波形', rule: '按住右键，左右、前后移动鼠标，让白线盖住粗线。', draw(c, w, h, t) {
    const u = (t % 4.4) / 4.4, k = eo((u - 0.12) / 0.55), tf = 3.2, ta = 52, f = 1.2 + (tf - 1.2) * k, a = 16 + (ta - 16) * k, done = u > 0.8;
    const x0 = w * 0.24, ww = w * 0.72, mid = h * 0.46, ph = t * 3;
    c.strokeStyle = DIM; c.lineWidth = 1.5; c.strokeRect(x0, mid - 74, ww, 148);
    const wave = (ff, aa, col, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (let x = 0; x <= ww; x += 4) { const y = mid + aa * Math.sin(6.2832 * ff * x / ww + ph); x ? c.lineTo(x0 + x, y) : c.moveTo(x0, y); } c.stroke(); };
    wave(tf, ta, done ? '#ffffff' : AM, 7); if (!done) wave(f, a, '#ffffff', 2.5);
    c.fillStyle = done ? '#ffffff' : DIM; c.fillRect(x0, mid + 84, ww * (done ? 1 : clamp((u - 0.62) / 0.18)), 10);
    const mx = w * 0.07 + k * w * 0.07, my = h * 0.62 - k * h * 0.26;
    mouse(c, mx, my, done ? 0 : 2);
    c.strokeStyle = DIM; c.lineWidth = 2; c.beginPath(); c.moveTo(w * 0.04, h * 0.88); c.lineTo(w * 0.19, h * 0.88); c.moveTo(w * 0.02, h * 0.2); c.lineTo(w * 0.02, h * 0.78); c.stroke();
    c.fillStyle = CR; c.font = `600 17px ${FONT.gost}`; c.textAlign = 'center'; c.fillText('频率', w * 0.115, h * 0.96); c.save(); c.translate(w * 0.05, h * 0.5); c.rotate(-Math.PI / 2); c.fillText('振幅', 0, 0); c.restore();
    if (done) { c.fillStyle = '#ffffff'; c.font = `700 24px ${FONT.gost}`; c.fillText('重合 · 锁定', x0 + ww / 2, mid - 86); }
  } },
  thrust: { title: '油门', rule: '按住 SHIFT 加油门，CTRL 收油门。50% 保持高度。', draw(c, w, h, t) {
    const g2 = Math.floor(t / 1.4) % 4, names = ['慢速', '巡航', '全速', '加力'], dy = [18, 0, -14, -28][g2];
    for (let i = 0; i < 4; i++) { c.strokeStyle = DIM; c.lineWidth = 2; c.strokeRect(w * 0.14, h * 0.62 - i * 40, 70 + i * 18, 30); if (i <= g2) { c.fillStyle = i === 0 && g2 === 0 ? RD : AM; c.fillRect(w * 0.14 + 3, h * 0.62 - i * 40 + 3, 64 + i * 18, 24); } }
    c.fillStyle = CR; c.font = `700 26px ${FONT.gost}`; c.textAlign = 'left'; c.fillText(names[g2], w * 0.14, h * 0.78);
    c.strokeStyle = DIM; c.beginPath(); c.arc(w * 0.62, h * 2.3, h * 1.75, 0, 7); c.stroke();
    shipTop(c, w * 0.62, h * 0.4 + dy, Math.PI / 2);
    c.fillStyle = g2 === 0 ? RD : AM; c.font = `700 22px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(g2 === 0 ? '高度 ↓' : g2 === 1 ? '高度 —' : '高度 ↑', w * 0.62, h * 0.2);
    key(c, w * 0.78, h * 0.26, 'SHIFT', g2 > 1, 104); key(c, w * 0.78, h * 0.26 + 60, 'CTRL', g2 === 0, 104);
  } },
  salvage: { title: '靠近并抓取', rule: '机头对准它才会靠近。到 20 米松手：智能跟随。杂物：小的打，大的躲。抓取时：打掉飞来的碎片，被撞就脱手。', draw(c, w, h, t) {
    const u = (t % 5) / 5, k = eo(u / 0.5), dist = 300 + (14 - 300) * k, wx = w * 0.3 + (1 - k) * w * 0.58 + 60, wy = h * 0.42;
    shipTop(c, w * 0.3, wy, Math.PI / 2);
    c.save(); c.translate(wx, wy); c.rotate(t * 0.6); c.strokeStyle = CR; c.fillStyle = '#2a2f33'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-20, -6); c.lineTo(-4, -18); c.lineTo(19, -9); c.lineTo(9, 7); c.lineTo(21, 17); c.lineTo(-10, 15); c.closePath(); c.fill(); c.stroke(); c.restore();
    c.fillStyle = u > 0.5 ? '#ffffff' : AM; c.font = `700 24px ${FONT.mono}`; c.textAlign = 'center'; c.fillText(`${dist.toFixed(0)} m`, (w * 0.3 + wx) / 2, wy - 40);
    c.strokeStyle = DIM; c.setLineDash([5, 6]); c.beginPath(); c.moveTo(w * 0.3 + 30, wy); c.lineTo(wx - 26, wy); c.stroke(); c.setLineDash([]);
    if (u > 0.55) { const a = eo((u - 0.55) / 0.3); c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.beginPath(); c.moveTo(w * 0.3 + 10, wy + 12); c.lineTo(w * 0.3 + 10 + (wx - w * 0.3 - 30) * a * 0.5, wy + 12 + 40 * Math.sin(a * Math.PI)); c.lineTo(w * 0.3 + 10 + (wx - w * 0.3 - 30) * a, wy + 6); c.stroke(); }
    key(c, w * 0.04, h * 0.62, 'SHIFT', u < 0.42, 96); c.fillStyle = CR; c.font = `600 18px ${FONT.gost}`; c.textAlign = 'left'; c.fillText(u < 0.42 ? '靠近' : u < 0.55 ? '自动停住' : '机械臂抓取', w * 0.04 + 110, h * 0.62 + 32);
  } },
  dock: { title: '对接', rule: 'W/A/S/D 让十字重合，Q/E 让横杠平行。', draw(c, w, h, t) {
    const u = (t % 4.5) / 4.5, k = eo(u * 1.5), ox = (1 - k) * 90, oy = (1 - k) * -40, roll = (1 - k) * 0.9, cx = w * 0.56, cy = h * 0.45;
    c.strokeStyle = DIM; c.lineWidth = 2; c.beginPath(); c.moveTo(cx - 150, cy); c.lineTo(cx + 150, cy); c.moveTo(cx, cy - 100); c.lineTo(cx, cy + 100); c.stroke(); c.beginPath(); c.arc(cx, cy, 34, 0, 7); c.stroke();
    c.save(); c.translate(cx + ox, cy + oy); c.rotate(roll); c.strokeStyle = k > 0.97 ? '#ffffff' : '#c9b3ff'; c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, 40 + k * 26, 0, 7); c.moveTo(-90, 0); c.lineTo(90, 0); c.moveTo(0, -70); c.lineTo(0, 50); c.moveTo(-14, -70); c.lineTo(14, -70); c.stroke(); c.restore();
    key(c, w * 0.06, h * 0.3, 'Q', u > 0.2 && u < 0.5); key(c, w * 0.06 + 60, h * 0.3, 'E', false);
    if (k > 0.97) { c.fillStyle = '#ffffff'; c.font = `700 24px ${FONT.gost}`; c.textAlign = 'center'; c.fillText('对正 · 自动靠近', cx, cy + 130); }
  } },
  goal: { title: '这一班怎么算赢', rule: '', draw(c, w, h, t) {
    const rows = [[AM, '过关', '完成屏幕顶上那一条目标'], [RD, '失败', '船体归零'], [RD, '失败', '自旋超过 200°/s'], [RD, '失败', '高度低于 120 km']];
    rows.forEach(([col, tag, txt], i) => {
      const y = 30 + i * 62, k = eo(t * 2 - i * 0.5); if (k <= 0) return;
      c.globalAlpha = k; c.fillStyle = col; c.fillRect(20 + (1 - k) * 60, y, 86, 40);
      c.fillStyle = '#0b0706'; c.font = `700 22px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(tag, 63 + (1 - k) * 60, y + 28);
      c.fillStyle = CR; c.textAlign = 'left'; c.font = `500 23px ${FONT.gost}`; c.fillText(txt, 124 + (1 - k) * 60, y + 28); c.globalAlpha = 1;
    });
    c.fillStyle = DIM; c.font = `500 18px ${FONT.gost}`; c.textAlign = 'left'; c.fillText('俄文只是装饰，不用看。', 20, h - 14);
  } },
  blueprint: { title: '结构图 · 三个进程，一条船', rule: '', draw(c, w, h, t) {
    c.strokeStyle = 'rgba(233,220,192,0.10)'; c.lineWidth = 1; c.beginPath();
    for (let x = 0; x <= w; x += 30) { c.moveTo(x, 0); c.lineTo(x, h); } for (let y = 0; y <= h; y += 30) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
    const cx = w * 0.5, cy = h * 0.5, im = sprite('ship');
    if (im) { const s = Math.min(w * 0.5, h * 0.92), k = s / Math.max(im.naturalWidth, im.naturalHeight); c.drawImage(im, cx - im.naturalWidth * k / 2, cy - im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); }
    else drawSat(c, cx, cy, h * 0.11, { t, line: CR, accent: AM, panel: '#16263a', body: '#20140c' });
    const calls = [
      [AM, '曙光 · 机械', ['发射管', '机械臂', '船体结构'], -1, -0.36, [0.115, 0.007]],
      ['#9fd6c9', '米拉 · 供电', ['太阳翼', '波束电容', '显像管电子枪'], 1, -0.30, [0.31, -0.03]],
      ['#ffffff', '你 · 导航', ['姿控喷口', '主发动机', '光学导引头'], -1, 0.12, [-0.21, 0.057]],
    ];
    calls.forEach(([col, name, items, sd, yy, anchor], i) => {
      const k = eo(t * 1.6 - i * 0.6); if (k <= 0) return;
      const ax = cx + anchor[0] * h, ay = cy + anchor[1] * h, bx = sd < 0 ? w * 0.03 : w * 0.73, by = cy + yy * h, bw = w * 0.24;
      c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(ax, ay, 6, 0, 7); c.stroke();
      const ex = sd < 0 ? bx + bw : bx, mx = ax + (ex - ax) * k;
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(mx, ay + (by + 16 - ay) * k); c.stroke();
      c.globalAlpha = k; c.fillStyle = col; c.fillRect(bx, by, bw, 34);
      c.fillStyle = '#0b0706'; c.font = `700 21px ${FONT.gost}`; c.textAlign = 'left'; c.fillText(name, bx + 10, by + 25);
      c.fillStyle = CR; c.font = `500 19px ${FONT.gost}`; items.forEach((it, n) => c.fillText('· ' + it, bx + 10, by + 62 + n * 26));
      c.globalAlpha = 1;
    });
    c.strokeStyle = DIM; c.lineWidth = 1.5; c.beginPath(); c.moveTo(w * 0.3, h - 20); c.lineTo(w * 0.7, h - 20); c.moveTo(w * 0.3, h - 26); c.lineTo(w * 0.3, h - 14); c.moveTo(w * 0.7, h - 26); c.lineTo(w * 0.7, h - 14); c.stroke();
    c.fillStyle = DIM; c.font = `14px ${FONT.mono}`; c.textAlign = 'center'; c.fillText('31.4 m', w * 0.5, h - 26);
  } },
};

// Draw demo `kind` in a panel at (x, y, w, h); `t` = seconds since it appeared.
export function drawDemo(c, kind, t, x, y, w, h) {
  const d = DEMOS[kind]; if (!d) return;
  const k = eo(t * 4), th = 46, rh = d.rule ? 62 : 0;
  c.save(); c.translate(x + w / 2, y + h / 2); c.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k); c.globalAlpha = clamp(t * 5); c.translate(-w / 2, -h / 2);
  c.fillStyle = 'rgba(11,7,6,0.95)'; c.fillRect(0, 0, w, h); c.strokeStyle = AM; c.lineWidth = 3; c.strokeRect(0, 0, w, h);
  c.fillStyle = AM; c.fillRect(0, 0, w, th); c.fillStyle = '#0b0706'; c.font = `700 26px ${FONT.gost}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(d.title, 18, 32);
  c.font = `700 15px ${FONT.gost}`; c.textAlign = 'right'; c.fillText('怎么玩', w - 16, 30);
  c.save(); c.beginPath(); c.rect(4, th + 2, w - 8, h - th - rh - 6); c.clip(); c.translate(4, th + 2); d.draw(c, w - 8, h - th - rh - 6, t); c.restore();
  if (d.rule) {
    c.fillStyle = 'rgba(233,220,192,0.10)'; c.fillRect(4, h - rh - 2, w - 8, rh - 2);
    c.fillStyle = '#fff1d6'; c.font = `500 20px ${FONT.gost}`; c.textAlign = 'left';
    let line = '', yy = h - rh + 24; for (const ch of d.rule) { if (c.measureText(line + ch).width > w - 40) { c.fillText(line, 18, yy); line = ch; yy += 25; } else line += ch; } c.fillText(line, 18, yy);
  }
  c.restore();
}
