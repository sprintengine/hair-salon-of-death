import { lengthAtHeight } from './hairPaths.js'

// What customers ask for. `target` gives the length that one strand should
// have, given its root on the scalp, its starting length and its path.
// A strand is never expected to be longer than it was at the start.

const keep = Infinity

export const STYLES = [
  {
    id: 'trim',
    name: 'Tiny Trim',
    asks: [
      'Just the ends, please. A TINY trim. I have been growing this for six years.',
      'Only take off a little bit. My wedding is tomorrow.',
      'Barely touch it. My hair is my whole personality.',
    ],
    kinds: ['long'],
    target: (s) => s.length - 0.1,
  },
  {
    id: 'shoulder',
    name: 'Shoulder Cut',
    asks: [
      'Down to my shoulders, please. Not one inch higher.',
      'Shoulder length. I have a job interview in an hour.',
    ],
    kinds: ['long'],
    target: (s) => lengthAtHeight(s.points, -0.3),
  },
  {
    id: 'bob',
    name: 'Chin Bob',
    asks: [
      'A nice neat bob, level with my chin. It is for my passport photo.',
      'Cut it to my chin. My ex is going to be at this party.',
    ],
    kinds: ['long', 'medium'],
    target: (s) => lengthAtHeight(s.points, -0.17),
  },
  {
    id: 'pixie',
    name: 'Pixie Cut',
    asks: [
      'Short all over with the scissors, but I still want HAIR. That part is important.',
      'A cute little pixie cut. My mother said that I could trust you.',
    ],
    kinds: ['long', 'medium', 'afro'],
    target: () => 0.075,
  },
  {
    id: 'mullet',
    name: 'Mullet',
    asks: [
      'Short at the front and the sides, and leave the back alone. Business and party.',
      'One mullet, please. I have thought about this for a very long time.',
    ],
    kinds: ['long', 'medium'],
    target: (s) => (s.root[2] > -0.25 ? 0.075 : keep),
  },
  {
    id: 'mohawk',
    name: 'Mohawk',
    asks: [
      'Shave the sides and leave a stripe down the middle. I am a teacher.',
      'A mohawk! My grandchildren will be so impressed.',
    ],
    kinds: ['short', 'afro'],
    target: (s) => (Math.abs(s.root[0]) > 0.36 ? 0 : keep),
  },
  {
    id: 'half',
    name: 'Half Shave',
    asks: [
      'Shave my left side and leave my right side long. I am in a band.',
      'Take the left half off completely. Yes, really. Only the LEFT.',
    ],
    kinds: ['long', 'medium', 'afro'],
    // The customer faces +z, so their own left is +x.
    target: (s) => (s.root[0] > 0.12 ? 0 : keep),
  },
  {
    id: 'bald',
    name: 'Clean Shave',
    asks: [
      'Take it all off. I want to be aerodynamic.',
      'Shave everything. I lost a bet with my dentist.',
    ],
    kinds: ['short', 'medium', 'afro'],
    target: () => 0,
  },
  {
    // This one is about the beard, so it has a razor and rules of its own in
    // beard.js. Nobody gets it because of their hair.
    id: 'shave',
    name: 'Close Shave',
    asks: [
      'A close shave, please. As close as you dare.',
      'Just the beard, please. I am quite attached to everything underneath it.',
      'A proper cut-throat shave! That is just an old name for it, isn’t it?',
      'Nice and smooth, please. And do mind the throat. I use it for breathing.',
    ],
    kinds: [],
    target: () => keep,
  },
]

export function targetsFor(style, strands) {
  return strands.map((s) => Math.max(0, Math.min(s.length, style.target(s))))
}

const SLACK = 0.035
const miss = (length, target) => {
  const d = length - target
  if (Math.abs(d) <= SLACK) return 0
  return d > 0 ? d - SLACK : (-d - SLACK) * 1.2
}

/**
 * Scores a haircut from 0 to 1. Doing nothing scores 0, and so does anything
 * that leaves the customer further from the photo than when they sat down.
 */
export function scoreCut(initial, target, now) {
  let before = 0
  let after = 0
  let wanted = 0
  let ruined = 0
  for (let i = 0; i < now.length; i++) {
    if (target[i] >= 0.05) {
      wanted++
      if (now[i] < 0.02) ruined++
    }
    before += miss(initial[i], target[i])
    after += miss(now[i], target[i])
  }
  if (before === 0) return after === 0 ? 1 : 0
  // Bald is not just a bit shorter than short. Every shaved patch that was
  // meant to have hair on it spoils the whole haircut.
  const intact = wanted ? 1 - ruined / wanted : 1
  return Math.max(0, 1 - after / before) ** 0.75 * intact ** 2
}

/** The part of the head that is bald, from 0 to 1, for roots that match. */
export function baldness(roots, now, where = () => true) {
  let all = 0
  let bald = 0
  roots.forEach((r, i) => {
    if (!where(r)) return
    all++
    if (now[i] < 0.02) bald++
  })
  return all ? bald / all : 0
}

/** Names what the customer actually got, which may not be what they wanted. */
export function nameCut(style, score, roots, initial, now) {
  if (score >= 0.75) return style.name
  if (score >= 0.5) return `Almost a ${style.name}`
  const bald = (where) => baldness(roots, now, where)
  const all = bald()
  const left = bald((r) => r[0] > 0.15)
  const right = bald((r) => r[0] < -0.15)
  const middle = bald((r) => Math.abs(r[0]) < 0.22)
  const sides = bald((r) => Math.abs(r[0]) > 0.5)
  const top = bald((r) => r[1] > 0.75)
  const low = bald((r) => r[1] < 0.35)
  if (all > 0.96) return 'The Full Egg'
  if (Math.max(left, right) > 0.8 && Math.min(left, right) < 0.3) {
    if (style.id !== 'half') return 'The Half Egg'
    if (right > left) return 'The Wrong Half'
  }
  if (middle > 0.75 && sides < 0.35) return 'The Runway'
  if (style.id !== 'mohawk' && sides > 0.8 && middle < 0.35) return 'The Surprise Mohawk'
  if (top > 0.8 && low < 0.35) return 'The Monk'
  if (all > 0.6) return 'The Nearly Egg'
  if (all > 0.08) return 'The Moth Attack'
  const cut = now.reduce((n, l, i) => n + (initial[i] - l > 0.01 ? 1 : 0), 0) / now.length
  if (cut < 0.03) return 'The Absolutely Nothing'
  return `The Alleged ${style.name}`
}
