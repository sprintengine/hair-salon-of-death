// There are no vowels, so a code never spells anything.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'

export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => LETTERS[n % LETTERS.length]).join('')
export const isCode = (text) => typeof text === 'string' && text.length === 6 && [...text].every((l) => LETTERS.includes(l))
export const makeToken = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join('')

/**
 * Lets one connection into a shop, and passes on what it says from then on.
 * `find` takes the code that was asked for, or null for a new shop. It returns
 * a room, or a word that says why there is none.
 */
export class Door {
  constructor({ send, close, find }) {
    this.send = send
    this.close = close
    this.find = find
    this.room = null
    this.token = null
    this.second = 0
    this.heard = 0
  }

  hear(text) {
    const second = Math.floor(Date.now() / 1000)
    if (second !== this.second) this.heard = 0
    this.second = second
    // The game sends about 20 messages a second at most.
    if (++this.heard > 80 || text.length > 4096) return this.close()
    let ask
    try {
      ask = JSON.parse(text)
    } catch {
      return
    }
    if (this.room) return this.room.hear(this.token, ask)
    if (ask?.t !== 'join') return
    if (ask.code && typeof ask.code !== 'string') return
    const room = this.find(ask.code ? ask.code.toUpperCase() : null)
    if (typeof room === 'string') return this.refuse(room)
    this.token = room.join(this.send, typeof ask.token === 'string' ? ask.token : null)
    if (!this.token) return this.refuse('full')
    this.room = room
  }

  refuse(why) {
    this.send(JSON.stringify({ t: 'no', why }))
    this.close()
  }

  lost() {
    this.room?.lost(this.token, this.send)
  }
}
