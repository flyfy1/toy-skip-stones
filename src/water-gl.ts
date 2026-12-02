// The lake (spec section 3, "The water"): one full-screen fragment shader over the water rectangle, no simulation
// buffers. Each pixel finds its point on the lake (X, z), builds a surface normal from scrolling value-noise wavelets
// and up to 24 analytic ring packets, reflects the view ray and looks the result up in the sky and shore textures
// (drawn once by scene.ts). The moon's broken path and the rings' orange-and-dark crests come out of the reflection.
import { CAM_H, D, FAR_Z, FOCAL, HORIZON, NEAR_Y, SHORE_Y } from './view'

const f = (n: number) => n.toFixed(4)

export const MAX_SRC = 24

export interface Source {
  X: number
  z: number
  /** birth time on the shader clock (s) */
  t: number
  A: number
}

const VS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`

const FS = `#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif
precision highp float;
uniform vec4 uMap;      // design = frag * (a, c) + (b, d)
uniform float uTime;
uniform vec4 uSrc[${MAX_SRC}];
uniform int uN;
uniform float uPx;      // device px per design px
uniform sampler2D uSky;
uniform vec4 uSkyR;     // sky texture rect in design units: x0, y0, w, h
uniform sampler2D uShore;
uniform vec4 uShoreR;
uniform float uRing;    // ring slope
uniform float uWave;    // wavelet slope

const float F = ${f(FOCAL)};
const float CH = ${f(CAM_H)};
const float DC = ${f(D)};
const float HZ = ${f(HORIZON)};
const float SY = ${f(NEAR_Y - HORIZON)};
const float NY = ${f(NEAR_Y)};
const float FZ = ${f(FAR_Z)};
const float PI2 = 6.2831853;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// value noise and its gradient
vec3 noised(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  vec2 u = f * f * (3.0 - 2.0 * f);
  vec2 du = 6.0 * f * (1.0 - f);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  float k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}

