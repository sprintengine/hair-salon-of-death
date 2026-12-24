import * as THREE from 'three'
import { PATCHES, fromNeck, fullBeard, trickle } from './beard.js'
import { seeded } from './random.js'
import { CLAY, YARN, material } from './textures.js'

const TUFTS = 3
const MAX_BLOOD = 1400
/** How many beads of blood appear every second in one trickle. */
const FLOW = 17

const tuft = new THREE.CapsuleGeometry(0.0062, 0.017, 2, 6).translate(0, 0.008, 0)
const blob = new THREE.IcosahedronGeometry(1, 2)
const foamy = material(CLAY, '#fffdf8', { roughness: 0.85, bump: 1.3 })
const bloody = new THREE.MeshPhysicalMaterial({ color: '#b00a18', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1 })

const UP = new THREE.Vector3(0, 1, 0)
const FRONT = new THREE.Vector3(0, 0, 1)
const at = new THREE.Vector3()
const out = new THREE.Vector3()
const size = new THREE.Vector3()
const turn = new THREE.Quaternion()
const matrix = new THREE.Matrix4()

/** Draws a beard, the foam on top of it, and any blood. */
export class Whiskers {
  constructor(look) {
    this.left = fullBeard()
    this.nicks = []
    this.runs = []
    this.foam = false
    this.back = false
    this.group = new THREE.Group()
    this.wool = new THREE.MeshStandardMaterial({ ...YARN, color: look.hair, roughness: 0.95 })
    const many = (geometry, of, count) => {
      const mesh = new THREE.InstancedMesh(geometry, of, count)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      this.group.add(mesh)
      return mesh
    }
    this.hairs = many(tuft, this.wool, PATCHES.length * TUFTS)
    this.lather = many(blob, foamy, PATCHES.length)
    this.blood = many(blob, bloody, MAX_BLOOD)
    this.rebuild()
  }

  /** Throat and head only line up in one way for each position of the head. */
  place(p, neck) {
    return out.fromArray(neck && this.back ? fromNeck(p) : p)
  }

  layBack(back) {
    this.back = back
    this.rebuild()
    this.bleed(0)
  }

  rebuild() {
    const random = seeded(7)
    const jitter = () => random() - 0.5
    let hairs = 0
    let blobs = 0
    PATCHES.forEach((p, i) => {
      const rolls = Array.from({ length: 6 }, jitter)
      if (!this.left[i]) return
      at.copy(this.place(p.at, p.neck))
      this.place(p.out, p.neck).normalize()
      if (this.foam) {
        turn.setFromUnitVectors(FRONT, out)
        size.set(0.0185 + rolls[0] * 0.007, 0.0185 + rolls[1] * 0.007, 0.0125 + rolls[2] * 0.008)
        this.lather.setMatrixAt(blobs++, matrix.compose(at, turn, size))
        return
      }
      for (let k = 0; k < TUFTS; k++) {
        const lean = size.set(rolls[k] * 0.9, -0.75 + rolls[k + 1] * 0.5, rolls[k + 3] * 0.9).add(out).normalize()
        turn.setFromUnitVectors(UP, lean)
        const spot = at.clone().add(new THREE.Vector3(rolls[k + 2], rolls[k], rolls[(k + 4) % 6]).multiplyScalar(0.02))
        this.hairs.setMatrixAt(hairs++, matrix.compose(spot, turn, size.setScalar(1.1)))
      }
    })
    this.hairs.count = hairs
    this.lather.count = blobs
    this.hairs.instanceMatrix.needsUpdate = this.lather.instanceMatrix.needsUpdate = true
  }

  /** Takes off the patches that are not in `left`, and returns where they were. */
  shaveTo(left) {
    const fallen = []
    PATCHES.forEach((p, i) => this.left[i] && !left[i] && fallen.push(this.place(p.at, p.neck).toArray()))
    if (!fallen.length) return fallen
    this.left = left.slice()
    this.rebuild()
    return fallen
  }

  /** Adds a cut. `dry` skips ahead to when the blood has finished running. */
  nick(cut, dry = false) {
    this.nicks.push(cut)
    const n = this.nicks.length
    const bends = cut.deep ? [-0.8, -0.4, 0, 0.4, 0.8] : [Math.sin(n * 7)]
    for (const bend of bends) {
      const from = cut.deep ? { ...cut, at: around(cut.at, bend * 0.8) } : cut
      const beads = trickle(from, cut.deep ? bend * 0.3 : bend * 0.4)
      // Small cuts run out at different heights.
      const end = cut.deep ? beads.length : Math.round(beads.length * (0.72 + 0.28 * Math.abs(Math.sin(n * 3))))
      // A deep cut has to show through whatever foam is left.
      if (cut.deep) for (const b of [from, ...beads]) if (b === from || b.on === 'neck') b.at = [b.at[0] * 1.17, b.at[1], b.at[2] * 1.17]
      this.runs.push({ beads: beads.slice(0, end), shown: dry ? end : 2, wide: cut.deep ? 1.5 : 1, cut: from })
    }
    this.bleed(0)
  }

  bleed(dt) {
    let count = 0
    const bead = (p, on, x, y, z) => {
      if (count === MAX_BLOOD || (on === 'cape' && !this.back)) return
      turn.identity()
      this.blood.setMatrixAt(count++, matrix.compose(this.place(p, on !== 'head'), turn, size.set(x, y, z)))
    }
    for (const run of this.runs) {
      run.shown = Math.min(run.beads.length, run.shown + dt * FLOW * run.wide)
      const shown = Math.floor(run.shown)
      const { at: from, neck, deep } = run.cut
      bead(from, neck ? 'neck' : 'head', deep ? 0.024 : 0.018, deep ? 0.011 : 0.006, 0.007)
      for (let i = 0; i < shown; i++) {
        // The drop at the end is fat.
        const r = (0.0072 + Math.sin(i * 1.7) * 0.0008 + (i > shown - 3 ? 0.003 : 0)) * run.wide
        bead(run.beads[i].at, run.beads[i].on, r, r * 1.35, r * 0.8)
      }
    }
    this.blood.count = count
    this.blood.instanceMatrix.needsUpdate = true
  }

  get running() {
    return this.runs.some((r) => r.shown < r.beads.length)
  }

  dispose() {
    for (const mesh of [this.hairs, this.lather, this.blood]) mesh.dispose()
    this.wool.dispose()
  }
}

/** Moves a point around the neck by an angle. */
const around = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a)]
