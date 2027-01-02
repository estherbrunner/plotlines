import * as THREE from 'three/webgpu'
import { MapControls } from 'three/addons/controls/MapControls.js'
import { Block, horizon, sharedBytes, zenith } from './building-scene.ts'
import { ASPHALT, Kit, PLAIN, rgb, type V3 } from './kit.ts'
import { PATTERNS, defaults, raise, type PatternId, type Site } from './patterns.ts'
import { unit } from './rng.ts'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const num = (x: number, d = 0) => x.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d })
const value = (id: string) => +$<HTMLInputElement>(id).value

const canvas = $<HTMLCanvasElement>('view'), renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: new URLSearchParams(location.search).has('webgl') })
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 1, 9000), controls = new MapControls(camera, canvas)
Object.assign(controls, { enableDamping: true, dampingFactor: .1, maxPolarAngle: 1.52, minDistance: 8, maxDistance: 4000, zoomToCursor: true }); controls.listenToKeyEvents(canvas)
const sun = new THREE.DirectionalLight(0xffffff, 3.6), sky = new THREE.HemisphereLight(0xc4d9f0, 0x6b6455, 1.25), SHADOW = 150
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.00014; sun.shadow.normalBias = .06
Object.assign(sun.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 1, far: 900 })
scene.background = new THREE.Color(0xcfdeea); scene.fog = new THREE.Fog(0xcfdeea, 1200, 6000); scene.add(sun, sun.target, sky)
const table = new THREE.Mesh(new THREE.CircleGeometry(9000, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa9a598, roughness: 1 })); table.receiveShadow = true; scene.add(table)

/** how close the camera has to be for a block to show its details */
const CLOSE = 220
const settings = Object.fromEntries(Object.keys(PATTERNS).map(id => [id, defaults(id as PatternId)])) as Record<PatternId, Record<string, number>>
let blocks: Block[] = [], rows = new Map<PatternId, Block[]>(), book = true

