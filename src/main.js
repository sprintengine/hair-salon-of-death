import * as THREE from 'three'
import { sound, startAudio, setMuted } from './audio.js'
import { GREETINGS, REMARKS, WAITING, gossip, pick, reactionLine } from './lines.js'
import { Person } from './person.js'
import { START_REPUTATION, arrivalGap, clampRep, payment, repChange } from './reputation.js'
import { CHAIR, DOOR_X, SEATS, SIDEWALK, STREET_END, buildSalon } from './salon.js'
import { STYLES, nameCut, scoreCut, targetsFor } from './styles.js'
import { Clippings, Tool } from './tools.js'
import { $, hint, hush, isTalking, say, show, showResult, showWall, updateBubbles, updateHud } from './ui.js'

const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.95
const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 90)
const salon = buildSalon(scene)
const tool = new Tool(scene)
const clippings = new Clippings(scene)

// ---------------------------------------------------------------- the save

const SAVE = 'hair-salon-of-death'
const MAX_CUTS = 60
const game = { rep: START_REPUTATION, money: 0, cuts: [] }
try {
  Object.assign(game, JSON.parse(localStorage.getItem(SAVE)))
} catch {
  // A save that cannot be read is treated as a new shop.
}
function save() {
  try {
    localStorage.setItem(SAVE, JSON.stringify(game))
  } catch {
    // The game carries on without saving when storage is full or turned off.
  }
}

// --------------------------------------------------------------- the people

const customers = []
const walkers = []
const leavers = new Set()
const MAX_VICTIMS = 9
const FACING_FRONT = Math.PI

function addPerson(options) {
  const person = new Person(options)
  scene.add(person.root)
  return person
}

/** Sends somebody up and down the pavement for ever. */
function stroll(walker) {
  const { person } = walker
  const from = Math.sign(person.root.position.x) || 1
  const lane = pick(SIDEWALK)
  person.root.position.set(from * STREET_END, 0, lane)
  person.walk([[-from * STREET_END, lane]], { speed: 1 + Math.random() * 0.6, done: () => stroll(walker) })
}

for (let i = 0; i < 7; i++) {
  const walker = { person: addPerson({ density: 300 }), victim: false }
  walkers.push(walker)
  walker.person.root.position.x = i % 2 ? 1 : -1
  stroll(walker)
  walker.person.root.position.x = (Math.random() - 0.5) * 26
}

function newCustomer(distance = 13) {
  const seat = SEATS.findIndex((_, i) => !customers.some((c) => c.seat === i))
  if (seat < 0) return
  const customer = { person: addPerson(), seat, state: 'arriving' }
  const { person } = customer
  customers.push(customer)
  const side = Math.random() < 0.5 ? -1 : 1
  person.root.position.set(side * distance, 0, SIDEWALK[0])
  const s = SEATS[seat]
  person.walk([[DOOR_X, SIDEWALK[0]], [DOOR_X, 4.2]], {
    speed: 2.1,
    done() {
      sound.bell()
      person.walk([[DOOR_X, 3.1], [-2.3, s.z], [s.x, s.z]], {
        speed: 1.9,
        facing: Math.PI / 2,
        done() {
          person.pose = 'sit'
          customer.state = 'waiting'
          say(person, pick(WAITING), { style: 'small' })
          if (mode === 'idle' && !game.cuts.length) hint('Click on a customer to go over to them.')
        },
      })
    },
  })
}

// --------------------------------------------------------------- the camera

const view = { position: new THREE.Vector3(), look: new THREE.Vector3(), speed: 3 }
const goalRotation = new THREE.Quaternion()
const m = new THREE.Matrix4()
const v = new THREE.Vector3()

function lookFrom(px, py, pz, lx, ly, lz, speed = 3) {
  view.position.set(px, py, pz)
  view.look.set(lx, ly, lz)
  view.speed = speed
}

const pointer = { x: 0, y: 0, inside: false }
const orbit = { spin: 0, tilt: 0.12, turning: 0 }
let mode = 'title'
let current = null
let runner = null
let runnerTime = 0

