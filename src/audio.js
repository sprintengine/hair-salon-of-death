// Every sound is made in the browser, so there are no audio files to load.

let ctx = null
let out = null
let noise = null
let buzz = null
let muted = false

export function startAudio() {
  if (ctx) return ctx.resume()
  ctx = new AudioContext()
  out = ctx.createGain()
  out.gain.value = muted ? 0 : 0.5
  out.connect(ctx.destination)
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
}

export function setMuted(value) {
  muted = value
  if (out) out.gain.value = muted ? 0 : 0.5
}

function envelope(at, peak, attack, length) {
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(peak, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + length)
  g.connect(out)
  return g
}

function tone(type, from, to, at, length, peak, attack = 0.01) {
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + length)
  o.connect(envelope(at, peak, attack, length))
  o.start(at)
  o.stop(at + length)
  return o
}

function hiss(at, length, frequency, peak) {
  const s = ctx.createBufferSource()
  s.buffer = noise
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = frequency
  f.Q.value = 2.5
  s.connect(f).connect(envelope(at, peak, 0.004, length))
  s.start(at, Math.random() * 0.5)
  s.stop(at + length)
}

export const sound = {
  snip() {
    if (!ctx) return
    hiss(ctx.currentTime, 0.05, 4200, 0.7)
    hiss(ctx.currentTime + 0.055, 0.07, 6400, 0.9)
  },
  bell() {
    if (!ctx) return
    tone('sine', 1320, 1310, ctx.currentTime, 0.7, 0.22)
    tone('sine', 1056, 1050, ctx.currentTime + 0.16, 0.9, 0.22)
  },
  cash() {
    if (!ctx) return
    hiss(ctx.currentTime, 0.08, 3000, 0.4)
    ;[988, 1319, 1976].forEach((f, i) => tone('triangle', f, f, ctx.currentTime + 0.07 * i, 0.4, 0.22))
  },
  cheer(pitch) {
    if (!ctx) return
    ;[0, 0.14, 0.28].forEach((d, i) => tone('sawtooth', 340 * pitch * (1 + i * 0.2), 520 * pitch * (1 + i * 0.2), ctx.currentTime + d, 0.22, 0.1, 0.03))
  },
  grumble(pitch) {
    if (!ctx) return
    ;[0, 0.2, 0.38].forEach((d, i) => tone('sawtooth', (190 - i * 20) * pitch, (120 - i * 10) * pitch, ctx.currentTime + d, 0.18, 0.14, 0.03))
  },
  scream(pitch) {
    if (!ctx) return
    const at = ctx.currentTime
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1500
    filter.Q.value = 0.8
    filter.connect(envelope(at, 0.75, 0.05, 1.5))
    for (const detune of [0, 14]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.detune.value = detune
      o.frequency.setValueAtTime(420 * pitch, at)
      o.frequency.exponentialRampToValueAtTime(830 * pitch, at + 0.25)
      o.frequency.exponentialRampToValueAtTime(560 * pitch, at + 1.5)
      const wobble = ctx.createOscillator()
      wobble.frequency.value = 9
      const depth = ctx.createGain()
      depth.gain.value = 45
      wobble.connect(depth).connect(o.frequency)
      o.connect(filter)
      for (const x of [o, wobble]) {
        x.start(at)
        x.stop(at + 1.5)
      }
    }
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
  /** The trimmer runs until it is told to stop, and strains on real hair. */
  buzz(on, load = 0) {
    if (!ctx) return
    if (!on) {
      buzz?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
      return
    }
    if (!buzz) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      const f = ctx.createBiquadFilter()
      f.type = 'lowpass'
      f.frequency.value = 1300
      const gain = ctx.createGain()
      gain.gain.value = 0
      o.connect(f).connect(gain).connect(out)
      o.start()
      buzz = { o, gain }
    }
    buzz.gain.gain.setTargetAtTime(0.17, ctx.currentTime, 0.02)
    buzz.o.frequency.setTargetAtTime(load ? 88 : 122, ctx.currentTime, 0.04)
  },
}
