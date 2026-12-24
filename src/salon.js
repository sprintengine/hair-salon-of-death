import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CHAIRS, DOOR_X, SEATS } from './layout.js'
import { BOARDS, CLAY, FELT, PLASTER, TILES, WOOD, material, repeatUV, wrapBox } from './textures.js'

// The shop is a small wooden set, built for puppets.

const NOON = new THREE.Color('#ffe2b4')
const DUSK = new THREE.Color('#ff8f45')
const SKY = new THREE.Color('#bfdfe6')
const SUNSET = new THREE.Color('#f3a77c')

// The same paint is mixed once, so that everything in it can be drawn together.
const paints = new Map()
const paint = (texture, color, rest) => {
  const key = [texture.map.id, color, JSON.stringify(rest)].join()
  if (!paints.has(key)) paints.set(key, material(texture, color, rest))
  return paints.get(key)
}
const boards = (color) => paint(BOARDS, color, { roughness: 0.78 })
const wood = (color) => paint(WOOD, color, { roughness: 0.7 })
const felt = (color) => paint(FELT, color, { roughness: 1, bump: 0.8 })
const clay = (color, rest) => paint(CLAY, color, { roughness: 0.7, bump: 0.6, ...rest })
const brass = new THREE.MeshStandardMaterial({ color: '#c8923c', metalness: 0.85, roughness: 0.34 })
const thread = new THREE.MeshStandardMaterial({ color: '#fbeccb', roughness: 0.95 })

/** A box with soft edges. `size` is how many metres one copy of the texture covers. */
function block(parent, mat, w, h, d, x, y, z, { shadow = true, round = 0.02, size = 0.9 } = {}) {
  const r = Math.min(round, w * 0.49, h * 0.49, d * 0.49)
  const m = new THREE.Mesh(wrapBox(new RoundedBoxGeometry(w, h, d, 3, r), size), mat)
  m.position.set(x, y, z)
  m.castShadow = shadow
  m.receiveShadow = true
  parent.add(m)
  return m
}

function lathe(parent, mat, profile, x, y, z) {
  const m = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a, b)), 28), mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}

/** A line of big hand-sewn stitches that runs through `points`. */
export function stitches(points, { gap = 0.055, thick = 0.006, closed = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'catmullrom', 0.05)
  const n = Math.round(curve.getLength() / gap)
  const up = new THREE.Vector3(0, 1, 0)
  const turn = new THREE.Quaternion()
  const parts = []
  for (let i = 0; i < n; i++) {
    const at = curve.getPointAt(i / n)
    turn.setFromUnitVectors(up, curve.getTangentAt(i / n))
    parts.push(new THREE.CapsuleGeometry(thick, gap * 0.48, 2, 5).applyQuaternion(turn).translate(at.x, at.y, at.z))
  }
  return new THREE.Mesh(mergeGeometries(parts), thread)
}

/** Joins everything in `group` that has the same material into one shape. */
function join(group) {
  group.updateMatrixWorld(true)
  const back = group.matrixWorld.clone().invert()
  const sets = new Map()
  group.traverse((m) => {
    if (!m.isMesh) return
    const key = `${m.material.uuid}${m.castShadow}`
    if (!sets.has(key)) sets.set(key, [])
    sets.get(key).push(m)
  })
  for (const meshes of sets.values()) {
    const parts = meshes.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
      return g.applyMatrix4(back.clone().multiply(m.matrixWorld))
    })
    const one = new THREE.Mesh(mergeGeometries(parts), meshes[0].material)
    one.castShadow = meshes[0].castShadow
    one.receiveShadow = true
    for (const m of meshes) m.removeFromParent()
    group.add(one)
  }
  return group
}

