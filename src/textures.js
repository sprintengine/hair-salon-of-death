import * as THREE from 'three'

// Wool, felt, clay, wood and tiles, all made in code. Each one starts as a map
// of heights, which gives both the bumps that catch the light and the darker
// colour in the gaps. Every texture repeats without a visible join.

const lattice = Float32Array.from({ length: 4096 }, (_, i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
})
const cell = (x, y, period) => lattice[((((y % period) + period) % period) * 61 + (((x % period) + period) % period) * 17 + period * 7) % 4096]
const ease = (t) => t * t * (3 - 2 * t)
const mix = (a, b, t) => a + (b - a) * t
const frac = (x) => x - Math.floor(x)
const dome = (t) => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))
const clamp = (x) => Math.max(0, Math.min(1, x))

function noise(u, v, px, py = px) {
  const x = u * px
  const y = v * py
  const [ix, iy] = [Math.floor(x), Math.floor(y)]
  const [fx, fy] = [ease(x - ix), ease(y - iy)]
  const at = (a, b) => cell((((ix + a) % px) + px) % px, ((((iy + b) % py) + py) % py) + py, 251)
  return mix(mix(at(0, 0), at(1, 0), fx), mix(at(0, 1), at(1, 1), fx), fy)
}

const cloud = (u, v, p) => (noise(u, v, p) * 4 + noise(u, v, p * 2) * 2 + noise(u, v, p * 4)) / 7

function make(size, height, bump, colour) {
  const heights = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] = height(x / size, y / size)
  const normals = new Uint8ClampedArray(size * size * 4)
  const colours = new Uint8ClampedArray(size * size * 4)
  const h = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const dx = ((h(x - 1, y) - h(x + 1, y)) * bump * size) / 256
      const dy = ((h(x, y - 1) - h(x, y + 1)) * bump * size) / 256
      const l = Math.hypot(dx, dy, 1)
      normals.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], i)
      const c = colour(h(x, y), x / size, y / size)
      colours.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], i)
    }
  }
  const texture = (data, space) => {
    const t = new THREE.DataTexture(data, size, size)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.colorSpace = space
    t.needsUpdate = true
    return t
  }
  return { map: texture(colours, THREE.SRGBColorSpace), normalMap: texture(normals, THREE.NoColorSpace) }
}

const grey = (g) => [g, g, g]

/** Rows of knitted stitches, four across and four down. */
export const KNIT = make(
  256,
  (u, v) => {
    const x = Math.abs(frac(u * 4) - 0.5) * 2
    const r = frac(v * 4 - x * 0.62)
    const twist = Math.sin((x * 3 + r * 2.5) * 9) * 0.06
    return dome(r) ** 0.8 * dome(0.06 + x * 0.88) ** 0.7 + twist + noise(u, v, 64) * 0.16
  },
  3.6,
  (h, u, v) => grey(0.5 + clamp(h) * 0.46 + (noise(u, v, 8) - 0.5) * 0.05),
)

/** Two strands of wool twisted together. It runs along one piece of hair. */
export const YARN = make(
  128,
  (u, v) => {
    const p = frac(u * 2 + v)
    return dome(p) + Math.sin(p * 26) * 0.07 + noise(u, v, 32, 8) * 0.2
  },
  2.4,
  (h) => grey(0.52 + clamp(h) * 0.46),
)

export const FELT = make(
  256,
  (u, v) => noise(u, v, 90, 30) * 0.4 + noise(u, v, 30, 90) * 0.4 + noise(u, v, 120) * 0.3,
  2.2,
  (h, u, v) => grey(0.8 + h * 0.16 + (cloud(u, v, 5) - 0.5) * 0.12),
)

