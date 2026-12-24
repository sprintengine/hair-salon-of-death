import test from 'node:test'
import assert from 'node:assert/strict'
import { SEG, scalpRoots, strandPath } from '../src/hairPaths.js'
import { STYLES, targetsFor, scoreCut, nameCut } from '../src/styles.js'
import { arrivalGap, payment, priceFor, repChange, titleFor } from '../src/reputation.js'

const style = (id) => STYLES.find((s) => s.id === id)

function head(length, kind = 'straight') {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const roots = scalpRoots(400)
  const strands = roots.map((root) => ({
    root,
    length,
    points: strandPath(root, kind, Math.ceil(length / SEG), random),
  }))
  return { roots, strands, initial: strands.map((s) => s.length) }
}

test('every style is a real change that scores 1 when done exactly', () => {
  const lengths = { long: 0.55, medium: 0.35, short: 0.12, afro: 0.18 }
  for (const s of STYLES) {
    for (const kind of s.kinds) {
      const h = head(lengths[kind], kind === 'afro' ? 'afro' : 'straight')
      const target = targetsFor(s, h.strands)
      assert.equal(scoreCut(h.initial, target, target), 1, `${s.id} on ${kind}`)
      assert.equal(scoreCut(h.initial, target, h.initial), 0, `${s.id} on ${kind}, untouched`)
    }
  }
})

test('shaving somebody who wanted a trim is a Full Egg worth nothing', () => {
  const h = head(0.55)
  const target = targetsFor(style('trim'), h.strands)
  const bald = h.initial.map(() => 0)
  const score = scoreCut(h.initial, target, bald)
  assert.equal(score, 0)
  assert.equal(nameCut(style('trim'), score, h.roots, h.initial, bald), 'The Full Egg')
  assert.equal(payment(score, 50), 0)
})

test('bald never counts as a short haircut', () => {
  for (const id of ['pixie', 'bob', 'mullet']) {
    const h = head(0.35)
    const target = targetsFor(style(id), h.strands)
    const bald = h.initial.map(() => 0)
    assert.equal(scoreCut(h.initial, target, bald), 0, id)
  }
})

test('shaving one side of somebody who wanted a trim is a Half Egg', () => {
  const h = head(0.55)
  const now = h.initial.map((l, i) => (h.roots[i][0] > 0 ? 0 : l))
  assert.equal(nameCut(style('trim'), 0, h.roots, h.initial, now), 'The Half Egg')
})

test('a better reputation brings faster customers and higher prices', () => {
  assert.ok(arrivalGap(100) < arrivalGap(10))
  assert.ok(priceFor(100) > priceFor(10))
  assert.ok(Number.isFinite(arrivalGap(0)))
  assert.ok(repChange(1) > 0 && repChange(0) < 0)
  assert.ok(titleFor(0) && titleFor(100))
})

test('nobody is shocked to get the shape that they asked for', () => {
  const h = head(0.35)
  const half = style('half')
  const target = targetsFor(half, h.strands)
  const leftShaved = h.initial.map((l, i) => (h.roots[i][0] > 0 ? 0 : l))
  const name = nameCut(half, scoreCut(h.initial, target, leftShaved), h.roots, h.initial, leftShaved)
  assert.match(name, /Half Shave/)
  const rightShaved = h.initial.map((l, i) => (h.roots[i][0] < 0 ? 0 : l))
  assert.equal(nameCut(half, 0, h.roots, h.initial, rightShaved), 'The Wrong Half')
})
