import * as THREE from 'three'
import { CHAIRS, DOOR_X, SEATS } from './layout.js'

const NOON = new THREE.Color('#fff0d0')
const DUSK = new THREE.Color('#ff9a4d')
const SKY = new THREE.Color('#9fd8ee')
const SUNSET = new THREE.Color('#f3a77c')

const box = new THREE.BoxGeometry(1, 1, 1)
const mat = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })

function block(parent, material, w, h, d, x, y, z, shadow = true) {
  const m = new THREE.Mesh(box, material)
  m.scale.set(w, h, d)
  m.position.set(x, y, z)
  m.castShadow = shadow
  m.receiveShadow = true
  parent.add(m)
  return m
}

function painted(width, height, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'), width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function sign(lines, { w, h, bg, fg, size, font = 'Impact, "Arial Black", sans-serif' }) {
  return painted(w, h, (c) => {
    if (bg) {
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
    }
    c.fillStyle = fg
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = `${size}px ${font}`
    lines.forEach((l, i) => c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.15, w * 0.94))
  })
}

function poster(parent, texture, w, h, x, y, z, rotation = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9 }))
  m.position.set(x, y, z)
  m.rotation.y = rotation
  parent.add(m)
  return m
}

export function buildSalon(scene) {
  scene.background = new THREE.Color('#9fd8ee')
  scene.fog = new THREE.Fog('#9fd8ee', 26, 60)
  const sky = new THREE.HemisphereLight('#eef7ff', '#e6cdbd', 2.3)
  scene.add(sky)
  const sun = new THREE.DirectionalLight('#fff0d0', 2.6)
  sun.position.set(-7, 11, 14)
  sun.target.position.set(0, 0, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 10, bottom: -10, near: 1, far: 40 })
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)
  // This light belongs to the barber's chair, so the hair is always readable.
  const lamp = new THREE.PointLight('#fff1dc', 9, 7)
  lamp.position.set(CHAIRS[0].x - 0.6, 2.6, CHAIRS[0].z - 1.4)
  scene.add(lamp)

  const wall = mat('#f6b8c4')
  const teal = mat('#1f7a78')
  const cream = mat('#fff3de')
  const wood = mat('#8a4f35')
  const dark = mat('#2b2230')
  const chrome = mat('#d6dde2', { metalness: 0.6, roughness: 0.3 })
  const red = mat('#d92f5d', { roughness: 0.5 })

  const tiles = painted(256, 256, (c) => {
    c.fillStyle = '#fff3de'
    c.fillRect(0, 0, 256, 256)
    c.fillStyle = '#2f8f8b'
    c.fillRect(0, 0, 128, 128)
    c.fillRect(128, 128, 128, 128)
  })
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping
  tiles.repeat.set(8, 6.4)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 8), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.45 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  // The room itself.
  block(scene, wall, 10.2, 3.4, 0.2, 0, 1.7, -4.1, false)
  block(scene, wall, 0.2, 3.4, 8.2, -5.1, 1.7, 0, false)
  block(scene, wall, 0.2, 3.4, 8.2, 5.1, 1.7, 0, false)
  block(scene, mat('#fff3de', { emissive: '#fff3de', emissiveIntensity: 0.28 }), 10.4, 0.2, 8.4, 0, 3.5, 0, false)
  block(scene, teal, 0.06, 1, 8, -4.97, 0.5, 0, false)
  block(scene, teal, 0.06, 1, 8, 4.97, 0.5, 0, false)
  block(scene, teal, 10, 1, 0.06, 0, 0.5, -3.97, false)

  // The shop front, with a gap for the door.
  const front = 4.05
  block(scene, teal, 7.1, 0.7, 0.18, -1.55, 0.35, front)
  block(scene, teal, 1.5, 3.4, 0.18, 4.35, 1.7, front)
  block(scene, teal, 10.2, 0.65, 0.18, 0, 3.08, front)
  for (const x of [-5, -1.6, 2]) block(scene, cream, 0.12, 2.2, 0.2, x, 1.75, front)
  const glass = new THREE.MeshStandardMaterial({ color: '#dff6ff', transparent: true, opacity: 0.13, roughness: 0.05, depthWrite: false })
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 2.1), glass)
  pane.position.set(-1.5, 1.75, front)
  scene.add(pane)
  const lettering = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 0.62),
    new THREE.MeshBasicMaterial({
      map: sign(['CUTS · SHAVES · REGRETS'], { w: 1024, h: 205, fg: '#fff3de', size: 92 }),
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  lettering.position.set(0.2, 1.05, front + 0.03)
  scene.add(lettering)

  const door = new THREE.Group()
  door.position.set(2.1, 0, front)
  scene.add(door)
  block(door, red, 0.1, 2.7, 0.07, 0.05, 1.35, 0)
  block(door, red, 0.1, 2.7, 0.07, 1.4, 1.35, 0)
  block(door, red, 1.4, 0.12, 0.07, 0.72, 2.66, 0)
  block(door, red, 1.4, 0.5, 0.07, 0.72, 0.25, 0)
  block(door, chrome, 0.05, 0.35, 0.16, 1.28, 1.2, 0)

  // The big sign over the window.
  block(scene, dark, 10.4, 1.5, 0.3, 0, 4.15, front + 0.12)
  const title = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 1.3),
    new THREE.MeshBasicMaterial({ map: sign(['HAIR SALON OF DEATH'], { w: 2048, h: 266, bg: '#2b2230', fg: '#ff4f7d', size: 222 }) }),
  )
  title.position.set(0, 4.15, front + 0.28)
  scene.add(title)
  const stripes = painted(512, 64, (c) => {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 2 ? '#fff3de' : '#d92f5d'
      c.fillRect(i * 32, 0, 32, 64)
    }
  })
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 1.05), new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide }))
  awning.position.set(0, 3.12, front + 0.5)
  awning.rotation.x = -0.95
  awning.castShadow = true
  scene.add(awning)

  // The barber's pole turns by sliding its texture.
  const spiral = painted(128, 128, (c) => {
    c.fillStyle = '#fff3de'
    c.fillRect(0, 0, 128, 128)
    ;['#d92f5d', '#3d6fd6'].forEach((color, i) => {
      c.fillStyle = color
      for (const o of [-128, 0, 128]) {
        const y = o + i * 64
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(128, y + 128)
        c.lineTo(128, y + 158)
        c.lineTo(0, y + 30)
        c.fill()
      }
    })
  })
  spiral.wrapS = spiral.wrapT = THREE.RepeatWrapping
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 20), new THREE.MeshStandardMaterial({ map: spiral, roughness: 0.3 }))
  pole.position.set(4.35, 1.8, front + 0.3)
  scene.add(pole)
  for (const y of [1.25, 2.35]) block(scene, chrome, 0.32, 0.12, 0.32, 4.35, y, front + 0.3)

  // The waiting area.
  SEATS.forEach((s, i) => {
    const seat = mat(['#f7a531', '#39a88e', '#ef5b5b', '#8b5bd6', '#3d6fd6'][i])
    block(scene, seat, 0.62, 0.1, 0.68, s.x - 0.08, 0.44, s.z)
    block(scene, seat, 0.1, 0.62, 0.68, s.x - 0.42, 0.78, s.z)
    for (const dz of [-0.28, 0.28]) {
      block(scene, chrome, 0.05, 0.4, 0.05, s.x + 0.14, 0.2, s.z + dz)
      block(scene, chrome, 0.05, 0.4, 0.05, s.x - 0.32, 0.2, s.z + dz)
    }
  })
  block(scene, wood, 0.7, 0.06, 0.9, -3.6, 0.42, 3.25)
  block(scene, wood, 0.5, 0.4, 0.6, -3.6, 0.2, 3.25)
  block(scene, red, 0.26, 0.03, 0.34, -3.6, 0.47, 3.15).rotation.y = 0.4
  block(scene, cream, 0.26, 0.03, 0.34, -3.55, 0.5, 3.25).rotation.y = -0.3

  const face = '"Arial Black", Impact, sans-serif'
  poster(scene, sign(['NO REFUNDS', 'NO MIRRORS'], { w: 512, h: 384, bg: '#fff3de', fg: '#d92f5d', size: 70, font: face }), 1.2, 0.9, -4.96, 2.35, 1.7, Math.PI / 2)
  poster(scene, sign(['IT GROWS', 'BACK*', '*usually'], { w: 512, h: 512, bg: '#f7c948', fg: '#2b2230', size: 82, font: face }), 1, 1, -4.96, 2.2, -0.2, Math.PI / 2)
  poster(scene, sign(['DAYS SINCE', 'LAST INCIDENT', '0'], { w: 512, h: 384, bg: '#39a88e', fg: '#fff3de', size: 62, font: face }), 1.3, 0.98, 4.96, 2.15, -0.6, -Math.PI / 2)

  // The counter on the right.
  block(scene, wood, 0.7, 0.95, 2, 4.6, 0.48, 2.1)
  block(scene, cream, 0.8, 0.07, 2.1, 4.57, 0.98, 2.1)
  ;['#ef5b5b', '#3d6fd6', '#b8d14a', '#8b5bd6', '#f7a531'].forEach((c, i) => {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.26, 12), mat(c, { roughness: 0.3 }))
    bottle.position.set(4.65, 1.14, 1.4 + i * 0.3)
    bottle.castShadow = true
    scene.add(bottle)
  })
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 16), red)
  pot.position.set(-4.5, 0.18, -2.2)
  scene.add(pot)
  const leaf = mat('#3c9a4e')
  for (let i = 0; i < 9; i++) {
    const l = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.9, 5), leaf)
    const a = i * 2.4
    l.position.set(-4.5 + Math.cos(a) * 0.14, 0.7, -2.2 + Math.sin(a) * 0.14)
    l.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4)
    l.castShadow = true
    scene.add(l)
  }

  const chairs = CHAIRS.map((at) => makeChair(scene, at, red, chrome))

  buildStreet(scene)
  const cars = [0, 1, 2].map((i) => makeCar(scene, i))

  return {
    chairs,
    lamp,
    atDoor: (p) => Math.abs(p.x - DOOR_X) < 0.7 && Math.abs(p.z - front) < 1.25,
    update(dt, doorOpen, traffic, evening) {
      // The light turns golden towards five o'clock.
      sun.color.lerpColors(NOON, DUSK, evening)
      sun.intensity = 2.6 - evening * 0.7
      sky.intensity = 2.3 - evening * 0.75
      scene.background.lerpColors(SKY, SUNSET, evening)
      scene.fog.color.copy(scene.background)
      door.rotation.y += ((doorOpen ? 1.45 : 0) - door.rotation.y) * Math.min(1, dt * 9)
      spiral.offset.y -= dt * 0.35
      cars.forEach((c) => {
        c.visible = traffic
        c.position.x += c.userData.speed * dt
        if (Math.abs(c.position.x) > 30) c.position.x = -Math.sign(c.userData.speed) * (30 - Math.random() * 6)
      })
    },
  }
}

