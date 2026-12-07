// WebGL2 post-processing: SECAM colour-gun convergence + chroma bleed, phosphor persistence
// (ping-pong feedback buffer), sync tears, HV jitter, per-monitor glass barrel curvature,
// scanlines, hum bar, and a CRT power-on / power-off collapse.
import { W, H, RECT_LIST } from '../config.js';

const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const COMMON = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec4 uRects[6];
uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
int rectOf(vec2 uv){
  for (int i = 0; i < 6; i++) { vec4 r = uRects[i]; if (uv.x > r.x && uv.x < r.z && uv.y > r.y && uv.y < r.w) return i; }
  return -1;
}`;

// Pass 1: scene -> persistence buffer (in flat scene space)
const FS1 = COMMON + `
uniform sampler2D uScene, uPrev;
uniform vec2 uPx;
uniform float uConv, uBleed, uTear, uTearY, uJitter, uDecay, uSat;
uniform vec3 uGun, uTint;
const vec3 LUM = vec3(0.299, 0.587, 0.114);
vec3 S(vec2 u){ return texture(uScene, vec2(u.x, 1.0 - u.y)).rgb; }  // 2D canvas rows are top-down
void main(){
  int ri = rectOf(vUv);
  if (ri < 0) { o = vec4(S(vUv), 1.0); return; }
  vec4 R = uRects[ri];
  vec2 uv = vUv;
  // high-voltage hum jitter
  uv.x += sin(uv.y * 900.0 + uTime * 61.0) * uJitter * uPx.x * 1.4;
  // horizontal sync tear
  float band = smoothstep(0.13, 0.0, abs(uv.y - uTearY));
  float row = floor(uv.y * 96.0);
  uv.x += uTear * band * ((hash(vec2(row, floor(uTime * 40.0))) - 0.5) * 0.07 + 0.014);
  uv.x = clamp(uv.x, R.x + uPx.x, R.z - uPx.x);
  vec2 lp = (uv - R.xy) / (R.zw - R.xy) * 2.0 - 1.0;
  // electron-gun convergence error (worse toward the tube edges)
  float c = uPx.x * (uConv * (1.0 + 2.2 * dot(lp, lp)) + uTear * band * 2.0);
  vec3 col;
  col.r = S(uv + vec2(c, 0.0)).r;
  col.g = S(uv).g;
  col.b = S(uv - vec2(c, -c * 0.5)).b;
  // SECAM: narrow-band chroma smears to the right, luma stays sharp
  vec3 bl = vec3(0.0); float ws = 0.0;
  for (int i = 1; i <= 6; i++) {
    float w = 1.0 / float(i + 1);
    bl += S(uv - vec2(float(i) * uBleed * uPx.x * 1.7, 0.0)) * w; ws += w;
  }
  bl /= ws;
  float Y = dot(col, LUM);
  vec3 chroma = mix(col - Y, bl - dot(bl, LUM), 0.62);
  chroma.r *= 1.18;
  col = max(vec3(Y) + chroma, 0.0);
  col = mix(vec3(dot(col, LUM)) * uTint, col, uSat) * uGun;
  // phosphor persistence
  vec3 prev = texture(uPrev, vUv).rgb * vec3(uDecay * 0.95, uDecay, uDecay * 0.92);
  o = vec4(max(col, prev), 1.0);
}`;

// Pass 2: persistence buffer -> screen (tube glass)
const FS2 = COMMON + `
uniform sampler2D uTex;
uniform float uCurve, uFlicker, uNoise, uGlitch, uSeed;
uniform vec2 uPower;
uniform vec3 uGCol;
void main(){
  int ri = rectOf(vUv);
  if (ri < 0) { o = vec4(texture(uTex, vUv).rgb, 1.0); return; }
  vec4 R = uRects[ri];
  vec2 p = (vUv - R.xy) / (R.zw - R.xy) * 2.0 - 1.0;
  float r2 = dot(p, p);
  vec2 q = p * (1.0 + uCurve * r2) / (1.0 + uCurve);
  float pw = min(uPower.x, uPower.y);
  q /= max(uPower, vec2(0.004));
  float m = (1.0 - smoothstep(0.985, 1.0, abs(q.x))) * (1.0 - smoothstep(0.975, 1.0, abs(q.y)));
  m *= step(0.0005, pw);
  vec2 uv = R.xy + (q * 0.5 + 0.5) * (R.zw - R.xy);
  vec2 g01 = q * 0.5 + 0.5;
  float sd = uSeed + float(ri) * 7.3;
  // beat glitch, part 1: a few horizontal slices of the picture slip sideways (still pixel-sharp)
  if (uGlitch > 0.0) {
    float sl = hash(vec2(floor(g01.y * 22.0), sd * 2.3));
    if (sl > 1.0 - 0.10 * uGlitch) uv.x += (hash(vec2(sl, sd)) - 0.5) * 0.09 * (R.z - R.x);
  }
  vec3 col = texture(uTex, clamp(uv, R.xy, R.zw)).rgb;
  // halation: bright phosphor bleeds a soft glow into the glass around it (the core stays sharp)
  vec2 hp = 1.0 / vec2(textureSize(uTex, 0));
  vec3 halo = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec2 dv = vec2(cos(a), sin(a)) * hp;
    halo += max(texture(uTex, clamp(uv + dv * 4.0, R.xy, R.zw)).rgb - 0.45, 0.0);
    halo += max(texture(uTex, clamp(uv + dv * 10.0, R.xy, R.zw)).rgb - 0.45, 0.0) * 0.6;
  }
  col += halo * 0.03;
  // while the raster is collapsed the beam energy piles up into a white-cyan line
  col = mix(col, vec3(0.75, 1.0, 1.0), clamp((1.0 - pw) * 1.4, 0.0, 1.0) * step(pw, 0.98));
  col *= 1.0 + (1.0 - pw) * 3.0;
  col *= 1.0 - 0.11 * (0.5 + 0.5 * sin(uv.y * 360.0 * 6.28318));       // scanlines
  col *= 1.0 - 0.035 * sin(gl_FragCoord.x * 2.0944);                  // aperture grille
  col *= 1.0 + 0.022 * sin(uv.y * 7.0 - uTime * 1.9);                 // mains hum bar
  col *= 1.0 - 0.42 * pow(r2 * 0.5, 1.6);                             // vignette
  col *= 1.0 + uFlicker;
  // beat glitch: signal dropouts on top of a sharp picture — dead blocks, snow blocks, streak lines
  // (Everything is tinted with the tube's own phosphor colour and kept dim, so it sits on a dark
  // screen instead of flashing white.)
  if (uGlitch > 0.0) {
    float snow = hash(floor(gl_FragCoord.xy / 2.0) + fract(uTime * 7.0) * 113.0);
    float fine = hash(floor(g01 * vec2(34.0, 20.0)) + sd);
    float big = hash(floor(g01 * vec2(11.0, 7.0)) + sd * 1.7);
    // dropout blocks: the picture is cut to a faint phosphor-coloured grain
    if (fine > 1.0 - 0.030 * uGlitch || big > 1.0 - 0.020 * uGlitch) col = uGCol * (0.035 + 0.10 * snow * snow);
    // a few blocks latch: the signal in them goes to a flat dim glow
    else if (fine < 0.010 * uGlitch) col = max(col, uGCol * 0.16);
    float row = floor(g01.y * 150.0);
    float hl = hash(vec2(row, sd * 3.1));
    float seg = step(0.35, hash(vec2(floor(g01.x * 7.0 + hl * 9.0), row + sd)));
    if (hl > 1.0 - 0.035 * uGlitch) col += uGCol * (0.16 + 0.22 * snow) * seg;   // retrace streaks
    else if (hl < 0.012 * uGlitch) col *= 1.0 - 0.85 * seg;                       // dead lines
  }
  col += (hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * uNoise;
  col += 0.035 * smoothstep(0.9, 0.0, length(p - vec2(-0.55, 0.6)));  // glass glare
  o = vec4(max(col, 0.0) * m, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Shader compile: ' + gl.getShaderInfoLog(s));
  return s;
}
function program(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Program link: ' + gl.getProgramInfoLog(p));
  const cache = {};
  return { p, u: (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n))) };
}

