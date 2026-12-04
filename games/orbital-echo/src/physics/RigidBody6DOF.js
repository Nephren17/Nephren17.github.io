// 6-DOF rigid body: Euler rotational dynamics  I·ω̇ = τ_rcs + τ_ext − ω × (I·ω),
// quaternion attitude kinematics, gravity-gradient torque, impulsive blast coupling, and a
// simple radial (altitude) channel for orbital decay.
//
// Frames: world = LVLH-like inertial frame, +Z threat axis (forward), +Y zenith, nadir = −Y.
//         body  = +Z nose, +X starboard, +Y up.  q rotates body -> world.  ω is in body axes (rad/s).

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};

export const quat = {
  mul(a, b) {
    const [aw, ax, ay, az] = a, [bw, bx, by, bz] = b;
    return [aw * bw - ax * bx - ay * by - az * bz, aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw];
  },
  conj: (q) => [q[0], -q[1], -q[2], -q[3]],
  rot(q, v) { // body -> world
    const [w, x, y, z] = q, [vx, vy, vz] = v;
    const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
    return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
  },
  rotInv(q, v) { return quat.rot([q[0], -q[1], -q[2], -q[3]], v); }, // world -> body
  fromAxisAngle(ax, ang) { const s = Math.sin(ang / 2); return [Math.cos(ang / 2), ax[0] * s, ax[1] * s, ax[2] * s]; },
  norm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; },
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// Mean motion of a 408 km orbit is 1.13e-3 rad/s (92 min). The game runs orbital dynamics 20x
// faster than real time so that gravity's effects show up within a fight.
export const H_MAX = 2600;   // momentum the wheels can hold per axis, N·m·s
export const TIME_K = 20, N_ORB = 1.13e-3 * TIME_K;
const DEG = 180 / Math.PI;

export class RigidBody6DOF {
  constructor(o = {}) {
    this.I = o.inertia || [4200, 5200, 2600];   // principal moments, kg·m²
    this.mass = o.mass || 7800;                 // kg
    this.gg3n2 = o.gg3n2 ?? 3 * N_ORB * N_ORB;              // 3n² (exaggerated so the drift is perceptible), 1/s²
    this.sasGain = o.sasGain ?? 2.4;            // reaction-wheel rate-damping gain, 1/s
    this.sasMax = o.sasMax ?? 1100;             // wheel torque saturation, N·m
    this.altNominal = o.alt ?? 408;             // km
    this.reset();
  }

  reset() {
    this.q = [1, 0, 0, 0];
    this.w = [0, 0, 0];
    this.pos = [0, 0, 0];      // m, LVLH offset from the reference orbit
    this.vel = [0, 0, 0];      // m/s
    this.alt = this.altNominal;
    this.altTarget = this.altNominal;
    this.vRad = 0;            // km/s (game scale)
    this.extSpike = 0;         // last external torque impulse magnitude (for the oscilloscope), decays
    this.tauGG = [0, 0, 0];
    this.h = [0, 0, 0];        // angular momentum held in the internal momentum wheels, N·m·s
    this.jetOn = false;        // attitude jets fired this step (wheels saturated)
    this.desat = false;        // jets fired this step to unload the wheels
  }

  // assist = { target:[rad/s ×3], gain, max:[N·m ×3] } — fly-by-wire rate controller: the stabiliser
  // drives ω toward the commanded body rates with torque-limited authority (so blasts still shove us).
  step(dt, tauCmd, assist) {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    this.jetOn = false; this.desat = false;
    for (let i = 0; i < n; i++) this._sub(h, tauCmd, assist);
    this.extSpike *= Math.exp(-dt * 3.2);
    for (let i = 0; i < 3; i++) { this.pos[i] += this.vel[i] * dt; this.vel[i] *= Math.exp(-dt * 0.35); }   // station-keeping jets slowly null the drift
  }

