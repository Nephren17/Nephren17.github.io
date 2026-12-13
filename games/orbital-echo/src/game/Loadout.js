// Equipment: modules salvaged from wrecks and bolted onto the station's six hardpoints.
//
// A module is either passive (always on) or active (a key: F for the first one mounted, G for the second).
// Picking a module you already own raises its level (up to 3). A module mounted on a hardpoint whose
// kind matches its own ("适配") works one level higher. Unmounted modules sit in the stash and do nothing.
//
// Two separate loadouts are kept: the story's (saved in the browser, grows by one module per boss) and
// the expedition's (starts empty every run and is lost when the run ends).

// hardpoints on the hull (body axes, metres: x starboard, y up, z forward). `out` is the way the module sticks out.
export const SLOTS = [
  { id: 'nose', zh: '机头', kind: 'weapon', p: [0, -0.5, 10.2], out: [0, 1, 0], side: [1, 0, 0] },
  { id: 'dorsal', zh: '背部', kind: 'sensor', p: [0, 1.7, 6.6], out: [0, 1, 0], side: [1, 0, 0] },
  { id: 'port', zh: '左桅', kind: 'weapon', p: [-3.3, 0.16, 5.2], out: [0, 1, 0], side: [1, 0, 0] },
  { id: 'stbd', zh: '右桅', kind: 'weapon', p: [3.3, 0.16, 5.2], out: [0, 1, 0], side: [1, 0, 0] },
  { id: 'ventral', zh: '腹部', kind: 'hull', p: [0, -1.7, 4.0], out: [0, -1, 0], side: [1, 0, 0] },
  { id: 'aft', zh: '尾部', kind: 'power', p: [0, 1.7, -1.6], out: [0, 1, 0], side: [1, 0, 0] },
];
export const KIND_ZH = { weapon: '武器', sensor: '传感', hull: '结构', power: '动力' };

