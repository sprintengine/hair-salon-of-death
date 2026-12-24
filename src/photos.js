import * as THREE from 'three'
import { unpackHair, makeLook } from './look.js'
import { Person } from './person.js'
import { reactionTo } from './reputation.js'
import { STYLES, targetsFor } from './styles.js'

// Photos are taken in a little studio of their own. A post only holds a number
// for the person and the length of their hair, so every browser can take the
// same photo again whenever it needs it.

const SIZE = 240
const BACKDROPS = ['#8fc1d4', '#f3d27a', '#b9d08b', '#cdb0e0', '#f2a08f', '#7fb8a4']
const POSES = { thrilled: ['ecstatic', 'cheer'], pleased: ['happy', 'stand'], cross: ['angry', 'stand'], horrified: ['horror', 'clutch'] }

export class Studio {
  constructor(renderer) {
    this.renderer = renderer
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color()
    this.scene.add(new THREE.HemisphereLight('#fff1de', '#c79a80', 1.5))
    const lamp = new THREE.DirectionalLight('#ffe9c8', 3.2)
    lamp.position.set(2.6, 2.6, 3)
    this.scene.add(lamp)
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20)
    this.taken = new Map()
    this.queue = []
    // Keeping one person here stops the browser from preparing the drawing of
    // people again for every photo.
    this.model = new Person(makeLook(1, 60))
    this.scene.add(this.model.root)
    renderer.compile(this.scene, this.camera)
    this.model.root.position.y = -50
  }

  shoot(look, lengths, angles, { mood = 'happy', pose = 'stand', cape = false } = {}) {
    const person = new Person(look)
    person.hair.setLengths(lengths)
    person.hair.closeUp(true)
    person.mood = mood
    person.pose = pose
    person.cape.visible = cape
    person.blinkAt = 9
    person.update(1)
    this.scene.add(person.root)
    this.scene.background.set(BACKDROPS[look.seed % BACKDROPS.length])
    const canvas = document.createElement('canvas')
    canvas.width = SIZE * angles.length
    canvas.height = SIZE
    const context = canvas.getContext('2d')
    const head = person.headPosition(new THREE.Vector3())
    const { renderer, camera } = this
    const px = SIZE * renderer.getPixelRatio()
    angles.forEach((a, i) => {
      camera.position.set(head.x + Math.sin(a) * 1.75, head.y + 0.1, head.z + Math.cos(a) * 1.75)
      camera.lookAt(head.x, head.y - 0.12, head.z)
      renderer.setViewport(0, 0, SIZE, SIZE)
      renderer.render(this.scene, camera)
      context.drawImage(renderer.domElement, 0, renderer.domElement.height - px, px, px, i * SIZE, 0, SIZE, SIZE)
    })
    renderer.setViewport(0, 0, innerWidth, innerHeight)
    person.dispose()
    return canvas
  }

  /** The photo that a customer holds up, from the front and from behind. */
  wish(look, styleId) {
    const style = STYLES.find((s) => s.id === styleId)
    return this.shoot(look, targetsFor(style, look.strands), [0.3, Math.PI - 0.55], { cape: true })
  }

  /** Calls `ready` with the photos of a post, from before and after the cut. */
  develop(post, ready) {
    const done = this.taken.get(post.id)
    if (done) ready(done)
    else this.queue.push({ post, ready })
  }

  /** Takes one waiting photo. The frame has to be drawn again afterwards. */
  work() {
    const next = this.queue.shift()
    if (!next) return
    const { post, ready } = next
    if (!this.taken.has(post.id)) {
      const look = makeLook(post.seed)
      const initial = look.strands.map((s) => s.length)
      const [mood, pose] = POSES[reactionTo(post.score, post.cut)]
      const before = this.shoot(look, initial, [0.3])
      const after = this.shoot(look, unpackHair(post.hair, initial) ?? initial, [0.3], { mood, pose })
      this.taken.set(post.id, [before, after].map((c) => c.toDataURL('image/jpeg', 0.85)))
    }
    ready(this.taken.get(post.id))
  }
}
