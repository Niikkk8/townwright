// What happens to the picture after it is drawn: bright things bleed a little, then the colours are graded.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { uni } from './light.ts'

const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 u;
    void main(){ vec3 c = texture2D(tDiffuse, u).rgb;
      c = mix(vec3(dot(c, vec3(.299, .587, .114))), c, 1.08);
      c = mix(c, c * c * (3. - 2. * c), .18);
      vec2 q = u - .5; c *= 1. - dot(q, q) * .28;
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5) - .5) / 255.;
      gl_FragColor = vec4(c, 1.); }`,
}

export function post(renderer, scene, cam) {
  const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 })
  const c = new EffectComposer(renderer, target), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.45, 1.25)
  c.addPass(new RenderPass(scene, cam)); c.addPass(bloom); c.addPass(new OutputPass()); c.addPass(new ShaderPass(GRADE))
  return {
    size(w, h, ratio) { c.setPixelRatio(ratio); c.setSize(w, h) },
    draw() { bloom.strength = 0.2 + uni.night.value * 0.45; bloom.threshold = 1.35 - uni.night.value * 0.5; c.render() },
  }
}
