import { GREETINGS, greeting, reactionLine, writePost } from './lines.js'
import { SEATS, WALK_IN, WALK_OVER, secondsFor, waysIn } from './layout.js'
import { makeLook, packHair, unpackHair } from './look.js'
import { newSeed, pick } from './random.js'
import { START_REPUTATION, arrivalGap, clampRep, payment, reactionTo, repChange } from './reputation.js'
import { STYLES, nameCut, scoreCut, targetsFor } from './styles.js'

export const PLAYERS = 4
/** How many real seconds a day from 9 to 5 takes. */
export const DAY = 300
/** How long you have to finish the head in front of you after closing time. */
export const OVERTIME = 45
const REVEAL = 1.5
const REACT = 3.3
const GRACE = 15
const KEEP_POSTS = 60
const KEEP_DAYS = 14
const BARBERS = ['Sweeney', 'Delilah', 'Baldwin', 'Snips']

/**
 * One shop: its customers, its day, its reputation and up to four barbers. It
 * has no browser code and no server code. When you play alone it runs in your
 * browser, and when you play with friends it runs on the server.
 */
export class Room {
  constructor({ code = null, saved = null, onSave = null, makeToken = () => 'solo' } = {}) {
    this.code = code
    this.onSave = onSave
    this.makeToken = makeToken
    this.players = Array(PLAYERS).fill(null)
    this.day = saved?.day ?? 1
    this.rep = saved?.rep ?? START_REPUTATION
    this.money = saved?.money ?? 0
    this.posts = saved?.posts ?? []
    this.days = saved?.days ?? []
    this.nextId = 1
    this.emptyFor = 0
    this.openUp()
    // The very first customer should not keep a new player waiting.
    this.untilCustomer = 0.5
  }

  openUp() {
    this.phase = 'open'
    this.clock = 0
    this.customers = []
    this.untilCustomer = 2
    this.today = { earned: 0, cuts: 0, startRep: this.rep }
    for (const p of this.players) if (p) p.ready = false
  }

  // ------------------------------------------------------------- the barbers

  /** Returns the token that brings this person back, or null when it is full. */
  join(send, token) {
    let i = token ? this.players.findIndex((p) => p?.token === token) : -1
    if (i < 0) {
      i = this.players.findIndex((p) => !p)
      if (i < 0) {
        // Somebody who has been away for a while gives up their chair.
        i = this.players.findIndex((p) => !p.send && p.away > GRACE)
        if (i < 0) return null
        this.leave(i)
      }
      this.players[i] = { token: this.makeToken(), name: BARBERS[i], ready: false }
    }
    const p = this.players[i]
    p.send = send
    p.away = 0
    this.tell(p, { t: 'posts', posts: this.posts })
    this.share()
    for (const c of this.customers) {
      if (c.chair !== null) this.tell(p, { t: 'hair', id: c.id, hair: packHair(c.lengths) })
    }
    return p.token
  }

  lost(token, send) {
    const p = this.players.find((q) => q?.token === token)
    // They may be back already, on a new connection.
    if (!p || p.send !== send) return
    p.send = null
    this.share()
  }

  leave(index) {
    this.players[index] = null
    const theirs = this.customers.find((c) => c.chair === index)
    if (theirs && (theirs.state === 'walking' || theirs.state === 'chair')) this.finish(theirs)
    this.share()
  }

  tell(p, message) {
    p.send?.(JSON.stringify(message))
  }

  tellAll(message, except = null) {
    const text = JSON.stringify(message)
    for (const p of this.players) if (p && p !== except) p.send?.(text)
  }

  /** Sends everybody the whole state of the shop, apart from hair and posts. */
  share() {
    const { code, day, clock, phase, rep, money, today, days } = this
    const players = this.players.map((p) => p && { name: p.name, ready: p.ready, here: !!p.send })
    const customers = this.customers.map((c) => ({
      id: c.id, seed: c.seed, seat: c.seat, side: c.side, state: c.state, left: c.left, chair: c.chair, style: c.style.id, hello: c.hello,
    }))
    this.players.forEach((p, you) => {
      if (p) this.tell(p, { t: 'shop', you, token: p.token, code, day, clock, phase, rep, money, today, days, players, customers })
    })
  }

  hear(token, ask) {
    const you = this.players.findIndex((p) => p?.token === token)
    if (you < 0 || !ask || typeof ask !== 'object') return
    const p = this.players[you]
    const mine = this.customers.find((c) => c.chair === you)
    if (ask.t === 'call') {
      const c = this.customers.find((x) => x.id === ask.id)
      if (mine || c?.state !== 'waiting' || this.phase !== 'open') return
      c.state = 'walking'
      c.chair = you
      c.left = secondsFor(waysIn.chair(c.seat, you), WALK_OVER) + 0.7
      this.share()
    } else if (ask.t === 'tool') {
      if (mine?.state !== 'chair') return
      const at = Array.isArray(ask.at) && ask.at.length === 3 && ask.at.every((n) => Number.isFinite(n) && Math.abs(n) < 5) ? ask.at : null
      const spin = Number.isFinite(ask.spin) ? ask.spin : 0
      this.tellAll({ t: 'tool', chair: you, tool: ask.tool === 'trimmer' ? 'trimmer' : 'scissors', at, spin, on: !!ask.on }, p)
    } else if (ask.t === 'hair') {
      if (mine?.state === 'chair' && this.cut(mine, ask.hair)) this.tellAll({ t: 'hair', id: mine.id, hair: ask.hair }, p)
    } else if (ask.t === 'done') {
      if (mine?.state !== 'chair') return
      if (this.cut(mine, ask.hair)) this.tellAll({ t: 'hair', id: mine.id, hair: ask.hair }, p)
      this.finish(mine)
      this.share()
    } else if (ask.t === 'ready') {
      if (this.phase !== 'closed' || p.ready) return
      p.ready = true
      this.share()
    } else if (ask.t === 'leave') {
      this.leave(you)
    }
  }

