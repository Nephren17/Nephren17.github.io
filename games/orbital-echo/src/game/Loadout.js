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
  // the two below only exist once a captured hull section has been slung under the belly (gear.cur.up.ext)
  { id: 'extF', zh: '加装段前', dir: '前下', ext: true, p: [0, -4.35, 3.6], out: [0, -1, 0], side: [1, 0, 0], face: nrm([0, -0.2, 1]), half: 0.26 },
  { id: 'extA', zh: '加装段后', dir: '', ext: true, p: [0, -4.35, 0.2], out: [0, -1, 0], side: [1, 0, 0], face: null, half: 0 },
];
const FWD = ['nose', 'port', 'stbd', 'dorsal', 'ventral', 'extF'], AFT = ['aftL', 'aftR', 'extA'], SIDE = ['port', 'stbd', 'dorsal', 'ventral'];
// Everything bolted on draws power in one of three ways, and the card says which:
//   ai  智能 — it thinks: it needs computing as well as power        las 激光 — it shares the laser's capacitor
//   drv 驱动 — it pushes the ship                                    hul 结构 — plates and tanks: no power at all
export const CLS = { ai: { zh: '智能', col: '#9fd8ff', how: '吃算力，也吃电' }, las: { zh: '激光', col: '#ff6a50', how: '和主炮抢电容' }, drv: { zh: '驱动', col: '#ffc878', how: '推船的，吃电' }, hul: { zh: '结构', col: '#d7dfe2', how: '不耗电' } };
export const KIND_ZH = { weapon: '武器', sensor: '传感', hull: '结构', power: '动力' };

