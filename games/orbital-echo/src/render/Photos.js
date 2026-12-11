// 观测照片：下视相机和星敏感器拍到的东西。底图是真实影像（NASA / ESA 公有领域，出处见 docs/图片出处.md），
// 剧情里才有的东西（红圈、航图上的岸线、熄掉的灯）是叠在上面画的。
// 用法：对白行里写 { pic: 'nile' }；照片会留在屏幕上，直到出现大字卡、演示、表决，或写 { pic: false }。
import { FONT } from '../config.js';

const K = '#0b0706', CR = '#e9dcc0', RD = '#d8321c', AM = '#ffc878';
const PW = 860, PH = 440;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function lab(c, s, x, y, col = RD, size = 20, al = 'left') { c.font = `700 ${size}px ${FONT.mono}`; c.textAlign = al; const w = c.measureText(s).width, x0 = al === 'center' ? x - w / 2 : al === 'right' ? x - w : x; c.fillStyle = 'rgba(11,7,6,0.82)'; c.fillRect(x0 - 6, y - size, w + 12, size + 8); c.fillStyle = col; c.fillText(s, x, y); c.textAlign = 'left'; }
function ring(c, x, y, r, col = RD, dash) { c.strokeStyle = col; c.lineWidth = 3; if (dash) c.setLineDash(dash); c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.setLineDash([]); }
function seg(c, x0, y0, x1, y1, col = RD, dash, lw = 3) { c.strokeStyle = col; c.lineWidth = lw; if (dash) c.setLineDash(dash); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.setLineDash([]); }
function star(c, x, y, s, col = '255,241,214') {
  const g = c.createRadialGradient(x, y, 0, x, y, s * 5); g.addColorStop(0, `rgba(${col},0.55)`); g.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = g; c.beginPath(); c.arc(x, y, s * 5, 0, 7); c.fill();
  c.fillStyle = `rgb(${col})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
}

const NADIR = 'КАМ-2 · НАДИР · 下视相机', STAR = 'ЗВЁЗДНЫЙ ДАТЧИК · 星敏感器 · 曝光 20 分钟';
// img: 底图文件名（assets/photos/）。over(c)：叠加层，坐标系 860×440。base(c, im)：自己画底图（不写就整张铺满）。
const P = {
  // 尼罗河三角洲：第 14 项
  nile: { img: 'nile', hdr: NADIR, cap: '尼罗河三角洲 · 31.2°N 29.9°E', over(c) {
    c.fillStyle = RD; c.beginPath(); c.arc(60, 62, 5, 0, 7); c.fill(); ring(c, 60, 62, 22);
    lab(c, '№ 14 · ПОРТ · 3 000 000', 92, 50, RD, 20);
    seg(c, 250, 86, 520, 290, AM, [7, 7], 2); lab(c, 'СОЛЬ · 外圈田地盐化', 400, 150, AM, 18);
    lab(c, 'насосы 214 · 泵站 · 0 转', 300, 300, AM, 18); lab(c, 'ИК: город = море · 红外：城区与海水同温', 92, 84, AM, 16);
  } },
  // 咸海：航图上还是一片海
  aral: { img: 'aral', hdr: NADIR, cap: '咸海 · 45°N 60°E · 航图：68 000 км²', over(c) {
    c.strokeStyle = AM; c.lineWidth = 2.5; c.setLineDash([10, 8]); c.beginPath(); c.ellipse(455, 225, 330, 205, -0.12, 0, 7); c.stroke(); c.setLineDash([]);
    lab(c, 'БЕРЕГ ПО КАРТЕ · 航图上的岸线', 150, 34, AM, 18);
    lab(c, 'СОЛОНЧАК · 干盐滩', 520, 270, RD, 22, 'center'); lab(c, '3 судна · 三条船 · 离水 100+ км', 520, 304, AM, 16, 'center');
    c.fillStyle = K; for (const [x, y] of [[470, 330], [560, 215], [610, 300]]) c.fillRect(x, y, 12, 4);
  } },
  // 夜半球：左边是航图存档里的夜景，右边是现在
  night: { img: 'night', hdr: NADIR + ' · 夜', cap: '夜半球 · 航图灯光 11 000 处 · 实测 340 处', base(c, im) {
    const X = PW * 0.46;
    c.drawImage(im, 0, 0, im.naturalWidth * 0.46, im.naturalHeight, 0, 0, X, PH);
    c.globalAlpha = 0.16; c.drawImage(im, im.naturalWidth * 0.46, 0, im.naturalWidth * 0.54, im.naturalHeight, X, 0, PW - X, PH); c.globalAlpha = 1;
  }, over(c) {
    const X = PW * 0.46, r = rng(41);
    c.fillStyle = 'rgba(4,3,6,0.55)'; c.fillRect(X, 0, PW - X, PH);
    for (const [x, y] of [[452, 86], [470, 150], [505, 232], [512, 252], [548, 268], [610, 262], [640, 300], [700, 180], [742, 190], [790, 205], [668, 120], [566, 60], [820, 250]]) star(c, x + r() * 6, y + r() * 6, 1.8, '255,200,120');
    seg(c, X, 0, X, PH, CR, null, 2);
    lab(c, 'КАРТА · 航图存档', X - 12, 30, CR, 18, 'right'); lab(c, 'СЕЙЧАС · 现在 · 3 %', X + 12, 30, RD, 18);
    lab(c, 'нет света · нет тепла · 无光，无热', X + 12, PH - 16, AM, 16);
  } },
  // 木星：大红斑比图册上小
  jupiter: { img: 'jupiter', hdr: STAR + ' · 长焦', cap: 'МИРА · 附件 2 204 · 木星', over(c) {
    const sx = 527, sy = 294;
    c.strokeStyle = AM; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.ellipse(sx, sy, 46, 24, 0, 0, 7); c.stroke(); c.setLineDash([]);
    seg(c, sx + 46, sy, 640, sy - 30, AM, null, 1.5); lab(c, 'по атласу · 图册上的大小', 646, sy - 26, AM, 16);
    seg(c, sx + 16, sy + 8, 640, sy + 24, RD, null, 1.5); lab(c, 'сейчас · 实测', 646, sy + 30, RD, 16);
  } },
  // 米拉拍的星空
  milkyway: { img: 'milkyway', hdr: STAR, cap: 'МИРА · 附件 0001 · 银河 · 右下是本站的太阳翼' },
  orion: { img: 'orion', hdr: STAR + ' · 长焦', cap: 'МИРА · 附件 0031 · 猎户座大星云 · “你那边看得清吗？”' },
  // 4 116 张叠在一起：它在走（这一张是合成的：剧情里才有）
  barnard: { hdr: STAR + ' · 4 116 张叠加', cap: 'МИРА · 附件 0001–4 116 · 逐张配准', base(c) {
    c.fillStyle = '#050406'; c.fillRect(0, 0, PW, PH);
    const r = rng(23);
    for (let i = 0; i < 900; i++) { const x = r() * PW, y = r() * PH, m = Math.pow(r(), 9), s = 0.5 + m * 2.6, t = r(); c.fillStyle = `rgba(${t < 0.2 ? '255,214,170' : t < 0.35 ? '190,210,255' : '236,230,220'},${0.18 + 0.8 * Math.pow(r(), 2.2)})`; c.beginPath(); c.arc(x, y, s, 0, 7); c.fill(); }
    for (let i = 0; i < 9; i++) star(c, r() * PW, r() * PH, 1.6 + r() * 1.4, i % 3 ? '236,230,220' : '190,210,255');
  }, over(c) {
    const ax = PW * 0.3, ay = PH * 0.7, bx = PW * 0.7, by = PH * 0.3;
    for (let i = 0; i <= 44; i++) { const k = i / 44, x = ax + (bx - ax) * k, y = ay + (by - ay) * k; c.fillStyle = `rgba(255,170,120,${0.3 + 0.7 * k})`; c.beginPath(); c.arc(x, y, 2.2, 0, 7); c.fill(); }
    star(c, bx, by, 3, '255,170,120');
    lab(c, '0001', ax - 10, ay + 34, AM, 16, 'center'); lab(c, '4 116', bx + 10, by - 20, AM, 16);
    lab(c, 'собственное движение · 自行 · 匀速', PW * 0.5, PH * 0.5 + 64, RD, 18);
  } },
};

const IMG = {};
if (typeof Image !== 'undefined') for (const p of Object.values(P)) if (p.img) { const im = new Image(); im.src = new URL(`../../assets/photos/${p.img}.jpg`, import.meta.url).href; IMG[p.img] = im; }
export const hasPhoto = (name) => !!P[name];

// t: seconds since the photo came up. The panel is 884 wide at (x, y).
export function drawPhoto(c, name, t, x, y) {
  const p = P[name]; if (!p) return;
  const k = Math.min(1, t * 1.6), W = PW + 24, HH = PH + 96, hh = Math.max(1, Math.floor(PH * k)), im = p.img && IMG[p.img];
  c.save(); c.globalAlpha = Math.min(1, t * 6);
  c.fillStyle = K; c.fillRect(x, y, W, HH); c.strokeStyle = CR; c.lineWidth = 3; c.strokeRect(x, y, W, HH);
  c.fillStyle = CR; c.fillRect(x, y, W, 40); c.fillStyle = K; c.font = `700 22px ${FONT.gost}`; c.textAlign = 'left'; c.fillText(p.hdr, x + 14, y + 28);
  c.textAlign = 'right'; c.font = `700 18px ${FONT.mono}`; c.fillText(k < 1 ? `ПРИЁМ ${Math.floor(k * 100)}%` : 'ПРИНЯТО · 已接收', x + W - 14, y + 27); c.textAlign = 'left';
  // the frame comes down the link line by line
  c.save(); c.beginPath(); c.rect(x + 12, y + 46, PW, hh); c.clip(); c.translate(x + 12, y + 46);
  c.fillStyle = '#050406'; c.fillRect(0, 0, PW, PH);
  try {
    if (p.base) p.base(c, im);
    else if (im && im.complete && im.naturalWidth) c.drawImage(im, 0, 0, PW, PH);
  } catch (e) { /* image not ready */ }
  // the monitor it is shown on: scan lines and a little fall-off toward the corners
  c.fillStyle = 'rgba(0,0,0,0.2)'; for (let yy = 0; yy < PH; yy += 3) c.fillRect(0, yy, PW, 1);
  const vg = c.createRadialGradient(PW / 2, PH / 2, PH * 0.45, PW / 2, PH / 2, PW * 0.62); vg.addColorStop(0, 'rgba(11,7,6,0)'); vg.addColorStop(1, 'rgba(11,7,6,0.55)'); c.fillStyle = vg; c.fillRect(0, 0, PW, PH);
  if (k >= 1 && p.over) { c.globalAlpha = Math.min(1, (t - 0.625) * 3); p.over(c); }
  c.restore();
  if (k < 1) { c.fillStyle = AM; c.fillRect(x + 12, y + 46 + hh, PW, 3); }
  c.fillStyle = CR; c.font = `600 22px ${FONT.gost}`; c.fillText(p.cap, x + 14, y + HH - 16);
  c.restore();
}
