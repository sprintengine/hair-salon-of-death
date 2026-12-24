import { HEAD, growsHair } from './hairPaths.js'

// A beard, and what a razor does to it, as plain numbers with no rendering.
// Places on the face are in head space. Places on the throat are in neck space,
// which has the same origin but stays upright when the head tips back.

/** How far the head tips back for a shave. */
export const TILT = 0.38
export const NECK = 0.07
/** Where the cape begins, below the middle of the head. The neck stretches to fit. */
export const COLLAR = -0.33

/** How fast the razor may go, in screen heights a second. */
export const STEADY = { face: 0.45, throat: 0.32, chop: 0.9 }
export const MAX_NICKS = 12

const [S, C] = [Math.sin(TILT), Math.cos(TILT)]
export const toNeck = ([x, y, z]) => [x, y * C + z * S, z * C - y * S]
export const fromNeck = ([x, y, z]) => [x, y * C - z * S, y * S + z * C]

const inside = ([x, y, z]) => (x / HEAD.x) ** 2 + (y / HEAD.y) ** 2 + (z / HEAD.z) ** 2 < 1

function growsBeard(x, y, z) {
  if (z < -0.12 || growsHair(x, y, z)) return false
  const wide = Math.abs(x)
  // The beard climbs towards the ears, and leaves a gap for the mouth.
  const top = -0.27 + 0.38 * Math.max(0, Math.min(1, (wide - 0.5) / 0.42))
  if (y > top) return false
  if (z > 0 && (x / 0.38) ** 2 + ((y + 0.5) / 0.17) ** 2 < 1) return false
  const [nx, , nz] = toNeck([x * HEAD.x, y * HEAD.y, z * HEAD.z])
  return y > -0.6 || Math.hypot(nx, nz) > NECK + 0.008
}

function growBeard() {
  const patches = []
  const total = 900
  for (let i = 0; i < total; i++) {
    const y = 1 - (2 * (i + 0.5)) / total
    const r = Math.sqrt(1 - y * y)
    const a = i * Math.PI * (3 - Math.sqrt(5))
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]
    if (growsBeard(x, y, z)) patches.push({ at: [x * HEAD.x, y * HEAD.y, z * HEAD.z], out: [x, y, z], neck: false })
  }
  for (let row = 0; row < 7; row++) {
    for (let k = -7; k <= 7; k++) {
      const a = (k + (row % 2) / 2) * 0.27
      const at = [Math.sin(a) * NECK, -0.19 - row * 0.019, Math.cos(a) * NECK]
      if (!inside(fromNeck(at))) patches.push({ at, out: [Math.sin(a), 0, Math.cos(a)], neck: true })
    }
  }
  return patches
}

/** Every man's beard grows in the same places. */
export const PATCHES = growBeard()

export const fullBeard = () => PATCHES.map(() => true)

/** Packs which patches are left into a short piece of text. */
export function packBeard(left) {
  let s = ''
  for (let i = 0; i < left.length; i += 8) {
    let byte = 0
    for (let k = 0; k < 8; k++) if (left[i + k]) byte |= 1 << k
    s += String.fromCharCode(byte)
  }
  return btoa(s)
}

/** Reads a packed beard. A patch that has gone from `current` stays gone. */
export function unpackBeard(text, current) {
  if (typeof text !== 'string' || text.length > 200) return null
  let s
  try {
    s = atob(text)
  } catch {
    return null
  }
  if (s.length !== Math.ceil(current.length / 8)) return null
  return current.map((there, i) => there && !!(s.charCodeAt(i >> 3) & (1 << (i & 7))))
}

/** Checks a cut that a browser sent. */
export function readNick(nick) {
  const { at, neck, deep } = nick ?? {}
  if (!Array.isArray(at) || at.length !== 3 || !at.every((n) => Number.isFinite(n) && Math.abs(n) < 0.5)) return null
  // Only a throat can be cut all the way.
  return { at: at.map((n) => Math.round(n * 1000) / 1000), neck: !!neck, deep: !!neck && !!deep }
}

/** Where a ray in head space first meets the face or the throat. */
export function hitFace(o, d) {
  let best = null
  const scale = [HEAD.x, HEAD.y, HEAD.z]
  const [p, q] = [o.map((n, i) => n / scale[i]), d.map((n, i) => n / scale[i])]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const t = nearest(dot(q, q), dot(p, q), dot(p, p) - 1)
  if (t !== null) best = { t, neck: false, at: o.map((n, i) => n + d[i] * t) }

  const [u, w] = [toNeck(o), toNeck(d)]
  const s = nearest(w[0] ** 2 + w[2] ** 2, u[0] * w[0] + u[2] * w[2], u[0] ** 2 + u[2] ** 2 - NECK ** 2)
  if (s !== null && (!best || s < best.t)) {
    const at = u.map((n, i) => n + w[i] * s)
    if (at[1] < 0 && at[1] > COLLAR) best = { t: s, neck: true, at }
  }
  return best
}

