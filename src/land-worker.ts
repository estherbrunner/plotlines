import { makeLand, type Land, type Setup } from './terrain.ts'
import { paint, slopes, lakeMesh, riverMesh, plant } from './land-view.ts'
import type { Band } from './climate.ts'

export type ToLand = { type: 'make'; setup: Setup; month: number } | { type: 'month'; month: number }
export interface Mesh { pos: Float32Array; index: Uint32Array }
export interface LandData {
  n: number; cell: number; height: Float32Array; colour: Uint8Array; biome: Uint8Array; flow: Float32Array; water: Uint8Array; level: Float32Array
  lakes: Mesh; rivers: Mesh; trees: { data: Float32Array; kind: Uint8Array; start: Int32Array }
  bands: Band[]; lat: number; climate: string; stats: Land['stats']; river: Land['river']
}
export type FromLand = { type: 'progress'; text: string } | { type: 'land'; land: LandData; month: number } | { type: 'paint'; month: number; colour: Uint8Array } | { type: 'error'; text: string }

const send = (m: FromLand, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)
let land: Land | undefined, slope: Float32Array | undefined

self.onmessage = ({ data }: MessageEvent<ToLand>) => {
  try {
    if (data.type === 'make') {
      land = makeLand(data.setup, text => send({ type: 'progress', text }))
      send({ type: 'progress', text: 'Colouring the land' })
      slope = slopes(land)
      const colour = paint(land, slope, data.month), lakes = lakeMesh(land), rivers = riverMesh(land), trees = plant(land)
      const l = land, out: LandData = {
        n: l.n, cell: l.cell, height: l.height.slice(), colour, biome: l.biome.slice(), flow: l.flow.slice(), water: l.water.slice(), level: l.level.slice(),
        lakes, rivers, trees, bands: l.climate.bands, lat: l.climate.lat, climate: l.climate.preset.name, stats: l.stats, river: l.river,
      }
      send({ type: 'land', land: out, month: data.month }, [out.height.buffer, colour.buffer, out.biome.buffer, out.flow.buffer, out.water.buffer, out.level.buffer, lakes.pos.buffer, lakes.index.buffer, rivers.pos.buffer, rivers.index.buffer, trees.data.buffer, trees.kind.buffer, trees.start.buffer] as ArrayBuffer[])
    } else if (data.type === 'month' && land && slope) {
      const colour = paint(land, slope, data.month)
      send({ type: 'paint', month: data.month, colour }, [colour.buffer as ArrayBuffer])
    }
  } catch (e) { send({ type: 'error', text: String((e as Error)?.stack ?? e) }) }
}
