// The dusk lake's still parts (spec section 4), drawn in design units with the caller's transform: the sky, the far
// shore's silhouette, the pebble bank and the pile of flat stones. The same sky and shore are drawn again, at a
// lower resolution, as the water shader's reflection textures (water-gl.ts), so the lake mirrors exactly this.
import { HOUSE, MOON, NEAR_Y, PILE, SHORE_Y } from './view'

/** Small repeatable random numbers (the scenery is the same on every visit). */
export function rng(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const SKY_STOPS: [number, string][] = [
  [-260, '#0B1024'],
  [0, '#141B34'],
  [150, '#1F2A52'],
  [235, '#2B3A67'],
  [272, '#3F4672'],
  [296, '#7B6177'],
  [312, '#C08068'],
  [332, '#E39A5E'],
  [360, '#F2A65A'],
  [382, '#F6B266'],
]
const SKY_TOP = -260

/** The dusk sky from y0 to the waterline, x0..x1, with its thin clouds, stars and the moon. */
export function drawSky(c: CanvasRenderingContext2D, x0: number, x1: number, y0: number, moon = true) {
  const top = Math.min(y0, SKY_TOP)
  const g = c.createLinearGradient(0, SKY_TOP, 0, SHORE_Y)
  for (const [y, col] of SKY_STOPS) g.addColorStop((y - SKY_TOP) / (SHORE_Y - SKY_TOP), col)
  c.fillStyle = g
  c.fillRect(x0, top, x1 - x0, SHORE_Y - top + 1)

  // a warm glow low in the west, a little right of centre (where the sun went down)
  const sun = c.createRadialGradient(230, 392, 0, 230, 392, 260)
  sun.addColorStop(0, 'rgba(255,196,120,0.35)')
  sun.addColorStop(0.5, 'rgba(242,150,90,0.12)')
  sun.addColorStop(1, 'rgba(242,150,90,0)')
  c.fillStyle = sun
  c.fillRect(x0, 120, x1 - x0, SHORE_Y - 120)

  // thin strata of cloud across the band: dark lavender, their undersides lit orange
  const r = rng(11)
  for (let i = 0; i < 9; i++) {
    const cy = 262 + r() * 58
    const w = 90 + r() * 220
    const cx = x0 + r() * (x1 - x0 + 200) - 100
    const h = 1.6 + r() * 2.8
    const a = 0.22 + r() * 0.28
    const cg = c.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0)
    cg.addColorStop(0, 'rgba(58,52,92,0)')
    cg.addColorStop(0.25, `rgba(58,52,92,${a})`)
    cg.addColorStop(0.75, `rgba(58,52,92,${a})`)
    cg.addColorStop(1, 'rgba(58,52,92,0)')
    c.fillStyle = cg
    c.beginPath()
    c.ellipse(cx, cy, w / 2, h, 0, 0, Math.PI * 2)
    c.fill()
    const lg = c.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0)
    lg.addColorStop(0, 'rgba(255,170,110,0)')
    lg.addColorStop(0.4, `rgba(255,170,110,${a * 0.6})`)
    lg.addColorStop(1, 'rgba(255,170,110,0)')
    c.fillStyle = lg
    c.beginPath()
    c.ellipse(cx + w * 0.05, cy + h * 0.9, w * 0.38, h * 0.4, 0, 0, Math.PI * 2)
    c.fill()
  }

  // five faint stars, high up
  const stars: [number, number, number][] = [
    [42, 58, 1.1],
    [128, 104, 0.8],
    [206, 36, 1],
    [352, 214, 0.7],
    [74, 196, 0.6],
  ]
  for (const [x, y, a] of stars) {
    c.fillStyle = `rgba(230,236,255,${0.55 * a})`
    c.beginPath()
    c.arc(x, y, 0.8 + a * 0.5, 0, Math.PI * 2)
    c.fill()
  }

  if (moon) drawMoon(c)
}

