import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { sound, startAudio, setMuted } from './audio.js'
import { MAX_NICKS, NECK, STEADY, fromNeck, hitFace, packBeard, underBlade, unpackBeard } from './beard.js'
import { showHairbook, starRow } from './hairbook.js'
import { CHAIRS, SEATS, SIDEWALK, STREET_END, WALK_IN, WALK_OVER, inFrontOf, waysIn, waysOut } from './layout.js'
import { CLOSING, NERVOUS, NICKED, REMARKS, WAITING, gossip } from './lines.js'
import { Lens } from './lens.js'
import { FriendsLink, SoloLink } from './link.js'
import { THIN_HAIR, makeLook, packHair, unpackHair } from './look.js'
import { Person } from './person.js'
import { Studio } from './photos.js'
import { newSeed, pick } from './random.js'
import { reactionTo } from './reputation.js'
import { DAY } from './room.js'
import { buildSalon } from './salon.js'
import { STYLES, targetsFor } from './styles.js'
import { Clippings, Tool } from './tools.js'
import { $, hint, hush, isTalking, say, show, showResult, timeOf, updateBubbles, updateHud } from './ui.js'

// The room (src/room.js) decides everything that happens in the shop, whether
// it runs here or on a server. This file shows it and passes on what you do.

const renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.autoUpdate = false
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.95
const lens = new Lens(renderer)
// Phones start with a simpler picture.
lens.setQuality(matchMedia('(pointer: coarse)').matches ? 1 : 2)
const scene = new THREE.Scene()
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.3
const camera = new THREE.PerspectiveCamera(52, 1, 0.05, 90)
const salon = buildSalon(scene)
const clippings = new Clippings(scene)
const studio = new Studio(renderer)

// ---------------------------------------------------------------- the save

const SAVE = 'hair-salon-of-death-2'
const FIRST_SAVE = 'hair-salon-of-death'
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE))
    if (saved) return saved
    // The first version of the game kept a list of haircuts with photos.
    const first = JSON.parse(localStorage.getItem(FIRST_SAVE))
    if (!first) return null
    const posts = first.cuts.map((c, i) => ({
      id: `old-${i}`, day: 0, clock: 0, name: c.name, cut: c.cut, score: c.score, photos: [c.before, c.after], caption: c.quote, comments: [], likes: 20,
    }))
    return { day: 1, rep: first.rep, money: first.money, posts, days: [] }
  } catch {
    // A save that cannot be read is treated as a new shop.
    return null
  }
}
function save(data) {
  try {
    localStorage.setItem(SAVE, JSON.stringify(data))
  } catch {
    // The game carries on without saving when storage is full or turned off.
  }
}

// ------------------------------------------------------------- what we know

let link = null
let shop = null
let posts = []
const customers = new Map()
let mode = 'title'
let visiting = null
let dropped = false

const mine = () => {
  if (shop) for (const c of customers.values()) if (c.chair === shop.you) return c
  return null
}
const near = (c) => (c.chair === shop.you ? 1 : 0.4)

/** Everything that belongs to one barber's chair. */
const stations = CHAIRS.map((at, i) => {
  const barber = new Person({ ...makeLook([11, 29, 5, 47][i]), top: '#f7f7f2', bottom: '#29323f', skirt: false })
  barber.root.position.set(at.x + 0.1, 0, at.z + 0.86)
  barber.root.rotation.y = Math.PI
  barber.root.visible = false
  scene.add(barber.root)
  const tag = document.createElement('div')
  tag.className = 'tag'
  tag.hidden = true
  $('#tags').append(tag)
  return { mesh: salon.chairs[i], tool: new Tool(scene), spin: 0, shown: 0, at: null, on: false, barber, tag, snip: 0 }
})

// --------------------------------------------------------------- the people

const walkers = []
const leaving = new Set()
const MAX_VICTIMS = 9
const FACING_MIRROR = Math.PI

function addPerson(look, options) {
  const person = new Person(look, options)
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
  const walker = { person: addPerson(makeLook(newSeed(), THIN_HAIR)), customer: false }
  walkers.push(walker)
  walker.person.root.position.x = i % 2 ? 1 : -1
  stroll(walker)
  walker.person.root.position.x = (Math.random() - 0.5) * 26
}

/** Walks somebody out of the shop. Then they stay in the street for good. */
function sendAway(c, path, speed) {
  const { person } = c
  customers.delete(c.id)
  leaving.add(person)
  person.hop = 0
  person.cape.visible = false
  if (person.whiskers) person.layBack(false)
  person.hair.mesh.castShadow = false
  person.hair.closeUp(false)
  person.now()
  person.root.position.y = 0
  person.walk(path, {
    speed,
    done() {
      leaving.delete(person)
      person.pose = 'stand'
      if (person.mood === 'horror' && !person.ghost) person.mood = 'sad'
      const walker = { person, customer: true, victim: c.score < 0.5 }
      walkers.push(walker)
      stroll(walker)
      const old = walkers.filter((w) => w.customer)
      if (old.length <= MAX_VICTIMS) return
      walkers.splice(walkers.indexOf(old[0]), 1)
      hush(old[0].person)
      old[0].person.dispose()
    },
  })
}

/** Moves along the first `seconds` of a path, for people who set off earlier. */
function skipAhead(person, seconds) {
  for (let t = 0; t < seconds; t += 0.1) person.update(0.1)
}

