// A page of the story told plainly: a poster-like picture on the left, and on the right Vostok's own account of the
// watch, one sentence at a time. ENTER / click: finish the sentence, then the next one; after the last, the page turns.
import { W, H, FONT } from '../config.js';
import { TALES } from '../game/story/tales.js';
import { drawSat } from './SatArt.js';

const K = '#0b0706', CR = '#e9dcc0', RD = '#d8321c', AM = '#ffc878', DIM = 'rgba(233,220,192,0.5)';
const hs = (i, k) => { const h = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return h - Math.floor(h); };
function wrap(c, text, maxW) { const out = []; let line = ''; for (const ch of text) { if (c.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch; } if (line) out.push(line); return out; }
const disc = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const sat = (c, x, y, s, t, o = {}) => drawSat(c, x, y, s, { t, line: CR, accent: AM, panel: '#1d2a4a', body: '#2a211c', ...o });

// ---- the pictures: flat shapes, three colours and black, like a poster pasted on the bulkhead ----
function art(c, kind, x, y, w, h, t) {
  const cx = x + w / 2, cy = y + h / 2;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = '#0d0a10'; c.fillRect(x, y, w, h);
  for (let i = 0; i < 120; i++) { const f = hs(i, 1), tw = 0.6 + 0.4 * Math.sin(t * (1 + f * 2) + i); c.fillStyle = `rgba(233,220,192,${(0.12 + 0.6 * f * f) * tw})`; c.fillRect(x + hs(i, 2) * w, y + hs(i, 3) * h, 1 + 2 * f, 1 + 2 * f); }
  const earth = (lit) => { const er = w * 1.25, ey = y + h + er - 150; disc(c, cx, ey, er + 10, lit ? 'rgba(159,216,255,0.25)' : 'rgba(159,216,255,0.07)'); disc(c, cx, ey, er, lit ? '#2f6f9c' : '#0a1016'); return [er, ey]; };
  const rays = (sx, sy, col) => { c.fillStyle = col; for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283 + t * 0.05; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + Math.cos(a - 0.05) * 1400, sy + Math.sin(a - 0.05) * 1400); c.lineTo(sx + Math.cos(a + 0.05) * 1400, sy + Math.sin(a + 0.05) * 1400); c.closePath(); c.fill(); } };
  const big = (txt, px, py, size, col, font = FONT.imp) => { c.font = `400 ${size}px ${font}`; c.fillStyle = col; c.textAlign = 'center'; c.fillText(txt, px, py); };
  if (kind === 'station') {
    rays(x + w * 0.82, y + h * 0.2, 'rgba(216,50,28,0.2)'); disc(c, x + w * 0.82, y + h * 0.2, 96, RD); earth(true);
    sat(c, cx - 40, cy - 30 + Math.sin(t * 0.8) * 8, 58, t, { roll: -0.12 });
    big('06:00', x + 150, y + 110, 84, CR);
  } else if (kind === 'alice') {
    const fl = Math.max(0, Math.sin(t * 1.6)) ** 6; rays(cx, cy - 20, `rgba(255,255,255,${0.05 + 0.22 * fl})`);
    sat(c, cx, cy - 20, 62, t, { variant: 'intruder', line: '#ffffff', accent: '#ffffff', body: '#d8d2c4', panel: '#30405e', flash: fl > 0.8 });
    big('584 400', cx, y + h - 70, 120, RD); big('单位：——', cx, y + h - 26, 30, DIM, FONT.gost);
  } else if (kind === 'star') {
    c.strokeStyle = 'rgba(233,220,192,0.13)'; c.lineWidth = 1; c.beginPath(); for (let i = 1; i < 10; i++) { c.moveTo(x + i * w / 10, y); c.lineTo(x + i * w / 10, y + h); c.moveTo(x, y + i * h / 8); c.lineTo(x + w, y + i * h / 8); } c.stroke();
    const ax = cx - 120, ay = cy + 30, bx = cx + 120, by = cy - 50;
    c.strokeStyle = CR; c.lineWidth = 2; c.setLineDash([8, 8]); c.beginPath(); c.arc(ax, ay, 44, 0, 7); c.moveTo(ax - 70, ay); c.lineTo(ax + 70, ay); c.moveTo(ax, ay - 70); c.lineTo(ax, ay + 70); c.stroke(); c.setLineDash([]);
    c.strokeStyle = RD; c.lineWidth = 4; c.beginPath(); c.moveTo(ax + 50, ay - 16); c.lineTo(bx - 34, by + 12); c.stroke();
    disc(c, bx, by, 34 + 6 * Math.sin(t * 3), 'rgba(255,200,120,0.25)'); disc(c, bx, by, 15, '#ffffff');
    big('星表上的位置', ax, ay + 110, 26, DIM, FONT.gost); big('它实际在这儿', bx, by - 60, 26, AM, FONT.gost); big('0.29°', cx, y + h - 60, 120, RD);
  } else if (kind === 'swarm') {
    sat(c, cx, cy - 30, 40, t, { variant: 'intruder', line: '#ffd0a0', accent: RD });
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + t * 0.25, r = 190 + 46 * Math.sin(i * 2.1 + t); disc(c, cx + Math.cos(a) * r * 1.5, cy - 30 + Math.sin(a) * r * 0.75, 7, i % 3 ? CR : RD); }
    c.strokeStyle = 'rgba(216,50,28,0.55)'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { const r = 80 + ((t * 60 + i * 90) % 360); c.globalAlpha = 1 - r / 440; c.beginPath(); c.arc(cx, cy - 30, r, 0, 7); c.stroke(); } c.globalAlpha = 1;
    big('№ 4 114', cx, y + h - 80, 110, RD); big('回执无效', cx, y + h - 30, 34, CR, FONT.gost);
  } else if (kind === 'type') {
    for (const [dx, rot, hd, col] of [[-150, -0.07, 'ЦУП · 地面', CR], [150, 0.06, 'VESPER · 敌方', '#d9c9ff']]) {
      c.save(); c.translate(cx + dx, cy - 10); c.rotate(rot); c.fillStyle = '#e9dcc0'; c.fillRect(-130, -200, 260, 380); c.fillStyle = K; c.fillRect(-130, -200, 260, 46);
      c.font = `700 22px ${FONT.gost}`; c.fillStyle = col; c.textAlign = 'center'; c.fillText(hd, 0, -168);
      c.fillStyle = '#3a2e26'; for (let i = 0; i < 9; i++) c.fillRect(-100, -130 + i * 30, [200, 170, 190, 120, 200, 180, 150, 200, 90][i], 8);
      c.fillStyle = RD; c.fillRect(20, 130, 80, 8); c.restore(); }
    big('=', cx, cy + 20, 150, RD);
  } else if (kind === 'drafts') {
    for (let i = 0; i < 40; i++) { const gx = x + 70 + (i % 8) * 84, gy = y + 60 + (i / 8 | 0) * 84, on = (t * 6 | 0) % 40 >= i; c.fillStyle = on ? '#10182c' : '#0c0d14'; c.fillRect(gx, gy, 70, 70); c.strokeStyle = 'rgba(233,220,192,0.3)'; c.lineWidth = 1; c.strokeRect(gx, gy, 70, 70); if (on) { disc(c, gx + 20 + hs(i, 5) * 34, gy + 20 + hs(i, 6) * 34, 3, '#ffffff'); disc(c, gx + 12 + hs(i, 7) * 46, gy + 12 + hs(i, 8) * 46, 1.5, CR); } }
    big('4 116', cx - 120, y + h - 70, 110, RD); big('★★★★★', cx + 200, y + h - 84, 54, AM, FONT.gost); big('收件人 0417：无回信', cx + 200, y + h - 36, 26, DIM, FONT.gost);
  } else if (kind === 'night') {
    const [er, ey] = earth(false);
    for (let i = 0; i < 9; i++) { const a = -1.9 + hs(i, 9) * 0.7, r = er - 20 - hs(i, 4) * 90; disc(c, cx + Math.cos(a) * r, ey + Math.sin(a) * r, 2.5, `rgba(255,200,120,${0.4 + 0.5 * Math.sin(t * 2 + i)})`); }
    sat(c, cx + 150, y + 170, 34, t, { roll: 0.2 }); big('3%', x + 190, y + 200, 170, RD); big('下面的灯', x + 190, y + 250, 30, DIM, FONT.gost);
  } else if (kind === 'vesper') {
    rays(cx, cy - 40, 'rgba(154,134,255,0.10)');
    sat(c, cx, cy - 20, 66, t, { variant: 'rival', line: '#c9b3ff', accent: '#ffffff', panel: '#1c1840', body: '#1c1433' });
    big('91 ≠ 91', cx, y + h - 60, 110, '#c9b3ff');
  } else if (kind === 'years') {
    const y0 = cy + 30, xa = x + 90, xb = x + w - 90, k = Math.min(1, t / 9);
    c.strokeStyle = 'rgba(233,220,192,0.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(xa, y0); c.lineTo(xb, y0); c.stroke();
    c.strokeStyle = RD; c.lineWidth = 7; c.beginPath(); c.moveTo(xa, y0); c.lineTo(xa + (xb - xa) * k, y0); c.stroke();
    for (let i = 0; i <= 10; i++) { const px = xa + (xb - xa) * i / 10; c.fillStyle = i / 10 <= k ? CR : 'rgba(233,220,192,0.3)'; c.fillRect(px - 1.5, y0 - (i % 5 ? 12 : 26), 3, i % 5 ? 24 : 52); }
    big('1991', xa + 60, y0 - 60, 80, CR); big('2091', xb - 60, y0 - 60, 80, k >= 1 ? '#ffffff' : 'rgba(233,220,192,0.3)');
    big('开战', xa + 60, y0 + 70, 28, DIM, FONT.gost); big('城市都灭了', xa + (xb - xa) * 0.2, y0 + 110, 28, k > 0.2 ? RD : 'rgba(0,0,0,0)', FONT.gost); big('最后的人教机器说话', cx + 30, y0 + 70, 28, k > 0.5 ? DIM : 'rgba(0,0,0,0)', FONT.gost); big('我们被唤醒', xa + (xb - xa) * 0.89, y0 + 110, 28, k > 0.89 ? AM : 'rgba(0,0,0,0)', FONT.gost);
    big('YY', cx - 90, y + 150, 150, RD); big('→ YYYY', cx + 150, y + 150, 100, k >= 1 ? '#ffffff' : 'rgba(233,220,192,0.25)');
  } else if (kind === 'outward') {
    for (let i = 0; i < 80; i++) { const a = hs(i, 11) * 6.283, r = ((hs(i, 12) + t * (0.05 + hs(i, 13) * 0.1)) % 1), rr = r * r * 700; c.strokeStyle = `rgba(233,220,192,${0.6 * r})`; c.lineWidth = 1 + 2 * r; c.beginPath(); c.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7); c.lineTo(cx + Math.cos(a) * (rr + 30 * r), cy + Math.sin(a) * (rr + 30 * r) * 0.7); c.stroke(); }
    disc(c, x + 130, y + h - 110, 54, '#2f6f9c'); disc(c, x + 196, y + h - 150, 13, '#cfc8b8');
    disc(c, x + w - 150, y + 150, 76, '#c89a6a'); c.fillStyle = '#a06a48'; for (const dy of [-34, -6, 26]) c.fillRect(x + w - 222, y + 150 + dy, 144, 10); disc(c, x + w - 126, y + 172, 13, RD);
    sat(c, cx - 20, cy + 10, 44, t, { roll: -0.5 }); sat(c, cx + 96, cy + 60, 30, t + 2, { variant: 'rival', line: '#c9b3ff', accent: '#ffffff', panel: '#1c1840', body: '#1c1433', roll: -0.5 });
  }
  c.restore();
  c.strokeStyle = CR; c.lineWidth = 4; c.strokeRect(x, y, w, h); c.fillStyle = RD; c.fillRect(x, y + h + 10, w, 10);
}

