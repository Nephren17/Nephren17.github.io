// Equipment: modules salvaged from wrecks and bolted onto the station's hardpoints.
//
// Where a module is bolted matters. The five forward hardpoints each look a different way (nose: dead ahead,
// port / starboard mast: to the left / right, dorsal: up, ventral: down), and a module that works in a
// direction — a point-defence gun, a radar, armour, reactive plates — only works inside the cone its
// hardpoint looks into. The two aft hardpoints carry power and service modules, which have no direction.
// A module is either passive (always on) or active (F for the first one, G for the second, by hardpoint
// order). Picking a module you already own raises its level (up to 3); for directional modules a higher
// level also means a wider cone.
//
// Two separate loadouts are kept: the story's (saved in the browser, one module per boss) and the
// expedition's (starts empty every run and is lost when the run ends).
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// hardpoints (body axes, metres: x starboard, y up, z forward). p/out/side place the model;
// face/half are the cone (unit vector, half-angle in radians) the hardpoint looks into.
export const SLOTS = [
  { id: 'nose', zh: '机头', dir: '正前', p: [0, -0.5, 10.4], out: [0, 1, 0], side: [1, 0, 0], face: [0, 0, 1], half: 0.21 },
  { id: 'port', zh: '左桅', dir: '左侧', p: [-3.4, 0.16, 5.2], out: [0, 1, 0], side: [1, 0, 0], face: nrm([-0.46, 0, 1]), half: 0.33 },
  { id: 'stbd', zh: '右桅', dir: '右侧', p: [3.4, 0.16, 5.2], out: [0, 1, 0], side: [1, 0, 0], face: nrm([0.46, 0, 1]), half: 0.33 },
  { id: 'dorsal', zh: '背部', dir: '上方', p: [0, 1.7, 6.4], out: [0, 1, 0], side: [1, 0, 0], face: nrm([0, 0.36, 1]), half: 0.30 },
  { id: 'ventral', zh: '腹部', dir: '下方', p: [0, -1.7, 6.4], out: [0, -1, 0], side: [1, 0, 0], face: nrm([0, -0.36, 1]), half: 0.30 },
  { id: 'aftL', zh: '尾舱左', dir: '', p: [-0.9, 1.45, -1.4], out: nrm([-0.5, 1, 0]), side: nrm([1, 0.5, 0]), face: null, half: 0 },
  { id: 'aftR', zh: '尾舱右', dir: '', p: [0.9, 1.45, -1.4], out: nrm([0.5, 1, 0]), side: nrm([1, -0.5, 0]), face: null, half: 0 },
];
const FWD = ['nose', 'port', 'stbd', 'dorsal', 'ventral'], AFT = ['aftL', 'aftR'];
export const KIND_ZH = { weapon: '武器', sensor: '传感', hull: '结构', power: '动力' };

