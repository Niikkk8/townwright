// The sky: a gradient, drifting cloud, a sun or a moon and stars, all worked out in the shader. The same picture,
// without the sun's disc, is what lights the shady sides and what the water and the windows reflect.
import * as THREE from 'three'

const FRAG = `
uniform vec3 zen, hor, low, sunC, dir; uniform float night, now, disc; uniform sampler2D nz; varying vec3 d;
void main(){
  vec3 v = normalize(d);
  float up = max(0., v.y), toSun = max(0., dot(v, dir));
  vec3 c = mix(hor, zen, pow(up, .55));
  c += sunC * (pow(toSun, 8.) * .16 + pow(toSun, 64.) * .3) * (1. - night * .7); // the bright side of the sky
  if (v.y > 0.) {
    vec2 p = v.xz / (v.y + .12) * .11 + now * vec2(.0016, .0007);
    float f = texture2D(nz, p).r * .62 + texture2D(nz, p * 3.1 + .37).g * .28 + texture2D(nz, p * 8.7).b * .12;
    float cover = smoothstep(.50, .74, f) * smoothstep(0., .16, v.y);
    vec3 lit = mix(vec3(1.04, 1.02, 1.0), sunC, .25) * (1. - night * .88) + night * vec3(.02, .03, .06);
    c = mix(c, mix(lit, hor * .9, smoothstep(.62, .95, f) * .55), cover * .92);
    float star = step(.9985, fract(sin(dot(floor(v.xz / (v.y + .2) * 260.), vec2(12.99, 78.23))) * 43758.5));
    c += star * night * (1. - cover) * smoothstep(.05, .3, v.y) * 1.2;
  } else c = mix(hor, low, min(1., -v.y * 5.));
  c += sunC * disc * smoothstep(.99955, .99975, toSun) * mix(9., 2.2, night);
  gl_FragColor = vec4(c, 1.);
}`

type SkyUniforms = Record<'zen' | 'hor' | 'low' | 'sunC', { value: THREE.Color }> & Record<'night' | 'now' | 'disc', { value: number }> & { dir: { value: THREE.Vector3 }; nz: { value: THREE.Texture } }
export class Sky {
  r: THREE.WebGLRenderer
  scene: THREE.Scene
  dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  around: THREE.Scene
  pmrem: THREE.PMREMGenerator
  env: THREE.WebGLRenderTarget | null
  u: SkyUniforms
  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, nz: THREE.Texture, now: { value: number }) {
    this.r = renderer; this.scene = scene
    this.u = { zen: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, dir: { value: new THREE.Vector3(0, 1, 0) }, night: { value: 0 }, now, disc: { value: 1 }, nz: { value: nz } }
    const make = (uniforms: SkyUniforms) => new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', fragmentShader: FRAG }))
    this.dome = make(this.u); this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.dome.layers.set(1); scene.add(this.dome)
    this.around = new THREE.Scene(); this.around.add(make({ ...this.u, disc: { value: 0 } }))
    this.pmrem = new THREE.PMREMGenerator(renderer); this.env = null
  }
  // re-light the town from the sky as it is now. Not every frame: it is only needed when the hour changes.
  bake() {
    const was = this.env; this.env = this.pmrem.fromScene(this.around, 0.02); this.scene.environment = this.env.texture; was?.dispose()
  }
}