/** Stitches around the edge of a flat rectangle that faces +z. */
function hem(parent, w, h, x, y, z, turnX = 0) {
  const [a, b] = [w / 2, h / 2]
  const c = 0.03
  const s = stitches([[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]].map(([p, q]) => new THREE.Vector3(p, q, 0)))
  s.position.set(x, y, z)
  s.rotation.x = turnX
  parent.add(s)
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
    lines.forEach((l, i) => {
      // Every line was painted by hand, and not very carefully.
      c.save()
      c.translate(w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.15)
      c.rotate(((i % 2) - 0.5) * 0.02)
      c.fillText(l, 0, 0, w * 0.92)
      c.restore()
    })
  })
}

/** A painted board that is held to the wall by four brass pins. */
function poster(parent, texture, color, w, h, x, y, z, rotation) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotation
  g.rotation.z = (w * 7.3) % 0.05
  parent.add(g)
  block(g, wood(color), w, h, 0.05, 0, 0, 0)
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.94), new THREE.MeshStandardMaterial({ map: texture, normalMap: WOOD.normalMap, roughness: 0.85 }))
  face.position.z = 0.0262
  face.receiveShadow = true
  g.add(face)
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), brass)
    pin.position.set(a * w * 0.44, b * h * 0.42, 0.03)
    g.add(pin)
  }
}

/** A brass lamp on a bent arm. */
function lampOn(scene, x, y, z, rotation) {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotation
  scene.add(g)
  const arm = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.04, 0.12], [0, 0.17, 0.22], [0, 0.16, 0.36], [0, 0.03, 0.42]].map((p) => new THREE.Vector3(...p)))
  g.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 24, 0.016, 8), brass))
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 20).rotateX(Math.PI / 2), brass)
  g.add(plate)
  const shade = lathe(g, brass, [[0.03, 0.05], [0.05, 0.03], [0.07, -0.02], [0.17, -0.12], [0.18, -0.13], [0.165, -0.125], [0.06, -0.03], [0, 0]], 0, 0.02, 0.42)
  shade.castShadow = false
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffc46b', emissiveIntensity: 5 }))
  bulb.position.set(0, -0.09, 0.42)
  g.add(bulb)
  const light = new THREE.PointLight('#ffb765', 5.5, 6.5, 1.6)
  light.position.set(0, -0.2, 0.5)
  g.add(light)
  return light
}

