// Combat world: warheads, drone swarms, flak, laser sweeps, interceptors, blasts, sine beam,
// black-box salvage, supply rocket, and Vesper (docking target). Ship sits at the world origin.
import { v3, quat } from '../physics/RigidBody6DOF.js';
import { RECT, F_MAIN, PHASE, FONT } from '../config.js';
import { drawSat } from '../render/SatArt.js';

const R = RECT.main, CX = R.x + R.w / 2, CY = R.y + R.h / 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TERMINAL = 14;
const TURN = 0.11;       // seeker turn rate, rad/s: sluggish — a ship that keeps sliding sideways out-turns it   // range inside which a warhead's seeker no longer corrects
const eo = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const angDir = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
function coneDir(half) { const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * half; return angDir(Math.cos(a) * r, Math.sin(a) * r * 0.65); }

export class World {
  constructor(g) { this.g = g; this.reset(); }

  reset() {
    this.ents = []; this.shots = []; this.blasts = []; this.lasers = []; this.parts = []; this.marks = []; this.muzzle = null; this.side = 1;
    this.beamFx = null; this.box = null; this.supply = null; this.vesper = null; this.auto = null;
    this.cool = 0; this.kills = 0;
  }

  hostiles() { return this.ents.length + this.lasers.length; }
  closing() { return 0.55 + 0.45 * this.g.spd; }   // flying faster closes on incoming threats faster

  // ---------- spawners ----------
  spawnWarhead(o = {}) {
    const p = o.from ? o.from.slice() : v3.scale(coneDir(o.spread ?? 0.42), 110);
    this.ents.push({ kind: 'warhead', p, d: v3.scale(v3.norm(p), -1), trail: [], tt: 0, speed: o.speed ?? 10, shield: o.shield ?? -1, flash: 0 });
  }
  // The ship translated by `d` (world units): everything free-flying slides the other way.
  shift(d) {
    const mv = (p) => { p[0] -= d[0]; p[1] -= d[1]; p[2] -= d[2]; };
    for (const e of this.ents) { if (e.kind === 'drone' || e.kind === 'boss') continue; mv(e.p); if (e.trail) e.trail.forEach(mv); }
    for (const s of this.shots) { mv(s.target); mv(s.from); }
    for (const b of this.blasts) mv(b.p);
    for (const q of this.parts) mv(q.p);
    for (const m of this.marks) mv(m.p);
  }
  vesperPos() { const o = this.g.off; return [-o[0], -o[1], Math.max(1.2, this.vesper.range)]; }
  spawnSwarm(n, shield = -1) {
    const a0 = rnd(-0.25, 0.25), b0 = rnd(-0.12, 0.16);
    for (let i = 0; i < n; i++) {
      this.ents.push({ kind: 'drone', a0: a0 + rnd(-0.2, 0.2), b0: b0 + rnd(-0.13, 0.13), ph: rnd(0, 6.28), r: 115, rT: rnd(38, 54), t: 0,
        shield: typeof shield === 'function' ? shield(i) : shield, fireT: rnd(3, 8), p: [0, 0, 115], speed: 0, flash: 0 });
    }
  }
  // Stage boss: a hostile satellite that holds station ahead, cycles its shield colour and launches.
  spawnBoss() {
    this.ents.push({ kind: 'boss', hp: 10, max: 10, r: 125, rT: 64, t: 0, shield: Math.random() * 3 | 0, shT: 5, fireT: 3, flakT: 6, p: [0, 0, 125], speed: 0, flash: 0 });
  }
  spawnFlak(from) { this.ents.push({ kind: 'flak', p: from.slice(), d: v3.scale(v3.norm(from), -1), speed: 27, fuse: rnd(4.5, 8), shield: -1, flash: 0 }); }
  spawnLaser(color) { this.lasers.push({ color, t: 0, dur: 3.4, ang: rnd(-0.5, 0.5), done: false }); this.g.audio.sweep(1.6, 300, 1500, 0.08); }
  spawnBox() { this.box = { a0: rnd(-0.18, 0.18), b0: rnd(-0.05, 0.14), ang: rnd(0, 6), progress: 0, done: false, p: [0, 0, 30], tick: 0 }; }
  spawnSupply() { this.supply = { t: 0, p: [25, -90, 70] }; }
  spawnVesper() { this.vesper = { range: 100, roll: 0.9, hp: 100, aligned: false, docked: false }; }