interface Case { label: string; walk?: number; wide: number; deep: number; share: number; floors: number; /** rise per metre towards the back and to the right */ back?: number; right?: number; /** how far the back is shifted sideways */ skew?: number; shop?: boolean; trade?: Site['trade']; /** which part of a public building */ part?: number; of?: number; /** 1 for the usual one of its kind */ size?: number }
const PUBLIC = new Set<PatternId>(['school', 'university', 'hospital', 'police', 'fire', 'court', 'prison', 'hall', 'park', 'works', 'depot', 'landmark'])
const CASES: Record<PatternId, Case[]> = {
  house: [
    { label: 'Ordinary plot', wide: 23, deep: 32, share: .17, floors: 2 }, { label: 'Narrow', wide: 10, deep: 32, share: .27, floors: 2 }, { label: 'Wide: a terrace', wide: 36, deep: 30, share: .32, floors: 2 },
    { label: 'Rises to the back', wide: 23, deep: 32, share: .17, floors: 1, back: .27 }, { label: 'Falls to the back', wide: 23, deep: 32, share: .17, floors: 2, back: -.25 }, { label: 'Slopes sideways', wide: 24, deep: 30, share: .18, floors: 2, right: .2 }, { label: 'Slanting', wide: 24, deep: 30, share: .17, floors: 1, skew: 10 },
    { label: 'High above the street', wide: 17, deep: 36, share: .22, floors: 2, back: .42 }, { label: 'A row above the street', wide: 34, deep: 36, share: .3, floors: 2, back: .42, right: .05 }, { label: 'A row along a slope', wide: 50, deep: 32, share: .3, floors: 2, right: .1 }, { label: 'A row on a steep slope', wide: 40, deep: 32, share: .3, floors: 2, right: -.16, back: .12 },
  ],
  flats: [
    { label: 'Ordinary plot', wide: 27, deep: 38, share: .3, floors: 4 }, { label: 'Narrow, between neighbours', wide: 12, deep: 28, share: .4, floors: 5 }, { label: 'Deep: with a wing', wide: 30, deep: 42, share: .6, floors: 6 },
    { label: 'Ten floors', wide: 32, deep: 36, share: .32, floors: 10 }, { label: 'Slopes sideways', wide: 27, deep: 34, share: .33, floors: 4, right: .1 }, { label: 'Falls to the back', wide: 25, deep: 34, share: .33, floors: 5, back: -.2 }, { label: 'Slanting', wide: 27, deep: 34, share: .33, floors: 3, skew: 9 },
    { label: 'Hillside: garage below', wide: 40, deep: 46, share: .35, floors: 3, back: .2 }, { label: 'Level: a yard and a wing', wide: 44, deep: 50, share: .42, floors: 3 }, { label: 'Long, along a slope: sections', wide: 58, deep: 46, share: .36, floors: 6, right: .12 }, { label: 'Along a steep slope', wide: 62, deep: 44, share: .32, floors: 4, right: -.17, back: .05 }, { label: 'A long wing', wide: 32, deep: 88, share: .5, floors: 6 }, { label: 'A long wing downhill', wide: 32, deep: 88, share: .5, floors: 4, back: -.13 }, { label: 'Sections with a garage', wide: 62, deep: 44, share: .3, floors: 5, right: .12, back: .12, shop: false }, { label: 'Above the street', wide: 34, deep: 42, share: .33, floors: 3, back: .1, right: .06 },
  ],
  office: [
    { label: 'Offices above shops', wide: 28, deep: 38, share: .45, floors: 6, shop: true }, { label: 'Between neighbours', wide: 15, deep: 28, share: .55, floors: 5, shop: true }, { label: 'Head office', wide: 40, deep: 46, share: .5, floors: 8 },
    { label: 'Research', wide: 36, deep: 44, share: .45, floors: 4, trade: 'lab' }, { label: 'Workshops on many floors', wide: 32, deep: 40, share: .45, floors: 4, trade: 'works' }, { label: 'Along a slope', wide: 56, deep: 44, share: .4, floors: 6, right: .13, shop: true }, { label: 'Falls to the back', wide: 28, deep: 38, share: .45, floors: 5, back: -.17 },
    { label: 'A long wing downhill', wide: 34, deep: 84, share: .5, floors: 4, back: -.12 }, { label: 'Tower', wide: 34, deep: 38, share: .45, floors: 14 },
  ],
  store: [
    { label: 'Corner shop', wide: 16, deep: 26, share: .4, floors: 1 }, { label: 'Shop on two floors', wide: 22, deep: 28, share: .45, floors: 2 }, { label: 'Supermarket', wide: 58, deep: 60, share: .42, floors: 1 }, { label: 'Supermarket with parking', wide: 74, deep: 42, share: .42, floors: 1, right: .02 }, { label: 'Department store', wide: 44, deep: 48, share: .5, floors: 2 }, { label: 'On a slope', wide: 40, deep: 46, share: .42, floors: 1, back: .1, right: .05 },
  ],
  hotel: [
    { label: 'Inn', wide: 24, deep: 36, share: .35, floors: 2 }, { label: 'Hotel', wide: 32, deep: 42, share: .45, floors: 5 }, { label: 'Hotel on a slope', wide: 50, deep: 44, share: .4, floors: 5, right: .13 }, { label: 'Hotel without a garden', wide: 28, deep: 22, share: .7, floors: 6 }, { label: 'Hotel on a large plot', wide: 48, deep: 60, share: .2, floors: 4, back: .05 },
  ],
  factory: [
    { label: 'Ordinary plot', wide: 72, deep: 82, share: .36, floors: 1 }, { label: 'Small', wide: 34, deep: 46, share: .4, floors: 1 }, { label: 'Deep', wide: 48, deep: 96, share: .45, floors: 1 }, { label: 'Two floors, sloping', wide: 60, deep: 70, share: .4, floors: 2, right: .06 }, { label: 'Slanting', wide: 62, deep: 74, share: .4, floors: 1, skew: 20 }, { label: 'Yard behind, little room beside', wide: 38, deep: 80, share: .55, floors: 1 }, { label: 'No way past', wide: 15, deep: 60, share: .6, floors: 1 },
  ],
  school: [
    { label: 'Primary school', wide: 71, deep: 71, share: .75, floors: 2, trade: 'primary' }, { label: 'Primary school, small plot', wide: 24, deep: 36, share: .75, floors: 4, trade: 'primary' }, { label: 'Gym on a plot of its own', wide: 34, deep: 40, share: .75, floors: 2, trade: 'primary', part: 1, of: 4 }, { label: 'Playground', wide: 26, deep: 38, share: .75, floors: 2, trade: 'primary', part: 2, of: 4 },
    { label: 'Secondary school', wide: 127, deep: 89, share: .75, floors: 3, trade: 'secondary' }, { label: 'Sports ground', wide: 52, deep: 60, share: .75, floors: 3, trade: 'secondary', part: 3, of: 5 }, { label: 'Secondary school on a slope', wide: 70, deep: 60, share: .75, floors: 4, trade: 'secondary', right: .1 },
    { label: 'Vocational school', wide: 55, deep: 55, share: .75, floors: 4, trade: 'vocational' }, { label: 'Workshops', wide: 44, deep: 46, share: .75, floors: 4, trade: 'vocational', part: 1, of: 3 },
  ],
  university: [
    { label: 'University', wide: 90, deep: 42, share: .75, floors: 5 }, { label: 'Campus', wide: 150, deep: 100, share: .75, floors: 4 }, { label: 'Library', wide: 40, deep: 44, share: .75, floors: 5, part: 1, of: 5 }, { label: 'Institute', wide: 30, deep: 42, share: .75, floors: 5, part: 2, of: 5 }, { label: 'Park', wide: 40, deep: 44, share: .75, floors: 5, part: 3, of: 5 },
  ],
  hospital: [
    { label: 'Clinic', wide: 73, deep: 51, share: .75, floors: 5 }, { label: 'University hospital', wide: 207, deep: 145, share: .75, floors: 8 }, { label: 'Clinic on a slope', wide: 80, deep: 60, share: .75, floors: 5, right: .09 }, { label: 'Another wing', wide: 34, deep: 46, share: .75, floors: 7, part: 1, of: 6 }, { label: 'Car park', wide: 36, deep: 46, share: .75, floors: 7, part: 5, of: 6 },
  ],
  police: [ { label: 'Police', wide: 60, deep: 42, share: .75, floors: 2 }, { label: 'Police post', wide: 24, deep: 18, share: .75, floors: 4 }, { label: 'Yard', wide: 20, deep: 36, share: .75, floors: 3, part: 1, of: 2 } ],
  fire: [ { label: 'Fire station', wide: 60, deep: 42, share: .75, floors: 2 }, { label: 'Fire station, small plot', wide: 22, deep: 32, share: .75, floors: 3 }, { label: 'Yard', wide: 16, deep: 42, share: .75, floors: 2, part: 1, of: 2 }, { label: 'Fire station on a slope', wide: 44, deep: 42, share: .75, floors: 2, right: .07 } ],
  court: [ { label: 'Court', wide: 48, deep: 42, share: .75, floors: 3 }, { label: 'Court, small plot', wide: 22, deep: 30, share: .75, floors: 5 }, { label: 'Court on a slope', wide: 44, deep: 40, share: .75, floors: 4, back: .12 } ],
  hall: [ { label: 'Town hall', wide: 52, deep: 44, share: .75, floors: 3 }, { label: 'Small town hall', wide: 24, deep: 32, share: .75, floors: 3 }, { label: 'City hall', wide: 95, deep: 80, share: .75, floors: 6, size: 5 }, { label: 'Town hall on a slope', wide: 46, deep: 42, share: .75, floors: 4, back: .12 }, { label: 'District office', wide: 44, deep: 42, share: .75, floors: 5, trade: 'branch' }, { label: 'Large district office', wide: 90, deep: 70, share: .75, floors: 8, trade: 'branch' } ],
  park: [
    { label: 'Pocket park', wide: 30, deep: 38, share: .75, floors: 1, size: .4 }, { label: 'Pocket park, small plot', wide: 14, deep: 30, share: .75, floors: 1, size: .4, part: 1, of: 2 }, { label: 'Fountain', wide: 34, deep: 42, share: .75, floors: 1, part: 2, of: 6 }, { label: 'Playground in a park', wide: 34, deep: 42, share: .75, floors: 1, part: 1, of: 6 }, { label: 'Pond', wide: 40, deep: 46, share: .75, floors: 1, part: 0, of: 6 }, { label: 'Meadow', wide: 34, deep: 42, share: .75, floors: 1, part: 3, of: 6 },
    { label: 'Neighbourhood park', wide: 150, deep: 110, share: .75, floors: 1 }, { label: 'City park', wide: 260, deep: 200, share: .75, floors: 1, size: 2 }, { label: 'Riverside walk', wide: 42, deep: 9, share: .75, floors: 1, part: 1, of: 9, walk: 2 }, { label: 'Riverside walk, wide', wide: 42, deep: 25, share: .75, floors: 1, part: 0, of: 9, walk: 2 }, { label: 'Beach promenade', wide: 42, deep: 25, share: .75, floors: 1, part: 1, of: 9, walk: 4 }, { label: 'Park on a slope', wide: 90, deep: 70, share: .75, floors: 1, back: .1, right: .04 },
  ],
  works: [
    { label: 'Well and pump', wide: 50, deep: 52, trade: 'well' }, { label: 'Waterworks', wide: 110, deep: 92, trade: 'waterworks' }, { label: 'Large waterworks', wide: 165, deep: 125, trade: 'lake' }, { label: 'Waterworks on a slope', wide: 100, deep: 90, trade: 'waterworks', back: .08, right: .04 },
    { label: 'Coal plant', wide: 235, deep: 170, trade: 'coal' }, { label: 'Gas plant', wide: 165, deep: 120, trade: 'gas' }, { label: 'Solar and storage plant', wide: 290, deep: 205, trade: 'solar', back: .05, right: .05 },
    { label: 'Landfill', wide: 260, deep: 190, trade: 'landfill', back: .04 }, { label: 'Waste incinerator', wide: 165, deep: 120, trade: 'incinerator' }, { label: 'Recycling and heating plant', wide: 200, deep: 150, trade: 'recycling' },
    { label: 'Settling ponds', wide: 260, deep: 190, trade: 'ponds', right: .03 }, { label: 'Sewage works', wide: 150, deep: 107, trade: 'sewage' }, { label: 'Biological sewage works', wide: 185, deep: 135, trade: 'biological', back: .06 }, { label: 'Tanks on a plot of their own', wide: 34, deep: 42, trade: 'sewage', part: 1, of: 4 },
  ].map(c => ({ share: .75, floors: 1, ...c } as Case)),
  depot: [{ label: 'Bus depot', wide: 66, deep: 48, share: .75, floors: 1 }, { label: 'Bus depot, narrow', wide: 34, deep: 90, share: .75, floors: 1, right: .05 }, { label: 'More buses', wide: 26, deep: 40, share: .75, floors: 1, part: 1, of: 4 }],
  landmark: [
    { label: 'City museum', wide: 100, deep: 80, trade: 'museum' }, { label: 'Botanical garden', wide: 250, deep: 190, trade: 'garden' }, { label: 'Concert hall', wide: 105, deep: 76, trade: 'concert' }, { label: 'Observation tower', wide: 76, deep: 62, trade: 'tower' }, { label: 'Aquarium', wide: 95, deep: 82, trade: 'aquarium' }, { label: 'Stadium', wide: 240, deep: 170, trade: 'stadium' }, { label: 'Opera house', wide: 95, deep: 110, trade: 'opera' }, { label: 'Grand exhibition hall', wide: 250, deep: 190, trade: 'fair' },
    { label: 'Concert hall, small plot', wide: 50, deep: 46, trade: 'concert' }, { label: 'Stadium, small plot', wide: 120, deep: 90, trade: 'stadium' }, { label: 'Museum on a slope', wide: 80, deep: 62, trade: 'museum', back: .08 }, { label: 'Opera house, small plot', wide: 40, deep: 50, trade: 'opera' },
  ].map(c => ({ share: .75, floors: 1, ...c } as Case)),
  prison: [ { label: 'Prison', wide: 93, deep: 65, share: .75, floors: 3 }, { label: 'Large prison', wide: 150, deep: 95, share: .75, floors: 4 }, { label: 'Long plot', wide: 111, deep: 42, share: .75, floors: 4 } ],
}
const noon = (): [number, number] => { const a = value('sun') * Math.PI / 180; return [Math.sin(a), Math.cos(a)] }

