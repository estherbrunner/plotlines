import { Solid } from './solid.ts'
import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, float, floor, fract, fwidth, mix, mx_noise_float, normalWorld, positionLocal, positionWorld, sin, smoothstep, step, uniform, uv, varying, vec3 } from 'three/tsl'
import { ASPHALT, BRICK, CONCRETE, DISPLAY, GLASS, GRASS, GRAVEL, LEAF, METAL, PAINT, PANE, PAVING, PLAIN, SEAM, STEEL, TILES, TINTED, WATER, WOOD, piece, type Kit } from './kit.ts'

/** the sky as glass mirrors it */
export const zenith = uniform(new THREE.Color(0x3f78b8)), horizon = uniform(new THREE.Color(0xd2e0ec))

type F = THREE.Node<'float'>
/** 1 where x is this kind */
const is = (x: F, k: number) => step(abs(x.sub(k)), .5)
/** Colour of a pane: what it mirrors, more of it at a flat angle, over a dark room, some with curtains drawn. */
const mirror = (seed: F, dark: number) => {
  const n = normalWorld, v = cameraPosition.sub(positionWorld).normalize(), r = v.negate().reflect(n), up = r.y
  const sky = mix(vec3(horizon.r, horizon.g, horizon.b), vec3(zenith.r, zenith.g, zenith.b), smoothstep(0, .7, up)), world = mix(vec3(.17, .17, .15), sky, smoothstep(-.12, .06, up))
  const f = v.dot(n).clamp(0, 1).oneMinus().pow(5).mul(.85).add(.16), curtain = step(.62, seed).mul(.3).add(dark)
  return { lit: world.mul(f), room: vec3(curtain, curtain.mul(.97), curtain.mul(.9)) }
}

/** Surfaces. `far`: windows are painted on; otherwise the wall has holes, which pieces fill. */
const surface = (far: boolean) => {
  const m = new THREE.MeshStandardNodeMaterial({ side: far ? THREE.FrontSide : THREE.DoubleSide }), p = uv(), packed = attribute<'vec4'>('tint', 'vec4'), tint = packed.mul(packed), kind = packed.w.mul(255).round(), bay = attribute<'vec4'>('bay', 'vec4')
  const u = p.x, v = p.y, soft = fwidth(u).max(fwidth(v)), w = positionWorld
  /** 1 close by, 0 where a pattern this fine would only flicker */
  const seen = (size: number) => smoothstep(size * .6, size * .15, soft)
  /** a line of this width every `size` metres */
  const joint = (x: F, size: number, wide: number) => { const d = abs(fract(x.div(size)).sub(.5)).mul(size); return smoothstep(float(size / 2 - wide), float(size / 2), d) }
  const noise = (s: number) => mx_noise_float(w.mul(s)) as unknown as F
  const cloudy = noise(.35).mul(.05).add(noise(1.7).mul(.035)), grain = noise(9).mul(.05).mul(seen(.25))
  const row = floor(v.div(.075)), brick = joint(v, .075, .012).max(joint(u.add(fract(row.mul(.5)).mul(.24)), .24, .012)), each = fract(sin(row.mul(12.99).add(floor(u.add(fract(row.mul(.5)).mul(.24)).div(.24)).mul(78.23))).mul(43758.5))
  const bricks = float(1).add(each.sub(.5).mul(.35).mul(seen(.2))).add(brick.mul(.45).mul(seen(.09)))
  const sheet = float(1).add(sin(u.mul(25.13)).mul(.14).mul(seen(.25)))
  const course = fract(v.div(.34)), roof = float(1).add(course.sub(.5).mul(-.32).mul(seen(.34))).add(sin(u.mul(25.13)).mul(.13).mul(seen(.25))).add(noise(2.3).mul(.12))
  const seam = float(1).sub(joint(u, .5, .03).mul(.28).mul(seen(.3)))
  const boards = float(1).sub(joint(v, .14, .012).mul(.45).mul(seen(.1))).add(fract(sin(floor(v.div(.14)).mul(91.7)).mul(437.5)).sub(.5).mul(.2))
  const slabs = float(1).sub(joint(u, .5, .015).max(joint(v, .5, .015)).mul(.25).mul(seen(.3))).add(noise(3).mul(.06))
  const grass = float(1).add(noise(.22).mul(.16)).add(noise(1.3).mul(.14)).add(noise(11).mul(.3).mul(seen(.3)))
  const grit = float(1).add(noise(14).mul(.22).mul(seen(.2))).add(noise(.5).mul(.08))
  let shade: F = float(1).add(cloudy).add(grain)
  for (const [k, x] of [[BRICK, bricks], [METAL, sheet], [TILES, roof], [SEAM, seam], [WOOD, boards], [PAVING, slabs], [GRASS, grass], [GRAVEL, grit], [ASPHALT, grit], [PLAIN, float(1)]] as [number, F][]) shade = mix(shade, x, is(kind, k)) as unknown as F
  const formwork = float(1).sub(joint(u, 2.4, .02).max(joint(v, 1.2, .02)).mul(.15).mul(seen(.4))); shade = mix(shade, shade.mul(formwork), is(kind, CONCRETE)) as unknown as F

  const x = fract(u.div(bay.x.max(.01))).sub(.5).mul(bay.x), hole = step(.01, bay.x).mul(step(abs(x), bay.y.mul(.5))).mul(step(bay.z, v)).mul(step(v, bay.w))
  // roof lights: panes between bars
  const lights = is(kind, GLASS), bars = joint(u, 1.2, .05).max(joint(v, 1.25, .05)).mul(seen(.4)), pond = is(kind, WATER), pane = lights.mul(bars.oneMinus()).max(pond)
  const g = mirror(fract(sin(floor(u.div(bay.x.max(1.2))).mul(12.9).add(floor(w.y.div(3)).mul(78.2)).add(floor(w.x.add(w.z).div(7)))).mul(43758.5)).mul(step(.01, bay.x)), .035)
  const glass = far ? pane.max(hole) : pane
  // walls of glass have the colour of their panes, no two quite alike, some with blinds down; roof lights are white
  const wall = lights.mul(step(tint.z, .97)), one = fract(sin(floor(u.div(1.2).add(.5)).mul(12.9).add(floor(v.div(1.25).add(.5)).mul(37.7)).add(floor(w.y.div(3.5)).mul(78.2))).mul(43758.5)), tone = mix(float(1), one.mul(.3).add(.8).add(step(.88, one).mul(.45)), seen(1.2)) as unknown as F
  m.colorNode = mix(tint.xyz.mul(shade), mix(g.room, tint.xyz.mul(mix(tone, float(1), pond)), wall.max(pond)), glass)
  m.emissiveNode = g.lit.mul(glass)
  m.roughnessNode = mix(mix(float(.92), float(.5), is(kind, METAL).max(is(kind, SEAM))), float(.12), glass)
  // holes let the sun through to the panes behind them, whose shadow then falls into the house
  if (!far) m.maskNode = hole.lessThan(.5); else m.shadowSide = THREE.DoubleSide
  return m
}