let moonSprite: HTMLCanvasElement | null = null
/** A thin waxing moon, lit from the low sun (down and to the right), with a faint earthshine and a halo. */
function drawMoon(c: CanvasRenderingContext2D) {
  const { x, y, r } = MOON
  const halo = c.createRadialGradient(x, y, r * 0.6, x, y, r * 5)
  halo.addColorStop(0, 'rgba(255,236,205,0.2)')
  halo.addColorStop(0.35, 'rgba(255,226,190,0.06)')
  halo.addColorStop(1, 'rgba(255,226,190,0)')
  c.fillStyle = halo
  c.fillRect(x - r * 5, y - r * 5, r * 10, r * 10)
  // earthshine: the dark part of the disc, just visible
  c.fillStyle = 'rgba(120,130,170,0.18)'
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  if (!moonSprite) {
    const S = 4
    const m = document.createElement('canvas')
    m.width = m.height = Math.ceil(r * 2 * S + 8)
    const mc = m.getContext('2d')!
    mc.scale(S, S)
    const o = r + 1
    const lit = mc.createRadialGradient(o + r * 0.5, o + r * 0.4, 0, o, o, r)
    lit.addColorStop(0, '#FFF8E6')
    lit.addColorStop(1, '#F1E2C0')
    mc.fillStyle = lit
    mc.beginPath()
    mc.arc(o, o, r, 0, Math.PI * 2)
    mc.fill()
    mc.globalCompositeOperation = 'destination-out'
    mc.beginPath()
    mc.arc(o - r * 0.42, o - r * 0.3, r * 1.02, 0, Math.PI * 2)
    mc.fill()
    moonSprite = m
  }
  c.drawImage(moonSprite, x - r - 1, y - r - 1, moonSprite.width / 4, moonSprite.height / 4)
}

/** The far hills' top edge at x (design units): low, rounded, never above y 338. */
export function hillY(x: number) {
  const a = 361 - 12 * Math.sin(x * 0.017 + 0.4) - 7 * Math.sin(x * 0.043 + 2.1) - 3 * Math.sin(x * 0.12 + 1.3)
  const b = 8 * Math.exp(-(((x - 40) / 60) ** 2)) + 4 * Math.exp(-(((x - 345) / 45) ** 2))
  return Math.max(338, Math.min(376, a - b))
}
const backHillY = (x: number) => Math.max(334, 356 - 10 * Math.sin(x * 0.011 + 2.6) - 6 * Math.sin(x * 0.029 + 0.7))

const INK = '#090C18'
const INK_BACK = '#1A1F3C'

/** The far shore, standing on the waterline: two ranges of hills, a tree line, the pavilion and the house. */
export function drawShore(c: CanvasRenderingContext2D, x0: number, x1: number, lit: boolean) {
  const step = 3
  // the back range, paler with distance; the orange shows above and between
  c.fillStyle = INK_BACK
  c.beginPath()
  c.moveTo(x0 - 4, SHORE_Y + 1)
  for (let x = x0 - 4; x <= x1 + 4; x += step) c.lineTo(x, backHillY(x))
  c.lineTo(x1 + 4, SHORE_Y + 1)
  c.fill()
  c.fillStyle = INK
  c.beginPath()
  c.moveTo(x0 - 4, SHORE_Y + 1)
  for (let x = x0 - 4; x <= x1 + 4; x += step) c.lineTo(x, hillY(x))
  c.lineTo(x1 + 4, SHORE_Y + 1)
  c.fill()
  // trees along the shore: clumps of round crowns, none in front of the pavilion
  const r = rng(5)
  for (let x = x0 - 6; x < x1 + 6; ) {
    const gap = 4 + r() * 14
    x += gap
    if (x > 238 && x < 300) continue
    if (x > 82 && x < 112) continue
    const n = 1 + Math.floor(r() * 3)
    for (let i = 0; i < n; i++) {
      const tx = x + i * (2 + r() * 3)
      const h = 4 + r() * 9
      const w = 2.2 + r() * 3
      c.beginPath()
      c.ellipse(tx, SHORE_Y - h, w, h * 0.7, 0, 0, Math.PI * 2)
      c.fill()
      c.fillRect(tx - 0.5, SHORE_Y - h, 1, h)
    }
  }
  // a willow by the pavilion: a trunk, a ragged crown, strands hanging toward the water
  c.fillRect(236.4, 368, 1.2, 14)
  for (const [dx, dy, rr] of [[0, -14, 4.2], [-3.5, -11.5, 3.4], [3.6, -12, 3.6], [-5.5, -8, 2.6], [5.8, -8.4, 2.8], [1, -9, 3.6]]) {
    c.beginPath()
    c.arc(237 + dx, 382 + dy, rr, 0, Math.PI * 2)
    c.fill()
  }
  c.lineWidth = 0.7
  c.strokeStyle = INK
  for (let i = 0; i < 7; i++) {
    const sx = 230.5 + i * 2.1
    c.beginPath()
    c.moveTo(sx, 371)
    c.quadraticCurveTo(sx + 0.8, 375, sx + 0.3 * (i - 3), 378 + (i % 3))
    c.stroke()
  }
  c.fillRect(x0 - 4, SHORE_Y - 2.5, x1 - x0 + 8, 3.5)

  drawPavilion(c)
  drawHouse(c, lit)
}