// shape: boxes in the hardpoint's own frame [side, out, fwd, half-sizes sx so sf, colour]
const GREY = [150, 152, 150], DARK = [70, 72, 76], RED = [200, 60, 40], BLUE = [40, 70, 130], GOLD = [200, 160, 70], WHITE = [226, 226, 220];
export const MODS = {
  // ---- active ----
  emp: { zh: '全频段脉冲', ru: 'ЭМИ', kind: 'power', active: true, cd: [42, 34, 26], col: '#9fd8ff',
    desc: (l) => `一键清屏：视野内的导弹、炮弹、雷、无人机、小块杂物全部引爆。冷却 ${[42, 34, 26][l - 1]} 秒。`,
    shape: [[0, 0.5, 0, 0.7, 0.5, 0.7, DARK], [0, 1.25, 0, 0.16, 0.5, 0.16, GOLD], [0, 1.9, 0, 0.5, 0.12, 0.5, BLUE]] },
  burst: { zh: '近防炸环', ru: 'КАРТЕЧЬ', kind: 'weapon', active: true, cd: [14, 11, 8], col: '#ffb060',
    desc: (l) => `把准星周围一小片里的东西清掉（不认颜色）。冷却 ${[14, 11, 8][l - 1]} 秒。`,
    shape: [[0, 0.35, 0, 0.55, 0.35, 0.55, DARK], [-0.25, 0.35, 0.9, 0.12, 0.12, 0.6, GREY], [0.25, 0.35, 0.9, 0.12, 0.12, 0.6, GREY], [0, 0.6, 0.9, 0.12, 0.12, 0.6, GREY]] },
  over: { zh: '相位过载', ru: 'ФОРСАЖ', kind: 'weapon', active: true, cd: [38, 32, 26], col: '#ffffff',
    desc: (l) => `${[5, 6.5, 8][l - 1]} 秒内激光不用充能、不认颜色。冷却 ${[38, 32, 26][l - 1]} 秒。`,
    shape: [[0, 0.3, 0, 0.5, 0.3, 0.9, RED], [0, 0.3, 1.3, 0.2, 0.2, 0.5, WHITE], [0, 0.75, -0.3, 0.3, 0.16, 0.3, GOLD]] },
  repair: { zh: '抢修机器人', ru: 'РЕМОНТ', kind: 'hull', active: true, cd: [55, 45, 35], col: '#5dff7a',
    desc: (l) => `立刻修回 ${[25, 32, 40][l - 1]} 点船体。冷却 ${[55, 45, 35][l - 1]} 秒。`,
    shape: [[0, 0.3, 0, 0.6, 0.3, 0.8, WHITE], [0.45, 0.8, 0.4, 0.08, 0.5, 0.08, GOLD], [-0.45, 0.8, -0.4, 0.08, 0.5, 0.08, GOLD]] },
  // ---- passive ----
  turret: { zh: '点防御炮', ru: 'ТУРЕЛЬ', kind: 'weapon', col: '#ff8a5a',
    desc: (l) => `辅助射击：每 ${[3.2, 2.5, 1.9][l - 1]} 秒自动打一发最近的导弹或炮弹（颜色对不上的它不打）。`,
    shape: [[0, 0.25, 0, 0.5, 0.25, 0.5, DARK], [0, 0.7, 0.1, 0.3, 0.22, 0.4, GREY], [0, 0.75, 1.0, 0.08, 0.08, 0.7, DARK]] },
  aim: { zh: '火控雷达', ru: 'РЛС', kind: 'sensor', col: '#ffe9c4',
    desc: (l) => `辅助瞄准：锁定范围扩大 ${[60, 100, 140][l - 1]}%，准星离目标远一些也能打中。`,
    shape: [[0, 0.4, 0, 0.12, 0.4, 0.12, GREY], [0, 1.1, 0.1, 0.8, 0.5, 0.08, WHITE], [0, 1.1, 0.3, 0.1, 0.1, 0.25, DARK]] },
  twin: { zh: '双联分光镜', ru: 'СПАРКА', kind: 'weapon', col: '#c9b3ff',
    desc: (l) => `每一发激光顺带打中目标旁边的 ${l} 个小目标。`,
    shape: [[-0.3, 0.3, 0.2, 0.14, 0.14, 0.9, GREY], [0.3, 0.3, 0.2, 0.14, 0.14, 0.9, GREY], [0, 0.3, -0.4, 0.5, 0.25, 0.3, BLUE]] },
  cap: { zh: '副电容', ru: 'КОНДЕНСАТОР', kind: 'power', col: '#5aa0ff',
    desc: (l) => `激光充能加快 ${[25, 40, 52][l - 1]}%。`,
    shape: [[-0.4, 0.5, 0, 0.3, 0.5, 0.3, BLUE], [0.4, 0.5, 0, 0.3, 0.5, 0.3, BLUE], [0, 0.15, 0, 0.8, 0.15, 0.45, DARK]] },
  prism: { zh: '自适应棱镜', ru: 'ПРИЗМА', kind: 'sensor', col: '#5dff7a',
    desc: (l) => (l >= 3 ? '导弹、无人机、Boss 的颜色护盾全部自动对上。' : l === 2 ? '导弹和无人机的颜色自动对上；打 Boss 颜色不对时有一半机会穿透。' : '带颜色的导弹和无人机不用切相位，自动对上。'),
    shape: [[0, 0.35, 0, 0.35, 0.35, 0.35, DARK], [0, 0.95, 0, 0.3, 0.25, 0.3, [120, 220, 160]]] },
  armor: { zh: '附加装甲', ru: 'БРОНЯ', kind: 'hull', col: '#d7dfe2',
    desc: (l) => `受到的船体伤害减少 ${[22, 34, 44][l - 1]}%。`,
    shape: [[0, 0.12, 0, 1.3, 0.12, 2.2, GREY], [0, 0.3, 0.8, 0.9, 0.08, 0.7, DARK], [0, 0.3, -0.9, 0.9, 0.08, 0.7, DARK]] },
  react: { zh: '反应装甲', ru: 'ДЗ', kind: 'hull', col: '#ff5533',
    desc: (l) => `挨打时自动炸开，清掉身边 ${[200, 280, 360][l - 1]} 米内的来袭物。每 ${[22, 16, 11][l - 1]} 秒一次。`,
    shape: [[-0.6, 0.15, 0.6, 0.45, 0.15, 0.45, RED], [0.6, 0.15, 0.6, 0.45, 0.15, 0.45, RED], [-0.6, 0.15, -0.6, 0.45, 0.15, 0.45, RED], [0.6, 0.15, -0.6, 0.45, 0.15, 0.45, RED]] },
  lance: { zh: '穿甲透镜', ru: 'ЛИНЗА', kind: 'weapon', col: '#ff4a3a',
    desc: (l) => `打 Boss 的伤害提高 ${[35, 60, 90][l - 1]}%。`,
    shape: [[0, 0.3, 0, 0.35, 0.3, 0.6, DARK], [0, 0.3, 1.2, 0.22, 0.22, 0.6, GOLD], [0, 0.3, 2.0, 0.3, 0.3, 0.12, [120, 200, 255]]] },
  tank: { zh: '推进剂罐', ru: 'БАК', kind: 'power', col: '#ffc878',
    desc: (l) => `推进剂消耗减少 ${[35, 50, 62][l - 1]}%，平移躲避快 ${[15, 25, 35][l - 1]}%。`,
    shape: [[0, 0.55, 0, 0.55, 0.55, 1.0, GOLD], [0, 0.55, 1.15, 0.35, 0.35, 0.15, GREY], [0, 0.55, -1.15, 0.35, 0.35, 0.15, GREY]] },
};
export const MOD_IDS = Object.keys(MODS);
const tbl = (a, l) => (l > 0 ? a[Math.min(3, l) - 1] : 0);

function fresh() { return { own: {}, slots: SLOTS.map(() => null) }; }   // own: id -> level     slots: module id per hardpoint
const KEY = 'orbital-echo-gear';