export const fitting = () => {
  const m = new THREE.MeshStandardNodeMaterial(), part = varying(attribute<'float'>('part', 'float')), col = attribute<'vec3'>('shade', 'vec3'), hue = attribute<'vec4'>('hue', 'vec4')
  const tinted = is(part, TINTED).max(is(part, LEAF)).max(is(part, PAINT)), pane = is(part, PANE), shop = is(part, DISPLAY), g = mirror(hue.w, .03)
  const leaf = float(1).add((mx_noise_float(positionWorld.mul(5)) as unknown as F).mul(.35)).mul(hue.w.mul(.3).add(.85)), base = mix(col, col.mul(hue.xyz), tinted)
  // goods on show behind a shop window
  const goods = floor(positionWorld.x.add(positionWorld.z).mul(1.7)), heap = fract(sin(goods.mul(127.1)).mul(43758.5)), show = vec3(.1, .085, .065).add(vec3(heap, fract(heap.mul(7.3)), fract(heap.mul(13.7))).mul(.16))
  m.colorNode = mix(mix(mix(base, base.mul(leaf), is(part, LEAF)), g.room, pane), show, shop)
  m.emissiveNode = g.lit.mul(pane).add(g.lit.mul(.8).add(show.mul(.55)).mul(shop))
  m.roughnessNode = mix(mix(mix(float(.85), float(.4), is(part, STEEL)), float(.28), is(part, PAINT)), float(.08), pane.max(shop))
  m.metalnessNode = is(part, STEEL).mul(.35)
  m.shadowSide = THREE.DoubleSide
  return m
}
interface Mats { near: THREE.Material; far: THREE.Material; fit: THREE.Material; leaf: THREE.Material }
let mats: Mats | undefined
const materials = () => mats ??= { near: surface(false), far: surface(true), fit: fitting(), leaf: new THREE.MeshStandardNodeMaterial({ roughness: 1, flatShading: true, vertexColors: true }) }
/** the same for what runs on from block to block: each point rises with its own distance, by this share of it beyond so many metres */
export const rising = (share: number, beyond: number): Mats => {
  const all = { near: surface(false), far: surface(true), fit: fitting(), leaf: new THREE.MeshStandardNodeMaterial({ roughness: 1, flatShading: true, vertexColors: true }) }
  for (const m of Object.values(all)) {
    m.positionNode = positionLocal.add(vec3(0, cameraPosition.distance(positionWorld).sub(beyond).max(0).mul(share), 0))
    // shadows are drawn as seen from the sun, which is always far away
    m.castShadowPositionNode = positionLocal
  }
  return all
}

