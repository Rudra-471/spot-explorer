import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm, rng, lerp, clamp, smoothstep } from '../lib/noise.js'
import { forest, paint, uTime } from '../three/foliage.js'
import { gantry, milestone } from '../three/stone.js'
import { miniature } from '../three/miniatures.js'
import { fieldsGLSL } from '../three/fields.js'
import { KM, ROAD_HALF, WATER_Y, RIVER_Z, groundY, inPlace, kmAt, nearRiver, places, roadX, roadY } from './road.js'

const START = 30
const END = -330

/* ---------- pieces ---------- */

function ribbon(half, lift, z0 = START, z1 = END, step = 1.5) {
  const pos = []
  const uv = []
  const idx = []
  const n = Math.ceil((z0 - z1) / step)
  for (let i = 0; i <= n; i++) {
    const z = z0 - i * step
    const x = roadX(z)
    const dx = roadX(z - 0.1) - x
    const len = Math.hypot(dx, 0.1)
    const nx = 0.1 / len
    const nz = dx / len
    for (const s of [-1, 1]) {
      pos.push(x + s * half * nx, roadY(z) + lift, z + s * half * nz)
      uv.push(s < 0 ? 0 : 1, -z / 8)
    }
    if (i < n) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function roadTexture() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 640
  const g = c.getContext('2d')
  g.fillStyle = '#4a525b'
  g.fillRect(0, 0, 512, 640)
  const r = rng(4)
  for (let i = 0; i < 9000; i++) {
    const l = r() > 0.5 ? 255 : 0
    g.fillStyle = `rgba(${l},${l},${l},${r() * 0.09})`
    g.fillRect(r() * 512, r() * 640, 2 + r() * 2, 2 + r() * 2)
  }
  // tyre wear
  for (const x of [120, 210, 302, 392]) {
    const w = g.createLinearGradient(x - 34, 0, x + 34, 0)
    w.addColorStop(0, 'rgba(20,24,30,0)')
    w.addColorStop(0.5, 'rgba(20,24,30,.16)')
    w.addColorStop(1, 'rgba(20,24,30,0)')
    g.fillStyle = w
    g.fillRect(x - 34, 0, 68, 640)
  }
  g.fillStyle = '#f3f1e6'
  g.fillRect(22, 0, 11, 640)
  g.fillRect(479, 0, 11, 640)
  g.fillRect(250, 90, 12, 300)
  const t = new THREE.CanvasTexture(c)
  t.wrapT = THREE.RepeatWrapping
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 12
  return t
}

function buildLand() {
  const W = 260
  const L = START - END + 60
  const g = new THREE.PlaneGeometry(W, L, 150, 220)
  g.rotateX(-Math.PI / 2)
  g.translate(0, 0, (START + END) / 2)
  const p = g.attributes.position
  // denser near the road: squeeze columns towards the centre
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) / (W / 2)
    const z = p.getZ(i)
    const x = roadX(z) + Math.sign(t) * (Math.abs(t) * 0.35 + Math.abs(t) ** 2.4 * 0.65) * (W / 2)
    p.setXYZ(i, x, groundY(x, z), z)
  }
  g.computeVertexNormals()
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' })
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;')
    s.fragmentShader =
      `varying vec3 vW;\n${fieldsGLSL}\n` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 land = landColour(vW.xz, vW.y, normalize(vNormal), .12);
        land = mix(vec3(.72,.55,.33), land, smoothstep(${(WATER_Y + 0.1).toFixed(2)}, ${(WATER_Y + 1.4).toFixed(2)}, vW.y));
        diffuseColor.rgb = land;`,
      )
  }
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  return mesh
}

function buildBridge() {
  const parts = []
  const beam = (a, b, t, color) => {
    const d = new THREE.Vector3().subVectors(b, a)
    const g = new THREE.BoxGeometry(t, t, d.length())
    g.applyMatrix4(
      new THREE.Matrix4()
        .makeTranslation(...a.clone().addScaledVector(d, 0.5).toArray())
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()))),
    )
    parts.push(paint(g, color))
  }
  const steel = '#6d93a0'
  const n = 7
  const len = 3.7
  const z0 = RIVER_Z + (n * len) / 2
  const at = (i, s, y) => {
    const z = z0 - i * len
    return new THREE.Vector3(roadX(z) + s * (ROAD_HALF + 0.55), roadY(z) + y, z)
  }
  const H = 5.4
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      beam(at(i, s, 0), at(i + 1, s, 0), 0.3, steel)
      beam(at(i, s, 1), at(i + 1, s, 1), 0.09, '#e9e8df')
      if (i > 0 && i < n - 1) beam(at(i, s, H), at(i + 1, s, H), 0.26, steel)
      if (i > 0) beam(at(i, s, 0), at(i, s, H), 0.19, steel)
      if (i === 0) beam(at(0, s, 0), at(1, s, H), 0.28, steel)
      else if (i === n - 1) beam(at(n - 1, s, H), at(n, s, 0), 0.28, steel)
      else beam(at(i, s, i < n / 2 ? H : 0), at(i + 1, s, i < n / 2 ? 0 : H), 0.17, steel)
    }
  for (let i = 1; i < n; i++) {
    beam(at(i, -1, H), at(i, 1, H), 0.2, steel)
    if (i < n - 1) {
      beam(at(i, -1, H), at(i + 1, 1, H), 0.09, steel)
      beam(at(i, 1, H), at(i + 1, -1, H), 0.09, steel)
    }
  }
  for (const i of [1.5, 3.5, 5.5]) {
    const g = new THREE.BoxGeometry(7.4, 7, 1.1)
    const c = at(i, 0, -4)
    parts.push(paint(g.translate(roadX(c.z), c.y, c.z), '#c9c1ad'))
  }
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshLambertMaterial({ vertexColors: true }))
  m.castShadow = m.receiveShadow = true
  return m
}

function buildGrass(count) {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 96
  const g = c.getContext('2d')
  const r = rng(12)
  for (let i = 0; i < 46; i++) {
    const x = 10 + r() * 108
    const h = 40 + r() * 52
    const l = 175 + r() * 80
    g.fillStyle = `rgb(${l},${l},${l * 0.92})`
    g.beginPath()
    g.moveTo(x - 3.5, 96)
    g.quadraticCurveTo(x, 96 - h * 0.5, x + (r() - 0.5) * 34, 96 - h)
    g.quadraticCurveTo(x + 3, 96 - h * 0.4, x + 3.5, 96)
    g.fill()
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const a = new THREE.PlaneGeometry(1, 0.7).translate(0, 0.33, 0)
  const geo = mergeGeometries([a, a.clone().rotateY(Math.PI / 2)])
  const nor = geo.attributes.normal
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0)
  const mat = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += sin(uTime*1.7 + instanceMatrix[3].x*.8 + instanceMatrix[3].z*.6) * .14 * position.y;')
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  const M = new THREE.Matrix4()
  const col = new THREE.Color()
  const cols = ['#7fae45', '#a5bf52', '#d3c264', '#5f9a44']
  let i = 0
  while (i < count) {
    const z = START - r() * (START - END - 40)
    const s = r() > 0.5 ? 1 : -1
    const x = roadX(z) + s * (ROAD_HALF + 1 + r() ** 2 * 15)
    if (nearRiver(x, z) || inPlace(x, z, 0)) continue
    const k = 0.55 + r() * 0.8
    M.makeRotationY(r() * 6).scale(new THREE.Vector3(k, k, k)).setPosition(x, groundY(x, z) - 0.03, z)
    mesh.setMatrixAt(i, M)
    mesh.setColorAt(i, col.set(cols[Math.floor(r() * 4)]))
    i++
  }
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}

function plantTrees(lite) {
  const group = new THREE.Group()
  const lists = { sal: [], mango: [], palash: [] }
  const r = rng(77)
  const want = lite ? 520 : 1150
  let n = 0
  for (let t = 0; t < 40000 && n < want; t++) {
    const z = START - r() * (START - END - 12)
    const s = r() > 0.5 ? 1 : -1
    const d = 6.5 + r() ** 1.7 * 86
    const x = roadX(z) + s * d
    if (nearRiver(x, z) || inPlace(x, z)) continue
    // keep the sky clear behind the headline
    if (s < 0 && z > -72 && d < 60) continue
    // and the view of the reservoir at the last stop
    if (s > 0 && z < -244 && d < 34) continue
    const grove = fbm(x * 0.05 + 30, z * 0.05 + 8, 3)
    if (d > 11 && grove < 0.5) continue
    if (d <= 11 && r() > 0.35) continue
    const k = fbm(x * 0.08, z * 0.08 + 60, 2)
    const kind = k > 0.66 || r() > 0.93 ? 'palash' : d > 30 ? 'sal' : r() > 0.45 ? 'mango' : 'sal'
    const size = (kind === 'sal' ? 6.2 : kind === 'mango' ? 5 : 4.6) * (0.7 + r() * 0.6)
    lists[kind].push({ x, y: groundY(x, z) - 0.1, z, s: size })
    n++
  }
  for (const k in lists) group.add(forest(k, lists[k], { shadows: !lite, cards: lite ? 46 : 76, size: lite ? 0.75 : 0.56 }))
  return group
}

function buildStones() {
  const g = new THREE.Group()
  const put = (o, z, side, off, s) => {
    const x = roadX(z) + side * (ROAD_HALF + off)
    o.position.set(x, roadY(z) - 0.1, z)
    o.scale.setScalar(s)
    o.rotation.y = -0.2 * side
    g.add(o)
  }
  for (const km of [0, 5, 15, 25]) put(milestone({ number: String(km), place: 'Home', hindi: 'घर' }), -km * KM - 9.2, 1, 0.55, 1.9)
  for (const km of [1, 2, 3, 4, 6, 7, 10, 12, 18, 20, 22]) put(milestone({ number: String(km), place: 'Home', hindi: 'घर' }), -km * KM - 7, 1, 0.8, 0.8)
  const sign = gantry([['Riverside', '10'], ['Lakeside', '16'], ['Big dam', '25']])
  sign.position.set(roadX(-31), roadY(-31) - 0.1, -31)
  g.add(sign)
  return g
}

/* ---------- sky ---------- */

const day = [
  // km, top of sky, horizon, sun colour, sun strength
  [0, '#6fb4dc', '#ffe3c2', '#ffe2b8', 2.7],
  [8, '#4d9fd8', '#d9eef2', '#fff4dc', 2.9],
  [17, '#5b9fd0', '#f4ead0', '#ffedc4', 2.8],
  [25, '#51719f', '#ffb56b', '#ffc27d', 2.7],
].map(([k, a, b, c, i]) => [k, new THREE.Color(a), new THREE.Color(b), new THREE.Color(c), i])

function mixDay(km, out) {
  let i = 0
  while (i < day.length - 2 && km > day[i + 1][0]) i++
  const t = clamp((km - day[i][0]) / (day[i + 1][0] - day[i][0]), 0, 1)
  out.top.lerpColors(day[i][1], day[i + 1][1], t)
  out.horizon.lerpColors(day[i][2], day[i + 1][2], t)
  out.sun.lerpColors(day[i][3], day[i + 1][3], t)
  out.power = lerp(day[i][4], day[i + 1][4], t)
}

function buildSky() {
  const uniforms = {
    top: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(-0.35, 0.3, -1).normalize() },
    uTime,
  }
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `
        varying vec3 d; uniform vec3 top, horizon, sunDir; uniform float uTime;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23)))*43758.5); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.1+3.; a*=.5; } return s; }
        void main(){
          vec3 v = normalize(d);
          vec3 c = mix(horizon, top, pow(smoothstep(-.02, .62, v.y), .7));
          float s = max(dot(v, sunDir), 0.);
          c += (horizon * .55 + .12) * pow(s, 14.) * .5;
          c = mix(c, vec3(1.,.97,.88), smoothstep(.9975, .9982, s));
          vec2 q = v.xz / (v.y + .16) * 1.5 + vec2(uTime * .006, 0.);
          float cl = smoothstep(.52, .8, fb(q)) * smoothstep(.03, .2, v.y);
          float lit = smoothstep(.45, .85, fb(q + sunDir.xz * .16));
          c = mix(c, mix(vec3(1.), mix(top, horizon, .6), lit * .55), cl * .85);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  m.frustumCulled = false
  return m
}

