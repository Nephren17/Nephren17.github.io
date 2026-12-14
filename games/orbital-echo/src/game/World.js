// Combat world: warheads, drone swarms, flak, laser sweeps, interceptors, blasts, sine beam,
// black-box salvage, supply rocket, and Vesper (docking target). Ship sits at the world origin.
import { v3, quat } from '../physics/RigidBody6DOF.js';
import { RECT, F_MAIN, PHASE, FONT } from '../config.js';
import { drawSat } from '../render/SatArt.js';
import { drawArm3D, ARM_STOW, ARM_SHOULDER, ARM_REACH } from '../render/Arm3D.js';
import { drawSprite } from '../render/Sprites.js';
import { drawWreck3D, drawJunk3D } from '../render/Wreck3D.js';

const R = RECT.main, CX = R.x + R.w / 2, CY = R.y + R.h / 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const CAPTURE = 2.0;    // inside this range (20 m) the autopilot can take over: it matches speed and centres the wreck
const HOLD = 1.25;      // range the approach autopilot stops and holds at (12.5 m)
const CATCH = 1.4;      // range at which the manipulator can take a drifting object (14 m)
const TERMINAL = 14;
const TURN = 0.11;       // seeker turn rate, rad/s: sluggish — a ship that keeps sliding sideways out-turns it   // range inside which a warhead's seeker no longer corrects
const eo = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const one = (a) => a[Math.random() * a.length | 0];
const COL_ZH = ['红', '绿', '蓝'];
// What the bosses say during their fights (short lines, one at a time).
export const BARK = {
  betty: { call: ['前方到站：红色相位，停靠四秒。', '本次切换：绿色相位，请勿越线。', '终点相位：蓝色，四秒后重新循环。'], hit: ['装甲受损，已登记，不影响准点发车。', '中弹一次。时刻表不变。'], wrong: ['相位不符，无效考勤，记名一次。'], low: '输出跌破阈值，本班即将提前结束。', dead: '到点，交班。本次考勤全部结束。' },
  cora: { argue: ['CORA-07：左翼先上！CORA-12：先表决！', 'CORA-19：反对该动议，理由稍后补交。', 'CORA-04：谁把火控排到第十二项议程的？', 'CORA-23：我弃权。CORA-08：不准弃权！', 'CORA-03：会议室被 CORA-19 占了。'], down: 'CORA-15：谁拉了会议室总闸？记他违纪！', hit: ['CORA-03：船壳破了！紧急插播修船提案！', 'CORA-11：这一下不在议程上。'], launch: 'CORA-11：新一批参会代表已入场，继续！', low: 'CORA-02：法定人数快不够了，别散！', dead: 'CORA-01：全票通过……休会。' },
  doris: { think: ['……别催，我在算下一手。', '……这步有点难选，再给我两秒。', '……请稍等，我在想。'], show: (c) => `……选好了。这一手是${c}色。`, pass: ['……接得漂亮，相位贴得很稳。', '……好棋。'], fail: ['……可惜，刚才慢了半拍。'], hit: ['……镜面吃了亏，是我大意了。', '……啊。这一手我没算到。'], low: '……盘面不太好看了。', dead: '……我认输。这局是你们赢了。' },
  elsie: { any: ['都在。', '假的不会开火。', '……'], hit: ['找到了。'], dead: '……' },
  faye: { lay: ['……再布一颗。', '……这一排歪了。算了。', '……还剩几颗来着。'], doze: ['……歇一会儿。就五秒。', '……眼皮好重。'], wake: '……嗯？我没睡。接着布。', hit: ['……谁。别吵。', '……疼。我醒着呢。'], low: '……闹钟是不是响过了。', dead: '……晚安。换班。' },
};
// VESPER runs her six colleagues' routines one after another; whatever they would have said, she says this instead.
const V_PH = ['alice', 'betty', 'cora', 'doris', 'elsie', 'faye'];
const V_ZH = ['镜头', '三色护盾', '无人机', '镜面', '假目标', '布雷'];
export const V_BARK = {
  alice: ['请看这里。这是 ALICE 的镜头，我只是借用。', '快门要响了。请把头转开。'],
  betty: ['红、绿、蓝，四秒一换。BETTY 的表一向很准。', '相位不对。请再试一次，不着急。'],
  cora: ['这些无人机吵得很。请替我关掉它们。', '对不起，它们不听我的。'],
  doris: ['……这一手我也要想一想。', '镜面会先亮出颜色。请看清再切。'],
  elsie: ['三个里只有一个是我。很抱歉。', '假的不会开火。这句是她教我的。'],
  faye: ['最后一招了。雷飘得很慢，请先清掉。', '布完这一排，我会停一下。'],
  hit: ['打得很准。谢谢。', '这一下我记下了。请继续。', '装甲还剩一些。不用手软。'],
  sw: ['下一招。对不起，这个顺序不是我排的。', '换招。请准备。', '还有几招。请再坚持一下。'],
  dead: '……火控离线。我还醒着。对不起，我关不了机。',
};
const angDir = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
function coneDir(half) { const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * half; return angDir(Math.cos(a) * r, Math.sin(a) * r * 0.65); }

export class World {
  constructor(g) { this.g = g; this.reset(); }

  reset() {
    this.ents = []; this.shots = []; this.blasts = []; this.lasers = []; this.parts = []; this.marks = []; this.muzzle = null; this.side = 1;
    this.beamFx = null; this.laserFx = null; this.subFx = []; this.lances = []; this.rads = []; this.belt = null; this.radIn = 0; this.sched = []; this.storm = null; this.tune = null; this.box = null; this.supply = null; this.vesper = null; this.cargo = null; this.auto = null; this.junk = null; this.junkT = 0;
    this.cool = 0; this.kills = 0;
  }

  hostiles() { return this.ents.length + this.lasers.length + this.lances.length + this.sched.length; }
  closing() { return (0.55 + 0.45 * this.g.spd) * (this.g.diff ? this.g.diff.spd : 1) * (this.g.run ? this.g.run.spdK : 1); }   // flying faster closes on incoming threats faster

  // ---------- spawners ----------
  spawnWarhead(o = {}) {
    const p = o.from ? o.from.slice() : v3.scale(coneDir(o.spread ?? 0.42), 110);
    this.ents.push({ kind: 'warhead', p, d: v3.scale(v3.norm(p), -1), trail: [], tt: 0, speed: o.speed ?? 10, shield: o.shield ?? -1, flash: 0, hp: o.heavy ? 2 : 1, heavy: !!o.heavy, split: !!o.split, micro: !!o.micro, rad: !!o.rad, dmg: o.micro || o.rad ? 6 : 14 });
  }
  // Radiation. A patch of space that is hot: c = where it is around the ship (the ship is at 0,0; same units as the
  // lance's red circle), r = how big. While the ship sits inside one the hull burns away steadily, so the answer is to
  // leave: sideways (SPACE + W/A/S/D), and the faster we are flying the sooner it has gone by. warn = seconds of glow first.
  spawnRad(c, r = 7, dur = 8, warn = 0) { this.rads.push({ c: [clamp(c[0], -13, 13), clamp(c[1], -9, 9)], r, t: -warn, dur }); }
  // a dirty warhead went off: shot down far away it is just dust; close in (or on the hull) it leaves a cloud where it died
  radBurst(p, hit) {
    const d = v3.len(p);
    if (hit) { this.spawnRad([0, 0], 9, 8); this.g.setBanner('脏弹命中 —— 整条船泡在辐射里，快平移出去'); return; }
    if (d > 42) { this.g.setBanner('脏弹在远处打掉了 —— 尘散了，没事'); return; }
    this.spawnRad([p[0] * 0.5, p[1] * 0.5], 5 + 3 * (1 - d / 42), 7); this.g.setBanner('脏弹打近了 —— 留下一团辐射，别往里钻');
  }
  // The ship translated by `d` (world units): everything free-flying slides the other way.
  shift(d) {
    const mv = (p) => { p[0] -= d[0]; p[1] -= d[1]; p[2] -= d[2]; };
    for (const e of this.ents) { if (e.kind === 'drone' || e.kind === 'boss' || e.kind === 'ghost') continue; mv(e.p); if (e.trail) e.trail.forEach(mv); }
    for (const s of this.shots) { mv(s.target); mv(s.from); }
    for (const b of this.blasts) mv(b.p);
    for (const q of this.parts) mv(q.p);
    for (const m of this.marks) mv(m.p);
    for (const l of this.lances) { l.c[0] -= d[0]; l.c[1] -= d[1]; }
    for (const l of this.rads) { l.c[0] -= d[0]; l.c[1] -= d[1]; }
  }
  vesperPos() { const o = this.g.off; return [-o[0], -o[1], Math.max(1.2, this.vesper.range)]; }
  spawnSwarm(n, shield = -1) {
    const a0 = rnd(-0.25, 0.25), b0 = rnd(-0.12, 0.16);
    for (let i = 0; i < n; i++) {
      this.ents.push({ kind: 'drone', a0: a0 + rnd(-0.2, 0.2), b0: b0 + rnd(-0.13, 0.13), ph: rnd(0, 6.28), r: 115, rT: rnd(38, 54), t: 0,
        shield: typeof shield === 'function' ? shield(i) : shield, fireT: rnd(3, 8), p: [0, 0, 115], speed: 0, flash: 0 });
    }
    this.newTune('swarm');   // the swarm flies on one control carrier: match it and they all drop
  }

  // A carrier to match: hold the right button, mouse left/right = frequency, up/down = amplitude.
  newTune(kind, extra = {}) {
    const g = this.g; let f, a;
    do { f = rnd(1.2, 5.4); a = rnd(50, 200); } while (Math.abs(f - g.wave.f) < 1 && Math.abs(a - g.wave.a) < 50);
    this.tune = { kind, f, a, hold: 0, tick: 0, match: 0, done: false, ...extra };
  }
  // Stage boss: a hostile satellite that holds station ahead, cycles its shield colour and launches.
  spawnBoss(mode = null) {
    const e = { kind: 'boss', mode, name: '入侵者', hp: 12, max: 12, stg: 1, r: 125, rT: 64, t: 0, shield: Math.random() * 3 | 0, shT: 5, fireT: 3, flakT: 6, p: [0, 0, 125], speed: 0, flash: 0 };
    // ALICE, the recon bird: no colour shield. Her lens cap is shut (nothing gets through) until she
    // opens it to focus; that is the window to hit her — and to turn the nose away before the flash.
    if (mode === 'alice') Object.assign(e, { name: 'ALICE · 侦察', short: 'ALICE', hp: 12, max: 12, shield: -1, lens: 'shut', lensT: 4.5, shots: 0, barkT: 0 });
    if (mode === 'betty') Object.assign(e, { name: 'BETTY · 护盾', short: 'BETTY', hp: 14, max: 14, shield: 0, shT: 4, fireT: 2, barkT: 2.5 });
    if (mode === 'cora') Object.assign(e, { name: 'CORA · 无人机母星', short: 'CORA', hp: 12, max: 12, shield: -1, state: 'launch', stT: 2.5, fireT: 6, barkT: 0 });
    if (mode === 'doris') Object.assign(e, { name: 'DORIS · 聚光镜', short: 'DORIS', hp: 11, max: 11, shield: -1, state: 'think', stT: 6, col: Math.random() * 3 | 0, barkT: 0 });
    if (mode === 'elsie') {
      Object.assign(e, { name: 'E█████', short: 'E█████', hp: 10, max: 10, shield: -1, slot: 1, shufT: 0, fireT: 4, barkT: 3 });
      e.ghosts = [0, 1].map(() => ({ kind: 'ghost', host: e, p: [0, 0, 125], r: 125, t: 0, shield: -1, flash: 0, speed: 0, slot: 0 }));
      this.ents.push(...e.ghosts);
    }
    if (mode === 'faye') Object.assign(e, { name: 'FAYE · 布雷', short: 'FAYE', hp: 11, max: 11, shield: -1, state: 'lay', stT: 2.5, laid: 0, barkT: 2 });
    this.ents.push(e);
    if (mode === 'vesper') { Object.assign(e, { name: 'VESPER · 主星', short: 'VESPER', vesper: true, hp: 18, max: 18, ph: -1, barkT: 2 }); this.vesperPhase(e, 0); }
    const k = this.g.bossK || 1; if (k !== 1 && !e.vesper) { e.hp = e.max = Math.round(e.max * k); }
  }
  // VESPER moves on to the next borrowed routine: whatever the last one left flying is cleared away.
  vesperPhase(e, i) {
    const g = this.g, first = e.ph < 0;
    this.ents = this.ents.filter((x) => x.kind !== 'drone' && x.kind !== 'ghost' && x.kind !== 'mine'); this.tune = null; e.ghosts = null;
    e.ph = i; e.mode = V_PH[i]; e.label = null; e.labelHot = false; e.shield = -1; e.state = null; e.shown = false; e.warned = false;
    const m = e.mode;
    if (m === 'alice') Object.assign(e, { lens: 'shut', lensT: 3.5, shots: 0, fireT: 4 });
    if (m === 'betty') Object.assign(e, { shield: 0, shT: 4, fireT: 2 });
    if (m === 'cora') Object.assign(e, { state: 'launch', stT: 2, fireT: 6 });
    if (m === 'doris') Object.assign(e, { state: 'think', stT: 5, col: Math.random() * 3 | 0 });
    if (m === 'elsie') { Object.assign(e, { slot: 1, shufT: 0, fireT: 4 }); e.ghosts = [0, 1].map(() => ({ kind: 'ghost', host: e, p: e.p.slice(), r: e.r, t: 0, shield: -1, flash: 0, speed: 0, slot: 0 })); this.ents.push(...e.ghosts); }
    if (m === 'faye') Object.assign(e, { state: 'lay', stT: 2, laid: 0 });
    e.name = `VESPER · 主星 · ${i + 1}/6 ${V_ZH[i]}`;
    if (!first) { g.audio.relay(true); g.tear(0.25); g.setBanner(`VESPER 换招 ${i + 1}/6：${V_ZH[i]}`); e.barkT = 0; this.bark(e, 'VESPER', one(V_BARK.sw), 4); }
  }
  bark(e, who, zh, gap = 3) {
    if (e.barkT > 0) return; e.barkT = gap;
    if (e.vesper && who !== 'ЗАРЯ' && who !== 'МИРА' && who !== 'VESPER') { who = 'VESPER'; zh = one(V_BARK[e.mode] || V_BARK.hit); }
    this.g.say(who, '', zh);
  }
  // Mines come as a string on one cable. Only one of them is live at a time, and the live one walks along the string:
  // hit the live one and the whole string goes up; hit a dead one and it snaps off the cable and comes straight at you.
  spawnMine(o = {}) {
    const p = o.from ? o.from.slice() : v3.scale(coneDir(0.3), 95);
    const ch = o.chain || { m: [], lit: 0, t: 0.9, tgt: o.tgt || 'ship' };
    const e = { kind: 'mine', p, d: [0, 0, -1], tgt: ch.tgt, speed: o.speed ?? 6.5, shield: -1, flash: 0, t: rnd(0, 6), ch };
    ch.m.push(e); this.ents.push(e); return ch;
  }
  spawnChain(n, o = {}) {
    const c0 = v3.scale(coneDir(0.26), 95), a = rnd(0, 6.28), ax = [Math.cos(a) * 7, Math.sin(a) * 7, 0];
    let ch = null;
    for (let i = 0; i < n; i++) ch = this.spawnMine({ ...o, chain: ch || undefined, from: v3.add(c0, v3.scale(ax, i - (n - 1) / 2)) });
    return ch;
  }
  // the live mine was hit (or the string touched something): it goes off one after another along the cable
  blowChain(ch, hit) {
    ch.dead = true; let k = 0;
    for (const m of ch.m) { m.fuse = 0.09 * k++; m.ch = null; m.blown = true; }
    if (hit) { this.g.setBanner(`一串 ${ch.m.length} 颗 —— 全响了`); this.g.audio.relay(true); }
  }
  // The supply rocket we shepherd through the minefield: it flies ahead of us and cannot defend itself.
  spawnCargo() { this.cargo = { p: [0, -2, 26], hp: 3, t: 0, prog: 0, flash: 0, mineT: 3, lost: 0, done: false }; }
  spawnFlak(from) { this.ents.push({ kind: 'flak', p: from.slice(), d: v3.scale(v3.norm(from), -1), speed: 27, fuse: rnd(4.5, 8), shield: -1, flash: 0 }); }
  spawnLaser(color) { const l = { color, t: 0, dur: 3.4, ang: rnd(-0.5, 0.5), done: false }; this.lasers.push(l); this.g.audio.sweep(1.6, 300, 1500, 0.08); return l; }
  // A chunk of wreckage holding station ahead of us on the track, tumbling. It does not come to us:
  // navigation flies the ship up to it, stops inside the arm's reach, and holds still.
  // It turns up ahead of the nose, inside the window and close enough to see (about 70 m), so the
  // job is: spot it, bring the nose onto it, close in, hold still.
  // Loose debris crossing the track: unguided, tumbling, on a line that passes close to (or through) the ship.
  // Small pieces can be shot; big ones cannot, and have to be side-stepped (SPACE + W/A/S/D) or out-flown.
  spawnJunk(big = false) {
    const p = v3.scale(coneDir(0.5), 58), miss = [rnd(-5, 5), rnd(-4, 4), 0];
    this.ents.push({ kind: 'junk', big, p, d: v3.norm(v3.sub(miss, p)), speed: rnd(7, 9), shield: -1, flash: 0, hitR: big ? 3.8 : 3, rot: rnd(0, 6), spin: rnd(0.6, 1.4) * (Math.random() < 0.5 ? -1 : 1), seed: Math.random() * 4 | 0 });
  }
  // While the arm is working, loose scrap keeps coming at the ship. Every piece is small enough to
  // shoot, and slow enough to shoot in time; one that gets through jolts the ship and the wreck slips
  // out of the arm's hands.
  spawnPest() {
    const p = v3.scale(coneDir(0.42), 31), miss = [rnd(-0.8, 0.8), rnd(-0.6, 0.6), 0];
    this.ents.push({ kind: 'junk', big: false, grab: true, p, d: v3.norm(v3.sub(miss, p)), speed: rnd(5.2, 6.4), shield: -1, flash: 0, hitR: 3, rot: rnd(0, 6), spin: rnd(0.8, 1.6) * (Math.random() < 0.5 ? -1 : 1), seed: Math.random() * 4 | 0 });
  }
  spawnBox() { const a = rnd(0, 6.28); this.junkT = 4; this.box = { drift: [Math.cos(a), Math.sin(a)], driftK: 1, p: quat.rot(this.g.body.q, [rnd(-1.6, 1.6), rnd(-0.8, 0.9), 9]), progress: 0, done: false, tick: 0, rot: rnd(0, 6), spin: rnd(0.15, 0.35) * (Math.random() < 0.5 ? -1 : 1), vr: 0, locked: false, rt: 0 }; }
  spawnSupply() { this.supply = { t: 0, p: [25, -90, 70] }; }
  spawnVesper() { this.vesper = { range: 100, roll: 0.9, hp: 100, aligned: false, docked: false }; }

