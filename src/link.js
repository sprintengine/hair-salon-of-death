import { Room } from './room.js'

// Both kinds of link work in the same way: `ask` sends a message to the room,
// and `hear` is called with every message that comes back.

/** A shop that runs in this browser, for one person. */
export class SoloLink {
  online = false

  constructor(saved, onSave) {
    this.room = new Room({ saved, onSave })
  }

  open(hear) {
    this.token = this.room.join((text) => hear(JSON.parse(text)))
  }

  ask(message) {
    this.room.hear(this.token, message)
  }

  tick(dt) {
    this.room.tick(dt)
  }
}

/** A shop on the server, which friends share. */
export class FriendsLink {
  online = true

  constructor(code, { onLost, onNo }) {
    this.code = code
    this.onLost = onLost
    this.onNo = onNo
    this.tries = 0
  }

  open(hear) {
    this.hear = hear
    const url = new URL('ws', location.origin + location.pathname)
    url.protocol = url.protocol.replace('http', 'ws')
    if (this.code) url.searchParams.set('shop', this.code)
    const ws = (this.ws = new WebSocket(url))
    // Cloudflare cannot tell by itself that somebody has gone.
    clearInterval(this.beat)
    this.beat = setInterval(() => this.ask({ t: 'here' }), 20_000)
    ws.onopen = () => {
      const token = this.code && sessionStorage.getItem(`shop-${this.code}`)
      this.ask({ t: 'join', code: this.code, token })
    }
    ws.onmessage = (e) => {
      const message = JSON.parse(e.data)
      if (message.t === 'no') {
        this.over = true
        this.onNo(message.why)
        return
      }
      if (message.t === 'shop') {
        this.tries = 0
        this.code = message.code
        sessionStorage.setItem(`shop-${message.code}`, message.token)
      }
      hear(message)
    }
    ws.onclose = () => {
      clearInterval(this.beat)
      if (this.over) return
      // Phones lose their connection whenever they change network.
      if (this.tries++ >= (this.code ? 20 : 0)) return this.onNo('offline')
      this.onLost()
      setTimeout(() => this.open(hear), Math.min(3000, 400 * this.tries))
    }
  }

  ask(message) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message))
  }

  tick() {}
}
