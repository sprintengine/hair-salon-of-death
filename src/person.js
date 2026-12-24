import * as THREE from 'three'
import { COLLAR, NECK, TILT } from './beard.js'
import { Hair } from './hair.js'
import { HEAD } from './hairPaths.js'
import { stitches } from './salon.js'
import { CLAY, FELT, KNIT, material, repeatUV } from './textures.js'
import { Whiskers } from './whiskers.js'

const sphere = new THREE.SphereGeometry(1, 28, 20)

/** A knitted tube with round ends. */
const limb = (r, h, wide = 1) => {
  const g = repeatUV(new THREE.CapsuleGeometry(r, h - r, 6, 18), Math.round((r * 6.28) / 0.105), (h + r) / 0.1)
  g.scale(wide, 1, 1)
  g.translate(0, -h / 2, 0)
  return g
}

/** A lump of clay that somebody has pushed into a head by hand. */
function headShape() {
  const g = new THREE.SphereGeometry(1, 56, 40)
  const p = g.attributes.position
  const colors = new Float32Array(p.count * 3)
  const blob = (x, y, z, a, b, c, r) => Math.exp(-((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (r * r))
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const cheeks = blob(x, y, z, 0.55, -0.32, 0.77, 0.3) + blob(x, y, z, -0.55, -0.32, 0.77, 0.3)
    const chin = blob(x, y, z, 0, -0.86, 0.5, 0.34)
    const sockets = blob(x, y, z, 0.38, 0.08, 0.92, 0.2) + blob(x, y, z, -0.38, 0.08, 0.92, 0.2)
    const dents = Math.sin(x * 5 + y * 3) * Math.sin(y * 6 - z * 4) * 0.008
    const r = 1 + cheeks * 0.045 + chin * 0.05 - sockets * 0.045 + dents - 0.006
    p.setXYZ(i, x * r * HEAD.x, y * r * HEAD.y, z * r * HEAD.z)
    colors.set([1, 1 - cheeks * 0.2, 1 - cheeks * 0.17], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return repeatUV(g, 2, 1)
}

// How wide the cape is at each depth below the neck.
const CAPE = [[0.07, 0], [0.15, -0.04], [0.225, -0.12], [0.255, -0.3], [0.34, -0.6], [0.4, -0.74]]
/** It falls in folds, and hangs flat down the back so that long hair lies on top of it. */
function onCape(radius, y, angle) {
  const low = Math.max(0, (-y - 0.16) / 0.58)
  const r = radius * (1 + Math.sin(angle * 9 + Math.sin(angle * 2) * 1.3) * 0.055 * low)
  const z = Math.cos(angle) * r
  return new THREE.Vector3(Math.sin(angle) * r, y, z < 0 ? z * 0.6 : z)
}
const capeCurve = new THREE.CatmullRomCurve3(CAPE.map(([r, y]) => new THREE.Vector3(r, y, 0)))

function capeShape() {
  const [around, down] = [96, 28]
  const g = new THREE.PlaneGeometry(1, 1, around, down)
  const p = g.attributes.position
  for (let j = 0; j <= down; j++) {
    const at = capeCurve.getPointAt(j / down)
    for (let i = 0; i <= around; i++) {
      p.setXYZ(j * (around + 1) + i, ...onCape(at.x, at.y, (i / around) * Math.PI * 2 + Math.PI).toArray())
    }
  }
  g.computeVertexNormals()
  return repeatUV(g, 19, 9)
}

function capeStitches() {
  const at = capeCurve.getPointAt(0.955)
  return stitches(Array.from({ length: 96 }, (_, i) => onCape(at.x + 0.004, at.y, (i / 96) * Math.PI * 2)), { gap: 0.05, thick: 0.0052 }).geometry
}

const G = {
  thigh: limb(0.078, 0.4),
  shin: limb(0.064, 0.4),
  upperArm: limb(0.054, 0.27),
  foreArm: limb(0.046, 0.25),
  cuff: repeatUV(new THREE.TorusGeometry(0.047, 0.014, 8, 20), 6, 1).rotateX(Math.PI / 2),
  torso: repeatUV(new THREE.CapsuleGeometry(0.17, 0.26, 10, 30), 10, 6),
  collar: repeatUV(new THREE.TorusGeometry(0.075, 0.022, 10, 28), 8, 1).rotateX(Math.PI / 2),
  waist: repeatUV(new THREE.TorusGeometry(0.152, 0.026, 8, 30), 12, 1).rotateX(Math.PI / 2),
  neck: new THREE.CylinderGeometry(0.052, 0.06, 0.16, 16),
  // Somebody who is having a shave needs more neck than that.
  throat: new THREE.CylinderGeometry(NECK, NECK * 1.04, 0.36, 28),
  tail: new THREE.ConeGeometry(0.17, 0.75, 24, 4).rotateX(Math.PI).translate(0, -0.3, 0),
  skirt: repeatUV(new THREE.CylinderGeometry(0.16, 0.3, 0.34, 40, 6, true), 14, 4),
  shoe: repeatUV(new THREE.SphereGeometry(1, 20, 16), 3, 2),
  head: headShape(),
  hand: repeatUV(new THREE.SphereGeometry(1, 18, 14), 1, 1),
  ear: new THREE.TorusGeometry(0.026, 0.0115, 10, 20),
  smile: new THREE.TorusGeometry(0.045, 0.0095, 10, 22, Math.PI),
  lens: new THREE.TorusGeometry(0.047, 0.0065, 10, 26),
  brow: repeatUV(new THREE.CapsuleGeometry(0.0115, 0.048, 4, 10), 1, 1).rotateZ(Math.PI / 2),
  lash: new THREE.CapsuleGeometry(0.0042, 0.022, 3, 6),
  cape: capeShape(),
  capeHem: capeStitches(),
}

const knit = (color, rest) => material(KNIT, color, { roughness: 0.97, ...rest })
const glossy = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 })
const M = {
  white: glossy('#fdfaf2'),
  black: glossy('#17131a'),
  frame: glossy('#201a20'),
  felt: material(FELT, '#2a2126', { roughness: 1 }),
  mouth: material(CLAY, '#6e1c28', { roughness: 0.6, bump: 0.4 }),
  tongue: material(CLAY, '#d86a72', { roughness: 0.5, bump: 0.4 }),
  gold: new THREE.MeshStandardMaterial({ color: '#d9a13c', roughness: 0.3, metalness: 0.8 }),
  cape: knit('#d22c52', { side: THREE.DoubleSide }),
  bib: knit('#f6f1e4', { side: THREE.DoubleSide }),
  ghost: new THREE.MeshStandardMaterial({ color: '#e4f6ff', emissive: '#8fc9e6', emissiveIntensity: 0.35, roughness: 0.9, transparent: true, opacity: 0.55 }),
  thread: new THREE.MeshStandardMaterial({ color: '#fbeccb', roughness: 0.95 }),
}

function part(geometry, material, parent, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

const joint = (parent, x, y, z = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}

// Joint angles for each pose: hip, knee, shoulder, shoulder spread and elbow.
const POSES = {
  stand: { hip: 0, knee: 0, shoulder: 0, spread: 0.12, elbow: -0.15, height: 0.84 },
  sit: { hip: -1.5, knee: 1.5, shoulder: -0.5, spread: 0.1, elbow: -0.7, height: 0.56 },
  panic: { hip: 0, knee: 0, shoulder: -2.75, spread: 0.35, elbow: -0.5, height: 0.84 },
  work: { hip: 0, knee: 0, shoulder: -1.25, spread: 0.02, elbow: -0.55, height: 0.84 },
  clutch: { hip: 0, knee: 0, shoulder: -2.3, spread: -0.05, elbow: -1.75, height: 0.84 },
  cheer: { hip: 0, knee: 0, shoulder: -2.9, spread: 0.3, elbow: 0, height: 0.84 },
}

const MOODS = {
  neutral: { brow: 0, lift: 0, eye: 1, smile: 0, open: 0 },
  happy: { brow: 0.1, lift: 0.004, eye: 1, smile: 1, open: 0 },
  worried: { brow: 0.35, lift: 0.014, eye: 1.12, smile: -0.7, open: 0 },
  sad: { brow: 0.55, lift: 0.01, eye: 0.85, smile: -1, open: 0 },
  angry: { brow: -0.5, lift: -0.012, eye: 0.9, smile: -1, open: 0 },
  horror: { brow: 0.45, lift: 0.035, eye: 1.45, smile: 0, open: 1 },
  dead: { brow: 0.3, lift: 0.01, eye: 0.8, smile: 0, open: 0.8 },
  ecstatic: { brow: 0.1, lift: 0.025, eye: 1.15, smile: 1.3, open: 0.6 },
}

/** How long a puppet holds still between two moves, in seconds. */
const STEP = 1 / 12

export class Person {
  /** `shaving` is for a man who has come in with a beard. */
  constructor(look, { shaving = false } = {}) {
    this.look = look
    this.woman = look.woman
    this.name = look.name
    this.voice = look.voice
    const skin = material(CLAY, look.skin, { roughness: 0.62, bump: 0.75 })
    const face = material(CLAY, look.skin, { roughness: 0.62, bump: 0.75, vertexColors: true })
    const top = knit(look.top)
    const bottom = knit(look.bottom)
    const shoes = material(FELT, look.shoes, { roughness: 1 })
    const brows = material(FELT, new THREE.Color(look.hair).multiplyScalar(0.45), { roughness: 1 })
    this.owned = [skin, face, top, bottom, shoes, brows]

    this.root = new THREE.Group()
    this.root.scale.setScalar(look.scale)
    this.hips = joint(this.root, 0, 0.84)
    this.torso = joint(this.hips, 0, 0)
    const chest = part(G.torso, top, this.torso, 0, 0.26)
    chest.scale.set(1.05, 1, 0.78)
    if (shaving) {
      part(G.throat, skin, this.torso, 0, 0.64)
      this.apple = part(sphere, skin, this.torso, 0, 0.665, NECK - 0.004)
      this.apple.scale.set(0.015, 0.02, 0.013)
    } else part(G.neck, skin, this.torso, 0, 0.56)
    part(G.collar, top, this.torso, 0, 0.5)
    part(G.waist, top, this.torso, 0, 0.075).scale.set(1.05, 1, 0.8)

    const dressed = look.skirt
    if (dressed) {
      bottom.side = THREE.DoubleSide
      this.skirt = part(G.skirt, bottom, this.hips, 0, -0.06)
    }
    this.legs = [-1, 1].map((side) => {
      const hip = joint(this.hips, side * 0.09, 0)
      part(G.thigh, dressed ? skin : bottom, hip)
      const knee = joint(hip, 0, -0.4)
      part(G.shin, dressed ? skin : bottom, knee)
      part(G.shoe, shoes, knee, 0, -0.395, 0.045).scale.set(0.072, 0.052, 0.125)
      part(G.cuff, dressed ? shoes : bottom, knee, 0, -0.33).scale.set(1.35, 1, 1.35)
      return { hip, knee, side }
    })
    this.arms = [-1, 1].map((side) => {
      const shoulder = joint(this.torso, side * 0.205, 0.43)
      part(G.upperArm, top, shoulder)
      const elbow = joint(shoulder, 0, -0.27)
      part(G.foreArm, top, elbow)
      part(G.cuff, top, elbow, 0, -0.225)
      // A mitten of clay, with a thumb.
      part(G.hand, skin, elbow, 0, -0.285, 0.004).scale.set(0.043, 0.06, 0.052)
      const thumb = part(G.hand, skin, elbow, -side * 0.026, -0.268, 0.04)
      thumb.scale.set(0.017, 0.034, 0.018)
      thumb.rotation.x = -0.7
      return { shoulder, elbow, side }
    })

    this.head = joint(this.torso, 0, 0.8)
    this.buildFace(skin, face, brows)
    this.hair = new Hair(look)
    this.head.add(this.hair.mesh)
    if (shaving) {
      this.whiskers = new Whiskers(look)
      this.head.add(this.whiskers.group)
    }
    // Blood shows up better on a white cape.
    const cape = shaving ? M.bib : M.cape
    this.cape = part(G.cape, cape, this.torso, 0, 0.59)
    this.cape.receiveShadow = true
    part(G.collar, cape, this.cape, 0, -0.012)
    part(G.capeHem, shaving ? M.cape : M.thread, this.cape)
    this.cape.visible = false

    this.pose = 'stand'
    this.mood = 'happy'
    this.joints = { ...POSES.stand }
    this.face = { ...MOODS.happy }
    this.path = []
    this.speed = 0
    this.phase = Math.random() * 6
    this.blinkAt = Math.random() * 4
    this.hop = 0
    this.time = 0
    this.waited = Math.random() * STEP
    this.applyFace()
  }

  buildFace(skin, face, brows) {
    const h = this.head
    part(G.head, face, h)
    this.eyes = [-1, 1].map((side) => {
      const eye = joint(h, side * 0.066, 0.012, 0.158)
      part(sphere, M.white, eye).scale.set(0.036, 0.043, 0.024)
      const pupil = part(sphere, M.black, eye, 0, 0, 0.02)
      pupil.scale.set(0.017, 0.021, 0.009)
      if (this.woman) {
        for (const k of [0, 1, 2]) {
          const lash = part(G.lash, M.felt, eye, side * (0.012 + k * 0.011), 0.045 - k * 0.007, 0.012)
          lash.rotation.z = -side * (0.3 + k * 0.35)
        }
      }
      const brow = part(G.brow, brows, h, side * 0.066, 0.08, 0.178)
      const ear = part(G.ear, skin, h, side * (HEAD.x + 0.008), -0.01, 0)
      ear.scale.set(1, 1.35, 1.2)
      ear.rotation.y = side * 0.5
      part(sphere, skin, h, side * (HEAD.x + 0.002), -0.01, -0.004).scale.set(0.02, 0.032, 0.012)
      if (this.look.earrings) {
        part(sphere, M.gold, h, side * (HEAD.x + 0.008), -0.065, 0).scale.setScalar(0.016)
      }
      return { eye, pupil, brow, side }
    })
    part(G.hand, skin, h, 0, -0.035, 0.196).scale.set(0.027, 0.03, 0.03)
    const lips = this.woman ? material(CLAY, this.look.lips, { roughness: 0.45, bump: 0.3 }) : M.mouth
    if (this.woman) this.owned.push(lips)
    this.lips = part(G.smile, lips, h, 0, -0.085, 0.172)
    this.gape = part(sphere, M.mouth, h, 0, -0.1, 0.158)
    part(sphere, M.tongue, this.gape, 0, -0.42, 0.42).scale.set(0.62, 0.42, 0.62)
    if (this.look.glasses) {
      const frames = [-1, 1].map((side) => part(G.lens, M.frame, h, side * 0.066, 0.012, 0.194))
      frames.forEach((f) => f.scale.set(1.15, 1.15, 1))
      part(G.brow, M.frame, h, 0, 0.018, 0.198).scale.set(0.45, 0.5, 0.5)
    }
    // The head and the ears are enough for a good shadow.
    h.traverse((m) => m.isMesh && m.geometry !== G.head && (m.castShadow = false))
  }

  /** Walks through `points`, then turns to `facing` and calls `done`. */
  walk(points, { speed = 1.25, facing = null, done = null } = {}) {
    this.path = points.map(([x, z]) => new THREE.Vector3(x, 0, z))
    this.speed = speed
    this.facing = facing
    this.done = done
    this.pose = this.pose === 'sit' ? 'stand' : this.pose
  }

  /** Tips the head back for a shave, with foam, or puts it straight again. */
  layBack(back) {
    this.head.position.y = back ? 0.59 - COLLAR : 0.8
    this.head.rotation.x = back ? -TILT : 0
    if (this.apple) this.apple.position.y = back ? 0.665 : 0.55
    if (back) this.whiskers.foam = true
    this.whiskers.layBack(back)
  }

  /** Jumps, as people do when they are cut. */
  flinch() {
    this.jolt = 1
    this.now()
  }

  /** Turns somebody into their own ghost. */
  haunt() {
    this.ghost = true
    const keep = new Set([M.white, M.black, M.mouth, M.tongue, M.frame])
    this.root.traverse((m) => {
      if (!m.isMesh || m === this.whiskers?.blood) return
      m.castShadow = false
      if (!keep.has(m.material)) m.material = M.ghost
    })
    for (const { hip } of this.legs) hip.visible = false
    part(G.tail, M.ghost, this.hips).castShadow = false
  }

  headPosition(out) {
    return this.head.getWorldPosition(out)
  }

  applyFace(blink = 1) {
    const f = this.face
    this.eyes.forEach(({ eye, pupil, brow, side }) => {
      eye.scale.set(f.eye, f.eye * blink, 1)
      pupil.scale.set(0.017 / f.eye, 0.021 / f.eye, 0.009)
      brow.rotation.z = -side * f.brow
      const y = 0.08 + f.lift
      brow.position.set(side * 0.066, y, HEAD.z * Math.sqrt(1 - (y / HEAD.y) ** 2 - 0.1) + 0.012)
    })
    const s = Math.abs(f.smile)
    this.lips.visible = f.open < 0.3
    this.lips.rotation.z = f.smile >= 0 ? Math.PI : 0
    this.lips.position.y = f.smile >= 0 ? -0.085 : -0.12
    this.lips.scale.set(0.75 + s * 0.35, 0.15 + s * 0.6, 1)
    this.gape.visible = f.open > 0.05
    this.gape.scale.set(0.05, 0.02 + 0.055 * f.open, 0.028)
  }

  /** Moves the puppet at once, instead of at the next step. */
  now() {
    this.waited = 1
  }

  /** Puppet films move 12 times a second, so this saves up time until then. */
  update(passed) {
    this.waited += passed
    if (this.waited < STEP && passed < STEP) return
    const dt = Math.max(passed, this.waited >= 1 ? STEP : this.waited)
    this.waited = 0
    this.time += dt
    const moving = this.path.length > 0
    if (moving) {
      const goal = this.path[0]
      const dx = goal.x - this.root.position.x
      const dz = goal.z - this.root.position.z
      const left = Math.hypot(dx, dz)
      const step = this.speed * dt
      if (left <= step) {
        this.root.position.x = goal.x
        this.root.position.z = goal.z
        this.path.shift()
        if (!this.path.length) {
          if (this.facing !== null) this.turn = this.facing
          const done = this.done
          this.done = null
          done?.()
        }
      } else {
        this.root.position.x += (dx / left) * step
        this.root.position.z += (dz / left) * step
        this.turn = Math.atan2(dx, dz)
      }
      this.phase += dt * (4.5 + this.speed * 2.6)
    }
    if (this.turn != null) {
      let d = (this.turn - this.root.rotation.y) % (Math.PI * 2)
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      this.root.rotation.y += d * Math.min(1, dt * 10)
      if (!moving && Math.abs(d) < 0.01) this.turn = null
    }

    const ease = 1 - Math.exp(-dt * 11)
    const pose = POSES[this.pose]
    for (const k in pose) this.joints[k] += (pose[k] - this.joints[k]) * ease
    const mood = MOODS[this.mood]
    for (const k in mood) this.face[k] += (mood[k] - this.face[k]) * ease

    const j = this.joints
    const swing = moving ? Math.sin(this.phase) * Math.min(1, 0.45 + this.speed * 0.13) : 0
    const flail = this.pose === 'panic' ? 1 : 0
    this.legs.forEach(({ hip, knee, side }) => {
      hip.rotation.x = j.hip + swing * side
      knee.rotation.x = j.knee + (moving ? Math.max(0, -Math.cos(this.phase) * side) * 0.8 : 0)
    })
    this.arms.forEach(({ shoulder, elbow, side }) => {
      const wave = flail * Math.sin(this.time * 17 + side) * 0.5
      shoulder.rotation.x = j.shoulder - (this.pose === 'stand' ? swing * side * 0.8 : 0) + wave
      shoulder.rotation.z = side * j.spread
      // Under the cape there is no room for arms next to long hair.
      shoulder.visible = !this.cape.visible
      if (this.skirt) this.skirt.visible = !this.cape.visible
      elbow.rotation.x = j.elbow
      elbow.rotation.z = this.pose === 'clutch' ? -side * 0.35 : 0
    })
    if (this.skirt) this.skirt.scale.y = this.pose === 'sit' ? 0.4 : 1
    const bob = moving ? Math.abs(Math.sin(this.phase)) * 0.035 : 0
    const hop = this.hop ? Math.abs(Math.sin(this.time * 8)) * this.hop : 0
    const float = this.ghost ? 0.22 + Math.sin(this.time * 2.4) * 0.06 : 0
    this.hips.position.y = j.height + bob + hop + float
    this.jolt = Math.max(0, (this.jolt ?? 0) - dt * 3)
    this.head.rotation.z = Math.sin(this.jolt * 20) * this.jolt * 0.16
    const slump = this.mood === 'dead' ? 0.42 : 0
    this.torso.rotation.z += (slump - this.torso.rotation.z) * ease
    if (this.whiskers?.running) this.whiskers.bleed(dt)
    this.torso.rotation.x = moving ? this.speed * 0.035 : 0
    this.torso.scale.y = 1 + Math.sin(this.time * 2) * 0.004

    this.blinkAt -= dt
    if (this.blinkAt < -0.13) this.blinkAt = 1.5 + Math.random() * 4
    this.applyFace(this.blinkAt < 0 || this.mood === 'dead' ? 0.1 : 1)
  }

  dispose() {
    this.root.removeFromParent()
    this.hair.dispose()
    this.whiskers?.dispose()
    this.owned.forEach((m) => m.dispose())
  }
}