/** a piece of model landscape under a plot: its edges, and the street in front of it */
const tray = (site: Site) => {
  const k = new Kit(), { poly: p, height } = site, S = 8.5, floor = -1.5, street = rgb(0x5b5d61), edge = rgb(0x8c7a62), at = (x: number, z: number, y = height(x, z)): V3 => [x, y, z]
  const z0 = p[1], z1 = z0 + S, line = [[p[0], z0], [p[2], z0], [p[4], p[5]], [p[6], p[7]]], h = (x: number) => height(x, z0) - .06
  k.flat([at(p[0], z1, h(p[0])), at(p[2], z1, h(p[2])), at(p[2], z0, h(p[2])), at(p[0], z0, h(p[0]))], ASPHALT, street)
  for (let x = p[0] + 1; x < p[2] - 2; x += 5) k.flat([at(x, z1 - 4.1, h(x) + .03), at(x + 2.4, z1 - 4.1, h(x + 2.4) + .03), at(x + 2.4, z1 - 4.25, h(x + 2.4) + .03), at(x, z1 - 4.25, h(x) + .03)], PLAIN, rgb(0xe8e6df))
  const wall = (a: V3, b: V3) => k.flat([[a[0], floor, a[2]], [b[0], floor, b[2]], b, a], PLAIN, edge)
  wall(at(p[0], z1, h(p[0])), at(p[2], z1, h(p[2]))); wall(at(p[2], z1, h(p[2])), at(p[2], z0, h(p[2]))); wall(at(p[0], z0, h(p[0])), at(p[0], z1, h(p[0])))
  for (let i = 1; i < 4; i++) { const [a, b] = [line[i], line[(i + 1) % 4]]; wall(at(a[0], a[1]), at(b[0], b[1])) }
  return k
}