export class CRTPipeline {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl; this.canvas = canvas;
    this.p1 = program(gl, VS, FS1);
    this.p2 = program(gl, VS, FS2);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.sceneTex = this._tex();
    this.fbo = [this._fbo(), this._fbo()];
    this.cur = 0;
    this.rects = new Float32Array(24);
    this.fullRects = new Float32Array(24); this.fullRects.set([0, 0, 1, 1], 0);   // one tube covering the whole frame
    RECT_LIST.forEach((r, i) => this.rects.set([r.x / W, 1 - (r.y + r.h) / H, (r.x + r.w) / W, 1 - r.y / H], i * 4));
  }

  _tex() {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  _fbo() {
    const gl = this.gl, tex = this._tex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex };
  }

  render(scene, fx) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);
    // upload the 2D cockpit frame
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene);

    const src = this.fbo[this.cur], dst = this.fbo[1 - this.cur], rects = fx.full ? this.fullRects : this.rects;
    // pass 1
    let P = this.p1;
    gl.useProgram(P.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(P.u('uScene'), 0); gl.uniform1i(P.u('uPrev'), 1);
    gl.uniform4fv(P.u('uRects'), rects);
    gl.uniform2f(P.u('uPx'), 1 / W, 1 / H);
    gl.uniform1f(P.u('uTime'), fx.time % 1000);
    gl.uniform1f(P.u('uConv'), fx.conv); gl.uniform1f(P.u('uBleed'), fx.bleed);
    gl.uniform1f(P.u('uTear'), fx.tear); gl.uniform1f(P.u('uTearY'), fx.tearY);
    gl.uniform1f(P.u('uJitter'), fx.jitter); gl.uniform1f(P.u('uDecay'), fx.decay);
    gl.uniform1f(P.u('uSat'), fx.sat);
    gl.uniform3fv(P.u('uGun'), fx.gun); gl.uniform3fv(P.u('uTint'), fx.tint);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // pass 2
    P = this.p2;
    gl.useProgram(P.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dst.tex);
    gl.uniform1i(P.u('uTex'), 0);
    gl.uniform4fv(P.u('uRects'), rects);
    gl.uniform1f(P.u('uTime'), fx.time % 1000);
    gl.uniform1f(P.u('uCurve'), fx.curve); gl.uniform1f(P.u('uFlicker'), fx.flicker);
    gl.uniform1f(P.u('uNoise'), fx.noise);
    gl.uniform3fv(P.u('uGCol'), fx.gcol || [1, 0.8, 0.5]);
    gl.uniform1f(P.u('uGlitch'), fx.glitch || 0); gl.uniform1f(P.u('uSeed'), fx.seed || 0);
    gl.uniform2f(P.u('uPower'), fx.power[0], fx.power[1]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.cur = 1 - this.cur;
  }
}