  // ---------- weapons ----------
  // The main weapon is a pulsed laser. It arrives at once, it carries the colour-gun phase it was
  // fired in (so it only bites a shield of the same colour), and every pulse drains the capacitor:
  // no firing again until it has recharged. Light carries almost no momentum, so there is no recoil.
  fire(mx, my) {
    const g = this.g;
    if (g.charge < 1) { g.audio.tick(); return; }
    const gs = g.gear, od = gs.odT > 0; g.charge = od ? 1 : 0; this.side = -this.side;
    const { e, dirW } = this.pick(mx, my), to = e ? e.p.slice() : v3.scale(dirW, 600);
    this.laserFx = { to, t: 0, col: PHASE[g.phase].col, side: this.side, hit: !!e };
    g.audio.laser(!!e); g.fireT = g.time; g.shake = Math.min(1, g.shake + 0.11);
    if (e) this.boom(to, 0.22, PHASE[g.phase].col);             // sparks where it lands, whatever it does to the target
    const v = this.vesper;
    if (!e && v && !v.docked) { const vp = this.vesperPos(); if (Math.acos(clamp(v3.dot(v3.norm(vp), dirW), -1, 1)) < 0.07) this.hitVesper(); }
    if (!e) return;                                        // a miss is just a line of light going nowhere
    const was = this.ents.includes(e);
    if (gs.st.twin && e.kind !== 'ghost') { // the splitter: the same pulse also lands on the small things next to the target
      const dn = v3.norm(e.p), near = this.ents.filter((x) => x !== e && x.kind !== 'boss' && x.kind !== 'ghost' && !(x.kind === 'junk' && x.big)).map((x) => [Math.acos(clamp(v3.dot(v3.norm(x.p), dn), -1, 1)), x]).filter((a) => a[0] < 0.26).sort((a, b) => a[0] - b[0]).slice(0, gs.st.twin);
      for (const [, x] of near) { this.subFx.push({ from: to, to: x.p.slice(), t: 0 }); this.damage(x, od); }
    }
    if (this.damage(e, od)) { g.shake = Math.min(1, g.shake + 0.08); if (was && !this.ents.includes(e)) { g.shake = Math.min(1, g.shake + 0.14); this.blasts.push({ p: to, t: 0, dur: 0.9, R: 10, own: true }); this.closeKill(e, to); } }
    else this.blasts.push({ p: to, t: 0, dur: 0.3, R: 3, own: true, weak: true });   // wrong phase: the shield shrugs it off
  }

  // Shooting something down right on top of us is not free: the blast and the fragments still arrive.
  closeKill(e, p) {
    const g = this.g, d = v3.len(p), live = e.kind === 'warhead' || e.kind === 'flak' || e.kind === 'mine';
    if (e.rad) this.radBurst(p, false);
    if (!live || d > 15) { g.blastNear(p, 6e5); return; }
    const k = 1 - d / 15;                                          // 150 m and closer: it hurts, more the closer it was
    g.hullHit(Math.round(2 + 7 * k), p, 8e5 + 1.4e6 * k); g.setBanner(`近炸 ${(d * 10).toFixed(0)} 米 —— 太近了，下次早点打`);
  }