/** 亭子: a platform, four posts and a roof whose eaves turn up at the corners, with a finial. */
function drawPavilion(c: CanvasRenderingContext2D) {
  c.fillStyle = INK
  // platform and steps
  c.fillRect(250, 377, 40, 5)
  c.fillRect(247, 380, 46, 2)
  // posts (railing between them)
  for (const x of [254, 263, 277, 286]) c.fillRect(x - 0.9, 364, 1.8, 14)
  c.fillRect(252, 372, 36, 1.2)
  // lower roof: a curved sweep, the corners flicking up
  c.beginPath()
  c.moveTo(244, 358.5)
  c.quadraticCurveTo(248, 364, 256, 364.5)
  c.lineTo(284, 364.5)
  c.quadraticCurveTo(292, 364, 296, 358.5)
  c.quadraticCurveTo(290, 361, 284, 360)
  c.quadraticCurveTo(275, 354, 270, 349)
  c.quadraticCurveTo(265, 354, 256, 360)
  c.quadraticCurveTo(250, 361, 244, 358.5)
  c.fill()
  // upper roof and finial
  c.beginPath()
  c.moveTo(258, 350)
  c.quadraticCurveTo(262, 353.5, 266, 352)
  c.lineTo(274, 352)
  c.quadraticCurveTo(278, 353.5, 282, 350)
  c.quadraticCurveTo(276, 350.5, 270, 343)
  c.quadraticCurveTo(264, 350.5, 258, 350)
  c.fill()
  c.fillRect(269.4, 337.5, 1.2, 6)
  c.beginPath()
  c.arc(270, 338, 1.4, 0, Math.PI * 2)
  c.fill()
}

/** The house at x 96 with its one window at (96, 366): dark, or lit after the far-shore throw. */
function drawHouse(c: CanvasRenderingContext2D, lit: boolean) {
  const { x, y } = HOUSE
  c.fillStyle = INK
  c.fillRect(x - 11, y - 6, 22, SHORE_Y - y + 6)
  c.beginPath()
  c.moveTo(x - 14, y - 5)
  c.lineTo(x - 4, y - 14)
  c.lineTo(x + 6, y - 14)
  c.lineTo(x + 15, y - 5)
  c.fill()
  c.fillRect(x + 6, y - 18, 2.5, 6) // chimney
  if (lit) {
    const g = c.createRadialGradient(x, y, 0, x, y, 14)
    g.addColorStop(0, 'rgba(255,196,110,0.55)')
    g.addColorStop(1, 'rgba(255,196,110,0)')
    c.fillStyle = g
    c.fillRect(x - 14, y - 14, 28, 28)
    c.fillStyle = '#FFD27E'
    c.fillRect(x - 2.5, y - 2, 5, 4)
    c.fillStyle = 'rgba(120,70,30,0.8)'
    c.fillRect(x - 0.3, y - 2, 0.6, 4)
  } else {
    c.fillStyle = '#05070E'
    c.fillRect(x - 2.5, y - 2, 5, 4)
  }
}

