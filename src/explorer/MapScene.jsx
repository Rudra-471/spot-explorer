import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { UNITS_PER_KM, toMap } from '../lib/geo.js'
import { fbm, rng } from '../lib/noise.js'
import { forest, trunkMaterial, uTime, paint } from '../three/foliage.js'
import { miniature } from '../three/miniatures.js'
import { milestone } from '../three/stone.js'
import { fieldsGLSL } from '../three/fields.js'
import { spots } from '../data/spots.js'
import { cityAmount, mapHeight, waterDist } from './mapData.js'

const VIEW = { 5: { dist: 41, size: 1.12 }, 15: { dist: 106, size: 2.85 }, 25: { dist: 160, size: 4.2 } }
const ring = { uRing: { value: 0.01 }, uCentre: { value: new THREE.Vector2() } }

function buildTerrain() {
  const g = new THREE.PlaneGeometry(200, 170, 250, 212).rotateX(-Math.PI / 2).translate(-8, 0, 0)
  const p = g.attributes.position
  const w = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    w[i] = waterDist(x, z)
    p.setY(i, mapHeight(x, z, w[i]))
  }
  g.setAttribute('aWater', new THREE.BufferAttribute(w, 1))
  g.computeVertexNormals()
  const m = new THREE.MeshLambertMaterial({ color: '#fff' })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ring, { uTime })
    s.vertexShader = 'attribute float aWater; varying float vWater; varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWater = aWater;')
    s.fragmentShader =
      `varying vec3 vW; varying float vWater; uniform float uRing, uTime; uniform vec2 uCentre;\n${fieldsGLSL}\n` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 live = landColour(vW.xz, vW.y, normalize(vNormal), .5);
          live = mix(live, srgb(86.,128.,66.), smoothstep(1.2, 3.4, vW.y) * .8);
          live = mix(srgb(226.,202.,146.), live, smoothstep(.12, .75, vWater));
          float rip = fn(vW.xz * vec2(1.6, 3.4) + vec2(uTime * .25, uTime * .1));
          vec3 water = mix(srgb(44.,128.,172.), srgb(88.,176.,208.), smoothstep(-1.8, 0., vWater));
          water = mix(water, srgb(214.,240.,246.), smoothstep(.76, .84, rip) * .45);
          live = mix(live, water, 1. - smoothstep(-.02, .06, vWater));

          // outside the ring the land is a printed contour map
          float lv = vW.y * 2.2;
          float cw = fwidth(lv);
          float ln = 1. - smoothstep(cw * .7, cw * 1.6, abs(fract(lv - .5) - .5));
          ln *= smoothstep(.2, .7, vW.y) * (1. - smoothstep(.35, .8, cw));
          vec3 paper = mix(srgb(229.,236.,234.), srgb(190.,158.,140.), ln * .8);
          paper = mix(paper, srgb(168.,206.,222.), 1. - smoothstep(-.02, .1, vWater));

          float d = distance(vW.xz, uCentre);
          float px = fwidth(d);
          float inside = 1. - smoothstep(uRing - .04, uRing + .04 + px, d);
          vec3 c = mix(paper, live, inside);
          float wBand = max(.0085 * uRing, px * 1.4);
          float band = 1. - smoothstep(wBand - px, wBand, abs(d - uRing));
          c = mix(c, srgb(255.,199.,31.), band);
          c *= 1. - .16 * smoothstep(uRing + uRing * .07, uRing, d) * (1. - inside);
          diffuseColor.rgb = c;
          float flat_ = 1. - inside;`,
        )
        // the paper part ignores most of the shading so it reads as print
        .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * mix(1., dot(outgoingLight, vec3(.333)) / max(dot(diffuseColor.rgb, vec3(.333)), .001), .35), flat_);\n#include <opaque_fragment>')
  }
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  return mesh
}

function plant(lite) {
  const group = new THREE.Group()
  const lists = { sal: [], mango: [], palash: [] }
  const r = rng(5)
  const want = lite ? 1200 : 3000
  const spotXZ = spots.map(toMap)
  let n = 0
  for (let t = 0; t < 60000 && n < want; t++) {
    const x = -8 + (r() - 0.5) * 150
    const z = (r() - 0.5) * 124
    const wd = waterDist(x, z)
    if (wd < 0.9) continue
    const grove = fbm(x * 0.09 + 50, z * 0.09, 3)
    const y = mapHeight(x, z, wd)
    if (grove < 0.52 && y < 1.4) continue
    if (cityAmount(x, z) > 0.2 && r() > 0.3) continue
    if (spotXZ.some(([a, b]) => Math.hypot(a - x, b - z) < 1.8)) continue
    const kind = r() > 0.9 ? 'palash' : y > 1 || r() > 0.5 ? 'sal' : 'mango'
    lists[kind].push({ x, y: y - 0.03, z, s: 0.85 + r() * 0.75 })
    n++
  }
  for (const k in lists) group.add(forest(k, lists[k], { ring, shadows: !lite, cards: 20 }))

  // the town: small flat-roofed blocks
  const box = paint(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), '#fff')
  const N = lite ? 260 : 620
  const homes = new THREE.InstancedMesh(box, trunkMaterial(ring), N)
  const M = new THREE.Matrix4()
  const c = new THREE.Color()
  const cols = ['#f3ead6', '#fbfaf4', '#e8c9a4', '#cfdde0', '#f0d08a', '#d9896a', '#b9d0a8']
  let i = 0
  for (let t = 0; t < 40000 && i < N; t++) {
    const x = Math.round((-14 + r() * 28) / 0.62) * 0.62 + (r() - 0.5) * 0.12
    const z = Math.round((-13 + r() * 18) / 0.62) * 0.62 + (r() - 0.5) * 0.12
    const wd = waterDist(x, z)
    if (wd < 1 || r() > cityAmount(x, z) * 0.9) continue
    if (spotXZ.some(([a, b]) => Math.hypot(a - x, b - z) < 1.35)) continue
    M.makeRotationY(0.12).scale(new THREE.Vector3(0.3 + r() * 0.2, 0.16 + r() ** 3 * 0.7, 0.3 + r() * 0.2)).setPosition(x, mapHeight(x, z, wd) - 0.02, z)
    homes.setMatrixAt(i, M)
    homes.setColorAt(i, c.set(cols[Math.floor(r() * cols.length)]))
    i++
  }
  homes.count = i
  homes.castShadow = homes.receiveShadow = true
  homes.frustumCulled = false
  group.add(homes)
  return group
}

/** Nudge crowded models apart so each can be seen. Display only. */
function layout(shown, size, centre) {
  const pts = shown.map((s) => ({ id: s.id, p: toMap(s) }))
  const min = size * 2.02
  for (let k = 0; k < 60; k++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i].p
        const b = pts[j].p
        const dx = b[0] - a[0] || 0.01
        const dz = b[1] - a[1]
        const d = Math.hypot(dx, dz)
        if (d < min) {
          const m = (min - d) / d / 2
          a[0] -= dx * m; a[1] -= dz * m; b[0] += dx * m; b[1] += dz * m
        }
      }
      // leave room for the "you are here" stone
      const a = pts[i].p
      const dx = a[0] - centre[0]
      const dz = a[1] - centre[1]
      const d = Math.hypot(dx, dz) || 0.01
      const keep = size * 1.35
      if (d < keep) { a[0] += (dx / d) * (keep - d); a[1] += (dz / d) * (keep - d) }
    }
  }
  return Object.fromEntries(pts.map((q) => [q.id, q.p]))
}

function World({ from, range, shown, activeId, openId, onOpen, onHover, labels, spin, lite, still, sheet }) {
  const { camera, size, scene } = useThree()
  const base = useMemo(() => {
    const g = new THREE.Group()
    g.add(buildTerrain(), plant(lite))
    g.add(new THREE.HemisphereLight('#eaf4ff', '#c4aa7a', 1.85))
    const sun = new THREE.DirectionalLight('#fff0d4', 2.6)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(lite ? 1024 : 2048)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 420
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.04
    g.add(sun, sun.target)
    const minis = Object.fromEntries(
      spots.map((s) => {
        const m = miniature(s.scene)
        m.userData.id = s.id
        m.scale.setScalar(0.0001)
        g.add(m)
        return [s.id, m]
      }),
    )
    return { g, sun, minis }
  }, [lite])

  const here = useMemo(() => milestone({ number: '0', place: from.name, hindi: 'आप यहाँ हैं' }), [from.name])
  const centre = useMemo(() => toMap(from), [from])
  const view = VIEW[range]
  const spotsAt = useMemo(() => layout(shown, view.size, centre), [shown, view, centre])

  const s = useRef(null)
  if (!s.current) s.current = { ring: 0.01, cx: centre[0], cz: centre[1], tx: centre[0], tz: centre[1], dist: view.dist * 1.5, el: 1.1, az: 0, ox: 0, oy: 0, size: view.size }
  const v = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    scene.fog = new THREE.Fog('#dfe9ea', 200, 420)
    return () => { scene.fog = null }
  }, [scene])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const q = s.current
    const k = still ? 1 : 1 - Math.exp(-dt * 3.4)
    const go = (key, to, f = k) => { q[key] += (to - q[key]) * f }
    if (!still) uTime.value += dt

    go('ring', range * UNITS_PER_KM, still ? 1 : 1 - Math.exp(-dt * 2.6))
    go('cx', centre[0]); go('cz', centre[1]); go('size', view.size)
    ring.uRing.value = q.ring
    ring.uCentre.value.set(q.cx, q.cz)

    const open = openId && base.minis[openId]
    const p = open ? spotsAt[openId] ?? toMap(spots.find((x) => x.id === openId)) : centre
    const portrait = size.width < 760
    const fit = portrait ? 1.55 : Math.max(1, 1.25 / Math.min(1.6, size.width / size.height))
    go('tx', p[0]); go('tz', p[1])
    go('dist', open ? view.size * (portrait ? 9.5 : 8.6) : view.dist * fit)
    go('el', open ? 0.5 : 0.86)
    go('az', open ? spin.current * 0.6 + 0.25 : spin.current)
    // shift the picture away from the cards or the details sheet
    go('ox', portrait ? 0 : open ? sheet / 2 : -size.width * 0.09)
    go('oy', open ? (portrait ? size.height * 0.27 : 0) : size.height * (portrait ? 0.09 : 0.1))

    const y = open ? view.size * 0.35 : 0
    camera.position.set(q.tx + Math.sin(q.az) * Math.cos(q.el) * q.dist, y + Math.sin(q.el) * q.dist, q.tz + Math.cos(q.az) * Math.cos(q.el) * q.dist)
    camera.lookAt(q.tx, y, q.tz)
    camera.setViewOffset(size.width, size.height, q.ox, q.oy, size.width, size.height)

    const spread = Math.min(84, q.dist * 0.62)
    base.sun.position.set(q.tx - spread * 0.9, spread * 1.5, q.tz + spread * 0.5)
    base.sun.target.position.set(q.tx, 0, q.tz)
    const sc = base.sun.shadow.camera
    if (Math.abs(sc.right - spread) > 0.5) { sc.left = sc.bottom = -spread; sc.right = sc.top = spread; sc.updateProjectionMatrix() }

    for (const spot of spots) {
      const m = base.minis[spot.id]
      const at = spotsAt[spot.id]
      const lit = spot.id === activeId || spot.id === openId
      // each model waits for the ring to reach it
      const reached = at && Math.hypot(at[0] - q.cx, at[1] - q.cz) < q.ring + 0.5
      const want = reached || spot.id === openId ? view.size * (lit && !open ? 1.18 : 1) : 0.0001
      const ms = m.scale.x + (want - m.scale.x) * (still ? 1 : 1 - Math.exp(-dt * 7))
      m.scale.setScalar(ms)
      m.visible = ms > 0.01
      if (at) {
        if (ms < 0.05) m.position.set(at[0], 0, at[1])
        m.position.x += (at[0] - m.position.x) * k
        m.position.z += (at[1] - m.position.z) * k
      }
      m.position.y = Math.max(0.1, mapHeight(m.position.x, m.position.z)) + ms * 0.16 + (lit && !open ? view.size * 0.22 : 0)
      m.rotation.y = -0.2

      const el = labels.current[spot.id]
      if (el) {
        v.set(m.position.x, m.position.y + ms * (spot.scene === 'hill' || spot.scene === 'garden' ? 1.45 : 0.95), m.position.z).project(camera)
        el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -100%)`
        el.style.opacity = ms > view.size * 0.6 && !open ? 1 : 0
        el.style.zIndex = lit ? 5 : 1
      }
    }
    const hs = view.size * 0.8
    here.position.set(q.cx, Math.max(0.1, mapHeight(q.cx, q.cz)), q.cz)
    here.scale.setScalar(here.scale.x + (hs - here.scale.x) * k)
    here.rotation.y = q.az * 0.8

    const edge = labels.current.edge
    if (edge) {
      v.set(q.cx + Math.sin(q.az + 1.3) * q.ring, 0.4, q.cz - Math.cos(q.az + 1.3) * q.ring).project(camera)
      edge.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`
      edge.style.opacity = open ? 0 : 1
      edge.textContent = `${Math.round(q.ring / UNITS_PER_KM)} km`
    }
    window.__ready = Math.abs(q.ring - range * UNITS_PER_KM) < 0.2
  })

  return (
    <>
      <primitive object={base.g} />
      <primitive object={here} />
      {shown.map((spot) => {
        const at = spotsAt[spot.id]
        return (
          <mesh
            key={spot.id}
            position={[at[0], view.size * 0.4 + 0.3, at[1]]}
            visible={false}
            onClick={(e) => { e.stopPropagation(); if (e.delta < 6) onOpen(spot.id) }}
            onPointerOver={(e) => { e.stopPropagation(); onHover(spot.id) }}
            onPointerOut={() => onHover(null)}
          >
            <cylinderGeometry args={[view.size, view.size, view.size * 0.9, 12]} />
          </mesh>
        )
      })}
    </>
  )
}

export default function MapScene(props) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lite = matchMedia('(max-width: 800px)').matches
  const spin = useRef(0)
  const drag = useRef(null)
  return (
    <div
      className="map-canvas"
      onPointerDown={(e) => { drag.current = [e.clientX, spin.current] }}
      onPointerMove={(e) => {
        if (drag.current && e.buttons) spin.current = Math.max(-1.1, Math.min(1.1, drag.current[1] - (e.clientX - drag.current[0]) * 0.004))
      }}
      onPointerUp={() => { drag.current = null }}
    >
      <Canvas flat shadows="percentage" dpr={[1, lite ? 1.5 : 1.75]} camera={{ fov: 30, near: 0.5, far: 700 }}>
        <World {...props} spin={spin} lite={lite} still={still} />
      </Canvas>
    </div>
  )
}
