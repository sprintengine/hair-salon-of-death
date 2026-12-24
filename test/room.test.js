import test from 'node:test'
import assert from 'node:assert/strict'
import { PATCHES, packBeard } from '../src/beard.js'
import { makeLook, packHair, unpackHair } from '../src/look.js'
import { DAY, OVERTIME, Room } from '../src/room.js'

function shop(people = 1) {
  let n = 0
  const room = new Room({ code: 'TESTER', makeToken: () => `token-${++n}` })
  const barbers = Array.from({ length: people }, () => enter(room))
  return { room, barbers }
}

function enter(room, token) {
  const b = { heard: [], last: (t) => b.heard.findLast((m) => m.t === t) }
  b.send = (text) => b.heard.push(JSON.parse(text))
  b.token = room.join(b.send, token)
  b.ask = (message) => room.hear(b.token, message)
  return b
}

const run = (room, seconds) => {
  for (let t = 0; t < seconds; t += 0.1) room.tick(0.1)
}
const until = (room, done) => {
  for (let i = 0; i < 9000 && !done(); i++) room.tick(0.1)
  assert.ok(done(), 'it never happened')
}
const waiting = (room) => room.customers.filter((c) => c.state === 'waiting')
const bald = (c) => packHair(c.lengths.map(() => 0))

test('the same seed makes the same person, and hair survives being sent', () => {
  const a = makeLook(1234)
  assert.deepEqual(a, makeLook(1234))
  const lengths = a.strands.map((s) => s.length)
  assert.deepEqual(unpackHair(packHair(lengths), lengths), lengths)
  assert.ok(unpackHair(packHair(lengths.map(() => 0)), lengths).every((l) => l === 0))
  assert.equal(unpackHair('!!', lengths), null)
  assert.equal(unpackHair(btoa('short'), lengths), null)
})

test('only the first barber to call a customer gets them', () => {
  const { room, barbers: [a, b] } = shop(2)
  until(room, () => waiting(room).length === 1)
  const { id } = waiting(room)[0]
  b.ask({ t: 'call', id })
  a.ask({ t: 'call', id })
  assert.equal(room.customers.find((c) => c.id === id).chair, 1)
})

test('everybody sees the hair and the result of somebody else’s customer', () => {
  const { room, barbers: [a, b] } = shop(2)
  until(room, () => waiting(room).length === 1)
  const c = waiting(room)[0]
  a.ask({ t: 'call', id: c.id })
  until(room, () => c.state === 'chair')
  a.ask({ t: 'hair', hair: bald(c) })
  assert.equal(b.last('hair').id, c.id)
  // Nobody else can touch a customer in your chair, and hair cannot grow back.
  b.ask({ t: 'done' })
  assert.equal(c.state, 'chair')
  a.ask({ t: 'done', hair: packHair(c.look.strands.map((s) => s.length)) })
  until(room, () => b.last('result'))
  assert.ok(room.posts[0].by === 'Sweeney')
  assert.deepEqual(b.last('result').post, a.last('result').post)
  assert.ok(c.lengths.every((l) => l === 0))
})

test('a day ends at five, waits for everybody, and starts again', () => {
  const { room, barbers: [a, b] } = shop(2)
  run(room, DAY - 1)
  assert.ok(waiting(room).length > 0)
  a.ask({ t: 'call', id: waiting(room)[0].id })
  run(room, 3)
  assert.equal(room.phase, 'closing')
  assert.equal(room.customers.length, 1, 'only the one who was called stays')
  // Somebody who never presses the button cannot keep the shop open for ever.
  run(room, OVERTIME + 10)
  assert.equal(room.phase, 'closed')
  assert.equal(room.days.length, 1)
  assert.equal(room.days[0].cuts, 1)
  assert.equal(room.days[0].change, room.rep - room.today.startRep)
  a.ask({ t: 'ready' })
  run(room, 1)
  assert.equal(room.day, 1)
  b.ask({ t: 'ready' })
  run(room, 1)
  assert.equal(room.day, 2)
  assert.equal(room.phase, 'open')
})

