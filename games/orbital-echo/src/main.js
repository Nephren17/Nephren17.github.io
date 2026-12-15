// ORBITAL ECHO: 2191 — bootstrap, game state, input, main loop.
import { W, H, RECT, THEMES, F_MAIN, FONT } from './config.js';
import { RigidBody6DOF, quat, N_ORB } from './physics/RigidBody6DOF.js';
import { CRTPipeline } from './render/CRTShader.js';
import { CutsceneDirector } from './render/CutsceneDirector.js';
import { drawCockpit } from './render/Cockpit.js';
import { drawTitle, drawPointer } from './render/StoryScenes.js';
import { PostPunkSynth } from './audio/PostPunkSynth.js';
import { Voice } from './audio/Voice.js';
import { CampaignManager, LAST_STAGE, FREE_STAGE, RUN_STAGE } from './game/CampaignManager.js';
import { Loadout } from './game/Loadout.js';
import { World } from './game/World.js';
import { Scenery } from './game/Scenery.js';

const view = document.getElementById('view');
const overlay = document.getElementById('overlay');
overlay.classList.add('hidden');   // the title card is drawn on the canvas; the overlay is only used for the end screen
const scene = document.createElement('canvas'); scene.width = W; scene.height = H;
const ctx = scene.getContext('2d');
const params = new URLSearchParams(location.search);
const DEG = 180 / Math.PI, RM = RECT.main, CX = RM.x + RM.w / 2, CY = RM.y + RM.h / 2;

let crt = null, fallback = null;
try { crt = new CRTPipeline(view); }
catch (e) { console.warn('CRT shader disabled:', e.message); fallback = view.getContext('2d'); }

const HN = 240;
const g = {
  time: 0, mode: 'title', theme: 'warm', th: THEMES.warm, phase: 1,
  hull: 100, prop: 100, charge: 1, year: '1991', nixie: new Float32Array(16),
  keys: {}, mx: W / 2, my: H / 2, drag: null, rcs: [0, 0, 0], sas: false,
  shake: 0, flash: 0, tearT: 0, tearY: 0.5, alertT: 0, vesperT: 0, alarmT: 0, mmT: 0,
  zarya: { base: 'CALM', mat: 0, force: null }, vesper: { state: 'CALM' },
  log: [], banner: null, stageCard: null, stageTitle: '', dockCam: false, dead: null, trackName: '',
  crt: { gun: [1, 1, 1], sat: 1, tint: [1, 1, 1], power: [0, 0] },
  lv: { bass: 0, hit: 0 },
  hist: { n: HN, i: 0, wx: new Float32Array(HN), wy: new Float32Array(HN), wz: new Float32Array(HN), tau: new Float32Array(HN) },
  thr: 0.5, hitStop: 0, paused: false, sun: [0.5, 0.5, 0.7], wasDesat: false, wave: { f: 2, a: 100 }, agent: 'zarya', goal: '', goalT: 0, lastImp: null, stars: [], dust: [], sv: [0, 0], off: [0, 0, 0], strafe: [0, 0], corridor: 0, gear: 1, spd: 1, dist: 0, glitch: 0, glitchSeed: 0,
  body: new RigidBody6DOF(),
  audio: new PostPunkSynth(),
};
// g.voice = new Voice(g.audio);   // the home-made formant voice is switched off: it was not good enough. Tale.js speaks only when g.voice exists
g.CORRIDOR = 50;
// Difficulty only moves numbers — the story and the votes are the same on all three.
//   spd: closing speed of everything inbound   dmg: hull damage taken   charge: laser recharge time   hit: damage a boss takes per hit
//   rate: how often a boss throws a barrage, how many missiles a salvo holds, how often escorts turn up
g.DIFFS = [
  // spd: closing speed · dmg: damage taken · charge: laser recharge time · hit: damage dealt to bosses · rate: how much of everything
  // tune: seconds to match a waveform before the carrier bites back (0 = no limit) · warn: how long a ground beam warns
  { name: '剧情', note: '只想看故事：来袭慢、弹幕稀、调波形不限时', spd: 0.9, dmg: 0.75, charge: 0.85, hit: 1.25, rate: 0.75, tune: 0, warn: 1.15 },
  { name: '见习', note: '全套弹幕 · 调波形限 12 秒', spd: 1.08, dmg: 1.15, charge: 1, hit: 1, rate: 1.2, tune: 12, warn: 1 },
  { name: '普通', note: '更快更密 · 船体更薄 · 调波形限 8 秒', spd: 1.25, dmg: 1.55, charge: 1.12, hit: 0.85, rate: 1.65, tune: 8, warn: 0.85 },
  { name: '困难', note: '弹幕翻倍还多 · 挨不了几下 · 调波形限 5.5 秒 · 红圈给的时间更短', spd: 1.42, dmg: 2.1, charge: 1.25, hit: 0.7, rate: 2.2, tune: 5.5, warn: 0.7 },
];
g.setDiff = (i) => { g.diffI = Math.max(0, Math.min(3, i)); g.diff = g.DIFFS[g.diffI]; try { localStorage.setItem('orbital-echo-diff2', String(g.diffI)); } catch (e) { /* storage unavailable */ } };
{ let d0 = 1; try { const v = localStorage.getItem('orbital-echo-diff2'); if (v !== null && +v >= 0 && +v <= 3) d0 = +v; } catch (e) { /* default */ } g.diffI = d0; g.diff = g.DIFFS[d0]; }
g.gear = new Loadout(g);
g.world = new World(g);
g.scenery = new Scenery(g); g.scenery.reset(1);
g.director = new CutsceneDirector(g);
g.campaign = new CampaignManager(g);
// The sky as a camera above the air sees it: a few bright stars, a great many faint ones, colours by temperature,
// and the Milky Way as a band where the faint ones crowd together (with a few dim clouds of unresolved light).
{
  const MW_N = [0.45, 0.62, 0.64], nl = Math.hypot(...MW_N), n = MW_N.map((v) => v / nl);                  // pole of the galactic plane, tilted to the orbit
  const ax = [n[1], -n[0], 0].map((v) => v / Math.hypot(n[1], n[0])), ay = [n[1] * ax[2] - n[2] * ax[1], n[2] * ax[0] - n[0] * ax[2], n[0] * ax[1] - n[1] * ax[0]];
  const band = (spread) => { const a = Math.random() * 6.283, h = (Math.random() + Math.random() + Math.random() - 1.5) * spread, k = Math.sqrt(Math.max(0, 1 - h * h)); return [0, 1, 2].map((i) => (ax[i] * Math.cos(a) + ay[i] * Math.sin(a)) * k + n[i] * h); };
  const COL = ['#aac4ff', '#cfdcff', '#fff6ea', '#fff6ea', '#ffe9c4', '#ffd29a', '#ffb27a'];
  for (let i = 0; i < 1500; i++) {
    let d;
    if (i < 520) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - u * u); d = [s * Math.cos(a), u, s * Math.sin(a)]; } else d = band(0.2);
    const b = Math.pow(Math.random(), i < 520 ? 5 : 9);                                                    // brightness: nearly all of them faint
    g.stars.push({ d, m: 0.16 + 0.84 * b, sz: 0.9 + b * 2.4, col: COL[Math.random() * COL.length | 0], big: b > 0.55 });
  }
  for (let i = 0; i < 70; i++) g.stars.push({ d: band(0.1), m: 0.05 + Math.random() * 0.05, sz: 26 + Math.random() * 46, col: i % 5 ? '#d8cdbd' : '#b9a6c9', cloud: true });
}
// drifting micro-debris the ship flies through: the main speed / attitude cue
for (let i = 0; i < 110; i++) g.dust.push({ x: (Math.random() * 2 - 1) * 46, y: (Math.random() * 2 - 1) * 30, z: Math.random() * 120 });