const showRow = (id: PatternId) => {
  for (const b of rows.get(id) ?? []) { scene.remove(b.group); b.dispose() }
  const list = CASES[id], gap = 9, width = list.reduce((s, c) => s + c.wide + gap, -gap), front = { hotel: 320, store: 255, office: 175, house: 75, flats: 10, factory: -95, school: -225, university: -345, hospital: -475, police: -650, fire: -720, court: -790, prison: -860, hall: -985, park: -1135, landmark: -1400, depot: -1620, works: -1760 }[id]
  let x = -width / 2
  const made = list.map((c, i) => {
    const x0 = x, s = c.skew ?? 0, low = Math.min(0, c.deep * (c.back ?? 0)) - c.wide / 2 * Math.abs(c.right ?? 0) - Math.abs(s * (c.right ?? 0)), site: Site = {
      poly: [x0, front, x0 + c.wide, front, x0 + c.wide + s, front - c.deep, x0 + s, front - c.deep], share: c.share, floors: c.floors, seed: value('seed') * 100 + i, sun: noon(), shop: c.shop, trade: c.trade, civic: PUBLIC.has(id) ? { part: c.part ?? 0, of: c.of ?? 1, size: c.size ?? 1, walk: c.walk, seed: value('seed') * 100 + i } : undefined,
      height: (X, Z) => -low + (front - Math.min(Z, front)) * (c.back ?? 0) + (X - x0 - c.wide / 2) * (c.right ?? 0),
    }
    x += c.wide + gap + s
    return new Block(far => [...raise(id, site, settings[id], far), tray(site)])
  })
  for (const b of made) scene.add(b.group)
  rows.set(id, made); blocks = [...rows.values()].flat()
}