  // ---------- weapons ----------
  fire(mx, my) {
    const g = this.g;
    if (this.cool > 0 || this.shots.length >= 4) return;
    const { e, dirW } = this.pick(mx, my);
    let target = v3.scale(dirW, 55);
    if (e) { // fire-control: the interceptor is fused at where the locked target will be on arrival
      const T = v3.len(e.p) / 150 + 0.08;
      target = e.d ? v3.add(e.p, v3.scale(e.d, e.speed * this.closing() * T)) : e.p.slice();
    }
    const depth = Math.max(3.5, v3.len(target));
    target = v3.scale(v3.norm(target), depth);
    this.side = -this.side;
    const from = quat.rot(g.body.q, [1.5 * this.side, -1.5, 1.2]);
    this.shots.push({ target, from, t: 0, T: depth / 150 + 0.08 });
    this.muzzle = { side: this.side, t: 0 };
    // launch recoil: the tube is off the centre of mass, so every shot nudges the attitude
    const w = g.body.w; w[1] -= this.side * 0.045; w[0] -= 0.02 + Math.random() * 0.015; w[2] += this.side * 0.02;
    g.body.extSpike = Math.min(1.5, g.body.extSpike + 0.12); g.shake = Math.min(1, g.shake + 0.05);
    this.cool = 0.2; g.audio.launch();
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
    const dirW = quat.rot(this.g.body.q, v3.norm([(mx - CX) / F_MAIN, -(my - CY) / F_MAIN, 1]));
    let e = null, best = 0.15;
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

  damage(e) {
    const g = this.g;
    if (e.shield >= 0 && e.shield !== g.phase) { e.flash = 0.4; g.mismatch(e.shield); return false; }
    if (e.kind === 'boss') {
      e.hp--; e.flash = 0.25; this.boom(e.p, 0.5, g.th.hot); g.audio.explosion(0.3);
      if (e.hp > 0) return true;
      for (let k = 0; k < 4; k++) this.boom(v3.add(e.p, [rnd(-6, 6), rnd(-4, 4), rnd(-3, 3)]), 1.3, k % 2 ? '#ffffff' : g.th.hot);
      this.blasts.push({ p: e.p.slice(), t: 0, dur: 1.4, R: 22, own: false });
      g.shake = 1; g.flash = 0.8; g.audio.explosion(1); g.setBanner('ЦЕЛЬ УНИЧТОЖЕНА · INTRUDER DESTROYED');
    }
    const i = this.ents.indexOf(e); if (i >= 0) this.ents.splice(i, 1);
    this.kills++;
    this.boom(e.p, e.kind === 'warhead' ? 1 : 0.6, e.shield >= 0 ? PHASE[e.shield].col : g.th.hot);
    this.marks.push({ p: e.p.slice(), t: 0 });
    g.audio.explosion(0.22);
    return true;
  }

  hitVesper() {
    const g = this.g, v = this.vesper;
    if (!v || v.docked) return;
    v.hp -= 34; g.vesper.state = 'ALERT'; g.vesperT = 3;
    g.say('ЗАРЯ', 'Stop! Do not fire on her — she is not the enemy!', '住手！别朝她开火——她不是敌人！');
    if (v.hp <= 0) g.die('alone');
  }

  // ---------- simulation ----------
  update(dt) {
    const g = this.g, cf = this.closing();
    this.cool -= dt;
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

    for (const e of this.ents.slice()) {
      e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 'boss') {
        e.t += dt; e.r += (e.rT - e.r) * dt * 0.5;
        e.p = v3.scale(angDir(Math.sin(e.t * 0.35) * 0.3, 0.06 + Math.cos(e.t * 0.5) * 0.12), e.r);
        if ((e.shT -= dt) <= 0) { e.shT = 5; e.shield = (e.shield + 1 + (Math.random() * 2 | 0)) % 3; g.audio.relay(false); }
        if ((e.fireT -= dt) <= 0) { e.fireT = rnd(2.2, 3.4); this.spawnWarhead({ from: e.p, speed: 11, shield: Math.random() < 0.4 ? e.shield : -1 }); }
        if ((e.flakT -= dt) <= 0) { e.flakT = rnd(5, 8); this.spawnFlak(e.p); }
        continue;
      }
      if (e.kind === 'drone') {
        e.t += dt; e.r += (e.rT - e.r) * dt * 0.8;
        e.p = v3.scale(angDir(e.a0 + Math.sin(e.t * 0.9 + e.ph) * 0.16, e.b0 + Math.cos(e.t * 1.3 + e.ph * 2) * 0.11), e.r);
        e.fireT -= dt; if (e.fireT <= 0) { e.fireT = rnd(5, 10); this.spawnFlak(e.p); }
        continue;
      }
      const L = v3.len(e.p);
      if (e.kind === 'warhead') {
        // Seeker steers at a limited rate and goes blind in the last stretch: translate out of its
        // path late (SPACE + W/A/S/D) and it flies straight past.
        if (L <= TERMINAL) e.blind = true;
        if (!e.blind && !e.passed) {
          const want = v3.scale(e.p, -1 / L), ang = Math.acos(clamp(v3.dot(e.d, want), -1, 1));
          if (ang > 1e-4) e.d = v3.norm(v3.lerp(e.d, want, Math.min(1, TURN * dt / ang)));
        }
        if ((e.tt -= dt) <= 0) { e.tt = 0.09; e.trail.push(e.p.slice()); if (e.trail.length > 16) e.trail.shift(); }
      }
      e.p = v3.add(e.p, v3.scale(e.d, e.speed * cf * dt));
      const out = v3.dot(e.p, e.d) > 0;   // past its closest approach
      if (e.kind === 'warhead') {
        if (L < 3.4) { this.remove(e); this.blasts.push({ p: e.p, t: 0, dur: 0.6, R: 6, own: false }); g.hullHit(14, e.p, 22000); }
        else if (out && !e.passed) {
          e.passed = true;
          if (L < 16) { // proximity fuse on a near miss: no hull damage, but the blast still shoves us
            this.remove(e); this.blasts.push({ p: e.p, t: 0, dur: 0.6, R: 6, own: false }); this.boom(e.p, 0.7, g.th.hot);
            g.blastNear(e.p, 30000); g.setBanner('БЛИЗКИЙ РАЗРЫВ · NEAR MISS — НЕТ ПОВРЕЖДЕНИЙ');
          } else if (L < 34) { g.audio.sweep(0.4, 900, 160, 0.08); g.setBanner('УКЛОНЕНИЕ ✓ EVADED · 躲开了'); }
        } else if (out && L > 40) this.remove(e);
      } else if (L < e.fuse) { this.remove(e); this.blasts.push({ p: e.p, t: 0, dur: 0.5, R: 5, own: false }); g.hull -= 3; g.blastNear(e.p, 15000); }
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
      if (killed || hv) { this.blasts.push({ p: s.target, t: 0, dur: 0.9, R: 10, own: true }); this.boom(s.target, 1.2, '#ffffff'); g.blastNear(s.target, 90000); }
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
        if (g.phase !== l.color) { g.hullHit(9, [rnd(-3, 3), rnd(-3, 3), 3], 14000); g.setBanner('ЛАЗЕР: ПОПАДАНИЕ · LASER HIT — PHASE MISMATCH'); }
        else { g.audio.tick(); g.setBanner('ФАЗОВЫЙ СДВИГ ✓ PHASE-SHIFT THROUGH'); }
      }
      if (l.t > l.dur) this.lasers.splice(this.lasers.indexOf(l), 1);
    }
    for (const q of this.parts) { q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt; const dr = Math.exp(-dt * q.drag); q.v[0] *= dr; q.v[1] *= dr; q.v[2] *= dr; q.life -= dt; }
    this.parts = this.parts.filter((q) => q.life > 0);
    for (const m of this.marks) m.t += dt;
    this.marks = this.marks.filter((m) => m.t < 0.9);
    if (this.muzzle && (this.muzzle.t += dt) > 0.12) this.muzzle = null;
    if (this.beamFx && (this.beamFx.t += dt) > 0.4) this.beamFx = null;

