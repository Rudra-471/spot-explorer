import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm, rng } from '../lib/noise.js'
import { crownGeometry, foliageMaterial, paint, species, treeParts } from './foliage.js'

/*
 * Every spot has a small model that sits on a disc of ground, radius 1.
 * The same model is used on the map, on the card and beside the road.
 */

const C = {
  grass: '#86b457', lawn: '#9cc65d', dry: '#c9b86a', earth: '#b5472f', earth2: '#8f3524',
  stone: '#e6e0d0', stone2: '#c9c1ad', concrete: '#d7d8d2', concrete2: '#aeb4b2',
  water: '#3f9bc4', deep: '#2c7ba8', foam: '#f3fbfc', white: '#fbfaf4', red: '#d4382c',
  saffron: '#ff8a1f', yellow: '#ffc71f', tar: '#3a434d', path: '#e3cfa4', wood: '#8a5f3c',
  turf: '#2676c8', steel: '#8b979c',
}

class Kit {
  constructor(seed = 1) {
    this.solids = []
    this.leaves = []
    this.r = rng(seed)
  }
  add(geo, color, [x = 0, y = 0, z = 0] = [], { rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k)
    const sc = Array.isArray(s) ? s : [s, s, s]
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(...sc),
      ),
    )
    if (color) paint(g, color)
    this.solids.push(g)
    return this
  }
  box(w, h, d, color, at, o) { return this.add(new THREE.BoxGeometry(w, h, d), color, at, o) }
  cyl(a, b, h, color, at, o, n = 20) { return this.add(new THREE.CylinderGeometry(a, b, h, n), color, at, o) }
  ball(r, color, at, o) { return this.add(new THREE.SphereGeometry(r, 18, 12), color, at, o) }

  /** Disc of ground with a laterite edge. height(x, z) shapes the top. */
  ground(color = C.grass, height = () => 0, shade = null) {
    const rings = 34
    const seg = 72
    const pos = []
    const col = []
    const c = new THREE.Color()
    const base = new THREE.Color(color)
    const at = (i, j) => {
      const rad = (i / rings) * 1
      const a = (j / seg) * Math.PI * 2
      const x = Math.cos(a) * rad
      const z = Math.sin(a) * rad
      return [x, height(x, z), z]
    }
    const tri = (a, b, d) => {
      for (const p of [a, b, d]) {
        pos.push(...p)
        const t = shade?.(p[0], p[1], p[2])
        c.set(t || base)
        c.offsetHSL(0, 0, (fbm(p[0] * 9 + 40, p[2] * 9 + 40, 2) - 0.5) * 0.09)
        col.push(c.r, c.g, c.b)
      }
    }
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < seg; j++) {
        const [a, b, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
        if (i) tri(a, e, b)
        tri(e, d, b)
      }
    let g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    this.solids.push(g)
    // cut edge, two bands of red soil
    const wall = []
    const wcol = []
    const e1 = new THREE.Color(C.earth)
    const e2 = new THREE.Color(C.earth2)
    for (let j = 0; j < seg; j++) {
      const [x1, y1, z1] = at(rings, j)
      const [x2, y2, z2] = at(rings, j + 1)
      const q = (ya1, ya2, yb, colr) => {
        wall.push(x1, ya1, z1, x2, ya2, z2, x2, yb, z2, x1, ya1, z1, x2, yb, z2, x1, yb, z1)
        for (let k = 0; k < 6; k++) wcol.push(colr.r, colr.g, colr.b)
      }
      q(y1, y2, -0.09, e1)
      q(-0.09, -0.09, -0.2, e2)
    }
    g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(wcol, 3))
    g.computeVertexNormals()
    this.solids.push(g)
    this.height = height
    return this
  }
  tree(kind, x, z, s = 0.4, y) {
    const { trunk, crown } = treeParts(kind, Math.floor(this.r() * 999), 26)
    const py = y ?? this.height?.(x, z) ?? 0
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, py, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.r() * 6),
      new THREE.Vector3(s, s, s),
    )
    let t = trunk.toNonIndexed()
    t.deleteAttribute('uv')
    this.solids.push(t.applyMatrix4(m))
    this.leaves.push(crown.applyMatrix4(m))
    return this
  }
  bush(x, z, r, colors = species.mango.colors, y) {
    const g = crownGeometry([{ x: 0, y: r * 0.7, z: 0, r, sy: 0.8 }], colors, { cards: 16, seed: Math.floor(this.r() * 999) })
    this.leaves.push(g.translate(x, y ?? this.height?.(x, z) ?? 0, z))
    return this
  }
  /** Rekha deula: the curved Odia temple tower. */
  tower(x, z, h, y = 0, color = C.stone, flag = C.red) {
    const w = h * 0.24
    this.box(w * 2.7, h * 0.07, w * 2.7, C.stone2, [x, y + h * 0.035, z])
    this.box(w * 1.9, h * 0.26, w * 1.9, color, [x, y + h * 0.2, z])
    const n = 9
    for (let i = 0; i < n; i++) {
      const t = i / n
      const k = w * 0.98 * (1 - 0.6 * t ** 2.6)
      this.box(k * 2, (h * 0.42) / n + 0.002, k * 2, i % 2 ? C.stone2 : color, [x, y + h * (0.35 + 0.42 * t), z])
      this.box(k * 0.8, (h * 0.42) / n, k * 2.12, color, [x, y + h * (0.35 + 0.42 * t), z])
      this.box(k * 2.12, (h * 0.42) / n, k * 0.8, color, [x, y + h * (0.35 + 0.42 * t), z])
    }
    this.ball(w * 0.62, C.stone2, [x, y + h * 0.8, z], { s: [1, 0.42, 1] })
    this.ball(w * 0.24, C.yellow, [x, y + h * 0.88, z])
    this.cyl(0.006, 0.006, h * 0.22, C.tar, [x, y + h * 0.98, z])
    this.box(h * 0.13, h * 0.075, 0.006, flag, [x + h * 0.068, y + h * 1.05, z])
    this.box(w * 0.7, h * 0.17, 0.01, C.tar, [x, y + h * 0.155, z + w * 0.955])
    return this
  }
  person(x, z, color, y = 0) {
    this.cyl(0.012, 0.018, 0.05, color, [x, y + 0.03, z], {}, 7)
    this.ball(0.013, C.wood, [x, y + 0.067, z])
    return this
  }
  flatRing(a, b, color, y, x = 0, z = 0) {
    return this.add(new THREE.RingGeometry(a, b, 56), color, [x, y, z], { rx: -Math.PI / 2 })
  }
  disc(r, color, at, sx = 1, sz = 1) {
    return this.add(new THREE.CircleGeometry(r, 48), color, at, { rx: -Math.PI / 2, s: [sx, sz, 1] })
  }
  build() {
    const group = new THREE.Group()
    const solids = this.solids.map((g) => {
      if (g.attributes.uv) g.deleteAttribute('uv')
      return g.index ? g.toNonIndexed() : g
    })
    const a = new THREE.Mesh(mergeGeometries(solids), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
    a.castShadow = a.receiveShadow = true
    group.add(a)
    if (this.leaves.length) {
      const b = new THREE.Mesh(mergeGeometries(this.leaves), foliageMaterial({ sway: 0.012 }))
      b.castShadow = true
      group.add(b)
    }
    return group
  }
}

