import * as THREE from 'three'
import { starsFor, titleFor } from './reputation.js'
import { sound } from './audio.js'

export const $ = (selector) => document.querySelector(selector)
export const show = (selector, visible) => ($(selector).hidden = !visible)

export function hint(text) {
  $('#hint').textContent = text ?? ''
  show('#hint', !!text)
}

export function updateHud({ rep, money, cuts }) {
  $('#rep-title').textContent = titleFor(rep)
  $('#rep-bar').style.width = `${Math.max(3, rep)}%`
  $('#rep-bar').style.background = `hsl(${rep * 1.45} 68% 45%)`
  $('#money').textContent = `$${money.toLocaleString('en-US')}`
  $('#open-wall').textContent = `Victims ${cuts.length}`
}

const stars = (n) => `<span class="stars" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`

export function showResult({ cut, score, change, paid }) {
  const el = $('#result')
  el.innerHTML = `<b></b>${stars(starsFor(score))}
    <p>${paid ? `<span class="up">+$${paid}</span>` : '<span class="down">Ran off without paying</span>'}</p>
    <p class="${change >= 0 ? 'up' : 'down'}">Reputation ${change >= 0 ? '+' : '−'}${Math.abs(change)}</p>`
  el.querySelector('b').textContent = cut
  el.hidden = false
}

export function showWall(cuts) {
  const cards = $('#cards')
  cards.replaceChildren()
  if (!cuts.length) {
    const p = document.createElement('p')
    p.className = 'empty'
    p.textContent = 'Nobody yet. They are all still so happy.'
    cards.append(p)
  }
  for (const c of [...cuts].reverse()) {
    const card = document.createElement('article')
    card.className = 'card'
    card.innerHTML = `<div><img alt="Before"><img alt="After"></div><b></b>${stars(starsFor(c.score))}<p></p>`
    const [before, after] = card.querySelectorAll('img')
    before.src = c.before
    after.src = c.after
    card.querySelector('b').textContent = `${c.name}, ${c.cut}`
    card.querySelector('p').textContent = `“${c.quote}”`
    cards.append(card)
  }
  $('#wall').showModal()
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
