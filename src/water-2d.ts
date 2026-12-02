// The lake without WebGL (spec section 3, "Fallback"; also after a lost context): the sky mirrored and streaked into
// a pre-drawn texture, darkened toward your feet, and each ring as two stroked ellipse arcs: the far half orange, the
// near half dark, fading over 6 s. The toy plays the same.
import { drawShore, drawSky, rng } from './scene'
import { type Layout, NEAR_Y, SHORE_Y, ringRx, ringRy, s, wx, wy, zOf } from './view'
import type { Source } from './water-gl'

export class Water2D {
  private tex: HTMLCanvasElement | null = null
  private key = ''
  readonly ctx: CanvasRenderingContext2D

  constructor(readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  /** The still water: mirror image of the sky and shore, broken into horizontal streaks, then the Fresnel falloff. */
  private bake(L: Layout, lit: boolean) {
    const c = this.canvas
    const key = `${c.width}x${c.height}:${lit}`
    if (this.key === key && this.tex) return this.tex
    this.key = key
    const sc = c.width / L.W
    const t = document.createElement('canvas')
    t.width = c.width
    t.height = c.height
    const x = t.getContext('2d')!
    // the sky source, at design scale
    const src = document.createElement('canvas')
    const sw = Math.ceil(L.x1 - L.x0)
    src.width = sw
    src.height = 640
    const sx = src.getContext('2d')!
    sx.translate(-L.x0, 258)
    drawSky(sx, L.x0, L.x1, -258, false)
    drawShore(sx, L.x0, L.x1, lit)
    // row by row: the picture mirrored about the far waterline (as the shader does), each row nudged sideways a little
    x.setTransform(sc * L.k, 0, 0, sc * L.k, sc * L.ox, -SHORE_Y * sc * L.k)
    const r = rng(3)
    for (let y = SHORE_Y; y < NEAR_Y; y += 1) {
      const my = 2 * SHORE_Y - y
      const jitter = (r() - 0.5) * (1.5 + (y - SHORE_Y) * 0.025)
      x.drawImage(src, 0, my + 258 + (r() - 0.5) * 2, sw, 1, L.x0 + jitter - 6, y, sw + 12, 1.2)
    }
    // the moon's mirror image is broken into streaks, as wavelets would break it
    const mr = rng(9)
    const my0 = 2 * SHORE_Y - 130
    const streaks: [number, number, number, number][] = []
    for (let y = my0 - 80; y < my0 + 80; y += 2.5 + mr() * 4) {
      const f = 1 - Math.abs(y - my0) / 80
      const w = (4 + mr() * 18) * (0.4 + f)
      streaks.push([285 + (mr() - 0.5) * 12 - w / 2, y, w, (0.45 + mr() * 0.55) * Math.sqrt(f)])
    }
    // Fresnel: the water goes dark toward your feet
    const g = x.createLinearGradient(0, SHORE_Y, 0, NEAR_Y)
    g.addColorStop(0, 'rgba(14,26,46,0)')
    g.addColorStop(0.18, 'rgba(14,26,46,0.15)')
    g.addColorStop(0.5, 'rgba(14,26,46,0.6)')
    g.addColorStop(1, 'rgba(14,26,46,0.92)')
    x.fillStyle = g
    x.fillRect(L.x0, SHORE_Y, L.x1 - L.x0, NEAR_Y - SHORE_Y)
    for (const [sx0, sy0, sw0, a] of streaks) {
      x.fillStyle = `rgba(255,240,210,${a})`
      x.fillRect(sx0, sy0, sw0, 1.3)
    }
    // fine horizontal wavelets over everything
    for (let i = 0; i < 900; i++) {
      const y = SHORE_Y + 4 + mr() * (NEAR_Y - SHORE_Y - 4)
      const ss = s(zOf(y))
      const w = (4 + mr() * 10) * ss * 2
      x.fillStyle = mr() < 0.5 ? `rgba(255,190,130,${0.05 + 0.08 * (1 - ss)})` : 'rgba(5,10,24,0.18)'
      x.fillRect(L.x0 + mr() * (L.x1 - L.x0), y, w, Math.max(0.6, ss * 1.6))
    }
    this.tex = t
    return t
  }

  draw(L: Layout, time: number, sources: Source[], lit: boolean) {
    const c = this.ctx
    const cv = this.canvas
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(this.bake(L, lit), 0, 0)
    const sc = cv.width / L.W
    c.setTransform(sc * L.k, 0, 0, sc * L.k, sc * L.ox, -SHORE_Y * sc * L.k)
    c.lineWidth = 1.4
    for (const src of sources) {
      const age = time - src.t
      if (age < 0 || age > 6) continue
      const fade = (1 - age / 6) * Math.min(1, 0.55 + 0.45 * src.A) * Math.min(1, age / 0.08)
      const cx = wx(src.X, src.z)
      const cy = wy(src.z)
      for (let k = 0; k < 3; k++) {
        const r = 0.9 * age - k * 0.3
        if (r <= 0.02) continue
        const rx = ringRx(r, src.z)
        const ry = ringRy(r, src.z)
        const f = fade * (1 - k * 0.3)
        c.lineWidth = Math.max(0.6, 1.6 * s(src.z))
        c.strokeStyle = `rgba(242,166,90,${0.5 * f})`
        c.beginPath()
        c.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2)
        c.stroke()
        // the near half, dark: a little heavier than the spec's 0.4 so it shows on the dark water (lead, gate)
        c.lineWidth = Math.max(0.9, 2.2 * s(src.z))
        c.strokeStyle = `rgba(2,4,12,${0.62 * f})`
        c.beginPath()
        c.ellipse(cx, cy + Math.max(0.5, ry * 0.08), rx, ry, 0, 0, Math.PI)
        c.stroke()
        // and the sky's faint sheen on the back of that trough, so the dark line has an edge to read against
        c.lineWidth = Math.max(0.6, 1.2 * s(src.z))
        c.strokeStyle = `rgba(140,160,210,${0.2 * f})`
        c.beginPath()
        c.ellipse(cx, cy + Math.max(1.2, ry * 0.08 + 1.8 * s(src.z)), rx, ry, 0, 0.15, Math.PI - 0.15)
        c.stroke()
      }
    }
  }
}