/** blocks still to be built, nearest to the middle first: a few with every picture */
let waiting: ((far: boolean) => Kit[])[] = [], asked = 0, began = 0
const build = (budget: number) => {
  const t = performance.now()
  if (!waiting.length) return
  while (waiting.length && performance.now() - t < budget) { const b = new Block(waiting.shift()!); blocks.push(b); scene.add(b.group) }
  $('status').textContent = waiting.length ? `Building… ${num(100 * (1 - waiting.length / asked))}%` : `Built in ${num((performance.now() - began) / 1000, 1)} s`
}

const hill = (x: number, z: number) => 5 * Math.sin(x / 210) * Math.cos(z / 170) + 9 * Math.sin((x + z) / 620)
const LONG = 176, TWO = 68, WAY = 11
/** Streets around blocks of plots back to back: flats in the middle, homes around them, factories to one side. */
const district = (plots: number) => {
  const cells: [number, number][] = [], n = Math.ceil(Math.sqrt(plots / 14 * 2.4)) + 3
  for (let i = -n; i <= n; i++) for (let j = -n * 3; j <= n * 3; j++) cells.push([i, j])
  const X = LONG + WAY, Z = TWO + WAY; cells.sort((a, b) => Math.hypot(a[0] * X, a[1] * Z) - Math.hypot(b[0] * X, b[1] * Z))
  const s = noon(), draw = value('seed'), reach = Math.sqrt(plots / 14 * X * Z / Math.PI)
  let left = plots
  for (const [i, j] of cells) {
    if (left <= 0) break
    const cx = i * X, cz = j * Z, far = Math.hypot(cx, cz) / reach, id: 'house' | 'flats' | 'factory' = cx < -reach * .3 && Math.abs(cz) < reach * .45 && far > .35 ? 'factory' : far < .42 + .1 * unit(i, j, draw, 4) ? 'flats' : 'house', per = { house: 8, flats: 7, factory: 3 }[id], sides = id === 'factory' ? 1 : 2
    left -= per * sides
    const make = (coarse: boolean) => {
      const kits: Kit[] = [streets(cx, cz)], x0 = cx - LONG / 2
      for (let q = 0; q < sides; q++) {
        const cuts = Array.from({ length: per + 1 }, (_, k) => x0 + LONG * (k + (k && k < per ? .35 * (unit(i * 100 + k, j, q, draw) - .5) : 0)) / per), way = q ? -1 : 1, z0 = cz + way * TWO / 2, z1 = sides === 1 ? cz - TWO / 2 : cz
        for (let k = 0; k < per; k++) {
          const [a, b] = q ? [cuts[k + 1], cuts[k]] : [cuts[k], cuts[k + 1]], seed = (i + 50) * 100000 + (j + 200) * 100 + q * 20 + k + draw * 7e6, r = unit(seed, 1, 2, 3)
          kits.push(...raise(id, { poly: [a, z0, b, z0, b, z1, a, z1], share: { house: .16 + .12 * r, flats: .3 + .2 * r, factory: .4 + .1 * r }[id], floors: id === 'house' ? 1 + +(r > .3) + +(r > .93) : id === 'flats' ? 3 + (r * 4 | 0) + (far < .15 ? 3 : 0) : 1, seed, sun: s, height: hill }, settings[id], coarse))
        }
      }
      return kits
    }
    waiting.push(make)
  }
}
const streets = (cx: number, cz: number) => {
  const k = new Kit(), a = LONG / 2, b = TWO / 2, w = WAY / 2, tar = rgb(0x5b5d61)
  const strip = (x0: number, z0: number, x1: number, z1: number) => { const n = Math.ceil((x1 - x0) / 12), m = Math.ceil((z1 - z0) / 12); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = (u: number, v: number): V3 => { const x = x0 + (x1 - x0) * u / n, z = z0 + (z1 - z0) * v / m; return [x, hill(x, z) - .03, z] }; k.flat([p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)], ASPHALT, tar) } }
  k.oy = 0; strip(cx - a - w, cz + b, cx + a + w, cz + b + w); strip(cx - a - w, cz - b - w, cx + a + w, cz - b); strip(cx - a - w, cz - b, cx - a, cz + b); strip(cx + a, cz - b, cx + a + w, cz + b)
  return k
}
const go = (x: number, y: number, z: number, away: number) => { controls.target.set(x, y, z); camera.position.set(x + away * .28, y + away * .42, z + away * .86); controls.update() }
const show = () => {
  for (const b of blocks) { scene.remove(b.group); b.dispose() }
  blocks = []; waiting = []; rows = new Map(); book = $<HTMLSelectElement>('what').value === 'book'
  const t = performance.now()
  $('labels').hidden = !book; table.position.y = book ? -1.5 : -40
  if (book) { for (const id of Object.keys(PATTERNS) as PatternId[]) showRow(id); label() } else { district(value('what')); asked = waiting.length; began = t; return }
  $('status').textContent = `Built in ${num((performance.now() - t) / 1000, 1)} s`
}
const label = () => $('labels').replaceChildren(...(Object.keys(PATTERNS) as PatternId[]).flatMap(id => CASES[id].map((c, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = c.label
  b.onclick = () => { const at = rows.get(id)![i]; go(at.middle.x, 3, at.middle.z + 4, at.radius * 2.6); $<HTMLSelectElement>('pattern').value = id; sliders() }
  b.dataset.at = `${id}/${i}`
  return b
})))