function meet(info) {
  const look = makeLook(info.seed)
  const person = addPerson(look, { shaving: info.style === 'shave' })
  const style = STYLES.find((s) => s.id === info.style)
  const c = { ...info, state: 'new', person, style, target: targetsFor(style, look.strands), remarks: 0, quiet: 0, dirty: false, spurting: 0 }
  customers.set(c.id, c)
  return c
}

/** Makes a customer do whatever the room says that they are doing now. */
function follow(c, info) {
  const before = c.state
  Object.assign(c, { state: info.state, chair: info.chair, seat: info.seat, left: info.left })
  if (before === info.state) return
  const { person } = c
  const { root } = person
  if (info.state === 'arriving') {
    const path = waysIn.street(info.seat, info.side)
    root.position.set(path[0][0], 0, path[0][1])
    let rang = false
    person.walk(path.slice(1, 3), {
      speed: WALK_IN,
      done() {
        if (!rang) sound.bell()
        rang = true
        person.walk(path.slice(3), { speed: WALK_IN, facing: Math.PI / 2, done: () => (person.pose = 'sit') })
      },
    })
  } else if (info.state === 'waiting') {
    if (before === 'new') sit(c)
    say(person, pick(WAITING), { style: 'small' })
    if (mode === 'idle' && !posts.length) hint('Click on a customer to go over to them.')
  } else if (info.state === 'walking') {
    hush(person)
    const path = waysIn.chair(info.seat, info.chair)
    root.position.set(path[0][0], 0, path[0][1])
    person.pose = 'stand'
    person.walk(path.slice(1), { speed: WALK_OVER, facing: FACING_MIRROR })
  } else if (info.state === 'chair' || info.state === 'reveal') {
    takeChair(c)
    if (info.state === 'chair' && info.chair === shop.you) consult(c)
    if (info.state === 'reveal') {
      if (!c.dead) {
        hush(person)
        person.mood = 'neutral'
      }
      const s = stations[info.chair]
      s.spin = Math.round(s.spin / (Math.PI * 2)) * Math.PI * 2
      s.on = false
      s.at = null
      sound.buzz(info.chair, false)
      sound.scrape(info.chair, false)
    }
  } else if (info.state === 'react' && before === 'new') {
    customers.delete(c.id)
    person.dispose()
  }
}

function sit(c) {
  const seat = SEATS[c.seat]
  c.person.path = []
  c.person.done = null
  c.person.root.position.set(seat.x, 0, seat.z)
  c.person.root.rotation.y = Math.PI / 2
  c.person.turn = null
  c.person.pose = 'sit'
}

function takeChair(c) {
  const { person } = c
  if (person.cape.visible) return
  const at = CHAIRS[c.chair]
  person.path = []
  person.done = null
  person.turn = null
  person.pose = 'sit'
  person.cape.visible = true
  if (person.whiskers) person.layBack(true)
  person.hair.mesh.castShadow = true
  person.hair.closeUp(true)
  person.now()
  person.root.position.set(at.x, 0.15, at.z)
  const s = stations[c.chair]
  s.spin = s.shown = 0
}

/** The customer sees what was done to them. */
function react(c, { post, paid, change }) {
  const { person } = c
  const reaction = reactionTo(post.score, post.cut)
  c.score = post.score
  c.reaction = reaction
  if (post.dead) return pass(c, post, change)
  person.cape.visible = false
  if (person.whiskers) person.layBack(false)
  person.now()
  const [x, z] = inFrontOf(c.chair)
  person.root.position.set(x, 0, z)
  person.root.rotation.y = FACING_MIRROR
  person.mood = { thrilled: 'ecstatic', pleased: 'happy', cross: 'angry', horrified: 'horror' }[reaction]
  person.pose = { thrilled: 'cheer', horrified: 'clutch' }[reaction] ?? 'stand'
  person.hop = reaction === 'thrilled' ? 0.12 : 0
  if (reaction === 'thrilled') sound.cheer(near(c))
  if (reaction === 'cross') sound.grumble(person, near(c))
  if (reaction === 'horrified') sound.scream(person, near(c))
  const screaming = reaction === 'horrified'
  say(person, post.quote, { seconds: 5, style: screaming ? 'shout' : '', quiet: screaming || c.chair !== shop.you })
  if (c.chair !== shop.you) return
  showResult(post.cut, starRow(post.score), change, paid)
  if (paid) sound.cash()
}

/** The body stays behind. The rest of him has a few things to say. */
function pass(c, post, change) {
  const { person } = c
  person.mood = 'dead'
  const ghost = (c.ghost = addPerson(person.look, { shaving: true }))
  ghost.hair.setLengths(person.hair.lengths)
  ghost.whiskers.foam = true
  ghost.whiskers.shaveTo(person.whiskers.left)
  for (const n of person.whiskers.nicks) ghost.whiskers.nick(n, true)
  ghost.haunt()
  ghost.mood = 'sad'
  ghost.root.position.copy(person.root.position)
  ghost.root.rotation.y = FACING_MIRROR
  ghost.root.visible = false
  c.sinking = -1.2
  if (c.chair === shop.you) showResult(post.cut, starRow(post.score), change, 0, true)
  after(1.2, () => {
    ghost.root.visible = true
    sound.ghost(near(c))
    say(ghost, post.quote, { seconds: 5, quiet: true })
  })
}