export function buildSalon(world) {
  // Things that never move go into `scene`, and are joined together at the end.
  const scene = new THREE.Group()
  world.add(scene)

  world.background = SKY.clone()
  world.fog = new THREE.Fog(SKY.clone(), 24, 62)
  const sky = new THREE.HemisphereLight('#fff1de', '#b98a6c', 1.15)
  world.add(sky)
  const sun = new THREE.DirectionalLight(NOON.clone(), 4.2)
  sun.position.set(-8.5, 9.2, 15)
  sun.target.position.set(0, 0, 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 9, bottom: -9, near: 1, far: 40 })
  sun.shadow.normalBias = 0.035
  sun.shadow.radius = 3.5
  world.add(sun, sun.target)
  // This light belongs to the barber's chair, so the hair is always readable.
  const lamp = new THREE.PointLight('#ffe6c4', 7.5, 7)
  lamp.position.set(CHAIRS[0].x - 0.6, 2.6, CHAIRS[0].z - 1.4)
  world.add(lamp)

  const pink = boards('#f3a9b4')
  const teal = boards('#268480')
  const tealTrim = wood('#22756f')
  const cream = wood('#f6e6c6')
  const brown = wood('#9a5a36')
  const dark = wood('#3a2a36')
  const red = wood('#cf3040')
  const plain = { shadow: false }

  const tiles = new THREE.Mesh(repeatUV(new THREE.PlaneGeometry(10, 8), 8, 6.4), new THREE.MeshStandardMaterial({ ...TILES, roughness: 0.27, envMapIntensity: 1.1 }))
  tiles.material.normalScale.set(0.26, 0.26)
  tiles.rotation.x = -Math.PI / 2
  tiles.receiveShadow = true
  scene.add(tiles)

  // The room itself. The walls and the ceiling keep the sun out, so it only
  // comes in through the window.
  block(scene, pink, 10.2, 3.4, 0.2, 0, 1.7, -4.1)
  block(scene, pink, 0.2, 3.4, 8.2, -5.1, 1.7, 0)
  block(scene, pink, 0.2, 3.4, 8.2, 5.1, 1.7, 0)
  block(scene, boards('#efd9b4'), 10.4, 0.2, 8.2, 0, 3.5, 0, { size: 1.6 })
  for (const z of [-3, -1.2, 0.6, 2.4]) block(scene, wood('#d9b483'), 10, 0.16, 0.2, 0, 3.33, z, plain)
  for (const x of [-4.96, 4.96]) {
    block(scene, teal, 0.08, 1, 8, x, 0.5, 0, plain)
    block(scene, tealTrim, 0.13, 0.07, 8, x, 1.02, 0, plain)
    block(scene, tealTrim, 0.13, 0.14, 8, x, 0.07, 0, plain)
  }
  block(scene, teal, 10, 1, 0.08, 0, 0.5, -3.96, plain)
  block(scene, tealTrim, 10, 0.07, 0.13, 0, 1.02, -3.96, plain)

  // The shop front, with a gap for the door.
  const front = 4.05
  block(scene, teal, 7.1, 0.7, 0.18, -1.55, 0.35, front)
  block(scene, tealTrim, 7.1, 0.08, 0.32, -1.55, 0.72, front)
  block(scene, teal, 1.5, 3.4, 0.18, 4.35, 1.7, front)
  block(scene, teal, 10.2, 0.65, 0.18, 0, 3.08, front)
  block(scene, cream, 7.1, 0.12, 0.24, -1.5, 2.76, front)
  for (const x of [-5, -1.6, 2]) block(scene, cream, 0.15, 2.7, 0.24, x, 1.4, front)
  const glass = new THREE.MeshStandardMaterial({ color: '#dff6ff', transparent: true, opacity: 0.07, roughness: 0.05, depthWrite: false })
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(6.9, 2.1), glass)
  pane.position.set(-1.5, 1.75, front)
  world.add(pane)
  const lettering = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 0.62),
    new THREE.MeshBasicMaterial({
      map: sign(['CUTS · SHAVES · REGRETS'], { w: 1024, h: 205, fg: '#fff0d2', size: 92 }),
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  )
  lettering.position.set(0.2, 1.05, front + 0.03)
  world.add(lettering)

  const door = new THREE.Group()
  door.position.set(2.1, 0, front)
  world.add(door)
  block(door, red, 0.14, 2.7, 0.08, 0.07, 1.35, 0)
  block(door, red, 0.14, 2.7, 0.08, 1.38, 1.35, 0)
  block(door, red, 1.4, 0.15, 0.08, 0.72, 2.62, 0)
  block(door, red, 1.4, 0.62, 0.08, 0.72, 0.31, 0)
  for (const z of [-0.05, 0.05]) block(door, red, 0.92, 0.34, 0.03, 0.72, 0.31, z, plain)
  for (const z of [-0.09, 0.09]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 14), brass)
    knob.position.set(1.36, 1.15, z)
    door.add(knob)
  }
  for (const y of [0.5, 1.4, 2.3]) block(door, brass, 0.05, 0.2, 0.12, 0.01, y, 0, plain)

  // The big sign over the window.
  block(scene, dark, 10.4, 1.5, 0.3, 0, 4.15, front + 0.12, { round: 0.06 })
  const title = new THREE.Mesh(
    new THREE.PlaneGeometry(9.9, 1.25),
    new THREE.MeshStandardMaterial({ map: sign(['HAIR SALON OF DEATH'], { w: 2048, h: 259, bg: '#3a2a36', fg: '#ff5d80', size: 215 }), normalMap: FELT.normalMap, roughness: 0.95 }),
  )
  title.position.set(0, 4.15, front + 0.273)
  scene.add(title)
  hem(scene, 10.1, 1.3, 0, 4.15, front + 0.276)
  awning(scene, front)

  // The barber's pole turns by sliding its texture.
  const spiral = painted(128, 128, (c) => {
    c.fillStyle = '#fff0d2'
    c.fillRect(0, 0, 128, 128)
    ;['#cf3040', '#34599c'].forEach((color, i) => {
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
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 24), new THREE.MeshStandardMaterial({ map: spiral, roughness: 0.4 }))
  pole.position.set(4.35, 1.8, front + 0.3)
  world.add(pole)
  for (const [y, s] of [[1.25, -1], [2.35, 1]]) {
    lathe(scene, brass, [[0, 0.16 * s], [0.06, 0.15 * s], [0.08, 0.09 * s], [0.17, 0.05 * s], [0.17, -0.05 * s], [0, -0.06 * s]], 4.35, y, front + 0.3).material.side = THREE.DoubleSide
  }

  // The waiting area.
  SEATS.forEach((s, i) => {
    const seat = felt(['#f0a22e', '#2f9c86', '#d94a4a', '#7d4fc0', '#3564c0'][i])
    block(scene, seat, 0.62, 0.13, 0.7, s.x - 0.08, 0.43, s.z, { round: 0.055, size: 0.5 })
    block(scene, seat, 0.13, 0.62, 0.7, s.x - 0.42, 0.78, s.z, { round: 0.055, size: 0.5 })
    for (const dz of [-0.27, 0.27]) {
      block(scene, cream, 0.07, 0.4, 0.07, s.x + 0.14, 0.2, s.z + dz)
      block(scene, cream, 0.07, 0.4, 0.07, s.x - 0.36, 0.2, s.z + dz)
    }
  })
  block(scene, brown, 0.72, 0.07, 0.9, -3.6, 0.44, 3.35)
  for (const [x, z] of [[-3.88, 3], [-3.32, 3], [-3.88, 3.7], [-3.32, 3.7]]) block(scene, brown, 0.08, 0.42, 0.08, x, 0.21, z)
  block(scene, felt('#d94a4a'), 0.26, 0.035, 0.34, -3.6, 0.495, 3.2).rotation.y = 0.4
  block(scene, cream, 0.26, 0.035, 0.34, -3.55, 0.53, 3.3).rotation.y = -0.3

  const face = '"Arial Black", Impact, sans-serif'
  poster(scene, sign(['NO REFUNDS', 'NO MIRRORS'], { w: 512, h: 384, bg: '#fbeccb', fg: '#c9273f', size: 70, font: face }), '#fbeccb', 1.2, 0.9, -4.96, 2.1, 1.7, Math.PI / 2)
  poster(scene, sign(['IT GROWS', 'BACK*', '*usually'], { w: 512, h: 512, bg: '#f3b52f', fg: '#3a2a20', size: 82, font: face }), '#f3b52f', 1.05, 1.05, -4.96, 2.1, -0.2, Math.PI / 2)
  poster(scene, sign(['DAYS SINCE', 'LAST INCIDENT', '0'], { w: 512, h: 384, bg: '#2f9c86', fg: '#fbeccb', size: 62, font: face }), '#2f9c86', 1.3, 0.98, 4.96, 2.05, -0.6, -Math.PI / 2)
  const lamps = [lampOn(scene, -4.95, 2.72, 1.72, Math.PI / 2), lampOn(scene, -4.95, 2.78, -0.2, Math.PI / 2), lampOn(scene, 4.95, 2.6, 1.6, -Math.PI / 2)]

  // The counter on the right.
  block(scene, brown, 0.7, 0.92, 2, 4.6, 0.46, 2.1)
  for (const z of [1.45, 2.1, 2.75]) {
    block(scene, brown, 0.04, 0.7, 0.56, 4.24, 0.48, z)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), brass)
    knob.position.set(4.2, 0.62, z)
    scene.add(knob)
  }
  block(scene, cream, 0.82, 0.08, 2.12, 4.56, 0.97, 2.1)
  ;['#d94a4a', '#3564c0', '#a8bf3f', '#7d4fc0', '#f0a22e'].forEach((c, i) => {
    const z = 1.35 + i * 0.27
    lathe(scene, clay(c, { roughness: 0.4 }), [[0, 0], [0.065, 0], [0.07, 0.02], [0.066, 0.17], [0.03, 0.22], [0.026, 0.27], [0, 0.27]], 4.68, 1.01, z)
    lathe(scene, i % 2 ? brass : cream, [[0.032, 0], [0.034, 0.05], [0.02, 0.07], [0, 0.07]], 4.68, 1.27, z)
  })
  ;['#fbeccb', '#d94a4a', '#9ed0cb'].forEach((c, i) => block(scene, felt(c), 0.36, 0.07, 0.3, 4.52, 1.05 + i * 0.07, 2.85, { round: 0.034, size: 0.4 }))

  lathe(scene, clay('#c9663f'), [[0, 0], [0.16, 0], [0.22, 0.32], [0.25, 0.33], [0.25, 0.4], [0.2, 0.4], [0.19, 0.34], [0, 0.34]], -4.45, 0, -2.3)
  const leaf = felt('#4a9a4c')
  for (let i = 0; i < 11; i++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), leaf)
    const a = i * 2.4
    l.scale.set(0.075, 0.42, 0.025)
    l.position.set(-4.45 + Math.cos(a) * 0.17, 0.74 + (i % 3) * 0.05, -2.3 + Math.sin(a) * 0.17)
    l.rotation.set(Math.sin(a) * 0.42, -a, -Math.cos(a) * 0.42, 'YXZ')
    l.castShadow = true
    scene.add(l)
  }

  const chairs = CHAIRS.map((at) => makeChair(world, at, cream))

  // The far side of the street is hidden when the camera stands back there.
  const across = new THREE.Group()
  buildStreet(scene, across, front)
  join(scene)
  world.add(join(across))
  join(door)
  const cars = [0, 1, 2].map((i) => makeCar(world, i))

  return {
    across,
    chairs,
    lamp,
    atDoor: (p) => Math.abs(p.x - DOOR_X) < 0.7 && Math.abs(p.z - front) < 1.25,
    update(dt, doorOpen, traffic, evening) {
      // The light turns golden towards five o'clock, and the lamps take over.
      sun.color.lerpColors(NOON, DUSK, evening)
      sun.intensity = 4.2 - evening * 1.4
      sky.intensity = 1.15 - evening * 0.3
      for (const l of lamps) l.intensity = 5.5 + evening * 5
      world.background.lerpColors(SKY, SUNSET, evening)
      world.fog.color.copy(world.background)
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

/** Striped cloth over the window, with a scalloped edge. */
function awning(scene, front) {
  const colors = [felt('#cf3040'), felt('#fbeccb')]
  const n = 18
  const w = 10.6 / n
  for (let i = 0; i < n; i++) {
    const strip = new THREE.Group()
    strip.position.set(-5.3 + w * (i + 0.5), 3.42, front + 0.1)
    scene.add(strip)
    const top = block(strip, colors[i % 2], w * 1.01, 0.035, 0.95, 0, -0.17, 0.42, { size: 0.6 })
    top.rotation.x = 0.4
    const flap = new THREE.Mesh(wrapBox(new RoundedBoxGeometry(w * 0.99, 0.36, 0.035, 4, 0.017), 0.6), colors[i % 2])
    const p = flap.geometry.attributes.position
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) < 0) p.setY(k, p.getY(k) + 0.14 * (p.getX(k) / (w / 2)) ** 2)
    }
    flap.position.set(0, -0.44, 0.87)
    flap.castShadow = true
    strip.add(flap)
  }
}

