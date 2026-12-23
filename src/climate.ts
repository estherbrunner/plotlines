import { clamp } from './noise.ts'

/** A climate zone: average temperature (°C) and precipitation (mm) of each month near sea level, and the latitude it is typical for. */
export interface Preset { name: string; note: string; lat: number; t: number[]; p: number[] }

export const CLIMATES: Record<string, Preset> = {
  oceanic: { name: 'Temperate oceanic', note: 'Mild winters, cool summers, rain all year', lat: 48,
    t: [1, 2, 6, 9, 14, 17, 19, 19, 15, 10, 5, 2], p: [65, 60, 70, 75, 95, 105, 100, 100, 80, 80, 80, 75] },
  continental: { name: 'Humid continental', note: 'Cold snowy winters, warm summers', lat: 52,
    t: [-9, -8, -2, 6, 13, 17, 20, 18, 12, 6, -1, -6], p: [40, 35, 40, 45, 60, 80, 90, 80, 65, 55, 45, 40] },
  boreal: { name: 'Subarctic', note: 'Long frozen winters, short summers, conifer forest', lat: 62,
    t: [-20, -17, -10, -1, 7, 14, 16, 13, 7, -1, -11, -18], p: [25, 20, 22, 25, 40, 60, 75, 70, 50, 40, 35, 28] },
  mediterranean: { name: 'Mediterranean', note: 'Wet mild winters, hot dry summers', lat: 38,
    t: [10, 11, 13, 16, 20, 24, 27, 27, 24, 19, 15, 11], p: [100, 90, 70, 50, 30, 10, 3, 5, 25, 70, 110, 115] },
  subtropical: { name: 'Humid subtropical', note: 'Hot wet summers, mild winters', lat: 32,
    t: [7, 9, 13, 18, 22, 26, 28, 27, 24, 18, 13, 8], p: [110, 105, 120, 100, 105, 120, 135, 120, 95, 80, 95, 105] },
  steppe: { name: 'Semi-arid steppe', note: 'Dry grassland, cold winters, warm summers', lat: 42,
    t: [-3, -1, 4, 10, 15, 20, 23, 22, 17, 10, 3, -2], p: [12, 12, 25, 30, 40, 35, 30, 25, 20, 22, 15, 12] },
  desert: { name: 'Hot desert', note: 'Almost no rain, very hot summers', lat: 25,
    t: [14, 16, 20, 25, 29, 32, 33, 33, 30, 26, 20, 15], p: [8, 6, 6, 3, 2, 0, 1, 1, 1, 2, 4, 7] },
  savanna: { name: 'Tropical savanna', note: 'Hot all year, a long dry and a long wet season', lat: 12,
    t: [25, 27, 29, 30, 29, 27, 26, 26, 26, 27, 26, 25], p: [5, 10, 20, 60, 150, 180, 230, 250, 200, 90, 20, 5] },
  rainforest: { name: 'Tropical rainforest', note: 'Hot and wet all year', lat: 2,
    t: [26, 26, 27, 27, 27, 26, 26, 26, 27, 27, 27, 26], p: [250, 220, 260, 270, 220, 170, 160, 180, 190, 220, 250, 260] },
}
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

/** One elevation band: monthly figures in °C and mm, and the year's sums. */
export interface Band {
  z: number; t: Float32Array; p: Float32Array; pet: Float32Array; aet: Float32Array; runoff: Float32Array
  /** water held as snow at the end of each month, mm */
  snow: Float32Array
  /** how full the soil is at the end of each month, 0 to 1 */
  moist: Float32Array
  mean: number; warm: number; cold: number; P: number; PET: number; AET: number; R: number
}

/** air cools by 6.5 °C per km of height; rain and snow increase by 4% per 100 m, up to twice as much */
const LAPSE = .0065, ORO = .0004, ORO_MAX = 1
/** water the soil holds for plants, mm; share of rain and melt that runs off at once; snow melting per °C and day, mm */
const SOIL = 150, QUICK = .08, MELT = 3.5
const STEP = 20, LOW = -100, HIGH = 5000