/** The ghost rises out of the chair while the body goes through the floor. */
function rise(c, dt) {
  c.sinking += dt
  if (c.sinking < 0) return
  const { root } = c.person
  root.position.y = 0.15 - Math.max(0, c.sinking - 1) ** 2 * 0.9
  c.ghost.root.position.y = Math.min(0.1, c.sinking * 0.1)
  c.ghost.root.position.z = root.position.z - Math.min(0.6, c.sinking * 0.4)
  c.ghost.update(dt)
}

function goodbye(c) {
  if (c.ghost) {
    hush(c.person)
    c.person.dispose()
    c.person = c.ghost
    c.reaction = 'dead'
  }
  const { person } = c
  if (c.chair === null) {
    // The shop has closed, and they were still waiting.
    hush(person)
    if (Math.random() < 0.6) say(person, pick(CLOSING))
    person.mood = 'angry'
    person.pose = 'stand'
    const inside = person.root.position.z < 3.2
    sendAway(c, inside ? waysOut.seat(c.side) : [[c.side * STREET_END, SIDEWALK[1]]], 2.1)
    return
  }
  const upset = c.reaction === 'horrified'
  person.pose = upset ? 'panic' : 'stand'
  if (upset) say(person, pick(['AAAAAAAAH!', 'DON’T LOOK AT ME!', 'I NEED A HAT!', 'MUMMY!']), { seconds: 4, style: 'shout', quiet: true })
  if (c.chair === shop.you) {
    runner = person
    runnerTime = 4.5
  }
  sendAway(c, waysOut.chair(c.chair, c.side), upset ? 4.6 : c.ghost ? 1.9 : 2.3)
}

// --------------------------------------------------------- news from the room

function hear(message) {
  if (message.t === 'shop') {
    const first = !shop
    const wasClosed = shop?.phase === 'closed'
    shop = message
    if (dropped) hint(null)
    dropped = false
    if (first) salon.lamp.position.x = CHAIRS[shop.you].x - 0.6
    stations.forEach(({ barber, tag }, i) => {
      const p = shop.players[i]
      barber.root.visible = !!p && i !== shop.you
      tag.textContent = p?.name ?? ''
    })
    const present = new Set(shop.customers.map((c) => c.id))
    for (const c of [...customers.values()]) if (!present.has(c.id)) goodbye(c)
    for (const info of shop.customers) {
      const known = customers.get(info.id)
      const c = known ?? meet(info)
      follow(c, info)
      // Somebody who comes in late finds people already on their way.
      if (!known && info.state === 'arriving' && first) skipAhead(c.person, Math.max(0, 8 - info.left))
    }
    updateHud(shop)
    $('#invite').hidden = !shop.code
    $('#invite').textContent = shop.code ?? ''
    if (shop.phase === 'closed') endOfDay(wasClosed)
    else if (wasClosed) $('#hairbook').close()
    settle()
  } else if (message.t === 'posts') {
    posts = message.posts
  } else if (message.t === 'hair') {
    const c = customers.get(message.id)
    if (!c) return
    const { hair, head } = c.person
    const lengths = unpackHair(message.hair, hair.lengths)
    const fallen = lengths ? hair.cutTo(lengths) : []
    if (!fallen.length) return
    head.updateWorldMatrix(true, false)
    clippings.drop(fallen, head.matrixWorld, hair.color)
    if (c.chair !== null) stations[c.chair].load = 0.3
    remark(c)
  } else if (message.t === 'shave') {
    const c = customers.get(message.id)
    if (!c?.person.whiskers) return
    const left = unpackBeard(message.left, c.person.whiskers.left)
    if (left) lather(c, left)
    // Somebody who has just come in finds the old cuts already dry.
    const known = c.person.whiskers.nicks.length
    message.nicks.slice(known).forEach((n, i, all) => wound(c, n, i < all.length - 1))
    // Whatever you did while the connection was down has not arrived yet.
    if (c === mine() && (message.nicks.length < known || message.left !== packBeard(c.person.whiskers.left))) report(c)
  } else if (message.t === 'tool') {
    const s = stations[message.chair]
    s.tool.select(message.tool)
    Object.assign(s, { at: message.at, spin: message.spin, on: message.on })
  } else if (message.t === 'result') {
    posts = [...posts, message.post].slice(-60)
    const c = customers.get(message.id)
    if (c) react(c, message)
    if ($('#hairbook').open) showHairbook(shop, posts, studio)
  }
}

function endOfDay(already) {
  if (!already) {
    // Let the last person get out of the door before the page covers it.
    after(runnerTime > 0 ? 3 : 1, () => shop.phase === 'closed' && showHairbook(shop, posts, studio))
  }
  const here = shop.players.filter((p) => p?.here)
  const waitingFor = here.filter((p) => !p.ready)
  const button = $('#tomorrow')
  button.disabled = shop.players[shop.you].ready
  button.textContent = button.disabled && waitingFor.length ? `Waiting for ${waitingFor.map((p) => p.name).join(' and ')}` : 'Open tomorrow'
}

