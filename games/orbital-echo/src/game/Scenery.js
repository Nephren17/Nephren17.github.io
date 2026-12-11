// Low-Earth-orbit scenery: the derelict hardware of two centuries drifting along the same track.
// Nothing here can be hit or hits us — it is what the place looks like. Objects sit in the same
// world space as everything else (1 unit = 10 m), slide toward us with our forward speed and with
// our own sideways motion, and are replaced far ahead once they have gone by.
//
// Scales are kept honest: a flat-panel constellation satellite is ~30 m of solar wing, an old
// station ~300 m across, a solar power satellite a couple of kilometres.
import { sprite } from '../render/Sprites.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.random() * a.length | 0];

// name -> [span in units, how often it tumbles (rad/s max), near/far: where it may pass]
const KIND = {
  flatsat:  { size: 3.2, spin: 0.25, lat: [14, 90],  far: [500, 1500] },
  debris:   { size: 2.2, spin: 0.9,  lat: [10, 70],  far: [350, 1100] },
  dish:     { size: 9,   spin: 0.06, lat: [50, 240], far: [900, 2400] },
  station:  { size: 32,  spin: 0.012, lat: [140, 520], far: [1800, 3600] },
  yard:     { size: 60,  spin: 0.004, lat: [260, 800], far: [2600, 4600] },
  ring:     { size: 90,  spin: 0.006, lat: [380, 1100], far: [3200, 5200] },
  powersat: { size: 210, spin: 0.002, lat: [700, 1900], far: [4200, 7000] },
};
// what each stage's stretch of orbit is littered with (weights by repetition)
const SETS = {
  1: ['flatsat', 'flatsat', 'flatsat', 'flatsat', 'debris', 'debris', 'dish', 'station'],
  2: ['flatsat', 'flatsat', 'debris', 'debris', 'debris', 'dish', 'station', 'yard'],
  3: ['flatsat', 'debris', 'debris', 'dish', 'station', 'ring', 'powersat'],
  4: ['debris', 'debris', 'flatsat', 'yard', 'ring', 'powersat', 'station'],
  5: ['debris', 'debris', 'debris', 'flatsat', 'dish', 'ring', 'powersat'],
  6: ['debris', 'debris', 'flatsat', 'flatsat', 'dish', 'station'],
  7: ['flatsat', 'debris', 'station', 'yard', 'ring', 'powersat', 'powersat'],
  8: ['flatsat', 'debris', 'dish', 'ring', 'powersat'],
  9: ['debris', 'flatsat'],
  10: ['flatsat', 'flatsat', 'debris', 'debris', 'dish', 'station', 'yard', 'ring', 'powersat'],
};

export class Scenery {
  constructor(g) { this.g = g; this.objs = []; this.stage = 1; this.train = null; }

  reset(stage = 1) {
    this.stage = stage; this.objs = [];
    for (let i = 0; i < 11; i++) this.objs.push(this.make(true));
    this.train = { t: rnd(20, 50) };
  }

  make(spread) {
    const name = pick(SETS[this.stage] || SETS[1]), k = KIND[name];
    const ang = rnd(0, Math.PI * 2), lat = rnd(k.lat[0], k.lat[1]);
    // keep big things out of the middle of the view and mostly above the limb
    const x = Math.cos(ang) * lat, y = Math.abs(Math.sin(ang)) * lat * 0.6 - lat * 0.12;
    const z = spread ? rnd(k.far[0] * 0.15, k.far[1]) : rnd(k.far[0], k.far[1]);
    return { name, p: [x, y, z], size: k.size * rnd(0.8, 1.25), rot: rnd(0, 6.28), spin: rnd(-k.spin, k.spin), flip: Math.random() < 0.5 ? -1 : 1 };
  }

  // the ship translated by d: everything else slides the other way
  shift(d) { for (const o of this.objs) { o.p[0] -= d[0]; o.p[1] -= d[1]; o.p[2] -= d[2]; } }

  update(dt, flow) {
    for (let i = 0; i < this.objs.length; i++) {
      const o = this.objs[i];
      o.p[2] -= flow; o.rot += o.spin * dt;
      if (o.p[2] < -o.size * 2 - 20) this.objs[i] = this.make(false);
    }
    // now and then a "train" of freshly dead constellation satellites crosses the sky, far off
    const tr = this.train;
    if (tr && (tr.t -= dt) <= 0) {
      if (!tr.on) { tr.on = true; tr.k = 0; tr.a = [rnd(-0.9, -0.5), rnd(0.25, 0.6)]; tr.b = [rnd(0.5, 0.9), rnd(0.05, 0.45)]; tr.n = 14 + (Math.random() * 10 | 0); }
      tr.k += dt / 26;
      if (tr.k > 1.3) { tr.on = false; tr.t = rnd(40, 90); }
    }
  }

  // qcam: camera attitude (body->world), F: focal length, r: screen rect being drawn into
  draw(c, r, qcam, F, rotInv) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, list = [];
    for (const o of this.objs) {
      const b = rotInv(qcam, o.p); if (b[2] < 4) continue;
      const px = F * o.size / b[2]; if (px < 3) continue;
      const x = cx + F * b[0] / b[2], y = cy - F * b[1] / b[2];
      if (x < r.x - px || x > r.x + r.w + px || y < r.y - px || y > r.y + r.h + px) continue;
      list.push({ o, x, y, px, z: b[2] });
    }
    list.sort((a, b2) => b2.z - a.z);
    for (const { o, x, y, px, z } of list) {
      const im = sprite(o.name);
      // distance haze: far things are faint, and they fade in rather than pop
      const far = KIND[o.name].far[1], al = Math.max(0, Math.min(1, (far * 1.05 - z) / (far * 0.25))) * Math.min(1, 0.35 + px / 90);
      if (al <= 0.01) continue;
      c.save(); c.translate(x, y); c.rotate(o.rot); c.scale(o.flip, 1); c.globalAlpha = al;
      if (im) { const k = px / Math.max(im.naturalWidth, im.naturalHeight); c.imageSmoothingQuality = 'high'; c.drawImage(im, -im.naturalWidth * k / 2, -im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); }
      else { c.strokeStyle = this.g.th.dim; c.lineWidth = 1.5; c.strokeRect(-px / 2, -px * 0.12, px, px * 0.24); c.beginPath(); c.moveTo(0, -px * 0.3); c.lineTo(0, px * 0.3); c.stroke(); }
      c.restore();
    }
    // the satellite train: a string of sun-glints on one line
    const tr = this.train;
    if (tr && tr.on) {
      c.fillStyle = '#fff1d6';
      for (let i = 0; i < tr.n; i++) {
        const k = tr.k - i * 0.022; if (k < 0 || k > 1) continue;
        const d = [tr.a[0] + (tr.b[0] - tr.a[0]) * k, tr.a[1] + (tr.b[1] - tr.a[1]) * k, 1], b = rotInv(qcam, d);
        if (b[2] < 0.2) continue;
        const x = cx + F * b[0] / b[2], y = cy - F * b[1] / b[2];
        if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) continue;
        c.globalAlpha = 0.75 * Math.sin(Math.PI * k); c.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
      c.globalAlpha = 1;
    }
  }
}
