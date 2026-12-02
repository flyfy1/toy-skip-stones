// Skipping Stones / 打水漂: a lake at dusk and a pile of flat stones. Pick the top one up, flick it upward and let go;
// the release speed sets the skips (model.ts), the direction sets where. Each touch leaves a ring on the water that
// keeps spreading after the stone is gone.
//
// Three layers: a still 2D background (sky, far shore, bank, the pile's lower stones), the water (one WebGL shader,
// or a 2D fallback) over design y SHORE_Y..NEAR_Y, and a 2D overlay (the top stone, the stone in flight, spray,
// numbers, the duck, foam). Everything that moves on the water is a pure function of the clock and the list of
// throws, so a `?shot=` still is just a clock value and a throw. Events (sounds, lines, GA) fire from the frame loop.
import { type Throw, type Touch, T0, simulate, stoneAt } from './model'
import { drawBank, drawPile, drawShore, drawSky, foamStrip, rng, stoneSprite } from './scene'
import { DH, DUCK, FAR_Z, type Layout, NEAR_Y, PILE, SHORE_Y, XOf, layout, lift, s, wx, wy, zOf } from './view'
import { GLWater, type Source } from './water-gl'
import { Water2D } from './water-2d'
import { sound } from './sound'
import { haptic } from './engine/juice'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const NOGL = Q.has('nogl')

// ?seed=<n> makes every random choice repeatable (dev, and the gate stills)
if (Q.has('seed') && (import.meta.env.DEV || SHOT)) Math.random = rng(Number(Q.get('seed')) || 1)

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const SPRAY_LIFE = 0.35
const NUM_LIFE = 1.2
const COUNT_LIFE = 1.5
const NEXT_AFTER = 1.6
const SLIDE = 0.2
const SNAP_AFTER = 0.4
const PLOP_FOR = 4
const DUCK_SLEEP = 20

/** A label on a stone: its text and its id (1–12 in the built-in list, 0 for the player's own). */
export interface Label {
  text: string
  id: number
}

interface Flight {
  th: Throw
  /** clock time of the release */
  t0: number
  /** where it left the hand (design px) */
  rx: number
  ry: number
  label: Label
  seed: number
  /** touches already handled by the frame loop (sounds, lines) */
  done: number
  settled: boolean
}

export interface EndInfo {
  th: Throw
  label: Label
  /** where it ended, CSS px (for the portal bubble) */
  at: () => readonly [number, number]
}

export interface GameHooks {
  onReady(): void
  /** the first time a stone is picked up */
  onFirst?(): void
  /** a stone is thrown (or lobbed) */
  onRelease?(th: Throw, label: Label): void
  /** the stone has sunk, or landed on the far bank */
  onEnd?(e: EndInfo): void
  /** 0.4 s after the end: the whole trail is on the water (the share picture) */
  onSettled?(e: EndInfo): void
  /** a ring crossed the moon's path for the first time this visit */
  onMoon?(): void
  /** the duck woke up (n: times this visit) */
  onDuck?(n: number): void
  /** a short tap on the pile */
  onPileTap?(at: () => readonly [number, number]): void
}

export interface GameApi {
  /** the stones' labels: the player's own (in order) first, then the built-in list */
  setLabels(own: string[], first?: Label | null): void
  snapshot(): HTMLCanvasElement
  dispose(): void
}

/** The ring amplitude for each touch: 1 for the first skip, falling with the speed, 1.4 for the sink, 2 for a lob. */
function sourcesOf(f: Flight, clock: number, out: Source[]) {
  const { th } = f
  for (const tc of th.touches) {
    const t = f.t0 + tc.t
    if (t > clock || clock - t > 6) continue
    if (tc.kind === 'bank') continue
    const A = tc.kind === 'lob' ? 2 : tc.kind === 'sink' ? 1.4 : Math.sqrt(tc.v / th.v0)
    out.push({ X: tc.X, z: tc.z, t, A })
  }
}

