import { DurableObject } from 'cloudflare:workers'
import { Door, isCode, makeToken, newCode } from './src/door.js'
import { Room } from './src/room.js'

// Runs the shops that friends share on Cloudflare, which serves the built game
// by itself. `server.js` does the same job everywhere else.

/** How long an empty shop is kept, so that friends can come back. */
const KEEP_EMPTY = 60 * 60 * 1000
/** The same for a shop where nobody has had a haircut yet. */
const KEEP_UNUSED = 60 * 1000
/** The game says that it is still here every 20 seconds, or less often in a hidden tab. */
const SILENCE = 150 * 1000
/** How long somebody may do nothing. A forgotten tab would keep the shop awake, which costs money. */
const IDLE = 20 * 60 * 1000
/** How long a new connection may take to say which shop it wants. */
const HELLO = 10 * 1000

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname !== '/ws') return new Response(null, { status: 404 })
    if (request.headers.get('upgrade') !== 'websocket') return new Response(null, { status: 426 })
    const asked = url.searchParams.get('shop')?.toUpperCase()
    if (asked && !isCode(asked)) return refuse('gone')
    if (!asked) {
      const { success } = await env.NEW_SHOPS.limit({ key: request.headers.get('cf-connecting-ip') ?? 'nobody' })
      if (!success) return refuse('busy')
    }
    const code = asked ?? newCode()
    const inside = new URL(`https://shop/${code}`)
    if (!asked) inside.searchParams.set('new', '1')
    return env.SHOPS.getByName(code).fetch(new Request(inside, request))
  },
}

function refuse(why) {
  const [theirs, ours] = Object.values(new WebSocketPair())
  ours.accept()
  ours.send(JSON.stringify({ t: 'no', why }))
  ours.close()
  return new Response(null, { status: 101, webSocket: theirs })
}

/** One shared shop. */
export class Shop extends DurableObject {
  room = null
  doors = new Map()

  constructor(ctx, env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      const shop = await ctx.storage.get('shop')
      if (shop) this.open(shop.code, shop.saved)
    })
  }

  open(code, saved = null) {
    const keep = (saved) => this.ctx.storage.put('shop', { code, saved })
    this.room = new Room({ code, saved, makeToken, onSave: keep })
    return keep
  }

  async fetch(request) {
    const url = new URL(request.url)
    if (url.searchParams.has('new') && !this.room) this.open(url.pathname.slice(1))(null)
    // Refused before it can keep anything awake.
    if (!this.room) return refuse('gone')
    this.ctx.storage.setAlarm(Date.now() + KEEP_EMPTY)

    const [theirs, ours] = Object.values(new WebSocketPair())
    ours.accept()
    const door = new Door({
      send: (text) => ours.readyState === WebSocket.OPEN && ours.send(text),
      close: () => this.shut(ours),
      find: () => this.room ?? 'gone',
    })
    this.doors.set(ours, { door, heard: Date.now(), busy: Date.now(), since: Date.now() })
    ours.addEventListener('message', ({ data }) => {
      const entry = this.doors.get(ours)
      if (!entry || typeof data !== 'string') return
      entry.heard = Date.now()
      if (data !== '{"t":"here"}') entry.busy = entry.heard
      door.hear(data)
    })
    ours.addEventListener('close', () => this.shut(ours))
    ours.addEventListener('error', () => this.shut(ours))
    this.run()
    return new Response(null, { status: 101, webSocket: theirs })
  }

  shut(ws) {
    const entry = this.doors.get(ws)
    if (!entry) return
    this.doors.delete(ws)
    entry.door.lost()
    try {
      ws.close()
    } catch {
      // It has gone already.
    }
    if (this.room && !this.doors.size) this.ctx.storage.setAlarm(Date.now() + (this.room.posts.length ? KEEP_EMPTY : KEEP_UNUSED))
  }

  /** Keeps the day going while there is somebody in the shop. */
  run() {
    if (this.timer) return
    let last = Date.now()
    this.timer = setInterval(() => {
      const now = Date.now()
      this.room?.tick(Math.min(0.5, (now - last) / 1000))
      last = now
      for (const [ws, { door, heard, busy, since }] of this.doors) {
        if (now - heard > SILENCE || (!door.room && now - since > HELLO)) this.shut(ws)
        else if (now - busy > IDLE) door.refuse('idle')
      }
      // Stopping lets Cloudflare put an empty shop to sleep, which costs nothing.
      if (!this.doors.size && (this.room?.emptyFor ?? 60) > 30) {
        clearInterval(this.timer)
        this.timer = null
      }
    }, 50)
  }

  async alarm() {
    if (this.doors.size) return this.ctx.storage.setAlarm(Date.now() + KEEP_EMPTY)
    this.room = null
    await this.ctx.storage.deleteAll()
  }
}
