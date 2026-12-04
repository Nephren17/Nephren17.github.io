// The Earth as a camera in orbit would see it, ray-traced per pixel on its own small WebGL canvas
// and then composited into the cockpit frame.
//
// For every pixel the fragment shader shoots the camera ray, intersects it with a 6371 km sphere
// 408 km below, turns the hit point into latitude / longitude, and shades it: surface colour from
// an equirectangular map, sun-lit with a specular glint on water, drifting cloud decks with their
// shadows, blue aerial perspective growing toward the limb, and a thin glowing atmosphere outside
// the disc. Pixels that miss stay transparent so the stars show.
//
// The surface map is assets/earth/earth.jpg when present (a real "blue marble" image); otherwise
// one is painted at start-up from the real coastline data with colours by climate band.
import { subFrame } from './EarthMap.js';

const VS = `#version 300 es
in vec2 aPos; void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes; uniform float uF, uAlt, uTime;
uniform mat3 uCam;            // camera axes (right, up, forward) in the local orbital frame
uniform vec3 uX, uP, uV;      // local frame axes (right, zenith, along-track) in Earth-fixed coordinates
uniform vec3 uSun;            // direction to the sun, local orbital frame
uniform sampler2D uMap;
const float RE = 6371.0, PI = 3.14159265;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
float clouds(vec3 n){ float c = fbm(n * 5.0 + vec3(uTime * 0.004, 0.0, uTime * 0.002)); c += 0.35 * fbm(n * 19.0 - vec3(0.0, uTime * 0.006, 0.0)); return smoothstep(0.62, 0.95, c); }
void main(){
  vec2 px = (gl_FragCoord.xy - 0.5 * uRes) / uF;
  vec3 dL = normalize(uCam * vec3(px, 1.0));                       // ray, local frame
  vec3 d = dL.x * uX + dL.y * uP + dL.z * uV;                      // ray, Earth-fixed
  float r0 = RE + uAlt; vec3 oc = uP * r0;
  float b = dot(oc, d), c = r0 * r0 - RE * RE, disc = b * b - c;
  vec3 sunE = normalize(uSun.x * uX + uSun.y * uP + uSun.z * uV);
  if (disc < 0.0 || b > 0.0) {
    // missed the ground: the atmosphere still glows just above the limb
    float h = sqrt(max(0.0, r0 * r0 - b * b)) - RE;                // closest approach above the surface, km
    if (b > 0.0) { o = vec4(0.0); return; }
    float a = exp(-h / 26.0) * 0.85 + exp(-h / 90.0) * 0.18;
    vec3 n = normalize(oc + d * (-b));
    float lit = smoothstep(-0.25, 0.25, dot(n, sunE));
    vec3 col = mix(vec3(0.25, 0.5, 1.0), vec3(0.75, 0.88, 1.0), exp(-h / 14.0)) * (0.25 + 0.75 * lit);
    a = clamp(a, 0.0, 1.0); o = vec4(col * a, a); return;
  }
  float t = -b - sqrt(disc);
  vec3 hp = oc + d * t, n = hp / RE;
  float lat = asin(clamp(n.z, -1.0, 1.0)), lon = atan(n.y, n.x);
  vec3 alb = texture(uMap, vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI)).rgb;
  float ndl = dot(n, sunE), day = smoothstep(-0.12, 0.25, ndl), ndv = max(0.0, dot(n, -d));
  // water is the blue-dominant part of the map: give it the sun's glint
  float water = smoothstep(0.02, 0.10, alb.b - max(alb.r, alb.g));
  vec3 hv = normalize(sunE - d);
  float spec = pow(max(0.0, dot(n, hv)), 90.0) * water * 0.9;
  vec3 col = alb * (0.06 + 1.05 * max(0.0, ndl)) + vec3(1.0, 0.95, 0.85) * spec;
  // clouds, and the shadow they throw a little down-sun
  float cl = clouds(n), sh = clouds(normalize(n + sunE * 0.006));
  col *= 1.0 - 0.35 * sh * day;
  col = mix(col, vec3(1.0) * (0.12 + 0.95 * max(0.0, ndl)), cl * 0.92);
  // aerial perspective: more blue air in the way toward the limb
  float air = pow(1.0 - ndv, 2.6);
  col = mix(col, vec3(0.42, 0.62, 0.95) * (0.15 + 0.85 * day), clamp(air * 0.85 + 0.06, 0.0, 1.0));
  col *= 0.35 + 0.65 * day;
  o = vec4(col, 1.0);
}`;

// climate-band colours, north pole to south pole: [latitude, r, g, b]
const BANDS = [[90, 236, 240, 244], [72, 226, 232, 236], [66, 128, 126, 110], [58, 46, 70, 44], [48, 62, 88, 50], [38, 98, 104, 62], [30, 176, 150, 100], [20, 186, 156, 104], [12, 96, 110, 56], [4, 40, 82, 40], [-6, 44, 86, 42], [-16, 110, 112, 60], [-24, 170, 142, 96], [-33, 110, 112, 64], [-44, 60, 86, 52], [-56, 88, 96, 80], [-64, 230, 235, 240], [-90, 240, 244, 248]];