export function taleScene(g, { k }) {
  const TL = TALES[k]; let now = 0, i = 0, t0 = 0.6, spoke = -1; const CPS = 34;
  const speak = () => { if (TL.ru && g.voice && spoke !== i) { spoke = i; g.voice.say(TL.ru[i], 'vostok'); } }, hush = () => { if (g.voice) g.voice.stop(); };
  const shown = () => Math.max(0, Math.floor((now - t0) * CPS));
  const step = () => {
    if (now < 0.5) return;
    if (shown() < TL.lines[i].length) { t0 = now - TL.lines[i].length / CPS; return; }
    if (i < TL.lines.length - 1) { i++; t0 = now; g.audio.tick(); } else { hush(); g.audio.relay(false); sc.dur = now; }
  };
  const sc = {
    dur: 1e9, fullUntil: 1e9, vn: true, events: [{ t: 0, fn: () => g.audio.relay(true), sfx: true }],
    update(t) { const was = shown(); now = t; if (now >= t0) speak(); if (!TL.ru && shown() > was && shown() <= TL.lines[i].length && shown() % 3 === 0) g.audio.tick(); },
    key(code) { if (code === 'Enter' || code === 'Space') { step(); return true; } if (code === 'Escape') { hush(); g.audio.relay(false); sc.dur = now; return true; } return false; },
    mouse(btn, down) { if (down) step(); },
    draw(c, t) {
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic'; c.fillStyle = K; c.fillRect(0, 0, W, H);
      c.fillStyle = RD; c.fillRect(0, 40, W, 12);
      c.font = `700 30px ${FONT.gost}`; c.fillStyle = AM; c.textAlign = 'left'; c.fillText('东方的值班记录', 90, 122);
      c.font = `700 58px ${FONT.gost}`; c.fillStyle = '#ffffff'; c.fillText(TL.title, 90, 196);
      art(c, TL.art, 90, 240, 800, 640, t);
      const X = 960, MW = 860; let y = 290; c.textAlign = 'left';
      TL.lines.forEach((ln, n) => {
        if (n > i) return;
        const cur = n === i, txt = cur ? ln.slice(0, shown()) : ln, size = TL.lines.length > 5 ? 29 : 33;
        c.font = `${cur ? 600 : 500} ${size}px ${FONT.gost}`; c.fillStyle = cur ? '#ffffff' : 'rgba(233,220,192,0.6)';
        if (cur) { c.fillStyle = RD; c.fillRect(X - 26, y - size + 6, 8, size); c.fillStyle = '#ffffff'; }
        for (const w of wrap(c, txt, MW)) { c.fillText(w, X, y); y += size + 13; }
        y += TL.lines.length > 5 ? 14 : 24;
      });
      if (shown() >= TL.lines[i].length && Math.sin(t * 5) > -0.3) { c.font = `700 28px ${FONT.gost}`; c.fillStyle = AM; c.textAlign = 'right'; c.fillText(i < TL.lines.length - 1 ? '回车或点击 · 往下' : '回车或点击 · 翻页', W - 70, H - 76); }
      c.font = `500 22px ${FONT.gost}`; c.fillStyle = DIM; c.textAlign = 'left'; c.fillText(`${i + 1} / ${TL.lines.length}`, 960, H - 76);
      c.fillStyle = RD; c.fillRect(0, H - 52, W, 12);
      c.textAlign = 'left'; c.restore();
    },
  };
  sc.end = hush;
  return sc;
}
