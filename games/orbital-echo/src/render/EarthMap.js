// Real geography under the ship. The station flies a 51.6° orbit at ~408 km; coastlines from a
// world land dataset (assets/earth/land.json: an array of rings, each [[lon, lat], ...] in degrees)
// are placed on the sphere, expressed in the ship's local frame (+Z along-track, +Y zenith, +X right)
// and projected through whatever camera is looking. Without the data file nothing is drawn and the
// plain limb stays.
const RE = 6371, D2R = Math.PI / 180, INC = 51.6 * D2R;
let RAW = null;         // the rings as loaded: [[[lon, lat], ...], ...]
export const rawRings = () => RAW;
let RINGS = null;        // [{ pts: Float32Array(x,y,z unit vectors), c: [x,y,z] centroid, r: angular radius }]

// rings: [[[lon, lat], ...], ...] in degrees
export function setLand(rings) {
  if (!Array.isArray(rings)) return;
  RAW = rings;
  RINGS = rings.filter((r) => r.length >= 4).map((r) => {
    const pts = new Float32Array(r.length * 3); let cx = 0, cy = 0, cz = 0;
    r.forEach(([lon, lat], i) => { const cl = Math.cos(lat * D2R), x = cl * Math.cos(lon * D2R), y = cl * Math.sin(lon * D2R), z = Math.sin(lat * D2R); pts[i * 3] = x; pts[i * 3 + 1] = y; pts[i * 3 + 2] = z; cx += x; cy += y; cz += z; });
    const l = Math.hypot(cx, cy, cz) || 1; const c = [cx / l, cy / l, cz / l]; let rad = 0;
    for (let i = 0; i < r.length; i++) rad = Math.max(rad, Math.acos(Math.max(-1, Math.min(1, pts[i * 3] * c[0] + pts[i * 3 + 1] * c[1] + pts[i * 3 + 2] * c[2]))));
    return { pts, c, r: rad };
  });
}
if (typeof fetch !== 'undefined' && typeof document !== 'undefined') {
  fetch(new URL('../../assets/earth/land.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).then(setLand).catch(() => {});
}

export const earthReady = () => !!RINGS;

// Orbit state at phase u (rad along the orbit) with the Earth turned by `spin` under it.
// Returns the ship's unit position and its local axes, all in Earth-fixed coordinates.
function frame(u, spin) {
  const cu = Math.cos(u), su = Math.sin(u), ci = Math.cos(INC), si = Math.sin(INC);
  let p = [cu, su * ci, su * si], v = [-su, cu * ci, cu * si];          // position / along-track in the inertial frame
  const cs = Math.cos(-spin), ss = Math.sin(-spin), rot = (a) => [a[0] * cs - a[1] * ss, a[0] * ss + a[1] * cs, a[2]];
  p = rot(p); v = rot(v);
  const x = [v[1] * p[2] - v[2] * p[1], v[2] * p[0] - v[0] * p[2], v[0] * p[1] - v[1] * p[0]];   // right = forward × zenith
  return { p, v, x };
}

export const subFrame = frame;
export function subPoint(u, spin) { const f = frame(u, spin); return { lat: Math.asin(f.p[2]) / D2R, lon: Math.atan2(f.p[1], f.p[0]) / D2R }; }

// Fill the visible land. proj(vecLocalKm) -> {vis, x, y} projects a ship-relative vector (km, local
// frame) through the camera in use.
export function drawLand(c, proj, alt, u, spin, fill, stroke) {
  if (!RINGS) return;
  const f = frame(u, spin), r0 = RE + alt, cap = Math.acos(RE / r0);           // angular radius of the visible cap
  c.fillStyle = fill; c.strokeStyle = stroke; c.lineWidth = 1.2;
  for (const ring of RINGS) {
    const cd = ring.c[0] * f.p[0] + ring.c[1] * f.p[1] + ring.c[2] * f.p[2];
    if (Math.acos(Math.max(-1, Math.min(1, cd))) > cap + ring.r) continue;      // wholly beyond the horizon
    const n = ring.pts.length / 3; let started = false, any = false;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      let ex = ring.pts[i * 3], ey = ring.pts[i * 3 + 1], ez = ring.pts[i * 3 + 2];
      let d = ex * f.p[0] + ey * f.p[1] + ez * f.p[2];
      const lim = Math.cos(cap) + 0.002;
      if (d < lim) { // behind the horizon: slide the point onto the limb so the polygon closes along it
        const tx = ex - d * f.p[0], ty = ey - d * f.p[1], tz = ez - d * f.p[2], tl = Math.hypot(tx, ty, tz) || 1, s = Math.sqrt(1 - lim * lim);
        ex = f.p[0] * lim + tx / tl * s; ey = f.p[1] * lim + ty / tl * s; ez = f.p[2] * lim + tz / tl * s; d = lim;
      } else any = true;
      const rx = ex * RE - f.p[0] * r0, ry = ey * RE - f.p[1] * r0, rz = ez * RE - f.p[2] * r0;   // ship -> ground point, km
      const q = proj([rx * f.x[0] + ry * f.x[1] + rz * f.x[2], rx * f.p[0] + ry * f.p[1] + rz * f.p[2], rx * f.v[0] + ry * f.v[1] + rz * f.v[2]]);
      if (!q.vis) { started = false; continue; }
      if (started) c.lineTo(q.x, q.y); else { c.moveTo(q.x, q.y); started = true; }
    }
    if (any) { c.closePath(); c.fill(); c.stroke(); }
  }
}