/** A barber's chair. The whole group turns, and the base is round. */
function makeChair(scene, at, cream) {
  const chair = new THREE.Group()
  chair.position.set(at.x, 0, at.z)
  chair.rotation.y = Math.PI
  scene.add(chair)
  const red = felt('#d3304f')
  lathe(chair, clay('#f3e3c4'), [[0, 0], [0.4, 0], [0.42, 0.03], [0.4, 0.07], [0.15, 0.1], [0.09, 0.14], [0, 0.14]], 0, 0, 0)
  lathe(chair, brass, [[0, 0], [0.11, 0], [0.11, 0.04], [0.075, 0.06], [0.075, 0.3], [0.13, 0.34], [0.13, 0.38], [0, 0.38]], 0, 0.12, 0)
  block(chair, red, 0.64, 0.17, 0.62, 0, 0.55, 0.05, { round: 0.07, size: 0.5 })
  hem(chair, 0.54, 0.52, 0, 0.638, 0.05, -Math.PI / 2)
  hem(chair, 0.54, 0.09, 0, 0.55, 0.362)
  // The back is low, because the longest hair hangs almost down to the seat.
  block(chair, red, 0.56, 0.17, 0.12, 0, 0.72, -0.36, { round: 0.055, size: 0.5 })
  hem(chair, 0.46, 0.09, 0, 0.72, -0.423)
  block(chair, brass, 0.3, 0.16, 0.14, 0, 0.6, -0.3)
  for (const x of [-0.37, 0.37]) {
    block(chair, cream, 0.09, 0.07, 0.56, x, 0.82, 0.05, { round: 0.03 })
    for (const z of [-0.16, 0.24]) block(chair, cream, 0.06, 0.28, 0.06, x, 0.66, z)
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), brass)
    knob.position.set(x, 0.82, 0.335)
    chair.add(knob)
  }
  block(chair, cream, 0.46, 0.05, 0.26, 0, 0.18, 0.62)
  block(chair, brass, 0.08, 0.05, 0.36, 0, 0.24, 0.4).rotation.x = 0.3
  return join(chair)
}