// shape: parts in the hardpoint's own frame (side a, out o, forward f):
//   ['box', a, o, f, half-a, half-o, half-f, colour]      ['cyl', a, o, f, radius, half-length, axis 'a'|'o'|'f', colour, end-radius?]
const GREY = [156, 158, 156], DARK = [64, 66, 72], RED = [204, 62, 40], BLUE = [44, 78, 150], GOLD = [206, 166, 74], WHITE = [228, 228, 222], GLASS = [120, 200, 255], GRN = [110, 210, 150];
export const GLOWS = [GLASS, GRN];        // parts in these colours are glass: they are drawn lit from inside
export const MODS = {
  // ---- active ----
  emp: { zh: '全频段脉冲', ru: 'ЭМИ', kind: 'power', fit: AFT, active: true, cd: [42, 34, 26], col: '#9fd8ff',
    desc: (l) => `一键清屏：视野内的导弹、炮弹、雷、无人机、等离子弹全部引爆（动能弹和大块杂物清不掉）。冷却 ${[42, 34, 26][l - 1]} 秒。`,
    shape: [['box', 0, 0.25, 0, 0.6, 0.25, 0.7, DARK], ['cyl', 0, 0.9, 0, 0.42, 0.4, 'o', BLUE], ['cyl', 0, 1.45, 0, 0.5, 0.06, 'o', GOLD], ['cyl', 0, 1.62, 0, 0.5, 0.06, 'o', GOLD], ['cyl', 0, 1.79, 0, 0.5, 0.06, 'o', GOLD], ['cyl', 0, 2.1, 0, 0.08, 0.3, 'o', WHITE], ['cyl', 0, 2.5, 0, 0.2, 0.12, 'o', GLASS, 0.08], ['box', 0.56, 0.95, 0, 0.06, 0.38, 0.2, GREY], ['box', -0.56, 0.95, 0, 0.06, 0.38, 0.2, GREY], ['box', 0, 0.95, 0.56, 0.2, 0.38, 0.06, GREY], ['box', 0, 0.95, -0.56, 0.2, 0.38, 0.06, GREY], ['cyl', 0, 0.52, 0, 0.5, 0.04, 'o', GOLD]] },
  burst: { zh: '近防炸环', ru: 'КАРТЕЧЬ', kind: 'weapon', fit: FWD, active: true, cd: [14, 11, 8], col: '#ffb060',
    desc: (l) => `把准星周围一小片里的东西清掉（不认颜色；动能弹清不掉）。冷却 ${[14, 11, 8][l - 1]} 秒。`,
    shape: [['box', 0, 0.3, -0.1, 0.55, 0.3, 0.6, DARK], ['cyl', -0.28, 0.42, 0.8, 0.15, 0.55, 'f', GREY], ['cyl', 0.28, 0.42, 0.8, 0.15, 0.55, 'f', GREY], ['cyl', 0, 0.78, 0.8, 0.15, 0.55, 'f', GREY], ['cyl', 0, 0.5, 1.4, 0.52, 0.05, 'f', RED], ['cyl', 0.62, 0.3, -0.3, 0.26, 0.3, 'a', GREY], ['cyl', 0.94, 0.3, -0.3, 0.2, 0.03, 'a', GOLD], ['box', 0, 0.68, -0.45, 0.3, 0.1, 0.22, GOLD], ['cyl', 0, 0.84, -0.45, 0.07, 0.06, 'o', GLASS]] },
  over: { zh: '相位过载', ru: 'ФОРСАЖ', kind: 'weapon', fit: FWD, active: true, cd: [38, 32, 26], col: '#ffffff',
    desc: (l) => `${[5, 6.5, 8][l - 1]} 秒内激光不用充能、不认颜色。冷却 ${[38, 32, 26][l - 1]} 秒。`,
    shape: [['box', 0, 0.28, 0, 0.42, 0.28, 0.9, RED], ['cyl', 0, 0.36, 1.3, 0.2, 0.45, 'f', WHITE, 0.12], ['cyl', 0, 0.36, 1.82, 0.26, 0.06, 'f', GLASS], ['box', 0, 0.72, -0.35, 0.28, 0.16, 0.3, GOLD], ['cyl', 0.5, 0.3, -0.2, 0.1, 0.6, 'f', GREY], ['cyl', -0.5, 0.3, -0.2, 0.1, 0.6, 'f', GREY], ['box', 0, 0.6, 0.25, 0.46, 0.02, 0.07, WHITE], ['box', 0, 0.6, 0.5, 0.46, 0.02, 0.07, WHITE], ['box', 0, 0.6, 0.75, 0.46, 0.02, 0.07, WHITE], ['cyl', 0, 0.36, 0.86, 0.24, 0.04, 'f', GOLD], ['cyl', 0, 0.36, 1.9, 0.12, 0.03, 'f', WHITE]] },
  repair: { zh: '抢修机器人', ru: 'РЕМОНТ', kind: 'hull', fit: AFT, active: true, cd: [55, 45, 35], col: '#5dff7a',
    desc: (l) => `立刻修回 ${[25, 32, 40][l - 1]} 点船体。冷却 ${[55, 45, 35][l - 1]} 秒。`,
    shape: [['box', 0, 0.28, 0, 0.55, 0.28, 0.75, WHITE], ['cyl', 0.3, 0.9, 0.35, 0.07, 0.38, 'o', GOLD], ['cyl', 0.3, 1.3, 0.6, 0.06, 0.3, 'f', GOLD], ['box', 0.3, 1.3, 0.95, 0.12, 0.05, 0.08, DARK], ['cyl', -0.3, 0.75, -0.3, 0.2, 0.2, 'o', GRN], ['cyl', 0.3, 1.3, 0.3, 0.1, 0.1, 'a', DARK], ['box', 0.22, 1.3, 1.08, 0.03, 0.03, 0.1, GOLD], ['box', 0.38, 1.3, 1.08, 0.03, 0.03, 0.1, GOLD], ['box', 0, 0.58, 0.45, 0.3, 0.02, 0.2, RED], ['box', -0.3, 0.6, 0.3, 0.14, 0.04, 0.14, DARK]] },
  // ---- passive, directional: they only work inside the cone their hardpoint looks into ----
  turret: { zh: '点防御炮', ru: 'ТУРЕЛЬ', kind: 'weapon', fit: FWD, arc: [1, 1.2, 1.45], col: '#ff8a5a',
    desc: (l) => `辅助射击：每 ${[2.6, 2.0, 1.5][l - 1]} 秒自动打一发它这一侧最近的导弹或炮弹（颜色对不上的不打）。只管它朝向的那一片。`,
    shape: [['cyl', 0, 0.16, 0, 0.5, 0.16, 'o', DARK], ['box', 0, 0.56, 0.05, 0.32, 0.24, 0.42, GREY], ['cyl', -0.12, 0.6, 1.0, 0.06, 0.62, 'f', DARK], ['cyl', 0.12, 0.6, 1.0, 0.06, 0.62, 'f', DARK], ['box', 0, 0.86, -0.15, 0.16, 0.08, 0.16, RED], ['cyl', -0.12, 0.6, 1.6, 0.09, 0.05, 'f', GOLD], ['cyl', 0.12, 0.6, 1.6, 0.09, 0.05, 'f', GOLD], ['cyl', 0.3, 0.9, 0.2, 0.1, 0.08, 'f', GLASS], ['box', -0.42, 0.5, -0.1, 0.1, 0.16, 0.26, GOLD], ['cyl', 0, 0.34, 0, 0.42, 0.03, 'o', GOLD]] },
  aim: { zh: '火控雷达', ru: 'РЛС', kind: 'sensor', fit: FWD, arc: [1.15, 1.4, 1.7], col: '#ffe9c4',
    desc: (l) => `辅助瞄准：它朝向的那一片里，锁定范围扩大 ${[80, 130, 180][l - 1]}%，准星离目标远一些也能打中。`,
    shape: [['cyl', 0, 0.4, 0, 0.09, 0.4, 'o', GREY], ['cyl', 0, 1.05, 0.12, 0.72, 0.1, 'f', WHITE, 0.3], ['cyl', 0, 1.05, 0.42, 0.05, 0.22, 'f', DARK], ['box', 0, 0.2, -0.3, 0.3, 0.2, 0.2, DARK], ['cyl', 0, 1.05, 0.03, 0.74, 0.025, 'f', GOLD], ['cyl', 0, 1.05, 0.66, 0.08, 0.05, 'f', GLASS], ['cyl', 0, 0.82, 0, 0.14, 0.1, 'o', DARK], ['box', 0.2, 0.44, -0.3, 0.05, 0.05, 0.05, RED]] },
  armor: { zh: '附加装甲', ru: 'БРОНЯ', kind: 'hull', fit: FWD, arc: [1.25, 1.55, 1.9], col: '#d7dfe2',
    desc: (l) => `从它朝向的那一侧打来的伤害减少 ${[40, 52, 62][l - 1]}%。别的方向不管。`,
    shape: [['box', 0, 0.1, 0, 1.25, 0.1, 2.0, GREY], ['box', -0.62, 0.26, 0.9, 0.5, 0.07, 0.8, DARK], ['box', 0.62, 0.26, 0.9, 0.5, 0.07, 0.8, DARK], ['box', -0.62, 0.26, -0.9, 0.5, 0.07, 0.8, DARK], ['box', 0.62, 0.26, -0.9, 0.5, 0.07, 0.8, DARK], ['box', 0, 0.3, 0, 0.1, 0.05, 1.9, GOLD], ['box', 0, 0.3, 0, 1.2, 0.05, 0.08, GOLD], ['cyl', -1.05, 0.24, 1.75, 0.07, 0.04, 'o', WHITE], ['cyl', 1.05, 0.24, 1.75, 0.07, 0.04, 'o', WHITE], ['cyl', -1.05, 0.24, -1.75, 0.07, 0.04, 'o', WHITE], ['cyl', 1.05, 0.24, -1.75, 0.07, 0.04, 'o', WHITE]] },
  react: { zh: '反应装甲', ru: 'ДЗ', kind: 'hull', fit: FWD, arc: [1.25, 1.55, 1.9], col: '#ff5533',
    desc: (l) => `挨打时自动炸开，清掉它朝向那一侧 ${[220, 300, 380][l - 1]} 米内的来袭物。每 ${[20, 15, 10][l - 1]} 秒一次。`,
    shape: [['box', -0.55, 0.14, 0.55, 0.42, 0.14, 0.42, RED], ['box', 0.55, 0.14, 0.55, 0.42, 0.14, 0.42, RED], ['box', -0.55, 0.14, -0.55, 0.42, 0.14, 0.42, RED], ['box', 0.55, 0.14, -0.55, 0.42, 0.14, 0.42, RED], ['box', 0, 0.06, 0, 1.1, 0.06, 1.1, DARK], ['box', -0.55, 0.29, 0.55, 0.3, 0.015, 0.06, GOLD], ['box', 0.55, 0.29, 0.55, 0.3, 0.015, 0.06, GOLD], ['box', -0.55, 0.29, -0.55, 0.3, 0.015, 0.06, GOLD], ['box', 0.55, 0.29, -0.55, 0.3, 0.015, 0.06, GOLD], ['cyl', 0, 0.2, 0, 0.1, 0.1, 'o', WHITE]] },
  // ---- passive, no direction ----
  twin: { zh: '双联分光镜', ru: 'СПАРКА', kind: 'weapon', fit: FWD, col: '#c9b3ff',
    desc: (l) => `每一发激光顺带打中目标旁边的 ${l} 个小目标。`,
    shape: [['box', 0, 0.26, -0.45, 0.5, 0.26, 0.32, BLUE], ['cyl', -0.3, 0.3, 0.45, 0.13, 0.75, 'f', GREY], ['cyl', 0.3, 0.3, 0.45, 0.13, 0.75, 'f', GREY], ['cyl', -0.3, 0.3, 1.24, 0.17, 0.05, 'f', GLASS], ['cyl', 0.3, 0.3, 1.24, 0.17, 0.05, 'f', GLASS], ['box', 0, 0.3, 0.5, 0.34, 0.05, 0.08, DARK], ['cyl', -0.3, 0.3, 0.1, 0.16, 0.04, 'f', GOLD], ['cyl', 0.3, 0.3, 0.1, 0.16, 0.04, 'f', GOLD], ['cyl', 0, 0.62, -0.45, 0.14, 0.1, 'o', GLASS, 0.02]] },
  lance: { zh: '穿甲透镜', ru: 'ЛИНЗА', kind: 'weapon', fit: FWD, col: '#ff4a3a',
    desc: (l) => `打 Boss 的伤害提高 ${[35, 60, 90][l - 1]}%。`,
    shape: [['box', 0, 0.28, -0.2, 0.34, 0.28, 0.5, DARK], ['cyl', 0, 0.34, 0.9, 0.22, 0.65, 'f', GOLD, 0.3], ['cyl', 0, 0.34, 1.6, 0.34, 0.06, 'f', GLASS], ['cyl', 0, 0.34, 0.5, 0.3, 0.05, 'f', DARK], ['cyl', 0, 0.34, 1.5, 0.37, 0.04, 'f', RED], ['cyl', 0, 0.34, 1.0, 0.31, 0.03, 'f', DARK], ['box', 0.4, 0.3, -0.2, 0.05, 0.2, 0.36, GREY], ['box', -0.4, 0.3, -0.2, 0.05, 0.2, 0.36, GREY]] },
  prism: { zh: '自适应棱镜', ru: 'ПРИЗМА', kind: 'sensor', fit: FWD, col: '#5dff7a',
    desc: (l) => (l >= 3 ? '导弹、无人机、Boss 的颜色护盾全部自动对上。' : l === 2 ? '导弹和无人机的颜色自动对上；打 Boss 颜色不对时有一半机会穿透。' : '带颜色的导弹和无人机不用切相位，自动对上。'),
    shape: [['cyl', 0, 0.2, 0, 0.4, 0.2, 'o', DARK], ['cyl', 0, 0.8, 0, 0.34, 0.42, 'o', GRN, 0.02], ['cyl', 0, 0.42, 0, 0.44, 0.04, 'o', GOLD], ['box', 0.4, 0.62, 0, 0.025, 0.24, 0.025, GREY], ['box', -0.2, 0.62, 0.35, 0.025, 0.24, 0.025, GREY], ['box', -0.2, 0.62, -0.35, 0.025, 0.24, 0.025, GREY], ['cyl', 0, 1.26, 0, 0.05, 0.05, 'o', WHITE]] },
  cap: { zh: '副电容', ru: 'КОНДЕНСАТОР', kind: 'power', fit: AFT, col: '#5aa0ff',
    desc: (l) => `激光充能加快 ${[25, 40, 52][l - 1]}%，大招冷却缩短 ${[10, 18, 25][l - 1]}%。`,
    shape: [['box', 0, 0.12, 0, 0.75, 0.12, 0.5, DARK], ['cyl', -0.38, 0.7, 0, 0.28, 0.46, 'o', BLUE], ['cyl', 0.38, 0.7, 0, 0.28, 0.46, 'o', BLUE], ['cyl', -0.38, 1.2, 0, 0.12, 0.06, 'o', GOLD], ['cyl', 0.38, 1.2, 0, 0.12, 0.06, 'o', GOLD], ['cyl', -0.38, 0.5, 0, 0.3, 0.03, 'o', GOLD], ['cyl', 0.38, 0.5, 0, 0.3, 0.03, 'o', GOLD], ['box', 0, 1.24, 0, 0.38, 0.03, 0.05, RED], ['cyl', 0, 0.34, 0.42, 0.07, 0.06, 'o', GLASS]] },
  tank: { zh: '推进剂罐', ru: 'БАК', kind: 'power', fit: AFT, col: '#ffc878',
    desc: (l) => `推进剂消耗减少 ${[35, 50, 62][l - 1]}%，平移躲避快 ${[15, 25, 35][l - 1]}%。`,
    shape: [['cyl', 0, 0.55, 0, 0.5, 0.85, 'f', GOLD], ['cyl', 0, 0.55, 1.0, 0.5, 0.16, 'f', GOLD, 0.2], ['cyl', 0, 0.55, -1.0, 0.2, 0.16, 'f', GOLD, 0.5], ['cyl', 0, 0.55, 0.3, 0.53, 0.05, 'f', GREY], ['cyl', 0, 0.55, -0.3, 0.53, 0.05, 'f', GREY], ['cyl', 0, 0.55, -1.26, 0.09, 0.14, 'f', DARK], ['cyl', 0.3, 1.02, 0, 0.04, 0.7, 'f', WHITE], ['cyl', 0, 1.1, 0.55, 0.09, 0.07, 'o', RED], ['box', 0, 0.04, 0, 0.3, 0.04, 0.7, DARK]] },
};
// What a module asks of the ship. Everything on board shares one computer and one bus:
//   cpu — computing. The same computer runs the recogniser that boxes and labels incoming things, the fire-control
//         lock and the point-defence gun. Ask it for more than CPU_MAX and all of those fall behind.
//   pw  — power. Ask the bus for more than it carries and the laser capacitor and the big gun recharge slower.
//         (A spare capacitor bank ADDS to the bus instead of drawing from it.)
// Nothing stops the player from bolting everything on; the ship just gets slower in the head, or in the gun.
export const CPU_MAX = 8, PW_MAX = 8;
const COST = { emp: [1, 3], burst: [1, 2], over: [2, 4], repair: [3, 2], turret: [4, 2], aim: [4, 1], armor: [0, 0], react: [1, 1], twin: [1, 3], lance: [0, 3], prism: [4, 1], cap: [0, 0], tank: [0, 0] };
for (const k of Object.keys(MODS)) { MODS[k].cpu = COST[k][0]; MODS[k].pw = COST[k][1]; }
export const COST_ZH = (m) => (m === MODS.cap ? '算力 0 · 给母线加电 +2/+3/+4' : `算力 ${m.cpu} · 能源 ${m.pw}`);
export const MOD_IDS = Object.keys(MODS);
const tbl = (a, l) => (l > 0 ? a[Math.min(3, l) - 1] : 0);

