import { randomBytes, randomInt } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocketServer } from 'ws'
import { Room } from './src/room.js'

// Serves the built game, and runs the shops that friends share.

const PORT = Number(process.env.PORT ?? 8793)
const HOST = process.env.HOST ?? '127.0.0.1'
const ROOMS = Number(process.env.ROOMS ?? 20)
const FILES = join(fileURLToPath(new URL('.', import.meta.url)), 'dist')
/** How long an empty shop is kept, in seconds, so that friends can come back. */
const KEEP_EMPTY = 60 * 60
/** The same for a shop where nobody has had a haircut yet. */
const KEEP_UNUSED = 60

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' }
const web = createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
    const file = join(FILES, path === sep ? 'index.html' : path)
    const type = TYPES[extname(file)]
    if (!file.startsWith(FILES + sep) || !type) throw new Error('not here')
    const body = await readFile(file)
    // The names of the other files change with their contents.
    const cache = file.endsWith('.html') ? 'no-cache' : 'public, max-age=31536000, immutable'
    res.writeHead(200, { 'content-type': type, 'cache-control': cache, 'x-content-type-options': 'nosniff' })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
    res.writeHead(404).end()
  }
})

const rooms = new Map()
// There are no vowels, so a code never spells anything.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'
function newRoom() {
  if (rooms.size >= ROOMS) return null
  let code
  do code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
  while (rooms.has(code))
  const room = new Room({ code, makeToken: () => randomBytes(12).toString('hex') })
  rooms.set(code, room)
  return room
}

const sockets = new WebSocketServer({ server: web, path: '/ws', maxPayload: 4096 })
sockets.on('connection', (ws) => {
  let room = null
  let token = null
  let alive = true
  let heard = 0
  const send = (text) => ws.readyState === ws.OPEN && ws.send(text)
  const refuse = (why) => {
    send(JSON.stringify({ t: 'no', why }))
    ws.close()
  }
  const beat = setInterval(() => {
    if (!alive) return ws.terminate()
    alive = false
    ws.ping()
  }, 10_000)
  const calm = setInterval(() => (heard = 0), 1000)
  ws.on('pong', () => (alive = true))
  ws.on('error', () => ws.terminate())
  ws.on('close', () => {
    clearInterval(beat)
    clearInterval(calm)
    room?.lost(token, send)
  })
  ws.on('message', (data) => {
    // The game sends about 20 messages a second at most.
    if (++heard > 80) return ws.terminate()
    let ask
    try {
      ask = JSON.parse(String(data))
    } catch {
      return
    }
    if (room) return room.hear(token, ask)
    if (ask?.t !== 'join') return
    if (ask.code && typeof ask.code !== 'string') return
    const to = ask.code ? rooms.get(ask.code.toUpperCase()) : newRoom()
    if (!to) return refuse(ask.code ? 'gone' : 'busy')
    token = to.join(send, typeof ask.token === 'string' ? ask.token : null)
    if (!token) return refuse('full')
    room = to
  })
})

let last = performance.now()
setInterval(() => {
  const now = performance.now()
  const dt = Math.min(0.5, (now - last) / 1000)
  last = now
  for (const [code, room] of rooms) {
    room.tick(dt)
    if (room.emptyFor > (room.posts.length ? KEEP_EMPTY : KEEP_UNUSED)) rooms.delete(code)
  }
}, 50)

web.listen(PORT, HOST, () => console.log(`Hair Salon of Death is open on http://${HOST}:${PORT}`))
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(0))