const scatter = (k, kinds, n, test, size = [0.28, 0.46]) => {
  let tries = 0
  while (n > 0 && tries++ < 900) {
    const a = k.r() * 6.283
    const d = Math.sqrt(k.r()) * 0.93
    const x = Math.cos(a) * d
    const z = Math.sin(a) * d
    if (!test(x, z)) continue
    k.tree(kinds[Math.floor(k.r() * kinds.length)], x, z, size[0] + k.r() * (size[1] - size[0]))
    n--
  }
}

const scenes = {
  hill(k) {
    const h = (x, z) => {
      const d = Math.hypot(x * 0.95, (z + 0.18) * 1.05)
      const top = Math.max(0, 0.74 - Math.max(0, d - 0.2) * 1.02)
      return Math.min(0.66, top) * (0.9 + fbm(x * 4 + 9, z * 4 + 3) * 0.2)
    }
    k.ground(C.grass, h, (x, y, z) => (y > 0.1 && fbm(x * 6 + 3, z * 6, 3) > 0.62 ? '#b98a5b' : null))
    const top = h(0, -0.18)
    // stairs climb in three flights
    const pts = [[0.12, 0.9], [-0.34, 0.58], [0.3, 0.34], [0, 0.0]]
    for (let f = 0; f < 3; f++) {
      const [a, b] = [pts[f], pts[f + 1]]
      for (let i = 0; i < 15; i++) {
        const t = i / 15
        const x = a[0] + (b[0] - a[0]) * t
        const z = a[1] + (b[1] - a[1]) * t
        k.box(0.1, 0.05, 0.06, i % 2 ? C.white : '#eadcc2', [x, h(x, z) + 0.012, z], { ry: Math.atan2(b[0] - a[0], b[1] - a[1]) })
      }
    }
    k.box(0.62, 0.05, 0.44, C.white, [0, top + 0.01, -0.2])
    k.box(0.34, 0.15, 0.26, C.white, [0, top + 0.1, -0.22])
    k.tower(0, -0.24, 0.52, top + 0.1, C.white, C.red)
    for (const s of [-1, 1]) {
      k.box(0.12, 0.12, 0.12, C.white, [s * 0.22, top + 0.09, -0.15])
      k.ball(0.065, C.red, [s * 0.22, top + 0.15, -0.15], { s: [1, 0.85, 1] })
      k.cyl(0.003, 0.003, 0.12, C.tar, [s * 0.22, top + 0.25, -0.15])
      k.box(0.05, 0.03, 0.004, C.saffron, [s * 0.22 + 0.026, top + 0.29, -0.15])
    }
    scatter(k, ['sal', 'sal', 'mango', 'palash'], 34, (x, z) => h(x, z) < 0.5 && Math.abs(x) + Math.abs(z - 0.5) * 0.2 > 0.42 , [0.22, 0.38])
  },

  park(k) {
    k.ground(C.lawn)
    k.disc(0.34, C.path, [0.28, 0.004, 0.22], 1.16, 0.93)
    k.disc(0.31, C.water, [0.28, 0.008, 0.22], 1.14, 0.9)
    k.disc(0.2, C.deep, [0.3, 0.011, 0.22], 1.1, 0.8)
    // fountain
    k.cyl(0.075, 0.09, 0.03, C.stone, [0.28, 0.02, 0.22])
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283
      for (let j = 0; j < 7; j++) {
        const t = j / 6
        k.ball(0.011 - t * 0.003, C.foam, [0.28 + Math.cos(a) * t * 0.13, 0.05 + (t - t * t) * 0.85 + 0.02, 0.22 + Math.sin(a) * t * 0.13])
      }
    }
    k.cyl(0.004, 0.012, 0.26, C.foam, [0.28, 0.16, 0.22])
    // toy train loop
    k.flatRing(0.79, 0.86, '#a98f6a', 0.005)
    k.flatRing(0.8, 0.808, C.tar, 0.01)
    k.flatRing(0.842, 0.85, C.tar, 0.01)
    ;[C.red, C.yellow, C.turf, C.yellow, C.turf].forEach((col, i) => {
      const a = 1.12 + i * 0.165
      const p = [Math.cos(a) * 0.825, 0.055, Math.sin(a) * 0.825]
      k.box(0.115, 0.06, 0.07, col, p, { ry: -a + Math.PI / 2 })
      k.box(0.12, 0.012, 0.08, C.white, [p[0], 0.118, p[2]], { ry: -a + Math.PI / 2 })
      for (const e of [-0.045, 0.045]) k.box(0.008, 0.05, 0.06, C.tar, [p[0] - Math.sin(a) * e, 0.1, p[2] + Math.cos(a) * e], { ry: -a + Math.PI / 2 })
    })
    const a = 1.12
    k.cyl(0.012, 0.012, 0.07, C.tar, [Math.cos(a) * 0.825 + 0.03, 0.15, Math.sin(a) * 0.825 - 0.01])
    // paths and pavilion
    k.box(0.06, 0.006, 0.8, C.path, [-0.28, 0.004, 0.2], { ry: 0.5 })
    k.box(0.06, 0.006, 0.7, C.path, [-0.1, 0.004, -0.28], { ry: -0.9 })
    k.cyl(0.17, 0.18, 0.03, C.stone, [-0.4, 0.015, -0.18])
    for (let i = 0; i < 6; i++) k.cyl(0.01, 0.01, 0.17, C.white, [-0.4 + Math.cos(i * 1.047) * 0.14, 0.11, -0.18 + Math.sin(i * 1.047) * 0.14], {}, 8)
    k.add(new THREE.ConeGeometry(0.21, 0.13, 6), C.red, [-0.4, 0.26, -0.18])
    k.person(-0.12, 0.35, C.red).person(-0.08, 0.38, C.turf).person(-0.4, 0.3, C.yellow).person(0.05, -0.2, C.saffron)
    scatter(k, ['mango', 'mango', 'palash', 'sal'], 15, (x, z) => Math.hypot(x - 0.28, z - 0.22) > 0.44 && Math.hypot(x, z) < 0.72 && Math.hypot(x + 0.4, z + 0.18) > 0.27 && z < 0.4)
    for (let i = 0; i < 12; i++) k.bush(Math.cos(i) * 0.92, Math.sin(i) * 0.92, 0.04)
  },

  stadium(k) {
    k.ground('#a9bf72')
    k.disc(0.86, '#c8c5b6', [0, 0.003, 0], 1.02, 0.86)
    k.box(0.92, 0.012, 0.58, '#58a653', [0, 0.012, 0])
    k.box(0.8, 0.014, 0.46, C.turf, [0, 0.015, 0])
    for (const x of [-0.38, -0.19, 0, 0.19, 0.38]) k.box(0.006, 0.002, 0.43, C.white, [x, 0.024, 0])
    for (const z of [-0.215, 0.215]) k.box(0.766, 0.002, 0.006, C.white, [0, 0.024, z])
    for (const s of [-1, 1]) {
      k.add(new THREE.RingGeometry(0.12, 0.127, 24, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), C.white, [s * 0.38, 0.025, 0], { rx: -Math.PI / 2 })
      k.box(0.012, 0.05, 0.08, C.white, [s * 0.392, 0.045, 0])
    }
    // oval bowl, stepped seating in blocks of colour
    const cols = [C.saffron, C.white, C.turf, C.yellow]
    const N = 60
    for (let row = 0; row < 6; row++)
      for (let i = 0; i < N; i++) {
        const a = (i / N) * 6.283
        if (Math.abs(Math.sin(a * 2)) < 0.07) continue
        const rx = 0.56 + row * 0.045
        const rz = 0.41 + row * 0.045
        const len = (6.283 * rx) / N
        const front = Math.sin(a) > 0.2
        const hh = 0.05 + row * (front ? 0.026 : 0.045)
        k.box(len * 0.96, hh, 0.046, row === 5 ? C.concrete : cols[Math.floor(i / 5) % 4], [Math.cos(a) * rx, hh / 2, Math.sin(a) * rz], { ry: -a + Math.PI / 2 })
      }
    // roof over the far side
    for (let i = 0; i < 30; i++) {
      const a = Math.PI + 0.12 + (i / 30) * (Math.PI - 0.24)
      k.box(0.09, 0.012, 0.23, i % 2 ? C.white : '#e6ecf0', [Math.cos(a) * 0.76, 0.4, Math.sin(a) * 0.6], { ry: -a + Math.PI / 2, rx: 0 })
      if (i % 3 === 0) k.cyl(0.008, 0.008, 0.42, C.steel, [Math.cos(a) * 0.84, 0.2, Math.sin(a) * 0.68], {}, 6)
    }
    for (const [x, z] of [[-0.72, 0.56], [0.72, 0.56], [-0.74, -0.52], [0.74, -0.52]]) {
      k.cyl(0.008, 0.016, 0.8, C.steel, [x, 0.4, z], {}, 8)
      k.box(0.14, 0.09, 0.02, C.white, [x, 0.82, z], { ry: Math.atan2(-x, -z), rx: 0.25 })
    }
    for (let i = 0; i < 9; i++) k.tree('mango', Math.cos(i * 0.42 + 0.0) * 0.93, Math.sin(i * 0.42 + 0.0) * 0.93, 0.2)
  },

  garden(k) {
    k.ground(C.lawn)
    k.box(0.16, 0.008, 1.3, C.path, [0, 0.004, 0.32])
    k.disc(0.46, C.path, [0, 0.005, -0.22])
    k.disc(0.4, C.stone, [0, 0.008, -0.22])
    k.tower(0, -0.3, 0.92, 0, '#ffb35c', C.saffron)
    k.tower(-0.44, -0.24, 0.46, 0, C.white, C.saffron)
    k.tower(0.44, -0.24, 0.46, 0, C.white, C.saffron)
    k.tower(-0.3, -0.64, 0.38, 0, C.stone, C.red)
    k.tower(0.3, -0.64, 0.38, 0, C.stone, C.red)
    // gate
    for (const s of [-1, 1]) {
      k.box(0.07, 0.26, 0.07, C.saffron, [s * 0.15, 0.13, 0.78])
      k.ball(0.035, C.yellow, [s * 0.15, 0.29, 0.78])
    }
    k.box(0.4, 0.06, 0.07, C.white, [0, 0.27, 0.78])
    k.add(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 20, 1, false, -Math.PI / 2, Math.PI), C.red, [0, 0.3, 0.78], { rx: -Math.PI / 2 })
    // clipped hedges and marigolds
    for (const s of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const z = 0.18 + i * 0.13
        k.box(0.3, 0.05, 0.03, '#3d8045', [s * 0.32, 0.025, z])
        k.box(0.28, 0.026, 0.035, i % 2 ? C.saffron : C.yellow, [s * 0.32, 0.015, z + 0.05])
        k.bush(s * 0.12, z, 0.032)
      }
    k.person(0.03, 0.5, C.red).person(-0.03, 0.4, C.turf).person(0.02, 0.15, C.yellow).person(0.05, 0.62, C.white)
    scatter(k, ['mango', 'sal', 'mango'], 17, (x, z) => Math.abs(x) > 0.55 || z < -0.75, [0.3, 0.44])
  },

  flowers(k) {
    k.ground(C.lawn)
    const cols = ['#e5447a', C.yellow, '#fbfaf4', '#d4382c', '#8b5fc7', C.saffron]
    k.disc(0.6, C.path, [0, 0.003, 0.05])
    for (let ring = 0; ring < 4; ring++) {
      const rad = 0.2 + ring * 0.115
      k.flatRing(rad - 0.032, rad + 0.032, '#5c8f43', 0.007, 0, 0.05)
      const n = 18 + ring * 12
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283
        if (Math.abs(Math.sin(a * 2)) < 0.13 / (rad * 2.4)) continue
        k.ball(0.021 + k.r() * 0.009, cols[(ring + Math.floor(i / (n / 4))) % 6], [Math.cos(a) * rad, 0.025, Math.sin(a) * rad + 0.05])
      }
    }
    k.box(0.05, 0.006, 1.75, C.path, [0, 0.009, 0.05])
    k.box(1.75, 0.006, 0.05, C.path, [0, 0.009, 0.05])
    k.cyl(0.13, 0.14, 0.04, C.stone, [0, 0.02, 0.05])
    k.cyl(0.11, 0.11, 0.01, C.water, [0, 0.043, 0.05])
    k.cyl(0.02, 0.03, 0.13, C.stone, [0, 0.1, 0.05])
    k.cyl(0.07, 0.03, 0.03, C.stone, [0, 0.17, 0.05])
    // swings
    for (const x of [-0.12, 0.12]) k.box(0.012, 0.24, 0.012, C.red, [-0.66 + x, 0.12, 0.42], { rz: 0 })
    k.box(0.26, 0.012, 0.012, C.red, [-0.66, 0.24, 0.42])
    for (const x of [-0.05, 0.05]) { k.box(0.003, 0.16, 0.003, C.tar, [-0.66 + x, 0.16, 0.44], { rx: 0.2 }); k.box(0.05, 0.006, 0.03, C.yellow, [-0.66 + x, 0.08, 0.455]) }
    k.person(0.02, 0.7, C.turf).person(0.45, 0.06, C.red).person(-0.25, 0.44, C.white)
    scatter(k, ['mango', 'palash', 'mango', 'sal'], 19, (x, z) => Math.hypot(x, z - 0.05) > 0.68 && z < 0.5 && Math.abs(x) > 0.08, [0.3, 0.46])
  },

  deer(k) {
    const h = (x, z) => (fbm(x * 2 + 5, z * 2 + 8, 2) - 0.4) * 0.13
    k.ground('#a3b85a', h, (x, y, z) => (fbm(x * 4 + 2, z * 4 + 6, 3) > 0.6 ? C.dry : null))
    const deer = (x, z, a, s = 1, stag, graze) => {
      const y = h(x, z)
      const fur = '#c07a3f'
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      const p = (dx, dy, dz) => [x + (dx * ca + dz * sa) * s, y + dy * s, z + (-dx * sa + dz * ca) * s]
      k.ball(0.05 * s, fur, p(0, 0.125, 0), { s: [1.7, 0.95, 0.85], ry: a })
      for (const dx of [-0.055, 0.055]) for (const dz of [-0.022, 0.022]) k.cyl(0.007 * s, 0.005 * s, 0.1 * s, '#9c5f2f', p(dx, 0.05, dz), {}, 6)
      const hx = graze ? 0.14 : 0.115
      const hy = graze ? 0.06 : 0.235
      k.cyl(0.013 * s, 0.022 * s, 0.11 * s, fur, p(0.092, graze ? 0.1 : 0.18, 0), { ry: a, rz: graze ? -2.1 : -0.35 }, 8)
      k.ball(0.023 * s, fur, p(hx, hy, 0), { s: [1.5, 0.9, 0.85], ry: a })
      k.ball(0.014 * s, C.white, p(-0.085, 0.135, 0))
      for (const e of [-1, 1]) {
        k.ball(0.009 * s, fur, p(hx - 0.02, hy + 0.022, e * 0.02), { s: [0.6, 1.5, 0.8] })
        if (stag) { k.cyl(0.002, 0.004, 0.09 * s, '#6b4a2c', p(hx - 0.02, hy + 0.06, e * 0.028), { rx: e * 0.4 }, 5); k.cyl(0.002, 0.003, 0.045 * s, '#6b4a2c', p(hx + 0.004, hy + 0.075, e * 0.036), { rz: -0.8 }, 5) }
      }
      for (let i = 0; i < 7; i++) k.ball(0.006 * s, C.white, p((k.r() - 0.5) * 0.11, 0.15 + k.r() * 0.018, (k.r() > 0.5 ? 1 : -1) * 0.031))
    }
    deer(0.02, 0.42, 0.5, 1.5, true)
    deer(-0.34, 0.3, 2.7, 1.3, false, true)
    deer(0.38, 0.22, 3.4, 1.35)
    deer(-0.08, 0.02, -0.4, 1.25, false, true)
    deer(0.18, 0.62, 2.9, 0.95)
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * 6.283
      k.box(0.018, 0.13, 0.018, C.wood, [Math.cos(a) * 0.95, h(Math.cos(a) * 0.95, Math.sin(a) * 0.95) + 0.06, Math.sin(a) * 0.95])
      for (const y of [0.05, 0.1]) k.box(0.138, 0.012, 0.008, C.wood, [Math.cos(a + 0.07) * 0.95, h(Math.cos(a) * 0.95, Math.sin(a) * 0.95) + y, Math.sin(a + 0.07) * 0.95], { ry: -a - 0.07 + Math.PI / 2 })
    }
    scatter(k, ['sal', 'sal', 'mango', 'palash'], 18, (x, z) => z < -0.12 && Math.hypot(x, z) < 0.86, [0.48, 0.78])
    for (let i = 0; i < 16; i++) k.bush((k.r() - 0.5) * 1.4, (k.r() - 0.5) * 1.2, 0.03 + k.r() * 0.02, ['#5e8c3a', '#c3cf6a'])
  },

  confluence(k) {
    // two channels from the back meet and leave at the front
    const river = (x, z) => {
      const left = Math.abs(x + 0.08 - (z + 0.05) * 0.85) // from back left
      const right = Math.abs(x + 0.08 + (z + 0.05) * 0.95)
      const w = 0.17
      if (z < -0.05) return Math.min(left, right) - w
      return Math.abs(x + 0.08 - Math.max(0, z) * 0.12) - (w + 0.1)
    }
    const h = (x, z) => {
      const d = river(x, z)
      return d < 0 ? -0.075 : Math.min(0.03, -0.075 + d * 1.6) + Math.max(0, d - 0.12) * 0.12
    }
    k.ground(C.grass, h, (x, y, z) => { const d = river(x, z); return d < 0.055 ? '#dcc592' : null })
    // water, greener Sankh and bluer Koel
    const N = 90
    const pos = []
    const col = []
    const c1 = new THREE.Color('#4fae9f')
    const c2 = new THREE.Color('#3f8fd0')
    const c3 = new THREE.Color('#2f7fae')
    const c = new THREE.Color()
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        const q = [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => [((i + a) / N) * 2 - 1, ((j + b) / N) * 2 - 1])
        if (q.some(([x, z]) => Math.hypot(x, z) > 0.998) || !q.some(([x, z]) => river(x, z) < 0.035)) continue
        for (const [x, z] of q) {
          pos.push(x, -0.045, z)
          c.lerpColors(c1, c2, THREE.MathUtils.smoothstep(x + 0.08, -0.05, 0.05)).lerp(c3, THREE.MathUtils.smoothstep(z, -0.05, 0.6) * 0.8)
          if (fbm(x * 14, z * 5 + 3, 2) > 0.66) c.lerp(new THREE.Color('#fff'), 0.28)
          col.push(c.r, c.g, c.b)
        }
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    k.solids.push(g)
    // ghat steps and temple on the right bank
    for (let i = 0; i < 7; i++) k.box(0.05, 0.03 + i * 0.022, 0.56, i % 2 ? C.stone : C.stone2, [0.27 + i * 0.045, -0.06 + (0.03 + i * 0.022) / 2, 0.32])
    k.box(0.27, 0.13, 0.46, C.stone, [0.7, 0.015, 0.32])
    k.tower(0.68, 0.3, 0.6, 0.08, '#f0d9b0', C.saffron)
    k.box(0.12, 0.1, 0.1, C.white, [0.7, 0.13, 0.52])
    k.ball(0.05, C.saffron, [0.7, 0.18, 0.52])
    // boats
    for (const [x, z, a, col] of [[-0.12, 0.42, 1.3, C.red], [0.05, 0.12, 0.5, C.yellow]]) {
      k.ball(0.075, C.wood, [x, -0.036, z], { s: [1.5, 0.35, 0.5], ry: a })
      k.box(0.08, 0.012, 0.055, col, [x, 0.02, z], { ry: a })
      k.box(0.004, 0.045, 0.04, C.tar, [x, -0.002, z], { ry: a })
    }
    k.person(0.36, 0.2, C.red, 0.0).person(0.4, 0.42, C.white, 0.02).person(0.44, 0.3, C.turf, 0.05)
    scatter(k, ['sal', 'mango', 'palash'], 22, (x, z) => river(x, z) > 0.16 && !(x > 0.2 && z > -0.05), [0.28, 0.46])
  },

  dam(k, { wide = 1 } = {}) {
    const wall = (x) => -0.12 - (1 - x * x) * 0.1 * wide // gentle arc
    const h = (x, z) => {
      const back = z < wall(x)
      const bank = Math.max(0, Math.abs(x) - 0.62) * 1.0
      const hills = back ? Math.max(0, Math.hypot(x, z) - 0.72) * 1.3 * fbm(x * 5 + 3, z * 5 + 1, 2) * 1.4 : 0
      return back ? Math.max(0.05, 0.05 + hills + bank * 0.5) : bank * 0.42 + (Math.abs(x) < 0.36 ? -0.03 : 0)
    }
    k.ground(C.grass, h, (x, y, z) => (z > 0 && Math.abs(x) < 0.34 && Math.abs(x) > 0.22 ? '#cdb98c' : null))
    // reservoir
    const s = new THREE.Shape()
    for (let i = 0; i <= 40; i++) { const x = -0.8 + (i / 40) * 1.6; s[i ? 'lineTo' : 'moveTo'](x, -wall(x)) }
    for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI; const r = 0.84 + Math.sin(i * 1.1) * 0.03; s.lineTo(Math.cos(a) * r * 0.96, Math.max(0.2, Math.sin(a) * r)) }
    k.add(new THREE.ShapeGeometry(s), C.water, [0, 0.2, 0], { rx: -Math.PI / 2 })
    for (let i = 0; i < 26; i++) k.box(0.05 + k.r() * 0.1, 0.002, 0.004, '#8fd0e6', [(k.r() - 0.5) * 1.1, 0.202, -0.3 - k.r() * 0.45])
    // wall, piers and spillway gates
    const n = 34
    for (let i = 0; i < n; i++) {
      const x = -0.86 + (i / (n - 1)) * 1.72
      const gate = Math.abs(x) < 0.34
      k.box(0.053, gate ? 0.19 : 0.27, 0.07, gate ? C.concrete2 : C.concrete, [x, gate ? 0.09 : 0.13, wall(x) + 0.02])
      k.box(0.053, 0.24, 0.05, C.concrete, [x, 0.06, wall(x) + 0.065], { rx: 0.35 })
      k.box(0.053, 0.022, 0.1, C.white, [x, 0.3, wall(x) + 0.02])
      k.box(0.053, 0.008, 0.006, C.yellow, [x, 0.335, wall(x) + 0.066])
      k.box(0.006, 0.03, 0.006, C.yellow, [x, 0.32, wall(x) + 0.066])
    }
    for (let i = 0; i < 6; i++) {
      const x = -0.3 + i * 0.12
      k.box(0.026, 0.42, 0.13, C.concrete, [x, 0.2, wall(x) + 0.05])
      if (i < 5) {
        const m = x + 0.06
        k.box(0.09, 0.1, 0.012, C.red, [m, 0.235, wall(m) + 0.045])
        for (let j = 0; j < 9; j++) {
          const t = j / 8
          k.box(0.088, 0.045, 0.03, j % 2 ? C.foam : '#cfeaf2', [m, 0.17 - t * t * 0.18, wall(m) + 0.1 + t * 0.14], { rx: -1.1 + t * 0.9 })
        }
      }
    }
    k.box(0.74, 0.014, 0.09, C.white, [0, 0.415, wall(0) + 0.05])
    // tail water
    for (let i = 0; i < 12; i++) {
      const z = 0.0 + i * 0.077
      k.box(Math.min(0.56, 2 * Math.sqrt(Math.max(0, 0.98 - z * z))) - i * 0.012, 0.012, 0.08, i < 2 ? '#bfe4ee' : C.water, [0, -0.018, z])
    }
    for (let i = 0; i < 30; i++) k.ball(0.012 + k.r() * 0.02, C.foam, [(k.r() - 0.5) * 0.54, -0.008, 0.06 + k.r() * 0.12], { s: [1, 0.5, 1] })
    // picnic on the bank
    for (const [x, z, c] of [[0.56, 0.36, C.red], [0.68, 0.2, C.turf], [-0.56, 0.4, C.yellow]]) {
      k.box(0.13, 0.006, 0.1, c, [x, h(x, z) + 0.012, z], { ry: x })
      k.box(0.05, 0.008, 0.035, C.white, [x, h(x, z) + 0.018, z], { ry: x })
      k.person(x + 0.04, z + 0.07, C.white, h(x, z)).person(x - 0.08, z, C.saffron, h(x, z))
    }
    scatter(k, ['sal', 'mango', 'palash', 'sal'], 26, (x, z) => (z > 0.02 ? Math.abs(x) > 0.42 && !(Math.abs(Math.abs(x) - 0.6) < 0.16 && z > 0.1 && z < 0.5) : Math.hypot(x, z) > 0.9 && z < -0.25), [0.24, 0.42])
  },

  // Pitamahal: a long earthen embankment with a road on top
  embankment(k) {
    const mid = (x) => 0.02 + x * x * 0.34 - 0.12
    const h = (x, z) => {
      const d = z - mid(x) // negative is the water side
      if (d < -0.16) return Math.max(0.05, (Math.hypot(x, z + 0.05) - 0.76) * 1.1 * (0.5 + fbm(x * 6, z * 6, 2)))
      if (d < 0) return 0.05 + ((d + 0.16) / 0.16) * 0.19
      if (d < 0.07) return 0.24
      return Math.max(0, 0.24 - (d - 0.07) * 0.95)
    }
    k.ground(C.grass, h, (x, y, z) => {
      const d = z - mid(x)
      if (d > -0.005 && d < 0.075) return '#d7c3a0'
      if (d > -0.17 && d <= -0.005) return fbm(x * 30, z * 30, 2) > 0.5 ? '#b8b3a4' : '#9d998c'
      return null
    })
    const s = new THREE.Shape()
    for (let i = 0; i <= 40; i++) { const x = -0.78 + (i / 40) * 1.56; s[i ? 'lineTo' : 'moveTo'](x, -(mid(x) - 0.09)) }
    for (let i = 0; i <= 50; i++) { const a = (i / 50) * Math.PI; const r = 0.83 + Math.sin(i * 0.7) * 0.03; s.lineTo(Math.cos(a) * r, Math.max(-0.1 + Math.abs(Math.cos(a)) * 0.05, Math.sin(a) * r)) }
    k.add(new THREE.ShapeGeometry(s), C.water, [0, 0.125, 0], { rx: -Math.PI / 2 })
    for (let i = 0; i < 34; i++) k.box(0.05 + k.r() * 0.13, 0.002, 0.004, '#8fd0e6', [(k.r() - 0.5) * 1.15, 0.128, -0.24 - k.r() * 0.46])
    // white marker posts and the intake tower
    for (let i = 0; i < 25; i++) { const x = -0.84 + i * 0.07; k.box(0.012, 0.035, 0.012, i % 2 ? C.white : C.red, [x, 0.255, mid(x) + 0.002]) }
    k.cyl(0.055, 0.06, 0.34, C.concrete, [0.3, 0.17, -0.3])
    k.cyl(0.075, 0.075, 0.02, C.white, [0.3, 0.35, -0.3])
    k.add(new THREE.ConeGeometry(0.085, 0.07, 20), C.red, [0.3, 0.43, -0.3])
    k.cyl(0.05, 0.05, 0.05, C.white, [0.3, 0.38, -0.3])
    for (let i = 0; i < 6; i++) k.box(0.02, 0.01, 0.045, C.wood, [0.3, 0.26, -0.25 + i * 0.045])
    for (const [x, z, a, c] of [[-0.3, -0.42, 0.6, C.red], [-0.05, -0.6, -0.4, C.yellow]]) {
      k.ball(0.07, C.wood, [x, 0.135, z], { s: [1.5, 0.35, 0.5], ry: a })
      k.box(0.05, 0.012, 0.05, c, [x, 0.17, z], { ry: a })
    }
    for (const [x, z, c] of [[-0.12, 0.6, C.red], [0.2, 0.52, C.turf], [0.05, 0.8, C.yellow]]) {
      const y = h(x, z)
      k.box(0.17, 0.006, 0.13, c, [x, y + 0.012, z], { ry: x * 2 })
      k.box(0.06, 0.01, 0.045, C.white, [x, y + 0.02, z], { ry: x })
      k.person(x + 0.05, z + 0.04, C.white, y).person(x - 0.08, z, C.saffron, y).person(x, z - 0.06, C.red, y)
    }
    k.person(-0.3, mid(-0.3) + 0.04, C.turf, 0.24).person(-0.24, mid(-0.24) + 0.04, C.red, 0.24)
    scatter(k, ['sal', 'mango', 'palash', 'mango'], 21, (x, z) => (z > mid(x) + 0.28 ? Math.abs(x) > 0.42 : Math.hypot(x, z) > 0.88 && z < -0.3), [0.26, 0.42])
  },

  // Biju Patnaik: an open turf with one long stand
  turf(k) {
    k.ground(C.lawn)
    k.box(1.34, 0.01, 0.86, '#58a653', [0, 0.008, 0.16])
    k.box(1.18, 0.012, 0.7, '#2f9a5b', [0, 0.012, 0.16])
    k.box(1.06, 0.012, 0.6, '#3aa968', [0, 0.014, 0.16])
    for (const x of [-0.52, -0.26, 0, 0.26, 0.52]) k.box(0.008, 0.002, 0.6, C.white, [x, 0.022, 0.16])
    for (const z of [-0.14, 0.46]) k.box(1.05, 0.002, 0.008, C.white, [0, 0.022, z])
    for (const s of [-1, 1]) {
      k.add(new THREE.RingGeometry(0.15, 0.158, 24, 1, s > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), C.white, [s * 0.52, 0.0225, 0.16], { rx: -Math.PI / 2 })
      k.box(0.03, 0.07, 0.11, C.white, [s * 0.545, 0.055, 0.16])
    }
    for (let r = 0; r < 6; r++)
      for (let i = 0; i < 14; i++) k.box(0.082, 0.04 + r * 0.035, 0.05, [C.saffron, C.white, '#2f9a5b'][Math.floor(i / 4.7) % 3], [-0.56 + i * 0.086, (0.04 + r * 0.035) / 2, -0.38 - r * 0.05])
    for (let i = 0; i < 8; i++) k.cyl(0.008, 0.008, 0.48, C.steel, [-0.58 + i * 0.166, 0.24, -0.68], {}, 6)
    k.box(1.26, 0.014, 0.34, C.white, [0, 0.49, -0.56], { rx: -0.12 })
    for (const [x, z] of [[-0.78, 0.5], [0.78, 0.5], [-0.76, -0.34], [0.76, -0.34]]) {
      k.cyl(0.008, 0.016, 0.72, C.steel, [x, 0.36, z], {}, 8)
      k.box(0.13, 0.08, 0.02, C.white, [x, 0.74, z], { ry: Math.atan2(-x, -z), rx: 0.25 })
    }
    for (const [x, z, c] of [[-0.3, 0.1, C.red], [-0.1, 0.3, C.turf], [0.1, 0.05, C.red], [0.34, 0.24, C.turf], [0.2, 0.36, C.red], [-0.42, 0.3, C.turf], [0.46, 0.14, C.yellow]]) k.person(x, z, c, 0.02)
    k.ball(0.009, C.white, [0.02, 0.03, 0.18])
    scatter(k, ['mango', 'sal', 'palash'], 15, (x, z) => Math.abs(x) > 0.72 && Math.abs(z - 0.5) > 0.12 || z > 0.72, [0.22, 0.34])
  },
}

