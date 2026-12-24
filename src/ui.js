import * as THREE from 'three'
import { titleFor } from './reputation.js'
import { sound } from './audio.js'

export const $ = (selector) => document.querySelector(selector)
export const show = (selector, visible) => ($(selector).hidden = !visible)

export function hint(text) {
  $('#hint').textContent = text ?? ''
  show('#hint', !!text)
}

export const money = (n) => `$${n.toLocaleString('en-US')}`
export const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`

/** The time on the wall, in steps of ten minutes. */
export function timeOf(clock, day) {
  const minutes = 9 * 60 + Math.floor(((clock / day) * 8 * 60) / 10) * 10
  const h = Math.floor(minutes / 60)
  return `${((h + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export function updateHud({ rep, money: total }) {
  $('#rep-title').textContent = titleFor(rep)
  $('#rep-bar').style.width = `${Math.max(3, rep)}%`
  $('#rep-bar').style.background = `hsl(${rep * 1.45} 68% 45%)`
  $('#money').textContent = money(total)
}

export function showResult(cut, stars, change, paid, dead) {
  const el = $('#result')
  const line = (text, tone) => {
    const p = document.createElement('p')
    p.className = tone
    p.textContent = text
    return p
  }
  const name = document.createElement('b')
  name.textContent = cut
  el.replaceChildren(
    name,
    stars,
    paid ? line(`+${money(paid)}`, 'up') : line(dead ? 'Died without paying' : 'Ran off without paying', 'down'),
    line(`Reputation ${signed(change)}`, change >= 0 ? 'up' : 'down'),
  )
  el.hidden = false
}

const bubbles = new Map()
const v = new THREE.Vector3()

/** Puts a speech bubble by somebody's head. */
export function say(person, text, { seconds = 3.5, style = '', quiet = false } = {}) {
  hush(person)
  const el = document.createElement('div')
  el.className = `bubble ${style}`
  el.textContent = text
  $('#bubbles').append(el)
  bubbles.set(person, { el, left: seconds })
  if (!quiet) sound.talk(text, person.voice)
}

export function hush(person) {
  bubbles.get(person)?.el.remove()
  bubbles.delete(person)
}

export const isTalking = (person) => bubbles.has(person)

export function updateBubbles(dt, camera, closeUp) {
  for (const [person, b] of bubbles) {
    b.left -= dt
    if (b.left <= 0) {
      hush(person)
      continue
    }
    person.headPosition(v)
    // A tall screen has no space beside the head, so the bubble goes above it.
    const near = person === closeUp
    const beside = near && innerWidth >= innerHeight
    b.el.classList.toggle('side', beside)
    if (!beside) v.y += 0.34
    v.project(camera)
    const visible = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.3
    b.el.style.visibility = visible ? '' : 'hidden'
    const w = b.el.offsetWidth
    const h = b.el.offsetHeight
    let x = (v.x * 0.5 + 0.5) * innerWidth - w / 2
    let y = (0.5 - v.y * 0.5) * innerHeight - h - 12
    if (beside) {
      x -= w / 2 + Math.min(innerWidth * 0.24, innerHeight * 0.3)
      y += h / 2
    }
    x = Math.max(10, Math.min(innerWidth - w - 10, x))
    y = Math.max(near && !beside ? 176 : 84, Math.min(innerHeight - h - 130, y))
    b.el.style.transform = `translate(${x}px, ${y}px)`
  }
}
