// Skipping Stones / 打水漂: a lake at dusk and a pile of flat stones. Pick the top one up, flick it upward and let go;
// the release speed sets the skips (model.ts), the direction sets where. Each touch leaves a ring on the water that
// keeps spreading after the stone is gone.
//
// Three layers: a still 2D background (sky, far shore, bank, the pile's lower stones), the water (one WebGL shader,
// or a 2D fallback) over design y 382..770, and a 2D overlay (the top stone, the stone in flight, spray, numbers, duck,
// foam). Everything that moves on the water is a pure function of the clock and the list of throws, so a `?shot=`
// still is just a clock value and a throw.
import { type Throw, FAR_Z, T0, simulate, stoneAt } from './model'
import { drawBank, drawPile, drawShore, drawSky, foamStrip, rng, stoneSprite } from './scene'
import { DUCK, DH, type Layout, NEAR_Y, PILE, SHORE_Y, layout, s, wx, wy } from './view'
import { GLWater, type Source } from './water-gl'
import { Water2D } from './water-2d'
import { tx } from './i18n'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const NOGL = Q.has('nogl')

// ?seed=<n> makes every random choice repeatable (dev, and the gate stills)
if (Q.has('seed') && (import.meta.env.DEV || SHOT)) {
  const r = rng(Number(Q.get('seed')) || 1)
  Math.random = r
}

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const SPRAY_LIFE = 0.35
const NUM_LIFE = 1.2
const COUNT_LIFE = 1.5
const NEXT_AFTER = 1.6
const SLIDE = 0.2

interface Flight {
  th: Throw
  /** clock time of the release */
  t0: number
  /** where it left the hand (design px) */
  rx: number
  ry: number
  label: string
  seed: number
}

