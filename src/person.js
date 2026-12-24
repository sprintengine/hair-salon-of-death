import * as THREE from 'three'
import { Hair } from './hair.js'
import { HEAD } from './hairPaths.js'

const pick = (list) => list[Math.floor(Math.random() * list.length)]

const SKIN = ['#ffd9bd', '#f2b98f', '#d99a6c', '#a96a43', '#7a4a2d', '#fbe3d0']
const HAIR = ['#2a1a14', '#6b3a1e', '#a8562a', '#e0b050', '#f4d98a', '#c8371f', '#1d1b22', '#d9d5d0', '#ff6fb0', '#3f8f9f']
const CLOTHES = ['#ef5b5b', '#f7a531', '#39a88e', '#3d6fd6', '#8b5bd6', '#f2f0e8', '#e85fa3', '#29323f', '#b8d14a']
const NAMES_F = ['Brenda', 'Margaret', 'Chantelle', 'Doris', 'Tiffany', 'Agnes', 'Priya', 'Sheila', 'Beatrix', 'Yolanda', 'Mei', 'Gertrude', 'Fatima', 'Barbara', 'Siobhan', 'Lucia', 'Wendy', 'Imani']
const NAMES_M = ['Gary', 'Nigel', 'Hugo', 'Kevin', 'Omar', 'Bartholomew', 'Clive', 'Diego', 'Trevor', 'Kenji']

const sphere = new THREE.SphereGeometry(1, 24, 18)
const limb = (r, h) => {
  const g = new THREE.CapsuleGeometry(r, h - r, 4, 10)
  g.translate(0, -h / 2, 0)
  return g
}
const G = {
  thigh: limb(0.075, 0.4),
  shin: limb(0.06, 0.4),
  upperArm: limb(0.05, 0.27),
  foreArm: limb(0.043, 0.25),
  torso: new THREE.CapsuleGeometry(0.17, 0.26, 6, 16),
  neck: new THREE.CylinderGeometry(0.055, 0.065, 0.16, 12),
  skirt: new THREE.CylinderGeometry(0.16, 0.3, 0.34, 18, 1, true),
  smile: new THREE.TorusGeometry(0.045, 0.009, 8, 16, Math.PI),
  lens: new THREE.TorusGeometry(0.045, 0.006, 8, 20),
  brow: new THREE.CapsuleGeometry(0.008, 0.05, 3, 6),
  lash: new THREE.BoxGeometry(0.075, 0.01, 0.012),
  cape: new THREE.LatheGeometry(
    [[0.07, 0], [0.16, -0.045], [0.26, -0.13], [0.33, -0.3], [0.4, -0.6], [0.43, -0.74]].map(
      ([x, y]) => new THREE.Vector2(x, y),
    ),
    28,
  ),
}
G.brow.rotateZ(Math.PI / 2)

const flat = (color, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness })
const M = {
  white: flat('#ffffff', 0.35),
  black: flat('#17131a', 0.3),
  mouth: flat('#6e1c28'),
  gold: new THREE.MeshStandardMaterial({ color: '#f3c44d', roughness: 0.3, metalness: 0.5 }),
  cape: new THREE.MeshStandardMaterial({ color: '#d92f5d', roughness: 0.7, side: THREE.DoubleSide }),
}

function part(geometry, material, parent, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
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
  ecstatic: { brow: 0.1, lift: 0.025, eye: 1.15, smile: 1.3, open: 0.6 },
}

export class Person {
  constructor({ kind, density } = {}) {
    this.woman = Math.random() < 0.72
    this.name = pick(this.woman ? NAMES_F : NAMES_M)
    this.voice = this.woman ? 1.25 + Math.random() * 0.5 : 0.7 + Math.random() * 0.3
    const skin = flat(pick(SKIN))
    const top = flat(pick(CLOTHES))
    const bottom = flat(pick(CLOTHES))
    const shoes = flat(pick(CLOTHES))
    this.owned = [skin, top, bottom, shoes]

    this.root = new THREE.Group()
    this.root.scale.setScalar(0.94 + Math.random() * 0.1)
    this.hips = joint(this.root, 0, 0.84)
    this.torso = joint(this.hips, 0, 0)
    const chest = part(G.torso, top, this.torso, 0, 0.26)
    chest.scale.set(1.05, 1, 0.78)
    part(G.neck, skin, this.torso, 0, 0.56)

    const dressed = this.woman && Math.random() < 0.6
    if (dressed) {
      bottom.side = THREE.DoubleSide
      this.skirt = part(G.skirt, bottom, this.hips, 0, -0.06)
    }
    this.legs = [-1, 1].map((side) => {
      const hip = joint(this.hips, side * 0.09, 0)
      part(G.thigh, dressed ? skin : bottom, hip)
      const knee = joint(hip, 0, -0.4)
      part(G.shin, dressed ? skin : bottom, knee)
      const shoe = part(sphere, shoes, knee, 0, -0.4, 0.045)
      shoe.scale.set(0.068, 0.045, 0.125)
      return { hip, knee, side }
    })
    this.arms = [-1, 1].map((side) => {
      const shoulder = joint(this.torso, side * 0.205, 0.43)
      part(G.upperArm, top, shoulder)
      const elbow = joint(shoulder, 0, -0.27)
      part(G.foreArm, skin, elbow)
      part(sphere, skin, elbow, 0, -0.27).scale.setScalar(0.055)
      return { shoulder, elbow, side }
    })

    this.head = joint(this.torso, 0, 0.8)
    this.buildFace(skin)
    this.hair = new Hair({
      kind: kind ?? pick(this.woman ? ['long', 'long', 'long', 'medium', 'afro'] : ['short', 'short', 'medium', 'afro', 'long']),
      wavy: Math.random() < 0.35,
      color: pick(HAIR),
      density,
    })
    this.head.add(this.hair.mesh)
    this.cape = part(G.cape, M.cape, this.torso, 0, 0.59)
    this.cape.receiveShadow = true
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
    this.applyFace()
  }

