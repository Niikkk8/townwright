// The streets and what stands in them. Each kind of thing is one model drawn many times.
import * as THREE from 'three'
import { geometry, material } from './kit.ts'
import { hash } from './plan.ts'
import type { Ground, Park, Paint, PropAt, PutBox, Spot } from './types.ts'
import type { Town } from './town.ts'

/** Stands one thing in the street and says which copy it is. */
type AddProp = (kind: PropKind, x: number, y: number, z: number, yaw?: number, s?: number) => PropAt
interface Standing { x: number; y: number; z: number; yaw: number; s: number }
/** A model, how big and how turned it is drawn, and how many metres away it can still be seen. */
interface Prop { model: string; s: number; yaw?: number; reach: number }

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)

// the nature pack in the town's own greens
export const NATURE = { grass: '#6fae52', leafsGreen: '#6fae52', leafsDark: '#4d8a58', leafsFall: '#e79a3f', woodBark: '#9a6a48', woodBarkDark: '#7d5540', woodBirch: '#d9cbb6', woodInner: '#e3c394', dirt: '#b9b4ab', colorRed: '#e8604f', colorYellow: '#f5bd3a', colorPurple: '#a887e0', _defaultMat: '#f4efe4' }
const FLOWER = ['red', 'yellow', 'purple'] as const

// Which model stands for each thing: how big it is drawn, how it is turned, and from how far it can still be seen.
export const PROPS = ({
  bench: { model: 'town/stall-bench', s: 1.3, yaw: Math.PI / 2, reach: 110 }, planter: { model: 'sub/planter', s: 1.7, reach: 100 }, fence: { model: 'sub/fence', s: 2.3, reach: 90 },
  bin: { model: 'roads/dumpster', s: 2.1, reach: 80 }, sign: { model: 'roads/road-sign-street', s: 3.2, reach: 90 }, stop: { model: 'roads/road-sign-stop', s: 3, reach: 90 }, signal: { model: 'roads/traffic-light', s: 3.6, reach: 140 },
  red: { model: 'nat/flower_redA', s: 1.6, reach: 60 }, yellow: { model: 'nat/flower_yellowA', s: 1.6, reach: 60 }, purple: { model: 'nat/flower_purpleA', s: 1.6, reach: 60 }, tuft: { model: 'nat/grass', s: 1.3, reach: 50 }, tall: { model: 'nat/grass_large', s: 1.3, reach: 60 },
  shrub: { model: 'nat/plant_bushDetailed', s: 1.8, reach: 130 }, rock: { model: 'nat/rock_largeA', s: 1.5, reach: 160 }, bollard: { model: 'town/pillar-stone', s: 0.5, reach: 90 },
  parasolA: { model: 'com/detail-parasol-a', s: 2.6, reach: 110 }, parasolB: { model: 'com/detail-parasol-b', s: 2.6, reach: 110 }, logs: { model: 'nat/log_stack', s: 2.2, reach: 100 },
  pool: { model: 'town/fountain-round', s: 1.3, reach: 150 }, booth: { model: 'town/stall-red', s: 1.45, reach: 150 },
  fountain: { model: 'town/fountain-round', s: 1.3, reach: 1e9 }, stallR: { model: 'town/stall-red', s: 1.45, reach: 1e9 }, stallG: { model: 'town/stall-green', s: 1.45, reach: 1e9 }, cart: { model: 'town/cart', s: 1.4, reach: 110 },
  sedan: { model: 'car/sedan', s: 0.6, yaw: Math.PI / 2, reach: 220 }, suv: { model: 'car/suv', s: 0.6, yaw: Math.PI / 2, reach: 220 }, taxi: { model: 'car/taxi', s: 0.6, yaw: Math.PI / 2, reach: 220 }, van: { model: 'car/van', s: 0.6, yaw: Math.PI / 2, reach: 220 },
  hatch: { model: 'car/hatchback-sports', s: 0.6, yaw: Math.PI / 2, reach: 220 }, police: { model: 'car/police', s: 0.6, yaw: Math.PI / 2, reach: 220 }, lorry: { model: 'car/delivery', s: 0.6, yaw: Math.PI / 2, reach: 220 }, pickup: { model: 'car/truck', s: 0.6, yaw: Math.PI / 2, reach: 220 },
}) satisfies Record<string, Prop>
export type PropKind = keyof typeof PROPS
const CARS = ['sedan', 'suv', 'taxi', 'van', 'hatch', 'sedan', 'suv', 'lorry', 'pickup', 'police'] as const
const shape = (kind: PropKind) => { const d: Prop = PROPS[kind], paint: Paint = d.model.startsWith('nat/') ? NATURE : {}; return geometry(d.model, paint, false).scale(d.s, d.s, d.s).rotateY(d.yaw ?? 0) }
export const lantern = () => geometry('roads/light-curved', {}, false).scale(3.9, 3.9, 3.9)