/** Picks what you are looking at from what your customer is doing. */
function settle() {
  const c = mine()
  if (c) {
    visiting = null
    setMode({ walking: 'coming', chair: 'cut', reveal: 'reveal', react: 'react' }[c.state])
  } else if (mode === 'talk') {
    if (visiting?.state === 'waiting' && customers.has(visiting.id)) return
    const taken = customers.has(visiting.id)
    visiting = null
    setMode('idle')
    if (taken) hint('Somebody else got to them first!')
  } else {
    setMode('idle')
  }
}

function setMode(next) {
  if (next === mode) return
  mode = next
  show('#talk', mode === 'talk')
  show('#cutting', mode === 'cut')
  if (mode === 'cut') document.querySelectorAll('.tool').forEach((b) => (b.hidden = shaving()))
  show('#photo', mode === 'cut')
  show('#result', mode === 'react')
  if (mode !== 'cut') {
    if (shop) stations[shop.you].tool.group.visible = false
    stopCutting()
  }
  document.body.style.cursor = ''
  $('#hint').classList.toggle('raised', mode === 'cut')
  hint(null)
}

const later = []
const after = (seconds, run) => later.push({ seconds, run })

// ---------------------------------------------------------------- your moves

function begin(next) {
  link = next
  startAudio()
  $('#alone').disabled = $('#together').disabled = true
  link.open((message) => {
    if (mode === 'title' && message.t === 'shop') {
      show('#start', false)
      show('#hud', true)
      if (link.online) history.replaceState(null, '', `?shop=${message.code}`)
    }
    hear(message)
  })
}

function together() {
  begin(
    new FriendsLink(new URLSearchParams(location.search).get('shop'), {
      onLost() {
        if (!shop) return
        dropped = true
        hint('The connection dropped. Trying again…')
      },
      onNo(why) {
        const text = { gone: 'That shop has closed for good.', full: 'All four chairs in that shop are taken.', busy: 'The server has no room for another shop.', idle: 'You were away for a long time, so you have left the shop.', offline: 'The server for shared shops cannot be reached.' }[why]
        if (!shop) {
          $('#alone').disabled = $('#together').disabled = false
          history.replaceState(null, '', location.pathname)
          $('#together').textContent = 'Work with friends'
        }
        link = shop ? link : null
        hint(text)
      },
    }),
  )
}

function visit(customer) {
  visiting = customer
  setMode('talk')
  say(customer.person, customer.hello, { seconds: 30 })
}

function backToWaiting() {
  if (visiting) hush(visiting.person)
  visiting = null
  setMode('idle')
}

/** The customer says what they want and holds up a photo of it. */
function consult(c) {
  orbit.tilt = 0.12
  $('#photo canvas').getContext('2d').drawImage(studio.wish(c.person.look, c.style.id), 0, 0)
  if (shaving()) orbit.tilt = -0.06
  selectTool(shaving() ? 'razor' : 'scissors')
  Object.assign(razor, { held: 0, speed: 0, slip: null, wait: 6 })
  after(0.3, () => {
    if (c.state !== 'chair') return
    say(c.person, pick(c.style.asks), { seconds: 9 })
    if (shaving()) {
      if (!posts.some((p) => p.style === 'shave')) hint('Hold on the foam and drag SLOWLY. Lift the razor before your hand starts to shake.')
    } else if (posts.length < 2) hint('Hold on the hair to cut it. Drag beside the head to turn the chair.')
  })
}

function finish() {
  const c = mine()
  if (mode !== 'cut' || !c) return
  orbit.tilt = 0.06
  if (c.person.whiskers) report(c)
  link.ask({ t: 'done', hair: packHair(c.person.hair.lengths) })
}

// --------------------------------------------------------------- the camera

const view = { position: new THREE.Vector3(), look: new THREE.Vector3(), speed: 3 }
const goalRotation = new THREE.Quaternion()
const m = new THREE.Matrix4()
const v = new THREE.Vector3()
const pointer = { x: 0, y: 0, inside: false }
const orbit = { tilt: 0.12, turning: 0 }
let runner = null
let runnerTime = 0

function lookFrom(px, py, pz, lx, ly, lz, speed = 3) {
  view.position.set(px, py, pz)
  view.look.set(lx, ly, lz)
  view.speed = speed
}