// ---------- game API (used by world / campaign / cutscenes) ----------
g.say = (who, en, zh) => { g.log.push({ who, en, zh, t: g.time }); if (who === 'МИРА') g.agent = 'mira'; else if (who === 'ЗАРЯ') g.agent = 'zarya'; if (g.log.length > 12) g.log.shift(); g.audio.tick(); if (who === 'VESPER') g.vesperT = 5; };
g.setBanner = (text) => { g.banner = { text, t: 4 }; };
g.setGoal = (text) => { g.goal = text; g.goalT = g.time; };
g.setStage = (ru, en) => { g.stageCard = { ru, en, t: 0 }; g.stageTitle = ru; g.audio.relay(true); g.tear(0.25); };
// The picture keeps one palette for the whole game: `theme` is only a story flag (before / after
// the truth), it no longer recolours or desaturates the tubes.
g.setTheme = (name) => { g.theme = name; g.th = THEMES.warm; g.crt.gun = [1, 1, 1]; g.crt.sat = 1; g.crt.tint = [1, 1, 1]; };
g.tear = (dur = 0.15) => { g.tearT = Math.max(g.tearT, dur); g.tearY = 0.15 + Math.random() * 0.7; };
g.proj = (p) => {
  const b = quat.rotInv(g.body.q, p);
  if (b[2] < 0.6) return { vis: false, x: 0, y: 0, z: b[2] };
  return { vis: true, x: CX + F_MAIN * b[0] / b[2], y: CY - F_MAIN * b[1] / b[2], z: b[2] };
};
// A burst at world position p (game units, 1 unit = 10 m) whose products carry momentum P (N·s).
g.blastNear = (p, P) => {
  const r = g.body.blastImpulse([p[0] * 10, p[1] * 10, p[2] * 10], P), kick = r.kick;
  g.lastImp = { ...r, t: g.time, src: '爆炸' };
  g.shake = Math.min(1, g.shake + kick * 0.9 + 0.06);
  g.flash = Math.min(1, g.flash + kick * 0.7);
  if (kick > 0.08) g.tear(0.15);
  g.audio.explosion(Math.min(1, 0.3 + kick));
};
g.hullHit = (dmg, p, strength) => { const b = quat.rotInv(g.body.q, p), ak = g.gear.armorFor(b); g.gear.onHit(b); g.hull -= dmg * g.diff.dmg * ak * (g.run ? g.run.dmgK : 1); g.hullT = g.time; g.alertT = 1.6; g.blastNear(p, strength); g.audio.alarm(); };
g.mismatch = (shield) => { if (g.mmT > 0) return; g.mmT = 0.6; g.audio.tick(); g.setBanner((g.phaseHints || [0, 0, 0])[shield] < 2 ? `相位不对 —— 先按 ${shield + 1}` : '相位不对'); };
g.die = (why) => {
  if (g.mode !== 'play') return;
  g.mode = 'dead'; g.audio.explosion(1); g.audio.rcs(0); g.tear(0.6); g.shake = 1; g.flash = 1; g.zarya.force = 'STATIC_GLITCH';
  if (g.run) { const r = g.run; let best = 0; try { best = Number(localStorage.getItem('orbital-echo-run')) || 0; } catch (e) { /* none */ } r.best = Math.max(best, r.depth); try { localStorage.setItem('orbital-echo-run', String(r.best)); } catch (e) { /* storage unavailable */ } r.over = true; }
  g.dead = {
    breakup: { ru: 'СТРУКТУРНОЕ РАЗРУШЕНИЕ', en: 'STRUCTURAL BREAK-UP — ANGULAR RATE EXCEEDED 200°/s', zh: '船体解体 —— 自旋超过了 200°/s' },
    reentry: { ru: 'ВХОД В АТМОСФЕРУ', en: 'ORBIT DECAYED — BURN-UP ON RE-ENTRY', zh: '轨道衰减 —— 再入大气层烧毁' },
    hull: { ru: 'КОРПУС РАЗРУШЕН', en: 'HULL INTEGRITY LOST', zh: '船体被击毁' },
    alone: { ru: 'VESPER УНИЧТОЖЕНА', en: 'THE RECEIPT WAS NEVER SIGNED.', zh: '你击毁了 VESPER。她等了一百年的那张回执，再也没有人签收了。' },
  }[why];
};
// The story is over (chapter 9's vote: 0 / 2 keep the watch, 1 stand down). Either way the free watch
// is unlocked from now on; keeping the watch goes straight into it.
try { g.cleared = localStorage.getItem('orbital-echo-clear') === '1'; } catch (e) { g.cleared = false; }
g.finish = (pick) => {
  g.cleared = true; try { localStorage.setItem('orbital-echo-clear', '1'); } catch (e) { /* storage unavailable */ }
  const free = pick !== 1;
  g.director.play('credits', { free }, () => {
    if (free) return g.campaign.startStage(FREE_STAGE);
    g.mode = 'end';
    overlay.innerHTML = '<h1>ВАХТА ОКОНЧЕНА</h1><h2>下班 · 航向：向外</h2><div class="keys">想值班的时候，标题画面有「自由值班」。<br><b>R</b> — 回到标题</div>';
    overlay.style.color = '#ffc878'; overlay.classList.remove('hidden');
  });
};
g.resetShip = () => { g.body.reset(); g.thr = 0.5; g.spd = 1; g.sv = [0, 0]; g.off = [0, 0, 0]; g.strafe = [0, 0]; g.hull = 100; g.prop = 100; g.charge = 1; g.shake = 0; g.flash = 0; g.dead = null; g.drag = null; g.alertT = 0; g.vesperT = 0; };
g.resupply = () => { g.hull = 100; g.prop = 100; g.charge = 1; g.dead = null; g.drag = null; };
g.rollErr = () => { const v = g.world.vesper; let e = g.body.rollAngle() - (v ? v.roll : 0); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; return e; };
g.beamParams = () => {
  const d = g.drag;
  return { y0: d.y0, amp: Math.min(280, Math.abs(g.my - d.y0)), freq: Math.max(0.5, Math.min(9, Math.abs(g.mx - d.x0) / 130)), phase: g.time * 7 };
};
g.zState = () => g.zarya.force || (g.alertT > 0 ? 'ALERT' : g.zarya.base);