  // ----------------------------------------------------------- the customers

  arrive() {
    const taken = new Set(this.customers.filter((c) => c.state === 'arriving' || c.state === 'waiting').map((c) => c.seat))
    const seat = SEATS.findIndex((_, i) => !taken.has(i))
    if (seat < 0) return
    const seed = newSeed()
    const look = makeLook(seed)
    const side = Math.random() < 0.5 ? -1 : 1
    const styles = STYLES.filter((s) => s.kinds.includes(look.kind) && s.id !== this.lastStyle)
    const style = pick(styles)
    this.lastStyle = style.id
    this.customers.push({
      id: this.nextId++,
      seed,
      seat,
      side,
      look,
      style,
      target: targetsFor(style, look.strands),
      lengths: look.strands.map((s) => s.length),
      chair: null,
      state: 'arriving',
      left: secondsFor(waysIn.street(seat, side), WALK_IN),
      hello: this.posts.length ? greeting(this.posts) : pick(GREETINGS),
    })
    this.share()
  }

  cut(customer, hair) {
    const lengths = typeof hair === 'string' && hair.length < 1500 ? unpackHair(hair, customer.lengths) : null
    if (!lengths) return false
    customer.lengths = lengths
    return true
  }

  finish(customer) {
    customer.state = 'reveal'
    customer.left = REVEAL
  }

  /** Works out what the customer thinks, and tells the whole town. */
  judge(c) {
    const initial = c.look.strands.map((s) => s.length)
    const roots = c.look.strands.map((s) => s.root)
    const score = scoreCut(initial, c.target, c.lengths)
    const cut = nameCut(c.style, score, roots, initial, c.lengths)
    const paid = payment(score, this.rep)
    const change = clampRep(this.rep + repChange(score)) - this.rep
    this.rep += change
    this.money += paid
    this.today.earned += paid
    this.today.cuts++
    const post = {
      id: `${this.day}-${newSeed()}`,
      day: this.day,
      clock: this.clock,
      seed: c.seed,
      name: c.look.name,
      style: c.style.id,
      by: this.code ? BARBERS[c.chair] : null,
      hair: packHair(c.lengths),
      score,
      cut,
      quote: reactionLine(score, cut),
      ...writePost(reactionTo(score, cut), cut),
    }
    this.posts = [...this.posts, post].slice(-KEEP_POSTS)
    c.state = 'react'
    c.left = REACT
    this.tellAll({ t: 'result', id: c.id, post, paid, change })
    this.save()
  }

  save() {
    const { rep, money, posts, days } = this
    // Once a day is over, the next visit starts with the day after it.
    const day = this.phase === 'closed' ? this.day + 1 : this.day
    this.onSave?.({ day, rep, money, posts, days })
  }

  // ----------------------------------------------------------------- the day

  /** Moves the shop on by `dt` seconds. Call this often. */
  tick(dt) {
    let left = false
    this.players.forEach((p, i) => {
      if (!p || p.send) return
      p.away += dt
      // An empty shop keeps everybody's chair, because the day has stopped.
      if (p.away > GRACE && this.players.some((q) => q?.send)) {
        this.leave(i)
        left = true
      }
    })
    if (left) this.share()
    const here = this.players.filter((p) => p?.send)
    if (!here.length) {
      this.emptyFor += dt
      return
    }
    this.emptyFor = 0

    if (this.phase === 'closed') {
      if (here.every((p) => p.ready)) {
        this.day++
        this.openUp()
        this.share()
        this.save()
      }
      return
    }

    let changed = false
    for (const c of [...this.customers]) {
      if (c.state === 'waiting' || c.state === 'chair') continue
      c.left -= dt
      if (c.left > 0) continue
      changed = true
      if (c.state === 'arriving') c.state = 'waiting'
      else if (c.state === 'walking') c.state = 'chair'
      else if (c.state === 'reveal') this.judge(c)
      else this.customers.splice(this.customers.indexOf(c), 1)
    }

    this.clock = Math.min(DAY, this.clock + dt)
    if (this.phase === 'open') {
      this.untilCustomer -= dt
      if (this.untilCustomer <= 0) {
        this.arrive()
        // More barbers need more heads.
        this.untilCustomer = (arrivalGap(this.rep) * (0.8 + Math.random() * 0.4)) / here.length ** 0.8
      }
      if (this.clock >= DAY) {
        this.phase = 'closing'
        this.overtime = OVERTIME
        this.customers = this.customers.filter((c) => c.chair !== null)
        changed = true
      }
    } else {
      this.overtime -= dt
      if (this.overtime <= 0) {
        for (const c of this.customers) {
          if (c.state !== 'chair') continue
          this.finish(c)
          changed = true
        }
      }
      if (!this.customers.length) {
        this.phase = 'closed'
        const { earned, cuts, startRep } = this.today
        this.days = [...this.days, { day: this.day, earned, cuts, change: this.rep - startRep }].slice(-KEEP_DAYS)
        changed = true
        this.save()
      }
    }
    if (changed) this.share()
  }
}
