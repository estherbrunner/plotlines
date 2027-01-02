import * as THREE from 'three/webgpu'
import { mix, uniform, positionLocal, smoothstep as step } from 'three/tsl'
import { MapControls } from 'three/addons/controls/MapControls.js'
import type { LandData, Mesh } from './land-worker.ts'
import { CHUNK, CANOPY, leaves } from './land-view.ts'
import { WORLD, CITY, START } from './terrain.ts'
import { sunAt } from './climate.ts'
import { attributes, fitting, forget, plainTree } from './building-scene.ts'
import { BIRCH, FIR, KINDS, LEAVES, OAK } from './trees.ts'

/** stride of each level of detail of the ground, and from how far away it is used */
const LEVELS = [[1, 0], [2, 1600], [4, 3400], [8, 7000]]
/** trees are drawn within this distance from the camera */
const TREES_NEAR = 3200
/** rings of land beyond the map, metres out from its edge */
const APRON = [0, 150, 500, 1200, 3000, 7000, 15000, 40000, 90000]
const srgb = (c: readonly number[]) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace)

/** Close to the camera wild trees have leaves, in squares of so many metres: all of them up to the first distance, a few around a solid core up to the second. */
const PATCH = 100, LEAFY = 45, FULLER = 300
const SHAPES = Array.from({ length: KINDS }, (_, k) => k < FIR ? undefined : plainTree(k))
/** a block of trees: one mesh per kind, and the trees in the order they have there */
interface Wood { group: THREE.Group; far: (THREE.InstancedMesh | null)[]; slot: Int32Array; patches: Map<number, { trees: number[]; top: number; low: number; look: number; near?: THREE.Group }> }