test('a barber can lose the connection and come back to the same chair', () => {
  const { room, barbers: [a, b] } = shop(2)
  until(room, () => waiting(room).length === 1)
  const c = waiting(room)[0]
  b.ask({ t: 'call', id: c.id })
  until(room, () => c.state === 'chair')
  room.lost(b.token, b.send)
  run(room, 5)
  const back = enter(room, b.token)
  assert.equal(back.last('shop').you, 1)
  assert.equal(back.last('hair').id, c.id)
  // Somebody who stays away gives up the chair, and the customer finds out.
  room.lost(back.token, back.send)
  run(room, 25)
  assert.equal(room.players[1], null)
  assert.equal(room.posts.length, 1)
  assert.equal(a.last('shop').players[1], null)
})

test('a fifth person does not fit, and nonsense is ignored', () => {
  const { room, barbers: [a] } = shop(4)
  assert.equal(room.join(() => {}), null)
  for (const ask of [null, 7, {}, { t: 'call' }, { t: 'hair', hair: 9 }, { t: 'done' }, { t: 'tool', at: 'x' }]) a.ask(ask)
  run(room, 1)
})

test('friends who all left can come back later without their old tokens', () => {
  const { room, barbers } = shop(4)
  for (const b of barbers) room.lost(b.token, b.send)
  assert.equal(room.join(() => {}), null, 'their chairs are kept for a moment')
  run(room, 20)
  assert.ok(enter(room).token)
})

test('closing the game after a day has ended starts the next day', () => {
  let saved = null
  const room = new Room({ onSave: (data) => (saved = JSON.parse(JSON.stringify(data))) })
  enter(room)
  until(room, () => room.phase === 'closed')
  const again = new Room({ saved })
  assert.equal(again.day, 2)
  assert.deepEqual(again.days.map((d) => d.day), [1])
})

/** Gets the first barber a man with a beard, who is in the chair. */
function shaving(people) {
  const all = shop(people)
  all.room.untilShave = 0
  until(all.room, () => waiting(all.room).length === 1)
  const c = waiting(all.room)[0]
  all.barbers[0].ask({ t: 'call', id: c.id })
  until(all.room, () => c.state === 'chair')
  return { ...all, c }
}

test('a shave comes along every few customers, and it is always a man', () => {
  const { room } = shop()
  const seen = []
  for (let i = 0; i < 40; i++) {
    room.customers = []
    room.arrive()
    const [c] = room.customers
    seen.push(!!c.beard)
    assert.equal(!!c.beard, c.style.id === 'shave')
    if (c.beard) assert.equal(c.look.woman, false)
  }
  assert.equal(seen[0], false, 'the first customer wants a haircut')
  assert.equal(seen[1], true)
  assert.ok(!seen.join().includes('false,false,false,false'))
})

test('friends see the shave, and so does somebody who comes in late', () => {
  const { room, barbers: [a, b], c } = shaving(2)
  const smooth = packBeard(PATCHES.map(() => false))
  b.ask({ t: 'shave', left: smooth })
  assert.ok(c.beard.every(Boolean), 'nobody else can touch him')
  a.ask({ t: 'shave', left: smooth, nicks: [{ at: [0.1, -0.1, 0.12], neck: false, deep: true }] })
  // The same cut arrives again after a lost connection, and still counts once.
  a.ask({ t: 'shave', left: smooth, nicks: [{ at: [0.1, -0.1, 0.12], neck: false, deep: true }] })
  assert.equal(c.state, 'chair', 'a cheek does not kill anybody')
  assert.equal(b.last('shave').left, smooth)
  assert.equal(enter(room).last('shave').nicks.length, 1)
  a.ask({ t: 'done' })
  until(room, () => b.last('result'))
  const { post, paid } = b.last('result')
  assert.equal(post.cut, 'Close Shave')
  assert.equal(post.dead, false)
  assert.ok(paid > 0)
})

test('a cut throat ends the shave at once, and he still posts about it', () => {
  const { room, barbers: [a], c } = shaving(1)
  const before = room.rep
  a.ask({ t: 'shave', left: 'nonsense', nicks: [{ at: [0, -0.26, 0.07], neck: true, deep: true }] })
  assert.equal(c.state, 'reveal')
  a.ask({ t: 'done' })
  until(room, () => a.last('result'))
  const { post, paid } = a.last('result')
  assert.equal(post.cut, 'The Final Shave')
  assert.equal(post.dead, true)
  assert.equal(paid, 0)
  assert.equal(room.rep, before - 20)
  until(room, () => !room.customers.includes(c))
})