const light = () => {
  const t = value('time'), a = value('sun') * Math.PI / 180 - (t - 13) * 15 * Math.PI / 180, h = Math.max(.06, Math.sin((t - 5.5) / 15 * Math.PI) * .95), low = 1 - Math.min(1, h * 1.6)
  sun.userData.dir = new THREE.Vector3(Math.sin(a) * Math.sqrt(1 - h * h), h, Math.cos(a) * Math.sqrt(1 - h * h))
  sun.color.setRGB(1, 1 - .25 * low, 1 - .55 * low); sun.intensity = 1.6 + 2.4 * Math.min(1, h * 1.5); sky.intensity = .7 + .65 * Math.min(1, h * 1.5)
  horizon.value.setRGB(.66 + .2 * low, .75 - .05 * low, .85 - .25 * low); zenith.value.set(0x3f78b8).multiplyScalar(.6 + .4 * Math.min(1, h * 2))
  $('o-time').textContent = `${t | 0}:${String(t % 1 * 60).padStart(2, '0')}`; $('o-seed').textContent = `number ${value('seed')}`
}

const sliders = () => {
  const id = $<HTMLSelectElement>('pattern').value as PatternId
  $('params').replaceChildren(...PATTERNS[id].params.map(p => {
    const l = document.createElement('label'), s = document.createElement('span'), o = document.createElement('output'), i = document.createElement('input'), tell = () => { o.textContent = `${settings[id][p.key]}${p.unit ?? ''}` }
    s.textContent = p.label; Object.assign(i, { type: 'range', min: p.min, max: p.max, step: p.step, id: `p-${p.key}` }); i.value = `${settings[id][p.key]}`; l.htmlFor = i.id
    i.addEventListener('input', () => { settings[id][p.key] = +i.value; tell(); redo(id) }); tell(); l.append(s, o, i)
    return l
  }))
}
let due: number | undefined
const redo = (id: PatternId) => { if (book) { cancelAnimationFrame(due ?? 0); due = requestAnimationFrame(() => showRow(id)) } else { clearTimeout(due); due = window.setTimeout(show, 400) } }