export function startGame(host: HTMLElement, hooks: GameHooks, builtIn: string[]): GameApi {
  const bg = document.createElement('canvas')
  const fx = document.createElement('canvas')
  let waterCanvas = document.createElement('canvas')
  for (const c of [bg, waterCanvas, fx]) {
    c.style.position = 'fixed'
    c.style.left = '0'
    host.appendChild(c)
  }
  fx.style.touchAction = 'none'
  let gl: GLWater | null = null
  let w2: Water2D | null = null
  /** the GL context is gone: the same lake in 2D, on a fresh canvas */
  const fallback = () => {
    const c = document.createElement('canvas')
    c.style.position = 'fixed'
    c.style.left = '0'
    host.replaceChild(c, waterCanvas)
    waterCanvas = c
    gl = null
    w2 = new Water2D(c)
    document.body.dataset.gl = 'none'
    resize()
  }
  if (!NOGL) {
    try {
      gl = new GLWater(waterCanvas)
    } catch {
      gl = null
    }
  }
  if (!gl) w2 = new Water2D(waterCanvas)
  document.body.dataset.gl = gl ? gl.renderer : 'none'

  let L: Layout = layout(innerWidth, innerHeight, 1)
  let pileX: number = PILE.x
  let pileShift = 0
  let waterDpr = 2
  let lit = false
  let clock = 0
  const flights: Flight[] = []
  const builtins: Label[] = builtIn.map((text, i) => ({ text, id: i + 1 }))
  let labels: Label[] = builtins.slice()
  let labelIdx = 0
  let topSprite: HTMLCanvasElement | null = null
  let foam: HTMLCanvasElement | null = null
  let held: { x: number; y: number; t: number; x0: number; y0: number; samples: [number, number, number][] } | null = null
  /** clock time the current pile-top stone arrived (for its slide), or -1 while there is none */
  let topAt = 0
  let wiggleAt = -9
  let moonDone = false
  /** bubbles rising where a lob went down: [X, z, clock] */
  const plops: [number, number, number][] = []

  const TONES = ['#A7A49D', '#9C9EA2', '#B3AFA6', '#9A9894', '#A9A7A1']
  const label = () => labels[Math.max(0, labelIdx) % labels.length]

  // ---- the duck: asleep at (-4, 12); a skip within 1.5 m wakes it and it paddles 3 m off ----
  const duck = { X: DUCK.X, z: DUCK.z, fromX: DUCK.X, fromZ: DUCK.z, moveAt: -99, wakeAt: -99, n: 0 }
  const duckWake: Source[] = []
  const duckPos = (t: number) => {
    const u = Math.min(1, Math.max(0, (t - duck.moveAt) / 2.5))
    const e = u * u * (3 - 2 * u)
    return { X: duck.fromX + (duck.X - duck.fromX) * e, z: duck.fromZ + (duck.z - duck.fromZ) * e }
  }
  const duckAwake = (t: number) => t >= duck.wakeAt && t - duck.wakeAt < DUCK_SLEEP
  /** a throw is coming: if one of its touches lands near the duck, it wakes then (or just before, if it would be hit) */
  function duckCheck(f: Flight) {
    if (SHOT) return
    const p = duckPos(f.t0)
    for (const tc of f.th.touches) {
      if (tc.kind === 'bank') continue
      const d = Math.hypot(tc.X - p.X, tc.z - p.z)
      if (d >= 1.5) continue
      const when = f.t0 + tc.t - (d < 0.5 ? 0.45 : -0.05)
      // paddle away from the touch, 3 m, staying on the lake
      const ax = (p.X - tc.X) / (d || 1)
      const az = (p.z - tc.z) / (d || 1)
      const dir = d < 0.05 ? [-1, 0] : [ax, az]
      duck.fromX = p.X
      duck.fromZ = p.z
      duck.X = p.X + dir[0] * 3
      duck.z = Math.min(35, Math.max(4, p.z + dir[1] * 3))
      duck.moveAt = when
      duck.wakeAt = when
      duckWake.push({ X: p.X, z: p.z, t: when + 0.2, A: 0.3 }, { X: (p.X + duck.X) / 2, z: (p.z + duck.z) / 2, t: when + 1.3, A: 0.25 })
      duckQueue = when
      return
    }
  }
  let duckQueue = -1

  function bakeTextures() {
    if (!gl) return
    // the sky texture: design x0-30 .. x1+30, y -260 .. 382; the shore: same x, y 296 .. 386 (premultiplied alpha)
    const x0 = L.x0 - 30
    const x1 = L.x1 + 30
    const wDes = x1 - x0
    const sc = Math.min(2, 2048 / wDes)
    const sky = document.createElement('canvas')
    sky.width = Math.ceil(wDes * sc)
    sky.height = Math.ceil(642 * sc)
    const c = sky.getContext('2d')!
    c.setTransform(sc, 0, 0, sc, -x0 * sc, 260 * sc)
    // (no shore in this one: the shader lays the blurred shore texture over it)
    drawSky(c, x0, x1, -260)
    gl.texture(0, sky, [x0, -260, sky.width / sc, sky.height / sc])
    const sh = document.createElement('canvas')
    const ss = Math.min(4, 4096 / wDes)
    sh.width = Math.ceil(wDes * ss)
    sh.height = Math.ceil(104 * ss)
    const d = sh.getContext('2d')!
    d.setTransform(ss, 0, 0, ss, -x0 * ss, -296 * ss)
    drawShore(d, x0, x1, lit)
    // the bank carries on below the waterline, so the shader's blur never reaches past it into empty texture
    d.fillStyle = '#090C18'
    d.fillRect(x0, SHORE_Y - 0.5, x1 - x0, 400 - SHORE_Y)
    gl.texture(1, sh, [x0, 296, sh.width / ss, sh.height / ss])
  }

  function drawBackground() {
    const dpr = L.dpr
    bg.width = Math.round(L.W * dpr)
    bg.height = Math.round(L.H * dpr)
    bg.style.width = L.W + 'px'
    bg.style.height = L.H + 'px'
    const c = bg.getContext('2d', { alpha: false })!
    c.setTransform(dpr * L.k, 0, 0, dpr * L.k, dpr * L.ox, dpr * L.oy)
    drawSky(c, L.x0, L.x1, L.y0)
    drawShore(c, L.x0, L.x1, lit)
    drawBank(c, L.x0, L.x1, DH + 4)
    drawPile(c, pileX, pileShift)
  }

  function makeTop() {
    const i = Math.max(0, labelIdx)
    topSprite = stoneSprite(label().text, TONES[i % TONES.length], 101 + i, L.k * L.dpr)
  }

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2)
    L = layout(innerWidth, innerHeight, dpr)
    // the pile sits at the bottom centre, moved left on a phone so the Share and More pills do not cover its label
    pileX = Math.min(PILE.x, (L.W - 196 - L.ox) / L.k - PILE.w / 2 - 6)
    drawBackground()
    fx.width = Math.round(L.W * dpr)
    fx.height = Math.round(L.H * dpr)
    fx.style.width = L.W + 'px'
    fx.style.height = L.H + 'px'
    fx.style.top = '0'
    bg.style.top = '0'
    const top = L.oy + SHORE_Y * L.k
    const h = (NEAR_Y - SHORE_Y) * L.k
    const wd = Math.min(waterDpr, dpr)
    waterCanvas.style.top = top + 'px'
    waterCanvas.style.width = L.W + 'px'
    waterCanvas.style.height = h + 'px'
    waterCanvas.width = Math.round(L.W * wd)
    waterCanvas.height = Math.round(h * wd)
    bakeTextures()
    foam = foamStrip(L.x0, L.x1, L.k * dpr)
    makeTop()
  }

  /** design px -> CSS px */
  const css = (x: number, y: number) => [L.ox + x * L.k, L.oy + y * L.k] as const

  // ---- drawing ----
  const fxc = fx.getContext('2d')!
  const srcs: Source[] = []

  function drawWater() {
    srcs.length = 0
    for (const f of flights) sourcesOf(f, clock, srcs)
    for (const d of duckWake) if (clock - d.t < 6 && clock >= d.t) srcs.push(d)
    srcs.sort((a, b) => b.t - a.t)
    if (gl) {
      if (gl.lost) return fallback()
      gl.draw(clock, srcs, L.k, L.ox)
    } else w2!.draw(L, clock, srcs, lit)
  }

  /** the stone in flight, as seen from the bank: a flat ellipse, spinning (its width pulses), with a short streak */
  function drawFlight(c: CanvasRenderingContext2D, f: Flight) {
    const t = clock - f.t0
    if (t > f.th.end + 0.05 && !f.th.far) return
    const at = (tt: number) => {
      const p = stoneAt(f.th, Math.min(tt, f.th.end))
      let x = wx(p.X, p.z)
      let y = wy(p.z) - lift(p.h, p.z)
      let w = 52 * s(p.z) + 5
      if (tt < T0) {
        // out of the hand: from the release point onto the line of flight
        const u = Math.max(0, tt / T0)
        const e = u * u * (3 - 2 * u)
        x = f.rx + (x - f.rx) * e
        y = f.ry + (y - f.ry) * e
        w = 70 + (w - 70) * e
      }
      return { x, y, w }
    }
    if (f.th.far && t >= f.th.end) {
      // resting on the far bank, at the waterline
      const x = wx(f.th.endX, FAR_Z)
      c.fillStyle = 'rgba(176,174,166,0.95)'
      c.beginPath()
      c.ellipse(x, SHORE_Y - 1, 3.2, 1.3, 0, 0, Math.PI * 2)
      c.fill()
      return
    }
    if (!REDUCED) {
      for (let k = 3; k >= 1; k--) {
        const p = at(t - k / 60)
        c.fillStyle = `rgba(210,206,198,${0.13 * (4 - k)})`
        c.beginPath()
        c.ellipse(p.x, p.y, p.w / 2, Math.max(0.9, p.w * 0.15), 0, 0, Math.PI * 2)
        c.fill()
      }
    }
    const p = at(t)
    const pulse = 1 - 0.15 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 9))
    const w = p.w * pulse
    const h = Math.max(1.6, p.w * 0.32)
    const g = c.createLinearGradient(0, p.y - h / 2, 0, p.y + h / 2)
    g.addColorStop(0, '#E2DED4')
    g.addColorStop(0.5, '#A8A6A0')
    g.addColorStop(1, '#4A4A4C')
    c.fillStyle = g
    c.beginPath()
    c.ellipse(p.x, p.y, w / 2, h / 2, 0, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = 'rgba(255,196,140,0.7)'
    c.lineWidth = Math.max(0.6, h * 0.14)
    c.beginPath()
    c.ellipse(p.x, p.y, w / 2, h / 2, 0, Math.PI * 1.1, Math.PI * 1.9)
    c.stroke()
  }

  /** droplets thrown forward and up from each touch; positions are worked out from the touch and their age */
  function drawSpray(c: CanvasRenderingContext2D, f: Flight) {
    for (const tc of f.th.touches) {
      const age = clock - f.t0 - tc.t
      if (age < 0 || age > SPRAY_LIFE) continue
      const r = rng(f.seed * 131 + Math.round(tc.t * 1000))
      const n = tc.kind === 'skip' ? 6 + Math.floor(r() * 5) : tc.kind === 'bank' ? 0 : 12
      const fwd = tc.kind === 'skip' ? 1 : 0
      const life = 1 - age / SPRAY_LIFE
      for (let i = 0; i < n; i++) {
        const sp = 1.5 + r() * 1.5
        const el = 0.6 + r() * 0.7
        const az = (r() - 0.5) * (fwd ? 1.2 : Math.PI * 2)
        const vh = sp * Math.sin(el)
        const vz = (fwd ? Math.cos(az) : Math.cos(az) * 0.4) * sp * Math.cos(el)
        const vX = Math.sin(az) * sp * Math.cos(el) * (fwd ? 1 : 0.4)
        const h = vh * age - 4.9 * age * age
        if (h < -0.02) continue
        const z = tc.z + vz * age
        const X = tc.X + vX * age
        const x = wx(X, z)
        const y = wy(z) - lift(Math.max(0, h), z)
        const d = Math.max(1.4, 2.6 * s(z))
        c.fillStyle = `rgba(255,${196 + Math.floor(r() * 40)},${140 + Math.floor(r() * 50)},${life})`
        c.fillRect(x - d / 2, y - d / 2, d, d)
      }
      // the white flick of the splash itself, in the first moment
      if (age < 0.12) {
        const ss = s(tc.z)
        const k = 1 - age / 0.12
        c.fillStyle = `rgba(255,236,214,${0.7 * k})`
        c.beginPath()
        c.ellipse(wx(tc.X, tc.z), wy(tc.z) - 4 * ss, Math.max(1.2, 6 * ss), Math.max(1.2, 5 * ss * (1 + age * 6)), 0, 0, Math.PI * 2)
        c.fill()
      }
    }
  }

  const NUM_FONT = 'ui-sans-serif, system-ui, -apple-system, "PingFang SC", sans-serif'
  function drawNumbers(c: CanvasRenderingContext2D, f: Flight) {
    c.textAlign = 'center'
    c.textBaseline = 'alphabetic'
    for (const tc of f.th.touches) {
      const age = clock - f.t0 - tc.t
      if (age < 0) continue
      const x = wx(tc.X, tc.z)
      const y = wy(tc.z)
      const ss = s(tc.z)
      if (tc.kind === 'skip' && age < NUM_LIFE) {
        const a = age < 0.1 ? age / 0.1 : 1 - (age - 0.1) / (NUM_LIFE - 0.1)
        const m = Math.max(0.62, ss)
        c.font = `700 ${16 * m}px ${NUM_FONT}`
        c.lineWidth = 2.5
        c.strokeStyle = `rgba(14,20,40,${0.4 * a})`
        const ny = y - 11 * m - (REDUCED ? 0 : age * 6 * m)
        c.strokeText(String(tc.n), x, ny)
        c.fillStyle = `rgba(255,228,190,${0.92 * a})`
        c.fillText(String(tc.n), x, ny)
      }
      if ((tc.kind === 'sink' || tc.kind === 'bank' || tc.kind === 'lob') && age < COUNT_LIFE + 0.4) {
        const u = Math.min(1, age / 0.6)
        const rise = REDUCED ? 30 : 30 * u * (2 - u)
        const a = age < 0.12 ? age / 0.12 : age > COUNT_LIFE ? 1 - (age - COUNT_LIFE) / 0.4 : 1
        const by = tc.kind === 'bank' ? SHORE_Y - 6 : y
        c.font = `700 40px ${NUM_FONT}`
        c.lineWidth = 4
        c.strokeStyle = `rgba(14,20,40,${0.45 * a})`
        c.strokeText(String(f.th.skips), x, by - 10 - rise)
        c.fillStyle = `rgba(255,232,200,${a})`
        c.fillText(String(f.th.skips), x, by - 10 - rise)
      }
    }
  }

  /** bubbles rising where a lob went down, for 4 s */
  function drawPlops(c: CanvasRenderingContext2D) {
    for (const [X, z, t] of plops) {
      const age = clock - t
      if (age < 0 || age > PLOP_FOR) continue
      const x = wx(X, z)
      const y = wy(z)
      const ss = s(z)
      for (let i = 0; i < 4; i++) {
        const ph = (age * 1.3 + i * 0.27) % 1
        const a = (1 - ph) * Math.min(1, (PLOP_FOR - age) / 0.6)
        const bx = x + Math.sin(i * 2.1 + age * 3) * 4 * ss
        c.strokeStyle = `rgba(255,226,190,${0.55 * a})`
        c.lineWidth = 0.8
        c.beginPath()
        c.ellipse(bx, y - ph * 3 * ss, (1.2 + ph * 2.4) * ss + 0.6, (0.5 + ph) * ss + 0.3, 0, 0, Math.PI * 2)
        c.stroke()
      }
    }
  }

  /** the duck: a dark shape, its back rimmed by the orange sky; asleep (head tucked, bobbing 1 px) or awake (head up) */
  function drawDuck(c: CanvasRenderingContext2D) {
    const p = duckPos(clock)
    const ss = s(p.z)
    const x = wx(p.X, p.z)
    const y = wy(p.z) + Math.sin(clock * 1.7) * 0.5
    const L0 = 48 * ss
    const awake = duckAwake(clock)
    const face = duck.X >= duck.fromX ? 1 : -1
    for (const refl of [true, false]) {
      c.save()
      c.translate(x, y)
      if (refl) {
        c.globalAlpha = 0.28
        c.scale(1, -0.6)
      }
      c.scale(awake ? face : 1, 1)
      duckShape(c, L0, awake)
      c.fillStyle = refl ? '#05070F' : '#0A0D18'
      c.fill()
      if (!refl) {
        c.strokeStyle = 'rgba(242,166,90,0.55)'
        c.lineWidth = 0.7
        c.beginPath()
        c.ellipse(-L0 * 0.05, -L0 * 0.2, L0 * 0.42, L0 * 0.22, 0, Math.PI * 1.15, Math.PI * 1.75)
        c.stroke()
        c.fillStyle = 'rgba(255,190,130,0.35)'
        c.fillRect(-L0 * 0.55, 0, L0 * 1.1, 0.7)
      }
      c.restore()
    }
  }
  function duckShape(c: CanvasRenderingContext2D, L0: number, awake: boolean) {
    c.beginPath()
    // body: a low teardrop, tail up at the right
    c.moveTo(-L0 * 0.5, 0)
    c.quadraticCurveTo(-L0 * 0.55, -L0 * 0.32, -L0 * 0.1, -L0 * 0.36)
    c.quadraticCurveTo(L0 * 0.3, -L0 * 0.36, L0 * 0.55, -L0 * 0.3)
    c.quadraticCurveTo(L0 * 0.45, -L0 * 0.1, L0 * 0.38, 0)
    c.closePath()
    if (awake) {
      // neck and head up, bill forward (to the left before the flip)
      c.moveTo(-L0 * 0.3, -L0 * 0.3)
      c.lineTo(-L0 * 0.36, -L0 * 0.62)
      c.lineTo(-L0 * 0.22, -L0 * 0.62)
      c.lineTo(-L0 * 0.16, -L0 * 0.3)
      c.closePath()
      c.moveTo(-L0 * 0.17, -L0 * 0.68)
      c.ellipse(-L0 * 0.3, -L0 * 0.68, L0 * 0.13, L0 * 0.11, 0, 0, Math.PI * 2)
      c.moveTo(-L0 * 0.4, -L0 * 0.7)
      c.lineTo(-L0 * 0.58, -L0 * 0.66)
      c.lineTo(-L0 * 0.4, -L0 * 0.62)
      c.closePath()
    } else {
      // head tucked onto the back
      c.moveTo(-L0 * 0.05, -L0 * 0.36)
      c.ellipse(-L0 * 0.18, -L0 * 0.4, L0 * 0.17, L0 * 0.13, -0.3, 0, Math.PI * 2)
    }
  }

  function drawOverlay() {
    const c = fxc
    const dpr = L.dpr
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, fx.width, fx.height)
    c.setTransform(dpr * L.k, 0, 0, dpr * L.k, dpr * L.ox, dpr * L.oy)
    drawDuck(c)
    drawPlops(c)
    for (const f of flights) drawNumbers(c, f)
    for (const f of flights) drawSpray(c, f)
    for (const f of flights) drawFlight(c, f)
    // foam at the water's edge, moving 2 px back and forth every 4 s
    if (foam) {
      const dy = REDUCED ? 0 : Math.sin((clock / 4) * Math.PI * 2)
      c.drawImage(foam, L.x0, NEAR_Y - 4 + dy, L.x1 - L.x0, 8)
    }
    // the top stone of the pile, or in the hand
    if (topSprite && topAt >= 0) {
      const sw = topSprite.width / (L.k * dpr)
      const sh = topSprite.height / (L.k * dpr)
      let cx = pileX
      let cy = PILE.y
      const u = Math.min(1, (clock - topAt) / SLIDE)
      if (u < 1) cy += (1 - u * u * (3 - 2 * u)) * 60
      const wg = clock - wiggleAt
      if (wg < 0.3) cx += Math.sin(wg * 60) * 2.5 * (1 - wg / 0.3)
      if (held) {
        cx = held.x
        cy = held.y
      }
      c.drawImage(topSprite, cx - sw / 2, cy - (PILE.h / 2 + 10), sw, sh)
    }
  }

  function render() {
    drawWater()
    drawOverlay()
  }

  // ---- play ----
  const toDesign = (e: PointerEvent): [number, number] => [(e.clientX - L.ox) / L.k, (e.clientY - L.oy) / L.k]
  let first = true
  let nextAt = -1
  let seed = 1
  const throwStone = (vf: number, angle: number, rx: number, ry: number) => {
    const th = simulate(vf, angle)
    if (th.kind === 'back') return
    const f: Flight = { th, t0: clock, rx, ry, label: label(), seed: seed++, done: 0, settled: false }
    flights.push(f)
    duckCheck(f)
    topAt = -1
    nextAt = clock + th.end + NEXT_AFTER
    sound.throw(th.v0 || 1.5)
    hooks.onRelease?.(th, f.label)
  }
  const onPile = (x: number, y: number) => Math.abs(x - pileX) < 70 && y > PILE.y - 40 && y < PILE.y + 70
  const onDown = (e: PointerEvent) => {
    sound.unlock()
    if (topAt < 0 || clock - topAt < SLIDE) return
    const [x, y] = toDesign(e)
    if (y < 500) return
    fx.setPointerCapture?.(e.pointerId)
    held = { x, y: y - 50, t: performance.now(), x0: x, y0: y, samples: [[performance.now(), x, y]] }
    sound.pick()
    haptic(6)
    if (first) {
      first = false
      hooks.onFirst?.()
    }
  }
  const onMove = (e: PointerEvent) => {
    if (!held) return
    const [x, y] = toDesign(e)
    held.x = x
    held.y = y - 50
    held.samples.push([performance.now(), x, y])
    if (held.samples.length > 40) held.samples.shift()
  }
  const onUp = (e: PointerEvent) => {
    if (!held) return
    const now = performance.now()
    const [x, y] = toDesign(e)
    held.samples.push([now, x, y])
    const S = held.samples
    let j = S.length - 1
    while (j > 0 && now - S[j - 1][0] <= 80) j--
    if (j === S.length - 1 && j > 0) j--
    const [t0, x0, y0] = S[j]
    const dt = Math.max(0.008, (now - t0) / 1000)
    const vx = (x - x0) / dt
    const vy = (y - y0) / dt
    const vf = Math.hypot(vx, vy)
    const h = held
    held = null
    // a short tap on the pile: the stones shift and clink (the second can open the smash portal)
    if (now - h.t < 260 && Math.hypot(x - h.x0, y - h.y0) < 10 && onPile(h.x0, h.y0)) {
      wiggleAt = clock
      pileShift = 1.5
      drawBackground()
      setTimeout(() => {
        pileShift = 0
        drawBackground()
      }, 160)
      sound.clack(0.8)
      hooks.onPileTap?.(() => css(pileX, PILE.y - 20))
      return
    }
    if (vy >= 0 || vf < 250) {
      sound.clack()
      return // back on the pile
    }
    throwStone(vf, Math.atan2(vx, -vy), h.x, h.y)
  }
  fx.addEventListener('pointerdown', onDown)
  fx.addEventListener('pointermove', onMove)
  fx.addEventListener('pointerup', onUp)
  fx.addEventListener('pointercancel', () => (held = null))
  fx.addEventListener('contextmenu', (e) => e.preventDefault())

  // ---- events: touches as they happen ----
  const MOON_PATH = [580, 610, 640, 670, 700].map((y) => ({ X: XOf(285, y), z: zOf(y) }))
  function events() {
    if (duckQueue >= 0 && clock >= duckQueue) {
      duckQueue = -1
      duck.n++
      sound.quack()
      hooks.onDuck?.(duck.n)
    }
    for (const f of flights) {
      const T = f.th.touches
      while (f.done < T.length && f.t0 + T[f.done].t <= clock) touch(f, T[f.done++])
      if (!f.settled && f.done === T.length && clock >= f.t0 + f.th.end + SNAP_AFTER) {
        f.settled = true
        hooks.onSettled?.(endInfo(f))
      }
    }
    if (!moonDone) {
      for (const sr of srcs) {
        const age = clock - sr.t
        if (age < 0.3 || age > 3.5) continue
        const R = 0.9 * age
        if (MOON_PATH.some((p) => Math.abs(Math.hypot(p.X - sr.X, p.z - sr.z) - R) < 0.3)) {
          moonDone = true
          hooks.onMoon?.()
          break
        }
      }
    }
  }
  const endInfo = (f: Flight): EndInfo => ({
    th: f.th,
    label: f.label,
    at: () => (f.th.far ? css(wx(f.th.endX, FAR_Z), SHORE_Y - 10) : css(wx(f.th.endX, f.th.endZ), wy(f.th.endZ) - 8)),
  })
  function touch(f: Flight, tc: Touch) {
    if (tc.kind === 'skip') {
      sound.skip(tc.n, s(tc.z))
      haptic(6)
      return
    }
    if (tc.kind === 'bank') {
      sound.far()
      haptic([0, 20, 60, 20])
      if (!lit) {
        lit = true
        drawBackground()
        bakeTextures()
        if (w2) resize()
      }
    } else if (tc.kind === 'lob') {
      sound.lob()
      haptic(14)
      plops.push([tc.X, tc.z, clock])
    } else {
      sound.sink()
      haptic(14)
    }
    hooks.onEnd?.(endInfo(f))
  }

  // ---- frame loop, with a guard: if frames stay slow, the water drops to 1 device px per CSS px ----
  let raf = 0
  let last = performance.now()
  let slowFor = 0
  const frameMs: number[] = []
  if (import.meta.env.DEV) (window as unknown as { __skip: unknown }).__skip = { frameMs, throwStone: (vf: number, a = 0) => throwStone(vf, a, pileX, PILE.y - 60) }
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    clock += dt
    if (nextAt >= 0 && clock >= nextAt) {
      nextAt = -1
      labelIdx++
      makeTop()
      topAt = clock
      sound.clack(0.5)
    }
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]
      if (f.settled && clock - f.t0 > f.th.end + 6.5 && !(f.th.far && f === flights[flights.length - 1])) flights.splice(i, 1)
    }
    for (let i = plops.length - 1; i >= 0; i--) if (clock - plops[i][2] > PLOP_FOR) plops.splice(i, 1)
    for (let i = duckWake.length - 1; i >= 0; i--) if (clock - duckWake[i].t > 6) duckWake.splice(i, 1)
    const a = performance.now()
    render()
    events()
    frameMs.push(performance.now() - a)
    if (frameMs.length > 600) frameMs.shift()
    if (dt * 1000 > 20 && waterDpr > 1 && !document.hidden) {
      slowFor += dt
      if (slowFor > 1.5) {
        waterDpr = 1
        resize()
      }
    } else slowFor = 0
    raf = requestAnimationFrame(tick)
  }

  // ---- scripted stills (?shot=) ----
  function setupShot(name: string) {
    clock = 30
    const at = (vf: number, angle: number, when: (th: Throw) => number) => {
      const th = simulate(vf, angle)
      flights.push({ th, t0: clock - when(th), rx: pileX, ry: PILE.y - 60, label: labels[0], seed: 7, done: 0, settled: true })
      return th
    }
    if (name === 'water') {
      duckWake.push({ X: 0.4, z: 3, t: clock - 1, A: 1 }, { X: -1.2, z: 15, t: clock - 1.6, A: 1 })
    } else if (name === 'mid') {
      at(2500, 0.1, (th) => th.touches[4].t + 0.12)
    } else if (name === 'end' || name === 'card' || name === 'og') {
      at(2500, 0.1, (th) => th.end + SNAP_AFTER)
    } else if (name === 'moon') {
      at(1500, 0.42, (th) => th.end + 0.3)
    } else if (name === 'far') {
      lit = true
      at(3400, -0.06, (th) => th.end + 0.6)
    } else if (name === 'lob') {
      const th = at(300, 0, (t) => t.end + 1.2)
      plops.push([th.endX, th.endZ, clock - 1.2])
    } else if (name === 'duck') {
      duck.fromX = DUCK.X
      duck.fromZ = DUCK.z
      duck.X = DUCK.X - 2.6
      duck.z = DUCK.z + 1.5
      duck.moveAt = clock - 1.2
      duck.wakeAt = clock - 1.2
      duckWake.push({ X: DUCK.X, z: DUCK.z, t: clock - 1, A: 0.3 })
      at(1900, -0.33, (th) => th.end + 0.5)
    }
    if (name !== 'calm' && name !== 'water' && name !== 'hold') topAt = -1
  }

  /** the whole picture (background, water, overlay), for the share card */
  function snapshot(): HTMLCanvasElement {
    const cv = document.createElement('canvas')
    const sc = Math.min(1, 1080 / bg.width)
    cv.width = Math.round(bg.width * sc)
    cv.height = Math.round(bg.height * sc)
    const c = cv.getContext('2d')!
    c.drawImage(bg, 0, 0, cv.width, cv.height)
    const top = (L.oy + SHORE_Y * L.k) * L.dpr * sc
    const h = (NEAR_Y - SHORE_Y) * L.k * L.dpr * sc
    c.drawImage(waterCanvas, 0, top, cv.width, h)
    c.drawImage(fx, 0, 0, cv.width, cv.height)
    return cv
  }

  // the label font, then the first frame
  const font = new FontFace('Caveat Skip', `url(${import.meta.env.BASE_URL}fonts/caveat-600-latin.woff2) format("woff2")`, { weight: '600' })
  const fontReady = font
    .load()
    .then((f) => document.fonts.add(f))
    .catch(() => {})
  resize()
  addEventListener('resize', resize)
  if (SHOT) {
    setupShot(SHOT)
    if (lit) resize() // the lit window, on the shore and in the reflection textures
  }
  const ready = Promise.race([fontReady, new Promise((r) => setTimeout(r, 1500))]).then(() => {
    makeTop()
    if (SHOT) {
      render()
      hooks.onReady()
    } else {
      hooks.onReady()
      raf = requestAnimationFrame(tick)
    }
  })

  return {
    setLabels(own, firstLabel) {
      const mine: Label[] = own.map((text) => ({ text, id: 0 }))
      const rest = builtins.filter((b) => !firstLabel || b.id !== firstLabel.id || firstLabel.id === 0)
      labels = [...(firstLabel ? [firstLabel] : []), ...mine.filter((m) => !firstLabel || m.text !== firstLabel.text), ...rest]
      // the stone on the pile takes the new first label at once (or the next one to arrive does)
      labelIdx = topAt < 0 ? -1 : 0
      void ready.then(() => labelIdx >= 0 && makeTop())
    },
    snapshot,
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
      host.replaceChildren()
    },
  }
}