export interface GameHooks {
  onReady(): void
  onFirst?(): void
  /** a throw has ended (sink, lob or far bank) */
  onThrow?(th: Throw, label: string): void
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

export function startGame(host: HTMLElement, hooks: GameHooks) {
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
  const fallback = () => {
    const c = document.createElement('canvas')
    c.style.position = 'fixed'
    c.style.left = '0'
    host.replaceChild(c, waterCanvas)
    waterCanvas = c
    gl = null
    w2 = new Water2D(c)
    resize()
  }
  if (!NOGL) {
    try {
      gl = new GLWater(waterCanvas)
    } catch {
      gl = null
    }
  }
  if (!gl) {
    const c = waterCanvas
    waterCanvas = c
    w2 = new Water2D(c)
  }
  document.body.dataset.gl = gl ? gl.renderer : 'none'

  let L: Layout = layout(innerWidth, innerHeight, 1)
  let pileX: number = PILE.x
  let waterDpr = 2
  let lit = false
  let clock = 0
  const flights: Flight[] = []
  let labels: string[] = tx('skip_labels').split('|')
  let labelIdx = 0
  let topSprite: HTMLCanvasElement | null = null
  let foam: HTMLCanvasElement | null = null
  let held: { x: number; y: number; samples: [number, number, number][] } | null = null
  /** clock time the current pile-top stone arrived (for its slide), or -1 while there is none */
  let topAt = 0

  const TONES = ['#A7A49D', '#9C9EA2', '#B3AFA6', '#9A9894', '#A9A7A1']
  const topTone = () => TONES[labelIdx % TONES.length]

  function bakeTextures() {
    if (!gl) return
    // the sky texture: design x0-30 .. x1+30, y -260 .. 382; the shore: same x, y 296 .. 382 (premultiplied alpha)
    const x0 = L.x0 - 30
    const x1 = L.x1 + 30
    const wDes = x1 - x0
    const sc = Math.min(2, 2048 / wDes)
    const sky = document.createElement('canvas')
    sky.width = Math.ceil(wDes * sc)
    sky.height = Math.ceil(642 * sc)
    const c = sky.getContext('2d')!
    c.setTransform(sc, 0, 0, sc, -x0 * sc, 260 * sc)
    drawSky(c, x0, x1, -260)
    drawShore(c, x0, x1, lit)
    gl.texture(0, sky, [x0, -260, sky.width / sc, sky.height / sc])
    const sh = document.createElement('canvas')
    const ss = Math.min(4, 4096 / wDes)
    sh.width = Math.ceil(wDes * ss)
    sh.height = Math.ceil(90 * ss)
    const d = sh.getContext('2d')!
    d.setTransform(ss, 0, 0, ss, -x0 * ss, -296 * ss)
    drawShore(d, x0, x1, lit)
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
    drawPile(c, pileX)
  }

  function makeTop() {
    const label = labels[labelIdx % labels.length]
    topSprite = stoneSprite(label, topTone(), 101 + labelIdx, L.k * L.dpr)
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

  // ---- drawing ----
  const fxc = fx.getContext('2d')!
  const srcs: Source[] = []

  function drawWater() {
    srcs.length = 0
    for (const f of flights) sourcesOf(f, clock, srcs)
    if (duckWake) for (const d of duckWake) if (clock - d.t < 6 && clock >= d.t) srcs.push(d)
    srcs.sort((a, b) => b.t - a.t)
    if (gl) {
      if (gl.lost) return fallback()
      gl.draw(clock, srcs, L.k, L.ox)
    } else w2!.draw(L, clock, srcs, lit)
  }
  let duckWake: Source[] | null = null

  /** the stone in flight, as seen from the bank: a flat ellipse, spinning (its width pulses), with a short streak */
  function drawFlight(c: CanvasRenderingContext2D, f: Flight) {
    const t = clock - f.t0
    if (t > f.th.end + 0.05 && !f.th.far) return
    const at = (tt: number) => {
      const p = stoneAt(f.th, Math.min(tt, f.th.end))
      let x = wx(p.X, p.z)
      let y = wy(p.z) - 73 * p.h * s(p.z)
      let w = 40 * s(p.z) + 3.5
      if (tt < T0) {
        // out of the hand: from the release point onto the line of flight
        const u = tt / T0
        const e = u * u * (3 - 2 * u)
        x = f.rx + (x - f.rx) * e
        y = f.ry + (y - f.ry) * e
        w = 64 + (w - 64) * e
      }
      return { x, y, w, h: p.h }
    }
    if (f.th.far && t >= f.th.end) {
      // resting on the far bank, at the waterline
      const x = wx(f.th.endX, FAR_Z)
      c.fillStyle = 'rgba(170,168,160,0.9)'
      c.beginPath()
      c.ellipse(x, SHORE_Y - 0.8, 2.6, 1, 0, 0, Math.PI * 2)
      c.fill()
      return
    }
    if (!REDUCED) {
      for (let k = 3; k >= 1; k--) {
        const p = at(t - k / 60)
        c.fillStyle = `rgba(200,196,188,${0.12 * (4 - k)})`
        c.beginPath()
        c.ellipse(p.x, p.y, p.w / 2, Math.max(0.8, p.w * 0.14), 0, 0, Math.PI * 2)
        c.fill()
      }
    }
    const p = at(t)
    const pulse = 1 - 0.15 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 9))
    const w = p.w * pulse
    const h = Math.max(1, p.w * 0.3)
    const g = c.createLinearGradient(0, p.y - h / 2, 0, p.y + h / 2)
    g.addColorStop(0, '#D2CEC4')
    g.addColorStop(0.5, '#9C9A95')
    g.addColorStop(1, '#4A4A4C')
    c.fillStyle = g
    c.beginPath()
    c.ellipse(p.x, p.y, w / 2, h / 2, 0, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = 'rgba(255,190,130,0.5)'
    c.lineWidth = Math.max(0.5, h * 0.12)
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
        const ss = s(z)
        const x = wx(X, z)
        const y = wy(z) - 73 * Math.max(0, h) * ss
        const d = Math.max(1.4, 2.6 * ss)
        c.fillStyle = `rgba(255,${196 + Math.floor(r() * 40)},${140 + Math.floor(r() * 50)},${life})`
        c.fillRect(x - d / 2, y - d / 2, d, d)
      }
      // the white flick of the splash itself, in the first moment
      if (age < 0.12) {
        const ss = s(tc.z)
        const x = wx(tc.X, tc.z)
        const y = wy(tc.z)
        const k = 1 - age / 0.12
        c.fillStyle = `rgba(255,236,214,${0.7 * k})`
        c.beginPath()
        c.ellipse(x, y - 4 * ss, Math.max(1, 6 * ss), Math.max(1, 5 * ss * (1 + age * 6)), 0, 0, Math.PI * 2)
        c.fill()
      }
    }
  }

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
        const px = 13 * Math.max(0.5, ss)
        c.font = `600 ${px}px ui-sans-serif, system-ui, sans-serif`
        c.fillStyle = `rgba(255,226,186,${0.85 * a})`
        c.fillText(String(tc.n), x, y - 10 * Math.max(0.5, ss) - age * 6 * ss)
      }
      if ((tc.kind === 'sink' || tc.kind === 'bank' || tc.kind === 'lob') && age < COUNT_LIFE + 0.4) {
        const rise = REDUCED ? 30 : 30 * Math.min(1, age / 0.6) * (2 - Math.min(1, age / 0.6))
        const a = age < 0.12 ? age / 0.12 : age > COUNT_LIFE ? 1 - (age - COUNT_LIFE) / 0.4 : 1
        const by = tc.kind === 'bank' ? SHORE_Y - 6 : y
        c.font = `700 40px ui-sans-serif, system-ui, -apple-system, "PingFang SC", sans-serif`
        c.lineWidth = 4
        c.strokeStyle = `rgba(14,20,40,${0.45 * a})`
        c.strokeText(String(f.th.skips), x, by - 10 - rise)
        c.fillStyle = `rgba(255,232,200,${a})`
        c.fillText(String(f.th.skips), x, by - 10 - rise)
      }
    }
  }

  /** the sleeping duck: a dark shape with its head tucked in, its back rimmed by the orange sky, bobbing 1 px */
  function drawDuck(c: CanvasRenderingContext2D) {
    const ss = s(DUCK.z)
    const x = wx(DUCK.X, DUCK.z)
    const y = wy(DUCK.z) + Math.sin(clock * 1.7) * 0.5
    const L0 = 22 * ss * 2.2
    c.save()
    c.translate(x, y)
    // reflection
    c.globalAlpha = 0.28
    c.scale(1, -0.6)
    duckShape(c, L0)
    c.fillStyle = '#05070F'
    c.fill()
    c.restore()
    c.save()
    c.translate(x, y)
    duckShape(c, L0)
    c.fillStyle = '#0A0D18'
    c.fill()
    c.strokeStyle = 'rgba(242,166,90,0.55)'
    c.lineWidth = 0.7
    c.beginPath()
    c.ellipse(-L0 * 0.05, -L0 * 0.2, L0 * 0.42, L0 * 0.22, 0, Math.PI * 1.15, Math.PI * 1.75)
    c.stroke()
    // a sliver of water at its waterline
    c.fillStyle = 'rgba(255,190,130,0.35)'
    c.fillRect(-L0 * 0.55, 0, L0 * 1.1, 0.7)
    c.restore()
  }
  function duckShape(c: CanvasRenderingContext2D, L0: number) {
    c.beginPath()
    // body: a low teardrop, tail up at the right
    c.moveTo(-L0 * 0.5, 0)
    c.quadraticCurveTo(-L0 * 0.55, -L0 * 0.32, -L0 * 0.1, -L0 * 0.36)
    c.quadraticCurveTo(L0 * 0.3, -L0 * 0.36, L0 * 0.55, -L0 * 0.3)
    c.quadraticCurveTo(L0 * 0.45, -L0 * 0.1, L0 * 0.38, 0)
    c.closePath()
    // head tucked onto the back
    c.moveTo(-L0 * 0.05, -L0 * 0.36)
    c.ellipse(-L0 * 0.18, -L0 * 0.4, L0 * 0.17, L0 * 0.13, -0.3, 0, Math.PI * 2)
  }

  function drawOverlay() {
    const c = fxc
    const dpr = L.dpr
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, fx.width, fx.height)
    c.setTransform(dpr * L.k, 0, 0, dpr * L.k, dpr * L.ox, dpr * L.oy)
    drawDuck(c)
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
  const throwStone = (vf: number, angle: number, rx: number, ry: number) => {
    const th = simulate(vf, angle)
    const label = labels[labelIdx % labels.length]
    flights.push({ th, t0: clock, rx, ry, label, seed: flights.length + 1 })
    topAt = -1
    nextAt = clock + th.end + NEXT_AFTER
  }
  const onDown = (e: PointerEvent) => {
    if (topAt < 0 || clock - topAt < SLIDE) return
    const [x, y] = toDesign(e)
    if (y < 500) return
    fx.setPointerCapture?.(e.pointerId)
    held = { x, y: y - 50, samples: [[performance.now(), x, y]] }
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
    const { x: hx, y: hy } = held
    held = null
    if (vy >= 0 || vf < 250) return // back on the pile
    throwStone(vf, Math.atan2(vx, -vy), hx, hy)
  }
  fx.addEventListener('pointerdown', onDown)
  fx.addEventListener('pointermove', onMove)
  fx.addEventListener('pointerup', onUp)
  fx.addEventListener('pointercancel', () => (held = null))
  fx.addEventListener('contextmenu', (e) => e.preventDefault())

  // ---- frame loop, with a guard: if frames stay slow, the water drops to 1 device px per CSS px ----
  let raf = 0
  let last = performance.now()
  let slowFor = 0
  const frameMs: number[] = []
  ;(window as unknown as { __skip: unknown }).__skip = { frameMs, throwStone: (vf: number, a = 0) => throwStone(vf, a, pileX, PILE.y - 60) }
  const tick = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    clock += dt
    if (nextAt >= 0 && clock >= nextAt) {
      nextAt = -1
      labelIdx++
      makeTop()
      topAt = clock
    }
    for (let i = flights.length - 1; i >= 0; i--) if (clock - flights[i].t0 > flights[i].th.end + 6.5 && !flights[i].th.far) flights.splice(i, 1)
    const a = performance.now()
    render()
    const cost = performance.now() - a
    frameMs.push(cost)
    if (frameMs.length > 600) frameMs.shift()
    if (dt * 1000 > 20 && waterDpr > 1) {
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
      const t = when(th)
      flights.push({ th, t0: clock - t, rx: pileX, ry: PILE.y - 60, label: labels[0], seed: 7 })
      return th
    }
    if (name === 'water') {
      duckWake = [
        { X: 0.4, z: 3, t: clock - 1, A: 1 },
        { X: -1.2, z: 15, t: clock - 1.6, A: 1 },
      ]
    } else if (name === 'mid') {
      at(2500, 0.1, (th) => th.touches[4].t + 0.12)
    } else if (name === 'end') {
      at(2500, 0.1, (th) => th.end + 0.4)
    } else if (name === 'moon') {
      at(1500, 0.42, (th) => th.end + 0.3)
    } else if (name === 'far') {
      lit = true
      at(3400, -0.06, (th) => th.end + 0.6)
    }
    topAt = name === 'mid' || name === 'end' || name === 'moon' || name === 'far' ? -1 : 0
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
  void Promise.race([fontReady, new Promise((r) => setTimeout(r, 1500))]).then(() => {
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
    dispose() {
      cancelAnimationFrame(raf)
      removeEventListener('resize', resize)
      host.replaceChildren()
    },
  }
}
