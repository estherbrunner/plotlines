/** node src/land-pace.ts [cells] [seed] [relief] [climate] [coast]: makes one land, reports time per stage and what came out */
import { makeLand, defaultSetup, fingerprint, type Coast } from './terrain.ts'
const [cells, seed, relief, climate, coast] = process.argv.slice(2)
const s = { ...defaultSetup(), cells: +(cells ?? 1025), seed: +(seed ?? 1), relief: +(relief ?? .4), climate: climate ?? 'oceanic', coast: (coast ?? 'none') as Coast }
let t = performance.now(), last = ''
const stages: Record<string, number> = {}
const land = makeLand(s, what => { const now = performance.now(); if (last) stages[last] = Math.round(now - t); last = what; t = now })
stages[last] = Math.round(performance.now() - t)
const { stats: x, river: r } = land
const counts: Record<number, number> = {}
for (const b of land.biome) counts[b] = (counts[b] ?? 0) + 1
console.log(JSON.stringify({ setup: s, ms: Math.round(x.ms), stages, floor: +x.floor.toFixed(1), low: +x.low.toFixed(1), top: Math.round(x.top), cityRelief: Math.round(x.cityRelief), buildable: +x.buildable.toFixed(2), forest: +x.forest.toFixed(2), sea: +x.sea.toFixed(2), lakes: x.lakes, lakeKm2: +x.lakeArea.toFixed(2), rivers: land.rivers.length, river: r && { q: +r.q.toFixed(1), width: Math.round(r.width), catchment: Math.round(r.catchment), monthly: r.monthly.map(q => +q.toFixed(1)) }, biomes: counts, trees: Math.round(land.trees.reduce((s, d) => s + d, 0)), fingerprint: fingerprint(land) }))
