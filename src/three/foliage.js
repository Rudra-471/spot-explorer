import * as THREE from 'three'
import { rng } from '../lib/noise.js'

export const uTime = { value: 0 }

let leafTexture
/** A clump of leaves with alpha, tinted by vertex colour. */
function getLeafTexture() {
  if (leafTexture) return leafTexture
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const r = rng(7)
  for (let i = 0; i < 90; i++) {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * 50
    g.save()
    g.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d)
    g.rotate(a + r() * 1.2)
    const l = 200 + r() * 55
    g.fillStyle = `rgb(${l},${l},${l})`
    g.beginPath()
    g.ellipse(0, 0, 10, 4.5, 0, 0, 7)
    g.fill()
    g.restore()
  }
  leafTexture = new THREE.CanvasTexture(c)
  leafTexture.colorSpace = THREE.SRGBColorSpace
  return leafTexture
}

/** Adds wind sway, and shrinks instances that fall outside the range ring. */
export function foliageMaterial({ sway = 0.05, ring } = {}) {
  const m = new THREE.MeshLambertMaterial({
    map: getLeafTexture(),
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    vertexColors: true,
  })
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime
    if (ring) Object.assign(s.uniforms, ring)
    s.vertexShader =
      `uniform float uTime;\n${ring ? 'uniform float uRing; uniform vec2 uCentre;\n' : ''}` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 io = instanceMatrix[3].xz;
        #else
          vec2 io = vec2(0.);
        #endif
        transformed.xz += sin(uTime * 1.3 + io.x * .7 + io.y * .5 + position.y * 2.) * ${sway.toFixed(3)} * max(position.y, 0.);
        ${ring ? 'transformed *= 1. - smoothstep(uRing - 1.2, uRing + .2, distance(io, uCentre));' : ''}`,
      )
    // light both faces of a leaf card the same way, so crowns read as soft volumes
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    )
  }
  m.customProgramCacheKey = () => `foliage-${sway}-${!!ring}`
  return m
}

/** Same ring shrink for solid instanced parts (trunks). */
export function trunkMaterial(ring) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true })
  if (ring) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, ring)
      s.vertexShader =
        'uniform float uRing; uniform vec2 uCentre;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            transformed *= 1. - smoothstep(uRing - 1.2, uRing + .2, distance(instanceMatrix[3].xz, uCentre));
          #endif`,
        )
    }
    m.customProgramCacheKey = () => 'trunk-ring'
  }
  return m
}

/**
 * Leaf cards arranged on blobs. Normals point outwards from each blob so the
 * whole crown shades like a sphere.
 * blobs: [{x, y, z, r, sy}]
 */
export function crownGeometry(blobs, colors, { cards = 46, size = 0.75, seed = 1 } = {}) {
  const r = rng(seed)
  const pos = []
  const nor = []
  const uv = []
  const col = []
  const low = new THREE.Color(colors[0])
  const high = new THREE.Color(colors[1])
  const tint = new THREE.Color()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
  const minY = Math.min(...blobs.map((b) => b.y - b.r))
  const maxY = Math.max(...blobs.map((b) => b.y + b.r))
  for (const b of blobs) {
    const n = Math.round(cards * Math.min(1.4, b.r / blobs[0].r + 0.2))
    for (let i = 0; i < n; i++) {
      const t = r() * Math.PI * 2
      const u = r() * 2 - 1
      const k = Math.sqrt(1 - u * u)
      const d = b.r * (0.62 + r() * 0.36)
      const sy = b.sy ?? 0.8
      const cx = b.x + k * Math.cos(t) * d
      const cy = b.y + u * d * sy
      const cz = b.z + k * Math.sin(t) * d
      q.setFromEuler(e.set(r() * 6.28, r() * 6.28, r() * 6.28))
      const h = size * b.r * (0.7 + r() * 0.5)
      tint.lerpColors(low, high, THREE.MathUtils.clamp((cy - minY) / (maxY - minY) + (r() - 0.5) * 0.35, 0, 1))
      for (const [px, py] of corners) {
        v.set(px * h, py * h, 0).applyQuaternion(q)
        pos.push(cx + v.x, cy + v.y, cz + v.z)
        v.set(cx + v.x * 0.6 - b.x, cy + v.y * 0.6 - b.y + b.r * 0.25, cz + v.z * 0.6 - b.z).normalize()
        nor.push(v.x, v.y, v.z)
        uv.push((px + 1) / 2, (py + 1) / 2)
        col.push(tint.r, tint.g, tint.b)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}

export function paint(geo, color) {
  const c = new THREE.Color(color)
  const n = geo.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return geo
}

/** Tree species of the area. All about 1 unit tall. */
export const species = {
  // sal: tall, dark, the main forest tree here
  sal: {
    trunk: [0.03, 0.05, 0.55],
    blobs: [{ x: 0, y: 0.72, z: 0, r: 0.26, sy: 1.15 }, { x: 0.12, y: 0.52, z: 0.06, r: 0.19 }, { x: -0.13, y: 0.56, z: -0.05, r: 0.18 }],
    colors: ['#1f5a3a', '#6fa548'],
  },
  // mango: wide and round
  mango: {
    trunk: [0.05, 0.075, 0.34],
    blobs: [{ x: 0, y: 0.56, z: 0, r: 0.32, sy: 0.75 }, { x: 0.24, y: 0.48, z: 0.08, r: 0.22 }, { x: -0.22, y: 0.5, z: 0.1, r: 0.23 }, { x: 0.02, y: 0.48, z: -0.24, r: 0.22 }],
    colors: ['#2b6b3c', '#93bd4e'],
  },
  // palash: flame orange when it flowers
  palash: {
    trunk: [0.035, 0.05, 0.4],
    blobs: [{ x: 0, y: 0.62, z: 0, r: 0.24, sy: 0.8 }, { x: 0.2, y: 0.52, z: -0.06, r: 0.17 }, { x: -0.18, y: 0.54, z: 0.08, r: 0.18 }],
    colors: ['#c43d1d', '#ff9a2e'],
  },
}

export function treeParts(name, seed = 3, cards = 46, size = 0.75) {
  const s = species[name]
  const [top, bottom, h] = s.trunk
  const trunk = paint(new THREE.CylinderGeometry(top, bottom, h, 6).translate(0, h / 2, 0), '#5d4636')
  return { trunk, crown: crownGeometry(s.blobs, s.colors, { seed, cards, size }) }
}

const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const UP = new THREE.Vector3(0, 1, 0)

/** places: [{x, y, z, s}] -> group of two instanced meshes */
export function forest(name, places, { ring, shadows = true, cards, size } = {}) {
  const group = new THREE.Group()
  if (!places.length) return group
  const { trunk, crown } = treeParts(name, name.length * 5, cards, size)
  const a = new THREE.InstancedMesh(trunk, trunkMaterial(ring), places.length)
  const b = new THREE.InstancedMesh(crown, foliageMaterial({ ring }), places.length)
  places.forEach((p, i) => {
    Q.setFromAxisAngle(UP, (i * 2.399) % 6.283)
    M.compose(new THREE.Vector3(p.x, p.y, p.z), Q, new THREE.Vector3(p.s, p.s * (0.9 + ((i * 37) % 20) / 80), p.s))
    a.setMatrixAt(i, M)
    b.setMatrixAt(i, M)
  })
  for (const m of [a, b]) {
    m.castShadow = shadows
    m.frustumCulled = false
    group.add(m)
  }
  b.receiveShadow = shadows
  return group
}