  buildFace(skin) {
    const h = this.head
    part(sphere, skin, h).scale.set(HEAD.x, HEAD.y, HEAD.z)
    this.eyes = [-1, 1].map((side) => {
      const eye = joint(h, side * 0.066, 0.012, 0.158)
      part(sphere, M.white, eye).scale.set(0.036, 0.043, 0.024)
      const pupil = part(sphere, M.black, eye, 0, 0, 0.02)
      pupil.scale.set(0.017, 0.021, 0.009)
      if (this.woman) part(G.lash, M.black, eye, side * 0.006, 0.041, 0.012).rotation.z = side * 0.2
      const brow = part(G.brow, M.black, h, side * 0.066, 0.08, 0.176)
      part(sphere, skin, h, side * HEAD.x, -0.01, 0).scale.set(0.024, 0.043, 0.032)
      if (this.woman && this.name.length % 2) {
        part(sphere, M.gold, h, side * (HEAD.x + 0.008), -0.065, 0).scale.setScalar(0.016)
      }
      return { eye, pupil, brow, side }
    })
    part(sphere, skin, h, 0, -0.035, 0.192).scale.set(0.022, 0.027, 0.026)
    const lips = this.woman ? flat(pick(['#d8324a', '#e0568a', '#b3344a'])) : M.mouth
    if (this.woman) this.owned.push(lips)
    this.lips = part(G.smile, lips, h, 0, -0.085, 0.172)
    this.gape = part(sphere, M.mouth, h, 0, -0.1, 0.158)
    if (Math.random() < 0.22) {
      const frames = [-1, 1].map((side) => part(G.lens, M.black, h, side * 0.066, 0.012, 0.19))
      frames.forEach((f) => f.scale.set(1.15, 1.15, 1))
      part(G.lash, M.black, h, 0, 0.015, 0.193).scale.set(0.4, 0.8, 0.8)
    }
  }

  /** Walks through `points`, then turns to `facing` and calls `done`. */
  walk(points, { speed = 1.25, facing = null, done = null } = {}) {
    this.path = points.map(([x, z]) => new THREE.Vector3(x, 0, z))
    this.speed = speed
    this.facing = facing
    this.done = done
    this.pose = this.pose === 'sit' ? 'stand' : this.pose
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
      brow.position.y = 0.08 + f.lift
    })
    const s = Math.abs(f.smile)
    this.lips.visible = f.open < 0.3
    this.lips.rotation.z = f.smile >= 0 ? Math.PI : 0
    this.lips.position.y = f.smile >= 0 ? -0.085 : -0.12
    this.lips.scale.set(0.75 + s * 0.35, 0.15 + s * 0.6, 1)
    this.gape.visible = f.open > 0.05
    this.gape.scale.set(0.05, 0.02 + 0.055 * f.open, 0.028)
  }

  update(dt) {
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
      elbow.rotation.x = j.elbow
      elbow.rotation.z = this.pose === 'clutch' ? -side * 0.35 : 0
    })
    if (this.skirt) this.skirt.scale.y = this.pose === 'sit' ? 0.4 : 1
    const bob = moving ? Math.abs(Math.sin(this.phase)) * 0.035 : 0
    const hop = this.hop ? Math.abs(Math.sin(this.time * 8)) * this.hop : 0
    this.hips.position.y = j.height + bob + hop
    this.torso.rotation.x = moving ? this.speed * 0.035 : 0
    this.torso.scale.y = 1 + Math.sin(this.time * 2) * 0.004

    this.blinkAt -= dt
    if (this.blinkAt < -0.13) this.blinkAt = 1.5 + Math.random() * 4
    this.applyFace(this.blinkAt < 0 ? 0.1 : 1)
  }

  dispose() {
    this.root.removeFromParent()
    this.hair.dispose()
    this.owned.forEach((m) => m.dispose())
  }
}
