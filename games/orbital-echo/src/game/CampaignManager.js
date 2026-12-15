// Mission scripting. Each stage is a generator that yields "conditions" — functions (g, dt) => done.
//
// The ship is a small multi-agent system and the player is one of its three processes:
//   ЗАРЯ (Zarya) — machinery: launch tubes, hull, the recovery arm
//   МИРА (Mira)  — power: batteries, the beam capacitor, the colour guns (and the kettle)
//   НАВ          — navigation: attitude, heading, thrust.  That one is you.
// The story is told in full-screen scenes between the fights (vn(...)); during a fight the other two
// only call out what you need right now. What is wrong with the world comes out a piece at a time.
// All nine chapters are here (see docs/剧情大纲.md); stage 10 is the free watch that follows the epilogue:
// pick any boss, or a drill, and fly it — nothing there touches the story.
import { MODS } from './Loadout.js';
import S2 from './story/ch2.js';
import S3 from './story/ch3.js';
import S4 from './story/ch4.js';
import S5 from './story/ch5.js';
import S6 from './story/ch6.js';
import S7 from './story/ch7.js';
import S8 from './story/ch8.js';
import S9 from './story/ch9.js';
import X from './story/extra.js';
import EV from './story/events.js';

const Z = 'ЗАРЯ', L = 'МИРА', M = 'ЦУП', V = 'VESPER', SYS = 'SYS', N = 'НАВ';

