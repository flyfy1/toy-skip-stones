// The view from the bank (spec section 3, "The view"). Design units are CSS px at 390 x 844; the lake is in metres.
// A point on the water at distance z and sideways offset X is drawn at y = 330 + 440 s(z), x = 195 + 73 X s(z).
// That is a pinhole camera 6.03 m above the water, 6 m behind the near edge, focal length 438 design px.

export const DW = 390
export const DH = 844
export const HORIZON = 330
export const SHORE_Y = 382
export const NEAR_Y = 770
export const CX = 195
export const FOCAL = 438
export const CAM_H = 2640 / FOCAL
export const PILE = { x: 195, y: 792, w: 96, h: 60 }
export const MOON = { x: 285, y: 130, r: 26 }
export const HOUSE = { x: 96, y: 366 }
export const DUCK = { X: -4, z: 12 }

export const s = (z: number) => 6 / (z + 6)
export const wy = (z: number) => HORIZON + 440 * s(z)
export const wx = (X: number, z: number) => CX + 73 * X * s(z)
/** inverse: the water point under a design-space pixel (y > 330) */
export const zOf = (y: number) => 2640 / (y - HORIZON) - 6
export const XOf = (x: number, y: number) => (x - CX) / (73 * s(zOf(y)))
/** a ring of radius r at distance z: half-axes in design px */
export const ringRx = (r: number, z: number) => 73 * r * s(z)
export const ringRy = (r: number, z: number) => ringRx(r, z) * 6.29 / (z + 6)

/** Screen layout: design units scaled by k, the design column centred, its bottom on the screen's bottom. The sky
 *  carries on above it and the lake and the bank to both sides. */
export interface Layout {
  W: number
  H: number
  k: number
  ox: number
  oy: number
  dpr: number
  /** the visible design-space rectangle */
  x0: number
  x1: number
  y0: number
}

export function layout(W: number, H: number, dpr: number): Layout {
  const k = Math.min(W / DW, H / DH)
  const ox = (W - DW * k) / 2
  const oy = H - DH * k
  return { W, H, k, ox, oy, dpr, x0: -ox / k, x1: (W - ox) / k, y0: -oy / k }
}