// shape: parts in the hardpoint's own frame (side a, out o, forward f):
//   ['box', a, o, f, half-a, half-o, half-f, colour]      ['cyl', a, o, f, radius, half-length, axis 'a'|'o'|'f', colour, end-radius?]
const FUT = [236, 240, 248], CYAN = [90, 230, 255], GREY = [156, 158, 156], DARK = [64, 66, 72], RED = [204, 62, 40], BLUE = [44, 78, 150], GOLD = [206, 166, 74], WHITE = [228, 228, 222], GLASS = [120, 200, 255], GRN = [110, 210, 150];
export const GLOWS = [GLASS, GRN, CYAN];        // parts in these colours are glass: they are drawn lit from inside
export const MODS = {
  // ---- active ----
  emp: { zh: '电磁脉冲器', ru: 'ЭМИ', kind: 'power', fit: AFT, active: true, cd: [42, 34, 26], col: '#9fd8ff',
    desc: (l) => `一键清屏：视野内的导弹、炮弹、雷、无人机、等离子弹全部引爆（动能弹和大块杂物清不掉）。冷却 ${[42, 34, 26][l - 1]} 秒。`,
    shape: [['box', 0, 0.25, 0, 0.6, 0.25, 0.7, DARK], ['cyl', 0, 0.9, 0, 0.42, 0.4, 'o', BLUE], ['cyl', 0, 1.45, 0, 0.5, 0.06, 'o', GOLD], ['cyl', 0, 1.62, 0, 0.5, 0.06, 'o', GOLD], ['cyl', 0, 1.79, 0, 0.5, 0.06, 'o', GOLD], ['cyl', 0, 2.1, 0, 0.08, 0.3, 'o', WHITE], ['cyl', 0, 2.5, 0, 0.2, 0.12, 'o', GLASS, 0.08], ['box', 0.56, 0.95, 0, 0.06, 0.38, 0.2, GREY], ['box', -0.56, 0.95, 0, 0.06, 0.38, 0.2, GREY], ['box', 0, 0.95, 0.56, 0.2, 0.38, 0.06, GREY], ['box', 0, 0.95, -0.56, 0.2, 0.38, 0.06, GREY], ['cyl', 0, 0.52, 0, 0.5, 0.04, 'o', GOLD]] },
  burst: { zh: '聚爆霰弹环', ru: 'КАРТЕЧЬ', kind: 'weapon', fit: FWD, active: true, cd: [14, 11, 8], col: '#ffb060',
    desc: (l) => `把准星周围一小片里的东西清掉（不认颜色；动能弹清不掉）。冷却 ${[14, 11, 8][l - 1]} 秒。`,
    shape: [['box', 0, 0.3, -0.1, 0.55, 0.3, 0.6, DARK], ['cyl', -0.28, 0.42, 0.8, 0.15, 0.55, 'f', GREY], ['cyl', 0.28, 0.42, 0.8, 0.15, 0.55, 'f', GREY], ['cyl', 0, 0.78, 0.8, 0.15, 0.55, 'f', GREY], ['cyl', 0, 0.5, 1.4, 0.52, 0.05, 'f', RED], ['cyl', 0.62, 0.3, -0.3, 0.26, 0.3, 'a', GREY], ['cyl', 0.94, 0.3, -0.3, 0.2, 0.03, 'a', GOLD], ['box', 0, 0.68, -0.45, 0.3, 0.1, 0.22, GOLD], ['cyl', 0, 0.84, -0.45, 0.07, 0.06, 'o', GLASS]] },
  over: { zh: '相位过载器', ru: 'ФОРСАЖ', kind: 'weapon', fit: FWD, active: true, cd: [38, 32, 26], col: '#ffffff',
    desc: (l) => `${[5, 6.5, 8][l - 1]} 秒内激光不用充能、不认颜色。冷却 ${[38, 32, 26][l - 1]} 秒。`,
    shape: [['box', 0, 0.28, 0, 0.42, 0.28, 0.9, RED], ['cyl', 0, 0.36, 1.3, 0.2, 0.45, 'f', WHITE, 0.12], ['cyl', 0, 0.36, 1.82, 0.26, 0.06, 'f', GLASS], ['box', 0, 0.72, -0.35, 0.28, 0.16, 0.3, GOLD], ['cyl', 0.5, 0.3, -0.2, 0.1, 0.6, 'f', GREY], ['cyl', -0.5, 0.3, -0.2, 0.1, 0.6, 'f', GREY], ['box', 0, 0.6, 0.25, 0.46, 0.02, 0.07, WHITE], ['box', 0, 0.6, 0.5, 0.46, 0.02, 0.07, WHITE], ['box', 0, 0.6, 0.75, 0.46, 0.02, 0.07, WHITE], ['cyl', 0, 0.36, 0.86, 0.24, 0.04, 'f', GOLD], ['cyl', 0, 0.36, 1.9, 0.12, 0.03, 'f', WHITE]] },
  repair: { zh: '维修无人机', ru: 'РЕМОНТ', kind: 'hull', fit: AFT, active: true, cd: [55, 45, 35], col: '#5dff7a',
    desc: (l) => `立刻修回 ${[25, 32, 40][l - 1]} 点船体。冷却 ${[55, 45, 35][l - 1]} 秒。`,
    shape: [['box', 0, 0.28, 0, 0.55, 0.28, 0.75, WHITE], ['cyl', 0.3, 0.9, 0.35, 0.07, 0.38, 'o', GOLD], ['cyl', 0.3, 1.3, 0.6, 0.06, 0.3, 'f', GOLD], ['box', 0.3, 1.3, 0.95, 0.12, 0.05, 0.08, DARK], ['cyl', -0.3, 0.75, -0.3, 0.2, 0.2, 'o', GRN], ['cyl', 0.3, 1.3, 0.3, 0.1, 0.1, 'a', DARK], ['box', 0.22, 1.3, 1.08, 0.03, 0.03, 0.1, GOLD], ['box', 0.38, 1.3, 1.08, 0.03, 0.03, 0.1, GOLD], ['box', 0, 0.58, 0.45, 0.3, 0.02, 0.2, RED], ['box', -0.3, 0.6, 0.3, 0.14, 0.04, 0.14, DARK]] },
  // ---- passive, directional: they only work inside the cone their hardpoint looks into ----
  turret: { zh: '高斯点防炮', ru: 'ТУРЕЛЬ', kind: 'weapon', fit: FWD, arc: [1, 1.2, 1.45], col: '#ff8a5a',
    desc: (l) => `辅助射击：每 ${[2.6, 2.0, 1.5][l - 1]} 秒自动打一发它这一侧最近的导弹或炮弹（颜色对不上的不打）。只管它朝向的那一片。`,
    shape: [['cyl', 0, 0.16, 0, 0.5, 0.16, 'o', DARK], ['box', 0, 0.56, 0.05, 0.32, 0.24, 0.42, GREY], ['cyl', -0.12, 0.6, 1.0, 0.06, 0.62, 'f', DARK], ['cyl', 0.12, 0.6, 1.0, 0.06, 0.62, 'f', DARK], ['box', 0, 0.86, -0.15, 0.16, 0.08, 0.16, RED], ['cyl', -0.12, 0.6, 1.6, 0.09, 0.05, 'f', GOLD], ['cyl', 0.12, 0.6, 1.6, 0.09, 0.05, 'f', GOLD], ['cyl', 0.3, 0.9, 0.2, 0.1, 0.08, 'f', GLASS], ['box', -0.42, 0.5, -0.1, 0.1, 0.16, 0.26, GOLD], ['cyl', 0, 0.34, 0, 0.42, 0.03, 'o', GOLD]] },
  aim: { zh: '相控阵雷达', ru: 'РЛС', kind: 'sensor', fit: FWD, arc: [1.15, 1.4, 1.7], col: '#ffe9c4',
    desc: (l) => `辅助瞄准：它朝向的那一片里，锁定范围扩大 ${[80, 130, 180][l - 1]}%，准星离目标远一些也能打中。`,
    shape: [['cyl', 0, 0.4, 0, 0.09, 0.4, 'o', GREY], ['cyl', 0, 1.05, 0.12, 0.72, 0.1, 'f', WHITE, 0.3], ['cyl', 0, 1.05, 0.42, 0.05, 0.22, 'f', DARK], ['box', 0, 0.2, -0.3, 0.3, 0.2, 0.2, DARK], ['cyl', 0, 1.05, 0.03, 0.74, 0.025, 'f', GOLD], ['cyl', 0, 1.05, 0.66, 0.08, 0.05, 'f', GLASS], ['cyl', 0, 0.82, 0, 0.14, 0.1, 'o', DARK], ['box', 0.2, 0.44, -0.3, 0.05, 0.05, 0.05, RED]] },
  armor: { zh: '复合装甲板', ru: 'БРОНЯ', kind: 'hull', fit: FWD, arc: [1.25, 1.55, 1.9], col: '#d7dfe2',
    desc: (l) => `从它朝向的那一侧打来的伤害减少 ${[40, 52, 62][l - 1]}%。别的方向不管。`,
    shape: [['box', 0, 0.1, 0, 1.25, 0.1, 2.0, GREY], ['box', -0.62, 0.26, 0.9, 0.5, 0.07, 0.8, DARK], ['box', 0.62, 0.26, 0.9, 0.5, 0.07, 0.8, DARK], ['box', -0.62, 0.26, -0.9, 0.5, 0.07, 0.8, DARK], ['box', 0.62, 0.26, -0.9, 0.5, 0.07, 0.8, DARK], ['box', 0, 0.3, 0, 0.1, 0.05, 1.9, GOLD], ['box', 0, 0.3, 0, 1.2, 0.05, 0.08, GOLD], ['cyl', -1.05, 0.24, 1.75, 0.07, 0.04, 'o', WHITE], ['cyl', 1.05, 0.24, 1.75, 0.07, 0.04, 'o', WHITE], ['cyl', -1.05, 0.24, -1.75, 0.07, 0.04, 'o', WHITE], ['cyl', 1.05, 0.24, -1.75, 0.07, 0.04, 'o', WHITE]] },
  react: { zh: '反应装甲阵列', ru: 'ДЗ', kind: 'hull', fit: FWD, arc: [1.25, 1.55, 1.9], col: '#ff5533',
    desc: (l) => `挨打时自动炸开，清掉它朝向那一侧 ${[220, 300, 380][l - 1]} 米内的来袭物。每 ${[20, 15, 10][l - 1]} 秒一次。`,
    shape: [['box', -0.55, 0.14, 0.55, 0.42, 0.14, 0.42, RED], ['box', 0.55, 0.14, 0.55, 0.42, 0.14, 0.42, RED], ['box', -0.55, 0.14, -0.55, 0.42, 0.14, 0.42, RED], ['box', 0.55, 0.14, -0.55, 0.42, 0.14, 0.42, RED], ['box', 0, 0.06, 0, 1.1, 0.06, 1.1, DARK], ['box', -0.55, 0.29, 0.55, 0.3, 0.015, 0.06, GOLD], ['box', 0.55, 0.29, 0.55, 0.3, 0.015, 0.06, GOLD], ['box', -0.55, 0.29, -0.55, 0.3, 0.015, 0.06, GOLD], ['box', 0.55, 0.29, -0.55, 0.3, 0.015, 0.06, GOLD], ['cyl', 0, 0.2, 0, 0.1, 0.1, 'o', WHITE]] },
  // ---- passive, no direction ----
  twin: { zh: '双束分光器', ru: 'СПАРКА', kind: 'weapon', fit: FWD, col: '#c9b3ff',
    desc: (l) => `每一发激光顺带打中目标旁边的 ${l} 个小目标。`,
    shape: [['box', 0, 0.26, -0.45, 0.5, 0.26, 0.32, BLUE], ['cyl', -0.3, 0.3, 0.45, 0.13, 0.75, 'f', GREY], ['cyl', 0.3, 0.3, 0.45, 0.13, 0.75, 'f', GREY], ['cyl', -0.3, 0.3, 1.24, 0.17, 0.05, 'f', GLASS], ['cyl', 0.3, 0.3, 1.24, 0.17, 0.05, 'f', GLASS], ['box', 0, 0.3, 0.5, 0.34, 0.05, 0.08, DARK], ['cyl', -0.3, 0.3, 0.1, 0.16, 0.04, 'f', GOLD], ['cyl', 0.3, 0.3, 0.1, 0.16, 0.04, 'f', GOLD], ['cyl', 0, 0.62, -0.45, 0.14, 0.1, 'o', GLASS, 0.02]] },
  lance: { zh: '高能聚焦镜', ru: 'ЛИНЗА', kind: 'weapon', fit: FWD, col: '#ff4a3a',
    desc: (l) => `打 Boss 的伤害提高 ${[35, 60, 90][l - 1]}%。`,
    shape: [['box', 0, 0.28, -0.2, 0.34, 0.28, 0.5, DARK], ['cyl', 0, 0.34, 0.9, 0.22, 0.65, 'f', GOLD, 0.3], ['cyl', 0, 0.34, 1.6, 0.34, 0.06, 'f', GLASS], ['cyl', 0, 0.34, 0.5, 0.3, 0.05, 'f', DARK], ['cyl', 0, 0.34, 1.5, 0.37, 0.04, 'f', RED], ['cyl', 0, 0.34, 1.0, 0.31, 0.03, 'f', DARK], ['box', 0.4, 0.3, -0.2, 0.05, 0.2, 0.36, GREY], ['box', -0.4, 0.3, -0.2, 0.05, 0.2, 0.36, GREY]] },
  prism: { zh: '相位校准棱镜', ru: 'ПРИЗМА', kind: 'sensor', fit: FWD, col: '#5dff7a',
    desc: (l) => (l >= 3 ? '导弹、无人机、Boss 的颜色护盾全部自动对上。' : l === 2 ? '导弹和无人机的颜色自动对上；打 Boss 颜色不对时有一半机会穿透。' : '带颜色的导弹和无人机不用切相位，自动对上。'),
    shape: [['cyl', 0, 0.2, 0, 0.4, 0.2, 'o', DARK], ['cyl', 0, 0.8, 0, 0.34, 0.42, 'o', GRN, 0.02], ['cyl', 0, 0.42, 0, 0.44, 0.04, 'o', GOLD], ['box', 0.4, 0.62, 0, 0.025, 0.24, 0.025, GREY], ['box', -0.2, 0.62, 0.35, 0.025, 0.24, 0.025, GREY], ['box', -0.2, 0.62, -0.35, 0.025, 0.24, 0.025, GREY], ['cyl', 0, 1.26, 0, 0.05, 0.05, 'o', WHITE]] },
  cap: { zh: '卡西米尔电容', ru: 'КОНДЕНСАТОР', kind: 'power', fit: AFT, col: '#5aa0ff',
    desc: (l) => `激光充能加快 ${[25, 40, 52][l - 1]}%，大招冷却缩短 ${[10, 18, 25][l - 1]}%。`,
    shape: [['box', 0, 0.12, 0, 0.75, 0.12, 0.5, DARK], ['cyl', -0.38, 0.7, 0, 0.28, 0.46, 'o', BLUE], ['cyl', 0.38, 0.7, 0, 0.28, 0.46, 'o', BLUE], ['cyl', -0.38, 1.2, 0, 0.12, 0.06, 'o', GOLD], ['cyl', 0.38, 1.2, 0, 0.12, 0.06, 'o', GOLD], ['cyl', -0.38, 0.5, 0, 0.3, 0.03, 'o', GOLD], ['cyl', 0.38, 0.5, 0, 0.3, 0.03, 'o', GOLD], ['box', 0, 1.24, 0, 0.38, 0.03, 0.05, RED], ['cyl', 0, 0.34, 0.42, 0.07, 0.06, 'o', GLASS]] },
  tank: { zh: '重氢燃料罐', ru: 'БАК', kind: 'power', fit: AFT, col: '#ffc878',
    desc: (l) => `推进剂消耗减少 ${[35, 50, 62][l - 1]}%，平移躲避快 ${[15, 25, 35][l - 1]}%。`,
    shape: [['cyl', 0, 0.55, 0, 0.5, 0.85, 'f', GOLD], ['cyl', 0, 0.55, 1.0, 0.5, 0.16, 'f', GOLD, 0.2], ['cyl', 0, 0.55, -1.0, 0.2, 0.16, 'f', GOLD, 0.5], ['cyl', 0, 0.55, 0.3, 0.53, 0.05, 'f', GREY], ['cyl', 0, 0.55, -0.3, 0.53, 0.05, 'f', GREY], ['cyl', 0, 0.55, -1.26, 0.09, 0.14, 'f', DARK], ['cyl', 0.3, 1.02, 0, 0.04, 0.7, 'f', WHITE], ['cyl', 0, 1.1, 0.55, 0.09, 0.07, 'o', RED], ['box', 0, 0.04, 0, 0.3, 0.04, 0.7, DARK]] },
  // ---- drive ----
  boost: { zh: '离子侧推器', ru: 'УСКОРИТЕЛЬ', kind: 'power', fit: SIDE, col: '#ffc878',
    desc: (l) => `装在哪一侧，就把船往另一侧推：朝那边平移快 ${[45, 65, 85][l - 1]}%。只装一边，往一边就比往另一边快。`,
    shape: [['box', 0, 0.2, 0, 0.3, 0.2, 0.7, DARK], ['cyl', 0, 0.62, 0, 0.34, 0.75, 'f', GREY], ['cyl', 0, 0.62, -0.95, 0.34, 0.22, 'f', DARK, 0.5], ['cyl', 0, 0.62, 0.85, 0.34, 0.12, 'f', RED, 0.2], ['cyl', 0, 1.05, 0, 0.16, 0.28, 'o', GOLD, 0.3], ['cyl', 0, 0.62, 0.3, 0.37, 0.04, 'f', GOLD], ['cyl', 0, 0.62, -0.4, 0.37, 0.04, 'f', GOLD]] },
  core: { zh: '磁芯运算阵列', ru: 'БЦВМ', kind: 'sensor', fit: AFT, col: '#9fd8ff',
    desc: (l) => `算力上限 +${[3, 4, 5][l - 1]}。磁芯存储的老机器：不快，但从不死机。`,
    shape: [['box', 0, 0.5, 0, 0.6, 0.5, 0.6, GREY], ['box', 0, 0.5, 0.62, 0.5, 0.4, 0.02, DARK], ['box', -0.25, 0.72, 0.65, 0.12, 0.08, 0.02, GRN], ['box', 0.2, 0.72, 0.65, 0.16, 0.08, 0.02, GOLD], ['box', 0, 0.34, 0.65, 0.4, 0.05, 0.02, RED], ['cyl', 0.4, 1.12, -0.3, 0.05, 0.14, 'o', WHITE], ['box', 0, 1.02, 0, 0.5, 0.03, 0.5, DARK]] },
  // ---- captured, made in a year nobody on board has heard of. Smoother, stronger on paper, and each with a habit ----
  fgun: { zh: '自主拦截塔', ru: 'АВТОНОМ', kind: 'weapon', fu: true, fit: FWD, arc: [1.2, 1.45, 1.7], col: '#5ae6ff',
    desc: (l) => `缴获的。每 ${[0.9, 0.75, 0.6][l - 1]} 秒打一发它这一侧的来袭物，不认颜色。它自己要算很多东西：算力一过载就发呆。`,
    shape: [['cyl', 0, 0.14, 0, 0.5, 0.14, 'o', FUT], ['cyl', 0, 0.62, 0, 0.36, 0.36, 'o', FUT, 0.24], ['cyl', 0, 0.66, 0.55, 0.1, 0.5, 'f', FUT, 0.05], ['cyl', 0, 0.66, 1.06, 0.07, 0.04, 'f', CYAN], ['cyl', 0, 0.4, 0, 0.41, 0.03, 'o', CYAN], ['cyl', 0, 1.02, 0, 0.12, 0.05, 'o', CYAN]] },
  fcore: { zh: '神经拟态芯片', ru: 'ЯДРО', kind: 'sensor', fu: true, fit: AFT, col: '#5ae6ff',
    desc: (l) => `缴获的。算力上限 +${[6, 8, 10][l - 1]}。每隔 40 秒它要找一台服务器对时，找不到，那 3 秒里识别框全部停住。`,
    shape: [['cyl', 0, 0.12, 0, 0.6, 0.12, 'o', FUT], ['cyl', 0, 0.6, 0, 0.45, 0.4, 'o', FUT, 0.3], ['cyl', 0, 0.6, 0, 0.48, 0.04, 'o', CYAN], ['cyl', 0, 0.85, 0, 0.4, 0.03, 'o', CYAN], ['cyl', 0, 1.1, 0, 0.18, 0.12, 'o', CYAN, 0.1]] },
  fsail: { zh: '等离子激发帆', ru: 'ПАРУС', kind: 'power', fu: true, fit: SIDE, col: '#5ae6ff',
    desc: (l) => `缴获的。装在哪一侧，朝另一侧平移快 ${[110, 140, 170][l - 1]}%。吃电是离子侧推器的两倍。`,
    shape: [['box', 0, 0.12, 0, 0.26, 0.12, 0.9, FUT], ['box', 0, 0.95, 0, 0.03, 0.8, 1.1, CYAN], ['box', 0, 0.95, 0, 0.05, 0.84, 0.05, FUT], ['box', 0, 1.78, 0, 0.05, 0.03, 1.14, FUT], ['box', 0, 0.95, 1.12, 0.05, 0.84, 0.03, FUT], ['box', 0, 0.95, -1.12, 0.05, 0.84, 0.03, FUT]] },
  flens: { zh: '相干光子阵列', ru: 'РЕШЁТКА', kind: 'weapon', fu: true, fit: FWD, col: '#5ae6ff',
    desc: (l) => `缴获的。打 Boss 的伤害提高 ${[120, 160, 200][l - 1]}%。可每一发之后，充能要多等三分之一。`,
    shape: [['box', 0, 0.2, -0.2, 0.4, 0.2, 0.5, FUT], ['cyl', 0, 0.46, 0.7, 0.42, 0.5, 'f', FUT, 0.5], ['cyl', 0, 0.46, 1.22, 0.5, 0.03, 'f', CYAN], ['cyl', -0.22, 0.46, 1.26, 0.1, 0.03, 'f', CYAN], ['cyl', 0.22, 0.46, 1.26, 0.1, 0.03, 'f', CYAN], ['cyl', 0, 0.68, 1.26, 0.1, 0.03, 'f', CYAN], ['cyl', 0, 0.24, 1.26, 0.1, 0.03, 'f', CYAN]] },
  // ---- more of the station's own ----
  sun: { zh: '光伏发电阵列', ru: 'БАТАРЕЯ', kind: 'power', fit: SIDE, col: '#5aa0ff',
    desc: (l) => `能源上限 +${[2, 3, 4][l - 1]}。它自己发电，不占母线。进了地影就是一块板子，什么也不加。`,
    shape: [['box', 0, 0.15, 0, 0.2, 0.15, 0.4, DARK], ['cyl', 0, 0.7, 0, 0.06, 0.5, 'o', GREY], ['box', 0, 1.3, 0, 0.04, 0.5, 1.5, BLUE], ['box', 0, 1.3, 0, 0.05, 0.52, 0.04, GOLD], ['box', 0, 1.3, 0.75, 0.05, 0.52, 0.03, GOLD], ['box', 0, 1.3, -0.75, 0.05, 0.52, 0.03, GOLD]] },
  scope: { zh: '透视探伤仪', ru: 'ДЕФЕКТОСКОП', kind: 'sensor', fit: FWD, col: '#5dff7a',
    desc: (l) => `拆残骸的时候多 ${l} 支探针：先照一眼舱格里是什么，再决定开不开。打仗的时候它帮不上忙。`,
    shape: [['box', 0, 0.25, 0, 0.35, 0.25, 0.5, DARK], ['cyl', 0, 0.6, 0.5, 0.2, 0.6, 'f', WHITE, 0.26], ['cyl', 0, 0.6, 1.12, 0.27, 0.04, 'f', GLASS], ['box', 0, 0.62, -0.3, 0.2, 0.12, 0.2, GOLD]] },
  fskin: { zh: '纳米自愈蒙皮', ru: 'ОБОЛОЧКА', kind: 'hull', fu: true, fit: AFT, col: '#5ae6ff',
    desc: (l) => `缴获的。船体低于 60 时自己慢慢长回来，每秒 ${[0.5, 0.8, 1.1][l - 1]} 点。60 以上它认为“合格”，不干活。`,
    shape: [['cyl', 0, 0.12, 0, 0.55, 0.12, 'o', FUT], ['box', 0, 0.5, 0, 0.4, 0.26, 0.4, FUT], ['cyl', 0, 0.9, 0, 0.3, 0.06, 'o', CYAN], ['cyl', 0.3, 0.6, 0.3, 0.06, 0.3, 'o', CYAN], ['cyl', -0.3, 0.6, -0.3, 0.06, 0.3, 'o', CYAN]] },
};
// What a module asks of the ship. Everything on board shares one computer and one bus:
//   cpu — computing. The same computer runs the recogniser that boxes and labels incoming things, the fire-control
//         lock and the point-defence gun. Ask it for more than CPU_MAX and all of those fall behind.
//   pw  — power. Ask the bus for more than it carries and the laser capacitor and the big gun recharge slower.
//         (A spare capacitor bank ADDS to the bus instead of drawing from it.)
// Nothing stops the player from bolting everything on; the ship just gets slower in the head, or in the gun.
export const CPU_MAX = 8, PW_MAX = 8;
const COST = { emp: [1, 3], burst: [1, 2], over: [2, 4], repair: [3, 2], turret: [4, 2], aim: [4, 1], armor: [0, 0], react: [1, 1], twin: [1, 3], lance: [0, 3], prism: [4, 1], cap: [0, 0], tank: [0, 1],
  boost: [0, 2], core: [0, 1], fgun: [6, 3], fcore: [0, 4], fsail: [1, 4], flens: [2, 5], sun: [0, 0], scope: [2, 1], fskin: [3, 2] };
