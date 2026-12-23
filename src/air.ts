import { CLASS_AREA, EXPORT, type Sim } from './sim.ts'
import { CLASSES, KINDS, PARK } from './services.ts'

/** Fumes per 1,000 m² of floor in use. Better technology makes industry cleaner. */
const HOME = 1, SHOPS = 1.2, INDUSTRY = 5
/** fumes of a usual-sized plant, before what its class adds; any other public building counts as SHOPS for each 1,000 m² of its plots */
const PLANT: Partial<Record<string, number>> = { power: 1000, waste: 700, sewage: 400 }
/** metres after which fumes have thinned to a third */
const DRIFT = 250
/** trees stand this much without harm, and none survives that much more */
const HARMLESS = 150, DEADLY = 900
/** months in which a wood loses, or regrows, about two thirds of the difference */
const DYING = 60, REGROWING = 300

/** Fumes from every building but parks, and what they do to the trees around. Cars are left out: their noise and fumes already bother people along the street. */
export class Air {
  sim: Sim; smog: Float32Array; near: Float32Array
  constructor(sim: Sim) {
    this.sim = sim; this.smog = new Float32Array(sim.map.nodes)
    const { nx, ny, nodes } = sim.map
    this.near = new Float32Array(sim.nearNode.length)
    for (let n = 0; n < nodes; n++) for (let k = sim.nearStart[n]; k < sim.nearStart[n + 1]; k++) { const b = sim.nearNode[k]; this.near[k] = Math.exp(-Math.hypot(nx[n] - nx[b], ny[n] - ny[b]) / DRIFT) }
  }
  /** share of the trees that live on in this air */
  alive(n: number) { return 1 - Math.min(1, Math.max(0, (this.smog[n] - HARMLESS) / DEADLY)) }
  step() {
    const { sim, smog, near } = this, { map: m, woods, nearStart, nearNode } = sim, out = new Float64Array(m.nodes)
    for (let u = 0; u < sim.uTop; u++) {
      const p = sim.uPlot[u], f = sim.uFirm[u]
      if (p < 0 || f < 0 && sim.uHh[u] < 0) continue
      out[m.pnode[p]] += CLASS_AREA[sim.uCls[u]] / 1000 * (f < 0 ? HOME : sim.fSector[f] === EXPORT ? INDUSTRY / sim.fTech[f] : SHOPS)
    }
    for (const f of sim.services.list) if (f.kind !== PARK && f.opens <= sim.month) {
      const plant = f.mark < 0 && PLANT[KINDS[f.kind].id]
      if (plant) out[f.node] += plant * Math.sqrt(f.size) * CLASSES[f.level].harm ** 1.5
      else for (const p of f.plots) out[m.pnode[p]] += m.area[p] / 1000 * SHOPS
    }
    smog.fill(0)
    for (let b = 0; b < m.nodes; b++) if (out[b]) for (let k = nearStart[b]; k < nearStart[b + 1]; k++) smog[nearNode[k]] += out[b] * near[k]
    for (let p = 0; p < m.plots; p++) if (m.woods[p] && sim.bCls[p] < 0 && !sim.bPub[p] && !sim.bBusy[p]) {
      const gap = m.woods[p] * this.alive(m.pnode[p]) - woods[p]
      woods[p] += gap / (gap < 0 ? DYING : REGROWING)
    }
  }
}