function buildStreet(scene, across, front) {
  const flat = { shadow: false }
  const paving = material(PLASTER, '#e2cfae')
  block(scene, paving, 70, 0.1, 4, 0, -0.06, 6.1, flat)
  block(scene, material(PLASTER, '#6b6269'), 70, 0.1, 7, 0, -0.14, 11.6, flat)
  block(scene, paving, 70, 0.1, 15, 0, -0.06, 22.6, flat)
  const line = felt('#fbeccb')
  for (let x = -30; x <= 30; x += 3) block(scene, line, 1.4, 0.02, 0.12, x, -0.08, 11.6, flat)
  const slab = material(PLASTER, '#cdb891')
  for (let x = -20; x <= 20; x += 1.6) block(scene, slab, 0.03, 0.01, 3.9, x, -0.008, 6.1, flat)

  const colors = ['#e7a544', '#7fb2bd', '#dd7d68', '#a7bf78', '#b79ad0', '#ecc468', '#6fa892']
  const cream = wood('#f6e6c6')
  const pane = new THREE.MeshStandardMaterial({ color: '#4a6274', roughness: 0.25 })
  let frames = []
  let panes = []
  const windowAt = (x, y, z, face, w = 1, h = 1.3) => {
    frames.push(new RoundedBoxGeometry(w + 0.22, h + 0.22, 0.1, 2, 0.03).translate(x, y, z))
    frames.push(new RoundedBoxGeometry(w + 0.36, 0.1, 0.24, 2, 0.03).translate(x, y - h / 2 - 0.12, z + face * 0.06))
    panes.push(new THREE.BoxGeometry(w, h, 0.05).translate(x, y, z + face * 0.045))
    frames.push(new THREE.BoxGeometry(0.06, h, 0.05).translate(x, y, z + face * 0.06))
    frames.push(new THREE.BoxGeometry(w, 0.06, 0.05).translate(x, y + 0.1, z + face * 0.06))
  }
  const putUp = (group) => {
    for (const [parts, mat] of [[frames, cream], [panes, pane]]) {
      const m = new THREE.Mesh(mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g))), mat)
      m.receiveShadow = true
      group.add(m)
    }
    frames = []
    panes = []
  }
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 6.2
    const h = 5.5 + ((i * 37) % 5)
    block(across, material(PLASTER, colors[i % colors.length]), 6.1, h, 4, x, h / 2, 20, { shadow: false, round: 0.12, size: 2.5 })
    block(across, cream, 6.3, 0.25, 0.4, x, h - 0.1, 17.95, flat)
    for (let floor = 0; floor < Math.floor(h / 2.4); floor++) {
      for (const dx of [-1.8, 0, 1.8]) windowAt(x + dx, 1.5 + floor * 2.3, 17.98, -1)
    }
  }
  putUp(across)
  // The shops on either side.
  for (const [x, color, h] of [[-9.3, '#7fb2bd', 5.6], [9.3, '#ecc468', 6.4], [-17.4, '#b79ad0', 7], [17.4, '#dd7d68', 5.4]]) {
    block(scene, material(PLASTER, color), 7.9, h, 8, x, h / 2, 0, { shadow: false, round: 0.12, size: 2.5 })
    for (const dx of [-2.1, 0, 2.1]) windowAt(x + dx, 4, front - 0.05, 1, 1.2, 1.3)
    windowAt(x, 1.5, front - 0.05, 1, 5.4, 1.7)
  }
  putUp(scene)

  const trunk = wood('#8a5636')
  const leaves = felt('#6ba03f')
  const crown = repeatUV(new THREE.SphereGeometry(1.05, 40, 28), 9, 5)
  const p = crown.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    const lump = 1 + 0.045 * (Math.sin(x * 9 + y * 4) + Math.sin(y * 11 + z * 6) + Math.sin(z * 9 - x * 5))
    p.setXYZ(i, x * lump, y * lump, z * lump)
  }
  crown.computeVertexNormals()
  for (const x of [-12, -4.4, 3.6, 8.6, 14]) {
    lathe(across, trunk, [[0.16, 0], [0.11, 0.5], [0.09, 2.2]], x, 0, 15.6)
    const tree = new THREE.Mesh(crown, leaves)
    tree.position.set(x, 2.8, 15.6)
    tree.rotation.y = x
    tree.castShadow = tree.receiveShadow = true
    across.add(tree)
  }
}