const CLASS = { emp: 'las', burst: 'hul', over: 'las', repair: 'ai', turret: 'ai', aim: 'ai', armor: 'hul', react: 'hul', twin: 'las', lance: 'las', prism: 'ai', cap: 'hul', tank: 'drv', boost: 'drv', core: 'ai', fgun: 'ai', fcore: 'ai', fsail: 'drv', flens: 'las', sun: 'hul', scope: 'ai', fskin: 'ai' };
// one line the mechanic says the first time a module flies: what you will notice, in plain words
const TIPS = { emp: '全频段脉冲装好了。按键一下，眼前能炸的全炸。冷却很长，留给最挤的那一刻。', burst: '近防炸环：准星指哪儿炸哪儿，一小片。', over: '相位过载：按下去那几秒激光不用等充能，也不认颜色。吃电最凶的一件。',
  repair: '抢修机器人上岗了。船体掉了再按，满的时候按是浪费。', turret: '点防御炮会自己开火，但只管它朝的那一片。它占的算力不少。', aim: '火控雷达：它朝的那一片里，准星偏一点也算打中。', armor: '附加装甲只挡它朝的那一侧。挨打多的是哪边，就朝哪边。',
  react: '反应装甲：挨了打它自己炸开，把那一侧清掉。', twin: '双联分光镜：一发激光顺带打旁边的小东西。它和主炮用同一个电容。', lance: '穿甲透镜：打大家伙更疼，打小东西没区别。', prism: '自适应棱镜替你对颜色了。算力它吃四格，装之前看看预算条。',
  cap: '副电容：母线上多了几格电，激光也充得快些。', tank: '推进剂罐：油门和平移都省燃料。', boost: '侧推助推器只往一边推。装在左桅，往右躲就快；往左还是老样子。想两边都快，就得装两个。', core: '备份计算机上线，算力上限高了。老机器，慢，但不出岔子。',
  fgun: '缴获的拦截器。打得是快……可它一直在后台算东西，算力不够它就停。别全指望它。', fcore: '那块缴获的算力芯每隔一阵就要“对时”，对不上就卡三秒。我拔不掉那个程序。', fsail: '缴获的侧帆：推得比咱们的助推器狠，吃电也狠。', flens: '缴获的阵列：打大家伙是真疼，可每一发之后要多等一会儿。', sun: '备用太阳翼展开了，母线宽了几格。记着：进地影它就歇了。', scope: '探伤仪打仗用不上。等下回拆残骸，你会多几支探针。', fskin: '那层缴获的蒙皮只在船体掉到 60 以下才动。它觉得 60 分就算及格。' };
