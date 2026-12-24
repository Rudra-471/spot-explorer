import { fbm, lerp, noise, smoothstep } from '../lib/noise.js'

/* The home page road. 10 units = 1 km, driving towards -z. */
export const KM = 10
export const ROAD_HALF = 3.1
export const RIVER_Z = -82
export const WATER_Y = -2.4

export const roadX = (z) => Math.sin(z * 0.022) * 7 + Math.sin(z * 0.047 + 1) * 2.4 - 2
export const roadY = (z) => Math.sin(z * 0.02) * 0.9 + 0.9

/** Roadside miniatures: which scene, how far along, which side, how big. */
export const places = [
  { scene: 'hill', z: -17, side: 1, off: 17, r: 8 },
  { scene: 'park', z: -31, side: -1, off: 19, r: 7.5 },
  { scene: 'garden', z: -36, side: 1, off: 14, r: 7 },
  { scene: 'deer', z: -52, side: -1, off: 13, r: 7 },
  { scene: 'stadium', z: -70, side: 1, off: 16, r: 9 },
  { scene: 'confluence', z: -101, side: -1, off: 14, r: 7.5 },
  { scene: 'embankment', z: -166, side: 1, off: 19, r: 12 },
  { scene: 'dam', z: -290, side: 1, off: 21, r: 18 },
].map((p) => {
  const x = roadX(p.z) + p.side * p.off
  return { ...p, x, y: roadY(p.z) - 0.2 }
})

const riverZ = (x) => RIVER_Z + Math.sin(x * 0.05) * 4

export function groundY(x, z) {
  const d = Math.abs(x - roadX(z))
  const base = roadY(z)
  const roll = (fbm(x * 0.035 + 3, z * 0.035, 3) - 0.5) * 5
  const n = fbm(x * 0.017 + 5, z * 0.017 + 2, 5)
  const hills = Math.max(0, n - 0.3) ** 1.4 * 95 * smoothstep(24, 92, d) * (x < roadX(z) ? lerp(0.25, 1, smoothstep(90, 190, -z)) : 1)
  let h = base - 0.12 + (roll + hills) * smoothstep(5, 24, d)
  for (const p of places) {
    const q = Math.hypot(x - p.x, z - p.z)
    h = lerp(p.y - 0.3, h, smoothstep(p.r * 0.96, p.r + 8, q))
  }
  const r = Math.abs(z - riverZ(x))
  return lerp(-5, h, smoothstep(4.5, 10.5, r))
}

export const nearRiver = (x, z) => Math.abs(z - riverZ(x)) < 9.5
export const inPlace = (x, z, pad = 0.6) => places.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + pad)
export { noise }

/** Scroll position (in stops) to km. The car slows at each stop. */
export const stops = [0, 5, 15, 25]
export function kmAt(t) {
  const i = Math.min(stops.length - 2, Math.max(0, Math.floor(t)))
  const f = Math.min(1, Math.max(0, t - i))
  const e = f * f * f * (f * (f * 6 - 15) + 10)
  return lerp(stops[i], stops[i + 1], lerp(f, e, 0.8))
}