function makeCar(scene, i) {
  const car = new THREE.Group()
  const forward = i % 2 ? 1 : -1
  const body = clay(['#d94a4a', '#3564c0', '#ecb93f'][i], { roughness: 0.45 })
  const big = { round: 0.2, size: 1.4 }
  block(car, body, 3.4, 0.62, 1.5, 0, 0.56, 0, big)
  block(car, body, 1.95, 0.72, 1.36, -0.15 * forward, 1.05, 0, big)
  const pane = new THREE.MeshStandardMaterial({ color: '#3c4c58', roughness: 0.2 })
  for (const x of [-0.42, 0.42]) block(car, pane, 0.72, 0.36, 1.4, x - 0.15 * forward, 1.13, 0, { round: 0.06 })
  block(car, pane, 1.99, 0.34, 1.1, -0.15 * forward, 1.13, 0, { round: 0.06 })
  for (const x of [-1.68, 1.68]) block(car, brass, 0.12, 0.13, 1.4, x, 0.36, 0, { round: 0.05 })
  const wheel = new THREE.TorusGeometry(0.23, 0.1, 12, 24)
  const rubber = felt('#2c262b')
  for (const x of [-1.1, 1.1]) {
    for (const z of [-0.72, 0.72]) {
      const w = new THREE.Mesh(wheel, rubber)
      w.position.set(x, 0.28, z)
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 18).rotateX(Math.PI / 2), brass)
      hub.position.copy(w.position)
      car.add(w, hub)
    }
  }
  join(car)
  car.position.set(-20 + i * 17, -0.05, forward > 0 ? 9.9 : 13.3)
  car.userData.speed = forward * (4.5 + i)
  scene.add(car)
  return car
}
