import * as THREE from 'three'
import { CLAY, YARN, material } from './textures.js'

const metal = new THREE.MeshStandardMaterial({ color: '#dfe6ea', metalness: 0.55, roughness: 0.25 })
const grip = material(CLAY, '#f0a22e', { roughness: 0.6, bump: 0.5 })
const body = material(CLAY, '#2f3654', { roughness: 0.5, bump: 0.5 })

const add = (parent, geometry, material, x, y, z = 0) => {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

/** The tool in the player's hand. The working end of each tool is the origin. */
export class Tool {
  constructor(scene) {
    this.group = new THREE.Group()
    this.group.visible = false
    scene.add(this.group)

    this.scissors = new THREE.Group()
    this.blades = [-1, 1].map((side) => {
      const half = new THREE.Group()
      half.position.y = -0.09
      const blade = add(half, new THREE.ConeGeometry(0.011, 0.11, 4), metal, 0, 0.05, side * 0.003)
      blade.scale.z = 0.35
      add(half, new THREE.CylinderGeometry(0.006, 0.006, 0.07, 8), metal, side * 0.012, -0.035).rotation.z = side * 0.35
      add(half, new THREE.TorusGeometry(0.024, 0.007, 8, 18), grip, side * 0.032, -0.088)
      this.scissors.add(half)
      return { half, side }
    })
    this.group.add(this.scissors)

    this.trimmer = new THREE.Group()
    add(this.trimmer, new THREE.CapsuleGeometry(0.026, 0.13, 6, 14), body, 0, -0.115).scale.z = 0.75
    add(this.trimmer, new THREE.BoxGeometry(0.056, 0.03, 0.026), metal, 0, -0.022)
    for (let i = 0; i < 7; i++) add(this.trimmer, new THREE.BoxGeometry(0.004, 0.018, 0.012), metal, -0.024 + i * 0.008, 0)
    add(this.trimmer, new THREE.BoxGeometry(0.014, 0.032, 0.01), grip, 0, -0.1, 0.021)
    this.group.add(this.trimmer)

    this.razor = new THREE.Group()
    // The edge of the blade is along the bottom.
    const blade = add(this.razor, new THREE.CylinderGeometry(0.0245, 0.0245, 0.095, 3), metal, 0, 0.0245)
    blade.geometry.rotateY(Math.PI / 2).scale(1, 1, 0.22).rotateZ(Math.PI / 2).rotateX(Math.PI)
    blade.geometry.computeVertexNormals()
    const neck = add(this.razor, new THREE.CylinderGeometry(0.0042, 0.0055, 0.05, 8), metal, 0.067, 0.031)
    neck.rotation.z = Math.PI / 2
    const handle = add(this.razor, new THREE.CapsuleGeometry(0.0105, 0.13, 5, 12), grip, 0.118, 0.098)
    handle.rotation.z = -0.42
    handle.scale.z = 0.75
    add(this.razor, new THREE.SphereGeometry(0.0085, 12, 10), metal, 0.09, 0.034)
    this.group.add(this.razor)

    this.level = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0.08))
    this.tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.65, 0, 0.75, 'ZXY'))
    this.open = 1
    this.select('scissors')
  }

  select(name) {
    this.name = name
    this.scissors.visible = name === 'scissors'
    this.trimmer.visible = name === 'trimmer'
    this.razor.visible = name === 'razor'
  }

  place(point, camera, buzzing) {
    this.group.position.copy(point)
    this.group.quaternion.copy(camera.quaternion).multiply(this.name === 'razor' ? this.level : this.tilt)
    if (buzzing && this.name === 'trimmer') {
      this.group.position.x += (Math.random() - 0.5) * 0.004
      this.group.position.y += (Math.random() - 0.5) * 0.004
    }
  }

  snap() {
    this.open = 0
  }

  update(dt) {
    this.open = Math.min(1, this.open + dt * 7)
    this.blades.forEach(({ half, side }) => (half.rotation.z = side * -0.32 * this.open))
  }
}

const aim = new THREE.Vector3()
const turn = new THREE.Quaternion()
const GRAVITY = 5
const MAX = 2600

/** Cut hair that falls and then stays on the floor. The oldest bits go first. */
export class Clippings {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.0145, 0.052, 3, 7),
      new THREE.MeshStandardMaterial({ ...YARN, roughness: 0.95 }),
      MAX,
    )
    this.mesh.count = 0
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.next = 0
    this.bits = []
    this.falling = new Set()
    this.dummy = new THREE.Object3D()
    this.mesh.setColorAt(0, new THREE.Color())
    scene.add(this.mesh)
  }

  /** `spurt` throws the bits in one direction, in the same space as the points. */
  drop(points, matrix, color, spurt = null) {
    const step = Math.max(1, Math.ceil(points.length / 45))
    for (let n = 0; n < points.length; n += step) {
      const i = this.next
      this.next = (this.next + 1) % MAX
      const bit = (this.bits[i] ??= { p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() })
      bit.p.fromArray(points[n]).applyMatrix4(matrix)
      bit.v.set((Math.random() - 0.5) * 1.1, Math.random() * 0.8, (Math.random() - 0.5) * 1.1)
      if (spurt) bit.v.multiplyScalar(0.5).add(aim.copy(spurt).multiplyScalar(0.6 + Math.random() * 0.6).applyQuaternion(turn.setFromRotationMatrix(matrix)))
      bit.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
      bit.floor = 0.012 + Math.random() * 0.03
      this.falling.add(i)
      this.mesh.setColorAt(i, color)
      this.mesh.count = Math.max(this.mesh.count, i + 1)
    }
    this.mesh.instanceColor.needsUpdate = true
  }

  update(dt) {
    if (!this.falling.size) return
    for (const i of this.falling) {
      const b = this.bits[i]
      b.v.y -= GRAVITY * dt
      b.v.multiplyScalar(1 - dt * 0.8)
      b.p.addScaledVector(b.v, dt)
      b.r.x += dt * 5
      if (b.p.y <= b.floor) {
        b.p.y = b.floor
        b.r.x = Math.PI / 2
        this.falling.delete(i)
      }
      this.dummy.position.copy(b.p)
      this.dummy.rotation.copy(b.r)
      this.dummy.updateMatrix()
      this.mesh.setMatrixAt(i, this.dummy.matrix)
    }
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