  _sub(h, tau, assist) {
    const I = this.I, w = this.w;
    const t = [tau[0], tau[1], tau[2]];
    // Attitude control torque comes from the internal momentum wheels: whatever they push into the
    // hull they take up themselves (h −= τ·dt), silently and without propellant. Only when a wheel
    // set is full do the jets have to take over, and a nearly full set is unloaded with a jet burst.
    if (assist) for (let i = 0; i < 3; i++) {
      const tq = clamp(assist.gain * I[i] * (assist.target[i] - w[i]), -assist.max[i], assist.max[i]);
      t[i] += tq;
      const hn = this.h[i] - tq * h;
      if (Math.abs(hn) > H_MAX && Math.abs(hn) > Math.abs(this.h[i])) this.jetOn = true;   // saturated: jets carry this one
      else this.h[i] = hn;
      if (Math.abs(this.h[i]) > 0.72 * H_MAX) { this.h[i] -= Math.sign(this.h[i]) * 700 * h; this.desat = true; }
    }
    // gravity gradient: τ = 3n² · (r̂_b × I r̂_b), r̂_b = nadir direction in body axes
    const nb = quat.rotInv(this.q, [0, -1, 0]);
    const gg = v3.cross(nb, [I[0] * nb[0], I[1] * nb[1], I[2] * nb[2]]);
    for (let i = 0; i < 3; i++) { this.tauGG[i] = this.gg3n2 * gg[i]; t[i] += this.tauGG[i]; }
    // Euler's equations
    const gyro = v3.cross(w, [I[0] * w[0], I[1] * w[1], I[2] * w[2]]);
    for (let i = 0; i < 3; i++) w[i] += (t[i] - gyro[i]) / I[i] * h;
    // attitude kinematics  q̇ = ½ q ⊗ (0, ω)
    const dq = quat.mul(this.q, [0, w[0], w[1], w[2]]);
    const q = this.q;
    this.q = quat.norm([q[0] + 0.5 * h * dq[0], q[1] + 0.5 * h * dq[1], q[2] + 0.5 * h * dq[2], q[3] + 0.5 * h * dq[3]]);
  }

  // An impulse J (N·s, world axes) applied at body point r (m from the centre of mass):
  //   Δω = I⁻¹ (r × J_body)      Δv = J / m
  applyImpulse(Jw, r) {
    const Jb = quat.rotInv(this.q, Jw), L = v3.cross(r, Jb);
    let kick = 0;
    for (let i = 0; i < 3; i++) { const dw = L[i] / this.I[i]; this.w[i] += dw; kick += dw * dw; this.vel[i] += Jw[i] / this.mass; }
    kick = Math.sqrt(kick);
    this.extSpike = Math.min(1.5, this.extSpike + kick);
    return { J: v3.len(Jw), kick, dv: v3.len(Jw) / this.mass };
  }

  // An explosion in vacuum has no air to carry a shock: what reaches us is its expanding products.
  // If they carry total momentum P (N·s) spread evenly over the sphere, a ship of cross-section A
  // at distance d intercepts  J = P · A / (4π d²).  `rel` is the burst position relative to the ship (m).
  // The centre of pressure sits off the centre of mass (the solar wings), which is what spins us.
  blastImpulse(rel, P, area = 30) {
    const d = Math.max(60, v3.len(rel)), J = P * area / (4 * Math.PI * d * d);
    const dirW = v3.scale(v3.norm(rel), -1);
    const arm = [(Math.random() * 2 - 1) * 4, (Math.random() * 2 - 1) * 1.5, (Math.random() * 2 - 1) * 2.2];
    this.vRad -= J / 4000;                                   // and it knocks us out of the station-keeping box
    return this.applyImpulse(v3.scale(dirW, J), arm);
  }

  // Radial channel: station-keeping only works while the attitude is under control.
  // `climb` (km/s) is set by the throttle: below orbital speed the station-keeping altitude sinks.
  updateOrbit(dt, stable, climb = 0) {
    this.altTarget = clamp(this.altTarget + climb * dt, 90, this.altNominal);
    if (stable) this.vRad += ((this.altTarget - this.alt) * 0.10 - this.vRad * 1.1) * dt;
    else this.vRad += (-7.5 - this.vRad) * 0.16 * dt;
    this.alt += this.vRad * dt;
  }

  get rateDeg() { return v3.len(this.w) * DEG; }
  forward() { return quat.rot(this.q, [0, 0, 1]); }
  pointingErrorDeg(dirW) { return Math.acos(clamp(v3.dot(this.forward(), dirW), -1, 1)) * DEG; }
  rollAngle() { const up = quat.rot(this.q, [0, 1, 0]); return Math.atan2(-up[0], up[1]); }
}