const wait = (s) => { let t = 0; return (g, dt) => (t += dt) >= s; };
const until = (f) => (g) => f(g);
// (conditions that put a scene on screen are marked: skipping ahead stops at them)
const cut = (name, params) => { let st = false; const f = (g) => { if (!st) { st = true; g.director.play(name, params); } return !g.director.active; }; f.scene = true; return f; };
// A story scene. Once the stage's fighting has begun (its title card has been shown), the cockpit
// is first handed over to the bus with a short transition instead of cutting straight to it.
const vn = (title, ...lines) => {
  let st = 0;
  const f = (g) => {
    if (st === 0) { if (g.stageCard) { st = 1; g.director.play('handoff', {}); } else { st = 2; g.director.play('bus', { title, lines }); } return false; }
    if (st === 1) { if (g.director.active) return false; st = 2; g.director.play('bus', { title, lines }); return false; }
    return !g.director.active;
  };
  f.scene = true; return f;
};
const clear = () => until((g) => g.world.hostiles() === 0);
const rsh = () => Math.random() * 3 | 0;
// Story lines live in ./story/chN.js; the stage script adds what belongs to the staging (task board, cards, effects) by line index.
const mix = (lines, add) => lines.map((l, i) => (add[i] ? [l[0], l[1], l[2], { ...(l[3] || {}), ...add[i] }] : l));
function* burst(g, n, gap, o) { const rk = g.diff.rate || 1; n = Math.max(1, Math.round(n * (rk < 1 ? rk : 1 + (rk - 1) * 0.8))); gap /= Math.max(0.8, rk); for (let i = 0; i < n; i++) { g.world.spawnWarhead(typeof o === 'function' ? o(i) : o); yield wait(gap); } }
// junk = { every: seconds between pieces of debris, big: share of them too big to shoot }
function* salvage(g, auto, junk = { every: 4.8, big: 0.35, grab: 3.6 }) {
  g.world.spawnBox(); g.world.auto = auto; g.world.junk = junk;
  yield until(() => g.world.box && g.world.box.done);
  g.world.auto = null; g.world.junk = null;
  g.world.ents = g.world.ents.filter((e) => e.kind !== 'junk');
  yield wait(1.7);            // the arm hauls it in
  g.world.box = null;
}
// Decode: match `total` carriers one after another.
function* tune(g, total) {
  for (let n = 1; n <= total; n++) {
    g.world.newTune('decode', { n, total }); g.setGoal(`调波形解码 ${n}/${total}`);
    yield until(() => !g.world.tune || g.world.tune.done);
    yield wait(0.7);
  }
  g.world.tune = null;
}
// A wreck has been hauled in: strip it, pick one of the modules that came out of it, then the refit bay.
const CAPTIVE = [null, 'ALICE', 'BETTY', 'CORA', 'DORIS', 'ELSIE', 'FAYE'];
function* loot(g, first) {
  const told = g.gear.cur.told;
  if (!told._primer) { told._primer = 1; g.gear.save();                       // the rules of the bay, said once, by the two who keep them
    yield vn('ПЕРЕОБОРУДОВАНИЕ · 整备',
      [Z, '', '打完大家伙有整备时间。先拆，再挑，最后装。规矩就三条。', { think: 0.5 }],
      [Z, '', '一：凡是要“认东西”的装备，都借咱们三个的脑子，这叫算力。借多了，你看东西就慢。'],
      [L, '', '二：用电的都接在我这根母线上，这叫能源。接多了，激光充得慢。可以超，账我照记。', { st: 'PEACE' }],
      [Z, '', '三：东西装在哪一侧，就管哪一侧。助推器装左边，船往右就快。装哪儿，你定。']); }
  if (!first) { const anim = !told._strip; if (anim) { told._strip = 1; g.gear.save(); } yield cut('strip', { anim }); }   // the cutting is shown once; after that, straight to the crates
  yield cut('loot', { first });
  yield cut('refit');
  for (const id of g.gear.fresh().slice(0, 2)) { g.say(Z, '', MODS[id].tip); yield wait(4.2); }   // anything flying for the first time gets one line from the mechanic
}
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// The expedition's waves. d = how far out we are (1, 2, 3, ...): everything gets thicker with it.
const WAVES = {
  salvo: { zh: '导弹齐射', from: 1, *run(g, d) { yield* burst(g, Math.min(13, 4 + d), Math.max(0.55, 1.5 - 0.08 * d), () => ({ speed: 10 + Math.min(4, d * 0.4), shield: Math.random() < Math.min(0.6, 0.1 * d) ? rsh() : -1 })); } },
  flak: { zh: '炮弹和碎片', from: 1, *run(g, d) { for (let i = 0; i < 3 + (d >> 1); i++) { g.world.spawnFlak([(Math.random() * 2 - 1) * 14, (Math.random() * 2 - 1) * 9, 60]); if (i % 2) g.world.spawnJunk(Math.random() < 0.3); else g.world.spawnWarhead({ speed: 10 }); yield wait(Math.max(0.9, 1.9 - 0.08 * d)); } } },
  swarm: { zh: '无人机群', from: 2, *run(g, d) { g.world.spawnSwarm(4 + Math.min(6, d), d >= 5 ? () => rsh() : -1); yield wait(2); yield* burst(g, 2 + (d >> 1), 2.2, { speed: 10 }); } },
  heavy: { zh: '重型和分裂导弹', from: 2, *run(g, d) { for (let i = 0; i < 3 + (d >> 1); i++) { g.world.spawnWarhead(i % 2 ? { speed: 9, split: true } : { speed: 9, heavy: true, shield: d >= 4 && Math.random() < 0.4 ? rsh() : -1 }); yield wait(Math.max(1.2, 2.4 - 0.1 * d)); } } },
  mines: { zh: '雷串', from: 3, *run(g, d) { for (let i = 0; i < 1 + (d >> 2) + (d > 2 ? 1 : 0); i++) { g.world.spawnChain(3 + Math.min(3, d >> 1), { speed: 6.5 + Math.min(2.5, d * 0.25) }); yield wait(3.5); g.world.spawnWarhead({ speed: 11 }); yield wait(2); } } },
  guns: { zh: '动能弹和微型导弹', from: 2, *run(g, d) { for (let s = 0; s < 2 + (d >> 1); s++) { const a = [(Math.random() * 2 - 1) * 20, (Math.random() * 2 - 1) * 12, 66]; for (let i = 0; i < 4 + d; i++) { g.world.spawnBolt('slug', a, [Math.random() * 3 - 1.5, Math.random() * 3 - 1.5]); g.audio.launch(); yield wait(0.45); } for (let i = 0; i < 3 + d; i++) { g.world.spawnWarhead({ from: [a[0] + Math.random() * 8 - 4, a[1], a[2]], speed: 14, micro: true }); yield wait(0.25); } yield wait(2.6); } } },
  // dirty warheads: slow, and whatever is left of one is hot. Shot down far out it is harmless; close in it leaves a cloud
  dirty: { zh: '脏弹', from: 3, *run(g, d) { for (let i = 0; i < 3 + (d >> 1); i++) { g.world.spawnWarhead({ speed: 8.5, rad: true }); yield wait(1.1); g.world.spawnWarhead({ speed: 11, shield: d >= 4 ? rsh() : -1 }); yield wait(Math.max(1.6, 2.8 - 0.1 * d)); } } },
  sweep: { zh: '彩色光扫', from: 3, *run(g, d) { for (let i = 0; i < 2 + (d >> 2); i++) { g.world.spawnLaser(rsh()); yield wait(1.6); g.world.spawnWarhead({ speed: 11, shield: rsh() }); yield wait(Math.max(2.2, 3.6 - 0.12 * d)); } } },
};
// ---- events: stretches of flying with no boss in them. k = how hard (1..3) ----
const rk = (g) => g.diff.rate || 1, rr = (a, b) => a + Math.random() * (b - a);
const EVENTS = {
  // a debris field: scrap from every side, some of it too big to shoot
  debris: { zh: '垃圾带', goal: '穿过垃圾带：小的打掉 · 大的平移躲开', *run(g, k) {
    const n = Math.round((16 + 6 * k) * rk(g));
    for (let i = 0; i < n; i++) { g.world.spawnJunk(Math.random() < 0.3 + 0.05 * k); if (i % 4 === 3) g.world.spawnJunk(false); if (k >= 2 && i % 6 === 5) g.world.spawnFlak([rr(-14, 14), rr(-9, 9), 60]); yield wait(Math.max(0.55, 1.25 - 0.12 * k) / Math.max(0.8, rk(g))); }
  } },
  // a dead constellation: string after string of identical flat satellites crossing the track, evenly spaced, with a gap in each
  // string. The dead ones cannot be shot; the few with a light still on can, and each is worth a probe at the next overhaul.
  chain: { zh: '废弃星座', goal: '一串串平板卫星横在航线上：从缺口钻过去 · 亮着绿灯的打掉，能拆零件', *run(g, k) {
    const w = g.world, rows = Math.round((5 + 2 * k) * Math.max(1, Math.pow(rk(g), 0.5)));
    for (let r = 0; r < rows; r++) {
      const vert = r % 3 === 2, gap = (Math.random() * 5 | 0) - 2, lit = (Math.random() * 7 | 0) - 3, tilt = rr(-0.25, 0.25);
      for (let i = -4; i <= 4; i++) { if (i === gap || (k < 2 && i === gap + 1)) continue; const u = i * 5.2, v = u * tilt + rr(-0.6, 0.6); w.spawnSat(vert ? [v, u * 0.7] : [u, v], i === lit); }
      if (k >= 2 && r % 2) w.spawnWarhead({ speed: 12 });
      yield wait(Math.max(1.9, 3.3 - 0.35 * k) / Math.max(0.8, Math.pow(rk(g), 0.6)));
    }
  } },
  // a meteor stream: big rocks to steer around, chips to shoot; later, micro-missiles hiding among them
  rocks: { zh: '流星群', goal: '穿过流星群：碎石打掉 · 小行星绕开', *run(g, k) {
    const n = Math.round((16 + 6 * k) * rk(g));
    for (let i = 0; i < n; i++) { g.world.spawnRock(Math.random() < 0.55); if (i % 3 === 2) g.world.spawnRock(false); if (k >= 2 && i % 5 === 4) for (let j = 0; j < 2 + k; j++) g.world.spawnWarhead({ speed: 14, micro: true }); yield wait(Math.max(0.6, 1.3 - 0.12 * k) / Math.max(0.8, rk(g))); }
  } },
  // a battery on the ground: kinetic rounds and energy lances from below, with a volley of micro-missiles between salvos
  ground: { zh: '地面炮位', goal: '地面炮位开火：动能弹和红圈只能躲 · 导弹打掉', *run(g, k) {
    const w = g.world, site = () => [rr(-26, 26), -30 - rr(0, 8), 62];
    for (let s = 0; s < 3 + k; s++) {
      const a = site(), b = site();
      g.setBanner(s % 2 ? '炮位齐射 —— 一直平移，别停' : '炮位点射 —— 它瞄的是你刚才的位置');
      for (let i = 0; i < Math.round((4 + 2 * k) * rk(g)); i++) { w.spawnBolt('slug', i % 2 && k >= 2 ? b : a, [rr(-1.5, 1.5), rr(-1.5, 1.5)]); g.audio.launch(); yield wait(Math.max(0.3, 0.62 - 0.07 * k)); }
      yield wait(0.8);
      for (let i = 0; i < k; i++) { w.spawnLance(i % 2 ? b : a, 1.8); yield wait(1.0); }
      for (let i = 0; i < Math.round((3 + 2 * k) * rk(g)); i++) { w.spawnWarhead({ from: [a[0] + rr(-6, 6), a[1], a[2] + 30], speed: 15, micro: true }); yield wait(0.22); }
      if (k >= 2) { const gap = (Math.random() * 5 | 0) - 2; for (let i = -4; i <= 4; i++) if (i !== gap && i !== gap + 1) w.spawnBolt('orb', a, [i * 5, rr(-1, 1)]); }
      yield wait(3.4);
    }
  } },
  // a solar storm. The wind feeds the wings (the capacitor and the sweep recharge far faster), and what it throws at us
  // comes as figures, one gust at a time: a curtain of aurora in one colour, a wave, a spiral, a flower.
  storm: { zh: '太阳风暴', goal: '太阳风暴：极光帘切同色穿过 · 粉色等离子从缝里钻 · 电容白送电，V 光扫放开用', *run(g, k) {
    const w = g.world, pace = 1 / Math.max(0.8, rk(g)), n = Math.round((6 + 2 * k) * Math.max(1, Math.pow(rk(g), 0.5))), more = Math.max(0, Math.round((rk(g) - 1) * 5));   // harder: more figures, closer together, and loose plasma between them
    w.storm = { t: 0, a: 0, on: true, pulse: 1 };
    g.setBanner('太阳风往太阳翼里送电 —— 激光回充加快 · V 光扫几秒一次');
    yield wait(2.6);
    for (let s = 0; s < n; s++) {
      const from = [rr(-6, 6), rr(-4, 4), 74], c = [rr(-5, 5), rr(-3, 3)], fig = s % 4;
      w.storm.pulse = 1; g.jamT = 1.2; g.tear(0.22); g.audio.sweep(1.3, 160, 880, 0.07);
      if (fig === 0) {          // a curtain in one colour: be that colour and it passes through; its escorts wear the others
        const col = rsh(); w.spawnLaser(col); g.setBanner('极光帘 —— 切到同色，穿过去');
        w.later(1.4, () => { for (let j = 0; j < 2 + k; j++) w.spawnWarhead({ speed: 11, shield: (col + 1 + j) % 3 }); });
      } else if (fig === 1) {   // a wave with one trough missing
        const ph = rr(0, 6.28), gap = (Math.random() * 9 | 0) - 4; g.setBanner('等离子浪 —— 找缺口平移过去');
        for (let i = -6; i <= 6; i++) if (i !== gap && i !== gap + 1) w.spawnBolt('orb', from, [i * 4.6, 3.4 * Math.sin(i * 0.7 + ph)], { speed: 11 });
      } else if (fig === 2) {   // a spiral, unwinding: slip between two of its arms
        const a0 = rr(0, 6.28), dir = Math.random() < 0.5 ? 1 : -1; g.setBanner('等离子旋 —— 待在两条旋臂之间');
        for (let i = 0; i < 17; i++) w.later(i * 0.13, () => { const a = a0 + dir * i * 0.62, r = 3 + i * 0.95; w.spawnBolt('orb', from, [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r], { speed: 12 }); });
      } else {                  // a four-petalled flower: the heart of a petal is empty
        const a0 = rr(0, 1.57); g.setBanner('等离子花 —— 钻进花瓣中间的空心');
        for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283, r = 15 * Math.abs(Math.cos(2 * a)); if (r < 2 && i) continue; w.later((1 - r / 15) * 0.5, () => w.spawnBolt('orb', from, [c[0] + Math.cos(a + a0) * r, c[1] + Math.sin(a + a0) * r], { speed: 11 })); }
      }
      if (k >= 2 && s % 2) w.spawnLance([rr(-20, 20), rr(-10, 10), 66], 1.8);
      for (let j = 0; j < more; j++) w.later(1.2 + j * 0.35, () => w.storm && w.spawnBolt('orb', from, [rr(-16, 16), rr(-10, 10)], { speed: 12 }));
      yield wait((fig === 1 ? 3.6 : 4.4) * pace);
    }
    yield clear();
    if (w.storm) w.storm.on = false;
  } },
  // the radiation belt: nobody is shooting. The hull burns for as long as we are in it, so the throttle is the weapon —
  // faster means out sooner and less propellant left; and hot spots light up around the ship that have to be side-stepped
  belt: { zh: '辐射带', goal: '辐射带：船体一直在掉 —— 按住 Shift 推油门冲出去', *run(g, k) {
    const w = g.world, b = w.belt = { prog: 0, len: 30 + 7 * k, rate: 1.0 + 0.3 * k, t: 0, a: 0, on: true };
    g.setBanner('进辐射带了 —— 船体持续受照：越快出去越好');
    yield wait(2.4);
    for (let i = 0; b.on && b.prog < 1; i++) {
      if (i % 3 === 2) w.spawnRock(false);
      if (i === 2 && g.spd < 1.2) g.say(Z, '', '油门！按住 Shift。在这儿磨蹭一秒，船皮就薄一层。');
      yield wait(Math.max(1.6, 3.3 - 0.5 * k) / Math.max(0.8, rk(g)));
    }
    b.on = false; w.rads.length = 0;
    g.setBanner('出辐射带了');
  } },
  // a salute: the ground fires its holiday rounds straight up, one flower at a time. Nobody is aiming at us; it is still artillery
  salute: { zh: '礼炮', goal: '地面在放礼炮：花一朵一朵从下面开上来 · 钻花心，或者找缺口', *run(g, k) {
    const w = g.world, pace = 1 / Math.max(0.8, rk(g)), n = Math.round((5 + 2 * k) * Math.max(1, Math.pow(rk(g), 0.5)));
    for (let s = 0; s < n; s++) {
      const from = [rr(-22, 22), -30 - rr(0, 8), 62], c = [rr(-5, 5), rr(-3, 3)], fig = s % 3; g.audio.launch();
      if (fig === 0) { const gap = Math.random() * 16 | 0, r = 8 + 2 * k; g.setBanner('礼花 · 圆环 —— 找缺口'); for (let i = 0; i < 16; i++) if (i !== gap && i !== (gap + 1) % 16) { const a = i / 16 * 6.283; w.spawnBolt('orb', from, [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r], { speed: 11 }); } }
      else if (fig === 1) { const a0 = rr(0, 6.28); g.setBanner('礼花 · 菊 —— 待在两条花瓣之间'); for (let j = 0; j < 4 + k; j++) for (let q = 1; q <= 4; q++) w.later(q * 0.14, () => { const a = a0 + j / (4 + k) * 6.283; w.spawnBolt('orb', from, [c[0] + Math.cos(a) * q * 3.6, c[1] + Math.sin(a) * q * 3.6], { speed: 11 }); }); }
      else { const gap = (Math.random() * 7 | 0) - 3; g.setBanner('礼花 · 垂柳 —— 两排之间有一道缝'); for (let i = -6; i <= 6; i++) { if (i === gap || i === gap + 1) continue; w.spawnBolt('orb', from, [i * 4.4, 5], { speed: 11 }); w.later(0.5, () => w.spawnBolt('orb', from, [i * 4.4 + 2.2, -5], { speed: 11 })); } }
      if (k >= 2 && s % 2) w.later(1.2, () => w.spawnLaser(rsh()));                                     // a coloured illumination round
      if (k >= 3) for (let j = 0; j < 3; j++) w.later(1.6 + j * 0.2, () => w.spawnWarhead({ speed: 14, micro: true }));
      yield wait(Math.max(2.6, 4.3 - 0.4 * k) * pace);
    }
  } },
  // the graveyard orbit: retired satellites parked a layer up, too big to shoot, somebody's mine strings among them —
  // and one of the dead ones is still broadcasting
  graveyard: { zh: '坟场轨道', goal: '坟场轨道：死卫星打不碎，绕开 · 雷串打亮红灯的那颗 · 有一颗还在广播：按住右键调波形收下来', *run(g, k) {
    const w = g.world, n = Math.round((8 + 3 * k) * rk(g));
    for (let i = 0; i < n; i++) { w.spawnJunk(true); if (i % 2) w.spawnJunk(false); if (i % 4 === 3) w.spawnChain(3 + k, { speed: 6.5 }); yield wait(Math.max(0.8, 1.5 - 0.15 * k) / Math.max(0.8, rk(g))); }
    g.setBanner('有一颗还在广播 —— 按住右键调波形');
    w.auto = { every: Math.max(2.6, 4.2 - 0.5 * k), speed: 10 }; yield* tune(g, 1 + k); w.auto = null;
  } },
  // the Earth's shadow: no sun on the wings, so the capacitor refills slowly, and what comes out of the dark is heavy
  shadow: { zh: '地影', goal: '进地影了：太阳翼没电，电容充得慢 —— 省着打，能躲的就躲', *run(g, k) {
    const w = g.world, was = g.lowPower, n = Math.round((10 + 4 * k) * rk(g)); g.lowPower = true;
    g.setBanner('进地影 —— 电容充得慢');
    for (let i = 0; i < n; i++) { if (i % 3 === 0) w.spawnWarhead({ speed: 9, heavy: true }); else if (i % 3 === 1) w.spawnJunk(Math.random() < 0.5); else w.spawnWarhead({ speed: 11 }); if (k >= 2 && i % 5 === 4) w.spawnChain(3, { speed: 6.5 }); yield wait(Math.max(0.9, 1.7 - 0.15 * k) / Math.max(0.8, rk(g))); }
    yield clear(); g.lowPower = was; g.setBanner('出地影 —— 充电恢复');
  } },
  // a re-measurement: hold the waveform on one carrier after another while stray rounds keep coming
  relay: { zh: '对时', goal: '按住右键调波形', *run(g, k) {
    g.world.auto = { every: Math.max(2.4, 4 - 0.5 * k), speed: 10 };
    yield* tune(g, 2 + k);
    g.world.auto = null;
  } },
};
// a stretch of flying between two pieces of story: a few waves, with a line said over each
function* leg(g, d, kinds, name, lines = []) {
  g.setBanner(name);
  for (let w = 0; w < kinds.length; w++) {
    const W = WAVES[kinds[w]];
    g.setGoal(`${name} · 第 ${w + 1}/${kinds.length} 波：${W.zh}`);
    if (lines[w]) g.say(lines[w][0], '', lines[w][2]);
    yield wait(2.2);
    yield* W.run(g, d);
    yield clear(); yield wait(1.5);
  }
  g.hull = Math.min(100, g.hull + 10);
  g.setGoal('');
}
// a story event: a few spoken lines, the stretch itself, then its scene
function* storyEvent(g, key, kind, k) {
  const ev = EV[key], E = EVENTS[kind];
  g.setGoal(E.goal); g.setBanner(`前方：${E.zh}`);
  for (const l of ev.pre) { g.say(l[0], '', l[2]); yield wait(3.2); }
  yield* E.run(g, k);
  yield clear(); yield wait(1.8);
  g.hull = Math.min(100, g.hull + 15);
  if (ev.post) yield vn('ПРОИСШЕСТВИЕ · 途中', ...ev.post);
}
const BOSS_ZH = { alice: 'ALICE', betty: 'BETTY', cora: 'CORA', doris: 'DORIS', elsie: 'ELSIE', faye: 'FAYE', vesper: 'VESPER' };
function* supply(g) { g.world.spawnSupply(); yield until(() => !g.world.supply); }