let placed = false
function aimCamera(dt) {
  const narrow = Math.min(1.35, Math.max(1, 1.15 / camera.aspect))
  const chair = CHAIRS[shop?.you ?? 0]
  if (mode === 'title') {
    const t = performance.now() / 1000
    // Far enough back for the whole sign to fit.
    const back = Math.max(8.8, 5.6 / (Math.tan((camera.fov * Math.PI) / 360) * camera.aspect))
    lookFrom(Math.sin(t * 0.2) * 1.6, 2.1, 4 + back, 0, 2.35, 4)
  } else if (mode === 'idle') {
    // A tall screen only has room for the waiting area.
    if (camera.aspect < 1) lookFrom(2.6, 2.3, -3.3, -3.2 - pointer.x * 0.5, 0.9, 0.6, 2.4)
    // The narrower the view is, the more it turns towards the seats.
    else lookFrom(1.1, 2.3, -3.75, -0.5 - 2.8 / camera.aspect - pointer.x * 2.4, 0.9 + pointer.y * 0.6, 2.4)
    if (runnerTime > 0) {
      runnerTime -= dt
      runner.headPosition(view.look)
      view.look.y -= 0.3
    }
  } else if (mode === 'talk') {
    visiting.person.headPosition(v)
    lookFrom(v.x + 1.45 * narrow, 1.4, v.z - 0.35, v.x, v.y - 0.12, v.z)
  } else if (mode === 'react') {
    lookFrom(chair.x, 1.75, -3.8, chair.x, 1.38, chair.z - 0.75, 7)
  } else {
    // The camera stays on the mirror side, and the chair does the turning.
    // With friends it stands further back, so that you can see them as well.
    // A shave needs a closer look, and his head is higher.
    const reach = (shaving() ? (mode === 'cut' ? 0.98 : 1.45) : mode !== 'cut' ? 1.75 : shop.code ? 1.55 : 1.3) * narrow
    const y = shaving() ? 1.63 : 1.42
    lookFrom(chair.x, y + Math.sin(orbit.tilt) * reach, chair.z - Math.cos(orbit.tilt) * reach, chair.x, y - 0.1, chair.z, 4.5)
  }
  m.lookAt(view.position, view.look, camera.up)
  goalRotation.setFromRotationMatrix(m)
  // The very first picture is already in place.
  const k = placed ? 1 - Math.exp(-dt * view.speed) : 1
  placed = true
  // A close shot has a softer background, as it does with a real lens.
  const close = mode === 'cut' || mode === 'talk' || mode === 'reveal'
  lens.focus += ((mode === 'title' ? view.position.z - 4 : mode === 'idle' ? 5.2 : camera.position.distanceTo(view.look)) - lens.focus) * k
  lens.blur += ((close ? 1 : mode === 'react' ? 0.75 : 0.5) - lens.blur) * k
  camera.position.lerp(view.position, k)
  camera.quaternion.slerp(goalRotation, k)
  salon.across.visible = camera.position.z < 14
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = camera.aspect < 1 ? 62 : 52
  camera.updateProjectionMatrix()
  lens.resize(innerWidth, innerHeight)
}
addEventListener('resize', resize)
resize()

// ------------------------------------------------------------- the cutting

const raycaster = new THREE.Raycaster()
const localRay = new THREE.Ray()
const inverse = new THREE.Matrix4()
const input = { cutting: false, dragging: false, x: 0, y: 0 }
let nextSnip = 0
let untilReport = 0

function selectTool(name) {
  stations[shop.you].tool.select(name)
  document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === name))
}

function aim(at = pointer) {
  const { hair, head } = mine().person
  raycaster.setFromCamera(at, camera)
  head.updateWorldMatrix(true, false)
  localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(head.matrixWorld).invert())
  localRay.direction.normalize()
  if (shaving()) return hitFace(localRay.origin.toArray(), localRay.direction.toArray())
  return hair.pick(localRay.origin, localRay.direction)
}

function stopCutting() {
  input.cutting = false
  if (!shop) return
  sound.buzz(shop.you, false)
  sound.scrape(shop.you, false)
}

// ------------------------------------------------------------- the shaving

const shaving = () => mine()?.style.id === 'shave'
const razor = { held: 0, speed: 0, slip: null, wait: 0, x: 0, y: 0, at: 0, shown: new THREE.Vector2() }
const FOAM = new THREE.Color('#fffaf0')
const BLOOD = new THREE.Color('#b00a18')
/** How long a slip lasts before we know how bad it was, in seconds. */
const SLIP = 0.09

/** Takes the foam and the beard off, down to what is in `left`. */
function lather(c, left) {
  const { head, whiskers, hair } = c.person
  const fallen = whiskers.shaveTo(left)
  if (!fallen.length) return
  head.updateWorldMatrix(true, false)
  clippings.drop(fallen, head.matrixWorld, Math.random() < 0.6 ? FOAM : hair.color)
}

function wound(c, nick, old = false) {
  const { person } = c
  const { whiskers } = person
  whiskers.nick(nick, old)
  if (old) return
  person.flinch()
  c.quiet = 2.5
  if (nick.deep) {
    c.dead = true
    c.spurting = 1.7
    person.mood = 'horror'
    say(person, pick(['GLUGGLUGGLUG!', 'Hhhhkkkkk!', 'Oh. Oh NO.']), { seconds: 2.6, style: 'shout', quiet: true })
    sound.scream(person, near(c) * 0.8)
    sound.spurt(near(c))
    return
  }
  person.mood = 'worried'
  sound.ow(person, near(c))
  say(person, pick(NICKED[Math.min(NICKED.length, whiskers.nicks.length) - 1]), { seconds: 2.6, quiet: true, style: c.chair === shop.you ? '' : 'small' })
}

const throatAt = new THREE.Vector3()
function spurt(c, dt) {
  if (!(c.spurting > 0)) return
  c.spurting -= dt
  // A heart beats, so it comes in bursts.
  if (Math.sin(c.spurting * 21) < 0) return
  const { head, whiskers } = c.person
  const cut = whiskers.nicks.find((n) => n.deep)
  if (!cut) return
  const at = fromNeck(cut.at)
  head.updateWorldMatrix(true, false)
  throatAt.set(...fromNeck([cut.at[0] / NECK, 0.35, cut.at[2] / NECK])).multiplyScalar(1.5)
  clippings.drop([at, at, at], head.matrixWorld, BLOOD, throatAt)
}

/** Sends the beard and every cut, in case an earlier message was lost. */
function report(c) {
  c.dirty = false
  link.ask({ t: 'shave', left: packBeard(c.person.whiskers.left), nicks: c.person.whiskers.nicks })
}

