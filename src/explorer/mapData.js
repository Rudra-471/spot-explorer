import * as THREE from 'three'
import { fbm, smoothstep } from '../lib/noise.js'

/* Illustrated map of the Rourkela area. Spot positions are true to scale;
   rivers and hills are drawn from general geography, not survey data. */

const line = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))).getPoints(60)
const rivers = [
  { w: 1.0, pts: line([[82, -50], [62, -38], [40, -26], [20, -16], [6, -12.4], [-6, -11], [-13, -8.4], [-17.5, -4]]) }, // Koel
  { w: 1.0, pts: line([[-100, -26], [-78, -21], [-60, -17], [-44, -11.5], [-34, -8], [-25, -6], [-17.5, -4]]) }, // Sankh
  { w: 1.5, pts: line([[-17.5, -4], [-17, 4], [-10, 15], [1, 26], [9, 40], [13, 58], [18, 84]]) }, // Brahmani
]
const lakes = [
  { x: -52, z: -15.5, rx: 7.5, rz: 4 },
  { x: -29.5, z: 11.4, rx: 2.8, rz: 2 },
]

/** Signed distance to the nearest water. Negative is inside it. */
export function waterDist(x, z) {
  let best = 1e9
  for (const r of rivers)
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i]
      const b = r.pts[i + 1]
      const vx = b.x - a.x
      const vz = b.z - a.z
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz)))
      const d = Math.hypot(x - a.x - vx * t, z - a.z - vz * t) - r.w * (0.8 + 0.4 * fbm(x * 0.2, z * 0.2, 2))
      if (d < best) best = d
    }
  for (const l of lakes) {
    const wob = 1 + (fbm(x * 0.25 + 7, z * 0.25, 3) - 0.5) * 0.9
    const d = (Math.hypot((x - l.x) / l.rx, (z - l.z) / l.rz) - wob) * Math.min(l.rx, l.rz)
    if (d < best) best = d
  }
  return best
}

export const cityAmount = (x, z) => 1 - smoothstep(0.55, 1.15, Math.hypot((x - 0.5) / 13, (z + 3.5) / 9))

export function mapHeight(x, z, wd = waterDist(x, z)) {
  const n = fbm(x * 0.045 + 11, z * 0.045 + 4, 5)
  const hills = Math.max(0, n - 0.42) ** 1.25 * 30 * (1 - cityAmount(x, z) * 0.95)
  // Durgapur hill rises inside the city
  const durgapur = Math.exp(-(((x - 0.5) / 1.4) ** 2) - ((z + 1.7) / 1.1) ** 2) * 0.5
  const land = 0.12 + (hills + durgapur) * smoothstep(0.3, 6, wd) + fbm(x * 0.3, z * 0.3, 2) * 0.12
  return wd < 0 ? -0.22 : -0.22 + (land + 0.22) * smoothstep(0, 0.7, wd)
}
