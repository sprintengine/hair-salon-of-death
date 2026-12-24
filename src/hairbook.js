import { DAY } from './room.js'
import { starsFor, sum, titleFor } from './reputation.js'
import { STYLES } from './styles.js'
import { $, money, signed, timeOf } from './ui.js'

// Hairbook is where the whole town talks about your work.

const el = (tag, className, text) => {
  const e = document.createElement(tag)
  if (className) e.className = className
  if (text !== undefined) e.textContent = text
  return e
}

export const starRow = (score) => {
  const n = starsFor(score)
  const row = el('span', 'stars', '★'.repeat(n))
  row.append(el('i', '', '★'.repeat(5 - n)))
  row.setAttribute('role', 'img')
  row.setAttribute('aria-label', `${n} out of 5 stars`)
  return row
}

/** Fame counts everybody, whether they came for the hair or for the crash. */
export const followers = (posts) => 12 + sum(posts, (p) => p.likes)

export function showHairbook(shop, posts, studio) {
  const page = $('#hairbook')
  // A new post must not move the one that somebody is reading.
  const belowTop = page.open && page.scrollTop > 0 ? page.scrollHeight - page.scrollTop : null
  const closed = shop.phase === 'closed'
  page.classList.toggle('evening', closed)
  $('#close-hairbook').hidden = closed
  $('#tomorrow').hidden = !closed
  $('#hb-followers').textContent = `${followers(posts).toLocaleString('en-US')} followers`
  $('#hb-title').textContent = titleFor(shop.rep)
  $('#hb-summary').hidden = !closed
  if (closed) summary(shop, posts)
  chart(shop.days)

  const feed = $('#feed')
  feed.replaceChildren(...[...posts].reverse().map((p) => card(p, studio)))
  if (!posts.length) feed.append(el('p', 'empty', 'Nobody has posted about you yet. Give them a reason.'))
  if (!page.open) page.showModal()
  page.scrollTop = belowTop === null ? 0 : page.scrollHeight - belowTop
}

function summary(shop, posts) {
  const today = shop.days.at(-1)
  const cuts = posts.filter((p) => p.day === shop.day)
  const box = $('#hb-summary')
  box.replaceChildren(el('h2', '', `Day ${shop.day} is over`))
  const facts = el('div', 'facts')
  const fact = (value, text, tone = '') => {
    const f = el('div', tone)
    f.append(el('b', '', value), el('span', '', text))
    facts.append(f)
  }
  fact(money(today.earned), 'earned')
  fact(signed(today.change), 'reputation', today.change < 0 ? 'down' : 'up')
  fact(String(today.cuts), today.cuts === 1 ? 'haircut' : 'haircuts')
  const victims = cuts.filter((p) => p.score < 0.3).length
  fact(String(victims), victims === 1 ? 'victim' : 'victims')
  box.append(facts)
  if (shop.code) {
    const team = el('p', 'team')
    for (const p of shop.players) {
      if (!p) continue
      const theirs = cuts.filter((c) => c.by === p.name)
      const stars = theirs.length ? (sum(theirs, (c) => starsFor(c.score)) / theirs.length).toFixed(1) : '–'
      team.append(el('span', '', `${p.name} ${theirs.length} ✂️ ${stars} ★`))
    }
    box.append(team)
  }
}

/** One bar for each day. The height is the money and the colour is the change in reputation. */
function chart(days) {
  const box = $('#hb-days')
  const most = Math.max(1, ...days.map((d) => d.earned))
  box.replaceChildren(
    ...days.slice(-10).map((d) => {
      const bar = el('div', d.change < 0 ? 'down' : 'up')
      bar.title = `Day ${d.day}: ${money(d.earned)}, reputation ${signed(d.change)}`
      const fill = el('i')
      fill.style.height = `${6 + (d.earned / most) * 58}px`
      bar.append(el('b', '', money(d.earned)), fill, el('span', '', String(d.day)))
      return bar
    }),
  )
  box.hidden = !days.length
}

function card(post, studio) {
  const card = el('article', 'post')
  const head = el('header')
  const face = el('img', 'face')
  face.alt = ''
  const who = el('div')
  const when = post.day ? `Day ${post.day}, ${timeOf(post.clock, DAY)}` : 'Before Hairbook'
  who.append(el('b', '', post.name), el('span', '', post.by ? `${when} · cut by ${post.by}` : when))
  head.append(face, who)

  const pair = el('div', 'pair')
  const photos = ['Before', 'After'].map((alt) => {
    const img = el('img')
    img.alt = alt
    pair.append(img)
    return img
  })
  const put = ([before, after]) => {
    photos[0].src = before
    photos[1].src = after
    face.src = after
  }
  if (post.photos) put(post.photos)
  else studio.develop(post, put)

  const verdict = el('p', 'verdict')
  const wanted = STYLES.find((s) => s.id === post.style)?.name
  verdict.append(starRow(post.score), el('b', '', post.cut))
  if (wanted && wanted !== post.cut) verdict.append(el('span', '', `asked for a ${wanted}`))

  const faces = post.dead ? '👻😭🕯️' : post.score >= 0.5 ? '❤️😍👏' : post.score >= 0.3 ? '😬👍' : '😂😱💀'
  card.append(head, el('p', 'caption', post.caption), pair, verdict, el('p', 'likes', `${faces} ${post.likes}`))
  for (const c of post.comments) {
    const line = el('p', c.who === 'Hair Salon of Death' ? 'comment shop' : 'comment')
    line.append(el('b', '', c.who), ` ${c.text}`)
    card.append(line)
  }
  return card
}