function nearest(a, b, c) {
  const disc = b * b - a * c
  if (disc < 0 || a === 0) return null
  const t = (-b - Math.sqrt(disc)) / a
  return t > 0 ? t : null
}

/** The patches within reach of the blade, whether or not they are still there. */
export function underBlade(hit, reach = 0.029) {
  const from = hit.neck ? fromNeck(hit.at) : hit.at
  const found = []
  PATCHES.forEach((p, i) => {
    const at = p.neck ? fromNeck(p.at) : p.at
    if (Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]) < reach) found.push(i)
  })
  return found
}

// The front of the cape: how far out it is, and how far down.
const BIB = [[NECK, 0], [0.15, -0.04], [0.225, -0.12], [0.25, -0.28]]

/** The way that blood runs from a cut: down the face, the neck and the cape. */
export function trickle({ at, neck }, bend = 0) {
  const STEP = 0.0085
  const beads = []
  let p = neck ? at : toNeck(at)
  for (let i = 0; !neck && i < 60; i++) {
    const h = fromNeck(p)
    const k = 1 / Math.hypot(h[0] / HEAD.x, h[1] / HEAD.y, h[2] / HEAD.z)
    const on = h.map((n) => n * k)
    beads.push({ at: on, on: 'head' })
    p = toNeck(on)
    if (p[1] < -0.1 && Math.hypot(p[0], p[2]) < NECK + 0.006) break
    const n = toNeck([on[0] / HEAD.x ** 2, on[1] / HEAD.y ** 2, on[2] / HEAD.z ** 2])
    const l = Math.hypot(...n)
    // Straight down, but along the surface.
    const d = [(n[0] * n[1]) / l ** 2, (n[1] * n[1]) / l ** 2 - 1, (n[2] * n[1]) / l ** 2]
    const m = Math.hypot(...d)
    if (m < 0.02) break
    p = p.map((v, j) => v + (d[j] / m) * STEP)
  }
  let a = Math.atan2(p[0], p[2])
  for (let y = p[1]; y > COLLAR; y -= STEP) {
    a += bend * 0.05 + Math.sin(y * 90 + bend * 9) * 0.02
    beads.push({ at: [Math.sin(a) * NECK, y, Math.cos(a) * NECK], on: 'neck' })
  }
  for (let i = 1; i < BIB.length; i++) {
    const [r0, y0] = BIB[i - 1]
    const [r1, y1] = BIB[i]
    const steps = Math.round(Math.hypot(r1 - r0, y1 - y0) / STEP)
    for (let k = 0; k < steps; k++) {
      const r = r0 + ((r1 - r0) * k) / steps + 0.006
      const z = Math.cos(a) * r
      beads.push({ at: [Math.sin(a) * r, COLLAR + y0 + ((y1 - y0) * k) / steps + 0.004, z < 0 ? z * 0.6 : z], on: 'cape' })
    }
  }
  return beads
}

const gone = (left, where = () => true) => {
  let all = 0
  let shaved = 0
  PATCHES.forEach((p, i) => {
    if (!where(p)) return
    all++
    if (!left[i]) shaved++
  })
  return shaved / all
}

/** Scores a shave from 0 to 1. A few missed hairs are fine, but blood is not. */
export function scoreShave(left, nicks) {
  if (nicks.some((n) => n.deep)) return 0
  const smooth = Math.min(1, gone(left) / 0.95)
  return Math.max(0, smooth ** 1.4 - nicks.length * 0.14)
}

const isMoustache = (p) => !p.neck && p.at[1] > -0.075 && p.at[2] > 0.12

export function nameShave(score, left, nicks) {
  if (nicks.some((n) => n.deep)) return 'The Final Shave'
  if (score >= 0.75) return 'Close Shave'
  if (score >= 0.5) return 'Almost a Close Shave'
  const all = gone(left)
  if (all < 0.03) return nicks.length ? 'The Stabbing' : 'The Absolutely Nothing'
  if (nicks.length >= 4) return 'The Leaky Tap'
  const one = gone(left, (p) => p.at[0] > 0.03)
  const other = gone(left, (p) => p.at[0] < -0.03)
  if (Math.max(one, other) > 0.75 && Math.min(one, other) < 0.3) return 'The Half Beard'
  if (all > 0.6 && gone(left, isMoustache) < 0.4) return 'The Surprise Moustache'
  return 'The Patchwork Chin'
}