/* ---------- scene ---------- */

function Drive({ progress, onKm, lite, still }) {
  const { scene, camera, size } = useThree()
  const world = useMemo(() => {
    const g = new THREE.Group()
    g.add(buildLand())
    const shoulder = new THREE.Mesh(ribbon(ROAD_HALF + 1.15, 0.0), new THREE.MeshLambertMaterial({ color: '#c0714a' }))
    const road = new THREE.Mesh(ribbon(ROAD_HALF, 0.05), new THREE.MeshLambertMaterial({ map: roadTexture() }))
    shoulder.receiveShadow = road.receiveShadow = true
    g.add(shoulder, road, buildBridge(), buildGrass(lite ? 1400 : 4200), plantTrees(lite), buildStones())
    const water = new THREE.Mesh(new THREE.PlaneGeometry(260, 34).rotateX(-Math.PI / 2).translate(0, WATER_Y, RIVER_Z), new THREE.MeshLambertMaterial({ color: '#4a9fc4' }))
    water.receiveShadow = true
    g.add(water)
    for (const p of places) {
      const m = miniature(p.scene)
      m.position.set(p.x, p.y + 0.12, p.z)
      m.scale.setScalar(p.r)
      m.rotation.y = -p.side * 0.75
      g.add(m)
    }
    const sky = buildSky()
    const hemi = new THREE.HemisphereLight('#dcecff', '#b79a63', 1.7)
    const sun = new THREE.DirectionalLight('#fff', 2.8)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(lite ? 1024 : 2048)
    Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 160 })
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.05
    g.add(sky, hemi, sun, sun.target)
    return { g, sky, sun, out: { top: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), power: 1 } }
  }, [lite])

  const state = useRef({ t: progress.current, px: 0, py: 0 })
  const mouse = useRef([0, 0])
  useEffect(() => {
    const move = (e) => { mouse.current = [e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5] }
    addEventListener('pointermove', move, { passive: true })
    return () => removeEventListener('pointermove', move)
  }, [])

  useEffect(() => {
    scene.fog = new THREE.Fog('#fff', 45, 205)
    return () => { scene.fog = null }
  }, [scene])

  useFrame((_, dt) => {
    const s = state.current
    const k = still ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 5)
    s.t += (progress.current - s.t) * k
    s.px += (mouse.current[0] - s.px) * k * 0.6
    s.py += (mouse.current[1] - s.py) * k * 0.6
    if (!still) uTime.value += Math.min(dt, 0.1)
    const km = kmAt(s.t)
    const z = -km * KM
    const narrow = size.width < 700
    // rise a little between stops so the land opens up
    const between = Math.sin(clamp(s.t % 1, 0, 1) * Math.PI) ** 2 * (s.t < 3 ? 1 : 0)
    const lift = 2.5 + between * 1.6
    camera.position.set(roadX(z) - 0.9 + s.px * 0.9, roadY(z) + lift - s.py * 0.5, z)
    const a = z - 16
    camera.lookAt(roadX(a) + (narrow ? 1.2 : -0.6) + s.px * 3, roadY(a) + (narrow ? 2.2 : 3) + clamp(1 - s.t * 2.5, 0, 1) * 1.7 - between * 0.8 - s.py, a)
    const fov = narrow ? 62 : 50
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }

    const w = world
    mixDay(km, w.out)
    w.sky.position.copy(camera.position)
    w.sky.material.uniforms.top.value.copy(w.out.top)
    w.sky.material.uniforms.horizon.value.copy(w.out.horizon)
    const dusk = smoothstep(15, 25, km)
    w.sky.material.uniforms.sunDir.value.set(lerp(-0.02, -0.3, dusk), lerp(0.36, 0.17, dusk), -1).normalize()
    scene.fog.color.copy(w.out.horizon)
    w.sun.color.copy(w.out.sun)
    w.sun.intensity = w.out.power
    w.sun.target.position.set(camera.position.x, 0, z - 26)
    w.sun.position.set(camera.position.x - 34, 46 - dusk * 14, z - 6)
    onKm(km)
    window.__ready = true
  })
  return <primitive object={world.g} />
}

export default function RoadScene({ progress, onKm }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lite = matchMedia('(max-width: 800px)').matches
  return (
    <Canvas flat shadows="percentage" dpr={[1, lite ? 1.5 : 1.75]} camera={{ fov: 50, near: 0.2, far: 420 }} aria-hidden="true">
      <Drive progress={progress} onKm={onKm} lite={lite} still={still} />
    </Canvas>
  )
}