/** milliseconds between pictures while measuring */
let times: number[] | undefined, last = 0, told = 0, frames = 0
const measure = () => {
  const from = camera.position.clone(), to = controls.target.clone(), start = performance.now(), T = 15000, r = book ? 110 : 420
  times = []; $<HTMLButtonElement>('test').disabled = true; $('result').textContent = 'Flying over…'
  flight = now => {
    const t = Math.min(1, (now - start) / T), a = t * 6.283
    controls.target.set(r * Math.sin(a) * .6, 2, r * Math.sin(2 * a) * .35); camera.position.set(controls.target.x + 90 * Math.sin(a * 1.5), 18 + 130 * (.5 - .5 * Math.cos(a * 2)), controls.target.z + 110 * Math.cos(a * 1.5))
    if (t < 1) return
    const s = times!.slice(5).sort((x, y) => x - y), mean = s.reduce((x, y) => x + y, 0) / s.length, late = s.filter(x => x > 25).length / s.length
    $('result').textContent = `${num(1000 / mean)} pictures a second on average; ${num(late * 100, 1)}% took longer than 25 ms, the slowest ${num(s[s.length - 1])} ms. Scene ${$<HTMLSelectElement>('what').value}, shadows ${$<HTMLInputElement>('shadows').checked ? 'on' : 'off'}, ${canvas.width} × ${canvas.height}, ${renderer.backend.constructor.name.replace('Backend', '')}.`
    times = undefined; flight = undefined; $<HTMLButtonElement>('test').disabled = false; camera.position.copy(from); controls.target.copy(to)
  }
}
let flight: ((now: number) => void) | undefined