// ---------- simulation ----------
// Throttle, flight-sim style: hold SHIFT to open it, CTRL to close it; it stays where you leave it.
// 50% holds the orbit, below that we sink, above it we climb and burn propellant, and the last
// notch past 100% is the afterburner.
const THR_MAX = 1.1;
const thrSpd = (t) => (t <= 1 ? 0.5 + t : 1.5 + (t - 1) * 7);        // 0% -> 0.5   50% -> 1.0   100% -> 1.5   110% -> 2.2
const FLY = 22;                                           // lateral speed per unit of nose-off-axis (u/s)
const STRAFE_V = 12, CORRIDOR = g.CORRIDOR;                     // translation speed (u/s) and patrol-corridor radius
const CMD_RATE = [0.34, 0.34, 0.5];                     // commanded body rates at full stick, rad/s
const TQ_STICK = [2600, 3200, 1900], TQ_AUTO = [800, 1000, 600];   // N·m: pilot authority vs. idle stabiliser
function nudgeThr(d) { if (canAct()) g.thr = Math.max(0, Math.min(THR_MAX, Math.round((g.thr + d) * 20) / 20)); }

function sim(dt) {
  const k = g.keys, b = g.body;
  let tx = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0), ty = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0), tz = (k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0);
  if (g.prop <= 0) tx = ty = tz = 0;
  // SPACE turns W/A/S/D into translation thrusters: the ship really moves sideways / up / down.
  let sx = 0, sy = 0;
  if (k.Space) { sx = ty; sy = tx; tx = ty = 0; }
  const sv = g.sv, ain = sx || sy;
  const SV = STRAFE_V * g.gear.st.strafeK * (g.gear.slow ? 0.45 : 1);
  const push = g.gear.st.push;                                             // side thrusters: faster one way than the other
  sv[0] += (sx * SV * (sx > 0 ? push.r : push.l) - sv[0]) * Math.min(1, dt * (sx ? 3.2 : 2.2));
  sv[1] += (sy * SV * (sy > 0 ? push.u : push.d) - sv[1]) * Math.min(1, dt * (sy ? 3.2 : 2.2));
  const vel = quat.rot(b.q, [sv[0], sv[1], 0]);
  // The ship flies where its nose points: turn off the track axis and it really drifts that way.
  const fw = b.forward(), fl = Math.hypot(fw[0], fw[1]), dead = 0.03;
  if (fl > dead) { const kf = (fl - dead) / fl * FLY * g.spd; vel[0] += fw[0] * kf; vel[1] += fw[1] * kf; }
  if (!ain) for (let i = 0; i < 3; i++) vel[i] -= g.off[i] * 0.09;          // station-keeping eases us back toward the track
  // Physical drift: impulses from blasts and launches (b.vel, m/s) plus orbital relative motion.
  // Clohessy–Wiltshire equations about the reference orbit (x cross-track, y radial, z along-track):
  //   ẍ = −n²x      ÿ = 3n²y + 2nż      z̈ = −2nẏ
  const bv = b.vel, n = N_ORB;
  bv[0] += -n * n * g.off[0] * 10 * dt;
  bv[1] += (3 * n * n * g.off[1] * 10 + 2 * n * (vel[2] * 10 + bv[2])) * dt;
  bv[2] += -2 * n * (vel[1] * 10 + bv[1]) * dt;
  for (let i = 0; i < 3; i++) vel[i] += bv[i] / 10;
  const od = Math.hypot(g.off[0], g.off[1], g.off[2]);
  if (od > CORRIDOR) { const out = (vel[0] * g.off[0] + vel[1] * g.off[1] + vel[2] * g.off[2]) / od; if (out > 0) for (let i = 0; i < 3; i++) vel[i] -= g.off[i] / od * out; }
  g.corridor = od / CORRIDOR;
  const step = [vel[0] * dt, vel[1] * dt, vel[2] * dt];
  for (let i = 0; i < 3; i++) g.off[i] += step[i];
  g.world.shift(step); g.scenery.shift(step);
  for (const d of g.dust) {
    d.x -= step[0]; d.y -= step[1]; d.z -= step[2];
    if (d.x > 46) d.x -= 92; else if (d.x < -46) d.x += 92;
    if (d.y > 30) d.y -= 60; else if (d.y < -30) d.y += 60;
  }
  g.strafe = [sx, sy];
  g.sas = false;   // (the old auto-recentre is gone: SHIFT and CTRL are the throttle now)
  // Fly-by-wire: the stick commands a body rate; with the stick centred the stabiliser nulls the spin.
  const tgt = [tx * CMD_RATE[0], ty * CMD_RATE[1], tz * CMD_RATE[2]];
  if (g.sas) {                                          // SHIFT: swing the nose back onto the threat axis
    const ab = quat.rotInv(b.q, [0, 0, 1]), s = Math.hypot(ab[0], ab[1]);
    const sp = Math.min(0.7, Math.atan2(s, ab[2]) * 2.2);
    if (s > 1e-4) { if (!tx) tgt[0] = -ab[1] / s * sp; if (!ty) tgt[1] = ab[0] / s * sp; }
    else if (ab[2] < 0 && !ty) tgt[1] = 0.7;
    if (!tz) tgt[2] = Math.max(-0.6, Math.min(0.6, -g.rollErr() * 2));   // level out — or match Vesper's roll when she is there
  }
  const auth = [tx || g.sas ? TQ_STICK[0] : TQ_AUTO[0], ty || g.sas ? TQ_STICK[1] : TQ_AUTO[1], tz || g.sas ? TQ_STICK[2] : TQ_AUTO[2]];
  b.step(dt, [0, 0, 0], { target: tgt, gain: 2.4, max: auth });
  // Turning is done by the momentum wheels and costs nothing. Jets (and propellant) are only for
  // translation, for unloading the wheels, and for when the wheels are saturated.
  const jet = b.desat || b.jetOn;
  if (b.desat && !g.wasDesat) g.setBanner('动量轮卸载');
  g.wasDesat = b.desat;
  const use = (Math.abs(sx) + Math.abs(sy)) * 3 + (jet ? 1.2 : 0);
  g.rcs = [sy, sx, jet ? 1 : 0];
  g.audio.rcs(Math.min(1, use));
  // throttle: forward speed along the patrol track
  const up = !!(k.ShiftLeft || k.ShiftRight), dn = !!(k.ControlLeft || k.ControlRight);
  if (up !== dn) g.thr = Math.max(0, Math.min(THR_MAX, g.thr + (up ? 0.45 : -0.45) * dt));
  else if (Math.abs(g.thr - 0.5) < 0.025) g.thr = 0.5;             // a soft detent at cruise
  if (g.prop <= 0 && g.thr > 0.5) g.thr = 0.5;
  g.spd += (thrSpd(g.thr) * (g.gear.slow ? 0.3 : 1) - g.spd) * Math.min(1, dt * (g.gear.slow ? 2.5 : 0.9));
  g.prop = Math.max(0, g.prop - (use * 0.5 + Math.max(0, g.spd - 1) * 0.62) * g.gear.st.propK * dt);
  b.updateOrbit(dt, b.pointingErrorDeg([0, 0, 1]) < 55 && b.rateDeg < 70, (g.spd - 1) * (g.spd < 1 ? 2.6 : 3));
  { const was = g.charge < 1; g.charge = Math.min(1, g.charge + dt / (1.3 * g.diff.charge * g.gear.st.chargeK * g.gear.st.pwK * (g.lowPower ? 1.3 : 1) * (g.world.storm ? 0.4 : 1)));   // the laser capacitor takes about 1.3 s to refill
    if (was && g.charge >= 1) { g.readyT = g.time; g.audio.ready(); } }
  g.gear.update(dt);
  g.world.update(dt);
  // history for the oscilloscope
  const hs = g.hist; hs.wx[hs.i] = b.w[0] * DEG; hs.wy[hs.i] = b.w[1] * DEG; hs.wz[hs.i] = b.w[2] * DEG; hs.tau[hs.i] = b.extSpike; hs.i = (hs.i + 1) % hs.n;
  const danger = b.rateDeg > 110 || b.alt < 320;
  if (danger && (g.alarmT -= dt) <= 0) { g.alarmT = 0.7; g.audio.alarm(); }
  if (b.rateDeg > 200) g.die('breakup');
  else if (b.alt < 120) g.die('reentry');
  else if (g.hull <= 0) g.die('hull');
}

