// Lamps, windows and the moon bleed a little after dark. By day the picture goes straight to the screen: on a laptop's
// own graphics the extra passes cost half the frame rate, and there is nothing bright enough to show for it.
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { uni } from './light.ts'

export function post(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
  const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType })), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 0.9)
  c.addPass(new RenderPass(scene, cam)); c.addPass(bloom); c.addPass(new OutputPass())
  return {
    size(w: number, h: number, ratio: number) { c.setPixelRatio(ratio); c.setSize(w, h) },
    draw() {
      const night = uni.night.value
      if (night < 0.05) return renderer.render(scene, cam)
      bloom.strength = night * 0.6; bloom.threshold = 1.3 - night * 0.45; c.render()
    },
  }
}
