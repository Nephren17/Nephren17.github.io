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
const DEG = 180 / Math.PI;

export class RigidBody6DOF {
  constructor(o = {}) {
    this.I = o.inertia || [4200, 5200, 2600];   // principal moments, kg·m²
    this.mass = o.mass || 7800;                 // kg
    this.gg3n2 = o.gg3n2 ?? 0.012;              // 3n² (exaggerated so the drift is perceptible), 1/s²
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
  }

  // assist = { target:[rad/s ×3], gain, max:[N·m ×3] } — fly-by-wire rate controller: the stabiliser
  // drives ω toward the commanded body rates with torque-limited authority (so blasts still shove us).
  step(dt, tauCmd, assist) {
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) this._sub(h, tauCmd, assist);
    this.extSpike *= Math.exp(-dt * 3.2);
    for (let i = 0; i < 3; i++) { this.pos[i] += this.vel[i] * dt; this.vel[i] *= Math.exp(-dt * 0.15); }
  }

  _sub(h, tau, assist) {
    const I = this.I, w = this.w;
    const t = [tau[0], tau[1], tau[2]];
    if (assist) for (let i = 0; i < 3; i++) t[i] += clamp(assist.gain * I[i] * (assist.target[i] - w[i]), -assist.max[i], assist.max[i]);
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

  // Impulsive blast at world-relative position `rel` (ship at origin). Returns the angular kick (rad/s).
  applyBlast(rel, strength) {
    const d = v3.len(rel);
    const J = strength / (d * d + 4);                      // impulse magnitude, N·s
    const dirW = v3.scale(v3.norm(rel), -1);               // pushes the hull away from the blast
    const Jb = v3.scale(quat.rotInv(this.q, dirW), J);
    const arm = [(Math.random() * 2 - 1) * 4, (Math.random() * 2 - 1) * 1.5, (Math.random() * 2 - 1) * 2.2]; // hit point, m
    const L = v3.cross(arm, Jb);                           // angular impulse, N·m·s
    let kick = 0;
    for (let i = 0; i < 3; i++) { const dw = L[i] / this.I[i]; this.w[i] += dw; kick += dw * dw; }
    kick = Math.sqrt(kick);
    const dv = J / this.mass;                              // Δv, m/s
    for (let i = 0; i < 3; i++) this.vel[i] += dirW[i] * dv * 40;
    this.vRad -= J / 1700 * 1.4;                           // blasts shove us out of the station-keeping box
    this.extSpike = Math.min(1.5, this.extSpike + kick);
    return { kick, dv };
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
