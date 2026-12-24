import test from 'node:test'
import assert from 'node:assert/strict'
import { COLLAR, NECK, PATCHES, fullBeard, hitFace, nameShave, packBeard, readNick, scoreShave, trickle, underBlade, unpackBeard } from '../src/beard.js'

const shaved = PATCHES.map(() => false)
const cheek = { at: [0.1, -0.1, 0.12], neck: false, deep: false }
const throat = { at: [0, -0.26, NECK], neck: true, deep: true }

test('a beard covers the face and the throat, and survives being sent', () => {
  assert.ok(PATCHES.filter((p) => !p.neck).length > 100)
  assert.ok(PATCHES.filter((p) => p.neck).length > 40)
  const some = PATCHES.map((_, i) => i % 3 === 0)
  assert.deepEqual(unpackBeard(packBeard(some), fullBeard()), some)
  assert.deepEqual(unpackBeard(packBeard(fullBeard()), some), some, 'a beard cannot grow back')
  for (const bad of [null, 5, '!!', btoa('x')]) assert.equal(unpackBeard(bad, some), null)
})

test('a smooth shave is worth a lot, and every cut costs something', () => {
  assert.equal(scoreShave(shaved, []), 1)
  assert.equal(nameShave(1, shaved, []), 'Close Shave')
  assert.ok(scoreShave(shaved, [cheek]) < 1 && scoreShave(shaved, [cheek]) >= 0.75)
  assert.ok(scoreShave(shaved, Array(5).fill(cheek)) < 0.5)
  assert.equal(scoreShave(fullBeard(), []), 0)
  assert.equal(nameShave(0, fullBeard(), []), 'The Absolutely Nothing')
  const half = PATCHES.map((p) => p.at[0] < 0)
  assert.equal(nameShave(scoreShave(half, []), half, []), 'The Half Beard')
})

test('only a throat can be cut all the way, and that is worth nothing', () => {
  assert.equal(scoreShave(shaved, [throat]), 0)
  assert.equal(nameShave(0, shaved, [throat]), 'The Final Shave')
  assert.equal(readNick({ ...cheek, deep: true }).deep, false)
  assert.equal(readNick(throat).deep, true)
  for (const bad of [null, {}, { at: 'x' }, { at: [0, 9, 0] }, { at: [0, NaN, 0] }]) assert.equal(readNick(bad), null)
})

test('the razor can reach every part of the beard from somewhere', () => {
  const left = new Set(PATCHES.keys())
  for (let turn = -2; turn <= 2; turn += 0.1) {
    for (const height of [-0.25, 0.1]) {
      const from = [Math.sin(turn) * 0.95, height - 0.1, Math.cos(turn) * 0.95]
      for (let x = -0.2; x <= 0.2; x += 0.012) {
        for (let y = -0.36; y <= 0.05; y += 0.012) {
          const to = [Math.cos(turn) * x, y, -Math.sin(turn) * x]
          const d = to.map((n, i) => n - from[i])
          const l = Math.hypot(...d)
          const hit = hitFace(from, d.map((n) => n / l))
          if (hit) underBlade(hit).forEach((i) => left.delete(i))
        }
      }
    }
  }
  assert.equal(left.size, 0)
})

test('blood from the face runs down the neck and onto the cape', () => {
  for (const at of [[0, -0.15, 0.13], [0.12, -0.08, 0.11], [-0.16, -0.05, 0.03]]) {
    const beads = trickle({ at, neck: false })
    assert.deepEqual([...new Set(beads.map((b) => b.on))], ['head', 'neck', 'cape'])
    assert.ok(beads.every((b) => b.at.every(Number.isFinite)))
    assert.ok(beads.at(-1).at[1] < COLLAR)
  }
})