function aimCamera(dt) {
  const narrow = Math.min(1.35, Math.max(1, 1.15 / camera.aspect))
  if (mode === 'title') {
    const t = performance.now() / 1000
    lookFrom(Math.sin(t * 0.2) * 1.6, 2.1, 4 + 8.8 * Math.max(1, 1.45 / camera.aspect), 0, 2.35, 4)
  } else if (mode === 'idle') {
    // A tall screen only has room for the waiting area.
    if (camera.aspect < 1) lookFrom(2.6, 2.1, -3.3, -3.2 - pointer.x * 0.5, 0.9, 0.6, 2.4)
    // The narrower the view is, the more it turns towards the seats.
    else lookFrom(1.1, 2, -3.75, -0.5 - 2.8 / camera.aspect - pointer.x * 2.4, 0.9 + pointer.y * 0.6, 2.4)
    if (runnerTime > 0) {
      runnerTime -= dt
      runner.headPosition(view.look)
      view.look.y -= 0.3
    }
  } else if (mode === 'talk') {
    current.person.headPosition(v)
    lookFrom(v.x + 1.45 * narrow, 1.4, v.z - 0.35, v.x, v.y - 0.12, v.z)
  } else if (mode === 'react') {
    lookFrom(CHAIR.x, 1.75, -3.8, CHAIR.x, 1.38, CHAIR.z - 0.75, 7)
  } else {
    // The camera stays on the mirror side, and the chair does the turning.
    const reach = (mode === 'cut' ? 1.3 : 1.75) * narrow
    const y = 1.42
    lookFrom(
      CHAIR.x,
      y + Math.sin(orbit.tilt) * reach,
      CHAIR.z - Math.cos(orbit.tilt) * reach,
      CHAIR.x,
      y - 0.1,
      CHAIR.z,
      4.5,
    )
  }
  m.lookAt(view.position, view.look, camera.up)
  goalRotation.setFromRotationMatrix(m)
  const k = 1 - Math.exp(-dt * view.speed)
  camera.position.lerp(view.position, k)
  camera.quaternion.slerp(goalRotation, k)
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = camera.aspect < 1 ? 62 : 52
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
resize()

// --------------------------------------------------------------- the photos

const photoCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 60)
const PHOTO = 240

/** Draws somebody's head into a square canvas, seen from `angle`. */
function takePhoto(person, angle, context, x, size) {
  const toolWasVisible = tool.group.visible
  tool.group.visible = false
  person.root.updateWorldMatrix(true, true)
  person.headPosition(v)
  const a = person.root.rotation.y + angle
  photoCamera.position.set(v.x + Math.sin(a) * 1.75, v.y + 0.12, v.z + Math.cos(a) * 1.75)
  photoCamera.lookAt(v.x, v.y - 0.12, v.z)
  renderer.setViewport(0, 0, PHOTO, PHOTO)
  renderer.render(scene, photoCamera)
  const px = PHOTO * renderer.getPixelRatio()
  const canvas = renderer.domElement
  context.drawImage(canvas, 0, canvas.height - px, px, px, x, 0, size, size)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  tool.group.visible = toolWasVisible
}

function portrait(person) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 150
  takePhoto(person, 0.35, canvas.getContext('2d'), 0, 150)
  return canvas.toDataURL('image/jpeg', 0.8)
}

// ------------------------------------------------------------ the game flow

const later = []
const after = (seconds, run) => later.push({ seconds, run })

function setMode(next) {
  mode = next
  show('#talk', mode === 'talk')
  show('#cutting', mode === 'cut')
  show('#photo', mode === 'cut')
  if (mode !== 'cut') {
    tool.group.visible = false
    stopCutting()
  }
  document.body.style.cursor = ''
  $('#hint').classList.toggle('raised', mode === 'cut')
  hint(null)
}

function open() {
  startAudio()
  show('#start', false)
  show('#hud', true)
  setMode('idle')
  newCustomer(7)
}

function visit(customer) {
  current = customer
  setMode('talk')
  say(customer.person, pick(GREETINGS), { seconds: 30 })
}

function backToWaiting() {
  if (current) hush(current.person)
  current = null
  setMode('idle')
}

function callOver() {
  const customer = current
  const { person } = customer
  hush(person)
  customer.state = 'walking'
  customer.seat = -1
  orbit.spin = 0
  orbit.tilt = 0.12
  setMode('coming')
  const { z } = person.root.position
  person.walk([[-2.3, z], [0.1, -1.7], [CHAIR.x, CHAIR.z - 0.75]], {
    speed: 2.1,
    facing: FACING_FRONT,
    done() {
      customer.state = 'chair'
      person.pose = 'sit'
      person.cape.visible = true
      person.hair.mesh.castShadow = true
      person.root.position.set(CHAIR.x, 0.15, CHAIR.z)
      after(0.7, () => consult(customer))
    },
  })
}