/** A barber's chair. The whole group turns, and the base is round. */
function makeChair(scene, at, red, chrome) {
  const chair = new THREE.Group()
  chair.position.set(at.x, 0, at.z)
  chair.rotation.y = Math.PI
  scene.add(chair)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.08, 24), chrome)
  base.position.y = 0.04
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 16), chrome)
  stem.position.y = 0.3
  base.castShadow = stem.castShadow = true
  chair.add(base, stem)
  block(chair, red, 0.62, 0.14, 0.6, 0, 0.56, 0.05)
  // The back is low, because the longest hair hangs almost down to the seat.
  block(chair, red, 0.54, 0.16, 0.1, 0, 0.72, -0.35)
  block(chair, chrome, 0.3, 0.06, 0.16, 0, 0.56, -0.3)
  for (const x of [-0.34, 0.34]) block(chair, chrome, 0.07, 0.06, 0.5, x, 0.82, 0.05)
  block(chair, chrome, 0.44, 0.04, 0.24, 0, 0.18, 0.62)
  return chair
}

function buildStreet(scene) {
  block(scene, mat('#d8cfc4'), 70, 0.1, 4, 0, -0.06, 6.1, false)
  block(scene, mat('#4b4a57'), 70, 0.1, 7, 0, -0.14, 11.6, false)
  block(scene, mat('#d8cfc4'), 70, 0.1, 3, 0, -0.06, 16.6, false)
  const line = mat('#fff3de')
  for (let x = -30; x <= 30; x += 3) block(scene, line, 1.4, 0.02, 0.12, x, -0.08, 11.6, false)
  const colors = ['#f7a531', '#8fc1d4', '#ef8a7a', '#b9d08b', '#cdb0e0', '#f3d27a', '#7fb8a4']
  const window = mat('#3e5a73', { roughness: 0.25 })
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 6.2
    const h = 5.5 + ((i * 37) % 5)
    block(scene, mat(colors[i % colors.length]), 6, h, 4, x, h / 2, 20, false)
    for (let floor = 0; floor < Math.floor(h / 2.4); floor++) {
      for (const dx of [-1.8, 0, 1.8]) block(scene, window, 1, 1.3, 0.1, x + dx, 1.5 + floor * 2.3, 17.98, false)
    }
  }
  // The shops on either side.
  for (const [x, color, h] of [[-9.3, '#8fc1d4', 5.6], [9.3, '#f3d27a', 6.4], [-17.4, '#cdb0e0', 7], [17.4, '#ef8a7a', 5.4]]) {
    block(scene, mat(color), 7.9, h, 8, x, h / 2, 0, false)
    for (const dx of [-2.1, 0, 2.1]) block(scene, window, 1.2, 1.3, 0.1, x + dx, 4, 4.02, false)
    block(scene, window, 5.4, 1.7, 0.1, x, 1.5, 4.02, false)
  }
  const trunk = mat('#7a4a2d')
  const leaves = mat('#5aa84f')
  for (const x of [-12, -4.4, 7.5, 14]) {
    block(scene, trunk, 0.18, 2.2, 0.18, x, 1.1, 15.6)
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), leaves)
    crown.position.set(x, 2.8, 15.6)
    crown.castShadow = true
    scene.add(crown)
  }
}

function makeCar(scene, i) {
  const car = new THREE.Group()
  const forward = i % 2 ? 1 : -1
  block(car, mat(['#ef5b5b', '#3d6fd6', '#f3d27a'][i], { roughness: 0.35 }), 3.4, 0.6, 1.5, 0, 0.55, 0)
  block(car, mat('#29323f', { roughness: 0.2 }), 1.8, 0.55, 1.35, -0.15 * forward, 1.1, 0)
  const wheel = new THREE.CylinderGeometry(0.32, 0.32, 0.2, 16).rotateX(Math.PI / 2)
  const rubber = mat('#1c1a20')
  for (const x of [-1.1, 1.1]) {
    for (const z of [-0.72, 0.72]) {
      const w = new THREE.Mesh(wheel, rubber)
      w.position.set(x, 0.24, z)
      car.add(w)
    }
  }
  car.position.set(-20 + i * 17, -0.05, forward > 0 ? 9.9 : 13.3)
  car.userData.speed = forward * (4.5 + i)
  scene.add(car)
  return car
}
