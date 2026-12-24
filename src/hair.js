import * as THREE from 'three'
import { HEAD, SEG } from './hairPaths.js'
import { FULL_HAIR } from './look.js'
import { YARN } from './textures.js'

// One piece of wool. Its ends are round, so that pieces join up smoothly where
// the hair bends, and a cut end looks finished. The ends reach past 0 and 1.
const THICK = 0.0158
function wool(sides, rings) {
  const cap = THICK / SEG
  const profile = []
  for (let i = 0; i <= rings; i++) {
    const a = (i / rings) * (Math.PI / 2)
    profile.push([Math.sin(a), -Math.cos(a) * cap * 0.9])
  }
  for (let i = rings; i >= 0; i--) {
    const a = (i / rings) * (Math.PI / 2)
    profile.push([Math.sin(a), 1 + Math.cos(a) * cap * 0.9])
  }
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides)
  // The twist of the wool carries on from one piece to the next.
  const { uv, position } = g.attributes
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i))
  return g
}
const FINE = wool(8, 3)
const COARSE = wool(5, 1)
const UP = new THREE.Vector3(0, 1, 0)

const v1 = new THREE.Vector3()
const v2 = new THREE.Vector3()
const q1 = new THREE.Quaternion()
const m1 = new THREE.Matrix4()
const c1 = new THREE.Color()