const cache = {}
/** Returns a fresh group that shares geometry with earlier copies. */
export function miniature(scene) {
  if (!cache[scene]) {
    const k = new Kit(scene.length * 13 + 5)
    scenes[scene](k)
    cache[scene] = k.build()
  }
  return cache[scene].clone()
}

export function addLights(scene, { shadow = 3, size = 1024 } = {}) {
  scene.add(new THREE.HemisphereLight('#e4f1ff', '#b89a6a', 1.9))
  const sun = new THREE.DirectionalLight('#fff0d2', 2.7)
  sun.position.set(-3, 5, 3.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(size, size)
  Object.assign(sun.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 0.5, far: 20 })
  sun.shadow.bias = -0.0015
  sun.shadow.normalBias = 0.01
  scene.add(sun)
  return sun
}

const pictures = {}
let studio
/** Photograph a miniature once and return an image URL (transparent background). */
export function picture(name) {
  if (pictures[name]) return pictures[name]
  if (!studio) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    renderer.setSize(640, 560)
    renderer.shadowMap.enabled = true
    const scene = new THREE.Scene()
    addLights(scene, { shadow: 1.6 })
    const camera = new THREE.PerspectiveCamera(26, 640 / 560, 0.1, 30)
    camera.position.set(0.0, 2.75, 4.7)
    camera.lookAt(0, 0.3, 0)
    studio = { renderer, scene, camera }
  }
  const { renderer, scene, camera } = studio
  const m = miniature(name)
  m.rotation.y = -0.32
  scene.add(m)
  renderer.render(scene, camera)
  pictures[name] = renderer.domElement.toDataURL('image/webp', 0.92)
  scene.remove(m)
  return pictures[name]
}
export function closeStudio() {
  studio?.renderer.dispose()
  studio?.renderer.forceContextLoss()
  studio = null
}