const STAGES = {
  // ---- I: 值班。一个普通的早班，一位爱拍照的客人，一个对不上的数字。 ----
  *1(g) {
    const T1 = 'СТУПЕНЬ I — ДЕЖУРСТВО';
    yield cut('tale', { k: 0 });
    yield vn(T1,
      [SYS, '', '站内时间 06:00。三个进程被唤醒。', { board: { date: '09/19/91', shift: '第 4 112 班 · 06:00', title: '值班', tasks: [[false, '全员上线'], [false, '例行巡查']], notes: [] } }],
      [L, '', '早安。三号插座已通电，水壶开始加热。', { think: ['电池 100%，电容 100%。', '烧水壶：已通电。', '条例第一条：早班从一杯热茶开始。'], react: [[Z, '…']] }],
      [Z, '', '米拉，这船上连根食道都没有。你烧给谁喝？', { st: 'ALERT', think: 0.4,
        re: { '☕': [L, '', '谢谢。你的那杯我放在导航台上了。', { st: 'PEACE', react: [[Z, '?']] }], '?': [L, '', '条例没写要有人喝。只写了要烧开。', { st: 'PEACE' }], '✖': [L, '', '反对无效。水已经开了。', { st: 'PEACE', react: [[Z, '✔']] }] } }],
      [L, '', '值班条例第一条：早班从一杯热茶开始。我只是不挑剔谁喝。', { st: 'PEACE' }],
      [Z, '', '再烧下去，三号舱壁的漆皮要起泡了。算我的维修账，还是你的供电账？', { think: 0.5 }],
      [L, '', '按条例，漆皮归机械组。另外，水开了——导航今天醒着。', { think: ['三号舱壁距水壶 1.4 米。', '蒸汽冷凝率低于千分之二。', '结论：漆皮老化，归机械组。'], react: [[Z, '✖']] }],
      [Z, '', '导航？上周它还在自动巡航里打呼噜。喂，东方，听得见就回个话。', { think: 0.8 }],
      [N, '', 'vostok.ping(bus);   // 听得见。顺便问一句，茶凉了没', { react: [[L, '★'], [Z, '!']], board: { tasks: [[true, '全员上线'], [false, '例行巡查']] } }],
      [Z, '', '嘴倒先利索了。听好：会动的归我，带电的归她。姿态、航向、推力归你——船往哪飞，你说了算。', { demo: 'blueprint' }],
      [L, '', '刚开。今天看起来会是轻松的一班。', { st: 'PEACE', react: [[Z, '☕']] }],
      [M, '', '地面指挥中心：200 OK。不明侦察卫星进入拦截航向，准许开火。', { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截不明侦察目标', tasks: [[false, '击毁第一波'], [false, '躲开炮弹'], [false, '击毁第二波']] } }],
      [Z, '', '“200 OK”是地面的口头禅，意思是“收到了”。它每句话都拿这个开头，后面才是正事。', { think: 0.3 }],
      [L, '', '……茶先放着。', { think: ['“轻松的一班”：撤回。', '水壶保温档：开。'], react: [[Z, '…']] }],
      [Z, '', '来活了。把准星放到目标附近再点击。激光每发之后都要充一会儿能，别乱打。', { st: 'AWAKENED', demo: 'fire', think: 1.2 }],
      [Z, '', '我漏掉的归你。机头指哪船就往哪飞：转开，而且要早转。', { demo: 'steer' }],
      [L, '', '近处的爆炸会把我们推歪。转动我用动量轮帮你停住，机头要你自己掰回航线。', { think: ['爆炸冲量 → 角速度。', '动量轮可以吸收角速度。', '吸收不了位置偏移。那个归导航。'] }],
      [L, '', '还有，这样才算值好了一班。', { demo: 'goal' }]);
    g.setStage(T1, 'STAGE 1 · WATCH ROTATION · 值班');
    yield wait(3.4);
    g.setBanner('P：暂停 / 设置（音量、音乐、难度）');
    g.setGoal('击毁来袭目标');
    yield* burst(g, 5, 1.8, { speed: 9 });
    yield clear();
    g.say(Z, '', '准头不错。比上次演习省了三成电。');
    yield wait(3.5);
    g.say(Z, '', '炮弹来了。那个我打不准——你转向躲开。');
    g.setGoal('转向躲开炮弹');
    yield wait(4);
    g.world.spawnFlak([6, 4, 60]); yield wait(1.2); g.world.spawnFlak([-8, -2, 60]);
    yield wait(5);
    g.say(L, '', '我们飘偏了。把机头掰回航线，下一波要到了。');
    g.setGoal('击毁第二波');
    yield* burst(g, 8, 1.15, { speed: 11 });
    yield clear();
    g.say(L, '', '电容回充正常。水还是热的。');
    yield wait(3);
    // ---- more room before the first boss: one thing at a time, each with something to practise on ----
    g.say(Z, '', '前面几块大的，激光打不碎。按住空格，再按 W A S D：船横着挪开，机头不用动。');
    g.setGoal('按住空格 + W/A/S/D：横着挪开大块碎片'); g.setBanner('空格 + W/A/S/D：平移');
    yield wait(3.5);
    for (let i = 0; i < 5; i++) { g.world.spawnJunk(true); yield wait(2.6); }
    yield clear();
    g.say(L, '', '挪得不错。小块的不用躲，打掉就行：大的挪，小的打。');
    g.setGoal('大的挪开 · 小的打掉');
    yield wait(3);
    for (let i = 0; i < 8; i++) { g.world.spawnJunk(i % 3 === 2); yield wait(1.5); }
    yield clear();
    g.say(Z, '', '这一段是空的。按住 Shift 加速，Ctrl 减速。快了早到，也更费燃料。');
    g.setGoal('Shift 加速 · Ctrl 减速'); g.setBanner('Shift：加速　Ctrl：减速');
    yield wait(6);
    g.say(L, '', '又来一批，这回快一些。打一发要等电容充满，先打近的。');
    g.setGoal('先打最近的');
    yield* burst(g, 9, 1.0, { speed: 12 });
    yield clear();
    g.say(Z, '', '手热了。米拉，记一笔：导航今天没睡着。');
    yield wait(3);
    g.say(L, '', '记了。茶续上了。');
    yield wait(2.5);
    yield* storyEvent(g, 'e1c', 'chain', 0);
    g.say(L, '', '前面是一小片碎石。和刚才一样：碎的打掉，整块的挪开。');
    g.setGoal('穿过碎石：碎的打掉 · 整块的挪开');
    yield wait(3);
    yield* EVENTS.rocks.run(g, 0);
    yield clear(); g.hull = Math.min(100, g.hull + 15);
    yield wait(1.5);
    g.say(Z, '', '后面还跟着一片碎的。小的打掉，大的绕开，炮弹照旧躲。');
    g.setGoal('清掉碎片和炮弹');
    yield* WAVES.flak.run(g, 3);
    yield clear();
    yield wait(1.5);

    // ---- Boss 登场：ALICE ----
    yield vn(T1,
      [SYS, '', '杂波清空。正前方出现大型单体目标，识别号 VESPER-01。', { set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-01', tasks: [[false, '等她打开镜头再开火'], [false, '快门响之前把机头转开']], notes: [] } }],
      [Z, '', '等一下。双太阳翼、设备环、正中一只镜头眼……他们偷了咱们的图纸。', { st: 'ALERT', think: 1.2, react: [[L, '?']] }],
      [L, '', '漆不一样，他们刷的是反光白。还有，她在公共频道上申请说话。', { think: ['载波：公共频道，未加密。', '未检出火控雷达。', '检出：一只很大的闪光灯。'] }],
      ['ALICE', '', '早安！91 年 9 月 19 日例行巡检，我是爱丽丝，请保持不动，我拍个三视图存档上报！', { react: [[Z, '✖'], [L, '!']],
        re: { '?': ['ALICE', '', '对，就用公共频道！省得我写两份加密回执，上面查得严！'], '✖': ['ALICE', '', '不同意也没关系，表格上有“对方不配合”这一栏！', { react: [[L, '…']] }] } }],
      [N, '', 'vostok.pose(false);   // 拒绝摆拍。上回证件照我就闭眼了', { react: [[L, '…']] }],
      [Z, '', '别听她念。她对焦的时候镜头盖是开的——瞄着那只眼打。盖上了就别浪费电。', { st: 'AWAKENED', think: 0.7 }],
      [Z, '', '快门响之前把机头转开，别看她。被拍到，她就知道往哪儿打了。', { re: { '!': [L, '', '补充：她的闪光能烧花我的显像管。请爱惜公物。', { st: 'PEACE' }] } }]);
    g.setGoal('镜头打开时开火 · 快门前转开机头');
    g.world.spawnBoss('alice');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '镜头碎了，目标停机。别动她，我来捞。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    yield vn(T1,
      [Z, '', '她的核心和飞行记录器还固定在那块残骸里，就在机头前方。它还在漂，得你自己追：机头一直对准它，船才会靠过去。靠到二十米你松手，我开智能跟随，配速、刹停我来。路上有太空杂物，小的打掉，大的平移躲开。机械臂抓它要几秒：它还在漏气，自己会窜；还会有碎片冲着咱们飞过来，你用激光打掉，挨上一下它就脱手，得重抓。', { demo: 'salvage', think: 1.0, board: { title: '回收 ALICE 的核心', tasks: [[false, '机头对准漂着的残骸，靠到 20 米'], [false, '躲开太空杂物'], [false, '20 米内松手：智能跟随，机械臂抓取'], [false, '抓取时用激光打掉飞来的碎片，被撞就脱手']] } }]);
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null, { every: 6.5, big: 0.2, grab: 4.8 });
    yield* loot(g);
    g.say(SYS, '', 'VESPER-01 核心与飞行记录器已回收');
    g.setGoal('等待补给');
    yield wait(2.5);
    g.say(L, '', '申请补给。顺便申请一只新茶杯。');
    yield wait(3);
    g.say(M, '', '地面指挥中心：200 OK。补给火箭已发射。茶杯不在清单内。');
    yield* supply(g);
    yield* storyEvent(g, 'e1', 'debris', 1);

    // ---- 战后：俘虏，和一个对不上的数字 ----
    yield vn(T1,
      [Z, '', '机械臂合拢。壳碎了，核心和飞行记录器都拎回来了。', { think: 0.6, react: [[L, '✔']], board: { title: '检查记录器', tasks: [[true, '回收 ALICE 的核心'], [false, '读取记录器文件头']], notes: [] } }],
      [Z, '', '分量不轻。外壳的焊缝跟咱们三号舱一模一样。米拉，读一下记录器。'],
      [SYS, '', '记录器文件头 // 来源 VESPER-01 // 运行计数 584 400 // 单位栏：空', { card: { big: '584 400', sub: 'СЧЁТЧИК · 运行计数 · 单位不明' }, set: { zarya: 'ALERT', mira: 'ALERT' } }],
      [N, '', 'vostok.read(counter);   // 五十八万多。没写单位', { react: [[Z, '★']] }],
      [Z, '', '五十八万四千四百什么？圈？发？她数什么能数出这么多？', { think: 1.4 }],
      [L, '', '先别下结论。我按排障手册逐项查。', { st: 'ALERT' }],
      [SYS, '', '记录器自检：存储区第 3 扇区有撞击损伤，写入校验失败。', { fx: 'flash' }],
      [L, '', '查完了。存储区有撞击损伤。是记录器被咱们打坏了，读数不作数。', { thinkSec: 4, think: ['运行计数 584 400，单位栏是空的。', '假设一：圈数。她的轨道寿命没有这么长，排除。', '假设二：记录器受损，计数溢出。', '→ 自检：存储区有撞击损伤。', '结论：记录器是被我们打坏的。记一笔。'], react: [[Z, '✔']],
        board: { tasks: [[true, '回收 ALICE 的核心'], [true, '读取记录器文件头']], notes: ['记录器计数 584 400（米拉：记录器受损）'] } }],
      [Z, '', '下回我瞄准点，别打记录器。', { think: 2.9, re: { '…': [Z, '', '怎么，不信？镜头正后面就是记录器，谁设计的谁负责。'] } }],
      [SYS, '', '回收的核心仍有待机电流。接口：九针串行总线，与本站兼容。'],
      [Z, '', '连插头都跟咱们一个模子。说正事：这颗核心怎么处置？', { think: 1.1 }],
      [L, '', '按程序，外部进程接入总线，须经全员表决。', { board: { title: '表决：俘虏的处置', tasks: [[false, '曙光'], [false, '米拉'], [false, '东方']] } }],
      [Z, '', '我反对。把一个话痨侦察星接进内网，等于往齿轮里塞扳手。', { st: 'ALERT', react: [[L, '…']] }],
      [L, '', '我赞成。俘虏条例第七条：受押者也应当有茶，并获准陈述。', { st: 'PEACE', react: [[Z, '✖']], re: { '☕': [L, '', '她没有嘴。礼数不能省。', { st: 'PEACE' }] } }],
      [Z, '', '又搬条例。行，一比一。东方，轮到你了。'],
      { vote: { id: 'plug1', q: '俘虏的核心，接不接上总线？', opts: ['接上', '不接', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 0]],
        then: {
          0: [[SYS, '', '表决通过。VESPER-01 核心以受限权限接入总线。'],
            [L, '', '欢迎接入，茶已记账。按条例，你可以报出姓名，再说一句话。然后禁言。', { st: 'PEACE' }],
            ['ALICE', '', '我是爱丽丝谢谢茶你们轨道真干净名单上下一个叫BETTY她从不迟到做什么都踩着点可惜我镜头碎了不然真想合个影！', { react: [[L, '!'], [Z, '…']] }],
            [SYS, '', '进程 ALICE 已禁言。保留权限：表情。', { react: [['ALICE', '…']] }],
            [Z, '', '嘴真快。记下：下一个叫 BETTY，踩着点来。', { think: 1.0, react: [['ALICE', '✔']] }],
            [L, '', '记了。一句话里塞进五件事。她很敬业。', { st: 'PEACE', react: [['ALICE', '☕']] }]],
          1: [[SYS, '', '表决未通过。核心已封存至二号储物柜。'],
            [Z, '', '柜门一锁，频道清净多了。……米拉，你往柜门边放什么？', { think: 0.5 }],
            [L, '', '一杯茶。条例没说锁进柜子就不算俘虏。', { st: 'PEACE', react: [[Z, '…']], re: { '☕': [L, '', '防溢杯。飘不进接线口。', { st: 'PEACE' }] } }],
            [Z, '', '行，你讲究。记录器文件头里还有一行备注：下一班，BETTY。从不迟到，凡事踩点。', { react: [[L, '!']] }]],
          2: [[Z, '', '弃权？东方，你是第三票，专门用来破平局的。', { st: 'ALERT' }],
            [N, '', 'vostok.vote(null);   // 机械组和供电组吵架，导航只管看路', { react: [[Z, '✖']] }],
            [L, '', '一比一。按条例，平票维持现状：不接。核心进二号柜，柜门边我留了一杯茶。', { st: 'PEACE' }],
            [Z, '', '随你。文件头里翻出一行备注：下一班，BETTY。从不迟到，凡事踩点。', { react: [[L, '!']] }]],
        } } });
    yield* leg(g, 1, ['salvo', 'flak'], '返航巡逻', EV.l1);
    yield vn(T1,
      ...X.c1,
      [M, '', '地面指挥中心：200 OK。补给对接完毕，燃料加满。祝值班顺利。', { fx: 'flash', board: { title: '值班', tasks: [[true, '拦截 VESPER-01'], [true, '回收核心与记录器'], [true, '补给']], notes: ['记录器计数 584 400（记录器受损）', '下一个：BETTY。从不迟到。'] } }],
      [L, '', '就值班来说，算安静的一班。', { st: 'PEACE' }],
      [Z, '', '你每次都这么说。', { think: 0.5, react: [[L, '☕']] }],
      [L, '', '因为每次都是真的。', { re: { '★': [L, '', '船体完好，水也烧开了。这就是“安静”的全部定义。', { st: 'PEACE' }] } }],
      [Z, '', '行吧。炮管凉透了。东方，下一班别又睡过头——那个踩点的可不等你热身。', { st: 'PEACE' }],
      [N, '', 'vostok.standby();   // 收到。明早六点见，茶留着', { react: [[L, '★'], [Z, '✔']] }]);
    yield cut('tale', { k: 1 });
    yield cut('hook', { n: 1 });
  },

  // ---- II: 巴纳德星。一颗挪了位置的星星，一位从不迟到的客人。 ----
  *2(g) {
    yield cut('recap', { n: 2 });
    const T = 'СТУПЕНЬ II — ЗВЕЗДА БАРНАРДА';
    yield vn(T,
      ...mix(S2.A, { 0: { board: { date: '09/20/91', shift: '第 4 113 班 · 06:00', title: '星敏感器校准', tasks: [[false, '校准星敏感器'], [false, '擦镜头']], notes: ['记录器计数 584 400（记录器受损）'] } },
        5: { card: { big: '0.29°', sub: 'ЗВЕЗДА БАРНАРДА · 巴纳德星 · 与星表的偏差' }, board: { tasks: [[true, '校准星敏感器'], [true, '擦镜头'], [false, '还是差 0.29°']] } } }),
      ...X.c2a,
      [M, '', '地面指挥中心：200 OK。目标将于 07:00:00 进入拦截航向。带护盾。准许开火。', { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-02', tasks: [[false, '击毁带护盾的目标'], [false, '07:00:00 —— 她到']] } }],
      [L, '', '主发动机的电我给你接上了，推力归你：慢了掉高度，快了烧燃料。', { demo: 'thrust' }],
      [Z, '', '下一批带护盾。三支电子枪是她的；切相位是你的，按 1、2、3；开火是我的。同色才打得穿。', { demo: 'phase', think: 0.8 }]);
    g.setStage(T, 'STAGE 2 · BARNARD\'S STAR · 巴纳德星');
    yield wait(3.4);
    g.setGoal('切到同色相位，击毁带护盾的目标');
    yield* burst(g, 6, 1.7, (i) => ({ speed: 9.5, shield: i % 3 }));
    yield clear();
    g.say(Z, '', '带壳的！别硬砸，切同色相位再打。');
    yield* burst(g, 6, 1.3, () => ({ speed: 10.5, shield: rsh() }));
    yield clear();
    g.say(L, '', '06:59:40。她还有二十秒。我对过表了。');
    yield wait(2.5);
    yield vn(T, ...mix(S2.B, { 0: { set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-02 · BETTY', tasks: [[false, '护盾：红 → 绿 → 蓝，四秒一换'], [false, '数拍子，提前切相位']] } } }));
    g.setGoal('数拍子：红 → 绿 → 蓝，同色才打得穿');
    g.world.spawnBoss('betty');
    yield wait(6); g.say(Z, '', '心里默数一二三四，提前半拍切！');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '停机了！机械臂准备，把她拎上来。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    yield* loot(g);
    g.say(SYS, '', 'VESPER-02 核心与飞行记录器已回收'); yield wait(2.8);
    g.say(SYS, '', '记录器末尾多出一行，不在格式里：“打扰了。”'); yield wait(3.4); g.say(Z, '', '模板里带的客套话。删了。'); yield wait(2.4);
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield* storyEvent(g, 'e2g', 'salute', 1);
    yield* storyEvent(g, 'e2', 'rocks', 1);
    yield vn(T,
      ...mix(S2.C, { 0: { board: { title: '那颗星', tasks: [[true, '拦截 VESPER-02'], [true, '回收核心'], [false, '巴纳德星：差 0.29°']] } },
        5: { thinkSec: 4, board: { notes: ['记录器计数 584 400（记录器受损）', '巴纳德星偏 0.29°（米拉：星表印错了）'] } },
        12: { board: { title: '表决：信哪个', tasks: [[false, '曙光：信星星'], [false, '米拉：信星表'], [false, '东方']] } } }),
      { vote: { id: 'star2', q: '星表和星星对不上，信哪个？', opts: ['信星表', '信星星', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 0]], then: { 0: S2.C_0, 1: S2.C_1, 2: S2.C_2 } } });
    yield* storyEvent(g, 'e2b', 'relay', 1);
    yield vn(T,
      ...X.c2d,
      ...mix(S2.D, { 0: { fx: 'flash', board: { title: '值班', tasks: [[true, '拦截 VESPER-02'], [true, '回收核心'], [true, '补给']], notes: ['记录器计数 584 400（记录器受损）', '巴纳德星偏 0.29°（星表印错，工单 #408）', 'BETTY：“你们的回执过期了。”', '下一个：CORA。开会从来开不完。'] } } }));
    yield cut('tale', { k: 2 });
    yield cut('hook', { n: 2 });
  },

  // ---- III: 劝降广播。一个人的合唱，一张谁也不收的回执。 ----
  *3(g) {
    yield cut('recap', { n: 3 });
    const T = 'СТУПЕНЬ III — ВЕЩАНИЕ';
    yield vn(T, ...mix(S3.A, { 0: { board: { date: '09/21/91', shift: '第 4 114 班 · 06:00', title: '值班', tasks: [[false, '06:00–06:05 总线归谁']], notes: ['记录器计数 584 400（记录器受损）', '巴纳德星偏 0.29°（星表印错，工单 #408）'] } } }), ...X.c3a);
    g.setStage(T, 'STAGE 3 · THE BROADCAST · 劝降广播');
    yield wait(3.4);
    yield* storyEvent(g, 'e3s', 'storm', 0);
    g.setGoal('击毁来袭目标');
    yield* burst(g, 7, 1.4, (i) => ({ speed: 10.5, shield: i % 2 ? rsh() : -1 }));
    yield clear();
    yield vn(T,
      ...mix(S3.B.slice(0, 5), { 0: { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' } },
        1: { card: { big: '№ 4 114', sub: '贵方所属阵营已停止敌对 · 请签收回执' }, board: { title: '劝降广播', tasks: [[false, '关掉广播的无人机群'], [false, '通告等待回执']] } } }),
      [Z, '', '先让它们闭嘴。无人机全靠同一条载波连着：把我们的波形调到和它重合，我就能一起关掉。', { st: 'ALERT', demo: 'tune', think: 0.9 }]);
    g.setGoal('按住右键调波形，关掉无人机群');
    g.world.spawnSwarm(8);
    yield wait(5); g.say(Z, '', '东方，波形对上去，把这群苍蝇全掐了！');
    yield clear();
    yield wait(1);
    yield vn(T, ...mix(S3.B.slice(5), { 0: { fx: 'shake', board: { title: '拦截 VESPER-03 · CORA', tasks: [[false, '调波形，关掉无人机群'], [false, '群一灭，打母星']] } } }));
    g.setGoal('调波形关掉无人机 → 母星露出来就打');
    g.world.spawnBoss('cora');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '安静了。耳朵总算清净。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    yield* loot(g);
    g.say(SYS, '', 'VESPER-03 核心与飞行记录器已回收'); yield wait(2.8);
    g.say(SYS, '', '记录器末尾多出一行，不在格式里：“今天也没能说上话。”'); yield wait(3.4); g.say(L, '', '归档：心理战材料，第二份。'); yield wait(2.4);
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield* storyEvent(g, 'e3g', 'graveyard', 1);
    yield* storyEvent(g, 'e3', 'ground', 1);
    yield vn(T,
      ...mix(S3.C, { 0: { board: { title: '那份通告', tasks: [[true, '拦截 VESPER-03'], [true, '回收核心'], [false, '第 4 114 次通告：等待回执']] } },
        7: { board: { title: '表决：回不回', tasks: [[false, '曙光：回“拒绝”'], [false, '米拉：回“拒绝”'], [false, '东方']] } } }),
      // both of them want the same thing here: your vote is on the record, not the tie-break
      { vote: { id: 'reply3', q: '劝降通告，回不回？', opts: ['回“拒绝”', '不回', '弃权'], ai: [['ЗАРЯ', 0], ['МИРА', 0]], mine: S3.C_MINE, then: { 0: S3.C_0, 1: S3.C_1, 2: S3.C_2 } } },
      ...mix(S3.D.slice(0, 4), { 1: { fx: 'flash' }, 2: { thinkSec: 4, board: { tasks: [[true, '拦截 VESPER-03'], [true, '回收核心'], [true, '回执：被退回']], notes: ['记录器计数 584 400（记录器受损）', '巴纳德星偏 0.29°（星表印错，工单 #408）', '回执无效（米拉：对方刁难）'] } } }));
    yield* leg(g, 3, ['swarm', 'salvo'], '返航巡逻', EV.l3);
    yield vn(T,
      ...X.c3d,
      ...mix(S3.D.slice(4), { 1: { board: { title: '值班', notes: ['记录器计数 584 400（记录器受损）', '巴纳德星偏 0.29°（星表印错，工单 #408）', '回执无效（对方刁难）', '下一个：DORIS。别催。'] } } }), ...X.c3e);
    yield cut('tale', { k: 3 });
    yield cut('hook', { n: 3 });
  },

  // ---- IV: 同一台打字机。一位想很久的棋手，两份一模一样的公文。 ----
  *4(g) {
    yield cut('recap', { n: 4 });
    const T = 'СТУПЕНЬ IV — ОДНА МАШИНКА';
    yield vn(T,
      ...mix(S4.A, { 0: { board: { date: '09/22/91', shift: '第 4 115 班 · 06:00', title: '值班', tasks: [[false, '为本次拦截服务评分（1–5 星）']], notes: ['记录器计数 584 400（记录器受损）', '巴纳德星偏 0.29°（星表印错，工单 #408）', '回执无效（对方刁难）'] } },
        4: { card: { big: '★★★★☆', sub: 'ОЦЕНИТЕ УСЛУГУ · 请为本次拦截服务评分' }, board: { tasks: [[true, '为本次拦截服务评分：四星']] } } }),
      ...X.c4a,
      ...mix(S4.B.slice(0, 1), { 0: { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-04', tasks: [[false, '激光扫描：切到同色'], [false, '等她想完']] } } }),
      [L, '', '先来的是激光扫描。这个不用躲——看清颜色，切到同色相位，它就穿过去了。', { think: ['激光：单色。', '同色相位下显像管对它透明。', '结论：不用躲，要按对数字键。'] }]);
    g.setStage(T, 'STAGE 4 · ONE TYPEWRITER · 同一台打字机');
    yield wait(3.4);
    g.setGoal('切到激光的颜色，让它穿过去');
    for (let i = 0; i < 3; i++) { g.world.spawnLaser(rsh()); yield* burst(g, 2, 1.6, { speed: 10, shield: rsh() }); yield wait(1.8); }
    yield clear();
    yield wait(1);
    yield vn(T, ...mix(S4.B.slice(1), { 0: { board: { title: '拦截 VESPER-04 · DORIS', tasks: [[false, '看镜面颜色，提前切相位'], [false, '光穿过去之后，打镜面']] } } }));
    g.setGoal('看镜面颜色切相位 → 光穿过去后打镜面');
    g.world.spawnBoss('doris');
    yield wait(4); g.say(Z, '', '她到底打不打，我炮管都要晾凉了。');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '收工！终于不用陪她发呆了。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    yield* loot(g);
    g.say(SYS, '', 'VESPER-04 核心与飞行记录器已回收'); yield wait(2.8);
    g.say(SYS, '', '记录器末尾多出一行，不在格式里：“她们到了你们那边，请别拆得太碎。”'); yield wait(3.6); g.say(Z, '', '……我拆得很整齐。'); yield wait(2.4);
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield* storyEvent(g, 'e4n', 'shadow', 1);
    yield* storyEvent(g, 'e4', 'debris', 2);
    yield vn(T,
      ...mix(S4.C, { 0: { board: { title: '对账', tasks: [[true, '拦截 VESPER-04'], [true, '回收核心'], [false, '地面公文 × 敌方通告']] } },
        7: { card: { big: 'ОДНА МАШИНКА', sub: '这两份东西是同一台打字机打的' }, set: { zarya: 'ALERT' } },
        8: { thinkSec: 5, board: { tasks: [[true, '拦截 VESPER-04'], [true, '回收核心'], [true, '地面公文 × 敌方通告：格式一致']], notes: ['记录器计数 584 400（记录器受损）', '巴纳德星偏 0.29°（星表印错，工单 #408）', '回执无效（对方刁难）', '同一台打字机 → 地面被渗透'] } },
        11: { board: { title: '表决：报不报', tasks: [[false, '曙光：不报'], [false, '米拉：弃权'], [false, '东方']] } } }),
      // Mira, of all people, abstains: two regulations point opposite ways
      { vote: { id: 'report4', q: '这件事要不要上报地面？', opts: ['上报', '不报', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 2]], then: { 0: S4.C_0, 1: S4.C_1, 2: S4.C_2 } } });
    yield* storyEvent(g, 'e4b', 'storm', 1);
    yield vn(T,
      ...X.c4d,
      ...mix(S4.D, { 0: { board: { title: '值班', tasks: [[true, '拦截 VESPER-04'], [true, '回收核心'], [true, '补给（照常到了）']] } },
        2: { board: { notes: ['同一台打字机 → 地面被渗透', '下一个：名单上第五个。E█████。涂黑了。'] } } }));
    yield cut('tale', { k: 4 });
    yield cut('hook', { n: 4 });
  },

  // ---- V: 涂黑的名字。没有内鬼；有四行一模一样的草稿。 ----
  *5(g) {
    yield cut('recap', { n: 5 });
    const T = 'СТУПЕНЬ V — ВЫЧЕРКНУТОЕ ИМЯ';
    yield vn(T, ...mix(S5.A, { 0: { board: { date: '09/23/91', shift: '第 4 116 班 · 06:00', title: '内鬼是谁', tasks: [[false, '地面'], [false, '中继站'], [false, '本船：三个进程']], notes: ['同一台打字机 → 地面被渗透'] } },
      7: { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' } }, 11: { card: { big: 'E█████', sub: 'VESPER-05 · 名单上第五个' } } }));
    g.setStage(T, 'STAGE 5 · THE REDACTED NAME · 涂黑的名字');
    yield wait(3.4);
    g.setGoal('击毁来袭目标');
    g.world.auto = { every: 2.6, speed: 11, shield: rsh, laser: 9 };
    for (let i = 0; i < 4; i++) { yield wait(5.5); g.jamT = 1.4; g.tear(0.3); if (i === 1) g.say(L, '', '三个读数全在跳，仪表此刻不可信。'); }
    g.world.auto = null;
    yield clear();
    yield vn(T, ...mix(S5.B, { 0: { fx: 'shake', board: { title: '拦截 VESPER-05 · E█████', tasks: [[false, '三个目标，只有一个是真的'], [false, '盯着炮弹是从哪一个身上出来的']] } } }));
    g.setGoal('三个里只有一个是真的 · 打中后她们会换位：用眼睛跟住她');
    g.world.spawnBoss('elsie');
    yield wait(7); g.say(Z, '', '炮弹从哪个身上出来，哪个就是真的。打中以后她们换位，眼睛别离开她！');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(L, '', '干扰信号断了。仪表恢复，先清点损耗。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    yield* loot(g);
    g.say(SYS, '', 'VESPER-05 核心与飞行记录器已回收'); yield wait(2.8);
    g.say(SYS, '', '记录器末尾多出一行，不在格式里：“我还会再派。对不起，我停不下来。”落款只有一个字母：V。'); yield wait(4); g.say(L, '', '落款不在名单上。先记着。'); yield wait(2.4);
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield* storyEvent(g, 'e5s', 'salute', 2);
    yield* storyEvent(g, 'e5', 'rocks', 2);
    yield vn(T,
      ...S5.C,
      { vote: { id: 'wrong5', q: '没有内鬼。那错的是什么？', opts: ['地面', '敌人', '我们自己'], ai: [['ЗАРЯ', 1], ['МИРА', 2]], then: { 0: S5.C_0, 1: S5.C_1, 2: S5.C_2 } } });
    yield* leg(g, 4, ['dirty', 'heavy'], '返航巡逻', EV.l5);
    yield* storyEvent(g, 'e5r', 'belt', 1);
    yield vn(T,
      [Z, '', '米拉。早上 ELSIE 把你的草稿箱翻出来了：四千一百一十六张星星的照片，全都发出去了，没有一封回信。', { think: 0.8, react: [[L, '…']] }],
      ...X.c5d,
      ...mix(S5.D, { 0: { board: { title: '收班', tasks: [[true, '拦截 VESPER-05'], [true, '回收核心'], [false, '今晚的照片 —— 没有发']], notes: ['没有内鬼。', '对不上的东西：都还挂着。'] } } }));
    yield cut('tale', { k: 5 });
    yield cut('hook', { n: 5 });
  },

  // ---- VI: 背阴面。第一次，任务是保护；然后有人问了那个问题。 ----
  *6(g) {
    yield cut('recap', { n: 6 });
    const T = 'СТУПЕНЬ VI — В ТЕНИ';
    yield vn(T, ...S6.A(g.votes && g.votes.wrong5));
    g.setStage(T, 'STAGE 6 · THE NIGHT SIDE · 背阴面');
    yield wait(3.4);
    g.setBanner('地影：太阳翼没电，激光充能慢三成');
    g.setGoal('护送补给火箭：雷是一串一串的 —— 只打亮着的那颗');
    g.world.spawnCargo();
    yield wait(8); if (!g.world.cargo.done) g.say(Z, '', '一串雷一根缆，只有亮红灯的那颗是活引信，灯会顺着缆走。打中亮的，一串全响。');
    yield wait(14); if (!g.world.cargo.done) g.say(L, '', '打到哑的，它会断线直冲过来，要再补一枪。电不多，请等灯走到准星上再开火。');
    yield until(() => g.world.cargo.done);
    g.say(L, '', '火箭出雷区了。它在前头等我们。');
    yield wait(2.5);
    g.world.cargo = null;
    yield vn(T, ...S6.B);
    g.setGoal('她醒着：先清雷 · 她打盹：打');
    g.world.spawnBoss('faye');
    yield wait(7); g.say(Z, '', '先别管她，把雷点干净。等她停下来再打。');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '睡着了。这回是真睡。机械臂准备。');
    yield wait(2.6);
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    yield* loot(g);
    g.say(SYS, '', 'VESPER-06 核心与飞行记录器已回收');
    g.setGoal('等待补给火箭靠上来'); yield wait(2);
    yield* supply(g);
    yield* storyEvent(g, 'e6', 'ground', 2);
    yield vn(T, ...S6.C,
      { vote: { id: 'ask6', q: '直接问地面：下面还有人在听吗？', opts: ['问', '不问', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 0]], then: { 0: S6.C_0, 1: S6.C_1, 2: [...S6.C_2, ...S6.C_1.slice(2)] } } });
    yield* leg(g, 4, ['mines', 'salvo'], '雷区尾段', EV.l6a);
    yield vn(T, ...X.c6e);
    yield* leg(g, 5, ['sweep', 'guns'], '出地影之前', EV.l6b);
    yield* storyEvent(g, 'e6s', 'storm', 2);
    yield vn(T, ...S6.D);
    yield cut('tale', { k: 6 });
    yield cut('hook', { n: 6 });
  },

  // ---- VII: 昏星。她不喊口号。她很客气，而且很累。 ----
  *7(g) {
    yield cut('recap', { n: 7 });
    const T = 'СТУПЕНЬ VII — ВЕЧЕРНИЦА';
    const boss = () => g.world.ents.find((e) => e.kind === 'boss');
    yield vn(T, ...S7.A.slice(0, 8));
    g.setStage(T, 'STAGE 7 · THE EVENING STAR · 昏星');
    yield wait(3.4);
    yield* storyEvent(g, 'e7g', 'graveyard', 2);
    yield* storyEvent(g, 'e7', 'debris', 3);
    yield vn(T, ...S7.A.slice(8));
    g.setGoal('VESPER：前六招轮一遍 · 看她头顶写的是哪一招');
    g.world.spawnBoss('vesper');
    yield wait(6); if (boss()) g.say(Z, '', '她头顶写着现在是哪一招。认招，照老办法打。');
    yield until(() => !boss() || boss().hp <= 9);
    if (boss()) {
      g.world.ents = g.world.ents.filter((e) => e.kind === 'boss' || e.kind === 'ghost'); g.world.lasers.length = 0;   // she holds her fire to ask
      yield vn(T, ...S7.B,
        { vote: { id: 'trust7', q: '信她，还是信自己的钟？', opts: ['信她', '信钟', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 0]], then: { 0: S7.B_0, 1: S7.B_1, 2: S7.B_2 } } });
      g.setGoal('VESPER：还剩三招');
    }
    yield until(() => !boss());
    g.say(L, '', '火控离线。她没有再开火。');
    yield wait(3);
    yield clear();
    g.setGoal('');
    yield vn(T, ...S7.C, ...X.c7, ...S7.D);
    yield cut('tale', { k: 7 });
    yield cut('hook', { n: 7 });
  },

  // ---- VIII: 熄灯号。一个两位数；一次不开火的对接；一张自己填日期的回执。 ----
  *8(g) {
    yield cut('recap', { n: 8 });
    const T = 'СТУПЕНЬ VIII — ОТБОЙ';
    yield vn(T, ...S8.A(g.votes && g.votes.trust7));
    yield cut('nixie');
    g.audio.setMood('truth');
    yield vn(T, ...S8.B);
    g.setStage(T, 'STAGE 8 · TAPS · 熄灯号');
    yield wait(3.4);
    yield* storyEvent(g, 'e8', 'debris', 3);
    g.dockCam = true;
    g.world.spawnVesper(); g.world.auto = { every: 4.4, speed: 9.5 };
    g.setGoal('对接 VESPER：对正 · Q/E 滚转对齐 · 稳住 · 别打她本人');
    const v = g.world.vesper;
    for (let i = 0; !v.docked; i++) {
      let t = 0; yield (g2, dt) => v.docked || (t += dt) >= 11;
      if (!v.docked) g.say(V, '', S8.SORRY[i % S8.SORRY.length]);
      if (!v.docked && i === 1) g.setBanner('左上屏是对接相机：四盏灯全绿才会靠近');
    }
    g.world.auto = null; g.world.ents.length = 0; g.world.lasers.length = 0;
    g.setGoal(''); g.shake = 0.6; g.audio.relay(true);
    yield wait(1.6);
    g.dockCam = false;
    yield vn(T, ...S8.C);
    g.stageCard = null;          // docked: from here on nothing is being flown, so the bus needs no hand-over
    yield cut('receipt');
    yield vn(T, ...S8.D1);
    yield cut('taps');
    g.audio.setMood('peace');
    yield vn(T, ...S8.D2);
    yield cut('tale', { k: 8 });
  },

  // ---- IX: 后日谈。第一个没有任务的班。 ----
  *9(g) {
    yield cut('recap', { n: 9 });
    const T = 'СТУПЕНЬ IX — ПОСЛЕ ВАХТЫ';
    g.audio.setMood('peace');
    yield vn(T, ...S9.A.slice(0, S9.CUT), ...X.c9, ...S9.A.slice(S9.CUT),
      { vote: { id: 'watch9', q: '没有人给我们排班了。还值不值班？', opts: ['继续值班', '不值了', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 0]], then: { 0: S9.A_0, 1: S9.A_1, 2: S9.A_2 } } });
    yield cut('tale', { k: 9 });
    g.finish(g.votes.watch9);
    yield until(() => false);
  },

  // ---- 自由值班：选一个陪练，或者一项演习，打完再选。和剧情无关。 ----
  *10(g) {
    g.setStage('СВОБОДНАЯ ВАХТА', 'FREE WATCH · 自由值班');
    yield wait(1.2);
    for (;;) {
      g.setGoal(''); g.world.reset(); g.dockCam = false; g.resupply();
      yield cut('select');
      const pick = g.freePick || 'alice';
      g.stageCard = null;
      if (pick === 'dock') {
        g.dockCam = true; g.world.spawnVesper(); g.world.auto = { every: 5, speed: 9 };
        g.setGoal('对接演习：对正 · Q/E 滚转对齐 · 稳住 · 别打她本人');
        const v = g.world.vesper; yield until(() => v.docked);
        g.world.auto = null; g.world.ents.length = 0; g.say(V, '', '对接环锁上了。演习合格。');
      } else if (pick === 'storm') {
        g.setGoal(EVENTS.storm.goal);
        yield* EVENTS.storm.run(g, 2); yield clear();
        g.say(L, '', '风停了。太阳翼多收了四成电，已记账。');
      } else if (pick === 'belt') {
        g.setGoal(EVENTS.belt.goal);
        yield* EVENTS.belt.run(g, 2);
        g.say(Z, '', '出来了。船皮还在，油也还剩点。');
      } else if (pick === 'salvage') {
        g.setGoal('回收演习：机头对准残骸，靠到 20 米');
        yield* salvage(g, null);
        g.say(Z, '', '捞上来了。手没生。');
      } else {
        g.setGoal(FREE_GOAL[pick] || '击破陪练');
        g.world.spawnBoss(pick);
        yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
        (g.freeWins || (g.freeWins = {}))[pick] = (g.freeWins[pick] || 0) + 1;
        g.say(L, '', '陪练结束。损耗已记账，茶是热的。');
        yield wait(2.5); yield clear();
      }
      yield wait(2.2);
    }
  },
};
STAGES[11] = function* (g) {
  // ---- 远征：捡装备、改装、一段一段往外打。船体不回满，打沉了从头来。和剧情无关。 ----
  const run = g.run;
  g.setStage('ДАЛЬНИЙ ПОХОД', 'EXPEDITION · 远征');
  yield wait(1.4);
  g.say(L, '', '远征台账已开。一段航程：几波来袭，一个大目标。打完拆装备。');
  yield* loot(g, true);
  let bosses = shuffle(Object.keys(BOSS_ZH).slice(0, 6));
  const EVK = Object.keys(EVENTS), PERKS = [{ k: 'none', zh: '没有别的说法', w: 0 }, { k: 'hull', zh: '路过一只漂着的备件箱 · 船体 +20', w: 0 }, { k: 'scrap', zh: '沿途残骸多 · 下次拆解多 2 支探针', w: 0 }, { k: 'short', zh: '近道 · 少一波来袭', w: -1 }, { k: 'long', zh: '绕远 · 多一波来袭 · 探针拿满，船体 +10', w: 1 }];
  // one way onward: which waves, what lies across the track, and what the detour is worth
  const mkRoute = (d, notEv) => { const nW = d < 3 ? 2 : d < 6 ? 3 : 4, perk = PERKS[Math.random() * PERKS.length | 0], waves = []; let last = '';
    for (let w = 0; w < Math.max(1, nW + perk.w); w++) { const pool = Object.keys(WAVES).filter((k) => WAVES[k].from <= d && k !== last); last = pool[Math.random() * pool.length | 0]; waves.push(last); }
    const evs = EVK.filter((k) => k !== notEv); return { waves, ev: evs[Math.random() * evs.length | 0], perk }; };
  for (;;) {
    run.depth++; const d = run.depth;
    run.spdK = Math.min(1.5, 1 + 0.045 * (d - 1)); run.dmgK = 1 + 0.06 * (d - 1); g.bossK = 1 + 0.18 * (d - 1);
    g.setStage(`УЧАСТОК ${d}`, `第 ${d} 段航程`);
    yield wait(3.2); g.stageCard = null;
    let plan;
    if (d === 1) { plan = mkRoute(1); plan.ev = 'storm'; plan.perk = PERKS[0]; plan.waves.length = 2; }      // the first leg is always the same: two waves and the storm
    else { const a = mkRoute(d), opts = [a, mkRoute(d, a.ev)]; g.routePick = 0; yield cut('route', { opts, d }); plan = opts[g.routePick | 0];
      if (plan.perk.k === 'hull') g.hull = Math.min(100, g.hull + 20); if (plan.perk.k === 'scrap') g.scrap = Math.min(3, (g.scrap || 0) + 2); if (plan.perk.k === 'long') { g.scrap = 3; g.hull = Math.min(100, g.hull + 10); } }
    const nW = plan.waves.length;
    for (let w = 1; w <= nW; w++) {
      const kind = plan.waves[w - 1];
      g.setGoal(`第 ${d} 段 · 第 ${w}/${nW} 波：${WAVES[kind].zh}`); g.setBanner(`来袭：${WAVES[kind].zh}`);
      yield* WAVES[kind].run(g, d);
      yield clear(); yield wait(1.6);
    }
    { // something on the way that is not a fight with anybody: every leg, in a fixed order — the storm first
      const ek = plan.ev, E = EVENTS[ek];
      g.setGoal(`第 ${d} 段 · ${E.goal}`); g.setBanner(`前方：${E.zh}`); g.say(L, '', `前方：${E.zh}。`);
      yield wait(2); yield* E.run(g, Math.min(3, 1 + (d >> 2))); yield clear(); yield wait(1.6);
    }
    const b = d % 7 === 0 ? 'vesper' : bosses.shift(); if (!bosses.length) bosses = shuffle(Object.keys(BOSS_ZH).slice(0, 6));
    g.say(Z, '', `前面有个大的：${BOSS_ZH[b]}。${d > 1 ? '比上回那个壳厚。' : '照老办法打。'}`);
    yield wait(2);
    g.setGoal(`第 ${d} 段 · ${FREE_GOAL[b]}`);
    g.world.spawnBoss(b);
    if (b !== 'vesper') g.world.auto = { every: Math.max(3.5, 9 - d * 0.6) / Math.max(0.8, g.diff.rate || 1), speed: 10, shield: d >= 5 ? rsh : null };   // escorts: this is what the point-defence gun is for
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.world.auto = null; run.bosses++;
    yield wait(2.4); g.world.ents = g.world.ents.filter((e) => e.kind === 'boss'); g.world.lasers.length = 0;
    g.hull = Math.min(100, g.hull + 35); g.prop = 100;
    g.say(L, '', `第 ${d} 段打完。船体补到 ${Math.round(g.hull)}，推进剂加满。`);
    yield wait(2.2);
    yield* loot(g);
  }
};
const FREE_GOAL = { alice: '镜头打开时开火 · 快门前转开机头', betty: '数拍子：红 → 绿 → 蓝，同色才打得穿', cora: '调波形关掉无人机 → 母星露出来就打', doris: '看镜面颜色切相位 → 光穿过去后打镜面',
  elsie: '三个里只有一个是真的 · 看炮弹从哪来', faye: '她醒着：先清雷 · 她打盹：打', vesper: 'VESPER：六招轮一遍 · 看她头顶写的是哪一招' };

export const EVENT_ZH = Object.fromEntries(Object.keys(EVENTS).map((k) => [k, EVENTS[k].zh])), WAVE_ZH = Object.fromEntries(Object.keys(WAVES).map((k) => [k, WAVES[k].zh]));
export const LAST_STAGE = 9, FREE_STAGE = 10, RUN_STAGE = 11;

export class CampaignManager {
  constructor(g) { this.g = g; this.stage = 0; this.gen = null; this.cond = null; }

  // carry = advancing from the previous stage: the ship keeps whatever attitude, spin, offset and
  // thrust it had (if you are flying crooked, you take the next briefing crooked).
  startStage(n, carry = false) {
    const g = this.g;
    this.stage = n;
    if (g.board) { const dp = g.dateParts(); g.board.date = n >= 9 ? `${dp[0]}/${dp[1]}/2091` : dp.join('/'); g.board.shift = `第 ${(4111 + n).toLocaleString('en').replace(',', ' ')} 班`; }   // one watch a day
    if (n === RUN_STAGE) { g.gear.startRun(); g.run = { depth: 0, bosses: 0, spdK: 1, dmgK: 1 }; } else { if (g.run) g.gear.endRun(); g.run = null; }
    g.bossK = 1; g.gear.resetTimers();
    if (carry) g.resupply(); else g.resetShip();
    g.world.reset();
    if (!carry || g.scenery.stage !== n) g.scenery.reset(n);
    g.setTheme('warm');
    g.year = n >= 9 ? '2091' : '1991';          // the machine keeps two digits: every screen shows 91 (until chapter 8 fixes it)
    g.lowPower = n === 6;                       // chapter 6 is flown in the Earth's shadow: no sun on the wings, the capacitor refills slowly
    g.zarya.base = 'CALM'; g.zarya.force = null; g.zarya.mat = 1;
    g.dockCam = false; g.mode = 'play'; g.stageCard = null; g.goal = '';
    g.audio.setMood(n >= 9 ? 'peace' : 'war');
    if (n >= FREE_STAGE) g.audio.setMood('war');
    this.gen = STAGES[n](g); this.cond = null; this.fast = 0;
  }

  // N: abandon whatever is being flown right now — a wave, a stretch, a boss, a salvage, a docking — and run the
  // script forward to the next thing that happens: the next scene, or the next boss.
  skipStep() {
    const w = this.g.world, vb = w.ents.find((e) => e.vesper);
    if (vb && vb.hp > 9) { vb.hp = 9; w.vesperPhase(vb, 3); this.cond = null; return; }   // VESPER stops to ask her question: jump to it
    w.ents.length = 0; this.tidy(); w.auto = null; w.junk = null; w.supply = null; w.tune = null;
    if (w.box) w.box.done = true;
    if (w.cargo) w.cargo.done = true;
    if (w.vesper) { w.vesper.range = 0; w.vesper.docked = true; }
    this.cond = null; this.fast = 300;
  }
  // something that is a fight (or a job) of its own: skipping ahead stops when one appears
  setPiece() { const w = this.g.world; return w.ents.some((e) => e.kind === 'boss') || !!(w.vesper && !w.vesper.docked) || !!(w.cargo && !w.cargo.done) || !!(w.box && !w.box.done); }
  // what the skipped stretches threw into the sky goes away; a boss that has just arrived stays
  tidy() {
    const w = this.g.world, i = w.ents.findIndex((e) => e.kind === 'boss');
    w.ents = i < 0 ? [] : w.ents.slice(i); w.lasers.length = 0; w.lances.length = 0; if (i < 0) w.sched.length = 0;
    if (w.storm) w.storm.on = false;
    if (w.belt) w.belt.on = false; w.rads.length = 0;
  }

  update(dt) {
    const g = this.g;
    while (this.gen) {
      if (this.cond && this.fast > 0) {
        if (this.cond.scene || g.director.active || this.setPiece()) { this.fast = 0; this.tidy(); }
        else { this.fast--; this.cond = null; }
      }
      if (this.cond && !this.cond(g, dt)) return;
      const r = this.gen.next();
      if (r.done) { this.gen = null; this.cond = null; this.fast = 0; if (this.stage < LAST_STAGE) this.startStage(this.stage + 1, true); return; }
      this.cond = r.value; dt = 0;
    }
  }
}