const facts = () => {
  const now = blocks.map(b => b.near.visible ? b.weight.near : b.weight.far), sum = (f: (b: Block) => number) => blocks.reduce((s, b) => s + f(b), 0), size = sum(b => b.weight.near.bytes + b.weight.far.bytes) + sharedBytes()
  const list: [string, string][] = [['Pictures a second', num(frames / Math.max(.001, performance.now() - told) * 1000)], ['Blocks with details', `${blocks.filter(b => b.near.visible).length} of ${blocks.length}`], ['Triangles, all around', `${num(now.reduce((s, w) => s + w.triangles, 0) / 1e6, 2)} million`], ['Buildings in graphics memory', `${num(size / 1e6)} MB`]]
  $('facts').replaceChildren(...list.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd] }))
  told = performance.now(); frames = 0
}

const v = new THREE.Vector3()
const frame = (now = performance.now()) => {
  if (times && last) times.push(now - last)
  last = now; frames++
  if (flight) flight(now); else controls.update()
  camera.lookAt(controls.target); camera.updateMatrixWorld()
  build(14)
  // details for one block per picture, so that flying stays smooth
  let built = 0
  for (const b of blocks) {
    const d = Math.max(0, camera.position.distanceTo(b.middle) - b.radius), had = b.near.children.length > 0
    if (d < CLOSE && (had || built < 1 || book)) { if (b.show(true)) built++ } else b.show(false)
    if (had && d > CLOSE * 1.6) b.drop()
  }
  // shadows only around what the camera looks at, moving in whole steps so that edges do not crawl
  const c = controls.target, step = 4
  sun.target.position.set(Math.round(c.x / step) * step, 0, Math.round(c.z / step) * step); sun.position.copy(sun.target.position).addScaledVector(sun.userData.dir as THREE.Vector3, 420)
  if (book) for (const b of $('labels').children as unknown as HTMLElement[]) {
    const [id, i] = b.dataset.at!.split('/'), at = rows.get(id as PatternId)![+i]
    v.set(at.middle.x, -4, at.middle.z + at.radius * .62).project(camera)
    b.style.visibility = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? 'visible' : 'hidden'
    b.style.transform = `translate(${(v.x + 1) / 2 * canvas.clientWidth}px,${(1 - v.y) / 2 * canvas.clientHeight}px) translate(-50%,-50%)`
  }
  renderer.render(scene, camera)
  if (now - told > 1000) facts()
}
const resize = () => { const { clientWidth: w, clientHeight: h } = canvas.parentElement!; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }

for (const [id, p] of Object.entries(PATTERNS)) $('pattern').append(new Option(p.name, id))
for (const [k, x] of new URLSearchParams(location.search)) { const e = document.getElementById(k); if (e instanceof HTMLInputElement && e.type === 'checkbox') e.checked = x !== '0'; else if (e instanceof HTMLSelectElement || e instanceof HTMLInputElement) e.value = x }
$('what').addEventListener('change', () => { show(); go(0, 0, 0, book ? 330 : 260) })
$('time').addEventListener('input', light); $('sun').addEventListener('change', () => { light(); show() }); $('seed').addEventListener('change', () => { light(); show() })
$('shadows').addEventListener('change', () => { sun.castShadow = $<HTMLInputElement>('shadows').checked })
$('pattern').addEventListener('change', sliders); $('test').addEventListener('click', measure)
for (const f of ['scene', 'rules']) $(f).addEventListener('submit', e => e.preventDefault())
$('copy').addEventListener('click', () => void navigator.clipboard.writeText(JSON.stringify(settings)).then(() => { $('copy').textContent = 'Copied' }))
Object.assign(window, { book: { look: (x: number, y: number, z: number, a: number, b: number, c: number) => { controls.target.set(x, y, z); camera.position.set(x + a, y + b, z + c) }, go, frame, facts, build, camera, renderer, blocks: () => blocks, rows: () => rows, raise } })

void renderer.init().then(() => {
  new ResizeObserver(resize).observe(canvas.parentElement!); resize(); light(); sliders(); sun.castShadow = $<HTMLInputElement>('shadows').checked; show(); go(0, 0, 0, book ? 330 : 260)
  if (!new URLSearchParams(location.search).has('still')) renderer.setAnimationLoop(frame)
  document.body.dataset.ready = '1'
}, e => { $('status').textContent = 'This browser cannot show 3D graphics.'; console.error(e) })
