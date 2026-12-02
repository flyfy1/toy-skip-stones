// Skipping Stones: the throw model (spec section 3). Pure and deterministic: the same flick always gives the
// same throw. Distances in metres along the lake (z out from the near edge, X sideways), times in seconds.

export const FAR_Z = 45
/** The stone leaves from this height and first touches the water after T0. */
export const H0 = 1
export const T0 = 0.25
export const MIN_SKIP_V = 1.5
export const LOB_T = 0.32
export const LOB_Z = 1

export type Kind = 'back' | 'lob' | 'throw'

/** One leg of the flight: from (z0, X0) at t0 to (z1, X1) at t1, peak height h (the first leg falls from H0). */
export interface Leg {
  t0: number
  t1: number
  z0: number
  z1: number
  X0: number
  X1: number
  h: number
  /** the speed at the touch that ends this leg (m/s) */
  v: number
  first: boolean
}

/** A touch on the water: a skip (n >= 1), the sink (n = 0) or the far bank. */
export interface Touch {
  t: number
  z: number
  X: number
  v: number
  /** the skip number, 1-based; 0 for the final sink or the bank */
  n: number
  kind: 'skip' | 'sink' | 'bank' | 'lob'
}

export interface Throw {
  kind: Kind
  v0: number
  heading: number
  skips: number
  far: boolean
  legs: Leg[]
  touches: Touch[]
  /** when the stone sinks or lands on the bank */
  end: number
  endZ: number
  endX: number
}

/** Release speed in px/s, flick direction (radians from straight up, + to the right). */
export function classify(vf: number): Kind {
  return vf < 250 ? 'back' : vf < 400 ? 'lob' : 'throw'
}
export const v0Of = (vf: number) => Math.min(17, vf / 200)
export const headingOf = (angle: number) => Math.max(-Math.PI / 6, Math.min(Math.PI / 6, angle)) * 0.8

export function simulate(vf: number, angle = 0): Throw {
  const kind = classify(vf)
  const heading = headingOf(angle)
  const sh = Math.sin(heading)
  const ch = Math.cos(heading)
  const legs: Leg[] = []
  const touches: Touch[] = []
  if (kind !== 'throw') {
    const d = kind === 'lob' ? LOB_Z : 0
    const t = kind === 'lob' ? LOB_T : 0
    if (kind === 'lob') {
      legs.push({ t0: 0, t1: t, z0: 0, z1: d * ch, X0: 0, X1: d * sh, h: H0, v: 0, first: true })
      touches.push({ t, z: d * ch, X: d * sh, v: 0, n: 0, kind: 'lob' })
    }
    return { kind, v0: 0, heading, skips: 0, far: false, legs, touches, end: t, endZ: d * ch, endX: d * sh }
  }
  const v0 = v0Of(vf)
  let d = T0 * v0 // distance along the heading
  let t = T0
  let v = v0
  let skips = 0
  let far = false
  legs.push({ t0: 0, t1: T0, z0: 0, z1: d * ch, X0: 0, X1: d * sh, h: H0, v, first: true })
  if (d * ch >= FAR_Z) far = true
  for (let i = 0; i < 200 && !far; i++) {
    if (v < MIN_SKIP_V) break
    const L = 0.04 * v * v
    const dt = 0.04 * v
    const peak = Math.min(0.6, 0.12 * L)
    const z1 = (d + L) * ch
    if (z1 > FAR_Z) {
      // this hop would pass the far shore: the touch that starts it counts (the spec table's 9 and 6), and
      // the hop ends on the bank, its time cut to the part over water
      const f = (FAR_Z / ch - d) / L
      skips++
      legs.push({ t0: t, t1: t + dt * f, z0: d * ch, z1: FAR_Z, X0: d * sh, X1: (FAR_Z / ch) * sh, h: peak, v, first: false })
      touches.push({ t, z: d * ch, X: d * sh, v, n: skips, kind: 'skip' })
      t += dt * f
      d = FAR_Z / ch
      far = true
      break
    }
    skips++
    touches.push({ t, z: d * ch, X: d * sh, v, n: skips, kind: 'skip' })
    const nv = 0.92 * v - 0.45
    legs.push({ t0: t, t1: t + dt, z0: d * ch, z1, X0: d * sh, X1: (d + L) * sh, h: peak, v: nv, first: false })
    d += L
    t += dt
    v = nv
  }
  touches.push({ t, z: d * ch, X: d * sh, v, n: 0, kind: far ? 'bank' : 'sink' })
  return { kind, v0, heading, skips, far, legs, touches, end: t, endZ: d * ch, endX: d * sh }
}

/** Where the stone is at time t: (z, X, height). Past the end it stays at the end point. */
export function stoneAt(th: Throw, t: number): { z: number; X: number; h: number; leg: number } {
  const L = th.legs
  for (let i = 0; i < L.length; i++) {
    const g = L[i]
    if (t <= g.t1) {
      const u = Math.max(0, (t - g.t0) / Math.max(1e-6, g.t1 - g.t0))
      const h = g.first ? g.h * (1 - u * u) : 4 * g.h * u * (1 - u)
      return { z: g.z0 + (g.z1 - g.z0) * u, X: g.X0 + (g.X1 - g.X0) * u, h, leg: i }
    }
  }
  return { z: th.endZ, X: th.endX, h: 0, leg: L.length }
}