/** The customer says what they want and holds up a photo of it. */
function consult(customer) {
  const { person } = customer
  const { hair } = person
  const options = STYLES.filter((s) => s.kinds.includes(hair.kind) && s.id !== game.lastStyle)
  customer.style = pick(options)
  game.lastStyle = customer.style.id
  customer.target = targetsFor(customer.style, hair.strands)
  customer.before = portrait(person)
  const context = $('#photo canvas').getContext('2d')
  hair.setLengths(customer.target)
  takePhoto(person, 0.3, context, 0, 240)
  takePhoto(person, Math.PI - 0.55, context, 240, 240)
  hair.setLengths(hair.initial)
  customer.remarks = 0
  customer.quiet = 0
  setMode('cut')
  selectTool('scissors')
  say(person, pick(customer.style.asks), { seconds: 9 })
  if (game.cuts.length < 2) hint('Hold on the hair to cut it. Drag beside the head to turn the chair.')
}

function finish() {
  const customer = current
  const { person } = customer
  const { hair } = person
  setMode('reveal')
  hush(person)
  orbit.spin = Math.round(orbit.spin / (Math.PI * 2)) * Math.PI * 2
  orbit.tilt = 0.06
  person.mood = 'neutral'

  const score = scoreCut(hair.initial, customer.target, hair.lengths)
  const cut = nameCut(customer.style, score, hair.roots, hair.initial, hair.lengths)
  const quote = reactionLine(score, cut)
  const change = repChange(score)
  const paid = payment(score, game.rep)

  after(1.5, () => {
    setMode('react')
    person.cape.visible = false
    const good = score >= 0.5
    if (score >= 0.75) {
      person.mood = 'ecstatic'
      sound.cheer(person.voice)
    } else if (good) {
      person.mood = 'happy'
    } else if (score >= 0.3 || cut === 'The Absolutely Nothing') {
      person.mood = 'angry'
      sound.grumble(person.voice)
    } else {
      person.mood = 'horror'
      sound.scream(person.voice)
    }
    // The photo should show the reaction, so it waits for the face to change.
    after(0.35, () => {
      const entry = { name: person.name, cut, score, quote, before: customer.before, after: portrait(person) }
      game.cuts = [...game.cuts, entry].slice(-MAX_CUTS)
      game.rep = clampRep(game.rep + change)
      game.money += paid
      save()
      updateHud(game)
      showResult({ cut, score, change, paid })
      if (paid) sound.cash()
    })
    person.root.position.set(CHAIR.x, 0, CHAIR.z - 0.75)
    person.pose = score >= 0.75 ? 'cheer' : person.mood === 'horror' ? 'clutch' : 'stand'
    person.hop = score >= 0.75 ? 0.12 : 0
    say(person, quote, { seconds: 5, style: person.mood === 'horror' ? 'shout' : '', quiet: person.mood === 'horror' })
    after(3.3, () => leave(customer, score))
  })
}

function leave(customer, score) {
  const { person } = customer
  show('#result', false)
  customers.splice(customers.indexOf(customer), 1)
  current = null
  leavers.add(person)
  runner = person
  runnerTime = 4.5
  person.hop = 0
  person.hair.mesh.castShadow = false
  const upset = person.mood === 'horror'
  person.pose = upset ? 'panic' : 'stand'
  if (upset) say(person, pick(['AAAAAAAAH!', 'DON’T LOOK AT ME!', 'I NEED A HAT!', 'MUMMY!']), { seconds: 4, style: 'shout', quiet: true })
  const side = Math.random() < 0.5 ? -1 : 1
  person.walk(
    [[0.2, -1.5], [0.2, 0.9], [DOOR_X, 3.1], [DOOR_X, SIDEWALK[1]], [side * STREET_END, SIDEWALK[1]]],
    {
      speed: upset ? 4.6 : 2.1,
      done() {
        leavers.delete(person)
        // From now on they walk past the window with the hair you gave them.
        person.pose = 'stand'
        if (upset) person.mood = 'sad'
        const walker = { person, victim: score < 0.5 }
        walkers.push(walker)
        stroll(walker)
        const old = walkers.filter((w) => w.person !== person && w.person.hair.roots.length > 400)
        if (old.length >= MAX_VICTIMS) {
          walkers.splice(walkers.indexOf(old[0]), 1)
          hush(old[0].person)
          old[0].person.dispose()
        }
      },
    },
  )
  setMode('idle')
}

// ------------------------------------------------------------- the cutting

const raycaster = new THREE.Raycaster()
const localRay = new THREE.Ray()
const inverse = new THREE.Matrix4()
const input = { cutting: false, dragging: false, x: 0, y: 0 }
let nextSnip = 0

function selectTool(name) {
  tool.select(name)
  document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === name))
}