function fresh() { return { own: {}, slots: SLOTS.map(() => null) }; }   // own: id -> level     slots: module id per hardpoint
const KEY = 'orbital-echo-gear2';

export class Loadout {
  constructor(g) {
    this.g = g; this.story = fresh(); this.run = null; this.rev = 0; this.resetTimers();
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.own && Array.isArray(s.slots) && s.slots.length === SLOTS.length) { for (const k of Object.keys(s.own)) if (MODS[k]) this.story.own[k] = Math.max(1, Math.min(3, s.own[k] | 0)); this.story.slots = s.slots.map((x, i) => (MODS[x] && this.story.own[x] && MODS[x].fit.includes(SLOTS[i].id) ? x : null)); } } catch (e) { /* no saved gear */ }
    this.recalc();
  }
  get cur() { return this.run || this.story; }
  save() { if (!this.run) try { localStorage.setItem(KEY, JSON.stringify(this.story)); } catch (e) { /* storage unavailable */ } }
  startRun() { this.run = fresh(); this.resetTimers(); this.recalc(); }
  endRun() { this.run = null; this.resetTimers(); this.recalc(); }
  resetTimers() { this.cds = {}; this.odT = 0; this.turT = 2; this.reactT = 0; this.ult = { cd: 0, ch: 0, sw: 0, hit: null }; this.fx = []; }

  level(id) { return this.cur.own[id] || 0; }
  slotOf(id) { return this.cur.slots.indexOf(id); }
  eff(id) { return this.slotOf(id) < 0 ? 0 : this.level(id); }             // 0 unless mounted
  fits(id, i) { return MODS[id].fit.includes(SLOTS[i].id); }
  stash() { return Object.keys(this.cur.own).filter((id) => this.slotOf(id) < 0); }
  // the cone a mounted directional module covers: { face, half } in body axes, or null
  cover(id) { const i = this.slotOf(id), m = MODS[id]; if (i < 0 || !m.arc || !SLOTS[i].face) return null; return { face: SLOTS[i].face, half: SLOTS[i].half * m.arc[this.level(id) - 1], slot: i }; }
  // is this body-frame direction inside the module's cone?
  inArc(id, b) { const c = this.cover(id); if (!c) return false; const l = Math.hypot(b[0], b[1], b[2]) || 1; return Math.acos(Math.max(-1, Math.min(1, (b[0] * c.face[0] + b[1] * c.face[1] + b[2] * c.face[2]) / l))) < c.half; }
  // three modules to choose from: nothing already at level 3; what is owned comes up as an upgrade
  offer(n = 3) {
    // nothing that plays the game for you early on: no auto-firing turret in the very first pick, and no prism (auto colour
    // match) until three modules are aboard — by then the player has switched phase by hand through at least two chapters
    const have = Object.keys(this.cur.own).length;
    const pool = MOD_IDS.filter((id) => this.level(id) < 3 && !(id === 'prism' && have < 3) && !(id === 'turret' && have < 1)), out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.random() * pool.length | 0, 1)[0]);
    return out;
  }
  // take a module: a new one goes to the first free hardpoint it fits, else to the stash
  take(id) {
    const c = this.cur;
    if (c.own[id]) c.own[id] = Math.min(3, c.own[id] + 1);
    else { c.own[id] = 1; const i = c.slots.findIndex((s, k) => !s && this.fits(id, k)); if (i >= 0) c.slots[i] = id; }
    this.recalc(); this.save();
  }
  mount(id, i) {
    if (!this.fits(id, i)) return false;
    const c = this.cur, from = c.slots.indexOf(id), was = c.slots[i];
    if (from >= 0) c.slots[from] = was && was !== id && this.fits(was, from) ? was : null;   // two mounted modules trade places if both fit
    c.slots[i] = id; this.recalc(); this.save(); return true;
  }
  unmount(i) { this.cur.slots[i] = null; this.recalc(); this.save(); }

  recalc() {
    const e = (id) => this.eff(id), s = this.st = {};
    s.aimK = 1 + tbl([0.8, 1.3, 1.8], e('aim'));
    s.chargeK = 1 - tbl([0.25, 0.40, 0.52], e('cap')); s.ultK = 1 - tbl([0.10, 0.18, 0.25], e('cap'));
    s.bossK = 1 + tbl([0.35, 0.6, 0.9], e('lance'));
    s.armorK = 1 - tbl([0.40, 0.52, 0.62], e('armor'));
    s.turret = tbl([2.6, 2.0, 1.5], e('turret'));
    s.twin = e('twin'); s.prism = e('prism'); s.react = e('react');
    s.propK = 1 - tbl([0.35, 0.5, 0.62], e('tank')); s.strafeK = 1 + tbl([0.15, 0.25, 0.35], e('tank'));
    this.actives = this.cur.slots.filter((id) => id && MODS[id].active).slice(0, 2);   // F, G
    // the two budgets
    s.cpu = 0; s.pw = 0; for (const id of this.cur.slots) if (id) { s.cpu += MODS[id].cpu; s.pw += MODS[id].pw; }
    s.pwMax = PW_MAX + tbl([2, 3, 4], e('cap'));
    s.cpuOver = Math.max(0, s.cpu / CPU_MAX - 1); s.pwOver = Math.max(0, s.pw / s.pwMax - 1);
    s.lag = s.cpuOver > 0 ? 0.25 + 1.1 * s.cpuOver : 0;                      // seconds the recogniser runs behind
    s.pwK = 1 + 0.9 * s.pwOver;                                             // recharge times are multiplied by this
    if (s.cpuOver > 0) { s.aimK = 1 + (s.aimK - 1) / (1 + 2 * s.cpuOver); if (s.turret) s.turret *= 1 + 1.5 * s.cpuOver; }
    s.ultK *= s.pwK;
    this.rev++;
  }
  cdOf(id) { return MODS[id].cd[Math.max(1, Math.min(3, this.eff(id))) - 1]; }
  // the main laser's lock cone for a shot along body direction b: wider where a radar is looking
  cone(b) { return 0.15 * (this.inArc('aim', b) ? this.st.aimK : 1); }
  // damage multiplier for a hit arriving from body direction b
  armorFor(b) { return this.inArc('armor', b) ? this.st.armorK : 1; }
  // while the big gun is charging or sweeping, the reactor has nothing left for the engines
  get slow() { return this.ult.ch > 0 || this.ult.sw > 0; }
  ULT_CD = 55; ULT_CH = 2.6; ULT_SW = 1.5;

  update(dt) {
    const g = this.g, w = g.world, u = this.ult;
    for (const k of Object.keys(this.cds)) if ((this.cds[k] -= dt) <= 0) { delete this.cds[k]; g.audio.ready(); }
    if (this.odT > 0) { this.odT -= dt; g.charge = 1; }
    this.reactT -= dt;
    for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < 0.5);
    if (this.st.turret && (this.turT -= dt) <= 0) this.turT = w.turretShot(this.st.prism > 0) ? this.st.turret : 0.2;
    // the big gun: charge (engines starved), sweep across the whole picture, long cooldown
    if (u.cd > 0 && (u.cd -= dt * (w.storm ? 6 : 1)) <= 0) { u.cd = 0; g.audio.ready(); g.setBanner('聚能光扫 —— 充能完毕（V）'); }
    if (u.ch > 0) { g.charge = 0; if ((u.ch -= dt) <= 0) { u.ch = 0; u.sw = 1e-6; u.hit = new Set(); g.audio.beam(); g.audio.sweep(this.ULT_SW, 200, 2600, 0.16); g.tear(0.3); } }
    else if (u.sw > 0) {
      const k0 = u.sw / this.ULT_SW; u.sw += dt; const k1 = Math.min(1, u.sw / this.ULT_SW);
      w.sweepUlt(k0, k1, u.hit); g.charge = 0; g.shake = Math.min(1, g.shake + dt * 1.5); g.flash = Math.max(g.flash, 0.25);
      if (k1 >= 1) { u.sw = 0; u.cd = this.ULT_CD * this.st.ultK; g.setBanner(`聚能光扫 —— 扫掉 ${u.hit.size} 个`); }
    }
  }
  // V: the big gun
  fireUlt() {
    const g = this.g, u = this.ult;
    if (u.ch > 0 || u.sw > 0) return;
    if (u.cd > 0) { g.audio.tick(); g.setBanner(`聚能光扫：充能中 ${Math.ceil(u.cd)} 秒`); return; }
    u.ch = this.ULT_CH; g.audio.whine(this.ULT_CH); g.audio.relay(true); g.setBanner('聚能光扫 —— 反应堆全给主炮，航速掉下来了');
  }
  // F / G
  use(i) {
    const g = this.g, id = this.actives[i]; if (!id) return;
    if (this.cds[id] > 0) { g.audio.tick(); g.setBanner(`${MODS[id].zh}：冷却中 ${Math.ceil(this.cds[id])} 秒`); return; }
    const l = Math.min(3, this.eff(id)), w = g.world; let ok = true;
    if (id === 'emp') { const n = w.clearAll(); g.flash = 0.9; g.tear(0.3); g.audio.sweep(0.6, 2400, 80, 0.14); g.audio.explosion(0.7); g.setBanner(n ? `全频段脉冲 —— 清掉 ${n} 个` : '全频段脉冲 —— 眼前没有东西'); }
    else if (id === 'burst') { const n = w.clearCone(g.mx, g.my, 0.22 + 0.03 * l); g.audio.explosion(0.5); g.shake = Math.min(1, g.shake + 0.3); g.setBanner(n ? `近防炸环 —— 清掉 ${n} 个` : '近防炸环 —— 打空了'); }
    else if (id === 'over') { this.odT = [5, 6.5, 8][l - 1]; g.charge = 1; g.audio.relay(true); g.audio.sweep(0.5, 300, 2200, 0.1); g.setBanner('相位过载 —— 连发，不认颜色'); }
    else if (id === 'repair') { if (g.hull >= 100) { ok = false; g.audio.tick(); g.setBanner('船体完好，用不着修'); } else { g.hull = Math.min(100, g.hull + [25, 32, 40][l - 1]); g.audio.relay(true); g.setBanner('抢修完成'); } }
    if (ok) this.cds[id] = this.cdOf(id);
  }
  // the hull took a hit from body direction b: note which plate took it, and let reactive armour answer
  onHit(b) {
    const g = this.g;
    if (this.inArc('armor', b)) this.fx.push({ id: 'armor', t: 0 });
    const l = this.st.react; if (!l || this.reactT > 0 || !this.inArc('react', b)) return;
    this.reactT = [20, 15, 10][l - 1]; this.fx.push({ id: 'react', t: 0 });
    const n = g.world.clearNear([22, 30, 38][l - 1], 'react');
    if (n) g.setBanner(`反应装甲 —— 炸开 ${n} 个`);
  }
}
