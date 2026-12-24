// The sounds are recordings from src/sounds. A file called "snip-123.mp3" is one
// version of "snip", and each time a sound plays, a version is picked at random.
// Speech is the exception. It is made up of blips, so that it can match the
// length of whatever is being said.

const files = import.meta.glob('./sounds/*.mp3', { query: '?url', import: 'default', eager: true })

const VOLUME = 0.6
const versions = {}
const lastPlayed = {}
let ctx = null
let out = null
const trimmers = {}
const scrapers = {}
let noise = null
let muted = false

export function startAudio() {
  if (ctx) return
  ctx = new AudioContext()
  out = ctx.createGain()
  out.gain.value = muted ? 0 : VOLUME
  out.connect(ctx.destination)
  document.addEventListener('visibilitychange', () => (document.hidden ? ctx.suspend() : ctx.resume()))
  for (const [path, url] of Object.entries(files)) load(path.match(/([a-z]+)-\d+\.mp3$/)[1], url)
}

async function load(name, url) {
  try {
    const data = await (await fetch(url)).arrayBuffer()
    const buffer = await ctx.decodeAudioData(data)
    ;(versions[name] ??= []).push(buffer)
    if (name === 'street') loop('street', 0.22)
  } catch (error) {
    console.warn(`The sound ${url} could not be loaded.`, error)
  }
}

export function setMuted(value) {
  muted = value
  if (out) out.gain.value = muted ? 0 : VOLUME
}

function source(buffer, volume, rate = 1) {
  const node = ctx.createBufferSource()
  node.buffer = buffer
  node.playbackRate.value = rate
  const gain = ctx.createGain()
  gain.gain.value = volume
  node.connect(gain).connect(out)
  node.start()
  return { node, gain }
}

/** Plays a random version, and avoids playing the same one twice in a row. */
function play(name, volume = 1, rate = 1) {
  const all = versions[name]
  if (!all) return
  const fresh = all.length > 1 ? all.filter((b) => b !== lastPlayed[name]) : all
  const buffer = fresh[Math.floor(Math.random() * fresh.length)]
  lastPlayed[name] = buffer
  source(buffer, volume, rate * (0.95 + Math.random() * 0.1))
}

function loop(name, volume) {
  const all = versions[name]
  const playing = source(all[Math.floor(Math.random() * all.length)], volume)
  playing.node.loop = true
  return playing
}

export const sound = {
  snip: (near = 1) => play('snip', 0.9 * near),
  bell: () => play('bell', 0.7),
  cash: () => play('cash', 0.8),
  cheer: (near = 1) => play('cheer', 0.8 * near),
  // The recordings are all of men, so a woman's grumble is played higher.
  grumble: (person, near = 1) => play('grumble', near, person.woman ? 1.35 : 1),
  scream: (person, near = 1) => play(person.woman ? 'screamf' : 'screamm', 1.2 * near),
  ow: (person, near = 1) => play('grumble', 0.9 * near, person.voice * 1.5),
  /** The razor on somebody's skin. There is one for each chair. */
  scrape(chair, on, near = 1) {
    if (!ctx || (!on && !scrapers[chair])) return
    scrapers[chair] ??= hiss(2600, 1.4)
    scrapers[chair].setTargetAtTime(on ? 0.3 * near : 0, ctx.currentTime, 0.03)
  },
  /** What comes out of a throat that has just been opened. */
  spurt(near = 1) {
    if (!ctx) return
    const gain = hiss(700, 0.8, 1.7)
    for (let i = 0; i < 5; i++) {
      const at = ctx.currentTime + i * 0.3
      gain.setValueAtTime(0.9 * near * 0.75 ** i, at)
      gain.exponentialRampToValueAtTime(0.02, at + 0.27)
    }
  },
  /** Wooooo. */
  ghost(near = 1) {
    if (!ctx) return
    ;[[330, 620], [620, 290], [310, 520]].forEach(([from, to], i) => tone('sine', from, to, ctx.currentTime + i * 0.55, 0.62, 0.28 * near, 0.18))
  },
  /** Gibberish that matches the length of what is being said. */
  talk(text, pitch) {
    if (!ctx) return
    const n = Math.min(16, Math.ceil(text.length / 5))
    for (let i = 0; i < n; i++) {
      const f = 210 * pitch * (0.85 + Math.random() * 0.45)
      tone('triangle', f, f * (0.85 + Math.random() * 0.3), ctx.currentTime + i * 0.085, 0.075, 0.2, 0.012)
    }
  },
  /** Each chair has its own trimmer, which strains on real hair. */
  buzz(chair, on, load = 0, near = 1) {
    if (on && !trimmers[chair] && versions.trimmer) trimmers[chair] = loop('trimmer', 0)
    const buzz = trimmers[chair]
    if (!buzz) return
    buzz.gain.gain.setTargetAtTime(on ? 0.6 * near : 0, ctx.currentTime, 0.025)
    if (on) buzz.node.playbackRate.setTargetAtTime(load ? 0.86 : 1, ctx.currentTime, 0.04)
  },
}

/** Filtered noise, made from scratch. Returns its volume, which starts at 0. */
function hiss(pitch, width, seconds = 0) {
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const node = ctx.createBufferSource()
  node.buffer = noise
  node.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = pitch
  filter.Q.value = width
  const gain = ctx.createGain()
  gain.gain.value = 0
  node.connect(filter).connect(gain).connect(out)
  node.start()
  if (seconds) node.stop(ctx.currentTime + seconds)
  return gain.gain
}

function tone(type, from, to, at, length, peak, attack) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + length)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(peak, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + length)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + length)
}