    const bx = this.box;
    if (bx && !bx.done) {
      bx.ang += dt * 0.25;
      bx.p = v3.scale(angDir(bx.a0 + Math.sin(bx.ang) * 0.16, bx.b0 + Math.cos(bx.ang * 1.3) * 0.1), 30);
      const pr = g.proj(bx.p);
      bx.locked = pr.vis && Math.hypot(g.mx - pr.x, g.my - pr.y) < 50 && g.body.rateDeg < 6;
      bx.progress = clamp(bx.progress + (bx.locked ? dt / 4.5 : -dt * 0.06), 0, 1);
      if (bx.locked && (bx.tick -= dt) <= 0) { bx.tick = 0.25; g.audio.tick(); }
      if (bx.progress >= 1) { bx.done = true; g.audio.relay(true); }
    }
    const sp = this.supply;
    if (sp) {
      sp.t += dt; sp.p = v3.lerp([25, -90, 70], [0.6, -2.4, 5], eo(sp.t / 6));
      if (sp.t >= 6) { this.supply = null; g.prop = 100; g.hull = Math.min(100, g.hull + 35); g.audio.relay(true); g.setBanner('СНАБЖЕНИЕ ПРИНЯТО · RESUPPLY — 200 OK'); }
    }
    const v = this.vesper;
    if (v && !v.docked) {
      v.roll += dt * 0.02;
      v.aligned = Math.hypot(g.off[0], g.off[1]) < 5 && g.body.pointingErrorDeg([0, 0, 1]) < 5 && Math.abs(g.rollErr()) < 0.14 && g.body.rateDeg < 4;
      v.range = v.aligned ? v.range - dt * 2.3 * g.spd : Math.min(100, v.range + dt * 0.5);
      if (v.range <= 0) { v.range = 0; v.docked = true; }
    }
  }

  remove(e) { const i = this.ents.indexOf(e); if (i >= 0) this.ents.splice(i, 1); }

  // ---------- drawing (inside the main CRT clip) ----------
  draw(c, g) {
    const th = g.th;
    c.textBaseline = 'alphabetic';
    // laser sweeps
    for (const l of this.lasers) {
      const off = (l.t / l.dur - 0.5) * 2 * 760, col = PHASE[l.color].col;
      c.save(); c.translate(CX, CY); c.rotate(l.ang);
      c.fillStyle = col; c.globalAlpha = 0.16; c.fillRect(off - 26, -900, 52, 1800);
      c.globalAlpha = 1; c.fillRect(off - 3, -900, 6, 1800); c.fillStyle = '#fff'; c.fillRect(off - 1, -900, 2, 1800);
      c.restore();
      c.fillStyle = col; c.font = `700 22px ${FONT.gost}`; c.textAlign = 'center';
      c.fillText(`ЛАЗЕРНАЯ РАЗВЁРТКА · LASER SWEEP — ФАЗА [${l.color + 1}] ${PHASE[l.color].name}`, CX, R.y + 104); c.textAlign = 'left';
    }
    // Vesper
    const v = this.vesper;
    if (v) {
      const pr = g.proj(this.vesperPos());
      if (pr.vis) {
        const s = clamp(F_MAIN * 5 / Math.max(1.2, v.range), 12, 340);
        drawSat(c, pr.x, pr.y, s * 0.42, { t: g.time, roll: g.rollErr(), variant: 'rival', line: '#c9b3ff', accent: v.aligned ? '#ffffff' : '#9a86ff', panel: '#1c1840', body: '#1c1433', hp: v.hp / 100 });
        c.fillStyle = '#c9b3ff'; c.font = `600 14px ${FONT.gost}`; c.fillText(`VESPER · ${(v.range * 10).toFixed(0)} m · CORE ${Math.max(0, v.hp)}%`, pr.x + s * 0.8 + 10, pr.y - s * 0.8 - 6);
      }
    }
    // supply rocket
    if (this.supply) {
      const pr = g.proj(this.supply.p), tl = g.proj(v3.add(this.supply.p, [3, -14, 9]));
      if (pr.vis) {
        if (tl.vis) { c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 3; c.beginPath(); c.moveTo(tl.x, tl.y); c.lineTo(pr.x, pr.y); c.stroke(); }
        c.fillStyle = '#aaffcc'; c.beginPath(); c.moveTo(pr.x, pr.y - 12); c.lineTo(pr.x + 8, pr.y + 8); c.lineTo(pr.x - 8, pr.y + 8); c.closePath(); c.fill();
        c.font = `600 14px ${FONT.gost}`; c.fillText('«ПРОГРЕСС» · SUPPLY · 200 OK', pr.x + 16, pr.y);
      }
    }
    // black box
    const bx = this.box;
    if (bx && !bx.done) {
      const pr = g.proj(bx.p);
      if (pr.vis) {
        c.save(); c.translate(pr.x, pr.y); c.rotate(g.time * 0.9); c.strokeStyle = th.fg; c.lineWidth = 2.5; c.strokeRect(-13, -9, 26, 18); c.beginPath(); c.moveTo(-13, -9); c.lineTo(13, 9); c.stroke(); c.restore();
        c.strokeStyle = th.dim; c.lineWidth = 2; c.beginPath(); c.arc(pr.x, pr.y, 50, 0, 7); c.stroke();
        c.strokeStyle = bx.locked ? '#ffffff' : th.fg; c.lineWidth = 6; c.beginPath(); c.arc(pr.x, pr.y, 50, -Math.PI / 2, -Math.PI / 2 + bx.progress * Math.PI * 2); c.stroke();
        c.fillStyle = th.fg; c.font = `600 15px ${FONT.gost}`;
        c.fillText(`ЧЁРНЫЙ ЯЩИК · BLACK BOX  ${(bx.progress * 100).toFixed(0)}%`, pr.x + 60, pr.y - 8);
        c.fillStyle = bx.locked ? '#ffffff' : th.hot; c.fillText(bx.locked ? 'ЗАХВАТ · LOCK' : (g.body.rateDeg >= 6 ? 'RATE > 6°/s — STABILISE' : 'HOLD RETICLE ON TARGET'), pr.x + 60, pr.y + 12);
      }
    }
    // hostiles
    const locked = g.mode === 'play' ? this.pick(g.mx, g.my).e : null;
    for (const e of this.ents) {
      const pr = g.proj(e.p);
      if (!pr.vis || pr.x < R.x - 40 || pr.x > R.x + R.w + 40 || pr.y < R.y - 40 || pr.y > R.y + R.h + 40) {
        if (e.kind === 'warhead') { // off-screen threat chevron
          const b = quat.rotInv(g.body.q, e.p), an = Math.atan2(-b[1], b[0]);
          c.save(); c.translate(CX + Math.cos(an) * 500, CY + Math.sin(an) * 300); c.rotate(an); c.fillStyle = th.hot; c.globalAlpha = 0.8;
          c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -9); c.lineTo(-8, 9); c.closePath(); c.fill(); c.restore();
        }
        continue;
      }
      let s = clamp(F_MAIN * 1.1 / pr.z, 4, 56);
      if (e.kind === 'warhead') {
        // A solid body in perspective: smoke puffs left behind in world space, a tapered fuselage
        // from the far tail to the near nose, fins, and a nose cone that looms as it closes.
        const rn = Math.min(300, F_MAIN * 0.55 / pr.z); s = Math.max(4, Math.min(rn, 90));
        e.trail.forEach((tp, i) => {
          const q = g.proj(tp); if (!q.vis) return;
          const age = 1 - i / e.trail.length;
          c.globalAlpha = 0.34 * (1 - age); c.fillStyle = i % 2 ? th.dim : '#c8c8c8';
          c.beginPath(); c.arc(q.x, q.y, Math.min(160, F_MAIN * (0.35 + age * 0.9) / q.z), 0, 7); c.fill();
        });
        c.globalAlpha = 1;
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
        const q = s + 12; c.strokeStyle = pr.z < 35 ? '#ffffff' : th.fg; c.lineWidth = 1.5; c.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(pr.x + sx * q, pr.y + sy * (q - 7)); c.lineTo(pr.x + sx * q, pr.y + sy * q); c.lineTo(pr.x + sx * (q - 7), pr.y + sy * q); }
        c.stroke();
        c.fillStyle = th.fg; c.font = `12px ${FONT.mono}`; c.fillText((pr.z * 10).toFixed(0), pr.x + q + 4, pr.y + q);
      } else if (e.kind === 'boss') {
        const bs = clamp(F_MAIN * 2.6 / pr.z, 8, 110);
        drawSat(c, pr.x, pr.y, bs, { t: g.time, roll: Math.sin(e.t * 0.4) * 0.12, variant: 'intruder', line: th.fg, accent: PHASE[e.shield].col, panel: '#2a1612', body: '#1a100c', flash: e.flash > 0.12, hp: e.hp / e.max });
        s = bs * 1.5;
        c.strokeStyle = th.dim; c.lineWidth = 1.5; c.strokeRect(pr.x - 90, pr.y - bs * 2.9 - 16, 180, 10);
        c.fillStyle = th.hot; c.fillRect(pr.x - 88, pr.y - bs * 2.9 - 14, 176 * e.hp / e.max, 6);
        c.fillStyle = th.fg; c.font = `700 15px ${FONT.gost}`; c.textAlign = 'center'; c.fillText('НАРУШИТЕЛЬ · INTRUDER', pr.x, pr.y - bs * 2.9 - 24); c.textAlign = 'left';
      } else if (e.kind === 'drone') {
        c.save(); c.translate(pr.x, pr.y); c.rotate(e.t * 2 + e.ph); c.strokeStyle = th.fg; c.lineWidth = 2;
        c.beginPath(); for (let k = 0; k < 3; k++) { const a = k * 2.094; c.lineTo(Math.cos(a) * s * 1.3, Math.sin(a) * s * 1.3); } c.closePath(); c.stroke();
        c.fillStyle = th.hot; c.fillRect(-2.5, -2.5, 5, 5); c.restore();
      } else {
        c.strokeStyle = '#ffffff'; c.lineWidth = 2; const q = Math.max(4, s * 0.5);
        c.beginPath(); c.moveTo(pr.x - q, pr.y - q); c.lineTo(pr.x + q, pr.y + q); c.moveTo(pr.x + q, pr.y - q); c.lineTo(pr.x - q, pr.y + q); c.stroke();
      }
      if (e.shield >= 0) {
        const col = PHASE[e.shield].col;
        c.strokeStyle = e.flash > 0 ? '#ffffff' : col; c.lineWidth = e.flash > 0 ? 5 : 3; c.beginPath(); c.arc(pr.x, pr.y, s + 9, 0, 7); c.stroke();
        c.fillStyle = col; c.font = `700 15px ${FONT.gost}`; c.textAlign = 'center'; c.fillText(PHASE[e.shield].name, pr.x, pr.y - s - 14); c.textAlign = 'left';
      }
      // how to deal with it, spelled out under every hostile
      let tag, tcol = th.fg;
      if (e.shield >= 0 && e.shield !== g.phase) { tag = `СНАЧАЛА [${e.shield + 1}] · PRESS ${e.shield + 1} FIRST`; tcol = PHASE[e.shield].col; }
      else if (e.kind === 'warhead' && pr.z < 35) { tag = 'ПРОБЕЛ+WASD · DODGE / ЛКМ'; tcol = '#ffffff'; }
      else if (e.kind === 'boss') tag = '✓ ФАЗА СОВПАЛА · PHASE OK — ЛКМ / ЛУЧ';
      else if (e.kind === 'drone') tag = 'ПКМ-ЛУЧ · RMB BEAM / ЛКМ';
      else if (e.kind === 'flak') tag = 'ЗЕНИТКА · FLAK — ЛКМ / DODGE';
      else tag = e.shield >= 0 ? '✓ ЛКМ · CLICK' : 'ЛКМ · CLICK';
      c.fillStyle = tcol; c.globalAlpha = 0.9; c.font = `600 12px ${FONT.gost}`; c.textAlign = 'center';
      c.fillText(tag, pr.x, pr.y + s + 30); c.textAlign = 'left'; c.globalAlpha = 1;
      if (e === locked) { // fire-control lock: a click anywhere near here will be fused on this target
        c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.setLineDash([7, 5]); c.lineDashOffset = -g.time * 30;
        c.beginPath(); c.arc(pr.x, pr.y, s + 20, 0, 7); c.stroke(); c.setLineDash([]);
        c.beginPath(); c.moveTo(g.mx, g.my); c.lineTo(pr.x, pr.y); c.globalAlpha = 0.35; c.stroke(); c.globalAlpha = 1;
      }
    }
    // interceptors: a hot head on a tapering exhaust streak
    c.lineCap = 'round';
    for (const s of this.shots) {
      const k = s.t / s.T;
      const a = g.proj(v3.lerp(s.from, s.target, clamp(k - 0.28, 0, 1))), b = g.proj(v3.lerp(s.from, s.target, k));
      if (!a.vis || !b.vis) continue;
      const hr = clamp(F_MAIN * 0.5 / b.z, 2.5, 26);
      const lg = c.createLinearGradient(a.x, a.y, b.x, b.y); lg.addColorStop(0, 'rgba(255,170,90,0)'); lg.addColorStop(0.7, 'rgba(255,200,140,0.75)'); lg.addColorStop(1, '#ffffff');
      c.strokeStyle = lg; c.lineWidth = Math.max(2, hr * 0.7); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.globalCompositeOperation = 'lighter';
      const hg = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, hr * 3.2); hg.addColorStop(0, 'rgba(255,255,255,0.95)'); hg.addColorStop(0.25, 'rgba(255,190,110,0.55)'); hg.addColorStop(1, 'rgba(255,120,40,0)');
      c.fillStyle = hg; c.beginPath(); c.arc(b.x, b.y, hr * 3.2, 0, 7); c.fill();
      c.globalCompositeOperation = 'source-over';
    }
    c.lineCap = 'butt';
    // launcher flash at the lower corner of the frame
    if (this.muzzle) {
      const al = 0.35 * (1 - this.muzzle.t / 0.12), mx = CX + this.muzzle.side * R.w * 0.46, my = R.y + R.h;
      c.globalCompositeOperation = 'lighter';
      const mg = c.createRadialGradient(mx, my, 0, mx, my, 240); mg.addColorStop(0, `rgba(255,240,210,${0.85 * al})`); mg.addColorStop(0.4, `rgba(255,150,60,${0.35 * al})`); mg.addColorStop(1, 'rgba(255,120,40,0)');
      c.fillStyle = mg; c.fillRect(R.x, R.y + R.h - 260, R.w, 260);
      c.globalCompositeOperation = 'source-over';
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
      c.fillStyle = '#ffffff'; c.font = `700 13px ${FONT.gost}`; c.textAlign = 'center'; c.fillText('ЦЕЛЬ ПОРАЖЕНА · KILL', pr.x, pr.y - q - 8); c.textAlign = 'left';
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