// Every module carries a nameplate, and Zarya reads it out in the wreck and in the refit bay:
//   plate — what is stamped on it (where it was made, which batch)     how — the principle, for someone who has never been to space
//   say   — what Zarya makes of it. The station's own stock is all "batch 91" with an inspector's name; captured kit has two-digit
//           years the crew reads as 19xx, no inspector, no factory — and every time Zarya has an ordinary explanation ready.
const LORE = {
  emp: ['基辅 · 无线电厂 · 批次 91-02 · 质检 奥列娜', '一个线圈瞬间放电，放出一阵很强的无线电。导弹的引信以为撞上了东西，自己就炸了。动能弹没有引信，所以不理它。', '放的时候我们三个也会晕一下。别怕，机柜我包过铜皮。'],
  burst: ['图拉 · 兵工厂 · 批次 91-06 · 质检 谢苗', '三根管子朝外打一把钢珠。不用瞄，也不用算，所以不占脑子。', '图拉的手艺，一百年没变过样。手册上这么夸的。'],
  over: ['列宁格勒 · 光学机械厂 · 批次 91-01 · 质检 薇拉', '平时激光要等电容攒满才能打。它把反应堆直接接到炮上，跳过电容：那几秒想打就打，镜片也来不及换颜色。', '我每按一次，米拉就念一遍用电条例。'],
  repair: ['明斯克 · 自动机厂 · 批次 91-04 · 质检 塔玛拉', '一台带焊枪的小机器人。哪儿漏了、怎么补，它得自己看、自己想，所以借咱们的脑子借得不少。', '它出舱是借我的眼睛看的。那几秒别叫我干别的。'],
  turret: ['图拉 · 兵工厂 · 批次 91-09 · 质检 谢苗', '一门小炮，加一只眼睛。来的是什么、什么颜色，它都要问站上那台计算机，所以它占算力。', '它打的每一发都是我在替它瞄。我一忙，它就慢。'],
  aim: ['莫斯科 · 无线电技术所 · 批次 91-03 · 质检 鲍里斯', '一面雷达，替你盯住它朝的那一片。目标在哪儿它先算好，你的准星偏一点也咬得上。', '东方，这是给你配的眼镜。'],
  armor: ['马格尼托哥尔斯克 · 钢厂 · 批次 91-07', '就是一块厚钢板。挡在哪一面，哪一面就少挨打。', '全站最老实的一件东西：不吃电，不顶嘴。'],
  react: ['下塔吉尔 · 批次 91-05 · 质检 格里高利', '钢板里夹着炸药。弹片打上来，它先朝外炸，把后面跟着的一起掀掉。', '装的时候别敲它。'],
  twin: ['列宁格勒 · 光学机械厂 · 批次 91-08 · 质检 薇拉', '一块半透半反的镜子，把一束激光分成两束。光是分出去了，电可一点没少花。', '一分为二，电表上是一加一。米拉算过。'],
  lance: ['列宁格勒 · 光学机械厂 · 批次 91-02', '把光束收得更细。打厚的东西钻得深；打薄的东西，本来就够了。', '磨这块镜子的人在边上刻了名字。磨花了，认不出。'],
  prism: ['莫斯科 · 光学所 · 批次 91-10 · 质检 鲍里斯', '导弹的壳会把颜色不对的激光反射掉。它先看一眼来的是什么颜色，再把你的镜片拧过去。看这一眼，是要算的。', '以后颜色我替你对。前几班你自己对得不坏。'],
  cap: ['新西伯利亚 · 电容器厂 · 批次 91-06 · 质检 妮娜', '两只大电容。电先存在这儿，要用的时候一口气放出来。', '米拉最喜欢的一件：它让账面好看。'],
  tank: ['萨马拉 · 批次 91-03 · 质检 安东', '太空里没有东西可蹬，船要挪地方，只能往反方向喷东西。罐子大，就喷得起。', '补给火箭每次都把它灌满，一克不少。'],
  boost: ['沃罗涅日 · 发动机厂 · 批次 91-11 · 质检 安东', '一台小火箭，喷口朝外。它往左喷，船就往右走，所以装在左边，只帮你往右躲。', '想两边都快就得装两台，电也是两份。'],
  core: ['泽列诺格勒 · 批次 91-01 · 磁芯存储', '多一台计算机，我们三个就多一间屋子。它慢，是因为每一位数都存在一颗小磁环里。', '我在里面住过。窄，但是暖和。'],
  fgun: ['产地：见清单第 14 行 · 质检：自动', '它不借咱们的脑子，自己带了一个。那个脑子一直在后台算别的事，算力一紧，它先顾自己。', '产地栏写的是“清单第 14 行”。保密代号吧，他们连厂名都不敢印。'],
  fcore: ['出厂 87 · 许可：须联网对时', '指甲盖大的一片，算得比咱们整个机柜都快。可它每隔一阵要找一台“服务器”对表，找不到就停下来等。', '出厂印的是 87。四年前他们就有这个了？情报处又睡着了。'],
  fsail: ['装配：无人线 · 质检员：（空）', '它不喷推进剂，喷的是带电的气体，用电场加速。推得狠，电也吃得狠。', '质检栏是空的。他们的工人大概在罢工。'],
  sun: ['克拉斯诺达尔 · 批次 91-12 · 质检 妮娜', '一块会发电的板子，晒着太阳就有电。它发的电直接并进母线，所以母线上能多挂几件东西。', '地面每个月都补一块来。库房里摞了一百多块，全是 91 批次。'],
  scope: ['莫斯科 · 无线电技术所 · 批次 91-04 · 质检 鲍里斯', '一束很细的 X 光，隔着舱门照一眼里头是铁疙瘩还是炸药。看片子要算，所以占一点脑子。', '我就是看这种片子长大的。焊缝好不好，一眼。'],
  fskin: ['产地：见清单第 31 行 · 用户协议：已默认同意', '一层会自己流动的金属膜，哪儿破了往哪儿流。它有自己的主意：伤得不够重，它不认为该修。', '“已默认同意”。谁同意的？算了，反正贴上了。'],
  flens: ['出厂 89 · 保修至 99 · 保修方：已注销', '许多个小激光器排成一面，步调一致地一起打。合起来很亮，可每打一发都要重新对齐。', '保修方“已注销”。厂子倒了货还在卖，资本主义。'],
};
for (const k of Object.keys(MODS)) { MODS[k].cpu = COST[k][0]; MODS[k].pw = COST[k][1]; MODS[k].cls = CLASS[k]; MODS[k].tip = TIPS[k]; [MODS[k].plate, MODS[k].how, MODS[k].say] = LORE[k]; }
export const COST_ZH = (m) => (m.fu ? '缴获 · ' : '') + (m === MODS.cap ? '不耗电 · 给母线加电 +2/+3/+4' : m === MODS.core || m === MODS.fcore ? `加算力上限 · 能源 ${m.pw}` : !m.cpu ? (m.pw ? `不占算力 · 能源 ${m.pw}` : '不占算力 · 不耗电') : `算力 ${m.cpu} · 能源 ${m.pw}`);
export const MOD_IDS = Object.keys(MODS);
const tbl = (a, l) => (l > 0 ? a[Math.min(3, l) - 1] : 0);

