import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// The camera that films the puppets. It adds soft shadows in the corners where
// things touch, blurs whatever is out of focus, as a real lens does when it is
// close to a tiny set, and gives the picture warm colours.

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`

const depthCode = /* glsl */ `
  uniform sampler2D tDepth;
  uniform float near;
  uniform float far;
  float distanceAt(vec2 uv) {
    float d = texture2D(tDepth, uv).x;
    return near * far / (far - d * (far - near));
  }`

export class Lens {
  constructor(renderer) {
    this.renderer = renderer
    this.focus = 9
    this.blur = 0.5
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })
    this.target.depthTexture = new THREE.DepthTexture(4, 4)
    this.corners = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })

    const shared = { tDepth: { value: this.target.depthTexture }, near: { value: 0.1 }, far: { value: 90 } }
    this.cornerPass = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { ...shared, tangent: { value: new THREE.Vector2() } },
        vertexShader,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform vec2 tangent;
          ${depthCode}
          vec3 place(vec2 uv) { return vec3((uv * 2.0 - 1.0) * tangent, -1.0) * distanceAt(uv); }
          void main() {
            vec3 p = place(vUv);
            vec3 n = normalize(cross(dFdx(p), dFdy(p)));
            float turn = 6.2831 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
            float dark = 0.0;
            for (int i = 0; i < 14; i++) {
              float f = (float(i) + 0.5) / 14.0;
              float a = turn + float(i) * 2.39996;
              vec2 at = vUv + vec2(cos(a), sin(a)) * f * 0.26 / (tangent * -p.z);
              vec3 d = place(at) - p;
              float l = length(d);
              dark += max(0.0, dot(n, d) / (l + 0.001) - 0.12) * smoothstep(0.42, 0.05, l);
            }
            gl_FragColor = vec4(vec3(clamp(1.0 - dark / 14.0 * 2.6, 0.0, 1.0)), 1.0);
          }`,
      }),
    )
    this.finalPass = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: {
          ...shared,
          tColor: { value: this.target.texture },
          tCorners: { value: this.corners.texture },
          focus: { value: 4 },
          blur: { value: 1 },
          pixel: { value: new THREE.Vector2() },
          size: { value: 1 },
          withCorners: { value: 1 },
        },
        vertexShader,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform sampler2D tColor;
          uniform sampler2D tCorners;
          uniform float focus;
          uniform float blur;
          uniform float size;
          uniform float withCorners;
          uniform vec2 pixel;
          ${depthCode}
          float spread(float d) { return clamp(abs(d - focus) / d - 0.1, 0.0, 1.0) * blur * 0.0125 * size; }
          vec3 seen(vec2 uv) {
            vec3 c = min(texture2D(tColor, uv).rgb, vec3(3.5));
            float shade = 0.0;
            for (int i = 0; i < 4; i++) shade += texture2D(tCorners, uv + vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0) * pixel * 1.5).r;
            return c * mix(vec3(1.0), mix(vec3(0.34, 0.2, 0.2), vec3(1.0), shade * 0.25), withCorners);
          }
          void main() {
            float here = distanceAt(vUv);
            float mine = spread(here);
            vec3 sum = seen(vUv);
            float weight = 1.0;
            float widest = blur * 0.0125 * size;
            float turn = 6.2831 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
            for (int i = 0; i < 26; i++) {
              float f = sqrt((float(i) + 0.5) / 26.0);
              float a = turn + float(i) * 2.39996;
              float r = f * widest;
              vec2 at = vUv + vec2(cos(a), sin(a)) * r * pixel;
              float d = distanceAt(at);
              float theirs = spread(d);
              // Something sharp in front must not smear over what is behind it.
              if (d > here) theirs = min(theirs, mine);
              float w = smoothstep(r - 1.0, r + 1.0, theirs) * step(0.6, max(mine, theirs));
              sum += (w > 0.0 ? seen(at) : vec3(0.0)) * w;
              weight += w;
            }
            vec3 c = sum / weight;
            float edge = dot(vUv - 0.5, vUv - 0.5);
            c *= mix(vec3(1.0), vec3(0.5, 0.4, 0.4), smoothstep(0.18, 0.62, edge));
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
  }

  /** 2 has everything, 1 has no corner shadows, and 0 has no lens at all. */
  setQuality(quality) {
    this.quality = quality
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.3, 1.75][quality]))
  }

  resize(width, height) {
    const ratio = this.renderer.getPixelRatio()
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)]
    this.target.setSize(w, h)
    this.corners.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    const { pixel, size } = this.finalPass.material.uniforms
    pixel.value.set(1 / w, 1 / h)
    size.value = h
  }

  render(scene, camera) {
    const { renderer } = this
    if (this.quality === 0) {
      renderer.render(scene, camera)
      return
    }
    const u = this.finalPass.material.uniforms
    u.near.value = camera.near
    u.far.value = camera.far
    u.focus.value = this.focus
    u.blur.value = this.blur
    u.withCorners.value = this.quality > 1 ? 1 : 0
    renderer.setRenderTarget(this.target)
    renderer.render(scene, camera)
    if (this.quality > 1) {
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      this.cornerPass.material.uniforms.tangent.value.set(t * camera.aspect, t)
      renderer.setRenderTarget(this.corners)
      this.cornerPass.render(renderer)
    }
    renderer.setRenderTarget(null)
    this.finalPass.render(renderer)
  }
}