/** geometry of a piece, shared by all who show it */
const shared = new Map<string, Record<string, THREE.BufferAttribute>>()
export const attributes = (name: string) => {
  let a = shared.get(name)
  if (!a) { const s = piece(name), f = (x: number[], n: number) => new THREE.BufferAttribute(new Float32Array(x), n); shared.set(name, a = { position: f(s.pos, 3), normal: f(s.nor, 3), shade: f(s.col, 3), part: f(s.part, 1) }) }
  return a
}
const bytes = (g: THREE.BufferGeometry) => Object.values(g.attributes).reduce((s, a) => s + (a as THREE.BufferAttribute).array.byteLength, g.index?.array.byteLength ?? 0)

/** Frees what the renderer keeps for a mesh. As the materials live on, it would otherwise keep every mesh it ever drew. */
export const forget = (o: THREE.Mesh, shape = true) => { if (shape) o.geometry.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); else o.dispatchEvent({ type: 'dispose' } as never) }

/** what is always drawn, and what only close by */
export interface Load { triangles: number; bytes: number; calls: number }
/** a tree as it looks from afar: a few plain faces, darker towards the ground */
export const plainTree = (kind: number) => {
  const s = piece(`tree:${kind}:2`), g = new THREE.BufferGeometry()
  for (const [name, x] of [['position', s.pos], ['normal', s.nor], ['color', s.col]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(x, 3))
  return g
}

/** Joins the surfaces of several buildings, packed into 32 bytes a corner. Quads share their corners. */
const pack = (kits: Kit[]) => {
  let n = 0
  for (const k of kits) n += k.surfaces.pos.length / 3
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), bay = new Float32Array(n * 4), tint = new Uint8Array(n * 4), index = new Uint32Array(n)
  let v = 0, i = 0
  for (const { surfaces: s } of kits) for (let c = 0; c < s.pos.length / 3; c++) {
    // a face is a fan around its first corner: 0 1 2, 0 2 3, and so on
    const o = c % 3 === 0 ? c - 3 : c % 3 === 1 ? c - 2 : -1
    let same = -1
    if (o >= 0 && [0, 1, 2].every(k => s.pos[c * 3 + k] === s.pos[o * 3 + k] && s.nor[c * 3 + k] === s.nor[o * 3 + k]) && [0, 1].every(k => s.uv[c * 2 + k] === s.uv[o * 2 + k]) && [0, 1, 2, 3].every(k => s.tint[c * 4 + k] === s.tint[o * 4 + k] && s.bay[c * 4 + k] === s.bay[o * 4 + k])) same = index[i - (c - o)]
    if (same >= 0) { index[i++] = same; continue }
    for (let k = 0; k < 3; k++) { pos[v * 3 + k] = s.pos[c * 3 + k]; nor[v * 4 + k] = s.nor[c * 3 + k] * 127; tint[v * 4 + k] = Math.sqrt(s.tint[c * 4 + k]) * 255 }
    tint[v * 4 + 3] = s.tint[c * 4 + 3]
    for (let k = 0; k < 2; k++) uv[v * 2 + k] = s.uv[c * 2 + k]
    for (let k = 0; k < 4; k++) bay[v * 4 + k] = s.bay[c * 4 + k]
    index[i++] = v++
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, v * 4), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(tint.slice(0, v * 4), 4, true))
  g.setAttribute('uv', new THREE.Float16BufferAttribute(uv.subarray(0, v * 2), 2)); g.setAttribute('bay', new THREE.Float16BufferAttribute(bay.subarray(0, v * 4), 4))
  g.setIndex(new THREE.BufferAttribute(v < 65536 ? new Uint16Array(index) : index, 1)); g.computeBoundingSphere()
  return g
}

/** Several plots drawn together. Seen from afar a plain version with painted windows and simple trees stands in for them. */
export class Block {
  group = new THREE.Group(); near = new THREE.Group(); far = new THREE.Group(); middle = new THREE.Vector3(); radius = 0
  weight = { near: { triangles: 0, bytes: 0, calls: 0 } as Load, far: { triangles: 0, bytes: 0, calls: 0 } as Load }
  /** where vehicles cross the pavement */
  gates: number[][]
  private make: (far: boolean) => Kit[]; private hull?: Solid; private mats: Mats