function fresh() { return { own: {}, slots: SLOTS.map(() => null), up: { cpu: 0, pw: 0, ext: 0 }, told: {} }; }   // up: what the overhauls have added   told: modules already explained in flight   // own: id -> level     slots: module id per hardpoint
const KEY = 'orbital-echo-gear2';

export class Loadout {
  constructor(g) {
    this.g = g; this.story = fresh(); this.run = null; this.rev = 0; this.resetTimers();
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.own && Array.isArray(s.slots)) { while (s.slots.length < SLOTS.length) s.slots.push(null); if (s.up) this.story.up = { cpu: s.up.cpu | 0, pw: s.up.pw | 0, ext: s.up.ext ? 1 : 0 }; if (s.told) this.story.told = s.told; for (const k of Object.keys(s.own)) if (MODS[k]) this.story.own[k] = Math.max(1, Math.min(3, s.own[k] | 0)); this.story.slots = s.slots.map((x, i) => (MODS[x] && this.story.own[x] && MODS[x].fit.includes(SLOTS[i].id) ? x : null)); } } catch (e) { /* no saved gear */ }
    this.recalc();
  }
  get cur() { return this.run || this.story; }
  save() { if (!this.run) try { localStorage.setItem(KEY, JSON.stringify(this.story)); } catch (e) { /* storage unavailable */ } }
  startRun() { this.run = fresh(); this.resetTimers(); this.recalc(); }
  endRun() { this.run = null; this.resetTimers(); this.recalc(); }
  resetTimers() { this.cds = {}; this.odT = 0; this.turT = 2; this.reactT = 0; this.ult = { cd: 0, ch: 0, sw: 0, hit: null }; this.fx = []; this.fgT = 2; this.syncT = 25; this.stall = 0; this.dark = false; }

  level(id) { return this.cur.own[id] || 0; }
  slotOf(id) { return this.cur.slots.indexOf(id); }
  eff(id) { return this.slotOf(id) < 0 ? 0 : this.level(id); }             // 0 unless mounted
  fits(id, i) { return MODS[id].fit.includes(SLOTS[i].id) && (!SLOTS[i].ext || !!this.cur.up.ext); }
  get nSlots() { return this.cur.up.ext ? SLOTS.length : SLOTS.length - 2; }
  // an overhaul: one more rack of computing, one more bus bar, or the captured hull section
  addUp(k) { const u = this.cur.up; if (k === 'ext') u.ext = 1; else u[k] = Math.min(6, u[k] + 1); this.recalc(); this.save(); }
  upgradeRandom() { const p = Object.keys(this.cur.own).filter((id) => this.level(id) < 3); if (!p.length) return null; const id = p[Math.random() * p.length | 0]; this.cur.own[id]++; this.recalc(); this.save(); return id; }
  // modules flying for the first time (each is explained once)
  fresh() { const c = this.cur, out = c.slots.filter((id) => id && !c.told[id]); for (const id of out) c.told[id] = 1; if (out.length) this.save(); return out; }
  stash() { return Object.keys(this.cur.own).filter((id) => this.slotOf(id) < 0); }
  // the cone a mounted directional module covers: { face, half } in body axes, or null
  cover(id) { const i = this.slotOf(id), m = MODS[id]; if (i < 0 || !m.arc || !SLOTS[i].face) return null; return { face: SLOTS[i].face, half: SLOTS[i].half * m.arc[this.level(id) - 1], slot: i }; }
  // is this body-frame direction inside the module's cone?
  inArc(id, b) { const c = this.cover(id); if (!c) return false; const l = Math.hypot(b[0], b[1], b[2]) || 1; return Math.acos(Math.max(-1, Math.min(1, (b[0] * c.face[0] + b[1] * c.face[1] + b[2] * c.face[2]) / l))) < c.half; }
  // three modules to choose from: nothing already at level 3; what is owned comes up as an upgrade
  offer(n = 3, noFu = false) {
    // nothing that plays the game for you early on: no auto-firing turret in the very first pick, and no prism (auto colour
    // match) until three modules are aboard — by then the player has switched phase by hand through at least two chapters
    const have = Object.keys(this.cur.own).length;
    const pool = MOD_IDS.filter((id) => this.level(id) < 3 && !(id === 'prism' && have < 3) && !(id === 'turret' && have < 1) && !(MODS[id].fu && (noFu || have < 2) && !this.level(id))), out = [];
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
    s.bossK = (1 + tbl([0.35, 0.6, 0.9], e('lance'))) * (1 + tbl([1.2, 1.6, 2.0], e('flens'))); if (e('flens')) s.chargeK *= 1.35;
    s.armorK = 1 - tbl([0.40, 0.52, 0.62], e('armor'));
    s.turret = tbl([2.6, 2.0, 1.5], e('turret')); s.fgun = tbl([0.9, 0.75, 0.6], e('fgun'));
    // side thrusters push the ship AWAY from the side they sit on: one on the port mast makes dodging to starboard faster, and only that
    s.push = { l: 1, r: 1, u: 1, d: 1 }; const side = { port: 'r', stbd: 'l', dorsal: 'd', ventral: 'u' };
    for (const [id, tb] of [['boost', [0.45, 0.65, 0.85]], ['fsail', [1.1, 1.4, 1.7]]]) { const i = this.slotOf(id); if (i >= 0 && side[SLOTS[i].id]) s.push[side[SLOTS[i].id]] += tbl(tb, this.level(id)); }
    s.twin = e('twin'); s.prism = e('prism'); s.react = e('react');
    s.propK = 1 - tbl([0.35, 0.5, 0.62], e('tank')); s.strafeK = 1 + tbl([0.15, 0.25, 0.35], e('tank'));
    this.actives = this.cur.slots.filter((id) => id && MODS[id].active).slice(0, 2);   // F, G
    // the two budgets
    s.cpu = 0; s.pw = 0; for (const id of this.cur.slots) if (id) { s.cpu += MODS[id].cpu; s.pw += MODS[id].pw; }
    s.pwMax = PW_MAX + tbl([2, 3, 4], e('cap')) + this.cur.up.pw + (this.dark ? 0 : tbl([2, 3, 4], e('sun'))); s.cpuMax = CPU_MAX + this.cur.up.cpu + tbl([3, 4, 5], e('core')) + tbl([6, 8, 10], e('fcore'));
    s.cpuOver = Math.max(0, s.cpu / s.cpuMax - 1); s.pwOver = Math.max(0, s.pw / s.pwMax - 1);
    s.lag = s.lag0 = s.cpuOver > 0 ? 0.25 + 1.1 * s.cpuOver : 0;                      // seconds the recogniser runs behind
    s.pwK = 1 + 0.9 * s.pwOver;                                             // recharge times are multiplied by this
    if (s.cpuOver > 0) { s.aimK = 1 + (s.aimK - 1) / (1 + 2 * s.cpuOver); if (s.turret) s.turret *= 1 + 1.5 * s.cpuOver; if (s.fgun) s.fgun *= 1 + 5 * s.cpuOver; }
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
    if (!!g.lowPower !== this.dark) { this.dark = !!g.lowPower; this.recalc(); }                       // the spare wing makes nothing in the Earth's shadow
    { const l = this.eff('fskin'); if (l && g.mode === 'play' && g.hull > 0 && g.hull < 60) g.hull = Math.min(60, g.hull + dt * [0.5, 0.8, 1.1][Math.min(3, l) - 1]); }
    for (const k of Object.keys(this.cds)) if ((this.cds[k] -= dt) <= 0) { delete this.cds[k]; g.audio.ready(); }
    if (this.odT > 0) { this.odT -= dt; g.charge = 1; }
    this.reactT -= dt;
    for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < 0.5);
    if (this.st.turret && (this.turT -= dt) <= 0) this.turT = w.turretShot(this.st.prism > 0) ? this.st.turret : 0.2;
    // the captured core keeps trying to set its clock from a server that is not there; while it tries, the recogniser hangs — and the captured gun with it
    if (this.eff('fcore') && g.mode === 'play') { if (this.stall > 0) { if ((this.stall -= dt) <= 0) { this.st.lag = this.st.lag0; g.setBanner('神经算力芯：对时失败，继续工作'); } } else if ((this.syncT -= dt) <= 0) { this.syncT = 40; this.stall = 3; this.st.lag = this.st.lag0 + 2.5; g.audio.tick(); g.setBanner('神经算力芯：正在对时 —— 找不到服务器 · 识别框停 3 秒'); } }
    if (this.st.fgun && this.stall <= 0 && (this.fgT -= dt) <= 0) this.fgT = w.turretShot(true, 'fgun') ? this.st.fgun : 0.15;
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