/** A head of hair that can be cut anywhere along any strand. */
export class Hair {
  /** `look` comes from makeLook, and says where every strand goes. */
  constructor({ kind, hair, density, strands, segments }) {
    this.kind = kind
    this.color = new THREE.Color(hair)
    this.strands = strands
    this.roots = strands.map((s) => s.root)
    this.maxSegments = segments
    this.initial = strands.map((s) => s.length)
    this.lengths = this.initial.slice()
    const thick = THICK * Math.sqrt(FULL_HAIR / density) * (kind === 'afro' ? 1.25 : 1)

    const slots = this.strands.length * this.maxSegments
    this.matrices = new Float32Array(slots * 16)
    this.colors = new Float32Array(slots * 3)
    this.strands.forEach((s, i) => {
      const shade = 0.88 + Math.random() * 0.3
      for (let k = 0; k < this.maxSegments; k++) {
        const slot = i * this.maxSegments + k
        v1.fromArray(s.points[k])
        v2.fromArray(s.points[k + 1]).sub(v1)
        const length = v2.length()
        q1.setFromUnitVectors(UP, v2.divideScalar(length))
        m1.compose(v1, q1, v2.set(thick, length, thick))
        m1.toArray(this.matrices, slot * 16)
        c1.copy(this.color).multiplyScalar(shade * (0.82 + (0.3 * k) / this.maxSegments))
        c1.toArray(this.colors, slot * 3)
      }
    })

    this.material = new THREE.MeshPhysicalMaterial({ ...YARN, roughness: 0.95, sheen: 0.6, sheenRoughness: 0.55, sheenColor: this.color.clone().lerp(new THREE.Color('#fff'), 0.45) })
    this.mesh = new THREE.InstancedMesh(COARSE, this.material, slots)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(slots * 3), 3)
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.15, 0), 0.8)
    this.mesh.receiveShadow = true
    this.rebuild()
  }

  /** Uses rounder wool for somebody who is close to the camera. */
  closeUp(on) {
    this.mesh.geometry = on ? FINE : COARSE
  }

  /** Copies the segments that are still attached into the mesh. */
  rebuild() {
    const out = this.mesh.instanceMatrix.array
    const colors = this.mesh.instanceColor.array
    let n = 0
    for (let i = 0; i < this.lengths.length; i++) {
      const visible = this.lengths[i] / SEG
      for (let k = 0; k < visible && k < this.maxSegments; k++) {
        const slot = i * this.maxSegments + k
        for (let j = 0; j < 16; j++) out[n * 16 + j] = this.matrices[slot * 16 + j]
        const part = Math.min(1, visible - k)
        if (part < 1) for (let j = 4; j < 7; j++) out[n * 16 + j] *= part
        for (let j = 0; j < 3; j++) colors[n * 3 + j] = this.colors[slot * 3 + j]
        n++
      }
    }
    this.mesh.count = n
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor.needsUpdate = true
  }

  setLengths(lengths) {
    this.lengths = lengths.slice()
    this.rebuild()
  }

  /** Cuts the hair down to `lengths`, and returns the points that fell off. */
  cutTo(lengths) {
    const cuts = new Map()
    lengths.forEach((l, i) => l < this.lengths[i] && cuts.set(i, l))
    return this.apply(cuts, 0)
  }

  /** Where a ray in head space first meets the hair or the head. */
  pick(origin, direction, radius = 0.03) {
    const head = hitHead(origin, direction)
    let best = head ?? Infinity
    const max = best
    this.eachPoint((x, y, z) => {
      const t = along(origin, direction, x, y, z)
      if (t < 0 || t >= best || t > max) return
      if (gapSquared(origin, direction, t, x, y, z) < radius * radius) best = t
    })
    if (best === Infinity) return null
    return { t: best, head, point: origin.clone().addScaledVector(direction, best) }
  }

  eachPoint(visit) {
    for (let i = 0; i < this.lengths.length; i++) {
      const points = this.strands[i].points
      const end = this.lengths[i] / SEG
      for (let f = 0.25; f < end; f += 0.5) {
        const k = Math.floor(f)
        const a = points[k]
        const b = points[k + 1]
        const u = f - k
        visit(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, i, f * SEG)
      }
    }
  }

  /**
   * Cuts every strand that passes within `radius` of the ray. Scissors leave
   * `minimum` behind, because the fingers holding the hair are in the way.
   */
  snip(origin, direction, hit, radius, minimum) {
    const limit = hit.head === null ? hit.t + 0.5 : hit.head + 0.05
    const cuts = new Map()
    this.eachPoint((x, y, z, i, s) => {
      if (cuts.has(i)) return
      const t = along(origin, direction, x, y, z)
      if (t < 0 || t > limit) return
      if (gapSquared(origin, direction, t, x, y, z) < radius * radius) cuts.set(i, s)
    })
    return this.apply(cuts, minimum)
  }

  /** Runs the trimmer over the scalp, which takes hair off at the root. */
  shave(origin, direction, hit, radius) {
    if (hit.head !== null) {
      const x = origin.x + direction.x * hit.head
      const y = origin.y + direction.y * hit.head
      const z = origin.z + direction.z * hit.head
      const cuts = new Map()
      let near = false
      this.strands.forEach((s, i) => {
        const p = s.points[0]
        if ((p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2 > radius * radius) return
        near = true
        if (this.lengths[i] > 0) cuts.set(i, 0)
      })
      if (near) return this.apply(cuts, 0)
    }
    return this.snip(origin, direction, hit, radius * 0.8, 0)
  }

  /** Shortens strands and returns the points, in head space, that fell off. */
  apply(cuts, minimum) {
    const fallen = []
    cuts.forEach((s, i) => {
      const from = this.lengths[i]
      const to = Math.min(from, Math.max(minimum, s))
      if (from - to < 0.004) return
      this.lengths[i] = to
      for (let at = to; at < from; at += SEG * 2) {
        fallen.push(this.strands[i].points[Math.min(this.maxSegments, Math.round(at / SEG))])
      }
    })
    if (fallen.length) this.rebuild()
    return fallen
  }

  dispose() {
    this.mesh.dispose()
    this.material.dispose()
  }
}

const along = (o, d, x, y, z) => (x - o.x) * d.x + (y - o.y) * d.y + (z - o.z) * d.z

function gapSquared(o, d, t, x, y, z) {
  return (o.x + d.x * t - x) ** 2 + (o.y + d.y * t - y) ** 2 + (o.z + d.z * t - z) ** 2
}

function hitHead(o, d) {
  const ox = o.x / HEAD.x, oy = o.y / HEAD.y, oz = o.z / HEAD.z
  const dx = d.x / HEAD.x, dy = d.y / HEAD.y, dz = d.z / HEAD.z
  const a = dx * dx + dy * dy + dz * dz
  const b = ox * dx + oy * dy + oz * dz
  const c = ox * ox + oy * oy + oz * oz - 1
  const disc = b * b - a * c
  if (disc < 0) return null
  const t = (-b - Math.sqrt(disc)) / a
  return t > 0 ? t : null
}
