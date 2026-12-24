import { SEG, scalpRoots, strandPath } from './hairPaths.js'
import { pick, seeded } from './random.js'

// Everything about a person comes from one number. The server and every browser
// can build the same person from it, so only the number has to be sent.

const SKIN = ['#ffd9bd', '#f2b98f', '#d99a6c', '#a96a43', '#7a4a2d', '#fbe3d0']
const HAIR = ['#2a1a14', '#6b3a1e', '#a8562a', '#e0b050', '#f4d98a', '#c8371f', '#1d1b22', '#d9d5d0', '#ff6fb0', '#3f8f9f']
const CLOTHES = ['#ef5b5b', '#f7a531', '#39a88e', '#3d6fd6', '#8b5bd6', '#f2f0e8', '#e85fa3', '#29323f', '#b8d14a']
const NAMES_F = ['Brenda', 'Margaret', 'Chantelle', 'Doris', 'Tiffany', 'Agnes', 'Priya', 'Sheila', 'Beatrix', 'Yolanda', 'Mei', 'Gertrude', 'Fatima', 'Barbara', 'Siobhan', 'Lucia', 'Wendy', 'Imani', 'Pamela', 'Svetlana', 'Rosa', 'Edith']
const NAMES_M = ['Gary', 'Nigel', 'Hugo', 'Kevin', 'Omar', 'Bartholomew', 'Clive', 'Diego', 'Trevor', 'Kenji', 'Keith', 'Ravi', 'Boris', 'Desmond']
const LENGTHS = { long: [0.48, 0.6], medium: [0.3, 0.38], short: [0.1, 0.14], afro: [0.16, 0.24] }

export const FULL_HAIR = 640
export const THIN_HAIR = 300

export function makeLook(seed, density = FULL_HAIR) {
  const random = seeded(seed)
  const woman = random() < 0.72
  const look = {
    seed,
    density,
    woman,
    name: pick(woman ? NAMES_F : NAMES_M, random),
    voice: woman ? 1.25 + random() * 0.5 : 0.7 + random() * 0.3,
    skin: pick(SKIN, random),
    top: pick(CLOTHES, random),
    bottom: pick(CLOTHES, random),
    shoes: pick(CLOTHES, random),
    lips: pick(['#d8324a', '#e0568a', '#b3344a'], random),
    skirt: woman && random() < 0.6,
    earrings: woman && random() < 0.45,
    glasses: random() < 0.22,
    scale: 0.94 + random() * 0.1,
    kind: pick(woman ? ['long', 'long', 'long', 'medium', 'afro'] : ['short', 'short', 'medium', 'afro', 'long'], random),
    wavy: random() < 0.35,
    hair: pick(HAIR, random),
  }
  const [min, max] = LENGTHS[look.kind]
  const base = min + random() * (max - min)
  look.segments = Math.ceil((base * 1.08) / SEG)
  const shape = look.kind === 'afro' ? 'afro' : look.kind === 'short' ? 'spiky' : look.wavy ? 'wavy' : 'straight'
  look.strands = scalpRoots(density).map((root) => ({
    root,
    length: base * (0.96 + random() * 0.12),
    points: strandPath(root, shape, look.segments, random),
  }))
  return look
}

const LONGEST = 0.68

/** Packs the length of every strand into a short piece of text. */
export function packHair(lengths) {
  let s = ''
  for (const l of lengths) s += String.fromCharCode(Math.round(Math.min(1, l / LONGEST) * 255))
  return btoa(s)
}

/**
 * Reads packed lengths. Hair can only get shorter, so a strand keeps the
 * length in `current` unless the packed one is clearly less. Returns null
 * when the text is not a head of hair of the right size.
 */
export function unpackHair(text, current) {
  let s
  try {
    s = atob(text)
  } catch {
    return null
  }
  if (s.length !== current.length) return null
  return current.map((l, i) => {
    const n = (s.charCodeAt(i) / 255) * LONGEST
    return n < l - 0.003 ? n : l
  })
}