/** The pebble bank from the waterline (y 770) to below the screen's bottom: wet and dark at the water, drier further in. */
export function drawBank(c: CanvasRenderingContext2D, x0: number, x1: number, y1: number) {
  const g = c.createLinearGradient(0, NEAR_Y, 0, y1)
  g.addColorStop(0, '#0B0E16')
  g.addColorStop(1, '#171920')
  c.fillStyle = g
  c.fillRect(x0, NEAR_Y, x1 - x0, y1 - NEAR_Y)
  const r = rng(23)
  const peb: { x: number; y: number; rx: number; ry: number; a: number; tone: number }[] = []
  for (let y = NEAR_Y + 2; y < y1 + 12; ) {
    const row = 5 + (y - NEAR_Y) * 0.09
    for (let x = x0 - 10 + r() * 8; x < x1 + 10; ) {
      const rx = row * (0.8 + r() * 0.9)
      peb.push({ x, y: y + (r() - 0.5) * row * 0.6, rx, ry: rx * (0.5 + r() * 0.2), a: (r() - 0.5) * 0.7, tone: r() })
      x += rx * (1.5 + r() * 0.6)
    }
    y += row * 0.8
  }
  for (const p of peb) {
    const wet = Math.max(0, 1 - (p.y - NEAR_Y) / 22)
    const base = 66 + p.tone * 56 - wet * 34
    const col = (l: number) => `rgb(${Math.round(l * 0.93)},${Math.round(l * 0.95)},${Math.round(l)})`
    // a shadow tucked under each stone
    c.fillStyle = 'rgba(0,0,0,0.45)'
    c.beginPath()
    c.ellipse(p.x + 0.6, p.y + p.ry * 0.35, p.rx * 1.02, p.ry * 0.95, p.a, 0, Math.PI * 2)
    c.fill()
    const sg = c.createRadialGradient(p.x - p.rx * 0.15, p.y - p.ry * 0.45, 0, p.x, p.y, p.rx * 1.1)
    sg.addColorStop(0, col(base + 26))
    sg.addColorStop(0.6, col(base))
    sg.addColorStop(1, col(base * 0.62))
    c.fillStyle = sg
    c.beginPath()
    c.ellipse(p.x, p.y, p.rx, p.ry, p.a, 0, Math.PI * 2)
    c.fill()
    // the far rim catches the orange sky; wet stones also show a hard glint
    c.strokeStyle = `rgba(242,166,90,${0.16 + wet * 0.3})`
    c.lineWidth = 0.9
    c.beginPath()
    c.ellipse(p.x, p.y, p.rx * 0.92, p.ry * 0.86, p.a, Math.PI * 1.12, Math.PI * 1.88)
    c.stroke()
    if (wet > 0.2) {
      c.fillStyle = `rgba(255,214,170,${0.5 * wet})`
      c.beginPath()
      c.ellipse(p.x - p.rx * 0.2, p.y - p.ry * 0.5, p.rx * 0.22, p.ry * 0.12, p.a, 0, Math.PI * 2)
      c.fill()
    }
  }
  // the wet strip right at the water: darker, a film of water over the stones
  const w = c.createLinearGradient(0, NEAR_Y, 0, NEAR_Y + 16)
  w.addColorStop(0, 'rgba(8,14,28,0.75)')
  w.addColorStop(1, 'rgba(8,14,28,0)')
  c.fillStyle = w
  c.fillRect(x0, NEAR_Y, x1 - x0, 16)
}

