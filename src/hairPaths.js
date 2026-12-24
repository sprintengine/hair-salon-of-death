// The shape of a head of hair, as plain numbers with no rendering in it.
// Everything is in head space: the origin is the middle of the head, +y is up
// and +z is the way that the face points. Lengths are in metres.

export const HEAD = { x: 0.175, y: 0.205, z: 0.185 }
export const SEG = 0.05

const GOLDEN = Math.PI * (3 - Math.sqrt(5))

/** True where hair grows, which leaves out the face, the ears and the neck. */
export function growsHair(x, y, z) {
  return y > (z < 0 ? -0.05 + 0.42 * z : -0.05 + 0.62 * z)
}

/** Evenly spread unit vectors over the part of the head that grows hair. */
export function scalpRoots(count) {
  const roots = []
  const total = Math.round(count / 0.58)
  for (let i = 0; i < total; i++) {
    const y = 1 - (2 * (i + 0.5)) / total
    const r = Math.sqrt(1 - y * y)
    const a = i * GOLDEN
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    if (growsHair(x, y, z)) roots.push([x, y, z])
  }
  return roots
}

function normalise(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  v[0] /= l
  v[1] /= l
  v[2] /= l
  return v
}

function pushOut(p, cx, cy, cz, rx, ry, rz) {
  const x = (p[0] - cx) / rx
  const y = (p[1] - cy) / ry
  const z = (p[2] - cz) / rz
  const d = Math.hypot(x, y, z)
  if (d >= 1 || d === 0) return
  p[0] = cx + (x / d) * rx
  p[1] = cy + (y / d) * ry
  p[2] = cz + (z / d) * rz
}

/**
 * The points along one strand, from the scalp to the tip, SEG apart.
 * `kind` is 'straight', 'wavy', 'afro' or 'spiky'.
 */
export function strandPath(root, kind, segments, random) {
  const [nx, ny, nz] = root
  const p = [nx * HEAD.x * 0.98, ny * HEAD.y * 0.98, nz * HEAD.z * 0.98]
  const points = [p.slice()]
  if (kind === 'afro' || kind === 'spiky') {
    // Spiky hair leans back a little, and an afro goes everywhere.
    const spiky = kind === 'spiky'
    const dir = normalise(spiky ? [nx, ny * 0.8 + 0.1, nz - 0.55] : [nx, ny, nz])
    const wobble = spiky ? 0.3 : 0.75
    for (let i = 0; i < segments; i++) {
      const d = normalise([
        dir[0] + (random() - 0.5) * wobble,
        dir[1] + (random() - 0.5) * wobble,
        dir[2] + (random() - 0.5) * wobble,
      ])
      for (let k = 0; k < 3; k++) p[k] += d[k] * SEG
      points.push(p.slice())
    }
    return points
  }

  // Hair is parted in the middle and combed away from the face.
  const side = nx >= 0 ? 1 : -1
  const dir = normalise([
    nx * 0.7 + side * 0.45 + (random() - 0.5) * 0.25,
    ny * 0.7 - 0.25 + (random() - 0.5) * 0.2,
    nz * 0.7 - 0.35 + (random() - 0.5) * 0.25,
  ])
  const layer = 1.05 + random() * 0.17
  const phase = random() * Math.PI * 2
  for (let i = 0; i < segments; i++) {
    dir[1] -= 0.55
    normalise(dir)
    if (kind === 'wavy') {
      dir[0] += Math.sin(phase * 0.2 + i * 1.5) * 0.5 * side
      dir[2] += Math.cos(phase * 0.2 + i * 1.5) * 0.3
      normalise(dir)
    }
    const q = [p[0] + dir[0] * SEG, p[1] + dir[1] * SEG, p[2] + dir[2] * SEG]
    pushOut(q, 0, 0, 0, HEAD.x * layer, HEAD.y * layer, HEAD.z * layer)
    // Keep the face clear.
    if (q[2] > 0.03 && q[1] < 0.09 && Math.abs(q[0]) < 0.165) {
      q[0] = side * (0.165 + (layer - 1.05) * 0.2)
      q[2] = Math.min(q[2], 0.11)
    }
    // Rest on the shoulders instead of passing through them.
    pushOut(q, 0, -0.47, 0, 0.27, 0.2, 0.17 + (layer - 1.05) * 0.3)
    const step = normalise([q[0] - p[0], q[1] - p[1], q[2] - p[2]])
    for (let k = 0; k < 3; k++) p[k] += step[k] * SEG
    points.push(p.slice())
    for (let k = 0; k < 3; k++) dir[k] = step[k]
  }
  return points
}

/** How far along a strand you get before it hangs below height `y`. */
export function lengthAtHeight(points, y) {
  for (let i = 1; i < points.length; i++) {
    if (points[i][1] < y) {
      const a = points[i - 1][1]
      const b = points[i][1]
      const f = a > y ? (a - y) / (a - b) : 0
      return (i - 1 + f) * SEG
    }
  }
  return Infinity
}