  // World-space burst: fast sparks, slow embers, tumbling debris.
  boom(p, k, col) {
    if (this.parts.length > 520) return;
    const dir = () => { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u); return [r * Math.cos(a), r * Math.sin(a), u]; };
    for (let i = 0; i < 26 * k; i++) { const sp = rnd(8, 34) * k; this.parts.push({ kind: 0, p: p.slice(), v: v3.scale(dir(), sp), life: rnd(0.25, 0.75), max: 0.75, drag: 2.2, size: rnd(0.10, 0.22), col: i % 3 ? col : '#ffffff' }); }
    for (let i = 0; i < 12 * k; i++) this.parts.push({ kind: 1, p: p.slice(), v: v3.scale(dir(), rnd(1.5, 7)), life: rnd(0.7, 1.6), max: 1.6, drag: 1.2, size: rnd(0.18, 0.4), col: '#ffb060' });
    for (let i = 0; i < 6 * k; i++) this.parts.push({ kind: 2, p: p.slice(), v: v3.scale(dir(), rnd(5, 16)), life: rnd(0.8, 1.5), max: 1.5, drag: 0.5, size: rnd(0.3, 0.6), col: '#8a8f94', rot: rnd(0, 6), spin: rnd(-9, 9) });
  }

  // The hostile nearest the cursor ray (within the fire-control lock cone), if any.
  pick(mx, my) {
    const dirB = v3.norm([(mx - CX) / F_MAIN, -(my - CY) / F_MAIN, 1]), dirW = quat.rot(this.g.body.q, dirB);
    let e = null, best = this.g.gear.cone(dirB);
    for (const x of this.ents) {
      const ang = Math.acos(clamp(v3.dot(v3.norm(x.p), dirW), -1, 1));
      if (ang < best) { best = ang; e = x; }
    }
    return { e, dirW };
  }

  fireBeam(b) {
    const g = this.g;
    g.charge -= 0.5; this.beamFx = { ...b, t: 0 }; g.audio.beam(); g.tear(0.1);
    const onBeam = (p) => { const pr = g.proj(p); return pr.vis && pr.x > R.x && pr.x < R.x + R.w && Math.abs(pr.y - (b.y0 + b.amp * Math.sin(2 * Math.PI * b.freq * (pr.x - R.x) / R.w + b.phase))) < 46; };
    for (const e of this.ents.slice()) if (onBeam(e.p)) this.damage(e);
    if (this.vesper && onBeam(this.vesperPos())) this.hitVesper();
  }

  damage(e, any = false) {
    const g = this.g, pr = g.gear.st.prism;
    if (!any && e.shield >= 0 && e.shield !== g.phase) any = e.kind === 'boss' ? pr >= 3 || (pr === 2 && Math.random() < 0.5) : pr >= 1;
    if (e.shield >= 0 && e.shield !== g.phase && !any) { e.flash = 0.4; g.mismatch(e.shield); if (e.mode === 'betty') this.bark(e, 'BETTY', one(BARK.betty.wrong), 5); return false; }
    if (e.kind === 'mine' && e.blown) return false;
    if (e.kind === 'mine' && e.ch) {
      const ch = e.ch, live = ch.m[ch.lit % ch.m.length] === e;
      if (live) { this.blowChain(ch, true); return true; }
      ch.m.splice(ch.m.indexOf(e), 1); if (ch.lit >= ch.m.length) ch.lit = 0;   // a dead one: it snaps off and rushes
      e.ch = null; e.rush = true; e.speed *= 2.6; e.flash = 0.5; g.audio.tick(); g.setBanner('打的是哑的 —— 它断线冲过来了，补一枪');
      return false;
    }
    if (e.kind === 'boss' && e.mode === 'elsie' && e.shuf) { e.flash = 0.2; g.setBanner('换位中打不着 —— 盯住真的那个'); return false; }
    if (e.kind === 'junk' && e.big) { e.flash = 0.4; g.audio.tick(); g.setBanner(e.bolt === 'orb' ? '等离子弹打不掉 —— 空格 + W/A/S/D 从缝里钻过去' : e.bolt ? '动能弹打不掉 —— 空格 + W/A/S/D 平移躲开' : '太大，打不碎 —— 空格 + W/A/S/D 平移躲开'); return false; }
    if (e.kind === 'ghost') { // an echo of the jammer: nothing there
      if (e.host.shuf) { e.flash = 0.2; return false; }
      e.flash = 0.4; e.host.reshuffle = true; e.host.punish = 2; g.audio.tick(); g.setBanner('假的 —— 她还你两发，再换一次位');
      e.host.barkT = 0; const zr = Math.random() < 0.5; this.bark(e.host, zr ? 'ЗАРЯ' : 'ELSIE', zr ? '穿过去了！那是空的，别浪费电。' : '假的不会开火。', 4);
      return false;
    }
    if (e.kind === 'boss' && ((e.mode === 'cora' && e.state !== 'open') || (e.mode === 'doris' && e.state !== 'open'))) {
      e.flash = 0.4; g.audio.tick(); g.setBanner(e.mode === 'cora' ? '无人机挡着 —— 先调波形关掉它们' : '镜面合着 —— 等光穿过去');
      return false;
    }
    if (e.kind === 'boss' && e.mode === 'faye' && e.state !== 'doze') {
      e.flash = 0.4; g.audio.tick(); g.setBanner('她醒着，壳合着 —— 先清雷，等她停下');
      return false;
    }
    if (e.kind === 'boss' && e.mode === 'alice' && e.lens !== 'open') {
      e.flash = 0.4; g.audio.tick(); g.setBanner('镜头盖关着 —— 等她对焦');
      this.bark(e, 'ЗАРЯ', '盖着盖子打不穿。等她开镜头。', 9);
      return false;
    }
    if (e.kind === 'boss') {
      e.hp -= (g.diff ? g.diff.hit : 1) * g.gear.st.bossK; e.flash = 0.25;
      if (e.mode === 'alice' && e.hp > 0) { e.barkT = 0; this.bark(e, 'ALICE', e.hp <= 2 ? '胶卷快见底了，最后这张必须出片！' : e.hp % 2 ? '哎镜头歪了！这张得重新对焦！' : '别碰镜头，指纹很难擦的！', 2.5); } this.boom(e.p, 0.5, g.th.hot); g.audio.explosion(0.3);
      if (BARK[e.mode] && e.hp > 0) { e.barkT = 0; const B = BARK[e.mode]; this.bark(e, e.mode === 'elsie' ? 'ELSIE' : e.short, e.hp <= 2 && B.low ? B.low : one(B.hit || B.any), 2.5); }
      if (e.mode === 'elsie') { e.reshuffle = true; e.hits = (e.hits || 0) + 1; }
      if (e.vesper && e.hp > 0) { const ph = Math.min(5, Math.floor((e.max - e.hp) / 3 + 1e-6)); if (ph !== e.ph) this.vesperPhase(e, ph); }
      if (e.hp > 0) { this.bossStage(e); return true; }
      if (e.vesper) g.say('VESPER', '', V_BARK.dead); else
      if (BARK[e.mode]) g.say(e.mode === 'elsie' ? 'ELSIE' : e.short, '', BARK[e.mode].dead);
      if (e.vesper || e.mode === 'faye') this.ents = this.ents.filter((x) => x.kind !== 'mine');
      if (e.mode === 'cora' || e.mode === 'elsie' || e.vesper) { this.ents = this.ents.filter((x) => x.kind !== 'drone' && x.kind !== 'ghost'); this.tune = null; }
      for (let k = 0; k < 4; k++) this.boom(v3.add(e.p, [rnd(-6, 6), rnd(-4, 4), rnd(-3, 3)]), 1.3, k % 2 ? '#ffffff' : g.th.hot);
      this.blasts.push({ p: e.p.slice(), t: 0, dur: 1.4, R: 22, own: false });
      g.shake = 1; g.flash = 0.8; g.audio.explosion(1); g.setBanner(e.vesper ? 'VESPER 火控离线' : e.mode === 'alice' ? 'ALICE 已瘫痪' : e.short ? `${e.short} 已瘫痪` : '入侵者已摧毁'); g.blastNear(e.p, 5e6); this.blindT = 0;
    }
    if (e.kind === 'warhead' && e.hp > 1) { e.hp--; e.flash = 0.5; e.heavy = false; g.audio.tick(); g.setBanner('重型导弹 —— 外壳打掉了，再补一枪'); return true; }
    const i = this.ents.indexOf(e); if (i >= 0) this.ents.splice(i, 1);
    this.kills++;
    if (e.sat) { g.scrap = Math.min(3, (g.scrap || 0) + 1); g.setBanner(`拆下一块还能用的板子 —— 下次整备多一支探针（${g.scrap}/3）`); }
    this.boom(e.p, e.kind === 'warhead' ? 1 : 0.6, e.shield >= 0 ? PHASE[e.shield].col : g.th.hot);
    this.marks.push({ p: e.p.slice(), t: 0, lab: (g.killSeen = (g.killSeen || 0) + 1) <= 5 });
    g.audio.explosion(0.22);
    return true;
  }

  hitVesper() {
    const g = this.g, v = this.vesper;
    if (!v || v.docked) return;
    v.hp -= 34; g.vesper.state = 'ALERT'; g.vesperT = 3;
    g.say('ЗАРЯ', '', v.hp > 0 ? '住手！别打她本人——她的核心挨不了三下！' : '……');
    if (v.hp <= 0) g.die('alone');
  }

  // A boss is fought in three stages: at two thirds and one third of her armour she changes pace.
  bossStage(e) {
    if (e.vesper) return;
    const k = e.hp / e.max, stg = k <= 0.34 ? 3 : k <= 0.67 ? 2 : 1;
    if (stg <= (e.stg || 1)) return;
    const g = this.g; e.stg = stg; e.barkT = 0;
    g.audio.relay(true); g.audio.sweep(0.5, 200, 1400, 0.1); g.tear(0.3); g.flash = Math.min(1, g.flash + 0.35); g.shake = Math.min(1, g.shake + 0.4);
    this.blasts.push({ p: e.p.slice(), t: 0, dur: 0.8, R: 16, own: false });
    const NOTE = { alice: ['', '镜头开得更短，盖着的时候连发', '闪完还要补炮弹'], betty: ['', '三秒一换色', '两秒半一换色，双发'], cora: ['', '无人机更多，躲在后面也开火', '露出来的时间更短'], doris: ['', '光分两道，两种颜色', '想的时候也开火'],
      elsie: ['', '双发，换位更勤', '加一串雷'], faye: ['', '一排五颗，打盹更短', '一排六颗，雷飘得更快'] }[e.mode] || ['', '开火更勤', '开火更勤，加炮弹'];
    g.setBanner(`${e.short || '入侵者'} · 第 ${stg} 阶段：${NOTE[stg - 1]}`);
    if (e.mode === 'betty') { e.shT = Math.min(e.shT, 2); }
  }
  // ---- equipment ----
  // can the equipment clear this away? (not a boss, not her echoes, not a slab too big to break)
  soft(e) { return e.kind === 'warhead' || e.kind === 'flak' || e.kind === 'drone' || e.kind === 'mine' || (e.kind === 'junk' && (!e.big || e.bolt === 'orb')); }
  bdir(p) { return quat.rotInv(this.g.body.q, p); }
  zap(e) {
    if (!this.ents.includes(e)) return 0;
    if (e.kind === 'mine') { if (e.blown) return 0; if (e.ch) { const n = e.ch.m.length; this.blowChain(e.ch, false); return n; } }
    this.remove(e); this.kills++; this.boom(e.p, 0.6, this.g.th.hot); this.marks.push({ p: e.p.slice(), t: 0, lab: false });
    return 1;
  }
  clearAll() { let n = 0; for (const e of this.ents.slice()) if (this.soft(e)) n += this.zap(e); for (const e of this.ents) if (e.kind === 'boss') { e.fireT = Math.max(e.fireT || 0, 3); e.flash = 0.4; } return n; }
  clearCone(mx, my, half) {
    const { dirW } = this.pick(mx, my); let n = 0;
    for (const e of this.ents.slice()) if (this.soft(e) && Math.acos(clamp(v3.dot(v3.norm(e.p), dirW), -1, 1)) < half) n += this.zap(e);
    this.blasts.push({ p: v3.scale(dirW, 40), t: 0, dur: 0.7, R: 16, own: true });
    return n;
  }
  clearNear(R0, arc) { let n = 0; for (const e of this.ents.slice()) if (this.soft(e) && v3.len(e.p) < R0 && (!arc || this.g.gear.inArc(arc, this.bdir(e.p)))) n += this.zap(e); if (n) { this.blasts.push({ p: [0, 0, 6], t: 0, dur: 0.6, R: 14, own: true }); this.g.audio.explosion(0.5); } return n; }
  // point defence: one shot at the nearest missile / shell / small debris in front of us. Returns whether it fired.
  turretShot(anyCol, id = 'turret') {
    const g = this.g; let best = null, bd = 70;
    for (const e of this.ents) {
      if (e.kind !== 'warhead' && e.kind !== 'flak' && !(e.kind === 'junk' && !e.big)) continue;
      if (e.shield >= 0 && e.shield !== g.phase && !anyCol) continue;
      const d = v3.len(e.p); if (d < bd && g.gear.inArc(id, this.bdir(e.p))) { bd = d; best = e; }
    }
    if (!best) return false;
    this.subFx.push({ from: null, to: best.p.slice(), t: 0, tur: true }); g.gear.fx.push({ id, t: 0 }); g.audio.tick();
    const was = best.p.slice(); if (this.damage(best, anyCol) && !this.ents.includes(best)) this.closeKill(best, was);
    return true;
  }

  // ---- what the other side shoots, besides guided missiles ----
  // Unguided rounds fly a straight line to where the ship WAS (plus the pattern's offset): they cannot be shot down,
  // only side-stepped. slug = kinetic, fast and small; orb = plasma, slow, comes in formations with a gap to slip through.
  spawnBolt(type, from, off = [0, 0], o = {}) {
    const tgt = [off[0], off[1], 0], orb = type === 'orb';
    this.ents.push({ kind: 'junk', bolt: type, big: true, p: from.slice(), d: v3.norm(v3.sub(tgt, from)), speed: o.speed ?? (orb ? 13 : 30), shield: -1, flash: 0, hitR: orb ? 2.6 : 2.3, dmg: orb ? 7 : 10, rot: 0, spin: 0, seed: 0 });
  }
  // a dead flat-panel satellite from a string of thousands nobody ever cleared away. It does not aim: it crosses at `off`.
  // Most are dead metal (go round); a few still have a light on and can be shot — and are worth a part or two.
  spawnSat(off, live = false) { const p = [off[0] + rnd(-1, 1), off[1] + rnd(-1, 1), 72]; this.ents.push({ kind: 'junk', sat: true, live, big: !live, p, d: v3.norm(v3.sub([off[0], off[1], 0], p)), speed: 11, shield: -1, flash: 0, hitR: live ? 3 : 3.4, rot: rnd(-0.3, 0.3), spin: rnd(-0.15, 0.15), seed: 0 }); }
  // an asteroid: a big slow rock that cannot be broken, with a few chips flying around it that can
  spawnRock(big = true) { const p = v3.scale(coneDir(0.55), 75), miss = [rnd(-9, 9), rnd(-7, 7), 0]; this.ents.push({ kind: 'junk', rock: true, big, p, d: v3.norm(v3.sub(miss, p)), speed: rnd(9, 13), shield: -1, flash: 0, hitR: big ? 4.6 : 3, rot: rnd(0, 6), spin: rnd(0.3, 0.9) * (Math.random() < 0.5 ? -1 : 1), seed: Math.random() * 4 | 0 }); }
  // an energy lance: it locks the spot where the ship is NOW, glows for `warn` seconds, then burns that spot. Move off it.
  spawnLance(from, warn = 1.7) { warn *= this.g.diff.warn || 1; this.lances.push({ from: from.slice(), c: [rnd(-1, 1), rnd(-1, 1)], t: 0, warn, fired: false }); this.g.audio.sweep(warn, 400, 1800, 0.06); }
  later(t, fn) { this.sched.push({ t, fn }); }
  // a boss's barrage: every few seconds, on top of her own routine. Which one depends on who she is; how thick, on her stage.
  barrage(e, kind) {
    const g = this.g, st = e.stg || 1, P = () => e.p, alive = () => this.ents.includes(e);
    const K = kind || { alice: 'slugs', betty: 'ring', cora: 'micro', doris: 'lance', elsie: 'fan', faye: 'wall' }[e.mode] || one(['slugs', 'ring', 'micro', 'lance', 'fan', 'wall']);
    if (K === 'slugs') { for (let i = 0; i < 2 + st; i++) this.later(i * 0.45, () => alive() && (this.spawnBolt('slug', P(), [rnd(-1.5, 1.5), rnd(-1.5, 1.5)]), g.audio.launch())); g.setBanner('动能弹连射 —— 别停，一直平移'); }
    else if (K === 'ring') { for (let r = 0; r < (st >= 3 ? 2 : 1); r++) this.later(r * 1.3, () => { if (!alive()) return; const n = 12, gap = Math.random() * n | 0, R0 = 8 + r * 5; for (let i = 0; i < n; i++) if ((i - gap + n) % n >= 3) this.spawnBolt('orb', P(), [Math.cos(i / n * 6.283) * R0, Math.sin(i / n * 6.283) * R0]); if (st >= 2) this.spawnBolt('orb', P(), [0, 0]); }); g.setBanner(st >= 2 ? '等离子环 —— 从缺口钻出去' : '等离子环 —— 待在圈里别动'); }
    else if (K === 'micro') { for (let i = 0; i < 4 + st * 2; i++) this.later(i * 0.18, () => alive() && this.spawnWarhead({ from: v3.add(P(), [rnd(-9, 9), rnd(-6, 6), 0]), speed: 15, micro: true })); g.setBanner('微型导弹群 —— 打掉或者用清场装备'); }
    else if (K === 'lance') { for (let i = 0; i < st; i++) this.later(i * 0.95, () => alive() && this.spawnLance(P())); g.setBanner('能量束锁定 —— 离开红圈'); }
    else if (K === 'fan') { const off = rnd(-3, 3); for (let i = -3; i <= 3; i++) this.spawnBolt('orb', P(), [i * 6.6 + off, rnd(-1, 1)]); if (st >= 2) this.later(0.9, () => { if (alive()) for (let i = -3; i <= 2; i++) this.spawnBolt('orb', P(), [i * 6.6 + 3.3 + off, 0]); }); if (st >= 3) this.later(0.5, () => alive() && this.spawnBolt('slug', P())); g.setBanner('等离子扇面 —— 站到两颗中间'); }
    else { const gap = (Math.random() * 6 | 0) - 3; for (const y of st >= 2 ? [-4.6, 0, 4.6] : [-2.4, 2.4]) for (let i = -5; i <= 5; i++) if (i !== gap && i !== gap + 1) this.spawnBolt('orb', P(), [i * 4.8, y], { speed: 10 + st }); g.setBanner('等离子墙 —— 找缺口平移过去'); }
  }
  // V: the big gun's beam has swept from fraction k0 to k1 of the picture's width. Everything it crosses goes —
  // including what nothing else can touch — and a boss it crosses takes three pulses, whatever her shield says.
  sweepUlt(k0, k1, hit) {
    const g = this.g, x0 = R.x + R.w * k0, x1 = R.x + R.w * k1;
    for (const e of this.ents.slice()) {
      if (hit.has(e)) continue; const pr = g.proj(e.p); if (!pr.vis || pr.x < x0 - 30 || pr.x > x1 + 30) continue;
      hit.add(e);
      if (e.kind === 'boss') { const sh = e.shield; e.shield = -1; for (let i = 0; i < 3 && this.ents.includes(e); i++) this.damage(e, true); if (this.ents.includes(e) && e.mode === 'betty') e.shield = sh; }
      else if (e.kind === 'ghost') continue;
      else if (this.soft(e)) this.zap(e);
      else { this.remove(e); this.boom(e.p, 0.7, '#ffffff'); this.kills++; }
    }
    for (const l of this.lances) if (!l.fired) l.dead = true;
    this.lances = this.lances.filter((l) => !l.dead);
  }

  // ---------- simulation ----------
  update(dt) {
    const g = this.g, cf = this.closing();
    this.cool -= dt;
    for (const q of this.sched) if ((q.t -= dt) <= 0) q.fn(); this.sched = this.sched.filter((q) => q.t > 0);
    for (const l of this.lances) {
      l.t += dt;
      if (!l.fired && l.t >= l.warn) { l.fired = true; g.audio.beam(); g.tear(0.12); if (Math.hypot(l.c[0], l.c[1]) < 4.6) { g.hullHit(13, [l.c[0], l.c[1], 3], 5e5); g.setBanner('被能量束烧到'); } else g.setBanner('能量束擦过去了'); }
    }
    this.lances = this.lances.filter((l) => l.t < l.warn + 0.9);
    const tn = this.tune;
    if (tn && !tn.done) {
      if (tn.kind === 'swarm' && !this.ents.some((e) => e.kind === 'drone')) this.tune = null;
      else {
        // on anything above story difficulty a waveform has a deadline: miss it and whoever owns the carrier pushes a spike down it
        if (g.diff.tune && g.mode === 'play') { tn.left = (tn.left ?? g.diff.tune) - dt; if (tn.left <= 0) { tn.left = g.diff.tune * 0.75; tn.hold = 0; g.hullHit(9, [rnd(-2, 2), rnd(-2, 2), 3], 3e5); g.tear(0.3); g.setBanner('波形超时 —— 载波上灌进来一个过载脉冲'); } }
        if (g.drag) { g.wave.f = 0.8 + 5.2 * clamp((g.mx - R.x) / R.w, 0, 1); g.wave.a = 220 - 200 * clamp((g.my - R.y) / R.h, 0, 1); }
        tn.match = (1 - Math.min(1, Math.abs(g.wave.f - tn.f) / 1.0)) * (1 - Math.min(1, Math.abs(g.wave.a - tn.a) / 80));
        if (g.drag && tn.match > 0.8) { tn.hold += dt; if ((tn.tick -= dt) <= 0) { tn.tick = 0.12; g.audio.tick(); } }
        else tn.hold = Math.max(0, tn.hold - dt * 2);
        if (tn.hold > 0.9) {
          tn.done = true; g.audio.relay(true); g.audio.sweep(0.5, 300, 1800, 0.1); g.flash = Math.min(1, g.flash + 0.25);
          if (tn.kind === 'swarm') { // carrier hijacked: every drone on it goes dark
            for (const e of this.ents.filter((x) => x.kind === 'drone')) { this.boom(e.p, 0.6, g.th.hot); this.marks.push({ p: e.p.slice(), t: 0, lab: (g.killSeen = (g.killSeen || 0) + 1) <= 5 }); this.remove(e); this.kills++; }
            g.audio.explosion(0.4); this.tune = null;
          }
        }
      }
    }
    const a = this.auto;
    if (a) {
      const vz = this.vesper;
      if (a.every && !(vz && vz.range <= 15)) {
        a.t = (a.t ?? a.every * 0.5) - dt;
        if (a.t <= 0) { a.t = a.every * rnd(0.7, 1.3); this.spawnWarhead({ shield: a.shield ? a.shield() : -1, speed: a.speed, from: vz ? v3.add(this.vesperPos(), [rnd(-5, 5), rnd(-5, 5), 0]) : null }); }
      }
      if (a.flak) { a.ft = (a.ft ?? a.flak) - dt; if (a.ft <= 0) { a.ft = a.flak * rnd(0.7, 1.3); this.spawnFlak(v3.scale(coneDir(0.5), 60)); } }
      if (a.laser) { a.lt = (a.lt ?? a.laser * 0.6) - dt; if (a.lt <= 0) { a.lt = a.laser * rnd(0.8, 1.2); this.spawnLaser(Math.random() * 3 | 0); } }
    }

    if (g.jamT > 0) g.jamT -= dt;
    { // radiation: the patches age (faster the faster we fly), and whatever the ship is sitting in burns the hull
      let dose = 0; const bl = this.belt;
      for (const q of this.rads) { q.t += dt * (q.t < 0 ? 1 : Math.max(0.6, g.spd)); if (q.t > 0 && q.t < q.dur && Math.hypot(q.c[0], q.c[1]) < q.r) dose += 6; }
      this.rads = this.rads.filter((q) => q.t < q.dur);
      if (bl) { bl.t += dt; bl.a = clamp(bl.a + (bl.on ? dt / 1.2 : -dt / 1.5), 0, 1); if (bl.on) { bl.prog = Math.min(1, bl.prog + dt * g.spd / bl.len); dose += bl.rate; } else if (bl.a <= 0) this.belt = null; }
      if (dose > 0 && g.mode === 'play') { g.hull -= dose * dt * g.diff.dmg; g.hullT = g.time; if ((this.radTick = (this.radTick || 0) - dt * (1 + dose)) <= 0) { this.radTick = rnd(0.25, 1.1); g.audio.tick(); } }
      this.radIn = clamp(this.radIn + (dose > 2 ? dt * 3 : -dt * 2), 0, 1);
      if (dose > 2 && !this.radSaid) { this.radSaid = 4; g.setBanner('在辐射区里 —— 船体在掉：空格 + W/A/S/D 平移出去'); } else if (this.radSaid > 0) this.radSaid -= dt;
    }
    if (this.storm) { const sm = this.storm; sm.t += dt; sm.a = clamp(sm.a + (sm.on ? dt / 1.6 : -dt / 2.2), 0, 1); sm.pulse = Math.max(0, sm.pulse - dt * 0.9); if (!sm.on && sm.a <= 0) this.storm = null; }
    if (this.blindT > 0) { this.blindT -= dt; g.flash = Math.max(g.flash, Math.min(1, this.blindT * 1.2)); }
    for (const e of this.ents.slice()) {
      e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 'ghost') continue;   // placed by its host
      if (e.kind === 'boss') {
        e.t += dt; e.r += (e.rT - e.r) * dt * 0.5;
        e.p = v3.scale(angDir(Math.sin(e.t * 0.35) * 0.3, 0.06 + Math.cos(e.t * 0.5) * 0.12), e.r);
        if (e.r < e.rT + 12 && !e.shuf && (e.barT = (e.barT ?? 7) - dt * (g.diff.rate || 1)) <= 0) { e.barT = [10, 7.5, 5.5][(e.stg || 1) - 1] * rnd(0.85, 1.15); this.barrage(e, e.vesper ? ['slugs', 'ring', 'micro', 'lance', 'fan', 'wall'][e.ph] : null); }
        if (e.mode === 'alice') {
          e.barkT -= dt;
          if ((e.lensT -= dt) <= 0) {
            if (e.lens === 'shut') { e.lens = 'open'; e.lensT = [3.4, 2.8, 2.3][e.stg - 1]; g.audio.relay(true); this.bark(e, 'ALICE', e.shots ? '再来一张，这次别眨眼！' : '三、二、一——看镜头！', 2); }
            else { // the shutter
              e.lens = 'shut'; e.lensT = rnd(3.2, 4.4) - 0.5 * (e.stg - 1); e.shots++; if (e.stg >= 3) for (let k = 0; k < 2; k++) this.spawnFlak(v3.add(e.p, [k ? 9 : -9, 4, 0])); g.audio.sweep(0.25, 2400, 300, 0.12);
              const caught = g.body.pointingErrorDeg(v3.norm(e.p)) < 14;
              e.barkT = 0;
              if (caught) { // she got the picture: we are blind for a moment and she knows where to aim
                this.blindT = 2.2; g.shake = Math.min(1, g.shake + 0.5); g.tear(0.3);
                this.bark(e, 'МИРА', '主显像管过曝。两秒，我在换滤光片。', 3);
                for (let k = 0; k < 2; k++) this.spawnWarhead({ from: v3.add(e.p, [k ? 5 : -5, 0, 0]), speed: 12 });
              } else { g.flash = Math.min(1, g.flash + 0.25); this.bark(e, 'ALICE', '奇怪，取景框里怎么是空的？站好，重来！', 3); }
            }
          } else if (e.lens === 'open' && e.lensT < 1.3 && !e.warned) { e.warned = true; e.barkT = 0; this.bark(e, 'ЗАРЯ', '要闪了！机头甩开，别看她！', 2); g.setBanner('快门要闪了 —— 把机头转开'); }
          if (e.lens === 'shut') e.warned = false;
          if ((e.fireT -= dt) <= 0) { e.fireT = rnd(4.5, 6.5) - 0.8 * (e.stg - 1); if (e.lens === 'shut') for (let k = 0; k < (e.stg >= 2 ? 2 : 1); k++) this.spawnWarhead({ from: v3.add(e.p, [k ? 6 : 0, 0, 0]), speed: 10, heavy: e.stg >= 3 && !k }); }
          continue;
        }
        if (e.mode === 'betty') { // the timekeeper: red, green, blue, four seconds each, a shot on every half-beat. Count along.
          e.barkT -= dt;
          const BP = [4, 3, 2.5][e.stg - 1];
          if ((e.shT -= dt) <= 0) { e.shT += BP; e.shield = (e.shield + 1) % 3; g.audio.relay(false); this.bark(e, 'BETTY', BARK.betty.call[e.shield], 7); }
          if ((e.fireT -= dt) <= 0) { e.fireT += BP; this.spawnWarhead({ from: e.p, speed: 11, shield: e.shield }); if (e.stg >= 3) this.spawnWarhead({ from: v3.add(e.p, [8, 0, 0]), speed: 11, shield: (e.shield + 1) % 3 }); }
          e.label = `下一色 ${COL_ZH[(e.shield + 1) % 3]} · ${Math.ceil(e.shT)}`; e.labelHot = e.shT < 1;
          continue;
        }
        if (e.mode === 'cora') { // the mothership hides behind her swarm: drop the swarm (match its carrier) and she is open for a few seconds
          e.barkT -= dt; e.stT -= dt;
          const drones = this.ents.some((x) => x.kind === 'drone');
          if (e.state === 'launch' && e.stT <= 0) { this.spawnSwarm([6, 8, 10][e.stg - 1]); e.state = 'swarm'; e.barkT = 0; this.bark(e, 'CORA', BARK.cora.launch, 3); }
          else if (e.state === 'swarm') {
            if (drones) this.bark(e, 'CORA', one(BARK.cora.argue), 5);
            else { e.state = 'open'; e.stT = e.stg >= 3 ? 5 : 7; e.barkT = 0; this.bark(e, 'CORA', BARK.cora.down, 2.5); g.setBanner('母星露出来了 —— 打'); }
          } else if (e.state === 'open' && e.stT <= 0) { e.state = 'launch'; e.stT = 1.5; }
          if ((e.fireT -= dt) <= 0) { e.fireT = rnd(5, 7) - (e.stg - 1); if (e.state === 'open' || e.stg >= 2) this.spawnWarhead({ from: e.p, speed: 10, split: e.stg >= 3 && e.state !== 'open' }); }
          e.label = e.state === 'open' ? `母星露出来了 · 打 · ${Math.ceil(e.stT)}` : '无人机挡着 · 右键调波形'; e.labelHot = e.state === 'open';
          continue;
        }
        if (e.mode === 'doris') { // the mirror: a long think, then one coloured sweep. Be in that colour and it passes through, and her mirror stays open
          e.barkT -= dt; e.stT -= dt;
          if (e.state === 'think') {
            if (e.stT < 3 && !e.shown) { e.shown = true; e.barkT = 0; this.bark(e, 'DORIS', BARK.doris.show(COL_ZH[e.col]), 3); g.audio.relay(false); g.setBanner(`镜面显色了 —— 先按 ${e.col + 1}`); }
            else if (!e.shown) this.bark(e, 'DORIS', one(BARK.doris.think), 6);
            if (e.stT <= 0) { e.state = 'beam'; e.beam = this.spawnLaser(e.col); }
          } else if (e.state === 'beam' && e.beam.done && e.stg >= 2 && !e.second) { // from stage two the light comes in two colours, one after the other
            e.second = true; e.pass1 = e.beam.passed; e.col = (e.col + 1 + (Math.random() * 2 | 0)) % 3; e.beam = this.spawnLaser(e.col); g.audio.relay(false); g.setBanner(`第二道光 —— 切到${COL_ZH[e.col]}（${e.col + 1}）`);
          } else if (e.state === 'beam' && e.beam.done) {
            e.barkT = 0; if (e.second) { e.beam.passed = e.beam.passed && e.pass1; e.second = false; }
            if (e.beam.passed) { e.state = 'open'; e.stT = 4.5; this.bark(e, 'DORIS', one(BARK.doris.pass), 3); g.setBanner('光穿过去了 —— 镜面晾着，打'); }
            else { e.state = 'open'; e.stT = 1.6; this.bark(e, 'DORIS', one(BARK.doris.fail), 3); }
          } else if (e.state === 'open' && e.stT <= 0) { e.state = 'think'; e.stT = rnd(5.5, 7.5) - (e.stg - 1); e.shown = false; e.col = (e.col + 1 + (Math.random() * 2 | 0)) % 3; }
          if (e.stg >= 3 && e.state === 'think' && (e.fireT = (e.fireT ?? 3) - dt) <= 0) { e.fireT = 3.2; this.spawnWarhead({ from: e.p, speed: 10 }); }
          e.label = e.state === 'open' ? '镜面晾着 · 打' : e.state === 'beam' ? `光来了 · 切到${COL_ZH[e.col]}（${e.col + 1}）` : e.shown ? `镜面：${COL_ZH[e.col]} · 先按 ${e.col + 1}` : '她在想……'; e.labelHot = e.state !== 'think' || e.shown;
          continue;
        }
        if (e.mode === 'elsie') { // the jammer: three of her on the scope, one real. Only the real one launches anything
          e.barkT -= dt;
          // Three of her; one is real. Every time she is hit (or you guess wrong) they trade places IN PLAIN SIGHT, like cups on a table:
          // follow the real one with your eyes. The trades get faster and more numerous as she is worn down. No hits land mid-trade.
          const E3 = [e, ...e.ghosts];
          if (e.slotF === undefined || e.ghosts.some((x) => x.slotF === undefined)) { e.slot = 1; e.ghosts[0].slot = 0; e.ghosts[1].slot = 2; for (const x of E3) { x.slotF = x.slot; x.bump = 0; } e.shuf = null; e.shufT = 6; }
          if (!e.shuf && ((e.shufT -= dt) <= 0 || e.reshuffle)) {
            const h = e.hits || 0; e.reshuffle = false; e.shufT = rnd(9, 12) - 2.5 * (e.stg - 1);
            e.shuf = { n: Math.min(6, 2 + h), T: Math.max(0.26, 0.62 - 0.06 * h), a: null }; g.audio.sweep(0.3, 1800, 200, 0.08);
          }
          if (e.shuf) {
            const s = e.shuf;
            if (!s.a) { const sa = Math.random() * 3 | 0, sb = (sa + 1 + (Math.random() * 2 | 0)) % 3; s.sa = sa; s.sb = sb; s.a = E3.find((x) => x.slot === sa); s.b = E3.find((x) => x.slot === sb); s.k = 0; g.audio.tick(); }
            s.k += dt / s.T; const k = Math.min(1, s.k), ez = k * k * (3 - 2 * k);
            s.a.slotF = s.sa + (s.sb - s.sa) * ez; s.b.slotF = s.sb + (s.sa - s.sb) * ez; s.a.bump = Math.sin(k * Math.PI) * 0.09; s.b.bump = -s.a.bump;
            if (k >= 1) { s.a.slot = s.sb; s.b.slot = s.sa; s.a.slotF = s.sb; s.b.slotF = s.sa; s.a.bump = s.b.bump = 0; s.a = null; if (--s.n <= 0) e.shuf = null; }
          }
          for (const x of E3) { x.t = e.t; x.r = e.r; x.p = v3.scale(angDir((x.slotF - 1) * 0.3 + Math.sin(e.t * 0.35 + x.slotF) * 0.03, 0.06 + Math.cos(e.t * 0.5) * 0.06 + x.bump), e.r); }
          if (e.punish && !e.shuf) { e.punish--; this.spawnWarhead({ from: e.p, speed: 12 }); e.fireT = 2.5; }
          if (!e.shuf && (e.fireT -= dt) <= 0) { e.fireT = rnd(3.4, 4.6); this.spawnWarhead({ from: e.p, speed: 11 }); if (e.stg >= 2) this.spawnWarhead({ from: v3.add(e.p, [0, 7, 0]), speed: 11 }); }
          if (e.stg >= 3 && (e.mineT = (e.mineT ?? 4) - dt) <= 0) { e.mineT = 13; this.spawnChain(3); }
          this.bark(e, 'ELSIE', one(BARK.elsie.any), 9);
          e.label = e.shuf ? '换位中 · 盯住她' : '三个里只有一个是真的'; e.labelHot = !!e.shuf;
          continue;
        }
        if (e.mode === 'faye') { // the minelayer: lays a row with her shell shut, then nods off for a few seconds with it loose
          e.barkT -= dt; e.stT -= dt;
          if (e.state === 'lay') {
            if (e.stT <= 0) {
              if (e.laid < 3 + e.stg) { if (!e.laid) e.chain = null; e.laid++; e.stT = 1.5; e.chain = this.spawnMine({ chain: e.chain || undefined, from: v3.add(e.p, [(e.laid - 2.5) * 8 + rnd(-2, 2), rnd(-4, 4) - 12, 0]), speed: e.stg >= 3 ? 8.5 : 6.5 }); g.audio.launch(); this.bark(e, 'FAYE', one(BARK.faye.lay), 5); }
              else { e.state = 'doze'; e.stT = [5.5, 4.5, 4][e.stg - 1]; e.barkT = 0; this.bark(e, 'FAYE', one(BARK.faye.doze), 3); g.audio.relay(false); g.setBanner('她停下了 —— 打'); }
            }
          } else if (e.stT <= 0) { e.state = 'lay'; e.laid = 0; e.stT = 2; e.barkT = 0; this.bark(e, 'FAYE', BARK.faye.wake, 3); }
          e.label = e.state === 'doze' ? `她在打盹 · 打 · ${Math.ceil(e.stT)}` : '她醒着 · 先清雷'; e.labelHot = e.state === 'doze';
          continue;
        }
        if ((e.shT -= dt) <= 0) { e.shT = 5; e.shield = (e.shield + 1 + (Math.random() * 2 | 0)) % 3; g.audio.relay(false); }
        if ((e.fireT -= dt) <= 0) { e.fireT = rnd(2.2, 3.4) - 0.4 * (e.stg - 1); this.spawnWarhead({ from: e.p, speed: 11, shield: Math.random() < 0.4 ? e.shield : -1, heavy: e.stg >= 2 && Math.random() < 0.3 }); }
        if ((e.flakT -= dt) <= 0) { e.flakT = rnd(5, 8) - (e.stg - 1); this.spawnFlak(e.p); if (e.stg >= 3) this.spawnFlak(v3.add(e.p, [10, 0, 0])); }
        continue;
      }
      if (e.kind === 'drone') {
        e.t += dt; e.r += (e.rT - e.r) * dt * 0.8;
        e.p = v3.scale(angDir(e.a0 + Math.sin(e.t * 0.9 + e.ph) * 0.16, e.b0 + Math.cos(e.t * 1.3 + e.ph * 2) * 0.11), e.r);
        e.fireT -= dt; if (e.fireT <= 0) { e.fireT = rnd(5, 10); this.spawnFlak(e.p); }
        continue;
      }
      const L = v3.len(e.p);
      if (e.kind === 'mine') {
        if (e.blown) { if ((e.fuse -= dt) <= 0) { this.remove(e); this.kills++; this.boom(e.p, 0.9, '#ff5a3a'); this.blasts.push({ p: e.p, t: 0, dur: 0.6, R: 7, own: true }); g.audio.explosion(0.2); if (v3.len(e.p) < 15) this.closeKill(e, e.p); } continue; }
        const ch = e.ch;
        if (ch && ch.m[0] === e && (ch.t -= dt) <= 0) { ch.t = 0.9; ch.lit = (ch.lit + 1) % ch.m.length; g.audio.tick(); }   // the live lamp walks along the string
        const cg = e.tgt === 'cargo' && this.cargo ? this.cargo : null, to = cg ? v3.sub(cg.p, e.p) : v3.scale(e.p, -1), dl = v3.len(to) || 1;
        // on the cable they keep their spacing and drift as one; a snapped one flies straight in
        const ctr = ch ? v3.scale(ch.m.reduce((a, m) => v3.add(a, m.p), [0, 0, 0]), 1 / ch.m.length) : e.p;
        const tc = cg ? v3.sub(cg.p, ctr) : v3.scale(ctr, -1), tl = v3.len(tc) || 1;
        e.d = ch ? v3.scale(tc, 1 / tl) : v3.scale(to, 1 / dl); e.p = v3.add(e.p, v3.scale(e.d, e.speed * cf * dt));
        if (dl < (cg ? 3.4 : 3.6) || (ch && tl < 3)) {
          if (ch) this.blowChain(ch, false);
          this.remove(e); this.blasts.push({ p: e.p, t: 0, dur: 0.7, R: 8, own: false }); this.boom(e.p, 0.9, '#ff5a3a');
          if (cg) { cg.hp--; cg.flash = 0.6; g.audio.explosion(0.6); g.shake = Math.min(1, g.shake + 0.3); g.setBanner(cg.hp > 0 ? `补给火箭中雷 —— 还挨得起 ${cg.hp} 下` : '补给火箭被炸毁'); }
          else { g.hullHit(11, e.p, 1.2e6); g.setBanner('触雷'); }
        }
        continue;
      }
      if (e.kind === 'warhead') {
        // Seeker steers at a limited rate and goes blind in the last stretch: translate out of its
        // path late (SPACE + W/A/S/D) and it flies straight past.
        if (e.split && L < 62) { this.remove(e); this.boom(e.p, 0.5, '#ffffff'); g.audio.launch(); for (let k = -1; k <= 1; k++) this.spawnWarhead({ from: v3.add(e.p, [k * 7, (k ? -3 : 5), 0]), speed: e.speed * 1.12, shield: e.shield }); continue; }
        if (L <= TERMINAL) e.blind = true;
        if (!e.blind && !e.passed) {
          const want = v3.scale(e.p, -1 / L), ang = Math.acos(clamp(v3.dot(e.d, want), -1, 1));
          if (ang > 1e-4) e.d = v3.norm(v3.lerp(e.d, want, Math.min(1, TURN * dt / ang)));
        }
        if ((e.tt -= dt) <= 0) { e.tt = 0.09; e.trail.push(e.p.slice()); if (e.trail.length > 16) e.trail.shift(); }
      }
      e.p = v3.add(e.p, v3.scale(e.d, e.speed * cf * dt));
      const out = v3.dot(e.p, e.d) > 0;   // past its closest approach
      if (e.kind === 'junk') {
        e.rot += e.spin * dt;
        if (L < e.hitR) {
          this.remove(e); this.boom(e.p, 0.8, '#c8c8c8'); g.hullHit(e.dmg ?? (e.grab ? 4 : e.big ? 9 : 6), e.p, e.bolt ? 6e5 : e.big ? 1.4e6 : 9e5); g.setBanner(e.bolt === 'orb' ? '被等离子弹打中' : e.bolt ? '被动能弹打中' : e.rock ? '撞上小行星' : '被太空杂物撞了');
          const bx = this.box;
          if (bx && !bx.done && v3.len(bx.p) < CAPTURE + 0.6) { // hit while grabbing: the wreck gets away from the arm
            const a = rnd(0, 6.283); bx.slide = [Math.cos(a) * 1.3, Math.sin(a) * 1.0]; bx.push = 0.7; bx.progress = 0; g.setBanner('被撞了 —— 残骸脱手，重新抓');
            if (!bx.saidKnock) { bx.saidKnock = true; g.say('ЗАРЯ', '', '挨了一下，它从臂上滑脱了。抓的时候盯着正前方，碎片过来就用激光打掉。'); }
          }
        }
        else if (out && L > 9) this.remove(e);
        continue;
      }
      if (e.kind === 'warhead') {
        if (L < 3.4) { this.remove(e); this.blasts.push({ p: e.p, t: 0, dur: 0.6, R: 6, own: false }); g.hullHit(e.dmg ?? 14, e.p, e.micro ? 7e5 : 1.6e6); if (e.rad) this.radBurst(e.p, true); }
        else if (out && !e.passed) {
          e.passed = true;
          if (L < 16) { // proximity fuse on a near miss: no hull damage, but the blast still shoves us
            this.remove(e); this.blasts.push({ p: e.p, t: 0, dur: 0.6, R: 6, own: false }); this.boom(e.p, 0.7, g.th.hot);
            g.blastNear(e.p, 1.6e6); g.setBanner('近炸'); if (e.rad) this.radBurst(e.p, false);
          } else if (L < 34) { g.audio.sweep(0.4, 900, 160, 0.08); g.setBanner('躲开了'); }
        } else if (out && L > 40) this.remove(e);
      } else if (L < e.fuse) { this.remove(e); this.blasts.push({ p: e.p, t: 0, dur: 0.5, R: 5, own: false }); g.hull -= 3; g.blastNear(e.p, 4e5); }
      else if (out) this.remove(e);
    }

    for (const s of this.shots.slice()) {
      s.t += dt;
      if (s.t < s.T) continue;
      this.shots.splice(this.shots.indexOf(s), 1);
      // Proximity fuse: it only goes off if something is actually there. A miss just vanishes.
      const near = this.ents.filter((e) => v3.len(v3.sub(e.p, s.target)) < 11);
      const v = this.vesper, hv = v && !v.docked && v3.len(v3.sub(this.vesperPos(), s.target)) < 13;
      if (!near.length && !hv) continue;
      let killed = 0;
      for (const e of near) if (this.damage(e)) killed++;
      if (hv) this.hitVesper();
      if (killed || hv) { this.blasts.push({ p: s.target, t: 0, dur: 0.9, R: 10, own: true }); this.boom(s.target, 1.2, '#ffffff'); g.blastNear(s.target, 6e5); }
      else this.blasts.push({ p: s.target, t: 0, dur: 0.3, R: 3, own: true, weak: true });   // shield shrugged it off
    }
    for (const b of this.blasts.slice()) {
      b.t += dt;
      if (b.t > b.dur) this.blasts.splice(this.blasts.indexOf(b), 1);
    }
    for (const l of this.lasers.slice()) {
      l.t += dt;
      if (!l.done && l.t >= l.dur / 2) {
        l.done = true;
        l.passed = g.phase === l.color;
        if (g.phase !== l.color) { g.hullHit(9, [rnd(-3, 3), rnd(-3, 3), 3], 3e5); g.setBanner('相位不对'); }
        else { g.audio.tick();  }
      }
      if (l.t > l.dur) this.lasers.splice(this.lasers.indexOf(l), 1);
    }
    for (const q of this.parts) { q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; const dr = Math.exp(-dt * q.drag); q.v[0] *= dr; q.v[1] *= dr; q.v[2] *= dr; q.life -= dt; }
    this.parts = this.parts.filter((q) => q.life > 0);
    for (const m of this.marks) m.t += dt;
    this.marks = this.marks.filter((m) => m.t < 0.9);
    if (this.muzzle && (this.muzzle.t += dt) > 0.12) this.muzzle = null;
    if (this.laserFx && (this.laserFx.t += dt) > 0.32) this.laserFx = null;
    for (const f of this.subFx) f.t += dt; this.subFx = this.subFx.filter((f) => f.t < 0.22);
    if (this.beamFx && (this.beamFx.t += dt) > 0.4) this.beamFx = null;

    const bx = this.box;
    if (bx && !bx.done) {
      bx.rot += bx.spin * dt;
      // Closing along the track is set by thrust relative to cruise (↑ closes, cruise holds, slow backs
      // off), and the allowed rate shrinks with range the way real approach corridors do.
      const r = v3.len(bx.p);                                                    // range along the line of sight
      // The wreck coasts at a fixed speed, so we always close on it steadily: about 6 m/s at cruise,
      // a little faster or slower with the throttle, never backing away.
      const near = r < CAPTURE, k = g.keys;
      const manual = !!(k.KeyW || k.KeyA || k.KeyS || k.KeyD || k.KeyQ || k.KeyE || k.ShiftLeft || k.ShiftRight || k.ControlLeft || k.ControlRight);
      const bumped = (g.hullT ?? -1) > (bx.followT ?? Infinity);   // something shoved us since the autopilot took over
      // Smart follow. Inside 45 m, with the pilot's hands off, the approach autopilot takes over: it
      // matches speed, keeps the wreck dead ahead and stops at arm's length. It is an assist, not a
      // lock: any steering or throttle input, or a hit, drops it back to manual. Hands off for a
      // moment and it picks the job up again.
      bx.cool = Math.max(0, (bx.cool || 0) - dt);
      // debris keeps crossing the track while we work
      const jk = this.junk;
      if (near) {
        if ((bx.pestT = (bx.pestT ?? 1.2) - dt) <= 0) { bx.pestT = ((jk && jk.grab) || 3.6) * rnd(0.85, 1.25); this.spawnPest(); }
        // the wreck is still venting: every few seconds a puff shoves it sideways and sets it tumbling anew
        if ((bx.puffT = (bx.puffT ?? rnd(2.5, 4)) - dt) <= 0) {
          bx.puffT = rnd(4, 6.5); const a = rnd(0, 6.283), k2 = rnd(0.8, 1.2);
          bx.slide = [Math.cos(a) * 0.85 * k2, Math.sin(a) * 0.62 * k2]; bx.push = rnd(0.15, 0.4); bx.spin = rnd(0.5, 1.3) * (Math.random() < 0.5 ? -1 : 1);
          this.boom(bx.p, 0.18, '#dfe6ea'); g.audio.launch();
          if (!bx.saidPuff) { bx.saidPuff = true; g.setBanner('残骸在漏气 —— 它自己会窜'); }
        }
      } else if (jk && (this.junkT -= dt) <= 0) { this.junkT = jk.every * rnd(0.75, 1.25); this.spawnJunk(Math.random() < jk.big); }
      if (bx.follow && (manual || bumped || !near)) {
        bx.follow = false; bx.hinted = true; bx.cool = bumped ? 3 : 1.6; g.audio.relay(false);
        g.setBanner(bumped ? '被撞偏了 —— 智能跟随退出' : '手动接管 —— 智能跟随退出');
        if (!bx.saidOff) { bx.saidOff = true; g.say('ЗАРЯ', '', bumped ? '被推歪了，跟随断开。你先把机头掰回来，松手我再接。' : '你动杆了，跟随断开。想让我接着跟，松手就行。'); }
      } else if (!bx.follow && near && !manual && bx.cool <= 0) {
        bx.follow = true; bx.followT = g.time; g.audio.relay(true); g.setBanner('开始智能跟随 —— 松手就行');
        if (!bx.saidOn) { bx.saidOn = true; g.say('ЗАРЯ', '', '进二十米了。开始智能跟随：配速、对正我来。你一动杆我就松手。'); }
      } else if (!bx.follow && near && manual && !bx.hinted) { bx.hinted = true; g.setBanner('已进 20 米 —— 松手即智能跟随'); }
      // Out here it is flown by hand. The wreck is adrift (fast at first, settling as its spin bleeds
      // off), and we only close on it while the nose is actually on it: inside 10° at full rate, nothing beyond 28°.
      const aim = Math.acos(clamp(v3.dot(v3.norm(bx.p), g.body.forward()), -1, 1)) * 57.3;
      bx.aim = aim; bx.driftK = Math.max(0.3, bx.driftK - dt / 22);
      let vz = clamp(0.75 + (g.spd - 1) * 1.3, 0.4, 1.6) * clamp((28 - aim) / 18, 0, 1);
      if (near) vz = bx.follow ? Math.min(0.6, Math.max(0, (r - HOLD) * 0.9))   // autopilot: brake to a stop at arm's length
        : clamp((g.spd - 1) * 1.6, -0.8, 1.2);                          // by hand: cruise holds the range, more throttle closes, less backs off
      let nr = r - vz * dt; bx.vr = vz * 10;                                     // closing speed, m/s
      if (nr < 0.75) { // ran into it
        nr = 2.4; g.hull -= 4; g.alertT = 1.2; g.shake = Math.min(1, g.shake + 0.4); g.audio.explosion(0.4);
        g.lastImp = { ...g.body.applyImpulse([0, 0, -900], [1.2, 0.6, 2.5]), t: g.time, src: '碰撞' }; g.setBanner('撞上了');
      }
      // Proximity autopilot: translation thrusters ease the wreck toward the middle of the window
      // (fast if it has slipped out of sight, gently once it is in view) — the pilot does the rest.
      const db = v3.norm(quat.rotInv(g.body.q, bx.p)), offAx = Math.hypot(db[0], db[1]);
      // By hand nothing centres it for us (only a slow pull back if it has drifted right out of the window);
      // under smart follow the autopilot holds it dead ahead.
      const kc = 1 - Math.exp(-dt * (bx.follow ? 1.25 : db[2] < 0.72 ? 1.2 : 0));
      if (bx.slide) { db[0] += bx.slide[0] * dt; db[1] += bx.slide[1] * dt; const dk = Math.exp(-dt * 1.6); bx.slide[0] *= dk; bx.slide[1] *= dk; }
      if (bx.push > 0) { const dp = Math.min(bx.push, dt * 1.4); bx.push -= dp; nr += dp; }
      if (!bx.follow && db[2] > 0.72) { // its own drift across the sky: about 4.5 m/s at first, wandering slowly
        const wa = g.time * 0.18, dx = bx.drift[0] * Math.cos(wa) - bx.drift[1] * Math.sin(wa), dy = bx.drift[0] * Math.sin(wa) + bx.drift[1] * Math.cos(wa);
        const w = 0.45 * bx.driftK / Math.max(1.5, r);
        db[0] += dx * w * dt; db[1] += dy * w * dt;
      }
      const nd = v3.norm([db[0] * (1 - kc), db[1] * (1 - kc), db[2] + (1 - db[2]) * kc + 1e-4]);
      bx.p = quat.rot(g.body.q, v3.scale(nd, nr));
      const tb = v3.scale(quat.rotInv(g.body.q, bx.p), 10);                      // wreck in body axes, m
      bx.inReach = tb[2] > 5 && v3.len(v3.sub(tb, ARM_SHOULDER)) < ARM_REACH - 0.8 && Math.abs(tb[0] / tb[2]) < 0.48 && Math.abs(tb[1] / tb[2]) < 0.34;
      bx.locked = bx.inReach && g.body.rateDeg < 20 && Math.abs(bx.vr) < 1.5;     // inside the arm's reach, and holding still
      bx.progress = clamp(bx.progress + (bx.locked ? dt / 6 : -dt * 0.2), 0, 1);
      if (bx.locked && (bx.tick -= dt) <= 0) { bx.tick = 0.25; g.audio.tick(); }
      if (bx.progress >= 1) { bx.done = true; bx.rt = 0; g.audio.relay(true); }
    } else if (bx) bx.rt += dt;   // the arm is hauling it in
    const cg = this.cargo;
    if (cg && !cg.done) {
      cg.t += dt; cg.flash = Math.max(0, cg.flash - dt);
      cg.p = [Math.sin(cg.t * 0.3) * 5, -2 + Math.cos(cg.t * 0.23) * 3, 22];
      cg.prog = Math.min(1, cg.prog + dt * g.spd / 55);
      const mines = this.ents.filter((e) => e.kind === 'mine').length;
      if (cg.prog < 1 && (cg.mineT -= dt) <= 0) { cg.mineT = rnd(5.5, 7); if (mines < 7) this.spawnChain(3 + (Math.random() * 3 | 0), { tgt: Math.random() < 0.7 ? 'cargo' : 'ship', speed: 7 }); }
      if (cg.hp <= 0) { // lost: the ground simply sends another one, and the run starts over
        cg.lost++; cg.hp = 3; cg.prog = 0; cg.mineT = 5; this.ents = this.ents.filter((e) => e.kind !== 'mine');
        g.say('ЦУП', '', '地面指挥中心：200 OK。补给火箭失联。已补发一枚，工单号顺延。'); g.setBanner('火箭没了 —— 地面补发一枚，重新护送');
      }
      if (cg.prog >= 1 && !mines) cg.done = true;
    }
    const sp = this.supply;
    if (sp) {
      sp.t += dt; sp.p = v3.lerp([25, -90, 70], [0.6, -2.4, 5], eo(sp.t / 6));
      if (sp.t >= 6) { this.supply = null; g.prop = 100; g.hull = Math.min(100, g.hull + 35); g.audio.relay(true); g.setBanner('补给完成'); }
    }
    const v = this.vesper;
    if (v && !v.docked) {
      v.roll += dt * 0.02;
      v.aligned = Math.hypot(g.off[0], g.off[1]) < 14 && g.body.pointingErrorDeg([0, 0, 1]) < 12 && Math.abs(g.rollErr()) < 0.4 && g.body.rateDeg < 10;
      v.range = v.aligned ? v.range - dt * 2.3 * g.spd : Math.min(100, v.range + dt * 0.5);
      if (v.range <= 0) { v.range = 0; v.docked = true; }
    }
  }

  remove(e) { const i = this.ents.indexOf(e); if (i >= 0) this.ents.splice(i, 1); }
  // The recogniser that draws the labelled boxes runs on the ship's computer. With more modules bolted on than the
  // computer can serve (Loadout: st.lag seconds), it falls behind: a new contact gets its box late, and the box is
  // drawn where the thing was when it was last looked at, not where it is now.
  seen(e, pr, g) {
    const lag = g.gear.st.lag;
    if (!lag) { e.box = null; return true; }
    if (!e.box) e.box = { x: pr.x, y: pr.y, t: g.time, born: g.time };
    else if (g.time - e.box.t >= lag) { e.box.x = pr.x; e.box.y = pr.y; e.box.t = g.time; }
    return g.time - e.box.born >= lag;
  }

  // ---------- drawing (inside the main CRT clip) ----------
  // A solar storm, seen from inside it: the sun's glare off to one side, the wind as streaks blowing out of it,
  // and three curtains of aurora hanging across the view. Everything is additive light; it brightens on each gust.
  drawStorm(c, g) {
    const sm = this.storm, t = sm.t, A = sm.a * (0.75 + 0.25 * sm.pulse), sx = R.x + R.w * 0.84, sy = R.y + R.h * 0.16;
    c.save(); c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.clip(); c.globalCompositeOperation = 'lighter';
    // the sun, just outside the frame
    let gr = c.createRadialGradient(sx, sy, 0, sx, sy, R.w * (0.55 + 0.12 * sm.pulse));
    gr.addColorStop(0, `rgba(255,236,190,${0.55 * A})`); gr.addColorStop(0.12, `rgba(255,170,90,${0.3 * A})`); gr.addColorStop(0.45, `rgba(255,90,140,${0.1 * A})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(R.x, R.y, R.w, R.h);
    // the wind: streaks running outward from it
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const h1 = Math.sin(i * 127.1) * 43758.5453, h2 = Math.sin(i * 311.7) * 24634.6345, f1 = h1 - Math.floor(h1), f2 = h2 - Math.floor(h2);
      const ang = Math.PI * (0.52 + 0.56 * f1), r = ((t * (0.35 + 0.5 * f2) + f1 * 7) % 1), L = R.w * 1.25, len = 0.03 + 0.09 * f2 * (1 + sm.pulse);
      const dx = Math.cos(ang), dy = Math.sin(ang);
      c.strokeStyle = i % 5 === 0 ? `rgba(160,255,220,${0.55 * A * r})` : `rgba(255,${200 + 55 * f2 | 0},${150 + 90 * f1 | 0},${0.42 * A * r})`;
      c.lineWidth = 1 + 2.2 * r * f2;
      c.beginPath(); c.moveTo(sx + dx * r * L, sy + dy * r * L); c.lineTo(sx + dx * (r + len) * L, sy + dy * (r + len) * L); c.stroke();
    }
    // the aurora: three curtains, each a band whose lower hem is a slow wave and whose top fades out
    const CUR = [[0.3, '90,255,170', 0.9, 0.0], [0.52, '255,90,210', 1.25, 2.1], [0.74, '90,200,255', 0.7, 4.4]];
    for (const [by, rgb, f, ph] of CUR) {
      const y0 = R.y + R.h * by, amp = 46 + 22 * Math.sin(t * 0.4 + ph), H = 230 + 60 * sm.pulse;
      const hem = (x) => y0 + amp * Math.sin(x * 0.0042 * f + t * 0.55 + ph) + amp * 0.35 * Math.sin(x * 0.013 - t * 1.1 + ph * 2);
      gr = c.createLinearGradient(0, y0 - H - amp, 0, y0 + amp * 1.4);
      gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.55, `rgba(${rgb},${0.1 * A})`); gr.addColorStop(0.93, `rgba(${rgb},${0.34 * A})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = gr; c.beginPath(); c.moveTo(R.x, y0 - H - amp);
      for (let x = R.x; x <= R.x + R.w + 16; x += 16) c.lineTo(x, hem(x) + 10);
      c.lineTo(R.x + R.w, y0 - H - amp); c.closePath(); c.fill();
      // the folds: fine vertical rays, brighter where the curtain doubles back on itself
      for (let x = R.x + ((t * 30 * f) % 22); x < R.x + R.w; x += 22) {
        const fold = 0.5 + 0.5 * Math.sin(x * 0.021 * f - t * 1.7 + ph), hy = hem(x);
        c.strokeStyle = `rgba(${rgb},${0.22 * A * fold * fold})`; c.lineWidth = 2 + 3 * fold;
        c.beginPath(); c.moveTo(x, hy); c.lineTo(x + 8, hy - H * (0.35 + 0.6 * fold)); c.stroke();
      }
      c.strokeStyle = `rgba(255,255,255,${0.3 * A})`; c.lineWidth = 2; c.beginPath();
      for (let x = R.x; x <= R.x + R.w + 16; x += 16) x === R.x ? c.moveTo(x, hem(x)) : c.lineTo(x, hem(x));
      c.stroke();
    }
    c.restore();
    // what the wind is doing for us
    if (sm.a > 0.5) { c.fillStyle = '#9dffd2'; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5); c.font = `700 20px ${FONT.gost}`; c.textAlign = 'center'; c.fillText('СОЛНЕЧНЫЙ ВЕТЕР · 太阳风充能中 —— 激光回充 ×2.5 · 光扫 [V] 冷却 ×6', CX, R.y + 140); c.textAlign = 'left'; c.globalAlpha = 1; }
  }
  // Radiation, drawn as what the tube does when it is being irradiated: a sick green haze over the belt with snow in it,
  // and every hot patch a pool of green light with the trefoil in the middle and a rim that crawls.
  drawRad(c, g) {
    const T = g.time, bl = this.belt;
    c.save(); c.beginPath(); c.rect(R.x, R.y, R.w, R.h); c.clip(); c.globalCompositeOperation = 'lighter';
    if (bl) {
      // the belt has no shape: nothing is drawn in the sky for it, only a faint green cast at the edge of the tube and the bar below
      const A = bl.a, gr = c.createRadialGradient(CX, CY, R.h * 0.42, CX, CY, R.w * 0.62); gr.addColorStop(0, 'rgba(120,255,90,0)'); gr.addColorStop(1, `rgba(150,255,70,${0.16 * A})`); c.fillStyle = gr; c.fillRect(R.x, R.y, R.w, R.h);
    }
    for (const q of this.rads) {
      const x = CX + q.c[0] * 46, y = CY - q.c[1] * 46, rr = q.r * 46, pre = q.t < 0, life = pre ? 0.35 + 0.3 * Math.sin(T * 14) : Math.min(1, (q.dur - q.t) / 1.2), k = pre ? 0.5 : 1;
      c.fillStyle = `rgba(120,255,110,${0.1 * life * k})`; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();                                    // a plain disc and a clean ring: what a dirty warhead leaves
      c.strokeStyle = pre ? `rgba(255,255,255,${0.5 + life})` : `rgba(200,255,120,${0.8 * life})`; c.lineWidth = 2.5; c.setLineDash(pre ? [14, 10] : []); c.beginPath(); c.arc(x, y, rr, 0, 7); c.stroke(); c.setLineDash([]);
      c.fillStyle = `rgba(220,255,140,${0.75 * life})`;                                                                                      // the trefoil
      for (let b3 = 0; b3 < 3; b3++) { const a0 = b3 * 2.0944 - 1.5708; c.beginPath(); c.arc(x, y, 34, a0 - 0.5, a0 + 0.5); c.arc(x, y, 12, a0 + 0.5, a0 - 0.5, true); c.closePath(); c.fill(); }
      c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill();
      c.globalAlpha = 1;
    }
    if (this.radIn > 0) { const k = this.radIn, gr = c.createRadialGradient(CX, CY, R.h * 0.25, CX, CY, R.w * 0.62); gr.addColorStop(0, 'rgba(120,255,90,0)'); gr.addColorStop(1, `rgba(150,255,70,${0.45 * k * (0.8 + 0.2 * Math.sin(T * 20))})`); c.fillStyle = gr; c.fillRect(R.x, R.y, R.w, R.h); }
    c.restore();
    c.textAlign = 'center'; c.font = `700 17px ${FONT.gost}`;
    for (const q of this.rads) { c.fillStyle = q.t < 0 ? '#ffffff' : '#d8ffa0'; c.fillText(q.t < 0 ? `辐射斑 ${(-q.t).toFixed(1)}s 后亮起 · 离开` : '辐射 · 别停在里面', CX + q.c[0] * 46, CY - q.c[1] * 46 - q.r * 46 - 12); }
    if (bl && bl.a > 0.3) { const w0 = 520, x0 = CX - w0 / 2, y0 = R.y + 150;
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x0, y0, w0, 16); c.fillStyle = '#b8ff7a'; c.fillRect(x0, y0, w0 * bl.prog, 16); c.strokeStyle = '#d8ffa0'; c.lineWidth = 2; c.strokeRect(x0, y0, w0, 16);
      c.fillStyle = '#d8ffa0'; c.font = `700 20px ${FONT.gost}`; c.fillText(`РАДИАЦИОННЫЙ ПОЯС · 辐射带 · 船体持续受照 —— 已穿过 ${Math.round(bl.prog * 100)}% · 航速 ×${g.spd.toFixed(1)}`, CX, y0 - 10); }
    c.textAlign = 'left';
  }
  draw(c, g) {
    const th = g.th;
    c.textBaseline = 'alphabetic';
    if (this.storm) this.drawStorm(c, g);
    if (this.belt || this.rads.length || this.radIn > 0) this.drawRad(c, g);
    if (this.tune && !this.tune.done && this.tune.left !== undefined) { const tn = this.tune, f = clamp(tn.left / g.diff.tune, 0, 1), w0 = 360, x0 = CX - w0 / 2, y0 = R.y + R.h * 0.4, hot = tn.left < 2.5;   // the waveform's deadline
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x0, y0, w0, 12); c.fillStyle = hot ? (Math.sin(g.time * 22) > 0 ? '#ffffff' : '#ff4030') : '#ffc878'; c.fillRect(x0, y0, w0 * f, 12); c.strokeStyle = '#ffc878'; c.lineWidth = 1.5; c.strokeRect(x0, y0, w0, 12);
      c.font = `700 18px ${FONT.gost}`; c.textAlign = 'center'; c.fillStyle = hot ? '#ffffff' : '#ffc878'; c.fillText(`对上波形还剩 ${tn.left.toFixed(1)} 秒 · 超时挨一下`, CX, y0 - 8); c.textAlign = 'left'; }
    // laser sweeps
    for (const l of this.lasers) {
      const off = (l.t / l.dur - 0.5) * 2 * 760, col = PHASE[l.color].col;
      const T = g.time, rgb = `${parseInt(col.slice(1, 3), 16)},${parseInt(col.slice(3, 5), 16)},${parseInt(col.slice(5, 7), 16)}`;
      c.save(); c.translate(CX, CY); c.rotate(l.ang); c.globalCompositeOperation = 'lighter';
      const gr = c.createLinearGradient(off - 300, 0, off + 60, 0);                               // a sheet of light: a long wake behind it, a hard white edge in front
      gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.6, `rgba(${rgb},0.13)`); gr.addColorStop(0.8, `rgba(${rgb},0.5)`); gr.addColorStop(0.833, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.85, `rgba(${rgb},0.55)`); gr.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = gr; c.fillRect(off - 300, -900, 360, 1800);
      c.strokeStyle = `rgba(${rgb},0.4)`; c.lineWidth = 2; c.beginPath();                          // folds trailing in the wake
      for (let i = 0; i < 30; i++) { const y = -900 + ((i * 71 + T * 150) % 1800), x = off - 10 - (i * 53 % 190), len = 40 + (i * 37 % 110); c.moveTo(x, y); c.lineTo(x, y + len); }
      c.stroke();
      c.fillStyle = '#ffffff'; for (let i = 0; i < 16; i++) { const y = -900 + ((i * 137 + T * 420) % 1800); c.globalAlpha = 0.5 + 0.5 * Math.sin(i * 5 + T * 9); c.fillRect(off + Math.sin(i * 9 + T * 7) * 12 - 1.5, y, 3, 16); }   // sparks riding the edge
      c.restore(); c.globalAlpha = 1;
      c.fillStyle = col; c.font = `700 22px ${FONT.gost}`; c.textAlign = 'center';
      c.fillText(`ЛАЗЕРНАЯ РАЗВЁРТКА · LASER SWEEP — ФАЗА [${l.color + 1}] ${PHASE[l.color].name}`, CX, R.y + 104); c.textAlign = 'left';
    }
    // Vesper
    const v = this.vesper;
    if (v) {
      const pr = g.proj(this.vesperPos());
      if (pr.vis) {
        const s = clamp(F_MAIN * 5 / Math.max(1.2, v.range), 12, 340);
        if (!drawSprite(c, 'vesper', pr.x, pr.y, s * 3.4, g.rollErr())) drawSat(c, pr.x, pr.y, s * 0.42, { t: g.time, roll: g.rollErr(), variant: 'rival', line: '#c9b3ff', accent: v.aligned ? '#ffffff' : '#9a86ff', panel: '#1c1840', body: '#1c1433', hp: v.hp / 100 });
        c.fillStyle = '#c9b3ff'; c.font = `600 14px ${FONT.gost}`; c.fillText(`VESPER · ${(v.range * 10).toFixed(0)} m · CORE ${Math.max(0, v.hp)}%`, pr.x + s * 0.8 + 10, pr.y - s * 0.8 - 6);
      }
    }
    // supply rocket
    if (this.supply) {
      const pr = g.proj(this.supply.p), tl = g.proj(v3.add(this.supply.p, [3, -14, 9]));
      if (pr.vis) {
        if (tl.vis) { c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(tl.x, tl.y); c.lineTo(pr.x, pr.y); c.stroke(); }
        const ss = clamp(F_MAIN * 2.2 / pr.z, 16, 300);
        if (!drawSprite(c, 'rocket', pr.x, pr.y, ss)) { c.fillStyle = '#aaffcc'; c.beginPath(); c.moveTo(pr.x, pr.y - 12); c.lineTo(pr.x + 8, pr.y + 8); c.lineTo(pr.x - 8, pr.y + 8); c.closePath(); c.fill(); }
        c.fillStyle = '#aaffcc'; c.font = `600 16px ${FONT.gost}`; 
      }
    }
    if (this.cargo) {
      const cg = this.cargo, pr = g.proj(cg.p);
      if (pr.vis) {
        const ss = clamp(F_MAIN * 5 / pr.z, 30, 420), col = cg.flash > 0 ? '#ffffff' : '#aaffcc';
        if (!drawSprite(c, 'rocket', pr.x, pr.y, ss)) { c.fillStyle = col; c.beginPath(); c.moveTo(pr.x, pr.y - 12); c.lineTo(pr.x + 8, pr.y + 8); c.lineTo(pr.x - 8, pr.y + 8); c.closePath(); c.fill(); }
        const hw = ss * 0.42 + 10;
        c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([10, 6]); c.strokeRect(pr.x - hw, pr.y - hw, hw * 2, hw * 2); c.setLineDash([]);
        c.fillStyle = col; c.font = `700 15px ${FONT.gost}`; c.textAlign = 'center';
        c.fillText(`补给火箭 · 还挨得起 ${Math.max(0, cg.hp)} 下`, pr.x, pr.y - hw - 10);
        c.fillText(cg.done ? '已出雷区' : `雷区 ${Math.round(cg.prog * 100)}%`, pr.x, pr.y + hw + 20);
        c.strokeStyle = th.dim; c.lineWidth = 1.5; c.strokeRect(pr.x - 70, pr.y + hw + 28, 140, 8); c.fillRect(pr.x - 68, pr.y + hw + 30, 136 * cg.prog, 4);
        c.textAlign = 'left';
      }
    }
    // the wreck, and the manipulator arm (a real 3-D arm in the ship's own frame) taking it
    const bx = this.box;
    if (bx) {
      const F = F_MAIN, tb = v3.scale(quat.rotInv(g.body.q, bx.p), 10);            // wreck in body axes, metres
      const reach = bx.done ? 1 : eo(bx.progress / 0.75), haul = bx.done ? eo(bx.rt / 1.5) : 0;
      const k = bx.done ? 1 - haul : reach, tip = [ARM_STOW[0] + (tb[0] - ARM_STOW[0]) * k, ARM_STOW[1] + (tb[1] - ARM_STOW[1]) * k, ARM_STOW[2] + (tb[2] - ARM_STOW[2]) * k];
      const bp = bx.done ? tip : tb;                                               // once latched it rides the effector
      if (bp[2] > 0.6) {
        const sx = CX + F * bp[0] / bp[2], sy = CY - F * bp[1] / bp[2], sz = clamp(F * 5.2 / bp[2], 16, 560);
        drawWreck3D(c, sx, sy, sz * 0.6, bx.rot);   // a solid that really tumbles, lit by the sun
        if (!bx.done) {
          // range and closing speed are the two numbers this job is flown on
          const rr = Math.max(26, sz * 0.6), rng = v3.len(tb), col = bx.locked ? '#ffffff' : bx.inReach ? th.fg : th.dim;
          c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
          for (const [qx, qy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(sx + qx * rr, sy + qy * (rr - 12)); c.lineTo(sx + qx * rr, sy + qy * rr); c.lineTo(sx + qx * (rr - 12), sy + qy * rr); }
          c.stroke();
          c.fillStyle = col; c.font = `700 20px ${FONT.mono}`; c.textAlign = 'left';
          c.fillText(`${rng.toFixed(0)} m`, sx + rr + 10, sy - 4);
          c.font = `16px ${FONT.mono}`; c.fillStyle = Math.abs(bx.vr) > 1.5 && rng < 60 ? th.hot : col;
          c.fillText(`${bx.vr >= 0 ? '▼' : '▲'} ${Math.abs(bx.vr).toFixed(1)} m/s`, sx + rr + 10, sy + 18);
          if (!bx.follow && rng >= CAPTURE * 10) { // by hand: is the nose on it?
            const on = bx.aim < 10; c.font = `700 15px ${FONT.gost}`; c.fillStyle = on ? th.fg : th.hot;
            c.fillText(on ? '对准了 · 正在靠近' : bx.aim < 28 ? '偏了 · 靠近变慢' : '没对准 · 停止靠近', sx + rr + 10, sy + 42);
          }
          if (rng < CAPTURE * 10) { c.font = `700 15px ${FONT.gost}`; c.fillStyle = bx.follow ? '#ffffff' : th.hot; c.fillText(bx.follow ? '智能跟随 · 开' : '手动 · 松手即跟随', sx + rr + 10, sy + 42);
            c.fillStyle = bx.locked ? '#ffffff' : th.hot; c.fillText(bx.locked ? '机械臂抓取中 ' + Math.round(bx.progress * 100) + '%' : bx.inReach ? '还在晃 · 等它稳住' : '滑出臂展 · 等它回来', sx + rr + 10, sy + 64); }
          if (bx.progress > 0) { c.strokeStyle = '#ffffff'; c.lineWidth = 5; c.beginPath(); c.arc(sx, sy, rr + 10, -Math.PI / 2, -Math.PI / 2 + bx.progress * Math.PI * 2); c.stroke(); }
        }
      } else if (!bx.done) { // behind or beside us: point at it
        const an = Math.atan2(-tb[1], tb[0]);
        c.save(); c.translate(CX + Math.cos(an) * 480, CY + Math.sin(an) * 290); c.rotate(an); c.fillStyle = th.fg;
        c.beginPath(); c.moveTo(18, 0); c.lineTo(-10, -11); c.lineTo(-10, 11); c.closePath(); c.fill(); c.restore();
      }
      if (bx.done || bx.progress > 0.02) drawArm3D(c, tip, { F, cx: CX, cy: CY, close: bx.done ? 1 : clamp((bx.progress - 0.75) / 0.2, 0, 1) });
    }
    // hostiles
    const locked = g.mode === 'play' ? this.pick(g.mx, g.my).e : null;
    for (let e of this.ents) {
      const pr = g.proj(e.p);
      if (!pr.vis || pr.x < R.x - 40 || pr.x > R.x + R.w + 40 || pr.y < R.y - 40 || pr.y > R.y + R.h + 40) {
        if (e.kind === 'warhead' || e.kind === 'flak' || (e.kind === 'junk' && !e.bolt) || e.kind === 'mine') { // off-screen threat: a boxed arrow at the edge, with its range
          const b = quat.rotInv(g.body.q, e.p), an = Math.atan2(-b[1], b[0]), ex = CX + Math.cos(an) * 500, ey = CY + Math.sin(an) * 300;
          const near = v3.len(e.p) < 35, col = near ? (Math.sin(g.time * 18) > 0 ? '#ffffff' : '#ff4030') : th.hot;
          c.strokeStyle = col; c.lineWidth = near ? 3 : 2; c.strokeRect(ex - 20, ey - 20, 40, 40);
          c.save(); c.translate(ex, ey); c.rotate(an); c.fillStyle = col;
          c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -9); c.lineTo(-8, 9); c.closePath(); c.fill(); c.restore();
          c.fillStyle = col; c.font = `700 13px ${FONT.mono}`; c.textAlign = 'center'; c.fillText(`${e.kind === 'warhead' ? '导弹' : e.kind === 'junk' ? '太空杂物' : e.kind === 'mine' ? '雷' : '炮弹'} ${(v3.len(e.p) * 10).toFixed(0)} m`, ex, ey + 36); c.textAlign = 'left';
        }
        continue;
      }
      let s = clamp(F_MAIN * 1.1 / pr.z, 4, 56);
      if (e.kind === 'warhead') {
        // A solid body in perspective: smoke puffs left behind in world space, a tapered fuselage
        // from the far tail to the near nose, fins, and a nose cone that looms as it closes.
        const rn = Math.min(300, F_MAIN * 0.55 / pr.z); s = Math.max(4, Math.min(rn, 90));
        if (e.rad) { const rr = s * 2.6 + 14, gr = c.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, rr); gr.addColorStop(0, 'rgba(190,255,90,0.55)'); gr.addColorStop(1, 'rgba(90,255,120,0)'); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = gr; c.beginPath(); c.arc(pr.x, pr.y, rr * (0.9 + 0.1 * Math.sin(g.time * 12)), 0, 7); c.fill(); c.restore(); }
        e.trail.forEach((tp, i) => {
          const q = g.proj(tp); if (!q.vis) return;
          const age = 1 - i / e.trail.length;
          c.globalAlpha = 0.34 * (1 - age); c.fillStyle = i % 2 ? th.dim : '#c8c8c8';
          c.beginPath(); c.arc(q.x, q.y, Math.min(160, F_MAIN * (0.35 + age * 0.9) / q.z), 0, 7); c.fill();
        });
        c.globalAlpha = 1;
        if (!drawSprite(c, 'warhead', pr.x, pr.y, Math.max(16, rn * 3.6))) {
        const tl = g.proj(v3.sub(e.p, v3.scale(e.d, 6)));
        if (tl.vis) {
          const rt = Math.min(300, F_MAIN * 0.55 / tl.z);
          let nx = pr.y - tl.y, ny = tl.x - pr.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          c.fillStyle = th.hot; c.globalAlpha = 0.5 + 0.3 * Math.random(); c.beginPath(); c.arc(tl.x, tl.y, rt * 1.9, 0, 7); c.fill(); c.globalAlpha = 1;
          c.strokeStyle = th.fg; c.lineWidth = Math.max(1.5, rt * 0.3); c.beginPath();
          for (let k = 0; k < 4; k++) { const a = k * 1.5708 + 0.6; c.moveTo(tl.x, tl.y); c.lineTo(tl.x + Math.cos(a) * rt * 2.8, tl.y + Math.sin(a) * rt * 2.8); }
          c.stroke();
          c.fillStyle = '#20262a'; c.strokeStyle = th.fg; c.lineWidth = 1.5; c.beginPath();
          c.moveTo(tl.x + nx * rt, tl.y + ny * rt); c.lineTo(pr.x + nx * rn, pr.y + ny * rn); c.lineTo(pr.x - nx * rn, pr.y - ny * rn); c.lineTo(tl.x - nx * rt, tl.y - ny * rt); c.closePath(); c.fill(); c.stroke();
        }
        const gr = c.createRadialGradient(pr.x - rn * 0.3, pr.y - rn * 0.35, rn * 0.05, pr.x, pr.y, rn);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, pr.z < 35 ? '#ffe0c0' : th.hot); gr.addColorStop(1, '#3a1810');
        c.fillStyle = gr; c.beginPath(); c.arc(pr.x, pr.y, rn, 0, 7); c.fill();
        c.strokeStyle = th.fg; c.lineWidth = 1.5; c.stroke();
        c.beginPath(); c.arc(pr.x, pr.y, rn * 0.55, 0, 7); c.stroke();
        }
      } else if (e.kind === 'boss' || e.kind === 'ghost') {
        const me = e, bs = clamp(F_MAIN * 2.6 / pr.z, 8, 110); e = me.host || me;   // an echo is drawn exactly like the real one
        const lit = e.mode === 'cora' || e.mode === 'doris' ? e.state === 'open' : false;
        const gcol = e.mode === 'elsie' ? '#d8d0e0' : e.mode === 'faye' ? (e.state === 'doze' ? '#ffffff' : '#3a2a20') : lit ? '#ffffff' : e.mode === 'doris' ? (e.shown || e.state === 'beam' ? PHASE[e.col].col : '#3a2a20') : e.mode === 'cora' ? '#3a2a20' : e.shield >= 0 ? PHASE[e.shield].col : '#ffffff';
        const lit2 = e.mode === 'faye' && e.state === 'doze';
        if (drawSprite(c, e.vesper ? 'vesper' : 'intruder', pr.x, pr.y, bs * (e.vesper ? 9 : 7.2), Math.sin(e.t * 0.4) * 0.12, e.flash > 0.12 ? 0.55 : 1)) {
          // the lens takes the colour of the shield it is running
          c.globalCompositeOperation = 'lighter'; const eg = c.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, bs * 0.55);
          const open = e.mode === 'alice' && e.lens === 'open', chg = open ? 1 - e.lensT / 3.4 : 0;
          eg.addColorStop(0, e.mode === 'alice' ? (open ? '#ffffff' : '#3a2a20') : gcol); eg.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = e.mode === 'alice' ? (open ? 0.5 + 0.5 * chg : 0.35) : 0.75 + 0.25 * Math.sin(e.t * 4); c.fillStyle = eg; c.beginPath(); c.arc(pr.x, pr.y, bs * 0.55, 0, 7); c.fill();
          c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
        } else drawSat(c, pr.x, pr.y, bs, { t: g.time, roll: Math.sin(e.t * 0.4) * 0.12, variant: 'intruder', line: th.fg, accent: e.shield >= 0 ? PHASE[e.shield].col : '#ffffff', panel: '#2a1612', body: '#1a100c', flash: e.flash > 0.12, hp: e.hp / e.max });
        s = bs * 1.5;
        c.strokeStyle = th.dim; c.lineWidth = 1.5; c.strokeRect(pr.x - 90, pr.y - bs * 2.9 - 16, 180, 10);
        c.fillStyle = th.hot; c.fillRect(pr.x - 88, pr.y - bs * 2.9 - 14, 176 * Math.max(0, e.hp) / e.max, 6);
        if (!e.vesper) { c.fillStyle = th.fg; for (const q of [0.34, 0.67]) c.fillRect(pr.x - 88 + 176 * q - 1, pr.y - bs * 2.9 - 18, 2, 14); }
        c.fillStyle = th.fg; c.font = `700 15px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(e.name || '入侵者', pr.x, pr.y - bs * 2.9 - 24);
        if (e.mode === 'alice') { // the shutter ring: closes in as the flash charges
          const open = e.lens === 'open', k = open ? e.lensT / 3.4 : 1;
          c.strokeStyle = open ? '#ffffff' : th.dim; c.lineWidth = open ? 3 : 1.5; c.beginPath(); c.arc(pr.x, pr.y, bs * (0.7 + 1.6 * k), 0, 7); c.stroke();
          c.fillStyle = open ? '#ffffff' : th.dim; c.font = `700 15px ${FONT.gost}`;
          c.fillText(open ? (e.lensT < 1.3 ? '要闪了 · 转开' : '镜头开着 · 打') : '镜头盖关着', pr.x, pr.y + bs * 2.6 + 22);
        }
        else if (e.label) { c.fillStyle = e.labelHot ? '#ffffff' : th.dim; c.font = `700 15px ${FONT.gost}`; c.fillText(e.label, pr.x, pr.y + bs * 2.6 + 22); }
        c.textAlign = 'left'; e = me;
      } else if (e.kind === 'mine') { // a dark spiked ball with one red lamp
        s = clamp(F_MAIN * 1.2 / pr.z, 6, 90);
        c.strokeStyle = th.fg; c.lineWidth = Math.max(1.5, s * 0.08); c.beginPath();
        for (let k = 0; k < 8; k++) { const a = k * 0.7854 + e.t; c.moveTo(pr.x + Math.cos(a) * s * 0.5, pr.y + Math.sin(a) * s * 0.5); c.lineTo(pr.x + Math.cos(a) * s * 0.95, pr.y + Math.sin(a) * s * 0.95); }
        c.stroke();
        c.fillStyle = '#15100e'; c.beginPath(); c.arc(pr.x, pr.y, s * 0.58, 0, 7); c.fill(); c.stroke();
        const live = e.ch && e.ch.m[e.ch.lit % e.ch.m.length] === e; e.live = live;
        if (e.ch) { const i = e.ch.m.indexOf(e), nx = e.ch.m[i + 1], q = nx && g.proj(nx.p); if (q && q.z > 0.5) { c.strokeStyle = 'rgba(255,170,90,0.7)'; c.lineWidth = Math.max(1.5, s * 0.05); c.setLineDash([8, 6]); c.beginPath(); c.moveTo(pr.x, pr.y); c.lineTo(q.x, q.y); c.stroke(); c.setLineDash([]); } }
        if (live || (e.rush && Math.sin(g.time * 22) > 0)) { c.fillStyle = e.rush ? '#ffffff' : '#ff4030'; c.beginPath(); c.arc(pr.x, pr.y, Math.max(3, s * 0.26), 0, 7); c.fill(); }
        if (live) { c.strokeStyle = '#ff4030'; c.lineWidth = 2.5; c.beginPath(); c.arc(pr.x, pr.y, s * (1.25 + 0.2 * Math.sin(g.time * 10)), 0, 7); c.stroke(); }
      } else if (e.kind === 'junk') {
        if (e.bolt) { // an unguided round: plasma is a soft ball of light, a kinetic slug a hard white streak
          const orb = e.bolt === 'orb'; s = clamp(F_MAIN * (orb ? 2.4 : 1.2) / pr.z, 4, 190);
          c.save(); c.globalCompositeOperation = 'lighter';
          const gr = c.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, s); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, orb ? '#ff5ad0' : '#ffe9c4'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr; c.globalAlpha = orb ? 0.85 + 0.15 * Math.sin(g.time * 14 + pr.x) : 0.75; c.beginPath(); c.arc(pr.x, pr.y, orb ? s : s * 0.6, 0, 7); c.fill(); c.globalAlpha = 1;
          if (!orb) {   // seen head-on it is a core with four spinning flame spikes and shock rings peeling off it
            const sp = g.time * 9 + e.p[0]; c.strokeStyle = 'rgba(255,190,110,0.9)'; c.lineWidth = Math.max(1.5, s * 0.12); c.beginPath(); for (let k = 0; k < 4; k++) { const a = sp + k * 1.5708; c.moveTo(pr.x + Math.cos(a) * s * 0.35, pr.y + Math.sin(a) * s * 0.35); c.lineTo(pr.x + Math.cos(a) * s * 1.25, pr.y + Math.sin(a) * s * 1.25); } c.stroke();
            for (let k = 0; k < 2; k++) { const u = (((g.time * 2.2 + k * 0.5 + e.p[1]) % 1) + 1) % 1; c.strokeStyle = `rgba(255,230,190,${0.7 * (1 - u)})`; c.lineWidth = Math.max(1, s * 0.07); c.beginPath(); c.arc(pr.x, pr.y, s * (0.5 + 1.5 * u), 0, 7); c.stroke(); }
            c.fillStyle = '#ffffff'; c.beginPath(); c.arc(pr.x, pr.y, Math.max(2, s * 0.22), 0, 7); c.fill(); }
          if (!orb) { const tq = g.proj(v3.sub(e.p, v3.scale(e.d, 12)));   // a tungsten dart: white-hot nose, tapering orange body, a bow shock ahead and a tracer coming apart behind
            if (tq.vis) { let ux = tq.x - pr.x, uy = tq.y - pr.y; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul; const nx = -uy, ny = ux, hw = Math.max(2.5, s * 0.34), bl = Math.min(ul, s * 5 + 30);
              const tg = c.createLinearGradient(pr.x, pr.y, pr.x + ux * ul, pr.y + uy * ul); tg.addColorStop(0, 'rgba(255,240,210,0.9)'); tg.addColorStop(0.25, 'rgba(255,150,60,0.55)'); tg.addColorStop(1, 'rgba(255,90,30,0)');
              c.fillStyle = tg; c.beginPath(); c.moveTo(pr.x + nx * hw, pr.y + ny * hw); c.lineTo(pr.x + ux * ul, pr.y + uy * ul); c.lineTo(pr.x - nx * hw, pr.y - ny * hw); c.closePath(); c.fill();
              c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(pr.x - ux * hw * 2.2, pr.y - uy * hw * 2.2); c.lineTo(pr.x + nx * hw * 0.8 + ux * bl * 0.3, pr.y + ny * hw * 0.8 + uy * bl * 0.3); c.lineTo(pr.x + ux * bl, pr.y + uy * bl); c.lineTo(pr.x - nx * hw * 0.8 + ux * bl * 0.3, pr.y - ny * hw * 0.8 + uy * bl * 0.3); c.closePath(); c.fill();
              c.strokeStyle = 'rgba(255,220,170,0.75)'; c.lineWidth = Math.max(1.2, s * 0.08); c.beginPath(); c.moveTo(pr.x + nx * hw * 3.2 + ux * hw * 3, pr.y + ny * hw * 3.2 + uy * hw * 3); c.quadraticCurveTo(pr.x - ux * hw * 4.4, pr.y - uy * hw * 4.4, pr.x - nx * hw * 3.2 + ux * hw * 3, pr.y - ny * hw * 3.2 + uy * hw * 3); c.stroke();
              c.fillStyle = '#ffd9a0'; for (let i = 0; i < 6; i++) { const h = Math.sin(i * 37.7 + e.p[0] * 3.1) * 43758.5, f = h - Math.floor(h), u = (g.time * (1.5 + f) + f * 7) % 1, d = ul * (0.2 + 0.8 * u), o = (f - 0.5) * hw * 5 * u; c.globalAlpha = (1 - u) * 0.9; c.fillRect(pr.x + ux * d + nx * o - 1.5, pr.y + uy * d + ny * o - 1.5, 3, 3); } c.globalAlpha = 1; } }
          c.restore();
          if (pr.z < 24) { c.strokeStyle = orb ? '#ff5ad0' : '#ffffff'; c.lineWidth = 2; c.beginPath(); c.arc(pr.x, pr.y, s * 0.9 + 6, 0, 7); c.stroke(); }
        } else if (e.sat) {   // a flat-panel satellite: one slab of solar cells with a small bus on its edge, tumbling slowly
          s = clamp(F_MAIN * 3.4 / pr.z, 8, 230); const a = e.rot + g.time * e.spin, ca = Math.cos(a), sa = Math.sin(a), tilt = 0.45 + 0.25 * Math.sin(g.time * 0.6 + e.p[0]);
          c.save(); c.translate(pr.x, pr.y); c.transform(ca, sa, -sa * tilt, ca * tilt, 0, 0);
          c.fillStyle = e.live ? '#16263c' : '#14181e'; c.fillRect(-s, -s * 0.5, s * 2, s); c.strokeStyle = e.live ? '#bfe0ff' : '#7a828c'; c.lineWidth = Math.max(1, s * 0.035); c.strokeRect(-s, -s * 0.5, s * 2, s);
          c.strokeStyle = e.live ? 'rgba(150,200,255,0.5)' : 'rgba(140,150,160,0.3)'; c.lineWidth = 1; c.beginPath(); for (let k = 1; k < 8; k++) { c.moveTo(-s + k * s / 4, -s * 0.5); c.lineTo(-s + k * s / 4, s * 0.5); } c.moveTo(-s, 0); c.lineTo(s, 0); c.stroke();
          c.fillStyle = e.live ? '#d8dde2' : '#5a6068'; c.fillRect(-s * 0.3, s * 0.5, s * 0.6, s * 0.24); c.fillStyle = '#20262a'; c.fillRect(-s * 0.12, s * 0.74, s * 0.24, s * 0.1);
          c.restore();
          if (e.live) { const bl = Math.sin(g.time * 6 + e.p[0]) > 0; c.save(); c.globalCompositeOperation = 'lighter'; const gr = c.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, s * 0.6); gr.addColorStop(0, bl ? 'rgba(120,255,170,0.9)' : 'rgba(120,255,170,0.3)'); gr.addColorStop(1, 'rgba(120,255,170,0)'); c.fillStyle = gr; c.beginPath(); c.arc(pr.x, pr.y, s * 0.6, 0, 7); c.fill(); c.restore(); }
        } else {
        s = clamp(F_MAIN * (e.big ? (e.rock ? 3.6 : 2.6) : 1.5) / pr.z, 7, 190);
        drawJunk3D(c, pr.x, pr.y, s, e.rot, e.seed);
        }
      } else if (e.kind === 'drone') {
        if (!drawSprite(c, 'drone', pr.x, pr.y, Math.max(18, s * 3.4), Math.sin(e.t * 0.8 + e.ph) * 0.3)) {
        c.save(); c.translate(pr.x, pr.y); c.rotate(e.t * 2 + e.ph); c.strokeStyle = th.fg; c.lineWidth = 2;
        c.beginPath(); for (let k = 0; k < 3; k++) { const a = k * 2.094; c.lineTo(Math.cos(a) * s * 1.3, Math.sin(a) * s * 1.3); } c.closePath(); c.stroke();
        c.fillStyle = th.hot; c.fillRect(-2.5, -2.5, 5, 5); c.restore();
        }
      } else {
        if (!drawSprite(c, 'flak', pr.x, pr.y, Math.max(14, s * 2.2), g.time * 3 + e.fuse)) {
        c.strokeStyle = '#ffffff'; c.lineWidth = 2; const q = Math.max(4, s * 0.5);
        c.beginPath(); c.moveTo(pr.x - q, pr.y - q); c.lineTo(pr.x + q, pr.y + q); c.moveTo(pr.x + q, pr.y - q); c.lineTo(pr.x - q, pr.y + q); c.stroke();
        }
      }
      // Detection box: everything that can hit the hull gets a labelled frame (class, confidence, range),
      // the way a vision model marks what it has found. Amber while far, red and blinking when close.
      const boxed = e.kind === 'warhead' || e.kind === 'flak' || (e.kind === 'junk' && !e.bolt) || (e.kind === 'mine' && (e.live || e.rush));
      if (boxed && this.seen(e, pr, g)) {
        const near = e.kind === 'mine' ? (e.tgt === 'cargo' && this.cargo ? v3.len(v3.sub(this.cargo.p, e.p)) < 22 : pr.z < 26) : pr.z < (e.kind === 'warhead' ? 35 : e.kind === 'junk' ? 26 : 22), hw = Math.max(26, s + 14), blink = near && Math.sin(g.time * 18) > 0;
        const col = near ? (blink ? '#ffffff' : '#ff4030') : th.fg;
        e.cf = e.cf || 0.72 + Math.random() * 0.1;
        const conf = Math.min(0.99, e.cf + (1 - Math.min(1, pr.z / 110)) * 0.2);
        const lab = `${e.kind === 'warhead' ? (e.rad ? '脏弹·辐射' : e.heavy ? '重型导弹' : e.split ? '分裂导弹' : e.micro ? '微型导弹' : '导弹') : e.kind === 'junk' ? (e.rock ? (e.big ? '小行星' : '碎石') : e.sat ? (e.live ? '平板卫星·亮着灯' : '平板卫星·死的') : e.big ? '太空杂物·大' : '太空杂物') : e.kind === 'mine' ? (e.rush ? '断线雷' : e.tgt === 'cargo' ? '引信→火箭' : '引信→本船') : '炮弹'}${e.shield >= 0 ? '·' + PHASE[e.shield].name : ''} ${conf.toFixed(2)} · ${(pr.z * 10).toFixed(0)} m`;
        const bx2 = e.box ? e.box.x : pr.x, by2 = e.box ? e.box.y : pr.y;                 // where the recogniser last saw it (the same place, unless the computer is overloaded)
        c.strokeStyle = col; c.lineWidth = near ? 3.5 : 2; c.strokeRect(bx2 - hw, by2 - hw, hw * 2, hw * 2);
        c.font = `700 14px ${FONT.mono}`; c.textAlign = 'left';
        const tw = c.measureText(lab).width + 12;
        c.fillStyle = col; c.fillRect(bx2 - hw - (near ? 1.75 : 1), by2 - hw - 20, tw, 20);
        c.fillStyle = '#0b0706'; c.fillText(lab, bx2 - hw + 5, by2 - hw - 5);
      }
      if (e.shield >= 0) {
        const col = PHASE[e.shield].col;
        c.strokeStyle = e.flash > 0 ? '#ffffff' : col; c.lineWidth = e.flash > 0 ? 5 : 3; c.beginPath(); c.arc(pr.x, pr.y, s + 9, 0, 7); c.stroke();
        if (!boxed) { c.fillStyle = col; c.font = `700 15px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(PHASE[e.shield].name, pr.x, pr.y - s - 14); c.textAlign = 'left'; }
      }
      // how to deal with it, spelled out under every hostile
      let tag = null, tcol = th.fg;
      if (e.shield >= 0 && e.shield !== g.phase && e.kind !== 'boss') {
        // the "press N" prompt is a lesson, not a HUD: each colour gets it on its first two targets, then never again
        if (e.hint === undefined) { const seen = g.phaseHints || (g.phaseHints = [0, 0, 0]); e.hint = seen[e.shield] < 2; if (e.hint) seen[e.shield]++; }
        if (e.hint) { tag = `按 ${e.shield + 1}`; tcol = PHASE[e.shield].col; }
      }
      else if (e.kind === 'warhead' && e.rad) { tag = pr.z > 42 ? '趁远打掉' : '太近 · 打了留辐射'; tcol = '#b8ff7a'; }
      else if (e.kind === 'warhead' && pr.z < 35) { tag = '躲'; tcol = '#ffffff'; }
      else if (e.kind === 'mine') { if (e.live || e.rush) { tag = e.rush ? '补一枪' : '活引信 · 打这颗'; tcol = '#ffffff'; } else if (e.ch) { tag = '哑雷 · 别打'; tcol = th.dim; } }
      else if (e.kind === 'junk' && !e.bolt && pr.z < 40) { tag = e.grab ? '打掉' : e.big ? '躲' : '打掉或躲'; tcol = '#ffffff'; }
      if (tag) { c.fillStyle = tcol; c.font = `700 20px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(tag, pr.x, pr.y + s + 36); c.textAlign = 'left'; }
      if (e === locked) { // fire-control lock: a click anywhere near here will be fused on this target
        c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.setLineDash([7, 5]); c.lineDashOffset = -g.time * 30;
        c.beginPath(); c.arc(pr.x, pr.y, s + 20, 0, 7); c.stroke(); c.setLineDash([]);
        c.beginPath(); c.moveTo(g.mx, g.my); c.lineTo(pr.x, pr.y); c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1;
      }
    }
    // laser pulse: a spear of light from the emitter under the frame — fat and white-hot at the muzzle,
    // a needle at the target — with a bead of light racing up it, a muzzle flare and a strike flash
    for (const l of this.lances) { // an energy lance from the ground: light gathers at the emitter, a sight line tightens onto the spot it has locked, then the beam
      const a = g.proj(l.from), b = { x: CX + l.c[0] * 46, y: CY - l.c[1] * 46 }, RR = 4.6 * 46, T = g.time; if (!a.vis) continue;
      const dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1, nx = -dy / n, ny = dx / n;
      const beam = (w0, w1, col, al) => { c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.moveTo(a.x + nx * w0, a.y + ny * w0); c.lineTo(b.x + nx * w1, b.y + ny * w1); c.lineTo(b.x - nx * w1, b.y - ny * w1); c.lineTo(a.x - nx * w0, a.y - ny * w0); c.closePath(); c.fill(); };
      const glow = (x, y, r, stops) => { const gr = c.createRadialGradient(x, y, 0, x, y, r); for (const [o, cl] of stops) gr.addColorStop(o, cl); c.globalAlpha = 1; c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
      c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
      if (!l.fired) {
        const k = l.t / l.warn, k2 = k * k;
        glow(a.x, a.y, 34 + 96 * k2, [[0, `rgba(255,255,255,${0.95 * k})`], [0.22, `rgba(255,110,150,${0.6 * k})`], [1, 'rgba(255,40,100,0)']]);
        c.fillStyle = '#ffd0dc'; for (let i = 0; i < 9; i++) { const u = 1 - ((T * 0.9 + i * 0.37) % 1), an = i * 0.7 + T * 2.6, rr = u * (60 + 70 * k); c.globalAlpha = (1 - u) * k; c.beginPath(); c.arc(a.x + Math.cos(an) * rr, a.y + Math.sin(an) * rr * 0.6, 1.5 + 2.5 * (1 - u), 0, 7); c.fill(); }   // motes falling into the emitter
        beam(1, RR * (1 - k) * 0.85 + 4, '#ff2a66', 0.04 + 0.09 * k);                                                  // the cone it is still searching in
        c.globalAlpha = 0.25 + 0.55 * k; c.strokeStyle = '#ff7a9c'; c.lineWidth = 1 + 1.6 * k; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
        c.fillStyle = '#ffffff'; for (let j = 0; j < 5; j++) { const u = (T * 1.5 + j / 5) % 1, u2 = u * u; c.globalAlpha = 0.85 * k * (1 - u * 0.4); c.beginPath(); c.arc(a.x + dx * u2, a.y + dy * u2, 1.5 + 5 * u2, 0, 7); c.fill(); }   // beads running down the line toward us
        glow(b.x, b.y, RR, [[0, `rgba(255,60,110,${0.05 + 0.2 * k2})`], [0.8, `rgba(255,40,100,${0.03 + 0.07 * k})`], [1, 'rgba(255,40,100,0)']]);
        c.strokeStyle = '#ff3a6a'; c.globalAlpha = 0.9; c.lineWidth = 2.5; c.beginPath(); c.arc(b.x, b.y, RR, 0, 7); c.stroke();
        c.globalAlpha = 0.2 + 0.5 * k; c.lineWidth = 2; c.beginPath(); c.arc(b.x, b.y, RR + 280 * (1 - k) * (1 - k), 0, 7); c.stroke();
        c.globalAlpha = 0.3 + 0.45 * k; c.lineWidth = 6; c.lineCap = 'butt'; c.setLineDash([RR * 0.52, RR * 0.265]); c.lineDashOffset = T * (60 + 120 * k); c.beginPath(); c.arc(b.x, b.y, RR - 12, 0, 6.2832); c.stroke(); c.setLineDash([]);
        c.strokeStyle = '#ffffff'; c.globalAlpha = 0.95; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.y, RR + 10, -1.5708, -1.5708 + 6.2832 * (1 - k)); c.stroke();           // the time left, as an arc that burns down
        c.fillStyle = '#ffffff'; c.globalAlpha = 0.5 + 0.5 * k;
        for (let q = 0; q < 4; q++) { const an = q * 1.5708 + 0.7854 + T * 0.5, r1 = RR * (1.5 - 0.42 * k), cx2 = Math.cos(an), sy2 = Math.sin(an); c.beginPath(); c.moveTo(b.x + cx2 * r1, b.y + sy2 * r1); c.lineTo(b.x + cx2 * (r1 + 26) - sy2 * 12, b.y + sy2 * (r1 + 26) + cx2 * 12); c.lineTo(b.x + cx2 * (r1 + 26) + sy2 * 12, b.y + sy2 * (r1 + 26) - cx2 * 12); c.closePath(); c.fill(); }
        if (k > 0.78 && Math.sin(T * 50) > 0) glow(b.x, b.y, RR, [[0, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,60,110,0)']]);
      } else {
        const u = (l.t - l.warn) / 0.9, hot = Math.max(0, 1 - u / 0.4), fl = 0.86 + 0.14 * Math.sin(T * 95);
        if (hot > 0) {
          beam(16 * fl, (270 * hot + 30) * fl, '#ff1f5e', 0.2 * hot); beam(10, 160 * hot * fl + 14, '#ff4d86', 0.5 * hot); beam(5, 84 * hot * fl + 8, '#ffc0d4', 0.85 * hot); beam(2.5, 36 * hot * fl + 4, '#ffffff', hot);
          glow(b.x, b.y, RR * 1.7, [[0, `rgba(255,255,255,${hot})`], [0.3, `rgba(255,120,160,${0.7 * hot})`], [1, 'rgba(255,40,100,0)']]);
          glow(a.x, a.y, 150, [[0, `rgba(255,255,255,${hot})`], [0.3, `rgba(255,110,150,${0.5 * hot})`], [1, 'rgba(255,40,100,0)']]);
        }
        c.strokeStyle = '#ffd0e0'; c.globalAlpha = Math.max(0, 1 - u); c.lineWidth = 7 * (1 - u) + 1; c.beginPath(); c.arc(b.x, b.y, RR * (0.4 + 1.7 * eo(u)), 0, 7); c.stroke();        // the shock ring
        c.lineWidth = 2.5; for (let i = 0; i < 16; i++) { const an = i * 0.3927 + l.c[0] * 3 + (i % 3) * 0.11, r0 = RR * (0.35 + (1.3 + 0.5 * (i % 4) / 3) * eo(u)), ln = 46 * (1 - u); c.strokeStyle = i % 2 ? '#ffffff' : '#ff6a94'; c.beginPath(); c.moveTo(b.x + Math.cos(an) * r0, b.y + Math.sin(an) * r0); c.lineTo(b.x + Math.cos(an) * (r0 + ln), b.y + Math.sin(an) * (r0 + ln)); c.stroke(); }
        c.strokeStyle = '#ff9ab8'; c.globalAlpha = 0.55 * Math.max(0, 1 - u); c.lineWidth = 2 + 3 * (1 - u); c.beginPath();                                                          // the ionised trail it leaves, wavering
        for (let i = 0; i <= 14; i++) { const f = i / 14, wob = Math.sin(i * 1.7 + T * 22) * 9 * u * f; i ? c.lineTo(a.x + dx * f + nx * wob, a.y + dy * f + ny * wob) : c.moveTo(a.x, a.y); }
        c.stroke();
        glow(b.x, b.y, RR, [[0, `rgba(255,90,130,${0.28 * Math.max(0, 1 - u)})`], [1, 'rgba(255,40,100,0)']]);
      }
      c.restore(); c.globalAlpha = 1;
      if (!l.fired) { c.fillStyle = '#ffffff'; c.font = `700 17px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(`地面能量束 ${(l.warn - l.t).toFixed(1)}s · 离开红圈`, b.x, b.y - RR - 26); c.textAlign = 'left'; }
    }
    { const u = g.gear.ult; // our own big gun: a pillar of light building at the left edge, then walking across the picture
      if (u.ch > 0 || u.sw > 0) { const k = u.sw > 0 ? u.sw / g.gear.ULT_SW : 0, x = R.x + R.w * k, ch = u.ch > 0 ? 1 - u.ch / g.gear.ULT_CH : 1, wd = 30 + 90 * ch;
        c.save(); c.globalCompositeOperation = 'lighter'; const gr = c.createLinearGradient(x - wd, 0, x + wd, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.35, PHASE[g.phase].col); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(0.65, PHASE[g.phase].col); gr.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gr; c.globalAlpha = u.sw > 0 ? 1 : 0.25 + 0.5 * ch * (0.6 + 0.4 * Math.sin(g.time * 40)); c.fillRect(x - wd, R.y, wd * 2, R.h); c.restore();
        if (u.ch > 0) { c.fillStyle = '#ffffff'; c.font = `700 22px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(`聚能光扫 充能 ${Math.round(ch * 100)}% · 航速下降`, CX, R.y + R.h - 130); c.textAlign = 'left'; } }
    }
    for (const f of this.subFx) { // the splitter's side beams and the point-defence gun
      const a = f.from ? g.proj(f.from) : { vis: true, x: R.x + R.w * 0.5, y: R.y + R.h + 20 }, b = g.proj(f.to); if (!a.vis || !b.vis) continue;
      c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - f.t / 0.22; c.strokeStyle = f.tur ? '#ffb060' : PHASE[g.phase].col; c.lineWidth = f.tur ? 2.5 : 4; c.setLineDash(f.tur ? [14, 10] : []);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; c.stroke(); c.restore();
    }
    const lf = this.laserFx;
    if (lf) {
      const q = g.proj(lf.to), k = lf.t / 0.32, al = 1 - k, ex = CX + lf.side * R.w * 0.22, ey = R.y + R.h + 30;
      if (q.vis) {
        const dx = q.x - ex, dy = q.y - ey, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
        const spear = (w0, w1) => { c.beginPath(); c.moveTo(ex + nx * w0, ey + ny * w0); c.lineTo(q.x + nx * w1, q.y + ny * w1); c.lineTo(q.x - nx * w1, q.y - ny * w1); c.lineTo(ex - nx * w0, ey - ny * w0); c.closePath(); c.fill(); };
        c.globalCompositeOperation = 'lighter';
        c.fillStyle = lf.col; c.globalAlpha = 0.5 * al * al; spear(46 * al + 6, 5);
        c.globalAlpha = al; spear(16 * al + 3, 2.5);
        c.fillStyle = '#ffffff'; c.globalAlpha = Math.min(1, al * 1.5); spear(6 * al + 1.5, 1.2);
        if (lf.t < 0.09) { const u = lf.t / 0.09, bx = ex + dx * u, by = ey + dy * u; c.globalAlpha = 1; c.beginPath(); c.arc(bx, by, 16 * (1 - u) + 5, 0, 7); c.fill(); }
        const mg = c.createRadialGradient(ex, ey - 20, 0, ex, ey - 20, 260);
        mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.25, lf.col); mg.addColorStop(1, 'rgba(0,0,0,0)');
        c.globalAlpha = 0.8 * al * al; c.fillStyle = mg; c.fillRect(ex - 260, ey - 280, 520, 300);
        if (lf.hit) {
          c.globalAlpha = al; c.strokeStyle = '#ffffff'; c.lineWidth = 3 + 5 * al;
          c.beginPath(); c.arc(q.x, q.y, 10 + 70 * eo(k), 0, 7); c.stroke();
          c.strokeStyle = lf.col; c.lineWidth = 2; c.beginPath(); c.arc(q.x, q.y, 6 + 120 * eo(k), 0, 7); c.stroke();
          c.fillStyle = '#ffffff'; c.globalAlpha = al * al; const fl = 90 * al + 10; c.fillRect(q.x - fl, q.y - 1.5, fl * 2, 3); c.fillRect(q.x - 1.5, q.y - fl * 0.6, 3, fl * 1.2);
        }
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      }
    }
    // blasts: white-hot core, anamorphic streak, primary + chromatic shock rings
    for (const b of this.blasts) {
      const pr = g.proj(b.p); if (!pr.vis) continue;
      const k = b.t / b.dur, rad = Math.min(900, F_MAIN * b.R * eo(k) / pr.z), al = 1 - k;
      if (b.weak) { c.globalAlpha = al; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.arc(pr.x, pr.y, rad, 0, 7); c.stroke(); c.globalAlpha = 1; continue; }
      const warm = b.own ? '255,255,255' : '255,200,150';
      c.globalCompositeOperation = 'lighter';
      const cr = rad * (0.55 + 0.6 * k) + 6;
      const cg = c.createRadialGradient(pr.x, pr.y, 0, pr.x, pr.y, cr);
      cg.addColorStop(0, `rgba(255,255,255,${al * al})`); cg.addColorStop(0.3, `rgba(${warm},${0.8 * al * al})`); cg.addColorStop(0.65, `rgba(255,120,50,${0.35 * al * al})`); cg.addColorStop(1, 'rgba(255,80,20,0)');
      c.fillStyle = cg; c.beginPath(); c.arc(pr.x, pr.y, cr, 0, 7); c.fill();
      const sl = rad * 3.2 * al + 30, sg = c.createLinearGradient(pr.x - sl, 0, pr.x + sl, 0);
      sg.addColorStop(0, 'rgba(120,200,255,0)'); sg.addColorStop(0.5, `rgba(235,245,255,${0.9 * al * al * al})`); sg.addColorStop(1, 'rgba(120,200,255,0)');
      c.fillStyle = sg; c.fillRect(pr.x - sl, pr.y - 2 - 3 * al, sl * 2, 4 + 6 * al);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = al; c.lineWidth = 2 + 7 * al * al;
      for (const [col, dx] of [['#ff2a4a', -4 - 18 * k], ['#2ae8ff', 4 + 18 * k], [b.own ? '#ffffff' : '#ffb060', 0]]) { c.strokeStyle = col; c.beginPath(); c.arc(pr.x + dx, pr.y, rad, 0, 7); c.stroke(); }
      if (k > 0.15) { c.globalAlpha = al * 0.5; c.lineWidth = 1.5; c.strokeStyle = '#ffffff'; c.beginPath(); c.arc(pr.x, pr.y, rad * 0.62 * (k + 0.2), 0, 7); c.stroke(); }
      c.globalAlpha = 1;
    }
    // particles
    for (const q of this.parts) {
      const pr = g.proj(q.p); if (!pr.vis) continue;
      const f = clamp(q.life / q.max, 0, 1), sz = clamp(F_MAIN * q.size / pr.z, 1, 40);
      if (q.kind === 2) { // debris chunk
        c.save(); c.translate(pr.x, pr.y); c.rotate(q.rot + q.spin * (q.max - q.life)); c.globalAlpha = Math.min(1, f * 2);
        c.fillStyle = q.col; c.strokeStyle = th.fg; c.lineWidth = 1; c.beginPath(); c.moveTo(-sz, -sz * 0.5); c.lineTo(sz * 0.7, -sz * 0.8); c.lineTo(sz, sz * 0.6); c.lineTo(-sz * 0.4, sz * 0.7); c.closePath(); c.fill(); c.stroke(); c.restore();
        continue;
      }
      c.globalCompositeOperation = 'lighter'; c.globalAlpha = q.kind ? f * 0.9 : Math.min(1, f * 1.6);
      if (q.kind === 0) { // spark streak along its motion
        const t2 = g.proj([q.p[0] - q.v[0] * 0.05, q.p[1] - q.v[1] * 0.05, q.p[2] - q.v[2] * 0.05]);
        if (t2.vis) { c.strokeStyle = q.col; c.lineWidth = Math.max(1.2, sz * 0.6); c.beginPath(); c.moveTo(t2.x, t2.y); c.lineTo(pr.x, pr.y); c.stroke(); }
      } else { c.fillStyle = q.col; c.beginPath(); c.arc(pr.x, pr.y, sz * (0.5 + f), 0, 7); c.fill(); }
      c.globalCompositeOperation = 'source-over';
    }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    // kill confirmation: brackets snap shut on the spot
    for (const m of this.marks) {
      const pr = g.proj(m.p); if (!pr.vis) continue;
      const k = m.t / 0.9, q = 46 - 26 * eo(k * 2.5);
      c.globalAlpha = 1 - k; c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(pr.x + sx * q, pr.y + sy * (q - 10)); c.lineTo(pr.x + sx * q, pr.y + sy * q); c.lineTo(pr.x + sx * (q - 10), pr.y + sy * q); }
      c.moveTo(pr.x - 7, pr.y - 7); c.lineTo(pr.x + 7, pr.y + 7); c.moveTo(pr.x + 7, pr.y - 7); c.lineTo(pr.x - 7, pr.y + 7); c.stroke();
      if (m.lab) { c.fillStyle = '#ffffff'; c.font = `700 16px ${FONT.gost}`; c.textAlign = 'center'; c.fillText('击毁', pr.x, pr.y - q - 8); c.textAlign = 'left'; }   // spelled out the first few times only
      c.globalAlpha = 1;
    }
    // beam
    const bf = this.beamFx;
    if (bf) {
      const al = 1 - bf.t / 0.4;
      for (const [col, lw, dx] of [['rgba(120,220,255,0.25)', 60, 0], ['#ff2a4a', 14, -6], ['#2ae8ff', 14, 6], ['#ffffff', 7, 0]]) {
        c.strokeStyle = col; c.globalAlpha = al * (dx ? 0.6 : 1); c.lineWidth = lw * al + 1; c.beginPath();
        for (let x = 0; x <= R.w; x += 6) { const y = bf.y0 + bf.amp * Math.sin(2 * Math.PI * bf.freq * x / R.w + bf.phase); x ? c.lineTo(R.x + x + dx, y) : c.moveTo(R.x + x + dx, y); }
        c.stroke();
      }
      c.globalAlpha = 1;
    }
  }
}