/** One flat stone: a top face with a soft top light and a grain, standing on a darker edge. Centre (0, 0). */
export function drawFlatStone(c: CanvasRenderingContext2D, w: number, h: number, tone: string, seed: number, thick = 0.16) {
  const r = rng(seed)
  const t = h * thick
  // shadow on the ground
  c.fillStyle = 'rgba(0,0,0,0.45)'
  c.beginPath()
  c.ellipse(1, t + h * 0.1, w * 0.52, h * 0.5, 0, 0, Math.PI * 2)
  c.fill()
  // the edge (the stone's thickness)
  c.fillStyle = shade(tone, 0.5 * DUSK)
  c.beginPath()
  c.ellipse(0, t, w / 2, h / 2, 0, 0, Math.PI * 2)
  c.fill()
  c.fillRect(-w / 2, 0, w, t)
  // the top face, slightly irregular
  c.save()
  c.beginPath()
  const n = 28
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const j = 1 + 0.035 * Math.sin(a * 3 + seed) + 0.02 * Math.sin(a * 5 + seed * 2)
    const x = Math.cos(a) * (w / 2) * j
    const y = Math.sin(a) * (h / 2) * j
    if (i) c.lineTo(x, y)
    else c.moveTo(x, y)
  }
  c.closePath()
  const g = c.createRadialGradient(-w * 0.12, -h * 0.28, 0, 0, 0, w * 0.6)
  g.addColorStop(0, shade(tone, 1.1 * DUSK))
  g.addColorStop(0.55, shade(tone, DUSK))
  g.addColorStop(1, shade(tone, 0.62 * DUSK))
  c.fillStyle = g
  c.fill()
  c.clip()
  // grain: faint speckles and a mineral vein
  for (let i = 0; i < 60; i++) {
    c.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)'
    c.fillRect((r() - 0.5) * w, (r() - 0.5) * h, 0.8 + r(), 0.8 + r())
  }
  c.strokeStyle = 'rgba(255,255,255,0.08)'
  c.lineWidth = 0.8
  c.beginPath()
  c.moveTo(-w * 0.4, (r() - 0.5) * h * 0.6)
  c.quadraticCurveTo(0, (r() - 0.5) * h, w * 0.42, (r() - 0.5) * h * 0.6)
  c.stroke()
  // the far rim: the orange sky on a wet-smooth edge
  c.strokeStyle = 'rgba(255,190,130,0.28)'
  c.lineWidth = 1.2
  c.beginPath()
  c.ellipse(0, h * 0.04, w * 0.47, h * 0.45, 0, Math.PI * 1.15, Math.PI * 1.85)
  c.stroke()
  c.restore()
}