  /** `make` runs again when the details are needed, so that they take no memory until then */
  constructor(make: (far: boolean) => Kit[], mats = materials()) {
    this.make = make; this.mats = mats
    const kits = make(true), g = pack(kits)
    this.gates = kits.flatMap(k => k.gates)
    this.middle.copy(g.boundingSphere!.center); this.radius = g.boundingSphere!.radius
    this.far.add(new THREE.Mesh(g, mats.far))
    const trees = new Map<string, { at: number[]; hue: number[] }[]>()
    for (const k of kits) for (const [name, p] of k.pieces) { const l = trees.get(name); if (l) l.push(p); else trees.set(name, [p]) }
    let n = 0, faces = 0
    for (const [name, list] of trees) for (const m of this.instances(plainTree(+name.split(':')[1]), list, mats.leaf, true)) { this.far.add(m); n += m.count; faces += m.count * m.geometry.attributes.position.count / 3 }
    this.weight.far = { triangles: g.index!.count / 3 + faces, bytes: bytes(g) + n * 76, calls: this.far.children.length }
    for (const o of this.far.children) o.castShadow = o.receiveShadow = true
    this.group.add(this.far, this.near); this.near.visible = false
  }
  private instances(g: THREE.BufferGeometry, list: { at: number[]; hue: number[] }[], mat: THREE.Material, plain = false) {
    const n = list.reduce((s, p) => s + p.hue.length / 4, 0)
    if (!n) return []
    const mesh = new THREE.InstancedMesh(g, mat, n), hue = new Float32Array(n * 4), M = mesh.instanceMatrix.array
    let i = 0
    for (const { at, hue: h } of list) for (let k = 0; k < h.length / 4; k++, i++) {
      for (let c = 0; c < 4; c++) { for (let r = 0; r < 3; r++) M[i * 16 + c * 4 + r] = at[k * 12 + r * 4 + c]; M[i * 16 + c * 4 + 3] = +(c === 3) }
      if (plain) mesh.setColorAt(i, new THREE.Color(h[k * 4] * .8, h[k * 4 + 1] * .8, h[k * 4 + 2] * .8)); else hue.set(h.slice(k * 4, k * 4 + 4), i * 4)
    }
    if (!plain) g.setAttribute('hue', new THREE.InstancedBufferAttribute(hue, 4))
    mesh.computeBoundingSphere(); mesh.castShadow = mesh.receiveShadow = true
    return [mesh]
  }
  /** adds the pieces when the camera comes close for the first time */
  private detail() {
    const all = new Map<string, { at: number[]; hue: number[] }[]>(), { fit, near } = this.mats
    const kits = this.make(false), walls = pack(kits)
    for (const k of kits) for (const [name, p] of k.pieces) { const l = all.get(name); if (l) l.push(p); else all.set(name, [p]) }
    const wall = new THREE.Mesh(walls, near); wall.castShadow = wall.receiveShadow = true; this.near.add(wall)
    let triangles = walls.index!.count / 3, size = bytes(walls)
    for (const [name, list] of all) {
      const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(attributes(name))) g.setAttribute(k, a)
      const [m] = this.instances(g, list, fit)
      this.near.add(m); triangles += g.attributes.position.count / 3 * m.count; size += m.count * (64 + 16)
    }
    this.weight.near = { triangles, bytes: size, calls: this.near.children.length }
  }
  /** returns whether it had to build its details for this */
  show(close: boolean) {
    const build = close && !this.near.children.length
    if (build) this.detail()
    this.near.visible = close; this.far.visible = !close
    return build
  }
  /** where the camera cannot go; made when it first comes near */
  solid(ground: (x: number, z: number) => number) { const g = (this.far.children[0] as THREE.Mesh).geometry; return this.hull ??= new Solid(g.attributes.position.array, g.index!.array, ground) }
  /** forgets the details until they are needed again */
  drop() {
    for (const o of this.near.children as THREE.Mesh[]) forget(o)
    this.near.clear(); this.weight.near = { triangles: 0, bytes: 0, calls: 0 }
  }
  dispose() {
    this.drop()
    for (const o of this.far.children as THREE.Mesh[]) forget(o)
  }
}
/** memory taken by the shapes all pieces share */
export const sharedBytes = () => [...shared.values()].reduce((s, a) => s + Object.values(a).reduce((t, x) => t + x.array.byteLength, 0), 0)
