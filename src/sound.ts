// Skipping Stones' sound (spec section 6), synthesised with the shared AudioEngine. The water loop is cut (spec 12:
// the engine's master bus is private, and a loop would need its own node graph).
import { audio } from './engine/AudioEngine'

const quiet = () => document.hidden

export const sound = {
  unlock() {
    audio.unlock()
  },
  /** two stones touching */
  pick() {
    if (quiet()) return
    audio.noise({ dur: 0.015, gain: 0.14, filter: 'bandpass', freq: 2400, q: 3, attack: 0.001 })
  },
  /** back on the pile, or the pile shifting: a clack (two clicks) */
  clack(gain = 1) {
    if (quiet()) return
    audio.noise({ dur: 0.018, gain: 0.18 * gain, filter: 'bandpass', freq: 2100, q: 2.5, attack: 0.001 })
    audio.tone({ freq: 1400, type: 'triangle', dur: 0.02, gain: 0.06 * gain, attack: 0.001 })
    audio.noise({ dur: 0.012, gain: 0.1 * gain, filter: 'bandpass', freq: 2700, q: 2.5, attack: 0.001, delay: 0.045 })
  },
  throw(v0: number) {
    if (quiet()) return
    audio.noise({ dur: 0.09, gain: 0.03 + 0.01 * v0, filter: 'highpass', freq: 1500, q: 0.7, attack: 0.01 })
  },
  /** skip i (1-based) at distance z: a wet tick, the pitch climbing with i, quieter far out */
  skip(i: number, sz: number, delay = 0) {
    if (quiet()) return
    const g = 0.3 * Math.max(0.25, sz)
    audio.noise({ dur: 0.025, gain: g * 0.8, filter: 'bandpass', freq: 3000, q: 1.2, attack: 0.001, delay })
    const f = 700 + 40 * i
    audio.tone({ freq: f, freqEnd: f / 2, type: 'sine', dur: 0.05, gain: g * 0.7, attack: 0.002, delay })
  },
  sink(gain = 1, delay = 0) {
    if (quiet()) return
    audio.tone({ freq: 220, freqEnd: 90, type: 'sine', dur: 0.16, gain: 0.22 * gain, attack: 0.004, delay })
    audio.tone({ freq: 500, freqEnd: 900, type: 'sine', dur: 0.04, gain: 0.08 * gain, attack: 0.003, delay: delay + 0.17 })
  },
  lob(delay = 0) {
    if (quiet()) return
    this.sink(2, delay)
    audio.noise({ dur: 0.12, gain: 0.16, filter: 'lowpass', freq: 600, q: 0.7, attack: 0.004, delay })
  },
  /** the far bank: a dry clack, then a dog, twice, with an echo across the water */
  far(delay = 0) {
    if (quiet()) return
    audio.noise({ dur: 0.02, gain: 0.08, filter: 'bandpass', freq: 1800, q: 2, attack: 0.001, delay })
    // two barks 0.3 s apart, each coming back off the water 0.3 s later
    for (const [d, g] of [[0.55, 1], [0.85, 0.9], [1.15, 0.3], [1.45, 0.25]] as const) {
      const at = delay + d
      audio.tone({ freq: 520, freqEnd: 430, type: 'sawtooth', dur: 0.09, gain: 0.05 * g, attack: 0.006, delay: at })
      audio.noise({ dur: 0.09, gain: 0.05 * g, filter: 'bandpass', freq: 500, q: 3, attack: 0.006, delay: at })
    }
  },
  quack(delay = 0) {
    if (quiet()) return
    audio.tone({ freq: 380, freqEnd: 304, type: 'sawtooth', dur: 0.14, gain: 0.06, attack: 0.01, delay })
    audio.noise({ dur: 0.14, gain: 0.07, filter: 'bandpass', freq: 1100, q: 4, attack: 0.01, delay })
  },
}