function aim() {
  const { hair, head } = current.person
  raycaster.setFromCamera(pointer, camera)
  head.updateWorldMatrix(true, false)
  localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(head.matrixWorld).invert())
  localRay.direction.normalize()
  return hair.pick(localRay.origin, localRay.direction)
}

function stopCutting() {
  input.cutting = false
  sound.buzz(false)
}

function useTool(dt) {
  nextSnip -= dt
  const hit = pointer.inside ? aim() : null
  document.body.style.cursor = hit || input.cutting ? 'none' : 'grab'
  tool.group.visible = !!hit && !input.dragging
  if (hit) tool.place(v.copy(hit.point).applyMatrix4(current.person.head.matrixWorld), camera, input.cutting)

  const trimming = tool.name === 'trimmer'
  if (!input.cutting) return
  let fallen = []
  if (trimming) {
    if (hit) fallen = current.person.hair.shave(localRay.origin, localRay.direction, hit, 0.055)
    sound.buzz(true, fallen.length)
  } else if (nextSnip <= 0) {
    nextSnip = 0.15
    if (hit) fallen = current.person.hair.snip(localRay.origin, localRay.direction, hit, 0.036, 0.065)
    tool.snap()
    sound.snip()
  }
  if (fallen.length) {
    clippings.drop(fallen, current.person.head.matrixWorld, current.person.hair.color)
    hint(null)
    remark()
  }
}

/** Customers slowly notice that something is very wrong. */
function remark() {
  const { person, target, remarks } = current
  if (current.quiet > 0 || remarks >= REMARKS.length) return
  let ruined = 0
  let wanted = 0
  person.hair.lengths.forEach((l, i) => {
    if (target[i] < 0.05) return
    wanted++
    if (l < 0.02) ruined++
  })
  if (!wanted) return
  let level = remarks
  while (level < REMARKS.length && ruined / wanted >= REMARKS[level][0]) level++
  if (level === remarks) return
  current.remarks = level
  current.quiet = 2.2
  person.mood = level > 1 ? 'worried' : 'neutral'
  say(person, pick(REMARKS[level - 1][1]), { seconds: 3.2 })
}

// --------------------------------------------------------------- the input

function track(e) {
  pointer.x = (e.clientX / innerWidth) * 2 - 1
  pointer.y = 1 - (e.clientY / innerHeight) * 2
  pointer.inside = true
}

function customerUnderPointer() {
  raycaster.setFromCamera(pointer, camera)
  let best = null
  let nearest = 0.42
  for (const c of customers) {
    if (c.state !== 'waiting') continue
    for (const y of [0.6, 1.2]) {
      const d = raycaster.ray.distanceToPoint(v.copy(c.person.root.position).setY(y))
      if (d < nearest) {
        nearest = d
        best = c
      }
    }
  }
  return best
}