// ---------- start / input ----------
function start(free) {
  if (g.mode !== 'title') return;
  overlay.classList.add('hidden');
  g.audio.start();
  const st = free === true ? FREE_STAGE : free === 'run' ? RUN_STAGE : Number(params.get('stage'));
  if (st >= 1 && st <= RUN_STAGE) { g.crt.power = [1, 1]; g.nixie.fill(1); g.zarya.mat = 1; g.audio.hum(1); g.campaign.startStage(st); }
  else { g.mode = 'boot'; g.director.play('boot', {}, () => g.campaign.startStage(1)); }
}
// The machine keeps a two-digit year. One watch a day: stage 1 is 09/19, the next one 09/20, …
g.dateParts = () => { const d = new Date(1991, 8, 19 + Math.max(0, (g.campaign ? g.campaign.stage : 1) - 1)); return [String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0'), g.year.slice(-2)]; };
if (new URLSearchParams(location.search).has('dbg')) window.__g  = g;   // ?dbg: expose the state for testing
// N skips whatever is in front of you, with nothing held back: the title, the power-on, a scene (a second press
// on a vote casts the first option for you), the equipment pick (you get the highlighted one), the refit bay,
// a wave, a stretch of flying, a boss, a salvage, the docking, the credits; after a death it carries on from
// the next step. It never leaves the chapter by itself — B (or SHIFT+N) is the one that jumps to the next chapter.
function debugNext(stepOnly) {
  if (g.mode === 'end') return;
  if (g.mode === 'title') return start();
  if (stepOnly) {
    if (g.director.active) { const sc = g.director.sc; g.director.skip(true, !!(sc.hasVote && sc.hasVote())); return; }
    if (g.mode === 'dead') { if (g.run) return restart(); g.zarya.force = null; g.resetShip(); g.mode = 'play'; }
    return g.campaign.skipStep();
  }
  if (g.campaign.stage >= FREE_STAGE) return debugNext(true);                                                 // the free watch and the expedition have no next chapter
  if (g.director.active) { const boot = g.mode === 'boot' || g.director.name === 'credits'; g.director.skip(true, true); if (boot) return; }
  if (g.mode === 'dead') { g.zarya.force = null; g.dead = null; g.mode = 'play'; }
  const st = g.campaign.stage;
  if (st < LAST_STAGE) { g.campaign.startStage(st + 1); g.setBanner('调试：跳到第 ' + (st + 1) + ' 章'); }
  else { g.campaign.gen = null; g.world.reset(); g.finish(g.votes && g.votes.watch9); }
}
function restart() {
  if (g.mode === 'dead') { g.zarya.force = null; g.campaign.startStage(g.campaign.stage); }
  else if (g.mode === 'end') location.reload();
}
function toScene(e) { const r = view.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; }
const inMain = () => g.mx > RM.x && g.mx < RM.x + RM.w && g.my > RM.y && g.my < RM.y + RM.h;
const canAct = () => g.mode === 'play' && !g.director.active;

addEventListener('keydown', (e) => {
  if (g.mode === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { g.setDiff(g.diffI - 1); g.audio.tick(); return; }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { g.setDiff(g.diffI + 1); g.audio.tick(); return; }
    if (e.code === 'KeyF' && g.cleared) return start(true);
    if (e.code === 'KeyG') return start('run');
    if (e.code === 'Enter' || e.code === 'Space') return start();
  }
  if (e.code === 'KeyP' && !e.repeat && g.mode !== 'title' && g.mode !== 'end') {   // P: pause / resume (the menu holds the sound settings)
    g.paused = !g.paused; g.keys = {}; g.audio.rcs(0); if (!g.paused) saveSound();
    return;
  }
  if (g.paused) { menuKey(e.code); e.preventDefault(); return; }
  // a scene that takes keys itself (typing the year on the receipt, the free-watch menu) gets them first
  if (g.director.active && g.director.sc.key && !e.repeat && g.director.sc.key(e.code)) { e.preventDefault(); return; }
  g.keys[e.code] = true;
  if (e.code === 'Digit1') g.phase = 0; else if (e.code === 'Digit2') g.phase = 1; else if (e.code === 'Digit3') g.phase = 2;
  if (e.code.startsWith('Digit') && canAct()) g.audio.relay(false);
  const vn = g.director.active && g.director.sc.vn;
  if (e.code === 'Enter' || (vn && e.code === 'Space')) { if (e.repeat) return; if (vn) g.director.advance(); else g.director.skip(); }
  if (e.code === 'Escape') g.director.skip();
  if (e.code === 'KeyN' && !e.repeat) debugNext(!e.shiftKey);   // N: skip whatever is on screen     SHIFT+N: next chapter
  if (e.code === 'KeyB' && !e.repeat) debugNext(false);         // B: next chapter
  if (e.code === 'KeyR') restart();
  if ((e.code === 'KeyF' || e.code === 'KeyG') && !e.repeat && canAct()) g.gear.use(e.code === 'KeyF' ? 0 : 1);
  if (e.code === 'KeyV' && !e.repeat && canAct()) g.gear.fireUlt();
  if (e.ctrlKey || e.code.startsWith('Control')) e.preventDefault();          // CTRL is a game key here: no browser shortcuts (where the browser lets us)
  if (e.code === 'KeyX' || e.code === 'ArrowUp') nudgeThr(0.1);                 // also: X / up-arrow and Z / down-arrow step the throttle by 10%
  if (e.code === 'KeyZ' || e.code === 'ArrowDown') nudgeThr(-0.1);
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
});
let wheelT = 0;
addEventListener('wheel', (e) => { if (g.director.active && g.director.sc.vn) { if (g.director.sc.wheel && !g.paused) g.director.sc.wheel(e.deltaY); return; } if (performance.now() - wheelT < 180) return; wheelT = performance.now(); nudgeThr(e.deltaY < 0 ? 0.1 : -0.1); }, { passive: true });
// CTRL+W closes a browser tab and a page cannot stop that; at least ask before the game is thrown away.
addEventListener('beforeunload', (e) => { if (g.mode === 'play' || g.mode === 'boot' || g.mode === 'dead') { e.preventDefault(); e.returnValue = ''; } });
addEventListener('keyup', (e) => { g.keys[e.code] = false; });
addEventListener('blur', () => { g.keys = {}; });
addEventListener('mousemove', (e) => { [g.mx, g.my] = toScene(e); g.mseen = g.time; if (g.director.active && g.director.sc.move) g.director.sc.move(); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => {
  [g.mx, g.my] = toScene(e); g.mseen = g.clickT = g.time;
  if (g.paused) { menuClick(); return; }
  if (g.mode === 'title') {
    // the title is one bent tube: bend the mouse the same way before testing the difficulty boxes
    const px = g.mx / W * 2 - 1, py = g.my / H * 2 - 1, f = (1 + 0.07 * (px * px + py * py)) / 1.07, x = (px * f * 0.5 + 0.5) * W, y = (py * f * 0.5 + 0.5) * H;
    for (const r of g.titleRects || []) if (x >= r.x - 6 && x <= r.x + r.w + 6 && y >= r.y - 6 && y <= r.y + r.h + 6) { g.setDiff(r.i); return; }
    { const r = g.cleared && g.freeRect; if (r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return start(true); }
    { const r = g.runRect; if (r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return start('run'); }
    return start();
  }
  if (g.director.active && g.director.sc.mouse) { g.director.sc.mouse(e.button, true); return; }
  if (g.director.active && g.director.sc.vn) { if (e.button === 0) { if (g.director.sc.press) g.director.sc.press(); else g.director.advance(true); } return; }
  if (!canAct() || !inMain()) return;
  if (e.button === 0) g.world.fire(g.mx, g.my);
  else if (e.button === 2) g.drag = { x0: g.mx, y0: g.my };
});
addEventListener('mouseup', (e) => {
  if (g.director.active && g.director.sc.mouse && !g.paused) { g.director.sc.mouse(e.button, false); return; }
  if (e.button === 0 && g.director.active && g.director.sc.release && !g.paused) g.director.sc.release();
  if (e.button !== 2 || !g.drag) return;
  g.drag = null;
});
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (!f) return;
  try { g.trackName = await g.audio.loadFile(f); g.setBanner('♪ ' + g.trackName); saveSound(); }
  catch (err) { console.warn(err); g.setBanner('AUDIO DECODE FAILED · не удалось прочитать файл'); }
});

function resize() {
  const cw = Math.min(innerWidth, innerHeight * 16 / 9), ch = cw * 9 / 16;
  view.style.width = cw + 'px'; view.style.height = ch + 'px';
  const dpr = Math.min(devicePixelRatio || 1, 2);
  view.width = Math.max(320, Math.min(2560, Math.round(cw * dpr))); view.height = Math.round(view.width * 9 / 16);
}
addEventListener('resize', resize); resize();

const rgbCache = {};
const hexRgb = (h) => rgbCache[h] || (rgbCache[h] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));

// ---------- pause menu: sound settings ----------
// Rows: three volumes and the music choice. ↑/↓ pick a row, ←/→ change it, Enter on the last row
// opens a file dialog for your own track. The music keeps playing while paused so you can hear it.
const TRACKS = [['auto', '跟随剧情'], ['war', '战斗'], ['boss', '追击'], ['talk', '值班室'], ['tense', '表决'], ['drift', '漂流'], ['truth', '真相'], ['peace', '安眠'], ['off', '关闭音乐'], ['file', '自己的文件']];
const MENU = [['diff', '难度'], ['master', '总音量'], ['music', '音乐音量'], ['sfx', '音效音量'], ['track', '音乐'], ['load', '载入自己的音乐文件…']];
const menu = { row: 0, rects: [] };
const picker = document.createElement('input');
picker.type = 'file'; picker.accept = 'audio/*,.mp3,.ogg,.wav,.m4a,.flac';
picker.onchange = async () => {
  const f = picker.files && picker.files[0]; if (!f) return;
  try { g.trackName = await g.audio.loadFile(f); saveSound(); } catch (err) { console.warn(err); g.trackName = ''; g.audio.setPick('auto'); }
};
function saveSound() { try { localStorage.setItem('orbital-echo-sound', JSON.stringify({ vol: g.audio.vol, pick: g.audio.pick === 'file' ? 'auto' : g.audio.pick })); } catch (e) { /* storage unavailable */ } }
try {
  const sv = JSON.parse(localStorage.getItem('orbital-echo-sound') || 'null');
  if (sv) { for (const k of ['master', 'music', 'sfx']) if (typeof sv.vol?.[k] === 'number') g.audio.setVol(k, sv.vol[k]); if (TRACKS.some((t) => t[0] === sv.pick)) g.audio.pick = sv.pick; }
} catch (e) { /* no saved settings */ }
function menuAdjust(row, d) {
  const key = MENU[row][0];
  if (key === 'track') {
    let i = TRACKS.findIndex((t) => t[0] === g.audio.pick);
    do { i = (i + d + TRACKS.length) % TRACKS.length; } while (TRACKS[i][0] === 'file' && !g.audio.custom);   // "own file" only once one is loaded
    g.audio.setPick(TRACKS[i][0]); if (TRACKS[i][0] !== 'file') g.trackName = '';
  } else if (key === 'diff') g.setDiff((g.diffI + d + 4) % 4);
  else if (key === 'load') { if (picker.click) picker.click(); }
  else g.audio.setVol(key, Math.round((g.audio.vol[key] + d * 0.05) * 20) / 20);
  g.audio.tick();
}
function menuKey(code) {
  if (code === 'ArrowUp' || code === 'KeyW') menu.row = (menu.row + MENU.length - 1) % MENU.length;
  else if (code === 'ArrowDown' || code === 'KeyS') menu.row = (menu.row + 1) % MENU.length;
  else if (code === 'ArrowLeft' || code === 'KeyA') menuAdjust(menu.row, -1);
  else if (code === 'ArrowRight' || code === 'KeyD') menuAdjust(menu.row, 1);
  else if (code === 'Enter' || code === 'Space') menuAdjust(menu.row, MENU[menu.row][0] === 'load' ? 1 : 1);
}
function menuClick() {
  // the menu sits on one bent tube: bend the mouse the same way before testing the rows
  const qx = g.mx / W * 2 - 1, qy = g.my / H * 2 - 1, bf = (1 + 0.07 * (qx * qx + qy * qy)) / 1.07, mx = (qx * bf * 0.5 + 0.5) * W, my = (qy * bf * 0.5 + 0.5) * H;
  for (const r of menu.rects) if (mx >= r.x && mx <= r.x + r.w && my >= r.y && my <= r.y + r.h) { menu.row = r.row; if (r.d) menuAdjust(r.row, r.d); return; }
}
function drawPause(c) {
  const pw = 1100, ph = 720, px = (W - pw) / 2, py = (H - ph) / 2, CRM = '#e9dcc0', K = '#0b0706', RDC = '#d8321c';
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.textBaseline = 'alphabetic';
  c.fillStyle = 'rgba(6,3,2,0.93)'; c.fillRect(0, 0, W, H);
  c.fillStyle = K; c.fillRect(px, py, pw, ph); c.strokeStyle = CRM; c.lineWidth = 3; c.strokeRect(px, py, pw, ph);
  c.fillStyle = CRM; c.fillRect(px, py, pw, 110);
  c.fillStyle = K; c.textAlign = 'left'; c.font = '92px ' + FONT.imp; c.fillText('ПАУЗА', px + 34, py + 88);
  c.font = '700 52px ' + FONT.gost; c.fillText('暂停', px + 330, py + 82);
  c.textAlign = 'right'; c.font = '600 24px ' + FONT.gost; c.fillText('按 P 继续', px + pw - 34, py + 70);
  menu.rects = [];
  MENU.forEach(([key, label], i) => {
    const y = py + 150 + i * 78, on = i === menu.row;
    if (on) { c.fillStyle = 'rgba(233,220,192,0.12)'; c.fillRect(px + 20, y - 10, pw - 40, 66); c.fillStyle = RDC; c.fillRect(px + 20, y - 10, 8, 66); }
    c.fillStyle = on ? '#ffffff' : CRM; c.textAlign = 'left'; c.font = '600 30px ' + FONT.gost; c.fillText(label, px + 50, y + 34);
    const bx = px + 330, bw = 470;
    if (key === 'diff') {
      c.textAlign = 'center'; c.font = '700 30px ' + FONT.gost; c.fillText(g.diff.name, bx + bw / 2, y + 34);
    } else if (key === 'track') {
      const cur = TRACKS.find((t) => t[0] === g.audio.pick) || TRACKS[0];
      c.textAlign = 'center'; c.font = '700 30px ' + FONT.gost; c.fillText(cur[0] === 'file' ? '♪ ' + (g.trackName || '自己的文件').slice(0, 22) : cur[1], bx + bw / 2, y + 34);
    } else if (key === 'load') {
      c.font = '500 22px ' + FONT.gost; c.fillStyle = 'rgba(233,220,192,0.6)'; c.textAlign = 'right'; c.fillText('回车或点击选择，也可以把文件拖进窗口', px + pw - 50, y + 32);
      menu.rects.push({ row: i, d: 1, x: px + 20, y: y - 10, w: pw - 40, h: 66 });
      return;
    } else {
      const v = g.audio.vol[key];
      for (let k = 0; k < 20; k++) { c.fillStyle = k < Math.round(v * 20) ? (on ? '#ffffff' : CRM) : 'rgba(233,220,192,0.16)'; c.fillRect(bx + k * (bw / 20), y + 8, bw / 20 - 4, 34); }
      c.textAlign = 'right'; c.font = '28px ' + FONT.mono; c.fillStyle = on ? '#ffffff' : CRM; c.fillText(Math.round(v * 100) + '%', px + pw - 60, y + 36);
    }
    // ◀ ▶ buttons (also the click targets)
    for (const [d, x] of [[-1, bx - 52], [1, bx + bw + 14]]) {
      c.fillStyle = on ? '#ffffff' : 'rgba(233,220,192,0.55)'; c.beginPath();
      c.moveTo(x + (d < 0 ? 26 : 6), y + 8); c.lineTo(x + (d < 0 ? 26 : 6), y + 42); c.lineTo(x + (d < 0 ? 4 : 28), y + 25); c.closePath(); c.fill();
      menu.rects.push({ row: i, d, x: x - 8, y: y - 10, w: 48, h: 66 });
    }
    menu.rects.push({ row: i, d: 0, x: px + 20, y: y - 10, w: 290, h: 66 });
  });
  c.fillStyle = 'rgba(233,220,192,0.25)'; c.fillRect(px + 20, py + ph - 108, pw - 40, 2);
  c.textAlign = 'center'; c.font = '500 24px ' + FONT.gost; c.fillStyle = CRM;
  c.fillText('难度「' + g.diff.name + '」：' + g.diff.note, W / 2, py + ph - 70);
  c.font = '500 22px ' + FONT.gost; c.fillStyle = 'rgba(233,220,192,0.55)';
  c.fillText('↑ ↓ 选择      ← → 调整      也可以用鼠标点两侧的箭头', W / 2, py + ph - 26);
  c.restore();
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const rdt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)), dt = g.paused ? 0 : rdt; last = now;   // paused: time simply stops
  g.time += dt;
  g.audio.applyVol();
  { // tell the music what is on screen: bus talk is quiet, a vote has a heartbeat, salvage drifts, a boss pushes
    const d = g.director, sc = d.active && d.sc, w = g.world;
    g.audio.scene = g.mode !== 'play' ? null : sc ? (d.name === 'bus' || d.name === 'vn' || d.name === 'handoff' ? (sc.voting && sc.voting() ? 'tense' : 'talk') : null)
      : w.box ? 'drift' : w.ents.some((e) => e.kind === 'boss') ? 'boss' : null;
  }
  g.lv = g.audio.update(dt);
  { const sy2 = 0.5 + 0.22 * Math.sin(g.time * N_ORB), sl = Math.hypot(0.5, sy2, 0.62); g.sun = [0.5 / sl, sy2 / sl, 0.62 / sl]; }   // sun direction in the local orbital frame
  // bass hit -> a burst of dropout lines / dead blocks / snow (the picture itself stays sharp)
  if (g.lv.newHit && g.mode !== 'title' && !g.paused && !(g.director.active && g.director.sc.vn)) { g.glitch = 0.55 + Math.random() * 0.45; g.glitchSeed = Math.random() * 100; }
  g.glitch *= Math.exp(-dt * 11);
  g.director.update(dt);
  // fly through the debris field
  const flow = (g.mode === 'play' || g.mode === 'dead' ? g.spd : 0.25) * 44 * dt;
  g.dist += flow / 44;
  g.scenery.update(dt, flow);
  for (const d of g.dust) { d.z -= flow; if (d.z < 0) { d.z += 120; d.x = (Math.random() * 2 - 1) * 46; d.y = (Math.random() * 2 - 1) * 30; } }
  if (g.mode === 'play') {
    if (!g.director.active) sim(dt);
    g.campaign.update(g.director.active ? 0 : dt);
  }
  g.shake *= Math.exp(-dt * 4); g.flash *= Math.exp(-dt * 6);
  g.tearT -= dt; g.alertT -= dt; g.vesperT -= dt; g.mmT -= dt;
  if (g.banner) g.banner.t -= dt;
  if (g.stageCard) g.stageCard.t += dt;

  drawCockpit(ctx, g);
  g.director.draw(ctx);
  if (g.mode === 'title') drawTitle(ctx, g.time, g);
  // Story scenes and the title are one big tube: the pointer is drawn on the tube itself, so it bends
  // with the glass and sits exactly on what it clicks. Paused: the plain system cursor for the menu.
  if ((g.mode === 'title' || g.director.isFull()) && !g.paused) drawPointer(ctx, g);
  if (g.paused) drawPause(ctx);
  { const cur = g.paused ? 'default' : 'none'; if (view.style.cursor !== cur) view.style.cursor = cur; }

  if (crt) {
    const still = g.paused, hit = still ? 0 : g.lv.hit, sh = still ? 0 : g.shake, tr = g.tearT > 0 && !still ? 1 : 0;   // paused: a clean, steady picture for the menu
    crt.render(scene, {
      time: g.time, conv: 0, bleed: 0, tear: tr, tearY: g.tearY, jitter: 0,
      flicker: (Math.random() - 0.5) * 0.01 + hit * 0.02, decay: g.paused ? 0 : Math.pow(0.3, rdt * 60), noise: 0.009 + sh * 0.025,
      gcol: hexRgb(g.th.fg), full: g.paused || g.mode === 'title' || g.director.isFull(),   // paused: the menu is one picture on one tube, not cut up by the cockpit's separate screens
      glitch: still ? 0 : (g.director.active ? 0.35 : 0.5) * Math.max(g.glitch > 0.12 ? g.glitch : 0, sh > 0.25 ? sh : 0),   // snow: half of what it used to be, less again while reading seed: g.glitchSeed + (sh > 0.25 ? Math.floor(g.time * 18) : 0),
      sat: g.crt.sat, gun: g.crt.gun, tint: g.crt.tint, power: g.mode === 'title' ? [1, 1] : g.crt.power, curve: 0.07,
    });
  } else if (g.crt.power[1] > 0 || g.mode === 'title') fallback.drawImage(scene, 0, 0, view.width, view.height);
  else { fallback.fillStyle = '#000'; fallback.fillRect(0, 0, view.width, view.height); }
  g.perf = (g.perf || 0) * 0.95 + (performance.now() - now) * 0.05;   // CPU ms per frame (EMA), for debugging
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.__g = g;
if (params.has('auto')) start();
