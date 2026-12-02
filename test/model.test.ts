// node --test test/  (Node 23+ strips the types). Reproduces the flick-to-skips table in the spec (section 3).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classify, simulate, stoneAt } from '../src/model.ts'

// [flick px/s, v0, skips, ends at z, time, far shore]
const TABLE: [number, number, number, number, number, boolean][] = [
  [400, 2, 1, 0.7, 0.3, false],
  [600, 3, 3, 1.4, 0.5, false],
  [1000, 5, 5, 3.8, 0.9, false],
  [1500, 7.5, 8, 9.1, 1.6, false],
  [2000, 10, 10, 17.0, 2.4, false],
  [2500, 12.5, 12, 27.8, 3.3, false],
  [3000, 15, 13, 41.5, 4.2, false],
  [3100, 15.5, 14, 44.7, 4.4, false],
  [3200, 16, 9, 45, 3.8, true],
  [3400, 17, 6, 45, 3.2, true],
]

for (const [vf, v0, n, z, t, far] of TABLE) {
  test(`flick ${vf} px/s: ${n} skips, ends at ${z} m after ${t} s${far ? ', far shore' : ''}`, () => {
    const th = simulate(vf)
    assert.equal(th.kind, 'throw')
    assert.equal(th.v0, v0)
    assert.equal(th.skips, n)
    assert.equal(Math.round(th.endZ * 10) / 10, z)
    assert.ok(Math.abs(th.end - t) <= 0.051, `time ${th.end}`) // the table rounds 4.15 up
    assert.equal(th.far, far)
  })
}

test('the most skips is 14, from about 3,100 px/s, and harder throws count fewer', () => {
  let best = 0
  let at = 0
  for (let vf = 400; vf <= 3600; vf += 10) {
    const n = simulate(vf).skips
    if (n > best) [best, at] = [n, vf]
  }
  assert.equal(best, 14)
  assert.ok(at >= 3000 && at < 3200, `best at ${at}`)
})

test('slow flicks go back on the pile; 250 to 400 is a lob with no skips', () => {
  assert.equal(classify(249), 'back')
  const lob = simulate(300)
  assert.equal(lob.kind, 'lob')
  assert.equal(lob.skips, 0)
  assert.equal(lob.endZ, 1)
})

test('hops shrink and speed up', () => {
  const th = simulate(2500)
  const hops = th.legs.slice(1)
  for (let i = 1; i < hops.length; i++) {
    assert.ok(hops[i].z1 - hops[i].z0 < hops[i - 1].z1 - hops[i - 1].z0)
    assert.ok(hops[i].t1 - hops[i].t0 < hops[i - 1].t1 - hops[i - 1].t0)
  }
})

test('heading is limited to 30 degrees times 0.8, and the far check uses z', () => {
  const th = simulate(3400, Math.PI / 2)
  assert.ok(Math.abs(th.heading - (Math.PI / 6) * 0.8) < 1e-9)
  assert.ok(th.endX > 0)
})

test('the stone is on the water at each touch and the same flick gives the same throw', () => {
  const th = simulate(2000, 0.2)
  for (const tc of th.touches) assert.ok(stoneAt(th, tc.t).h < 1e-6)
  assert.deepEqual(simulate(2000, 0.2), th)
})