function useRazor(dt) {
  const c = mine()
  if (c.dead) return
  const { person } = c
  const { tool, spin } = stations[shop.you]
  // A slow computer must not make a slow hand look fast.
  const now = performance.now() / 1000
  const passed = Math.max(dt, Math.min(1, now - razor.at))
  razor.at = now
  razor.held = input.cutting ? razor.held + dt : Math.max(0, razor.held - dt * 3)

  // A hand that has been on the skin for a while starts to shake.
  const shake = 0.011 * Math.min(1, Math.max(0, razor.held - 1.2) / 3) ** 1.5
  const x = pointer.x * camera.aspect * 0.5 + Math.sin(now * 31) * shake
  const y = pointer.y * 0.5 + Math.sin(now * 37 + 1) * shake
  const moved = Math.hypot(x - razor.x, y - razor.y) / passed
  razor.x = x
  razor.y = y
  razor.speed = input.cutting ? razor.speed + (moved - razor.speed) * (1 - Math.exp(-passed / 0.045)) : 0

  const hit = pointer.inside ? aim(razor.shown.set((x * 2) / camera.aspect, y * 2)) : null
  document.body.style.cursor = hit || input.cutting ? 'none' : 'grab'
  tool.group.visible = !!hit && !input.dragging
  const place = hit && (hit.neck ? fromNeck(hit.at) : hit.at)
  if (hit) tool.place(v.fromArray(place).applyMatrix4(person.head.matrixWorld), camera, false)

  const under = hit && input.cutting ? underBlade(hit) : []
  if (under.length) {
    const { left } = person.whiskers
    if (under.some((i) => left[i])) {
      const next = left.slice()
      for (const i of under) next[i] = false
      lather(c, next)
      c.dirty = true
      hint(null)
    }
    const limit = hit.neck ? STEADY.throat : STEADY.face
    if (razor.speed > limit) razor.slip ??= { left: SLIP, peak: 0, hit }
    razor.wait -= dt
    if (razor.wait <= 0 && !isTalking(person) && (razor.speed > limit * 0.7 || razor.held > 3)) {
      razor.wait = 7
      person.mood = 'worried'
      say(person, pick(NERVOUS), { seconds: 2 })
    }
  }
  sound.scrape(shop.you, under.length > 0 && razor.speed > 0.02)

  const { slip } = razor
  if (slip) {
    slip.left -= dt
    slip.peak = Math.max(slip.peak, razor.speed)
    // The throat is what counts if the blade got that far.
    if (under.length && (hit.neck || !slip.hit.neck)) slip.hit = hit
    if (slip.left <= 0) {
      razor.slip = null
      const deep = slip.hit.neck && slip.peak > STEADY.chop
      const nick = { at: slip.hit.at.map((n) => Math.round(n * 1000) / 1000), neck: slip.hit.neck, deep }
      stopCutting()
      if (deep || person.whiskers.nicks.length < MAX_NICKS) {
        wound(c, nick)
        report(c)
      }
      // A cut throat ends the shave.
      if (deep) return
    }
  }

  untilReport -= dt
  if (untilReport > 0) return
  untilReport = 0.12
  if (link.online) link.ask({ t: 'tool', tool: 'razor', at: place?.map((n) => Math.round(n * 1000) / 1000) ?? null, spin: Math.round(spin * 100) / 100, on: input.cutting })
  if (c.dirty) report(c)
}

function useTool(dt) {
  const c = mine()
  const { hair, head } = c.person
  const { tool, spin } = stations[shop.you]
  nextSnip -= dt
  const hit = pointer.inside ? aim() : null
  document.body.style.cursor = hit || input.cutting ? 'none' : 'grab'
  tool.group.visible = !!hit && !input.dragging
  if (hit) tool.place(v.copy(hit.point).applyMatrix4(head.matrixWorld), camera, input.cutting)

  if (input.cutting) {
    let fallen = []
    if (tool.name === 'trimmer') {
      if (hit) fallen = hair.shave(localRay.origin, localRay.direction, hit, 0.055)
      sound.buzz(shop.you, true, fallen.length)
    } else if (nextSnip <= 0) {
      nextSnip = 0.15
      if (hit) fallen = hair.snip(localRay.origin, localRay.direction, hit, 0.036, 0.065)
      tool.snap()
      sound.snip()
    }
    if (fallen.length) {
      clippings.drop(fallen, head.matrixWorld, hair.color)
      c.dirty = true
      hint(null)
      remark(c)
    }
  }

  untilReport -= dt
  if (untilReport > 0) return
  untilReport = 0.12
  const at = hit ? hit.point.toArray().map((n) => Math.round(n * 1000) / 1000) : null
  if (link.online) link.ask({ t: 'tool', tool: tool.name, at, spin: Math.round(spin * 100) / 100, on: input.cutting })
  if (c.dirty) link.ask({ t: 'hair', hair: packHair(hair.lengths) })
  c.dirty = false
}