export class Loadout {
  constructor(g) {
    this.g = g; this.story = fresh(); this.run = null; this.rev = 0; this.cds = {}; this.odT = 0; this.turT = 0; this.reactT = 0;
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.own && Array.isArray(s.slots) && s.slots.length === SLOTS.length) { for (const k of Object.keys(s.own)) if (MODS[k]) this.story.own[k] = Math.max(1, Math.min(3, s.own[k] | 0)); this.story.slots = s.slots.map((x) => (MODS[x] && this.story.own[x] ? x : null)); } } catch (e) { /* no saved gear */ }
    this.recalc();
  }
  get cur() { return this.run || this.story; }
  save() { if (!this.run) try { localStorage.setItem(KEY, JSON.stringify(this.story)); } catch (e) { /* storage unavailable */ } }
  startRun() { this.run = fresh(); this.resetTimers(); this.recalc(); }
  endRun() { this.run = null; this.resetTimers(); this.recalc(); }
  resetTimers() { this.cds = {}; this.odT = 0; this.turT = 2; this.reactT = 0; }

  level(id) { return this.cur.own[id] || 0; }
  slotOf(id) { return this.cur.slots.indexOf(id); }
  // effective level: 0 unless mounted; +1 on a matching hardpoint
  eff(id) { const i = this.slotOf(id); if (i < 0) return 0; return Math.min(4, this.level(id) + (SLOTS[i].kind === MODS[id].kind ? 1 : 0)); }
  stash() { return Object.keys(this.cur.own).filter((id) => this.slotOf(id) < 0); }
  // three modules to choose from: nothing already at level 3; what is owned comes up as an upgrade
  offer(n = 3) {
    const pool = MOD_IDS.filter((id) => this.level(id) < 3), out = [];
    while (out.length < n && pool.length) out.push(pool.splice(Math.random() * pool.length | 0, 1)[0]);
    return out;
  }
  // take a module: new ones go to the first free hardpoint (a matching one if there is one), else to the stash
  take(id) {
    const c = this.cur;
    if (c.own[id]) c.own[id] = Math.min(3, c.own[id] + 1);
    else {
      c.own[id] = 1;
      let i = c.slots.findIndex((s, k) => !s && SLOTS[k].kind === MODS[id].kind); if (i < 0) i = c.slots.indexOf(null);
      if (i >= 0) c.slots[i] = id;
    }
    this.recalc(); this.save();
  }
  mount(id, i) {
    const c = this.cur, from = c.slots.indexOf(id), was = c.slots[i];
    if (from >= 0) c.slots[from] = was && was !== id ? was : null;   // swapping two mounted modules trades their places
    c.slots[i] = id; this.recalc(); this.save();
  }
  unmount(i) { this.cur.slots[i] = null; this.recalc(); this.save(); }

  recalc() {
    const e = (id) => this.eff(id), s = this.st = {};
    s.cone = 0.15 * (1 + tbl([0.6, 1.0, 1.4, 1.8], e('aim')));
    s.chargeK = 1 - tbl([0.25, 0.40, 0.52, 0.60], e('cap'));
    s.bossK = 1 + tbl([0.35, 0.6, 0.9, 1.2], e('lance'));
    s.armorK = 1 - tbl([0.22, 0.34, 0.44, 0.52], e('armor'));
    s.turret = tbl([3.2, 2.5, 1.9, 1.5], e('turret'));
    s.twin = Math.min(3, e('twin'));
    s.prism = e('prism');
    s.react = e('react');
    s.propK = 1 - tbl([0.35, 0.5, 0.62, 0.7], e('tank')); s.strafeK = 1 + tbl([0.15, 0.25, 0.35, 0.45], e('tank'));
    this.actives = this.cur.slots.filter((id) => id && MODS[id].active).slice(0, 2);   // F, G
    this.rev++;
  }
  cdOf(id) { const m = MODS[id], l = Math.min(3, this.eff(id)); return m.cd[Math.max(1, l) - 1] * (this.eff(id) > 3 ? 0.85 : 1); }

  update(dt) {
    for (const k of Object.keys(this.cds)) if ((this.cds[k] -= dt) <= 0) { delete this.cds[k]; this.g.audio.ready(); }
    if (this.odT > 0) { this.odT -= dt; this.g.charge = 1; }
    this.reactT -= dt;
    const w = this.g.world;
    if (this.st.turret && (this.turT -= dt) <= 0) this.turT = w.turretShot(this.st.prism > 0) ? this.st.turret : 0.25;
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
  // the hull took a hit: reactive armour answers it
  onHit() {
    const l = this.st.react; if (!l || this.reactT > 0) return;
    this.reactT = [22, 16, 11, 8][l - 1];
    const n = this.g.world.clearNear([20, 28, 36, 44][l - 1]);
    if (n) this.g.setBanner(`反应装甲 —— 炸开 ${n} 个`);
  }
}