// Paint an equirectangular surface map from coastline rings ([[lon, lat], ...]).
function paintMap(rings) {
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), Y = (lat) => (0.5 - lat / 180) * H, X = (lon) => (lon / 360 + 0.5) * W;
  const sea = c.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, '#16324a'); sea.addColorStop(0.3, '#0c2f52'); sea.addColorStop(0.5, '#0e3a63'); sea.addColorStop(0.7, '#0c2f52'); sea.addColorStop(1, '#16324a');
  c.fillStyle = sea; c.fillRect(0, 0, W, H);
  const land = c.createLinearGradient(0, 0, 0, H);
  for (const [lat, r, g, b] of BANDS) land.addColorStop(Math.min(1, Math.max(0, 0.5 - lat / 180)), `rgb(${r},${g},${b})`);
  c.fillStyle = land;
  for (const ring of rings) { c.beginPath(); ring.forEach(([lon, lat], i) => (i ? c.lineTo(X(lon), Y(lat)) : c.moveTo(X(lon), Y(lat)))); c.closePath(); c.fill(); }
  // shallow water along the coasts, and some mottling so the land is not flat colour
  c.globalCompositeOperation = 'destination-over'; c.strokeStyle = '#1b5a78'; c.lineWidth = 7; c.globalAlpha = 0.6;
  for (const ring of rings) { c.beginPath(); ring.forEach(([lon, lat], i) => (i ? c.lineTo(X(lon), Y(lat)) : c.moveTo(X(lon), Y(lat)))); c.closePath(); c.stroke(); }
  c.globalCompositeOperation = 'source-atop'; c.globalAlpha = 1;
  for (let i = 0; i < 9000; i++) { const s = 4 + Math.random() * 22; c.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,240,200,0.045)'; c.beginPath(); c.ellipse(Math.random() * W, Math.random() * H, s, s * 0.6, Math.random() * 3, 0, 7); c.fill(); }
  c.globalCompositeOperation = 'source-over';
  return cv;
}

export class EarthGL {
  constructor() {
    this.ok = false;
    const cv = document.createElement('canvas'); cv.width = 1120; cv.height = 700;
    const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('earth shader: ' + gl.getShaderInfoLog(s)); return s; };
    try {
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('earth link: ' + gl.getProgramInfoLog(p));
      this.p = p;
    } catch (e) { console.warn(e.message); return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.gl = gl; this.cv = cv; this.u = {};
    for (const n of ['uRes', 'uF', 'uAlt', 'uTime', 'uCam', 'uX', 'uP', 'uV', 'uSun', 'uMap']) this.u[n] = gl.getUniformLocation(this.p, n);
    this.tex = gl.createTexture(); this.hasMap = false;
    // a real image if one has been supplied, else wait for the coastlines and paint one
    const im = new Image();
    im.onload = () => this.setMap(im);
    im.onerror = () => { this.wantPainted = true; };
    im.src = new URL('../../assets/earth/earth.jpg', import.meta.url).href;
  }

  setMap(src) {
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.hasMap = true; this.ok = true;
  }

  // called every frame with the coastline rings (null until they have loaded)
  offerRings(rings) { if (rings) this.rings = rings; }

  // Render the view of a camera whose axes in the local frame are (right, up, fwd), into rect r of c.
  draw(c, r, right, up, fwd, F, alt, u, spin, time, sun) {
    if (!this.ok) { if (this.wantPainted && this.rings && !this.hasMap) this.setMap(paintMap(this.rings)); if (!this.ok) return false; }
    const gl = this.gl, w = Math.min(this.cv.width, Math.round(r.w)), h = Math.min(this.cv.height, Math.round(r.h)), f = subFrame(u, spin);
    gl.viewport(0, 0, w, h); gl.useProgram(this.p);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.uniform1i(this.u.uMap, 0);
    gl.uniform2f(this.u.uRes, w, h); gl.uniform1f(this.u.uF, F * w / r.w); gl.uniform1f(this.u.uAlt, alt); gl.uniform1f(this.u.uTime, time);
    gl.uniformMatrix3fv(this.u.uCam, false, [right[0], right[1], right[2], up[0], up[1], up[2], fwd[0], fwd[1], fwd[2]]);
    gl.uniform3fv(this.u.uX, f.x); gl.uniform3fv(this.u.uP, f.p); gl.uniform3fv(this.u.uV, f.v); gl.uniform3fv(this.u.uSun, sun);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    c.drawImage(this.cv, 0, this.cv.height - h, w, h, r.x, r.y, r.w, r.h);
    return true;
  }
}