export class LandScene {
  renderer: THREE.WebGPURenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; controls: MapControls
  sun = new THREE.DirectionalLight(0xffffff, 3.4); sky = new THREE.HemisphereLight(0xbcd4ec, 0x4a4234, .55)
  zenith = uniform(new THREE.Color(0x3a72bd)); horizon = uniform(new THREE.Color(0xd2e0ec))
  ground = new THREE.Group(); waters = new THREE.Group(); forest = new THREE.Group(); lines = new THREE.Group()
  land?: LandData; texture?: THREE.DataTexture
  treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }); leafMat = fitting()
  /** colour of each kind this month */
  tones = LEAVES.map(srgb)
  near = new Map<number, Wood>(); ring: number[] = []; apronMesh?: THREE.Mesh
  ray = new THREE.Raycaster(); dome: THREE.Mesh
  ice = new THREE.Color(0xdfe8ee); lakeBlue = new THREE.Color(0x2f5f6e); riverBlue = new THREE.Color(0x3d6d72)
  ready: Promise<void>
  /** says of a tree by its number whether it stands (1), has withered (2) or is gone (0); unset: all stand */
  standing?: (t: number) => 0 | 1 | 2
  /** how far above the ground the camera stays, in metres */
  low = 30
  /** runs before each picture */
  before?: () => void
  /** keeps the camera out of what stands on the land; returns how far away the nearest of it is */
  avoid?: (eye: THREE.Vector3) => number

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.sun.shadow.mapSize.set(4096, 4096)
    this.camera = new THREE.PerspectiveCamera(40, 1, 10, 200000)
    this.camera.position.set(0, 4500, 7000)
    this.controls = new MapControls(this.camera, canvas)
    Object.assign(this.controls, { enableDamping: true, dampingFactor: .08, maxPolarAngle: 1.42, minDistance: 120, maxDistance: 28000, zoomToCursor: true, keyPanSpeed: 40 })
    this.controls.listenToKeyEvents(canvas)
    // whoever takes the controls has the say
    for (const type of ['pointerdown', 'wheel', 'keydown']) canvas.addEventListener(type, () => { this.goal = undefined }, { passive: true })
    this.trackpad(canvas)
    // a dome around the camera, tone mapped like the land, so the haze at the horizon matches the fog
    const sky = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false })
    sky.colorNode = mix(this.horizon, this.zenith, step(0, .4, positionLocal.normalize().y))
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(150000, 32, 16), sky); this.dome.renderOrder = -1
    this.scene.fog = new THREE.Fog(0xd2e0ec, 8000, 38000)
    this.scene.background = new THREE.Color(0xd2e0ec)
    this.scene.add(this.dome, this.sun, this.sun.target, this.sky, this.ground, this.waters, this.forest, this.lines)
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!)
    this.ready = this.renderer.init().then(() => { this.resize(); this.renderer.setAnimationLoop(() => this.frame()) })
  }

  /**
   * Trackpads send swipes and pinches as wheel events, which the controls only use to zoom.
   * A sideways two-finger swipe turns the view, Option with an upward or downward swipe tilts it;
   * Safari also reports the two-finger twist and pinch as gestures; on touchscreens a twist of two fingers turns the view.
   */
  trackpad(canvas: HTMLCanvasElement) {
    canvas.addEventListener('wheel', e => {
      if (e.ctrlKey) return
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY)
      if (!sideways && !e.altKey) return
      e.preventDefault(); e.stopImmediatePropagation()
      if (sideways) this.orbit(e.deltaX * .004, 0)
      else this.orbit(0, e.deltaY * .003)
    }, { capture: true, passive: false })
    // on touchscreens: the angle between two fingers; pinching and dragging with two fingers stay with the controls
    const touches = new Map<number, [number, number]>()
    const angle = () => { const [a, b] = [...touches.values()]; return Math.atan2(b[1] - a[1], b[0] - a[0]) }
    let twist = 0
    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return
      touches.set(e.pointerId, [e.clientX, e.clientY])
      if (touches.size === 2) twist = angle()
    }, { capture: true })
    canvas.addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch' || !touches.has(e.pointerId)) return
      touches.set(e.pointerId, [e.clientX, e.clientY])
      if (touches.size !== 2) return
      const now = angle()
      let d = now - twist
      if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI
      twist = now
      // the land follows the fingers: a clockwise twist turns it clockwise
      this.orbit(d, 0)
    }, { capture: true })
    const lift = (e: PointerEvent) => { touches.delete(e.pointerId); if (touches.size === 2) twist = angle() }
    canvas.addEventListener('pointerup', lift, { capture: true }); canvas.addEventListener('pointercancel', lift, { capture: true })

    type Gesture = Event & { rotation: number; scale: number }
    let turn = 0, scale = 1
    canvas.addEventListener('gesturestart', e => { e.preventDefault(); turn = (e as Gesture).rotation; scale = (e as Gesture).scale })
    canvas.addEventListener('gesturechange', e => {
      e.preventDefault()
      // Safari on iPhone and iPad reports touch gestures too; there the touches above already turn, and the controls zoom
      if (touches.size) return
      const g = e as Gesture
      // the land follows the fingers: a clockwise twist turns it clockwise
      this.orbit((g.rotation - turn) * Math.PI / 180, 0, scale / g.scale)
      turn = g.rotation; scale = g.scale
    })
    canvas.addEventListener('gestureend', e => e.preventDefault())
  }

  /** turns the camera around the point it looks at, tilts it, and moves it closer or further by a factor */
  orbit(turn: number, tilt: number, zoom = 1) {
    const c = this.controls, offset = this.camera.position.clone().sub(c.target), s = new THREE.Spherical().setFromVector3(offset)
    s.theta += turn
    s.phi = clamp(s.phi + tilt, c.minPolarAngle + .01, c.maxPolarAngle)
    s.radius = clamp(s.radius * zoom, c.minDistance, c.maxDistance)
    this.camera.position.copy(c.target).add(offset.setFromSpherical(s))
    c.update()
  }

  /** where the camera is flying to, on the ground */
  goal: { x: number; z: number; far: number } | undefined
  /** flies over to a place without turning, and closer if it is far away */
  go(x: number, z: number) {
    const far = Math.min(this.camera.position.distanceTo(this.controls.target), 1100)
    this.goal = { x, z, far }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) this.fly(1)
  }
  fly(part: number) {
    const g = this.goal, c = this.camera.position, t = this.controls.target
    if (!g) return
    const offset = c.clone().sub(t), dx = g.x - t.x, dz = g.z - t.z, now = offset.length(), far = now + (g.far - now) * part
    t.x += dx * part; t.z += dz * part
    c.copy(t).add(offset.multiplyScalar(far / now))
    if (Math.hypot(dx, dz) < 2 && Math.abs(now - g.far) < 2 || part === 1) this.goal = undefined
  }

  resize() {
    const el = this.renderer.domElement.parentElement!, w = el.clientWidth, h = el.clientHeight
    this.renderer.setSize(w, h, false); this.camera.aspect = w / Math.max(1, h); this.camera.updateProjectionMatrix()
  }

  /** ground height at any point, on the two triangles drawn between four grid points */
  heightAt(x: number, z: number) {
    const l = this.land
    if (!l) return 0
    const n = l.n, fx = clamp((x + WORLD / 2) / l.cell, 0, n - 1.001), fz = clamp((z + WORLD / 2) / l.cell, 0, n - 1.001)
    const i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, h = l.height, c = j * n + i
    return a + b < 1 ? h[c] + (h[c + 1] - h[c]) * a + (h[c + n] - h[c]) * b : h[c + n + 1] + (h[c + n] - h[c + n + 1]) * (1 - a) + (h[c + 1] - h[c + n + 1]) * (1 - b)
  }

  frame() {
    this.fly(.08)
    this.controls.update()
    this.dome.position.copy(this.camera.position)
    const c = this.camera.position, t = this.controls.target
    const floor = Math.max(this.heightAt(c.x, c.z), 0) + this.low
    if (c.y < floor) c.y = floor
    const clear = this.avoid?.(c) ?? Infinity
    // the near plane follows the height above ground, or the depth buffer runs out of precision far away
    const near = Math.min(clamp((c.y - floor + this.low) / 8, this.low / 8, 400), Math.max(.7, clear / 1.5))
    if (Math.abs(near - this.camera.near) > this.camera.near * .1) { this.camera.near = near; this.camera.updateProjectionMatrix() }
    t.y += (Math.max(0, this.heightAt(t.x, t.z)) - t.y) * .15
    this.trees(); this.leafy(); this.before?.(); this.shade()
    this.renderer.render(this.scene, this.camera)
  }

  /** where the sun stands, seen from the ground */
  light = new THREE.Vector3(0, 1, 0); shaded = 0
  /** set when something that casts a shadow has changed */
  moved = true; private cast = 0; private spot = new THREE.Vector3()
  /** Shadows fall around what the camera looks at, as far as `shaded` metres away from it. They are drawn again only when that point has moved on or something was built. */
  shade() {
    const { sun, controls: { target: t }, camera } = this, d = camera.position.distanceTo(t), on = d < this.shaded
    if (!this.shaded) return
    sun.castShadow = true; sun.shadow.autoUpdate = false; sun.shadow.intensity = on ? 1 : 0
    // the first one early on, because the graphics card needs a moment to prepare
    if (!on && this.cast) return
    const half = 90 * 2 ** Math.ceil(Math.log2(Math.max(1, d * 1.3 / 90))), step = half / 8, c = sun.shadow.camera
    if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 4000 }); c.updateProjectionMatrix(); sun.shadow.normalBias = half / 1500; sun.shadow.bias = -half / 750 / 4000 }
    // more of the land in view lies behind that point than in front of it
    const x = t.x + (t.x - camera.position.x) * .25, z = t.z + (t.z - camera.position.z) * .25
    const at = [x, t.y, z].map(v => Math.round(v / step) * step) as [number, number, number], now = performance.now(), same = sun.target.position.equals(this.spot.set(...at)) && sun.shadow.camera.userData.half === half
    if (same && !(this.moved && now - this.cast > 250)) return
    sun.shadow.needsUpdate = true; sun.shadow.camera.userData.half = half; this.moved = false; this.cast = now
    sun.target.position.set(...at); sun.position.copy(sun.target.position).addScaledVector(this.light, 2000)
  }

  clear() {
    for (const g of [this.ground, this.waters, this.forest, this.lines]) {
      g.traverse(o => {
        const m = o as THREE.Mesh
        if (m.geometry && g !== this.forest) m.geometry.dispose()
        if (m.material && g !== this.forest) (m.material as THREE.Material).dispose()
      })
      g.clear()
    }
    for (const w of this.near.values()) this.clearWood(w)
    this.near.clear(); this.texture?.dispose()
  }

  show(l: LandData, month: number, first: boolean) {
    this.clear(); this.land = l
    const tex = this.texture = new THREE.DataTexture(l.colour, l.n, l.n, THREE.RGBAFormat, THREE.UnsignedByteType)
    Object.assign(tex, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true })
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .96, side: THREE.DoubleSide })
    const K = (l.n - 1) / CHUNK
    for (let cj = 0; cj < K; cj++) for (let ci = 0; ci < K; ci++) this.ground.add(this.chunk(l, ci, cj, mat))
    this.ground.add(this.apron(l))
    if (l.stats.sea > 0) {
      // the sea reaches the horizon; inland the land beyond the map covers it
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(240000, 240000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x24566e, roughness: .12, transparent: true, opacity: .88 }))
      this.waters.add(sea)
    }
    this.waters.add(this.water(l.lakes, this.lakeBlue), this.water(l.rivers, this.riverBlue))
    this.outline(CITY / 2, 0xffd84d); this.outline(START / 2, 0xffffff)
    this.paint(l.colour, month)
    if (first) { this.controls.target.set(0, this.heightAt(0, 0), 0); this.camera.position.set(0, this.heightAt(0, 0) + 4200, 6800) }
  }

  /** one block of ground with four levels of detail sharing its points, and skirts hiding the seams between levels */
  chunk(l: LandData, ci: number, cj: number, mat: THREE.Material) {
    const V = CHUNK + 1, n = l.n, h = l.height, cell = l.cell, count = V * V + 4 * V
    const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2)
    const put = (k: number, i: number, j: number, drop: number) => {
      const c = j * n + i, a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), d = Math.max(0, j - 1), e = Math.min(n - 1, j + 1)
      const gx = (h[j * n + b] - h[j * n + a]) / ((b - a) * cell), gz = (h[e * n + i] - h[d * n + i]) / ((e - d) * cell), len = Math.hypot(gx, 1, gz)
      pos.set([-WORLD / 2 + i * cell, h[c] - drop, -WORLD / 2 + j * cell], k * 3); nor.set([-gx / len, 1 / len, -gz / len], k * 3); uv.set([(i + .5) / n, (j + .5) / n], k * 2)
    }
    for (let vj = 0; vj < V; vj++) for (let vi = 0; vi < V; vi++) put(vj * V + vi, ci * CHUNK + vi, cj * CHUNK + vj, 0)
    const skirt = (side: number, k: number) => V * V + side * V + k
    for (let k = 0; k < V; k++) {
      put(skirt(0, k), ci * CHUNK + k, cj * CHUNK, 60); put(skirt(1, k), ci * CHUNK + k, cj * CHUNK + CHUNK, 60)
      put(skirt(2, k), ci * CHUNK, cj * CHUNK + k, 60); put(skirt(3, k), ci * CHUNK + CHUNK, cj * CHUNK + k, 60)
    }
    const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), uv: new THREE.BufferAttribute(uv, 2) }
    // distances are measured to the middle of the block, while its points count from the middle of the land
    const lod = new THREE.LOD(), mid = CHUNK / 2, x = -WORLD / 2 + (ci * CHUNK + mid) * cell, y = h[(cj * CHUNK + mid) * n + ci * CHUNK + mid], z = -WORLD / 2 + (cj * CHUNK + mid) * cell
    lod.position.set(x, y, z)
    for (const [s, far] of LEVELS) {
      const idx: number[] = []
      for (let vj = 0; vj < CHUNK; vj += s) for (let vi = 0; vi < CHUNK; vi += s) {
        const a = vj * V + vi, b = a + s, c = a + s * V, d = c + s
        idx.push(a, c, b, b, c, d)
      }
      for (let k = 0; k < CHUNK; k += s) {
        const edge = [[k, k + s], [CHUNK * V + k, CHUNK * V + k + s], [k * V, (k + s) * V], [k * V + CHUNK, (k + s) * V + CHUNK]]
        edge.forEach(([a, b], side) => idx.push(a, b, skirt(side, k), b, skirt(side, k + s), skirt(side, k)))
      }
      const g = new THREE.BufferGeometry()
      for (const [name, a] of Object.entries(attrs)) g.setAttribute(name, a)
      g.setIndex(idx); g.computeBoundingSphere()
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.position.set(-x, -y, -z); lod.addLevel(mesh, far)
    }
    return lod
  }

  /** the ground at some grid points has changed: moves them, and turns the light on their neighbours */
  reshape(points: Set<number>) {
    const l = this.land!, { n, cell, height: h } = l, K = (n - 1) / CHUNK, V = CHUNK + 1, touched = new Set<number>()
    const wide = new Set<number>()
    for (const c of points) for (const d of [0, 1, -1, n, -n]) if (c + d >= 0 && c + d < n * n) wide.add(c + d)
    for (const c of wide) {
      const i = c % n, j = c / n | 0, a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), d = Math.max(0, j - 1), e = Math.min(n - 1, j + 1)
      const gx = (h[j * n + b] - h[j * n + a]) / ((b - a) * cell), gz = (h[e * n + i] - h[d * n + i]) / ((e - d) * cell), len = Math.hypot(gx, 1, gz)
      for (let cj = Math.max(0, Math.ceil(j / CHUNK) - 1); cj <= Math.min(K - 1, j / CHUNK | 0); cj++) for (let ci = Math.max(0, Math.ceil(i / CHUNK) - 1); ci <= Math.min(K - 1, i / CHUNK | 0); ci++) {
        const k = cj * K + ci, g = (this.ground.children[k].children[0] as THREE.Mesh).geometry, q = (j - cj * CHUNK) * V + i - ci * CHUNK
        g.getAttribute('position').setY(q, h[c]); g.getAttribute('normal').setXYZ(q, -gx / len, 1 / len, -gz / len); touched.add(k)
      }
    }
    for (const k of touched) { const g = (this.ground.children[k].children[0] as THREE.Mesh).geometry; g.getAttribute('position').needsUpdate = true; g.getAttribute('normal').needsUpdate = true }
  }

  /** keeps these blocks of ground in full detail from afar: on a coarser one, a road along a slope would sink in here and there */
  sharpen(blocks: Set<number>) { for (const k of blocks) { const lod = this.ground.children[k] as THREE.LOD; for (const x of lod.levels) if (x.distance) x.distance += 9000 } }

  /** land beyond the map out to the horizon: the edge carried outwards, ever smoother and lower, in the blurred colours of the edge */
  apron(l: LandData) {
    const n = l.n, step = 16, ring: number[] = []
    for (let i = 0; i < n - 1; i += step) ring.push(i)
    for (let j = 0; j < n - 1; j += step) ring.push(j * n + n - 1)
    for (let i = n - 1; i > 0; i -= step) ring.push((n - 1) * n + i)
    for (let j = n - 1; j > 0; j -= step) ring.push(j * n)
    const P = ring.length, edge = ring.map(c => l.height[c])
    const wide = edge.map((_, k) => { let s = 0; for (let d = -10; d <= 10; d++) s += edge[(k + d + P) % P]; return s / 21 })
    const pos: number[] = [], idx: number[] = []
    for (const r of APRON) for (let k = 0; k < P; k++) {
      // straight out from each edge, diagonally from the corners
      const c = ring[k], i = c % n, j = c / n | 0, x = -WORLD / 2 + i * l.cell, z = -WORLD / 2 + j * l.cell
      const ox = i === 0 ? -1 : i === n - 1 ? 1 : 0, oz = j === 0 ? -1 : j === n - 1 ? 1 : 0
      let y = lerp(edge[k], wide[k], smoothstep(0, 4000, r))
      y = wide[k] < 1 ? Math.min(y, -3 - r * .01) : Math.max(6 * smoothstep(0, 2000, r), y * (1 - .85 * smoothstep(3000, 30000, r)))
      pos.push(x + ox * r, y, z + oz * r)
    }
    for (let a = 0; a < APRON.length - 1; a++) for (let k = 0; k < P; k++) {
      const p = a * P + k, q = a * P + (k + 1) % P
      idx.push(p, q, p + P, q, q + P, p + P)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3))
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere()
    this.ring = ring
    return this.apronMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96, side: THREE.DoubleSide }))
  }

  /** colours of the land beyond the map: the edge, blurred more the further out */
  apronColours(colour: Uint8Array) {
    const g = this.apronMesh?.geometry, ring = this.ring, P = ring.length
    if (!g) return
    const col = g.getAttribute('color') as THREE.BufferAttribute, c = new THREE.Color()
    APRON.forEach((r, a) => {
      const w = Math.round(Math.min(40, r / 600))
      for (let k = 0; k < P; k++) {
        let R = 0, G = 0, B = 0
        for (let d = -w; d <= w; d++) { const o = ring[(k + d + P) % P] * 4; R += colour[o]; G += colour[o + 1]; B += colour[o + 2] }
        const t = 2 * w + 1
        c.setRGB(R / t / 255, G / t / 255, B / t / 255, THREE.SRGBColorSpace); col.setXYZ(a * P + k, c.r, c.g, c.b)
      }
    })
    col.needsUpdate = true
  }

  water(m: Mesh, color: THREE.Color) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.pos.length).map((_, k) => k % 3 === 1 ? 1 : 0), 3))
    g.setIndex(new THREE.BufferAttribute(m.index, 1)); g.computeBoundingSphere()
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .1, transparent: true, opacity: .9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
  }

  /** a square around the middle, laid onto the ground */
  outline(r: number, color: number) {
    const pts: number[] = [], step = 12.5
    const corners = [[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]]
    for (let k = 0; k < 4; k++) {
      const [x0, z0] = corners[k], [x1, z1] = corners[k + 1], len = Math.hypot(x1 - x0, z1 - z0)
      for (let d = 0; d <= len; d += step) { const x = x0 + (x1 - x0) * d / len, z = z0 + (z1 - z0) * d / len; pts.push(x, Math.max(0, this.heightAt(x, z)) + 4, z) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.lines.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: .9 })))
  }

  /** new colours for another month: ground, leaves and the light */
  paint(colour: Uint8Array, m: number) {
    const l = this.land
    if (!l || !this.texture) return
    this.texture.image.data = colour; this.texture.needsUpdate = true; this.apronColours(colour)
    const floor = bandAt(l, l.stats.floor)
    const before = this.tones.map(c => c.getHex()).join(), now = leaves(floor.t, m)
    for (const k of [OAK, BIRCH]) this.tones[k].copy(srgb(now === CANOPY[1] ? LEAVES[k] : now))
    const snowy = Math.min(1, floor.snow[m] / 40), frozen = floor.t[m] < -3
    const [lakes, rivers] = this.waters.children.slice(-2) as THREE.Mesh[]
    ;(lakes.material as THREE.MeshStandardMaterial).color.copy(frozen ? this.ice : this.lakeBlue)
    ;(rivers.material as THREE.MeshStandardMaterial).color.copy(floor.t[m] < -8 ? this.ice : this.riverBlue)
    this.tones[FIR].copy(srgb(LEAVES[FIR])).lerp(new THREE.Color(0xf2f5fa), snowy * .35)
    if (this.tones.map(c => c.getHex()).join() !== before) for (const k of [...this.near.keys()]) this.replant(k)
    const s = sunAt(l.lat, m), d = new THREE.Vector3(Math.sin(s.bearing) * Math.cos(s.height), Math.sin(s.height), -Math.cos(s.bearing) * Math.cos(s.height))
    this.light.copy(d); this.sun.position.copy(d).multiplyScalar(20000); this.sun.target.position.set(0, 0, 0)
    const low = 1 - Math.min(1, s.height / .7)
    this.sun.color.setRGB(1, 1 - .12 * low, 1 - .3 * low); this.sun.intensity = 2.6 + 1.2 * Math.min(1, s.height / .6)
    const dry = l.climate === 'Hot desert' || l.climate === 'Semi-arid steppe'
    const hz = new THREE.Color(dry ? 0xdcd6c8 : 0xd2e0ec)
    this.horizon.value.copy(hz); (this.scene.fog as THREE.Fog).color.copy(hz); (this.scene.background as THREE.Color).copy(hz)
  }

  /** builds trees close to the camera, a few blocks per frame, and drops those far away */
  trees() {
    const l = this.land
    if (!l) return
    const K = (l.n - 1) / CHUNK, size = CHUNK * l.cell, c = this.camera.position
    let built = 0
    for (let k = 0; k < K * K; k++) {
      const x = -WORLD / 2 + (k % K + .5) * size, z = -WORLD / 2 + ((k / K | 0) + .5) * size
      const d = Math.hypot(x - c.x, this.heightAt(x, z) - c.y, z - c.z) - size * .7
      const have = this.near.get(k)
      if (d < TREES_NEAR && !have && built < 3) { this.near.set(k, this.block(l, k)); built++ }
      else if (d > TREES_NEAR * 1.25 && have) { this.clearWood(have); this.near.delete(k) }
    }
  }

  /** plants a block of trees anew, after some were felled or died */
  replant(k: number) {
    const have = this.near.get(k)
    if (!have || !this.land) return
    this.clearWood(have); this.near.set(k, this.block(this.land, k)); this.leafy(99)
  }

  private clearWood(w: Wood) {
    for (const p of w.patches.values()) this.bare(p)
    for (const m of w.far) m?.dispose()
    this.forest.remove(w.group)
  }
  private bare(p: { near?: THREE.Group }) { if (p.near) { for (const m of p.near.children) forget(m as THREE.Mesh); p.near.removeFromParent(); p.near = undefined } }

  /** where a tree stands, how large it is and which way it faces */
  private stand(l: LandData, t: number, to: THREE.Matrix4) {
    const o = t * 4, { data } = l.trees, ht = data[o + 3], turn = (t * 2654435761 >>> 0) / 4294967296, c = Math.cos(turn * 6.283) * ht, s = Math.sin(turn * 6.283) * ht
    // no two are quite as wide
    const w = .88 + .3 * ((t * 7919 >>> 0) % 1000) / 1000
    return to.set(c * w, 0, s * w, data[o], 0, ht, 0, this.heightAt(data[o], data[o + 2]) - .2, -s * w, 0, c * w, data[o + 2], 0, 0, 0, 1)
  }
  private tone(l: LandData, t: number, withered: boolean, to: THREE.Color) {
    const v = .8 + .36 * ((t * 40503 >>> 0) % 1000) / 1000, warm = ((t * 7331 >>> 0) % 1000) / 1000, c = this.tones[l.trees.kind[t]]
    return withered ? to.setRGB(c.r * v * 3, c.g * v * 1.5, c.b * v * 1.1) : to.setRGB(c.r * v * (.88 + .3 * warm), c.g * v, c.b * v * .95)
  }

  block(l: LandData, k: number): Wood {
    this.moved = true
    const group = new THREE.Group(), state = this.standing ?? (() => 1), { data, kind, start } = l.trees, m = new THREE.Matrix4(), col = new THREE.Color(), patches: Wood['patches'] = new Map()
    const counts = new Array<number>(KINDS).fill(0), fill = new Array<number>(KINDS).fill(0), slot = new Int32Array(start[k + 1] - start[k]).fill(-1)
    for (let t = start[k]; t < start[k + 1]; t++) if (state(t)) counts[kind[t]]++
    const far = SHAPES.map((s, sp) => s && counts[sp] ? new THREE.InstancedMesh(s, this.treeMat, counts[sp]) : null)
    for (let t = start[k]; t < start[k + 1]; t++) {
      const now = state(t)
      if (!now) continue
      const sp = kind[t], i = slot[t - start[k]] = fill[sp]++, x = data[t * 4], z = data[t * 4 + 2], at = Math.floor(z / PATCH) * 4096 + Math.floor(x / PATCH)
      far[sp]!.setMatrixAt(i, this.stand(l, t, m)); far[sp]!.setColorAt(i, this.tone(l, t, now === 2, col).multiplyScalar(.8))
      const y = m.elements[13], p = patches.get(at)
      if (p) { p.trees.push(t); p.low = Math.min(p.low, y); p.top = Math.max(p.top, y + m.elements[5]) } else patches.set(at, { trees: [t], low: y, top: y + m.elements[5], look: 2 })
    }
    for (const mesh of far) if (mesh) { mesh.computeBoundingSphere(); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh) }
    this.forest.add(group)
    return { group, far, slot, patches }
  }

  /** Gives the trees around the camera their leaves, a few squares per picture, and hides the plain ones there. */
  private leafy(most = 2) {
    const l = this.land
    if (!l) return
    const c = this.camera.position, K = (l.n - 1) / CHUNK, size = CHUNK * l.cell, off = (v: number, a: number, b: number) => Math.max(a - v, 0, v - b), due: [number, number, number, number][] = []
    for (const [k, w] of this.near) {
      const x = -WORLD / 2 + k % K * size, z = -WORLD / 2 + (k / K | 0) * size, out = Math.hypot(off(c.x, x, x + size), off(c.z, z, z + size))
      if (out > FULLER * 1.5) { if (out < FULLER * 1.5 + size) for (const [at, p] of w.patches) if (p.look < 2) due.push([0, k, at, 2]); continue }
      for (const [at, p] of w.patches) {
        const px = ((at + 2048 & 4095) - 2048) * PATCH, pz = Math.round((at - ((at + 2048 & 4095) - 2048)) / 4096) * PATCH, d = Math.hypot(off(c.x, px, px + PATCH), off(c.y, p.low, p.top), off(c.z, pz, pz + PATCH))
        // it stays as it is a little beyond the distance where it changed
        const look = d < LEAFY * (p.look ? 1 : 1.3) ? 0 : d < FULLER * (p.look < 2 ? 1.15 : 1) ? 1 : 2
        if (look !== p.look) due.push([d, k, at, look])
      }
    }
    due.sort((a, b) => a[0] - b[0])
    const m = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0), col = new THREE.Color(), state = this.standing ?? (() => 1)
    for (const [, k, at, look] of due.slice(0, most)) {
      const w = this.near.get(k)!, p = w.patches.get(at)!, first = l.trees.start[k], was = p.look
      this.bare(p); p.look = look; this.moved = true
      if ((was === 2) !== (look === 2)) for (const t of p.trees) { const mesh = w.far[l.trees.kind[t]]!; mesh.setMatrixAt(w.slot[t - first], look === 2 ? this.stand(l, t, m) : none); mesh.instanceMatrix.needsUpdate = true }
      if (look === 2) continue
      const near = p.near = new THREE.Group(), kinds = new Map<number, number[]>()
      for (const t of p.trees) { const s = l.trees.kind[t], list = kinds.get(s); if (list) list.push(t); else kinds.set(s, [t]) }
      for (const [s, list] of kinds) {
        const g = new THREE.BufferGeometry(), hue = new Float32Array(list.length * 4), mesh = new THREE.InstancedMesh(g, this.leafMat, list.length)
        for (const [name, a] of Object.entries(attributes(`tree:${s}:${look}`))) g.setAttribute(name, a)
        list.forEach((t, i) => { mesh.setMatrixAt(i, this.stand(l, t, m)); this.tone(l, t, state(t) === 2, col); hue.set([col.r, col.g, col.b, (t * 57 & 1023) / 1024], i * 4) })
        g.setAttribute('hue', new THREE.InstancedBufferAttribute(hue, 4)); mesh.computeBoundingSphere(); mesh.castShadow = mesh.receiveShadow = true; near.add(mesh)
      }
      w.group.add(near)
    }
  }

  /** the point of land under the pointer, if any */
  pick(x: number, y: number): THREE.Vector3 | null {
    const r = this.renderer.domElement.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1), this.camera)
    const hit = this.ray.intersectObjects(this.ground.children, true)[0]
    return hit ? hit.point : null
  }
}

const clamp = (x: number, a: number, b: number) => x < a ? a : x > b ? b : x
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const bandAt = (l: LandData, z: number) => l.bands[clamp(Math.round((z - l.bands[0].z) / (l.bands[1].z - l.bands[0].z)), 0, l.bands.length - 1)]