/** Shows what a friend is doing at their own chair. */
function watch(s, i, dt) {
  const c = [...customers.values()].find((x) => x.chair === i && x.state === 'chair')
  s.barber.pose = c ? 'work' : 'stand'
  s.tool.group.visible = !!c && !!s.at
  if (c && s.at) {
    c.person.head.updateWorldMatrix(true, false)
    s.tool.place(v.fromArray(s.at).applyMatrix4(c.person.head.matrixWorld), camera, s.on)
  }
  const cutting = !!c && s.on
  s.load = Math.max(0, (s.load ?? 0) - dt)
  sound.buzz(i, cutting && s.tool.name === 'trimmer', s.load, 0.3)
  sound.scrape(i, cutting && s.tool.name === 'razor', 0.3)
  s.snip -= dt
  if (cutting && s.tool.name === 'scissors' && s.snip <= 0) {
    s.snip = 0.3
    s.tool.snap()
    sound.snip(0.25)
  }
}

/** Customers slowly notice that something is very wrong. */
function remark(c) {
  const { person, target, remarks } = c
  if (c.quiet > 0 || remarks >= REMARKS.length || c.state !== 'chair') return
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
  c.remarks = level
  c.quiet = 2.2
  person.mood = level > 1 ? 'worried' : 'neutral'
  say(person, pick(REMARKS[level - 1][1]), { seconds: 3.2, quiet: c.chair !== shop.you, style: c.chair === shop.you ? '' : 'small' })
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
  for (const c of customers.values()) {
    if (c.state !== 'waiting' || shop.phase !== 'open') continue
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
// A second finger must not pull the blade away from the first one.
const otherFinger = (e) => (input.cutting || input.dragging) && e.pointerId !== input.finger
canvas.addEventListener('pointerdown', (e) => {
  if (otherFinger(e)) return
  input.finger = e.pointerId
  track(e)
  if (mode !== 'cut') return
  canvas.setPointerCapture(e.pointerId)
  if (e.button === 0 && aim()) {
    input.cutting = true
    razor.speed = 0
    razor.x = pointer.x * camera.aspect * 0.5
    razor.y = pointer.y * 0.5
    nextSnip = 0
  } else {
    input.dragging = true
  }
  input.x = e.clientX
  input.y = e.clientY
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
  if (otherFinger(e)) return
  track(e)
  if (input.dragging && mode === 'cut') {
    stations[shop.you].spin += (e.clientX - input.x) * 0.009
    tiltBy((e.clientY - input.y) * 0.006)
    input.x = e.clientX
    input.y = e.clientY
  }
  if (mode === 'idle') document.body.style.cursor = customerUnderPointer() ? 'pointer' : ''
})
const release = (e) => {
  if (otherFinger(e)) return
  stopCutting()
  input.dragging = false
  if (e.pointerType === 'touch') pointer.inside = false
}
canvas.addEventListener('pointerup', release)
canvas.addEventListener('pointercancel', release)
canvas.addEventListener('pointerleave', () => (pointer.inside = false))
canvas.addEventListener('contextmenu', (e) => e.preventDefault())
canvas.addEventListener('wheel', (e) => mode === 'cut' && (stations[shop.you].spin += e.deltaY * 0.003), { passive: true })

const tiltBy = (amount) => (orbit.tilt = Math.max(-0.25, Math.min(1.25, orbit.tilt + amount)))

const held = new Set()
const isHeld = (...codes) => codes.some((c) => held.has(c))
addEventListener('keydown', (e) => {
  if ($('#hairbook').open) return
  held.add(e.code)
  if (mode === 'cut' && !shaving() && e.code === 'Digit1') selectTool('scissors')
  if (mode === 'cut' && !shaving() && e.code === 'Digit2') selectTool('trimmer')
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
  b.addEventListener('click', (e) => e.detail === 0 && (stations[shop.you].spin += Number(b.dataset.spin) * 0.5))
})
$('#alone').addEventListener('click', () => begin(new SoloLink(load(), save)))
$('#together').addEventListener('click', together)
$('#call').addEventListener('click', () => visiting && link.ask({ t: 'call', id: visiting.id }))
$('#not-yet').addEventListener('click', backToWaiting)
$('#done').addEventListener('click', finish)
$('#open-hairbook').addEventListener('click', () => showHairbook(shop, posts, studio))
$('#close-hairbook').addEventListener('click', () => $('#hairbook').close())
$('#hairbook').addEventListener('click', (e) => e.target === $('#hairbook') && shop.phase !== 'closed' && $('#hairbook').close())
$('#hairbook').addEventListener('cancel', (e) => shop.phase === 'closed' && e.preventDefault())
$('#tomorrow').addEventListener('click', () => link.ask({ t: 'ready' }))
$('#invite').addEventListener('click', async () => {
  const address = `${location.origin}${location.pathname}?shop=${shop.code}`
  try {
    await navigator.clipboard.writeText(address)
    hint('The link is copied. Send it to your friends.')
  } catch {
    // Browsers only allow copying on secure pages.
    prompt('Send this link to your friends:', address)
  }
  after(4, () => hint(null))
})
let silent = false
$('#mute').addEventListener('click', () => {
  silent = !silent
  setMuted(silent)
  $('#mute').textContent = silent ? '🔇' : '🔊'
  $('#mute').setAttribute('aria-label', silent ? 'Turn the sound on' : 'Turn the sound off')
})
if (new URLSearchParams(location.search).has('shop')) $('#together').textContent = 'Join your friends’ shop'

// ---------------------------------------------------------------- the loop

let untilChatter = 5

function step(dt) {
  // Reading Hairbook stops everything when you are alone.
  if (shop && !link.online && $('#hairbook').open && shop.phase !== 'closed') return
  for (const t of later.splice(0)) {
    t.seconds -= dt
    if (t.seconds <= 0) t.run()
    else later.push(t)
  }

  if (shop) {
    link.tick(dt)
    if (shop.phase !== 'closed') shop.clock = Math.min(DAY, shop.clock + dt)
    $('#clock').textContent = shop.phase === 'closing' ? 'Last cut!' : timeOf(shop.clock, DAY)
    $('#clock').classList.toggle('late', shop.phase === 'closing')
    untilChatter -= dt
    if (untilChatter <= 0) {
      untilChatter = 4 + Math.random() * 4
      chatter()
    }
  }

  if (mode === 'cut') {
    const turn = orbit.turning + isHeld('KeyA', 'ArrowLeft') - isHeld('KeyD', 'ArrowRight')
    stations[shop.you].spin += turn * dt * 2.6
    tiltBy((isHeld('KeyW', 'ArrowUp') - isHeld('KeyS', 'ArrowDown')) * dt * 1.4)
  }
  for (const s of stations) {
    s.shown += (s.spin - s.shown) * (1 - Math.exp(-dt * 12))
    s.mesh.rotation.y = FACING_MIRROR + s.shown
    s.tool.update(dt)
    if (s.barber.root.visible) s.barber.update(dt)
  }
  for (const c of customers.values()) {
    c.quiet -= dt
    if (c.state === 'chair' || c.state === 'reveal') {
      c.person.turn = null
      c.person.root.rotation.y = FACING_MIRROR + stations[c.chair].shown
    }
    c.person.update(dt)
    spurt(c, dt)
    if (c.ghost) rise(c, dt)
  }
  for (const w of walkers) w.person.update(dt)
  for (const person of leaving) person.update(dt)

  const evening = shop ? Math.max(0, shop.clock / DAY - 0.6) / 0.4 : 0
  const byTheDoor = [...[...customers.values()].map((c) => c.person), ...leaving].some((p) => salon.atDoor(p.root.position))
  salon.update(dt, byTheDoor, mode !== 'title', evening)
  clippings.update(dt)
  aimCamera(dt)
  camera.updateMatrixWorld()
  if (mode === 'cut') shaving() ? useRazor(dt) : useTool(dt)
  if (shop) stations.forEach((s, i) => i !== shop.you && watch(s, i, dt))
  updateBubbles(dt, camera, mode === 'cut' || mode === 'reveal' || mode === 'react' ? (mine()?.ghost ?? mine()?.person) : null)
  updateTags()
}

function updateTags() {
  for (const { barber, tag } of stations) {
    tag.hidden = !barber.root.visible
    if (tag.hidden) continue
    barber.headPosition(v)
    v.y += 0.38
    v.project(camera)
    tag.style.visibility = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? '' : 'hidden'
    tag.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(0.5 - v.y * 0.5) * innerHeight}px) translate(-50%, -100%)`
  }
}

function chatter() {
  if (mode !== 'idle') return
  const near = walkers.filter((w) => Math.abs(w.person.root.position.x) < 4 && !isTalking(w.person))
  const waiting = [...customers.values()].filter((c) => c.state === 'waiting' && !isTalking(c.person))
  if (waiting.length && Math.random() < 0.4) say(pick(waiting).person, pick(WAITING), { style: 'small' })
  else if (near.length) {
    const w = pick(near)
    say(w.person, w.person.ghost ? pick(['Wooooo… ask for the scissors…', 'I only came in for a shave.', 'I can see through my own legs.', 'Boo. I suppose.']) : w.victim ? pick(['Don’t go in there.', 'It will grow back. It will grow back.', 'I used to have hair.']) : gossip(shop.rep), { style: 'small', quiet: true })
  }
}

lookFrom(0, 2.1, 12.8, 0, 2.35, 4)
camera.position.copy(view.position)
camera.lookAt(view.look)

/** Makes the picture simpler when this device cannot draw it fast enough. */
const pace = { frames: 0, seconds: 0, settled: -4 }
function keepUp(passed) {
  // Long gaps come from loading or from a hidden tab, and say nothing.
  // A steady 30 frames a second is fine: phones do that to save power.
  if (lens.quality === 0 || passed > 0.2) return
  pace.settled += passed
  if (pace.settled < 0) return
  pace.frames++
  pace.seconds += passed
  if (pace.seconds < 3) return
  if (pace.seconds / pace.frames > 1 / 27) {
    lens.setQuality(lens.quality - 1)
    resize()
    pace.settled = -3
  }
  pace.frames = pace.seconds = 0
}

const clock = new THREE.Timer()
let shadowsAge = 0
renderer.setAnimationLoop((time) => {
  clock.update(time)
  const passed = clock.getDelta()
  step(Math.min(0.05, passed))
  studio.work()
  keepUp(passed)
  // Shadows only move as often as the puppets do.
  shadowsAge += passed
  if (shadowsAge > 0.05) {
    shadowsAge = 0
    renderer.shadowMap.needsUpdate = true
  }
  lens.render(scene, camera)
})

// Lets tests in the browser skip ahead. It is left out of the built game.
if (import.meta.env.DEV) {
  window.salonTest = { customers, walkers, leaving, stations, orbit, razor, camera, renderer, lens, scene, step, link: () => link, shop: () => shop, posts: () => posts, mode: () => mode, mine }
}