export function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)))
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`
}

/** Blue hour: the stones' daylight greys, dimmed. */
const DUSK = 0.8

/** The pile under the top stone: seven flat stones in a heap at the bottom centre (offsets from the top stone). */
const PILE_STONES: [number, number, number, number, number, string][] = [
  [-78, 48, 70, 40, -0.3, '#A9A69E'],
  [80, 46, 72, 42, 0.25, '#96938F'],
  [2, 52, 92, 50, 0.04, '#9A9A98'],
  [-48, 30, 76, 44, -0.15, '#8D8F93'],
  [50, 30, 78, 46, 0.18, '#A29F99'],
  [-24, 16, 80, 46, -0.08, '#B7B3AA'],
  [26, 18, 78, 46, 0.1, '#8F9196'],
]
export function drawPile(c: CanvasRenderingContext2D, px: number, shift = 0) {
  PILE_STONES.forEach(([x, y, w, h, a, tone], i) => {
    c.save()
    c.translate(px + x + (i % 2 ? shift : -shift), PILE.y + y)
    c.rotate(a)
    drawFlatStone(c, w, h, tone, 40 + i)
    c.restore()
  })
}

export const LABEL_FONT_ZH = '"Kaiti SC","STKaiti","KaiTi","BiauKai","Noto Serif SC",serif'
export const LABEL_FONT_LATIN = '"Caveat Skip","Bradley Hand","Segoe Print","Chalkboard SE","Marker Felt",cursive'

/** A pile stone with its label in white paint marker, rendered once into a sprite at scale `sc`. */
export function stoneSprite(label: string, tone: string, seed: number, sc: number): HTMLCanvasElement {
  const { w, h } = PILE
  const pad = 10
  const cv = document.createElement('canvas')
  cv.width = Math.ceil((w + pad * 2) * sc)
  cv.height = Math.ceil((h + pad * 2 + 8) * sc)
  const c = cv.getContext('2d')!
  c.scale(sc, sc)
  c.translate(pad + w / 2, pad + h / 2)
  drawFlatStone(c, w, h, tone, seed)
  if (label) writeLabel(c, label, seed)
  return cv
}

const isCJK = (t: string) => /[　-鿿＀-￯]/.test(t)

/** Paint-marker writing: white, a little uneven (each glyph nudged and tilted), slightly dry at the edges. */
function writeLabel(c: CanvasRenderingContext2D, label: string, seed: number) {
  const r = rng(seed * 7 + label.length)
  const cjk = isCJK(label)
  const maxW = PILE.w * 0.78
  // break long Latin labels into two lines
  let lines = [label]
  if (!cjk && label.length > 11) {
    const words = label.split(' ')
    let best = [label]
    let bestD = 1e9
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' ')
      const b = words.slice(i).join(' ')
      const d = Math.abs(a.length - b.length)
      if (d < bestD) [best, bestD] = [[a, b], d]
    }
    lines = best
  } else if (cjk && label.length > 5) {
    const m = Math.ceil(label.length / 2)
    lines = [label.slice(0, m), label.slice(m)]
  }
  let size = cjk ? (lines.length > 1 ? 16 : 19) : lines.length > 1 ? 19 : 24
  const font = (px: number) => (cjk ? `600 ${px}px ${LABEL_FONT_ZH}` : `600 ${px}px ${LABEL_FONT_LATIN}`)
  c.font = font(size)
  const widest = Math.max(...lines.map((l) => c.measureText(l).width))
  if (widest > maxW) {
    size *= maxW / widest
    c.font = font(size)
  }
  c.save()
  c.rotate(-0.06 + (r() - 0.5) * 0.04)
  c.textBaseline = 'middle'
  const lh = size * (cjk ? 1.12 : 0.92)
  lines.forEach((line, li) => {
    const y = (li - (lines.length - 1) / 2) * lh - 1
    const total = c.measureText(line).width
    let x = -total / 2
    for (const ch of line) {
      const cw = c.measureText(ch).width
      c.save()
      c.translate(x + cw / 2, y + (r() - 0.5) * 1.4)
      c.rotate((r() - 0.5) * 0.08)
      // a faint shadow where the paint stands proud, then the paint (two passes, slightly off: a marker's stroke)
      c.fillStyle = 'rgba(30,30,34,0.35)'
      c.fillText(ch, -cw / 2 + 0.4, 0.7)
      c.fillStyle = 'rgba(250,250,246,0.82)'
      c.fillText(ch, -cw / 2 + 0.25, 0.15)
      c.fillStyle = 'rgba(255,255,255,0.9)'
      c.fillText(ch, -cw / 2, 0)
      c.restore()
      x += cw
    }
  })
  // dry patches in the paint
  c.globalCompositeOperation = 'source-atop'
  for (let i = 0; i < 70; i++) {
    c.fillStyle = 'rgba(150,150,150,0.25)'
    c.fillRect((r() - 0.5) * maxW, (r() - 0.5) * PILE.h * 0.6, 0.8, 0.8)
  }
  c.restore()
}

/** The foam at the water's edge, as a strip to slide up and down by 2 px. */
export function foamStrip(x0: number, x1: number, sc: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  const w = x1 - x0
  cv.width = Math.ceil(w * sc)
  cv.height = Math.ceil(8 * sc)
  const c = cv.getContext('2d')!
  c.scale(sc, sc)
  const r = rng(77)
  c.strokeStyle = 'rgba(214,222,236,0.5)'
  c.lineCap = 'round'
  for (let pass = 0; pass < 2; pass++) {
    c.lineWidth = pass ? 1 : 2.2
    c.strokeStyle = pass ? 'rgba(240,244,250,0.55)' : 'rgba(190,200,220,0.28)'
    c.beginPath()
    for (let x = 0; x <= w; x += 4) {
      const y = 4 + Math.sin(x * 0.09 + pass) * 0.9 + (r() - 0.5) * 0.8
      if (x) c.lineTo(x, y)
      else c.moveTo(x, y)
    }
    c.stroke()
  }
  // bubbles in the foam
  for (let i = 0; i < w / 5; i++) {
    c.fillStyle = `rgba(235,240,250,${0.2 + r() * 0.35})`
    c.beginPath()
    c.arc(r() * w, 3 + r() * 2.5, 0.4 + r() * 0.7, 0, Math.PI * 2)
    c.fill()
  }
  return cv
}