void main() {
  vec2 dp = gl_FragCoord.xy * uMap.xz + uMap.yw;   // design px
  float sy = (dp.y - HZ) / SY;                      // s(z)
  float z = DC / sy - DC;
  float X = (dp.x - 195.0) / (73.0 * sy);
  // a pixel's footprint on the water, in metres (z is stretched far out)
  float fz = (z + DC) * (z + DC) / (SY * DC) / uPx;
  float fx = 1.0 / (73.0 * sy * uPx);

  // base wavelets: two octaves of value noise in world space, longer across than along (wind ripples), drifting.
  // Each octave fades out well before a pixel spans its wavelength, so the far band breaks into soft streaks, not
  // one-pixel dashes.
  vec2 g = vec2(0.0);
  vec2 drift = vec2(0.05, -0.14) * uTime;
  vec2 st = vec2(0.32, 1.0);
  vec3 n1 = noised((vec2(X, z) + drift) * st / 0.5);
  g += n1.yz * st * exp(-pow(fz * 3.2 / 0.5, 2.0));
  vec3 n2 = noised((vec2(X, z) + drift * 1.6 + vec2(17.3, 3.1)) * st / 0.13);
  g += 0.8 * n2.yz * st * exp(-pow(fz * 3.2 / 0.13, 2.0));
  // far out, where both octaves have faded, a long low swell keeps the mirror alive with wide, gentle breaks
  vec3 n0 = noised((vec2(X, z) + drift * 0.7 + vec2(5.7, 9.2)) * vec2(0.12, 0.55));
  g += 0.32 * n0.yz * vec2(0.12, 0.55) / 0.5 * smoothstep(4.0, 14.0, z);
  g *= uWave;

  // rings: travelling wave packets at radius c * age, c = 0.9 m/s, wavelength 0.35 m, packet width 1.2 wavelengths
  const float K = PI2 / 0.35;
  const float WP = 0.42;
  for (int i = 0; i < ${MAX_SRC}; i++) {
    if (i >= uN) break;
    vec4 s = uSrc[i];
    float age = uTime - s.z;
    if (age < 0.0 || age > 6.0) continue;
    vec2 d = vec2(X - s.x, z - s.y);
    float r = length(d) + 1e-4;
    float R = 0.9 * age;
    float u = r - R;
    if (abs(u) > 2.5) continue;
    vec2 dir = d / r;
    float fp = length(dir * vec2(fx, fz));
    float amp = uRing * s.w / (1.0 + 1.5 * age) * smoothstep(6.0, 4.2, age) * smoothstep(0.0, 0.08, age);
    float env = exp(-(u * u) / (WP * WP));
    // the oscillating packet, fading where a pixel spans a wavelength...
    float osc = exp(-pow(fp * K * 0.3, 2.0));
    float dr = (-sin(K * u) - cos(K * u) * 2.0 * u / (WP * WP * K)) * env * osc;
    // ...into one smooth crest, a band as thin as the pixel allows, so a far ring is still a line
    float wb = max(WP * 0.6, fp * 1.3);
    float eb = exp(-(u * u) / (wb * wb));
    dr += (1.0 - osc) * (-2.0 * u / (wb * wb)) * eb * 0.16 * WP;
    g += amp * dr * dir;
  }

  vec3 nrm = normalize(vec3(-g.x, 1.0, -g.y));
  vec3 P = vec3(X, 0.0, z);
  vec3 eye = vec3(0.0, CH, -DC);
  vec3 v = normalize(P - eye);
  vec3 rf = reflect(v, nrm);
  rf.y = max(rf.y, 0.002);
  rf.z = max(rf.z, 0.05);

  // The picture behind the lake (the far shore, and the painted sky behind it) is treated as a backdrop standing on
  // the far waterline at z = 45: the reflected ray meets it at a point of that picture. On flat water this mirrors
  // the picture about the waterline, so the orange band lies along the far shore and the moon's path in mid-lake.
  float t = (FZ - z) / rf.z;
  vec3 hit = P + rf * t;
  vec2 sh = vec2(195.0 + F * hit.x / (FZ + DC), HZ + F * (CH - hit.y) / (FZ + DC));
  vec3 sky = texture2D(uSky, (sh - uSkyR.xy) / uSkyR.zw).rgb;
  // the shore's silhouette, blurred vertically by how far the reflected point moves from one pixel to the next
  // (5 taps): where wavelets sweep the ray across the hills' edge, the broken reflection becomes a wide, soft,
  // low-contrast streak instead of a pixel-thin black sliver
#ifdef GL_OES_standard_derivatives
  float dsh = abs(dFdy(sh.y)) + 0.5 * abs(dFdx(sh.y));
#else
  float dsh = 1.0 + fz * 12.0;
#endif
  float sp = clamp(0.8 + dsh * 0.9, 0.8, 16.0);
  vec2 su = vec2(0.0, sp / uShoreR.w);
  vec2 sc = (sh - uShoreR.xy) / uShoreR.zw;
  vec4 shore = texture2D(uShore, sc) * 0.36 + (texture2D(uShore, sc + su) + texture2D(uShore, sc - su)) * 0.22
             + (texture2D(uShore, sc + su * 2.2) + texture2D(uShore, sc - su * 2.2)) * 0.1;
  // where a wavelet throws the ray far from the flat mirror's point (deep into the hills, or out of them), a blur
  // cannot help: lean toward the calm reflection, so a break reads as a soft, half-tone streak, never a black sliver
  vec3 rf0 = vec3(v.x, -v.y, v.z);
  float t0 = (FZ - z) / max(rf0.z, 0.05);
  float sh0 = HZ + F * (CH - t0 * rf0.y) / (FZ + DC);
  vec2 sc0 = vec2(sc.x, (sh0 - uShoreR.y) / uShoreR.w);
  vec4 calm = texture2D(uShore, sc0) * 0.5 + (texture2D(uShore, sc0 + su) + texture2D(uShore, sc0 - su)) * 0.25;
  shore = mix(shore, calm, smoothstep(3.0, 24.0, abs(sh.y - sh0)) * 0.6);
  shore *= 0.93;
  vec3 refl = sky * (1.0 - shore.a) + shore.rgb;
  // the moon and the lit window are brighter than the texture can hold
  float lum = dot(refl, vec3(0.3, 0.55, 0.15));
  refl += refl * smoothstep(0.72, 0.95, lum) * 1.6;

  // Fresnel: a mirror far out, dark water at your feet
  float cosT = clamp(dot(-v, nrm), 0.0, 1.0);
  float fr = clamp(0.04 + pow(1.0 - cosT, 1.8), 0.0, 1.0);
  vec3 deep = vec3(0.055, 0.102, 0.180);
  deep *= 0.8 + 0.25 * smoothstep(NY, NY - 170.0, dp.y);
  vec3 col = mix(deep, refl, fr);
  // the bank's shadow on the last metre
  col *= 1.0 - 0.35 * smoothstep(NY - 25.0, NY, dp.y);
  col += (hash(gl_FragCoord.xy + fract(uTime) * 17.0) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`

export class GLWater {
  readonly gl: WebGLRenderingContext
  private u: Record<string, WebGLUniformLocation | null> = {}
  private tex: WebGLTexture[] = []
  private srcBuf = new Float32Array(MAX_SRC * 4)
  lost = false
  renderer = ''

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = (canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }) as WebGLRenderingContext | null)
    if (!gl) throw new Error('no webgl')
    this.gl = gl
    gl.getExtension('OES_standard_derivatives')
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s))
      return s
    }
    const p = gl.createProgram()!
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS))
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p))
    gl.useProgram(p)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(p, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    for (const n of ['uMap', 'uTime', 'uSrc', 'uN', 'uPx', 'uSky', 'uSkyR', 'uShore', 'uShoreR', 'uRing', 'uWave']) this.u[n] = gl.getUniformLocation(p, n)
    gl.uniform1i(this.u.uSky, 0)
    gl.uniform1i(this.u.uShore, 1)
    gl.uniform1f(this.u.uRing, 0.8)
    gl.uniform1f(this.u.uWave, 0.08)
    for (let i = 0; i < 2; i++) {
      const t = gl.createTexture()!
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      this.tex.push(t)
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    this.renderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.lost = true
    })
  }

  setSlopes(ring: number, wave: number) {
    this.gl.uniform1f(this.u.uRing, ring)
    this.gl.uniform1f(this.u.uWave, wave)
  }

  /** Upload a reflection texture: 0 the sky (opaque), 1 the shore (premultiplied alpha); rect in design units. */
  texture(i: 0 | 1, img: HTMLCanvasElement, rect: [number, number, number, number]) {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0 + i)
    gl.bindTexture(gl.TEXTURE_2D, this.tex[i])
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    gl.uniform4f(i ? this.u.uShoreR : this.u.uSkyR, ...rect)
  }

  /** Draw the lake. The canvas covers the screen's width and design y SHORE_Y..NEAR_Y (scale k, x offset ox). */
  draw(time: number, sources: Source[], k: number, ox: number) {
    const gl = this.gl
    const c = this.canvas
    const px = c.width / (c.clientWidth || 1) // device px per CSS px
    gl.viewport(0, 0, c.width, c.height)
    const a = 1 / (px * k)
    gl.uniform4f(this.u.uMap, a, -ox / k, -a, SHORE_Y + c.height * a)
    gl.uniform1f(this.u.uPx, px * k)
    gl.uniform1f(this.u.uTime, time)
    const n = Math.min(MAX_SRC, sources.length)
    for (let i = 0; i < n; i++) {
      const s = sources[i]
      this.srcBuf[i * 4] = s.X
      this.srcBuf[i * 4 + 1] = s.z
      this.srcBuf[i * 4 + 2] = s.t
      this.srcBuf[i * 4 + 3] = s.A
    }
    gl.uniform4fv(this.u.uSrc, this.srcBuf)
    gl.uniform1i(this.u.uN, n)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