const canvas = renderer.domElement
canvas.addEventListener('pointerdown', (e) => {
  track(e)
  if (mode === 'cut') {
    canvas.setPointerCapture(e.pointerId)
    if (e.button === 0 && aim()) {
      input.cutting = true
      nextSnip = 0
    } else {
      input.dragging = true
    }
    input.x = e.clientX
    input.y = e.clientY
  }
})
// This waits for the whole click. Otherwise the end of a tap would land on the
// button that has just appeared under the finger.
canvas.addEventListener('click', (e) => {
  if (mode !== 'idle') return
  track(e)
  const customer = customerUnderPointer()
  if (customer) visit(customer)
})
canvas.addEventListener('pointermove', (e) => {
  track(e)
  if (input.dragging) {
    orbit.spin += (e.clientX - input.x) * 0.009
    tiltBy((e.clientY - input.y) * 0.006)
    input.x = e.clientX
    input.y = e.clientY
  }
  if (mode === 'idle') document.body.style.cursor = customerUnderPointer() ? 'pointer' : ''
})
const release = (e) => {
  stopCutting()
  input.dragging = false
  if (e.pointerType === 'touch') pointer.inside = false
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', release)
canvas.addEventListener('pointerleave', () => (pointer.inside = false))
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
canvas.addEventListener('wheel', (e) => mode === 'cut' && (orbit.spin += e.deltaY * 0.003), { passive: true })

const tiltBy = (amount) => (orbit.tilt = Math.max(-0.25, Math.min(1.25, orbit.tilt + amount)))

const held = new Set()
addEventListener('keydown', (e) => {
  if ($('#wall').open) return
  held.add(e.code)
  if (mode === 'cut' && e.code === 'Digit1') selectTool('scissors')
  if (mode === 'cut' && e.code === 'Digit2') selectTool('trimmer')
  if (mode === 'talk' && e.code === 'Escape') backToWaiting()
})
addEventListener('keyup', (e) => held.delete(e.code))
addEventListener('blur', () => {
  held.clear()
  orbit.turning = 0
  input.dragging = false
  stopCutting()
})

document.querySelectorAll('.tool').forEach((b) => b.addEventListener('click', () => selectTool(b.dataset.tool)))
document.querySelectorAll('.spin').forEach((b) => {
  b.addEventListener('pointerdown', () => (orbit.turning = Number(b.dataset.spin)))
  for (const end of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(end, () => (orbit.turning = 0))
  // A keyboard press has no pointer, so it turns the chair by a fixed amount.
  b.addEventListener('click', (e) => e.detail === 0 && (orbit.spin += Number(b.dataset.spin) * 0.5))
})
$('#start').addEventListener('click', open)
$('#call').addEventListener('click', callOver)
$('#not-yet').addEventListener('click', backToWaiting)
$('#done').addEventListener('click', finish)
$('#open-wall').addEventListener('click', () => showWall(game.cuts))
$('#close-wall').addEventListener('click', () => $('#wall').close())
$('#wall').addEventListener('click', (e) => e.target === $('#wall') && $('#wall').close())
let silent = false
$('#mute').addEventListener('click', () => {
  silent = !silent
  setMuted(silent)
  $('#mute').textContent = silent ? '🔇' : '🔊'
  $('#mute').setAttribute('aria-label', silent ? 'Turn the sound on' : 'Turn the sound off')
})

// ---------------------------------------------------------------- the loop

let untilCustomer = 9
let untilChatter = 5
let shownSpin = 0

function step(dt) {
  for (const t of later.splice(0)) {
    t.seconds -= dt
    if (t.seconds <= 0) t.run()
    else later.push(t)
  }

  if (mode !== 'title') {
    untilCustomer -= dt
    if (untilCustomer <= 0) {
      newCustomer()
      untilCustomer = arrivalGap(game.rep) * (0.8 + Math.random() * 0.4)
    }
    untilChatter -= dt
    if (untilChatter <= 0) {
      untilChatter = 4 + Math.random() * 4
      chatter()
    }
  }

  if (mode === 'cut') {
    const turn = orbit.turning + (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0) - (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0)
    orbit.spin += turn * dt * 2.6
    tiltBy(((held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0)) * dt * 1.4)
    current.quiet -= dt
  }
  shownSpin += (orbit.spin - shownSpin) * (1 - Math.exp(-dt * 12))
  salon.chair.rotation.y = FACING_FRONT + shownSpin
  if (current?.state === 'chair' && current.person.pose === 'sit') {
    current.person.turn = null
    current.person.root.rotation.y = FACING_FRONT + shownSpin
  }

  for (const c of customers) c.person.update(dt)
  for (const w of walkers) w.person.update(dt)
  for (const person of leavers) person.update(dt)
  const byTheDoor = [...customers.map((c) => c.person), ...leavers].some((p) => salon.atDoor(p.root.position))
  salon.update(dt, byTheDoor, mode !== 'title')
  clippings.update(dt)
  tool.update(dt)
  aimCamera(dt)
  if (mode === 'cut') {
    camera.updateMatrixWorld()
    useTool(dt)
  }
  updateBubbles(dt, camera, mode === 'cut' || mode === 'reveal' || mode === 'react' ? current.person : null)
}

function chatter() {
  if (mode !== 'idle') return
  const near = walkers.filter((w) => Math.abs(w.person.root.position.x) < 4 && !isTalking(w.person))
  const waiting = customers.filter((c) => c.state === 'waiting' && !isTalking(c.person))
  if (waiting.length && Math.random() < 0.4) say(pick(waiting).person, pick(WAITING), { style: 'small' })
  else if (near.length) {
    const w = pick(near)
    say(w.person, w.victim ? pick(['Don’t go in there.', 'It will grow back. It will grow back.', 'I used to have hair.']) : gossip(game.rep), { style: 'small', quiet: true })
  }
}

updateHud(game)
lookFrom(0, 2.1, 12.8, 0, 2.35, 4)
camera.position.copy(view.position)
camera.lookAt(view.look)

const clock = new THREE.Timer()
renderer.setAnimationLoop((time) => {
  clock.update(time)
  step(Math.min(0.05, clock.getDelta()))
  renderer.render(scene, camera)
})

// Lets tests in the browser skip ahead. It is left out of the built game.
if (import.meta.env.DEV) {
  window.salonTest = { game, customers, walkers, leavers, orbit, camera, renderer, step, mode: () => mode, current: () => current }
}