/** hours of daylight in the middle of a month */
const daylight = (lat: number, m: number) => {
  const decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + 15 + m * 30.4) / 365)
  return 24 / Math.PI * Math.acos(clamp(-Math.tan(lat * Math.PI / 180) * Math.tan(decl), -1, 1))
}

/** Temperature and water through the year at every height, from a climate zone shifted by the player. */
export class Climate {
  preset: Preset; lat: number; bands: Band[] = []
  constructor(id: string, warmer: number, wetter: number) {
    this.preset = CLIMATES[id] ?? CLIMATES.oceanic; this.lat = this.preset.lat
    for (let z = LOW; z <= HIGH; z += STEP) this.bands.push(this.balance(z, warmer, wetter))
  }
  band(z: number) { return this.bands[clamp(Math.round((z - LOW) / STEP), 0, this.bands.length - 1)] }

  /** Thornthwaite's evaporation and a monthly bucket of soil water, with snow kept until it melts. */
  balance(z: number, warmer: number, wetter: number): Band {
    const f = () => new Float32Array(12), t = f(), p = f(), pet = f(), aet = f(), runoff = f(), snow = f(), moist = f()
    const up = Math.max(0, z)
    for (let m = 0; m < 12; m++) { t[m] = this.preset.t[m] + warmer - LAPSE * up; p[m] = this.preset.p[m] * wetter * (1 + Math.min(ORO_MAX, ORO * up)) }
    let I = 0
    for (let m = 0; m < 12; m++) if (t[m] > 0) I += (t[m] / 5) ** 1.514
    const a = 6.75e-7 * I ** 3 - 7.71e-5 * I ** 2 + .01792 * I + .49239
    for (let m = 0; m < 12; m++) {
      const T = t[m], e = T <= 0 ? 0 : T >= 26.5 ? -415.85 + 32.24 * T - .43 * T * T : 16 * (10 * T / Math.max(I, .01)) ** a
      pet[m] = e * daylight(this.lat, m) / 12 * DAYS[m] / 30
    }
    // three years so the soil and snow settle; the last one counts
    let soil = SOIL / 2, pack = 0
    for (let y = 0; y < 3; y++) for (let m = 0; m < 12; m++) {
      let input: number
      if (t[m] < 0) { pack += p[m]; input = 0 } else {
        const melt = Math.min(pack, MELT * t[m] * DAYS[m]); pack -= melt; input = p[m] + melt
      }
      // where snow never melts it flows off as ice
      let r = 0
      if (pack > 3000) { r += pack - 3000; pack = 3000 }
      r += input * QUICK; input -= input * QUICK
      const avail = soil + input, used = Math.min(pet[m] * (.3 + .7 * Math.min(1, avail / SOIL)), avail)
      soil = avail - used
      if (soil > SOIL) { r += soil - SOIL; soil = SOIL }
      aet[m] = used; runoff[m] = r; snow[m] = pack; moist[m] = soil / SOIL
    }
    const sum = (x: Float32Array) => x.reduce((s, v) => s + v, 0)
    return { z, t, p, pet, aet, runoff, snow, moist, mean: sum(t) / 12, warm: Math.max(...t), cold: Math.min(...t), P: sum(p), PET: sum(pet), AET: sum(aet), R: sum(runoff) }
  }
}

/** direction of the afternoon sun in the middle of a month at a latitude: height above the horizon and bearing from north, in radians */
export const sunAt = (lat: number, m: number) => {
  const decl = 23.44 * Math.sin(2 * Math.PI * (284 + 15 + m * 30.4) / 365)
  const noon = clamp(90 - Math.abs(lat - decl), 8, 88) * Math.PI / 180
  return { height: noon * .55, bearing: (lat - decl >= 0 ? Math.PI : 0) + (lat - decl >= 0 ? .6 : -.6) }
}