/** Clay with soft dents, and a few fingerprints from whoever made it. */
const PRINTS = [[0.2, 0.3, 0.13], [0.7, 0.18, 0.11], [0.52, 0.66, 0.14], [0.9, 0.78, 0.1], [0.12, 0.82, 0.11]]
export const CLAY = make(
  512,
  (u, v) => {
    let h = cloud(u, v, 5) * 1.5 + noise(u, v, 90) * 0.05
    for (const [x, y, r] of PRINTS) {
      const [dx, dy] = [frac(u - x + 0.5) - 0.5, (frac(v - y + 0.5) - 0.5) * 0.75]
      const d = Math.hypot(dx, dy)
      if (d < r) h += Math.sin((d + dx * dx * 3) * 420) * 0.055 * (1 - d / r)
    }
    return h
  },
  1.9,
  (h, u, v) => {
    const g = 0.93 + (cloud(u, v, 4) - 0.5) * 0.13
    return [g, g * 0.99, g * 0.975]
  },
)

/** Painted boards, four across, with the grain showing through. */
export const BOARDS = make(
  512,
  (u, v) => {
    const x = frac(u * 4)
    const groove = clamp(Math.min(x, 1 - x) * 22)
    const n = Math.floor(u * 4)
    return groove * 1.1 + noise(u + n * 0.13, v + n * 0.37, 96, 4) * 0.13 + noise(u, v, 32, 3) * 0.08
  },
  3.4,
  (h, u, v) => {
    const n = Math.floor(u * 4)
    return grey(0.58 + clamp(h) * 0.31 + cell(n, 3, 4) * 0.05 + (noise(u, v, 64, 5) - 0.5) * 0.06)
  },
)

export const WOOD = make(
  256,
  (u, v) => noise(u, v, 40, 3) * 0.7 + noise(u, v, 90, 6) * 0.4,
  1.4,
  (h, u, v) => {
    const g = 0.66 + h * 0.28
    return [g, g * 0.96, g * 0.9]
  },
)

/** Two by two hand-made tiles, with grout between them. */
export const TILES = make(
  1024,
  (u, v) => {
    const [x, y] = [frac(u * 2), frac(v * 2)]
    const edge = Math.min(x, 1 - x, y, 1 - y) + (noise(u, v, 26) - 0.5) * 0.008
    return clamp((edge - 0.012) * 34) + cloud(u, v, 7) * 0.5
  },
  5,
  (h, u, v) => {
    const [x, y] = [Math.floor(u * 2), Math.floor(v * 2)]
    const edge = Math.min(frac(u * 2), 1 - frac(u * 2), frac(v * 2), 1 - frac(v * 2)) + (noise(u, v, 26) - 0.5) * 0.008
    const g = 0.86 + cloud(u, v, 6) * 0.22 + (cell(x, y, 5) - 0.5) * 0.08
    const base = (x + y) % 2 ? [0.93, 0.86, 0.72] : [0.1, 0.4, 0.39]
    const t = clamp((edge - 0.012) * 60)
    return base.map((c, i) => mix([0.5, 0.45, 0.38][i], c * g, t))
  },
)

/** Fine plaster for the houses. */
export const PLASTER = make(256, (u, v) => cloud(u, v, 14) + noise(u, v, 100) * 0.25, 2.6, (h, u, v) => grey(0.86 + (cloud(u, v, 4) - 0.5) * 0.24))

/** Stretches the texture on a shape so that it repeats this many times. */
export function repeatUV(geometry, across, along) {
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * across, uv.getY(i) * along)
  return geometry
}

/** Lays a texture over a box so that one copy always covers `size` metres. */
export function wrapBox(geometry, size) {
  const { position: p, normal: n, uv } = geometry.attributes
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))]
    if (y > x && y > z) uv.setXY(i, p.getX(i) / size, p.getZ(i) / size)
    else if (x > z) uv.setXY(i, p.getZ(i) / size, p.getY(i) / size)
    else uv.setXY(i, p.getX(i) / size, p.getY(i) / size)
  }
  return geometry
}

export const material = (texture, color, { bump = 1, ...rest } = {}) =>
  new THREE.MeshStandardMaterial({ ...texture, color, roughness: 0.92, normalScale: new THREE.Vector2(bump, bump), ...rest })