export function streets(town: Town, put: PutBox) {
  const P = town.plan, found: { [K in PropKind]?: Standing[] } = {}, add: AddProp = (kind, x, y, z, yaw = 0, s = 1) => { const list = (found[kind] ??= []); list.push({ x, y, z, yaw, s }); return [kind, list.length - 1] }
  for (const r of P.roads) {
    const w = Math.min(2.3, r.l * 0.5), x0 = r.x0 + 0.2, len = r.x1 - r.x0 - 0.4, wide = r.l > 5, n = Math.max(1, Math.round(len / (w * 3)))
    for (let i = 0; i < n; i++) town.tile('roads/road-straight', x0 + ((i + 0.5) * len) / n, r.y - 0.02, r.z, len / n, w)
    if (wide) town.tile('roads/road-crossing', r.x0 + 0.2 + w * 1.5, r.y - 0.012, r.z, w, w)
    if (wide) add(hash('sg' + r.dir + r.z) < 0.5 ? 'sign' : 'signal', r.x0 + 0.5, r.y, r.z - w / 2 - 0.2, Math.PI / 2)
    for (let x = r.x0 + 1; x < r.x1 - 1; x += 7) { const q = hash(r.dir + r.z + x); if (wide && q > 0.4) town.tree(x + q * 3, r.y, r.z + r.l * 0.5 - 0.75, 0.55 + q * 0.4); else if (q < 0.3 && town.lampAt.length < 260) town.lampAt.push([x + 2, r.y + 0.04, r.z + w / 2 + 0.2]) }
    for (let x = r.x0 + 1.6; x < r.x1 - 1.6; x += 2.3) {
      const q = hash('s' + r.dir + r.z + x), q2 = hash('t' + r.z + x)
      if (wide && q < 0.16) add(CARS[q2 * 70 % 10 | 0], x, r.y, r.z + (q2 < 0.5 ? -0.52 : 0.52), q2 < 0.5 ? 0 : Math.PI)
      if (!wide) continue
      const z = r.z - w / 2 - 0.55 // the pavement on the far side, in front of the houses
      if (q2 < 0.13) add('bench', x + 0.8, r.y, z); else if (q2 < 0.19) add('cart', x, r.y, z, Math.PI / 2); else if (q2 < 0.27) add('shrub', x, r.y, z); else if (q2 < 0.33) add('bin', x + 0.3, r.y, z, Math.PI / 2)
      else if (q2 < 0.47) add('planter', x, r.y, z); else if (q2 < 0.6) add('fence', x, r.y, r.z + w / 2 + 0.55)
      if (q > 0.55) add(FLOWER[q * 50 % 3 | 0], x + q2, r.y, r.z + w / 2 + 0.7 + q2 * 0.5, q * 6)
    }
  }
  for (const { p, q, n } of town.over.values()) { const x0 = p.x + p.w, w = q.x - x0, z = p.z - 1.1, wide = Math.min(2.6, 1.3 + n * 0.08); for (let i = 0; i < 7; i++) { const u = i / 7, h = Math.sin(((i + 0.5) / 7) * Math.PI) * 0.42; put(x0 - 0.4 + u * (w + 0.8), p.y - 0.18 + h, z - wide / 2, (w + 0.8) / 7 + 0.02, 0.26, wide, 0.7); for (const e of [-wide / 2, wide / 2 - 0.12]) put(x0 - 0.4 + u * (w + 0.8), p.y + 0.08 + h, z + e, (w + 0.8) / 7 + 0.02, 0.5, 0.12, 0.9) } }
  // spare plots are little squares until somebody builds on them
  for (const k of town.parks) {
    const q = hash('p' + k.x + k.z), x = k.x + k.w / 2, z = k.z - 1.4
    k.props = q < 0.34 ? [add('fountain', x, k.y, z), add('bench', x - 2.1, k.y, z), add('bench', x + 2.1, k.y, z, Math.PI)]
      : q < 0.6 ? [add('stallR', x - 1.3, k.y, z), add('stallG', x + 0.9, k.y, z - 0.5, 0.25), add('cart', x + 2.2, k.y, z + 0.5)]
        : [add('bench', x - 0.8, k.y, z + 0.4, Math.PI / 2), add('planter', x + 1, k.y, z), add(FLOWER[q * 50 % 3 | 0]!, x, k.y, z - 0.8, q, 1.4), add('shrub', x - 1.7, k.y, z - 1.4, q * 4, 1.3)]
  }
  gardens(town, put, add)
  // rocks at the water, bollards on the quay
  for (const n of P.nodes) if (n.depth < 2) {
    for (let x = n.x; x < n.x + n.w; x += 2.6) { const q = hash('k' + n.dir + x); if (q < 0.55) add('rock', x + q * 2, -0.95, n.z + 2.75 + q * 0.3, q * 9, 0.7 + q); add('bollard', x, -0.28, n.z + 2.1) }
    for (let z = n.z - n.d; z < n.z; z += 2.6) for (const x of [n.x - 2.55, n.x + n.w + 2.55]) { const q = hash('k' + x + z); if (q < 0.55) add('rock', x, -0.95, z + q, q * 9, 0.7 + q) }
  }
  // grass and flowers where nothing else stands
  const taken = [...P.lots].map(([p, l]) => [l.x - 0.6, l.x + town.houses.get(p)!.w + 0.6, l.z - town.houses.get(p)!.d - 0.6, l.z + 1.3])
  const free = (x: number, z: number) => ![...taken, ...town.gardens!].some(([a, b, c, d]) => x > a && x < b && z > c && z < d) && !P.roads.some((r) => x > r.x0 && x < r.x1 && Math.abs(z - r.z) < 1.45)
  for (let i = 0, got = 0; i < 9000 && got < 2200; i++) {
    const x = (hash('gx' + i) - 0.5) * P.w, z = (hash('gz' + i) - 0.5) * P.d, n = town.folderAt(x, z)
    if (!n?.depth || z > n.z - 0.6 || !free(x, z)) continue
    got++
    const q = hash('gq' + i)
    if (q < 0.1) add(FLOWER[q * 400 % 3 | 0], x, n.y, z, q * 40, 0.8); else if (q < 0.17) add('shrub', x, n.y, z, q * 40, 0.6 + q * 2); else add(q < 0.55 ? 'tuft' : 'tall', x, n.y, z, q * 40, 0.7 + q * 0.6)
  }
  const mat = material(), bits: Town['bits'] = {}, shapes: { [K in PropKind]?: THREE.BufferGeometry } = {}
  for (const [kind, all] of Object.entries(found) as [PropKind, Standing[]][]) {
    const by = new Map<string, [Standing, number][]>()
    all.forEach((o, i) => { const d = town.folderAt(o.x, o.z)?.pool ?? ''; (by.get(d) ?? by.set(d, []).get(d)!).push([o, i]) })
    bits[kind] = []
    for (const list of by.values()) {
      const m = new THREE.InstancedMesh((shapes[kind] ??= shape(kind)), mat, list.length)
      const d = PROPS[kind], solid = d.reach > 1e8; m.castShadow = solid || kind === 'bench'; m.receiveShadow = true; m.layers.set(kind === 'fountain' || kind.startsWith('stall') ? 0 : 1); m.userData.reach = d.reach
      list.forEach(([o, i], k) => { m.setMatrixAt(k, M.compose(V.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, o.yaw), S.setScalar(o.s))); bits[kind][i] = [m, k] })
      m.computeBoundingSphere(); town.root!.add(m); town.small.push(m)
    }
  }
  town.bits = bits
  town.traffic = traffic(town, mat)
}
// Open ground big enough for one gets a garden: a square with a fountain, a market, flower beds, a picnic lawn or a log yard.
function gardens(town: Town, put: PutBox, add: AddProp) {
  const P = town.plan, W = 3.2, D = 1.75
  town.gardens = []
  const lots = [...P.lots].map(([p, l]) => [l.x - 1.2, l.x + town.houses.get(p)!.w + 1.2, l.z - town.houses.get(p)!.d - 1.2, l.z + 2])
  const hits = (x: number, z: number) => lots.some(([a, b, c, d]) => x + W > a && x - W < b && z + D > c && z - D < d) || P.roads.some((r) => x + W > r.x0 && x - W < r.x1 && Math.abs(z - r.z) < D + 0.95) ||
    P.parks.some((k) => x + W > k.x && x - W < k.x + k.w && z + D > k.z - k.d && z - D < k.z) || P.terraces.some((t) => x + W > t.x - 1 && x - W < t.x + t.w + 1 && ((Math.abs(z - t.z1) < D + 0.5) || (Math.abs(z - t.z0) < D + 0.5))) ||
    P.terraces.some((t) => (Math.abs(x - t.x) < W + 0.6 || Math.abs(x - t.x - t.w) < W + 0.6) && z - D < t.z1 && z + D > t.z0)
  const spots: [x: number, z: number, order: number][] = []; for (let z = -P.d / 2 + 3; z < P.d / 2 - 3; z += 0.5) for (let x = -P.w / 2 + 4; x < P.w / 2 - 4; x += 3) spots.push([x, z, hash('spot' + x + ',' + z)])
  spots.sort((a, b) => a[2] - b[2]) // a fixed shuffle, so the gardens are spread over the whole town
  for (const [x, z] of spots) {
    if (town.gardens.length >= 90) break
    const n = town.folderAt(x, z)
    if (!n?.depth || town.folderAt(x - W, z - D) !== n || town.folderAt(x + W, z + D) !== n || hits(x, z) || town.gardens.some(([a, b, c, d]) => x + W + 2 > a && x - W - 2 < b && z + D + 0.6 > c && z - D - 0.6 < d)) continue
    town.gardens.push([x - W, x + W, z - D, z + D])
    const y = n.y, q = hash('gd' + x + z), kind = Math.floor(q * 997) % 5, at = (k: PropKind, dx: number, dz: number, yaw = 0, s = 1) => add(k, x + dx, y, z + dz, yaw, s)
    const paved = (w: number, d: number) => put(x - w / 2, y - 0.02, z - d / 2, w, 0.07, d, 10 + n.hue * 10 + 9)
    if (kind === 0) { // a square
      paved(5.8, 3.2); at('pool', 0, 0, 0, 1.1)
      for (const [dx, yaw] of [[-2, Math.PI / 2], [2, -Math.PI / 2]]) at('bench', dx, 0, yaw)
      for (const dx of [-2.6, 2.6]) for (const dz of [-1.2, 1.2]) { at('planter', dx, dz); at(FLOWER[Math.floor(q * 31) % 3], dx + 0.6, dz, q * 6, 1.3) }
    } else if (kind === 1) { // a market
      paved(6, 3.2); at('booth', -1.9, -0.5, 0.15); at('booth', 0.2, -0.7); at('booth', 2.2, -0.4, -0.2); at('parasolA', -1.1, 1); at('parasolB', 1.3, 1.1, 1); at('cart', 2.7, 1, 2.2)
    } else if (kind === 2) { // flower beds behind a fence
      for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) at(FLOWER[(r + Math.floor(q * 7)) % 3], -2.3 + i * 0.92, -0.8 + r * 0.8, i * 1.7, 1.7)
      for (let i = 0; i < 5; i++) { at('fence', -2.4 + i * 1.2, -1.5); if (i !== 2) at('fence', -2.4 + i * 1.2, 1.5) }
    } else if (kind === 3) { // a picnic lawn
      for (const [dx, dz, p] of [[-1.9, -0.3, 'parasolA'], [1.3, 0.3, 'parasolB']] as const) { at(p, dx, dz, q * 6); at('bench', dx + 0.95, dz + 0.2, -1.2) }
      for (let i = 0; i < 7; i++) at('shrub', -2.8 + i * 0.93, -1.4 + 0.25 * (i % 2), i, 1.1)
    } else { // a wood with a log yard
      for (let i = 0; i < 4; i++) town.tree(x - 2.4 + i * 1.6, y, z - 0.9 + (i % 2) * 0.6, 0.75 + hash(x + 'w' + i) * 0.5, i % 3 ? 1 : 0)
      at('logs', -1.2, 1, 0.4); at('logs', 1, 1.2, -0.3); at('rock', 2.4, 0.8, q * 6, 0.7)
    }
  }
}
// a square is cleared when a building arrives
export function clearPark(town: Town, park: Park) {
  for (const [kind, i] of park.props ?? []) { const [m, k] = town.bits[kind][i]; m.setMatrixAt(k, M.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true }
  park.props = undefined
}
// a few cars that keep driving up and down the longest streets
function traffic(town: Town, mat: THREE.Material) {
  const roads = town.plan.roads.filter((r) => r.l > 5 && r.x1 - r.x0 > 12).sort((a, b) => b.x1 - b.x0 - (a.x1 - a.x0)).slice(0, 18), kinds = ['taxi', 'sedan', 'van', 'suv', 'lorry', 'police'] as const
  const fleet = kinds.map((k) => { const m = new THREE.InstancedMesh(shape(k), mat, Math.max(1, Math.ceil(roads.length / kinds.length))); m.count = Math.ceil((roads.length - kinds.indexOf(k)) / kinds.length); m.castShadow = false; m.frustumCulled = false; m.layers.set(1); town.root!.add(m); return m })
  return (now: number) => {
    roads.forEach((r, i) => {
      const len = r.x1 - r.x0 - 1.6, d = (now * (1.3 + (i % 3) * 0.4) + i * 7.3) % (2 * len), go = d < len, grow = Math.min(1, Math.min(go ? d : d - len, go ? len - d : 2 * len - d) / 0.6)
      fleet[i % kinds.length].setMatrixAt(i / kinds.length | 0, M.compose(V.set(go ? r.x0 + 0.8 + d : r.x1 - 0.8 - (d - len), r.y, r.z + (go ? 0.48 : -0.48)), Q.setFromAxisAngle(UP, go ? 0 : Math.PI), S.setScalar(Math.max(0.001, grow))))
    })
    for (const m of fleet) m.instanceMatrix.needsUpdate = true
  }
}
